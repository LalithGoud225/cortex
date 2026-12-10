import { config } from "./config";
import { describeAiError, enrichWithClaude } from "./ai/claude";
import { heuristicEnrich, pickRegion } from "./ai/heuristic";
import { embedOne, neuronEmbeddingText } from "./embeddings";
import { toBase64, toUtf8 } from "./bytes";
import { fetchUrl, pdfToText, readFile } from "./ingest";
import * as repo from "./repo";
import { deriveTitle, truncate } from "./text";
import type { Attachment, Neuron, NodeKind, SourceType } from "./types";

/**
 * Capture → brain pipeline.
 *   1. capture() saves a draft neuron immediately (status "enriching") so it
 *      sparks into the brain right away, then queues enrichment.
 *   2. enrich() fetches/extracts the source, asks Claude (or the offline
 *      engine) for title, summary, region, tags and links, embeds the result,
 *      and adds AI-suggested synapses (shown dotted until you confirm them).
 * The queue is in-process and DB-backed: unfinished jobs resume on restart.
 */

export interface CaptureInput {
  text?: string;
  url?: string;
  title?: string;
  regionId?: string;
  tags?: string[];
  kind?: NodeKind;
  confidence?: number;
  file?: { data: Uint8Array; name: string; mime: string };
  sourceType?: SourceType;
  /** Skip the queue and wait for enrichment to finish (used by MCP and tests). */
  wait?: boolean;
}

interface RawPayload {
  text: string;
  url: string | null;
  hint: string | null;
  attachmentId: string | null;
  title: string | null;
  regionLocked: boolean;
}

export async function capture(input: CaptureInput): Promise<Neuron> {
  const text = (input.text ?? "").trim();
  const url = input.url?.trim() || (/^https?:\/\/\S+$/.test(text) ? text : "");
  if (!text && !url && !input.file) throw new repo.ValidationError("Nothing to capture: send text, a url or a file");

  const regions = await repo.listRegions();
  if (!regions.length) throw new repo.ValidationError("Create a region first");

  let attachments: Attachment[] = [];
  let sourceType: SourceType = input.sourceType ?? "text";
  if (input.file) {
    const { storeFile } = await import("./ingest");
    attachments = [await storeFile(input.file.data, input.file.name, input.file.mime)];
    sourceType = input.file.mime === "application/pdf" ? "pdf" : input.file.mime.startsWith("image/") ? "image" : "text";
  } else if (url) sourceType = "url";

  const hint = url && text !== url ? text : input.file ? text : null;
  const regionLocked = Boolean(input.regionId && regions.some((r) => r.id === input.regionId));
  const draftRegion = regionLocked ? input.regionId! : (pickRegion(`${text} ${url}`, regions) ?? regions[0].id);
  const draftTitle = input.title?.trim() || (url ? new URL(url).hostname + new URL(url).pathname.replace(/\/$/, "") : input.file ? input.file.name : deriveTitle(text));

  const raw: RawPayload = {
    text: url && text === url ? "" : text,
    url: url || null,
    hint,
    attachmentId: attachments[0]?.id ?? null,
    title: input.title?.trim() || null,
    regionLocked,
  };

  const neuron = await repo.createNeuron({
    regionId: draftRegion,
    title: truncate(draftTitle, 120),
    summary: "",
    body: sourceType === "text" ? text : (hint ?? ""),
    kind: input.kind,
    sourceType,
    sourceUrl: url || null,
    tags: input.tags,
    confidence: input.confidence ?? 0.5,
    attachments,
    status: "enriching",
    rawInput: JSON.stringify(raw),
  });

  if (input.wait) {
    await enrich(neuron.id);
    return repo.getNeuron(neuron.id);
  }
  enqueue(neuron.id);
  return neuron;
}

/* ───────────────────────── queue ───────────────────────── */

type QueueState = { pending: string[]; running: Set<string>; listeners: Set<(id: string) => void> };
const g = globalThis as unknown as { __cortexQueue?: QueueState };
const queue: QueueState = (g.__cortexQueue ??= { pending: [], running: new Set(), listeners: new Set() });
const CONCURRENCY = 2;

