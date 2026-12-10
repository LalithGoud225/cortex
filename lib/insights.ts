import { describeAiError, gapsWithClaude, quizWithClaude, weeklyNarrative } from "./ai/claude";
import { heuristicQuiz } from "./ai/heuristic";
import { config } from "./config";
import { FADING_THRESHOLD } from "./mastery";
import * as repo from "./repo";
import { normalize, stem, tokenize } from "./text";
import type { Gap, ReviewCard, WeeklyReport } from "./types";

/* ───────────────────────── reviews ───────────────────────── */

export async function reviewCards(limit = 10, useAi = config.aiEnabled): Promise<ReviewCard[]> {
  const due = await repo.dueNeurons(limit);
  const cache = await repo.getSetting<Record<string, { q: string; a: string; at: string }>>("quiz-cache", {});
  const cards: ReviewCard[] = [];
  let dirty = false;
  for (const node of due) {
    const cached = cache[node.id];
    if (cached && cached.at === node.updatedAt) {
      cards.push({ node, question: cached.q, answer: cached.a, style: "ai" });
      continue;
    }
    if (useAi && cards.filter((c) => c.style === "ai").length < 5) {
      try {
        const qa = await quizWithClaude(`Title: ${node.title}\nSummary: ${node.summary}\nNotes:\n${node.body.slice(0, 4000)}`);
        cache[node.id] = { q: qa.question, a: qa.answer, at: node.updatedAt };
        dirty = true;
        cards.push({ node, question: qa.question, answer: qa.answer, style: "ai" });
        continue;
      } catch (e) {
        console.warn(`[cortex] quiz generation fell back to offline: ${describeAiError(e)}`);
        useAi = false;
      }
    }
    const h = heuristicQuiz(node);
    cards.push({ node, question: h.question, answer: h.answer, style: h.style });
  }
  if (dirty) await repo.setSetting("quiz-cache", cache);
  return cards;
}

/* ───────────────────────── knowledge gaps ───────────────────────── */

/** Concepts that are commonly learned together. If you know one side, the other is a likely gap. */
export const COMPLEMENTS: Array<[string, string, string]> = [
  ["GSI", "LSI", "DynamoDB secondary indexes come in two flavours with different consistency and key rules."],
  ["SQS", "SNS", "Queues and pub/sub are usually combined for fan-out."],
  ["TCP", "UDP", "Transport protocols are best understood side by side."],
  ["horizontal scaling", "vertical scaling", "Scaling strategies trade off cost, limits and complexity."],
  ["optimistic locking", "pessimistic locking", "Concurrency control strategies."],
  ["RAG", "fine-tuning", "The two main ways to give an LLM new knowledge."],
  ["embedding", "reranking", "Retrieval quality usually needs a reranking stage after embeddings."],
  ["prompt caching", "batch API", "The two biggest LLM cost levers."],
  ["Lambda", "Step Functions", "Orchestrating Lambdas usually leads to Step Functions."],
  ["ECS", "EKS", "AWS container orchestration options."],
  ["CompletableFuture", "virtual threads", "Two approaches to concurrency on the JVM."],
  ["Spring Boot", "Spring Security", "Production Spring apps almost always need security config."],
  ["JPA", "N+1", "The classic ORM performance trap."],
  ["BM25", "vector search", "Hybrid search combines lexical and semantic retrieval."],
  ["index", "shard", "Search scaling depends on shard sizing."],
  ["OpenSearch Serverless", "OCU", "Serverless OpenSearch cost and capacity is measured in OCUs."],
  ["Kafka", "consumer group", "Kafka parallelism is governed by consumer groups and partitions."],
  ["CAP theorem", "PACELC", "PACELC extends CAP with latency trade-offs."],
  ["IAM role", "IAM policy", "Roles are useless without understanding policy evaluation."],
  ["VPC", "NAT gateway", "Private subnets need NAT for egress (and it costs money)."],
];

function hasConcept(corpus: { tokens: Set<string>; text: string }, concept: string): boolean {
  const n = normalize(concept);
  if (n.includes(" ")) return corpus.text.includes(n);
  return corpus.tokens.has(stem(n));
}

