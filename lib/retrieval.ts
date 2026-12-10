import { askClaude, describeAiError, explainWithClaude } from "./ai/claude";
import { heuristicAnswer, heuristicExplain } from "./ai/heuristic";
import { config } from "./config";
import { embedOne } from "./embeddings";
import * as repo from "./repo";
import { stripMarkdown, truncate } from "./text";
import type { AskEvent, Citation, EdgeType, Neuron } from "./types";
import { EDGE_LABELS } from "./types";

/**
 * GraphRAG-style hybrid retrieval:
 *   1. Entry points: vector search + full-text search, fused with reciprocal rank fusion.
 *   2. Graph expansion: walk 1–2 hops along confirmed synapses; each hop decays the score.
 *   3. The top neurons (with how they connect) become the context for the answer.
 */

const RRF_K = 60;

export interface Retrieved {
  neuron: Neuron;
  score: number;
  via: "vector" | "keyword" | "graph";
}

export async function retrieve(
  question: string,
  opts: { k?: number; hops?: number; maxContext?: number } = {},
): Promise<{ items: Retrieved[]; hops: Array<{ from: string; to: string; type: EdgeType }> }> {
  const k = opts.k ?? 8;
  const hops = opts.hops ?? 2;
  const maxContext = opts.maxContext ?? 12;

  const [vec, kw] = await Promise.all([embedOne(question, "query").then((v) => repo.vectorSearch(v, k)), repo.keywordSearch(question, k)]);

  const scores = new Map<string, { score: number; via: Retrieved["via"] }>();
  const fuse = (list: repo.Scored[], via: Retrieved["via"], minScore: number) => {
    list.forEach((item, rank) => {
      if (via === "vector" && item.score < minScore) return;
      const s = 1 / (RRF_K + rank + 1);
      const cur = scores.get(item.id);
      if (cur) cur.score += s;
      else scores.set(item.id, { score: s, via });
    });
  };
  // Below this cosine, matches are noise (calibrated per provider).
  fuse(vec, "vector", config.embeddings === "local" ? 0.14 : 0.25);
  fuse(kw, "keyword", 0);

  // Graph expansion
  const hopEdges: Array<{ from: string; to: string; type: EdgeType }> = [];
  let frontier = [...scores.keys()];
  for (let h = 1; h <= hops && frontier.length; h++) {
    const edges = await repo.edgesTouching(frontier, "confirmed");
    const next: string[] = [];
    for (const e of edges) {
      const [from, to] = frontier.includes(e.sourceId) ? [e.sourceId, e.targetId] : [e.targetId, e.sourceId];
      const base = scores.get(from)?.score ?? 0;
      const add = base * 0.5 ** h * e.weight;
      const cur = scores.get(to);
      if (!cur) {
        scores.set(to, { score: add, via: "graph" });
        next.push(to);
        hopEdges.push({ from, to, type: e.type });
      } else if (cur.via === "graph") {
        cur.score += add * 0.5;
      }
    }
    frontier = next;
  }

  const ranked = [...scores.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, maxContext);
  const items: Retrieved[] = [];
  for (const [id, s] of ranked) {
    try {
      const neuron = await repo.getNeuron(id);
      if (neuron.status !== "failed") items.push({ neuron, score: s.score, via: s.via });
    } catch {
      /* deleted meanwhile */
    }
  }
  const kept = new Set(items.map((i) => i.neuron.id));
  return { items, hops: hopEdges.filter((h) => kept.has(h.from) && kept.has(h.to)) };
}

function contextBlock(items: Retrieved[], hops: Array<{ from: string; to: string; type: EdgeType }>): string {
  const index = new Map(items.map((it, i) => [it.neuron.id, i + 1]));
  const lines: string[] = [];
  items.forEach((it, i) => {
    const n = it.neuron;
    lines.push(
      `[${i + 1}] ${n.title}  (region: ${n.regionId}; kind: ${n.kind}; mastery: ${Math.round(n.mastery * 100)}%)`,
      n.summary ? `Summary: ${n.summary}` : "",
      `Notes: ${truncate(n.body, 2500)}`,
      n.sourceUrl ? `Source: ${n.sourceUrl}` : "",
      "",
    );
  });
  if (hops.length) {
    lines.push("Connections:");
    for (const h of hops) lines.push(`- [${index.get(h.from)}] ${EDGE_LABELS[h.type]} [${index.get(h.to)}]`);
  }
  return lines.filter((l) => l !== "").join("\n");
}

/** Stream an answer as AskEvents (NDJSON on the wire). */
export async function* ask(question: string): AsyncGenerator<AskEvent> {
  const q = question.trim();
  if (!q) {
    yield { type: "error", message: "Ask a question" };
    return;
  }
  const { items, hops } = await retrieve(q);
  const citations: Citation[] = items.map((it, i) => ({
    index: i + 1,
    id: it.neuron.id,
    title: it.neuron.title,
    regionId: it.neuron.regionId,
    score: Math.round(it.score * 10000) / 10000,
    via: it.via,
  }));
  yield { type: "context", citations, hops: hops.map(({ from, to }) => ({ from, to })) };

  const offline = () =>
    heuristicAnswer(
      q,
      items.map((it, i) => ({ index: i + 1, title: it.neuron.title, summary: it.neuron.summary, body: it.neuron.body })),
    );

  if (config.aiEnabled && items.length) {
    try {
      for await (const text of askClaude(q, contextBlock(items, hops))) yield { type: "delta", text };
      yield { type: "done", usedAi: true };
      await repo.logEvent("ask", null, { question: q, cited: citations.length, ai: true });
      return;
    } catch (e) {
      yield { type: "delta", text: `\n\n> ${describeAiError(e)}\n\n` };
    }
  }
  yield { type: "delta", text: offline() };
  yield { type: "done", usedAi: false };
  await repo.logEvent("ask", null, { question: q, cited: citations.length, ai: false });
}

/** Stream an "Explain this to me" for one neuron. */
export async function* explain(id: string): AsyncGenerator<string> {
  const detail = await repo.getNeuronDetail(id);
  const neighbors = detail.links
    .filter((l) => l.edge.status === "confirmed")
    .slice(0, 8);
  const neighborNeurons = await Promise.all(neighbors.map((l) => repo.getNeuron(l.node.id)));

  if (config.aiEnabled) {
    try {
      const self = `Title: ${detail.title}\nSummary: ${detail.summary}\nConcepts: ${detail.concepts.join(", ")}\nNotes:\n${detail.body}`;
      const ctx = neighborNeurons
        .map((n, i) => {
          const l = neighbors[i];
          const rel = l.direction === "out" ? `this ${EDGE_LABELS[l.edge.type]}` : `${EDGE_LABELS[l.edge.type]} this`;
          return `- ${n.title} (${rel}): ${n.summary || truncate(stripMarkdown(n.body), 300)}`;
        })
        .join("\n");
      for await (const t of explainWithClaude(self, ctx || "(no connected neurons yet)")) yield t;
      return;
    } catch (e) {
      yield `> ${describeAiError(e)}\n\n`;
    }
  }
  yield heuristicExplain(
    detail,
    neighborNeurons.map((n, i) => ({
      title: n.title,
      summary: n.summary,
      relation: neighbors[i].direction === "out" ? EDGE_LABELS[neighbors[i].edge.type] : `is linked from`,
    })),
  );
}