export function enqueue(id: string) {
  if (queue.pending.includes(id) || queue.running.has(id)) return;
  queue.pending.push(id);
  pump();
}

export function onEnriched(fn: (id: string) => void): () => void {
  queue.listeners.add(fn);
  return () => queue.listeners.delete(fn);
}

function pump() {
  while (queue.running.size < CONCURRENCY && queue.pending.length) {
    const id = queue.pending.shift()!;
    queue.running.add(id);
    enrich(id)
      .catch((e) => console.error(`[cortex] enrichment failed for ${id}:`, e))
      .finally(() => {
        queue.running.delete(id);
        queue.listeners.forEach((l) => l(id));
        pump();
      });
  }
}

export function queueSize(): number {
  return queue.pending.length + queue.running.size;
}

/* ───────────────────────── enrichment ───────────────────────── */

export async function enrich(id: string): Promise<void> {
  const neuron = await repo.getNeuron(id);
  const rawJson = await repo.getRawInput(id);
  const raw: RawPayload = rawJson
    ? JSON.parse(rawJson)
    : { text: neuron.body, url: neuron.sourceUrl, hint: null, attachmentId: null, title: null, regionLocked: false };

  try {
    // 1 ─ gather source material
    let text = raw.text;
    let fetchedTitle: string | null = raw.title;
    let image: { base64: string; mime: string } | null = null;
    let pdf: { base64: string } | null = null;

    if (raw.url) {
      const page = await fetchUrl(raw.url);
      text = [page.description, page.text].filter(Boolean).join("\n\n");
      fetchedTitle ??= page.title || null;
      if (page.pdf && config.aiEnabled && page.pdf.length < 20 * 1024 * 1024) pdf = { base64: toBase64(page.pdf) };
    }
    if (raw.attachmentId) {
      const file = await readFile(raw.attachmentId);
      if (file?.mime === "application/pdf") {
        text = await pdfToText(file.data).catch(() => "");
        if (config.aiEnabled && file.data.length < 20 * 1024 * 1024) pdf = { base64: toBase64(file.data) };
        fetchedTitle ??= file.name.replace(/\.pdf$/i, "");
      } else if (file?.mime.startsWith("image/")) {
        if (config.aiEnabled && file.data.length < 5 * 1024 * 1024) image = { base64: toBase64(file.data), mime: file.mime };
        fetchedTitle ??= raw.hint ? null : file.name;
      } else if (file) {
        text = toUtf8(file.data).slice(0, 60_000);
      }
      if (raw.hint) text = text ? `${raw.hint}\n\n${text}` : raw.hint;
    } else if (raw.url && raw.hint) {
      text = `${raw.hint}\n\n${text}`;
    }

    // 2 ─ find candidate neighbours
    const regions = await repo.listRegions();
    const probe = `${fetchedTitle ?? ""}\n${text}`.trim() || neuron.title;
    const probeVec = await embedOne(probe);
    const similar = await repo.vectorSearch(probeVec, 12, [id]);
    const candidates = await Promise.all(
      similar.map(async (s) => {
        const n = await repo.getNeuron(s.id);
        return { id: n.id, title: n.title, summary: n.summary, regionId: n.regionId, score: s.score };
      }),
    );

    // 3 ─ enrich (Claude first, offline engine as fallback)
    let result: {
      title: string;
      summary: string;
      kind: NodeKind;
      regionId: string | null;
      newRegion: { name: string; description: string } | null;
      tags: string[];
      concepts: string[];
      keyPoints: string;
      links: Array<{ targetId: string; type: import("./types").EdgeType; reason: string }>;
    };
    let detail: string | null = null;

    const offline = () => {
      const h = heuristicEnrich({ text: probe, sourceType: neuron.sourceType, title: fetchedTitle, regions, candidates });
      return { ...h, newRegion: null };
    };

    if (config.aiEnabled) {
      try {
        const ai = await enrichWithClaude({
          text,
          sourceType: neuron.sourceType,
          sourceUrl: raw.url,
          userHint: raw.hint,
          image,
          pdf,
          regions: regions.map((r) => ({ id: r.id, name: r.name, description: r.description })),
          candidates: candidates.map((c) => ({ id: c.id, title: c.title, summary: c.summary })),
        });
        const validIds = new Set(candidates.map((c) => c.id));
        result = {
          title: ai.title,
          summary: ai.summary,
          kind: ai.kind,
          regionId: regions.some((r) => r.id === ai.region.existing_id) ? ai.region.existing_id : null,
          newRegion: ai.region.new_name ? { name: ai.region.new_name, description: ai.region.new_description } : null,
          tags: ai.tags,
          concepts: ai.concepts,
          keyPoints: ai.key_points_markdown,
          links: ai.links.filter((l) => validIds.has(l.target_id)).map((l) => ({ targetId: l.target_id, type: l.type, reason: l.reason })),
        };
      } catch (e) {
        detail = describeAiError(e);
        console.warn(`[cortex] Claude enrichment failed, using offline engine: ${detail}`);
        result = offline();
      }
    } else {
      result = offline();
    }

    // 4 ─ region
    let regionId = neuron.regionId;
    if (!raw.regionLocked) {
      if (result.regionId) regionId = result.regionId;
      else if (result.newRegion?.name && regions.length < 24) {
        const existing = regions.find((r) => r.name.toLowerCase() === result.newRegion!.name.toLowerCase());
        regionId = existing
          ? existing.id
          : (await repo.createRegion({ name: result.newRegion.name, description: result.newRegion.description })).id;
      }
    }

    // 5 ─ body: the owner's words stay verbatim; sources get a digest
    let body = neuron.body;
    if (neuron.sourceType === "url" || neuron.sourceType === "pdf" || neuron.sourceType === "image") {
      const parts: string[] = [];
      if (raw.hint) parts.push(raw.hint);
      if (result.keyPoints) parts.push(`## Key points\n\n${result.keyPoints}`);
      else if (text && neuron.sourceType !== "image") parts.push(`## Excerpt\n\n${truncate(text, 1500)}`);
      body = parts.join("\n\n") || body;
    }

    const { neuron: updated } = await repo.updateNeuron(id, {
      title: raw.title ?? result.title,
      summary: result.summary,
      body,
      kind: result.kind,
      regionId,
      tags: [...new Set([...neuron.tags, ...result.tags])],
      concepts: result.concepts,
      status: "ready",
      statusDetail: detail,
    });

    // 6 ─ embed the final text
    await repo.setEmbedding(id, await embedOne(neuronEmbeddingText(updated)));

    // 7 ─ suggested synapses
    for (const link of result.links.slice(0, 5)) {
      await repo
        .createEdge({ sourceId: id, targetId: link.targetId, type: link.type, status: "suggested", reason: link.reason, weight: 0.6 })
        .catch(() => undefined);
    }
    await repo.logEvent("node.enriched", id, { ai: config.aiEnabled && !detail, links: result.links.length });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await repo.updateNeuron(id, { status: "failed", statusDetail: message, summary: `Capture failed: ${message}` }).catch(() => undefined);
    throw e;
  }
}

/** Re-embed a neuron after an edit. */
export async function reembed(id: string): Promise<void> {
  const n = await repo.getNeuron(id);
  await repo.setEmbedding(id, await embedOne(neuronEmbeddingText(n)));
}

/** Embed every neuron that is missing a vector for the current provider. */
export async function backfillEmbeddings(): Promise<number> {
  const missing = await repo.nodesMissingEmbeddings();
  for (const n of missing) await repo.setEmbedding(n.id, await embedOne(neuronEmbeddingText(n)));
  return missing.length;
}

/** Resume enrichment jobs that were interrupted by a restart. */
export async function resumePending(): Promise<number> {
  const rows = await repo.rawQuery<{ id: string }>(`SELECT id FROM nodes WHERE status = 'enriching'`);
  rows.forEach((r) => enqueue(r.id));
  return rows.length;
}