export async function findGaps(useAi = config.aiEnabled): Promise<Gap[]> {
  const neurons = await repo.listNeurons();
  const regions = await repo.listRegions();
  const corpusText = normalize(neurons.map((n) => `${n.title} ${n.summary} ${n.body} ${n.tags.join(" ")} ${n.concepts.join(" ")}`).join("\n"));
  const corpus = { text: corpusText, tokens: new Set(tokenize(corpusText)) };
  const titleTokens = new Set(neurons.flatMap((n) => tokenize(n.title)));
  const gaps: Gap[] = [];

  // 1 ─ complementary pairs
  for (const [a, b, why] of COMPLEMENTS) {
    const hasA = hasConcept(corpus, a);
    const hasB = hasConcept(corpus, b);
    if (hasA !== hasB) {
      const known = hasA ? a : b;
      const missing = hasA ? b : a;
      const related = neurons.filter((n) => normalize(`${n.title} ${n.body}`).includes(normalize(known))).slice(0, 3);
      gaps.push({
        concept: missing,
        reason: `You know ${known} but have nothing on ${missing}. ${why}`,
        regionId: related[0]?.regionId ?? null,
        relatedIds: related.map((r) => r.id),
        source: "pair",
      });
    }
  }

  // 2 ─ concepts mentioned often but never captured as their own neuron
  const counts = new Map<string, { display: string; ids: string[]; regionId: string }>();
  for (const n of neurons) {
    for (const c of n.concepts) {
      const key = normalize(c);
      if (key.length < 3) continue;
      const cur = counts.get(key) ?? { display: c, ids: [], regionId: n.regionId };
      cur.ids.push(n.id);
      counts.set(key, cur);
    }
  }
  for (const [key, v] of counts) {
    if (v.ids.length < 2) continue;
    const toks = tokenize(key);
    if (toks.length && toks.every((t) => titleTokens.has(t))) continue;
    gaps.push({
      concept: v.display,
      reason: `Mentioned in ${v.ids.length} neurons but never captured on its own.`,
      regionId: v.regionId,
      relatedIds: v.ids.slice(0, 4),
      source: "mentioned",
    });
  }

  // 3 ─ fading regions
  const stats = await repo.regionStats();
  for (const r of stats) {
    if (r.nodeCount >= 3 && r.avgMastery < FADING_THRESHOLD + 0.1) {
      gaps.push({
        concept: `${r.name} (fading)`,
        reason: `Average mastery is ${Math.round(r.avgMastery * 100)}%. ${r.fadingCount} neurons are fading — review them before they're gone.`,
        regionId: r.id,
        relatedIds: [],
        source: "fading",
      });
    }
  }

  // 4 ─ Claude, on top
  if (useAi && neurons.length) {
    try {
      const inventory = regions
        .map((r) => `## ${r.name} (id: ${r.id})\n` + neurons.filter((n) => n.regionId === r.id).map((n) => `- ${n.title}`).join("\n"))
        .join("\n\n");
      const ai = await gapsWithClaude(inventory.slice(0, 50_000));
      const byTitle = new Map(neurons.map((n) => [n.title.toLowerCase(), n.id]));
      for (const g of ai) {
        if (gaps.some((x) => normalize(x.concept) === normalize(g.concept))) continue;
        gaps.unshift({
          concept: g.concept,
          reason: g.reason,
          regionId: regions.some((r) => r.id === g.regionId) ? g.regionId : null,
          relatedIds: g.relatedTitles.map((t) => byTitle.get(t.toLowerCase())).filter((x): x is string => Boolean(x)),
          source: "ai",
        });
      }
    } catch (e) {
      console.warn(`[cortex] AI gap detection skipped: ${describeAiError(e)}`);
    }
  }

  const order = { ai: 0, pair: 1, mentioned: 2, fading: 3 } as const;
  return gaps.sort((a, b) => order[a.source] - order[b.source]).slice(0, 20);
}

/* ───────────────────────── weekly report ───────────────────────── */

