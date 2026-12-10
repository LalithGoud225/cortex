import { cloze, deriveSummary, deriveTitle, keywords, normalize, sentences, stem, stripMarkdown, tokenize, truncate } from "../text";
import type { EdgeType, NodeKind } from "../types";

/**
 * The offline brain: deterministic heuristics that keep every feature working
 * with no API key. Claude makes them better; these make them possible.
 */

export function guessKind(text: string, sourceType: string): NodeKind {
  const t = text.toLowerCase();
  if (sourceType === "url" || sourceType === "pdf") return "article";
  if (/```|^\s{4}\S/m.test(text)) return /\b(fix|fixed|error|bug|exception|failed|workaround)\b/.test(t) ? "fix" : "snippet";
  if (/\b(fix|fixed|resolved|workaround|root cause|error:|exception)\b/.test(t)) return "fix";
  if (/^(til|today i learned|lesson|learned)\b/i.test(text.trim()) || /\blesson\b/.test(t)) return "lesson";
  if (text.trim().endsWith("?")) return "question";
  if (text.length < 400) return "concept";
  return "note";
}

export function scoreRegion(
  text: string,
  region: { id: string; name: string; description: string; keywords: string[] },
): number {
  const tokens = new Set(tokenize(text));
  const norm = normalize(text);
  let score = 0;
  for (const kw of region.keywords) {
    const k = normalize(kw);
    if (k.includes(" ")) {
      if (norm.includes(k)) score += 2;
    } else if (tokens.has(stem(k))) score += 1.5;
  }
  for (const t of tokenize(`${region.name} ${region.description}`)) if (tokens.has(t)) score += 0.5;
  return score;
}

export function pickRegion(
  text: string,
  regions: Array<{ id: string; name: string; description: string; keywords: string[] }>,
  neighborRegionVotes: Map<string, number> = new Map(),
): string | null {
  let best: string | null = null;
  let bestScore = 0;
  for (const r of regions) {
    const s = scoreRegion(text, r) + (neighborRegionVotes.get(r.id) ?? 0) * 3;
    if (s > bestScore) {
      bestScore = s;
      best = r.id;
    }
  }
  return best;
}

export interface HeuristicEnrich {
  title: string;
  summary: string;
  kind: NodeKind;
  regionId: string | null;
  tags: string[];
  concepts: string[];
  keyPoints: string;
  links: Array<{ targetId: string; type: EdgeType; reason: string }>;
}

export function heuristicEnrich(params: {
  text: string;
  sourceType: string;
  title?: string | null;
  regions: Array<{ id: string; name: string; description: string; keywords: string[] }>;
  candidates: Array<{ id: string; title: string; regionId: string; score: number }>;
}): HeuristicEnrich {
  const { text, sourceType, regions, candidates } = params;
  const concepts = keywords(text, 8);
  const tags = concepts
    .slice(0, 5)
    .map((c) => c.toLowerCase().replace(/[^a-z0-9+#]+/g, "-").replace(/^-|-$/g, ""))
    .filter((t) => t.length > 1);

  // Neighbours vote for a region, weighted by similarity.
  const votes = new Map<string, number>();
  for (const c of candidates.slice(0, 5)) if (c.score > 0.2) votes.set(c.regionId, (votes.get(c.regionId) ?? 0) + c.score);

  const strong = candidates.filter((c) => c.score >= 0.22).slice(0, 4);
  const keyPoints =
    sourceType === "url" || sourceType === "pdf"
      ? sentences(text)
          .filter((s) => s.length > 40 && s.length < 400)
          .slice(0, 6)
          .map((s) => `- ${s}`)
          .join("\n")
      : "";

  return {
    title: params.title?.trim() || deriveTitle(text),
    summary: deriveSummary(text),
    kind: guessKind(text, sourceType),
    regionId: pickRegion(text, regions, votes),
    tags,
    concepts,
    keyPoints,
    links: strong.map((c) => ({
      targetId: c.id,
      type: "related" as EdgeType,
      reason: `Similar content (${Math.round(c.score * 100)}% match)`,
    })),
  };
}

/* ───────────────────────── ask (extractive) ───────────────────────── */

export function heuristicAnswer(
  question: string,
  context: Array<{ index: number; title: string; summary: string; body: string }>,
): string {
  if (!context.length) {
    return `I couldn't find anything in your brain about **${question}** yet.\n\nCapture a note about it and I'll connect it to what you already know.`;
  }
  const qTokens = new Set(tokenize(question));
  // Retrieval rank matters: context [1] is the best match, so its sentences get the most weight.
  const rankWeight = (index: number) => 1 / (1 + 0.35 * (index - 1));
  const top = context[0];
  const lead = top.summary || deriveSummary(top.body);
  const scored: Array<{ index: number; sentence: string; score: number }> = [];
  for (const c of context) {
    for (const s of sentences(`${c.summary}\n\n${c.body}`)) {
      if (s.length < 25 || s.length > 420) continue;
      if (c === top && (lead.includes(s) || s.includes(lead))) continue;
      const toks = tokenize(s);
      const hits = new Set(toks.filter((t) => qTokens.has(t))).size;
      if (hits) scored.push({ index: c.index, sentence: s, score: (hits / Math.sqrt(toks.length + 1)) * rankWeight(c.index) });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0]?.score ?? 0;
  const picked: typeof scored = [];
  for (const s of scored) {
    if (picked.length >= 4 || s.score < best * 0.45) break;
    if (!picked.some((p) => p.sentence === s.sentence)) picked.push(s);
  }
  const lines = [`Here's what your brain knows about **${truncate(question, 80)}**:`, ""];
  lines.push(`**${top.title}** — ${lead} [${top.index}]`, "");
  if (picked.length) for (const p of picked) lines.push(`- ${p.sentence} [${p.index}]`);
  else for (const c of context.slice(1, 4)) lines.push(`- **${c.title}** — ${c.summary || truncate(stripMarkdown(c.body), 160)} [${c.index}]`);
  const related = context.filter((c) => c !== top && !picked.some((p) => p.index === c.index)).slice(0, 4);
  if (related.length) {
    lines.push("", "**Connected neurons:** " + related.map((c) => `${c.title} [${c.index}]`).join(", "));
  }
  lines.push("", "_Offline answer (extractive). Add an ANTHROPIC_API_KEY for synthesized answers._");
  return lines.join("\n");
}

export function heuristicExplain(
  n: { title: string; summary: string; body: string; concepts: string[] },
  neighbors: Array<{ title: string; summary: string; relation: string }>,
): string {
  const parts = [`## ${n.title}`, "", n.summary || deriveSummary(n.body)];
  const pts = sentences(n.body)
    .filter((s) => s.length > 30)
    .slice(0, 5);
  if (pts.length) parts.push("", "### Key points", ...pts.map((p) => `- ${p}`));
  if (n.concepts.length) parts.push("", "### Concepts involved", n.concepts.map((c) => `\`${c}\``).join(" · "));
  if (neighbors.length) {
    parts.push("", "### How it connects");
    for (const nb of neighbors.slice(0, 6)) parts.push(`- It ${nb.relation} **${nb.title}** — ${truncate(nb.summary, 140)}`);
  }
  parts.push("", "### Check yourself");
  parts.push(`- Can you explain *${n.title}* in one sentence without looking?`);
  if (n.concepts[0]) parts.push(`- What role does **${n.concepts[0]}** play here?`);
  if (neighbors[0]) parts.push(`- How does this relate to **${neighbors[0].title}**?`);
  parts.push("", "_Offline explanation built from your notes. Add an ANTHROPIC_API_KEY for a tutor-style explanation._");
  return parts.join("\n");
}

export function heuristicQuiz(n: { title: string; summary: string; body: string; concepts: string[] }): {
  question: string;
  answer: string;
  style: "cloze" | "recall";
} {
  const c = n.summary ? cloze(n.summary, n.concepts) : null;
  if (c) return { question: `Fill the blank: ${c.question}`, answer: `${c.answer} — ${n.summary}`, style: "cloze" };
  return {
    question: `What do you know about “${n.title}”? Explain it in your own words.`,
    answer: n.summary || truncate(stripMarkdown(n.body), 300),
    style: "recall",
  };
}
