import { config } from "./config";
import { normalize, stem, tokenize } from "./text";

/**
 * Embedding providers.
 *  - local : feature-hashing embeddings (unigrams, bigrams, character trigrams).
 *            Deterministic, offline, zero cost, surprisingly good for a personal
 *            vocabulary. 1536 dimensions keep hash collisions (noise) low.
 *  - voyage: Voyage AI (Anthropic's recommended embeddings partner).
 *  - openai: OpenAI text-embedding-3-small.
 * Vectors are stored with the provider name so switching providers never mixes spaces.
 */

export const LOCAL_DIM = 1536;

function fnv1a(str: string, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function add(vec: Float64Array, feature: string, weight: number) {
  const h = fnv1a(feature);
  const idx = h % vec.length;
  const sign = (fnv1a(feature, 0x9747b28c) & 1) === 0 ? 1 : -1;
  vec[idx] += sign * weight;
}

export function localEmbed(text: string, dim = LOCAL_DIM): number[] {
  const vec = new Float64Array(dim);
  const words = tokenize(text);
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  // sublinear TF so long notes are not dominated by one repeated word
  for (const [w, c] of counts) {
    const tf = 1 + Math.log(c);
    add(vec, `w:${w}`, 1.0 * tf);
    if (w.length >= 5) {
      const padded = `^${w}$`;
      for (let i = 0; i + 3 <= padded.length; i++) add(vec, `c:${padded.slice(i, i + 3)}`, 0.15 * tf);
    }
  }
  for (let i = 0; i + 1 < words.length; i++) add(vec, `b:${words[i]}_${words[i + 1]}`, 0.6);
  // acronyms are very informative in technical notes
  for (const m of text.matchAll(/\b[A-Z][A-Z0-9]{1,7}\b/g)) add(vec, `w:${stem(normalize(m[0]))}`, 0.8);

  let norm = 0;
  for (let i = 0; i < dim; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  return Array.from(vec, (v) => Number((v / norm).toFixed(6)));
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

async function voyageEmbed(texts: string[], inputType: "document" | "query"): Promise<number[][]> {
  const res = await fetch("https://api.voyageai.com/v1/embeddings", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.VOYAGE_API_KEY}` },
    body: JSON.stringify({ input: texts, model: process.env.VOYAGE_MODEL ?? "voyage-3.5-lite", input_type: inputType }),
  });
  if (!res.ok) throw new Error(`Voyage embeddings failed: ${res.status} ${await res.text()}`);
  const json = (await res.json()) as { data: Array<{ embedding: number[] }> };
  return json.data.map((d) => d.embedding);
}

async function openaiEmbed(texts: string[]): Promise<number[][]> {
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({ input: texts, model: process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small" }),
  });
  if (!res.ok) throw new Error(`OpenAI embeddings failed: ${res.status} ${await res.text()}`);
  const json = (await res.json()) as { data: Array<{ embedding: number[] }> };
  return json.data.map((d) => d.embedding);
}

export function embeddingModel(): string {
  switch (config.embeddings) {
    case "voyage":
      return `voyage:${process.env.VOYAGE_MODEL ?? "voyage-3.5-lite"}`;
    case "openai":
      return `openai:${process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small"}`;
    default:
      return `local:hash-${LOCAL_DIM}`;
  }
}

export async function embed(texts: string[], kind: "document" | "query" = "document"): Promise<number[][]> {
  if (texts.length === 0) return [];
  const clipped = texts.map((t) => t.slice(0, 12000));
  switch (config.embeddings) {
    case "voyage":
      return voyageEmbed(clipped, kind);
    case "openai":
      return openaiEmbed(clipped);
    default:
      return clipped.map((t) => localEmbed(t));
  }
}

export async function embedOne(text: string, kind: "document" | "query" = "document"): Promise<number[]> {
  return (await embed([text], kind))[0];
}

export function toPgVector(v: number[]): string {
  return `[${v.join(",")}]`;
}

/** The text we embed for a neuron: title weighted twice, then summary, tags, body. */
export function neuronEmbeddingText(n: { title: string; summary: string; tags: string[]; concepts: string[]; body: string }): string {
  return [n.title, n.title, n.summary, n.tags.join(" "), n.concepts.join(" "), n.body.slice(0, 6000)].join("\n");
}
