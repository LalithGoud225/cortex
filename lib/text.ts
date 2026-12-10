/** Small, dependency-free text utilities used by the offline AI fallbacks. */

const STOP = new Set(
  (
    "a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves " +
    "today learned learn learning til note notes thing things way use used using uses get got make makes made need needs one two also via etc e.g i.e like really much many lot lots new know known want wanted see seen able should would could may might must every always never something anything everything time day days week"
  ).split(/\s+/),
);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "");
}

/** Very light stemmer: enough to merge "indexes"/"index", "migrations"/"migration". */
export function stem(word: string): string {
  if (word.length <= 4) return word;
  if (word.endsWith("ies") && word.length > 5) return word.slice(0, -3) + "y";
  if (word.endsWith("sses")) return word.slice(0, -2);
  if (word.endsWith("xes") || word.endsWith("ches") || word.endsWith("shes")) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us") && !word.endsWith("is")) return word.slice(0, -1);
  return word;
}

export function tokenize(text: string): string[] {
  const words = normalize(text)
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .match(/[a-z0-9][a-z0-9+#._-]*[a-z0-9+#]|[a-z0-9]/g);
  if (!words) return [];
  return words.filter((w) => !STOP.has(w) && !/^\d+$/.test(w) && w.length > 1).map(stem);
}

export function sentences(text: string): string[] {
  const plain = stripMarkdown(text);
  return plain
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])|\n{2,}/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length > 0);
}

export function stripMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/\[\[([^\]]+)]]/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/(\*\*|__|~~)(.+?)\1/g, "$2")
    .replace(/(^|[\s(])[*_]([^\s*_][^*_]*?)[*_](?=[\s).,;:!?]|$)/g, "$1$2")
    .replace(/^\s*>\s?/gm, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

const ACRONYM = /\b([A-Z][A-Z0-9]{1,7}s?)\b/g;
const CAMEL = /\b([A-Z][a-z]+(?:[A-Z][a-z0-9]+)+)\b/g;

/**
 * Extract keyword phrases ranked by a TF score that boosts acronyms,
 * CamelCase identifiers and repeated bigrams. Returns display-cased phrases.
 */
export function keywords(text: string, limit = 8): string[] {
  const plain = stripMarkdown(text);
  const scores = new Map<string, { score: number; display: string }>();
  const bump = (key: string, display: string, by: number) => {
    const cur = scores.get(key);
    if (cur) cur.score += by;
    else scores.set(key, { score: by, display });
  };

  for (const m of plain.matchAll(ACRONYM)) {
    const raw = m[1].replace(/s$/, "");
    if (raw.length < 2 || STOP.has(raw.toLowerCase())) continue;
    bump(stem(raw.toLowerCase()), raw, 2.5);
  }
  for (const m of plain.matchAll(CAMEL)) bump(stem(m[1].toLowerCase()), m[1], 2);

  const words = tokenize(plain);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.length > 2) bump(w, w, 1);
    if (i + 1 < words.length && words[i + 1].length > 2 && w.length > 2) bump(`${w} ${words[i + 1]}`, `${w} ${words[i + 1]}`, 0.9);
  }

  const ranked = [...scores.entries()]
    .filter(([key, v]) => (key.includes(" ") ? v.score >= 1.7 : true))
    .sort((a, b) => b[1].score - a[1].score);

  const out: string[] = [];
  const seen = new Set<string>();
  for (const [key, v] of ranked) {
    if (out.length >= limit) break;
    const parts = key.split(" ");
    if (parts.some((p) => seen.has(p)) && parts.length > 1 && parts.every((p) => seen.has(p))) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    parts.forEach((p) => seen.add(p));
    out.push(v.display);
  }
  return out;
}

export function slugify(text: string): string {
  return normalize(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "untitled";
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return (at > max * 0.6 ? cut.slice(0, at) : cut).trimEnd() + "…";
}

/** Derive a title from free text ("Today I learned that X…" → "X…"). */
export function deriveTitle(text: string): string {
  const firstLine = stripMarkdown(text).split("\n").map((l) => l.trim()).find((l) => l.length > 0) ?? "Untitled";
  const cleaned = firstLine
    .replace(/^(til|today i learned|i learned|learned|note|lesson|fix)\s*[:\-–—,]?\s*(that\s+)?/i, "")
    .replace(/^#+\s*/, "");
  let sentence = cleaned.split(/(?<=[.!?])\s/)[0].replace(/[.!?]+$/, "");
  if (sentence.length > 72) {
    // Prefer a natural clause boundary over a mid-sentence cut.
    const causal = sentence.match(/^(.{20,72}?)\s(?:because|since|so that|which means|unless|when)\s/i)?.[1];
    const clause = sentence.match(/^(.{20,72}?)(?:[,;:]\s|\s[—–-]\s)/)?.[1];
    const subject = sentence.match(/^(.{8,60}?)\s(?:is|are|means|lets|allows|requires|uses|was|were)\s/i)?.[1];
    sentence = causal ?? clause ?? subject ?? sentence;
  }
  const title = truncate(sentence, 80);
  // Re-capitalize only when we removed a lead-in ("TIL: that …"); otherwise keep the user's casing (pgvector, iOS, kubectl).
  return cleaned !== firstLine ? title.charAt(0).toUpperCase() + title.slice(1) : title;
}

export function deriveSummary(text: string, maxChars = 280): string {
  const s = sentences(text);
  let out = "";
  for (const sentence of s) {
    if ((out + " " + sentence).trim().length > maxChars) break;
    out = (out + " " + sentence).trim();
    if (out.length > maxChars * 0.6) break;
  }
  return out || truncate(stripMarkdown(text), maxChars);
}

/** Jaccard overlap between two token sets. */
export function overlap(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const sa = new Set(a);
  const sb = new Set(b);
  let inter = 0;
  for (const x of sa) if (sb.has(x)) inter++;
  return inter / (sa.size + sb.size - inter);
}

/** Build a cloze ("fill the blank") prompt from a summary and a set of concepts. */
export function cloze(summary: string, concepts: string[]): { question: string; answer: string } | null {
  const candidates = [...concepts].sort((a, b) => b.length - a.length);
  for (const c of candidates) {
    if (c.length < 3) continue;
    const re = new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const m = summary.match(re);
    if (m) return { question: summary.replace(re, "_____"), answer: m[0] };
  }
  return null;
}