export async function weeklyReport(opts: { days?: number; narrative?: boolean } = {}): Promise<WeeklyReport & { narrative?: string }> {
  const days = opts.days ?? 7;
  const to = new Date();
  const from = new Date(to.getTime() - days * 86_400_000);
  const [neurons, regions] = await Promise.all([repo.listNeurons(), repo.listRegions()]);
  const byId = new Map(neurons.map((n) => [n.id, n]));

  const grew = neurons
    .filter((n) => new Date(n.createdAt) >= from)
    .map((n) => ({ id: n.id, title: n.title, regionId: n.regionId, createdAt: n.createdAt }));

  const reviewRows = await repo.rawQuery<{ node_id: string; c: number }>(
    `SELECT node_id, count(*)::int AS c FROM reviews WHERE reviewed_at >= $1 GROUP BY node_id ORDER BY c DESC`,
    [from.toISOString()],
  );
  const reviewed = reviewRows
    .filter((r) => byId.has(r.node_id))
    .map((r) => ({ id: r.node_id, title: byId.get(r.node_id)!.title, count: r.c }));

  const faded = neurons
    .filter((n) => n.mastery < FADING_THRESHOLD && n.status === "ready")
    .sort((a, b) => a.mastery - b.mastery)
    .slice(0, 10)
    .map((n) => ({ id: n.id, title: n.title, mastery: n.mastery }));

  const edgeRows = await repo.rawQuery<{ source_id: string; target_id: string; type: string }>(
    `SELECT source_id, target_id, type FROM edges WHERE status='confirmed' AND created_at >= $1 ORDER BY created_at DESC LIMIT 30`,
    [from.toISOString()],
  );
  const connections = edgeRows
    .filter((e) => byId.has(e.source_id) && byId.has(e.target_id))
    .map((e) => ({ source: byId.get(e.source_id)!.title, target: byId.get(e.target_id)!.title, type: e.type as import("./types").EdgeType }));

  const regionGrowth = regions
    .map((r) => ({ regionId: r.id, name: r.name, added: grew.filter((g) => g.regionId === r.id).length }))
    .filter((r) => r.added > 0)
    .sort((a, b) => b.added - a.added);

  const activity = await repo.rawQuery<{ d: string }>(
    `SELECT DISTINCT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS d FROM events
     WHERE type IN ('node.created','node.reviewed') AND created_at >= now() - interval '60 days' ORDER BY d DESC`,
  );
  const activeDays = new Set(activity.map((a) => a.d));
  let streakDays = 0;
  for (let i = 0; i < 60; i++) {
    const d = new Date(to.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    if (activeDays.has(d)) streakDays++;
    else if (i > 0) break;
  }

  const regionName = (id: string) => regions.find((r) => r.id === id)?.name ?? id;
  const md: string[] = [
    `# Brain report — ${from.toISOString().slice(0, 10)} → ${to.toISOString().slice(0, 10)}`,
    "",
    `**${grew.length}** new neurons · **${reviewed.reduce((a, r) => a + r.count, 0)}** reviews · **${connections.length}** new connections · **${streakDays}**-day streak`,
    "",
    "## What grew",
    ...(grew.length ? grew.slice(0, 15).map((g) => `- ${g.title} _(${regionName(g.regionId)})_`) : ["- Nothing new this week."]),
    "",
    "## Where",
    ...(regionGrowth.length ? regionGrowth.map((r) => `- ${r.name}: +${r.added}`) : ["- —"]),
    "",
    "## What's connected now",
    ...(connections.length ? connections.slice(0, 10).map((c) => `- ${c.source} → ${c.type.replace("_", " ")} → ${c.target}`) : ["- No new synapses."]),
    "",
    "## Fading (review soon)",
    ...(faded.length ? faded.map((f) => `- ${f.title} (${Math.round(f.mastery * 100)}%)`) : ["- Nothing is fading. 🎉"]),
  ];
  const markdown = md.join("\n");

  let narrative: string | undefined;
  if (opts.narrative && config.aiEnabled) {
    try {
      narrative = await weeklyNarrative(markdown);
    } catch (e) {
      narrative = `_${describeAiError(e)}_`;
    }
  }

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    grew,
    reviewed,
    faded,
    connections,
    regionGrowth,
    streakDays,
    markdown,
    narrative,
  };
}
