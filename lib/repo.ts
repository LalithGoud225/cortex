import { getDb, type Db } from "./db";
import { embeddingModel, toPgVector } from "./embeddings";
import { newId } from "./ids";
import { colorFor, slotFor } from "./layout";
import { FADING_THRESHOLD, mastery, schedule, type Grade } from "./mastery";
import { slugify } from "./text";
import type {
  Attachment,
  BrainPayload,
  EdgeStatus,
  EdgeType,
  Neuron,
  NeuronDetail,
  NeuronLite,
  NodeKind,
  NodeStatus,
  Region,
  RegionStats,
  SourceType,
  Synapse,
} from "./types";
import { EDGE_TYPES, NODE_KINDS } from "./types";
import { config } from "./config";

/* ───────────────────────── row mapping ───────────────────────── */

type Row = Record<string, unknown>;

const iso = (v: unknown): string | null => (v == null ? null : new Date(v as string).toISOString());

function rowToRegion(r: Row): Region {
  return {
    id: r.id as string,
    name: r.name as string,
    description: (r.description as string) ?? "",
    color: r.color as string,
    keywords: (r.keywords as string[]) ?? [],
    position: [Number(r.pos_x), Number(r.pos_y), Number(r.pos_z)],
    sort: Number(r.sort),
  };
}

function masteryOf(r: Row): number {
  return mastery({
    confidence: Number(r.confidence),
    reviewCount: Number(r.review_count),
    intervalDays: Number(r.interval_days),
    lastReviewedAt: (r.last_reviewed_at as string) ?? null,
    createdAt: r.created_at as string,
  });
}

export function rowToNeuron(r: Row): Neuron {
  return {
    id: r.id as string,
    regionId: r.region_id as string,
    title: r.title as string,
    summary: (r.summary as string) ?? "",
    body: (r.body as string) ?? "",
    kind: r.kind as NodeKind,
    sourceType: r.source_type as SourceType,
    sourceUrl: (r.source_url as string) ?? null,
    tags: (r.tags as string[]) ?? [],
    concepts: (r.concepts as string[]) ?? [],
    status: r.status as NodeStatus,
    confidence: Number(r.confidence),
    reviewCount: Number(r.review_count),
    ease: Number(r.ease),
    intervalDays: Number(r.interval_days),
    lastReviewedAt: iso(r.last_reviewed_at),
    nextReviewAt: iso(r.next_review_at),
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
    attachments: (typeof r.attachments === "string" ? JSON.parse(r.attachments) : r.attachments) as Attachment[],
    mastery: masteryOf(r),
  };
}

function rowToLite(r: Row): NeuronLite {
  return {
    id: r.id as string,
    regionId: r.region_id as string,
    title: r.title as string,
    kind: r.kind as NodeKind,
    sourceType: r.source_type as SourceType,
    tags: (r.tags as string[]) ?? [],
    status: r.status as NodeStatus,
    mastery: masteryOf(r),
    createdAt: iso(r.created_at)!,
    lastReviewedAt: iso(r.last_reviewed_at),
    nextReviewAt: iso(r.next_review_at),
    degree: Number(r.degree ?? 0),
  };
}

function rowToEdge(r: Row): Synapse {
  return {
    id: r.id as string,
    sourceId: r.source_id as string,
    targetId: r.target_id as string,
    type: r.type as EdgeType,
    weight: Number(r.weight),
    status: r.status as EdgeStatus,
    reason: (r.reason as string) ?? null,
    createdAt: iso(r.created_at)!,
  };
}

const NODE_COLS = `id, region_id, title, summary, body, kind, source_type, source_url, tags, concepts, status,
  confidence, review_count, ease, interval_days, last_reviewed_at, next_review_at, attachments, created_at, updated_at`;
const LITE_COLS = `n.id, n.region_id, n.title, n.kind, n.source_type, n.tags, n.status, n.confidence, n.review_count,
  n.interval_days, n.last_reviewed_at, n.next_review_at, n.created_at`;

export class NotFoundError extends Error {
  status = 404;
}
export class ValidationError extends Error {
  status = 400;
}

async function db(): Promise<Db> {
  return getDb();
}

/* ───────────────────────── events ───────────────────────── */

export async function logEvent(type: string, nodeId: string | null, data: Record<string, unknown> = {}) {
  await (await db()).query(`INSERT INTO events (id, type, node_id, data) VALUES ($1, $2, $3, $4)`, [
    newId(),
    type,
    nodeId,
    JSON.stringify(data),
  ]);
}

/* ───────────────────────── regions ───────────────────────── */

export async function listRegions(): Promise<Region[]> {
  const rows = await (await db()).query(`SELECT * FROM regions ORDER BY sort, name`);
  return rows.map(rowToRegion);
}

export async function getRegion(id: string): Promise<Region> {
  const rows = await (await db()).query(`SELECT * FROM regions WHERE id = $1`, [id]);
  if (!rows[0]) throw new NotFoundError(`Region ${id} not found`);
  return rowToRegion(rows[0]);
}

export async function createRegion(input: {
  name: string;
  description?: string;
  color?: string;
  keywords?: string[];
  id?: string;
}): Promise<Region> {
  const name = input.name.trim();
  if (!name) throw new ValidationError("Region name is required");
  const d = await db();
  const [{ count }] = await d.query<{ count: number }>(`SELECT count(*)::int AS count FROM regions`);
  let id = input.id ?? slugify(name);
  const exists = await d.query(`SELECT 1 FROM regions WHERE id = $1`, [id]);
  if (exists.length) id = `${id}-${count + 1}`;
  const pos = slotFor(count);
  await d.query(
    `INSERT INTO regions (id, name, description, color, keywords, pos_x, pos_y, pos_z, sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [id, name, input.description ?? "", input.color ?? colorFor(count), input.keywords ?? [], pos[0], pos[1], pos[2], count],
  );
  await logEvent("region.created", null, { regionId: id, name });
  return getRegion(id);
}

export async function updateRegion(
  id: string,
  patch: Partial<Pick<Region, "name" | "description" | "color" | "keywords">>,
): Promise<Region> {
  const cur = await getRegion(id);
  await (await db()).query(`UPDATE regions SET name=$2, description=$3, color=$4, keywords=$5 WHERE id=$1`, [
    id,
    patch.name ?? cur.name,
    patch.description ?? cur.description,
    patch.color ?? cur.color,
    patch.keywords ?? cur.keywords,
  ]);
  return getRegion(id);
}

export async function deleteRegion(id: string, moveTo?: string): Promise<void> {
  const d = await db();
  const [{ count }] = await d.query<{ count: number }>(`SELECT count(*)::int AS count FROM nodes WHERE region_id=$1`, [id]);
  if (count > 0) {
    if (!moveTo) throw new ValidationError("Region is not empty; pass moveTo to move its neurons first");
    await getRegion(moveTo);
    await d.query(`UPDATE nodes SET region_id=$2 WHERE region_id=$1`, [id, moveTo]);
  }
  await d.query(`DELETE FROM regions WHERE id=$1`, [id]);
}

export async function regionStats(): Promise<RegionStats[]> {
  const d = await db();
  const regions = await listRegions();
  const rows = await d.query(`SELECT region_id, confidence, review_count, interval_days, last_reviewed_at, created_at, next_review_at FROM nodes WHERE status <> 'failed'`);
  const now = Date.now();
  return regions.map((r) => {
    const mine = rows.filter((x) => x.region_id === r.id);
    const ms = mine.map(masteryOf);
    return {
      ...r,
      nodeCount: mine.length,
      avgMastery: ms.length ? Math.round((ms.reduce((a, b) => a + b, 0) / ms.length) * 1000) / 1000 : 0,
      fadingCount: ms.filter((m) => m < FADING_THRESHOLD).length,
      dueCount: mine.filter((x) => x.next_review_at && new Date(x.next_review_at as string).getTime() <= now).length,
    };
  });
}

/* ───────────────────────── neurons ───────────────────────── */

export interface NeuronInput {
  regionId: string;
  title: string;
  summary?: string;
  body?: string;
  kind?: NodeKind;
  sourceType?: SourceType;
  sourceUrl?: string | null;
  tags?: string[];
  concepts?: string[];
  status?: NodeStatus;
  confidence?: number;
  attachments?: Attachment[];
  rawInput?: string | null;
  createdAt?: string;
  id?: string;
}

function cleanTags(tags: string[] | undefined): string[] {
  const out: string[] = [];
  for (const t of tags ?? []) {
    const v = t.trim().replace(/^#/, "").toLowerCase().replace(/\s+/g, "-").slice(0, 40);
    if (v && !out.includes(v)) out.push(v);
  }
  return out.slice(0, 12);
}

export async function createNeuron(input: NeuronInput): Promise<Neuron> {
  const title = input.title?.trim();
  if (!title) throw new ValidationError("Title is required");
  await getRegion(input.regionId);
  const kind = NODE_KINDS.includes(input.kind as NodeKind) ? input.kind! : "note";
  const id = input.id ?? newId();
  const created = input.createdAt ?? new Date().toISOString();
  await (await db()).query(
    `INSERT INTO nodes (id, region_id, title, summary, body, kind, source_type, source_url, tags, concepts, status,
       confidence, attachments, raw_input, created_at, updated_at, next_review_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$15, $15::timestamptz + interval '1 day')`,
    [
      id,
      input.regionId,
      title.slice(0, 200),
      input.summary ?? "",
      input.body ?? "",
      kind,
      input.sourceType ?? "manual",
      input.sourceUrl ?? null,
      cleanTags(input.tags),
      (input.concepts ?? []).slice(0, 16),
      input.status ?? "ready",
      Math.min(1, Math.max(0, input.confidence ?? 0.5)),
      JSON.stringify(input.attachments ?? []),
      input.rawInput ?? null,
      created,
    ],
  );
  await logEvent("node.created", id, { title, regionId: input.regionId, sourceType: input.sourceType ?? "manual" });
  return getNeuron(id);
}

export async function getNeuron(id: string): Promise<Neuron> {
  const rows = await (await db()).query(`SELECT ${NODE_COLS} FROM nodes WHERE id = $1`, [id]);
  if (!rows[0]) throw new NotFoundError(`Neuron ${id} not found`);
  return rowToNeuron(rows[0]);
}

export async function getRawInput(id: string): Promise<string | null> {
  const rows = await (await db()).query<{ raw_input: string | null }>(`SELECT raw_input FROM nodes WHERE id=$1`, [id]);
  return rows[0]?.raw_input ?? null;
}

export async function getNeuronDetail(id: string): Promise<NeuronDetail> {
  const n = await getNeuron(id);
  const region = await getRegion(n.regionId);
  const d = await db();
  const edges = (await d.query(`SELECT * FROM edges WHERE source_id=$1 OR target_id=$1 ORDER BY status, weight DESC`, [id])).map(rowToEdge);
  const otherIds = [...new Set(edges.map((e) => (e.sourceId === id ? e.targetId : e.sourceId)))];
  const others = otherIds.length
    ? (await d.query(`SELECT ${LITE_COLS} FROM nodes n WHERE n.id = ANY($1)`, [otherIds])).map(rowToLite)
    : [];
  const byId = new Map(others.map((o) => [o.id, o]));
  return {
    ...n,
    region,
    links: edges
      .map((edge) => {
        const otherId = edge.sourceId === id ? edge.targetId : edge.sourceId;
        const node = byId.get(otherId);
        return node ? { edge, node, direction: (edge.sourceId === id ? "out" : "in") as "out" | "in" } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null),
  };
}

export type NeuronPatch = Partial<
  Pick<Neuron, "regionId" | "title" | "summary" | "body" | "kind" | "tags" | "concepts" | "confidence" | "sourceUrl" | "status" | "attachments">
> & { statusDetail?: string | null };

export async function updateNeuron(id: string, patch: NeuronPatch): Promise<{ neuron: Neuron; textChanged: boolean }> {
  const cur = await getNeuron(id);
  if (patch.regionId && patch.regionId !== cur.regionId) await getRegion(patch.regionId);
  const next = {
    regionId: patch.regionId ?? cur.regionId,
    title: (patch.title ?? cur.title).trim().slice(0, 200) || cur.title,
    summary: patch.summary ?? cur.summary,
    body: patch.body ?? cur.body,
    kind: patch.kind && NODE_KINDS.includes(patch.kind) ? patch.kind : cur.kind,
    tags: patch.tags ? cleanTags(patch.tags) : cur.tags,
    concepts: patch.concepts ?? cur.concepts,
    confidence: patch.confidence != null ? Math.min(1, Math.max(0, patch.confidence)) : cur.confidence,
    sourceUrl: patch.sourceUrl !== undefined ? patch.sourceUrl : cur.sourceUrl,
    status: patch.status ?? cur.status,
    attachments: patch.attachments ?? cur.attachments,
  };
  await (await db()).query(
    `UPDATE nodes SET region_id=$2, title=$3, summary=$4, body=$5, kind=$6, tags=$7, concepts=$8, confidence=$9,
       source_url=$10, status=$11, attachments=$12, status_detail=$13, updated_at=now() WHERE id=$1`,
    [
      id,
      next.regionId,
      next.title,
      next.summary,
      next.body,
      next.kind,
      next.tags,
      next.concepts,
      next.confidence,
      next.sourceUrl,
      next.status,
      JSON.stringify(next.attachments),
      patch.statusDetail ?? null,
    ],
  );
  const textChanged =
    next.title !== cur.title || next.summary !== cur.summary || next.body !== cur.body || next.tags.join() !== cur.tags.join();
  if (textChanged || next.regionId !== cur.regionId) await logEvent("node.updated", id, { title: next.title });
  return { neuron: await getNeuron(id), textChanged };
}

export async function deleteNeuron(id: string): Promise<void> {
  const n = await getNeuron(id);
  await (await db()).query(`DELETE FROM nodes WHERE id=$1`, [id]);
  await logEvent("node.deleted", null, { id, title: n.title });
}

export async function setEmbedding(id: string, vec: number[]): Promise<void> {
  await (await db()).query(`UPDATE nodes SET embedding=$2, embedding_model=$3 WHERE id=$1`, [id, toPgVector(vec), embeddingModel()]);
}

export async function nodesMissingEmbeddings(): Promise<Array<Pick<Neuron, "id" | "title" | "summary" | "tags" | "concepts" | "body">>> {
  const rows = await (await db()).query(
    `SELECT id, title, summary, tags, concepts, body FROM nodes WHERE embedding IS NULL OR embedding_model IS DISTINCT FROM $1`,
    [embeddingModel()],
  );
  return rows.map((r) => ({
    id: r.id as string,
    title: r.title as string,
    summary: r.summary as string,
    tags: r.tags as string[],
    concepts: r.concepts as string[],
    body: r.body as string,
  }));
}

export async function listNeuronsLite(): Promise<NeuronLite[]> {
  const rows = await (await db()).query(
    `SELECT ${LITE_COLS},
       (SELECT count(*) FROM edges e WHERE (e.source_id = n.id OR e.target_id = n.id) AND e.status='confirmed')::int AS degree
     FROM nodes n ORDER BY n.created_at`,
  );
  return rows.map(rowToLite);
}

export async function listNeurons(opts: { regionId?: string; limit?: number; offset?: number } = {}): Promise<Neuron[]> {
  const params: unknown[] = [];
  let where = "";
  if (opts.regionId) {
    params.push(opts.regionId);
    where = `WHERE region_id = $1`;
  }
  params.push(opts.limit ?? 10000, opts.offset ?? 0);
  const rows = await (await db()).query(
    `SELECT ${NODE_COLS} FROM nodes ${where} ORDER BY created_at LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return rows.map(rowToNeuron);
}

export async function findByTitle(title: string): Promise<Neuron | null> {
  const rows = await (await db()).query(`SELECT ${NODE_COLS} FROM nodes WHERE lower(title) = lower($1) LIMIT 1`, [title.trim()]);
  return rows[0] ? rowToNeuron(rows[0]) : null;
}

/* ───────────────────────── search primitives ───────────────────────── */

export interface Scored {
  id: string;
  score: number;
}

export async function vectorSearch(vec: number[], k = 10, excludeIds: string[] = []): Promise<Scored[]> {
  const rows = await (await db()).query<{ id: string; score: number }>(
    `SELECT id, 1 - (embedding <=> $1::vector) AS score FROM nodes
     WHERE embedding IS NOT NULL AND embedding_model = $2 AND NOT (id = ANY($3)) AND status <> 'failed'
     ORDER BY embedding <=> $1::vector LIMIT $4`,
    [toPgVector(vec), embeddingModel(), excludeIds, k],
  );
  return rows.map((r) => ({ id: r.id, score: Number(r.score) }));
}

export async function keywordSearch(q: string, k = 10): Promise<Scored[]> {
  const query = q.trim();
  if (!query) return [];
  const d = await db();
  const rows = await d.query<{ id: string; score: number }>(
    `SELECT id, ts_rank_cd(search, websearch_to_tsquery('english', $1)) AS score FROM nodes
     WHERE search @@ websearch_to_tsquery('english', $1) ORDER BY score DESC LIMIT $2`,
    [query, k],
  );
  if (rows.length) return rows.map((r) => ({ id: r.id, score: Number(r.score) }));
  // OR-semantics fallback so "aoss migration gotchas" still matches partial notes
  const words = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
  if (!words.length) return [];
  const orRows = await d.query<{ id: string; score: number }>(
    `SELECT id, ts_rank_cd(search, to_tsquery('english', $1)) AS score FROM nodes
     WHERE search @@ to_tsquery('english', $1) ORDER BY score DESC LIMIT $2`,
    [words.map((w) => `${w}:*`).join(" | "), k],
  );
  return orRows.map((r) => ({ id: r.id, score: Number(r.score) }));
}

/** Title prefix/substring search for the command palette. */
export async function titleSearch(q: string, k = 20): Promise<NeuronLite[]> {
  const rows = await (await db()).query(
    `SELECT ${LITE_COLS}, 0 AS degree FROM nodes n
     WHERE n.title ILIKE $1 OR $2 = ANY(n.tags) ORDER BY (n.title ILIKE $3) DESC, length(n.title) LIMIT $4`,
    [`%${q}%`, q.toLowerCase(), `${q}%`, k],
  );
  return rows.map(rowToLite);
}

export async function getEmbedding(id: string): Promise<number[] | null> {
  const rows = await (await db()).query<{ e: string | null }>(`SELECT embedding::text AS e FROM nodes WHERE id=$1 AND embedding_model=$2`, [
    id,
    embeddingModel(),
  ]);
  return rows[0]?.e ? (JSON.parse(rows[0].e) as number[]) : null;
}

/* ───────────────────────── synapses ───────────────────────── */

export async function listEdges(): Promise<Synapse[]> {
  return (await (await db()).query(`SELECT * FROM edges ORDER BY created_at`)).map(rowToEdge);
}

export async function edgesAmong(ids: string[]): Promise<Synapse[]> {
  if (!ids.length) return [];
  return (await (await db()).query(`SELECT * FROM edges WHERE source_id = ANY($1) AND target_id = ANY($1)`, [ids])).map(rowToEdge);
}

export async function edgesTouching(ids: string[], status?: EdgeStatus): Promise<Synapse[]> {
  if (!ids.length) return [];
  const rows = await (await db()).query(
    `SELECT * FROM edges WHERE (source_id = ANY($1) OR target_id = ANY($1)) ${status ? `AND status = '${status === "confirmed" ? "confirmed" : "suggested"}'` : ""}`,
    [ids],
  );
  return rows.map(rowToEdge);
}

export async function createEdge(input: {
  sourceId: string;
  targetId: string;
  type?: EdgeType;
  weight?: number;
  status?: EdgeStatus;
  reason?: string | null;
  createdAt?: string;
}): Promise<Synapse> {
  if (input.sourceId === input.targetId) throw new ValidationError("A neuron cannot link to itself");
  const type = EDGE_TYPES.includes(input.type as EdgeType) ? input.type! : "related";
  await getNeuron(input.sourceId);
  await getNeuron(input.targetId);
  const d = await db();
  // Treat "related"/"contrasts_with" as undirected for de-duplication.
  const existing = await d.query(
    `SELECT * FROM edges WHERE type=$3 AND ((source_id=$1 AND target_id=$2) OR ($4 AND source_id=$2 AND target_id=$1))`,
    [input.sourceId, input.targetId, type, type === "related" || type === "contrasts_with"],
  );
  if (existing[0]) {
    const e = rowToEdge(existing[0]);
    if (e.status === "suggested" && input.status === "confirmed") return confirmEdge(e.id);
    return e;
  }
  const id = newId();
  await d.query(
    `INSERT INTO edges (id, source_id, target_id, type, weight, status, reason, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      id,
      input.sourceId,
      input.targetId,
      type,
      Math.min(1, Math.max(0.05, input.weight ?? 1)),
      input.status ?? "confirmed",
      input.reason ?? null,
      input.createdAt ?? new Date().toISOString(),
    ],
  );
  if ((input.status ?? "confirmed") === "confirmed") await logEvent("edge.created", input.sourceId, { edgeId: id, target: input.targetId, type });
  return getEdge(id);
}

export async function getEdge(id: string): Promise<Synapse> {
  const rows = await (await db()).query(`SELECT * FROM edges WHERE id=$1`, [id]);
  if (!rows[0]) throw new NotFoundError(`Synapse ${id} not found`);
  return rowToEdge(rows[0]);
}

export async function confirmEdge(id: string): Promise<Synapse> {
  const e = await getEdge(id);
  await (await db()).query(`UPDATE edges SET status='confirmed', created_at=now() WHERE id=$1`, [id]);
  await logEvent("edge.created", e.sourceId, { edgeId: id, target: e.targetId, type: e.type, confirmed: true });
  return getEdge(id);
}

export async function updateEdge(id: string, patch: { type?: EdgeType; weight?: number; reason?: string | null }): Promise<Synapse> {
  const e = await getEdge(id);
  await (await db()).query(`UPDATE edges SET type=$2, weight=$3, reason=$4 WHERE id=$1`, [
    id,
    patch.type && EDGE_TYPES.includes(patch.type) ? patch.type : e.type,
    patch.weight ?? e.weight,
    patch.reason !== undefined ? patch.reason : e.reason,
  ]);
  return getEdge(id);
}

export async function deleteEdge(id: string): Promise<void> {
  await (await db()).query(`DELETE FROM edges WHERE id=$1`, [id]);
}

/* ───────────────────────── reviews ───────────────────────── */

export async function dueNeurons(limit = 20): Promise<Neuron[]> {
  const rows = await (await db()).query(
    `SELECT ${NODE_COLS} FROM nodes WHERE status='ready' AND (next_review_at IS NULL OR next_review_at <= now())
     ORDER BY next_review_at NULLS FIRST LIMIT $1`,
    [limit * 3],
  );
  // weakest first so fading knowledge is rescued before it is gone
  return rows
    .map(rowToNeuron)
    .sort((a, b) => a.mastery - b.mastery)
    .slice(0, limit);
}

export async function recordReview(id: string, grade: Grade): Promise<Neuron> {
  if (![1, 2, 3, 4, 5].includes(grade)) throw new ValidationError("grade must be 1–5");
  const n = await getNeuron(id);
  const s = schedule({ ease: n.ease, intervalDays: n.intervalDays, reviewCount: n.reviewCount, confidence: n.confidence }, grade);
  const d = await db();
  await d.query(
    `UPDATE nodes SET ease=$2, interval_days=$3, review_count=$4, confidence=$5, last_reviewed_at=$6, next_review_at=$7 WHERE id=$1`,
    [id, s.ease, s.intervalDays, s.reviewCount, s.confidence, s.lastReviewedAt.toISOString(), s.nextReviewAt.toISOString()],
  );
  const after = await getNeuron(id);
  await d.query(`INSERT INTO reviews (id, node_id, grade, mastery_before, mastery_after) VALUES ($1,$2,$3,$4,$5)`, [
    newId(),
    id,
    grade,
    n.mastery,
    after.mastery,
  ]);
  await logEvent("node.reviewed", id, { grade });
  return after;
}

/* ───────────────────────── settings ───────────────────────── */

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const rows = await (await db()).query<{ value: T }>(`SELECT value FROM settings WHERE key=$1`, [key]);
  return rows[0] ? (rows[0].value as T) : fallback;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await (await db()).query(`INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [
    key,
    JSON.stringify(value),
  ]);
}

/* ───────────────────────── the whole brain ───────────────────────── */

export async function brainPayload(): Promise<BrainPayload> {
  const [regions, nodes, edges] = await Promise.all([regionStats(), listNeuronsLite(), listEdges()]);
  const now = Date.now();
  const weekAgo = now - 7 * 86_400_000;
  const ms = nodes.map((n) => n.mastery);
  return {
    regions,
    nodes,
    edges,
    stats: {
      neurons: nodes.length,
      synapses: edges.filter((e) => e.status === "confirmed").length,
      suggested: edges.filter((e) => e.status === "suggested").length,
      dueReviews: nodes.filter((n) => n.status === "ready" && (!n.nextReviewAt || new Date(n.nextReviewAt).getTime() <= now)).length,
      fading: nodes.filter((n) => n.mastery < FADING_THRESHOLD).length,
      avgMastery: ms.length ? Math.round((ms.reduce((a, b) => a + b, 0) / ms.length) * 1000) / 1000 : 0,
      learnedThisWeek: nodes.filter((n) => new Date(n.createdAt).getTime() >= weekAgo).length,
    },
    ai: { enabled: config.aiEnabled, model: config.aiEnabled ? config.model : null, embeddings: embeddingModel() },
  };
}

export async function regionGraph(regionId: string): Promise<{ region: Region; nodes: NeuronLite[]; edges: Synapse[] }> {
  const region = await getRegion(regionId);
  const rows = await (await db()).query(
    `SELECT ${LITE_COLS},
       (SELECT count(*) FROM edges e WHERE (e.source_id = n.id OR e.target_id = n.id) AND e.status='confirmed')::int AS degree
     FROM nodes n WHERE n.region_id = $1 ORDER BY n.created_at`,
    [regionId],
  );
  const nodes = rows.map(rowToLite);
  return { region, nodes, edges: await edgesTouching(nodes.map((n) => n.id)) };
}

export async function countNeurons(): Promise<number> {
  const [{ count }] = await (await db()).query<{ count: number }>(`SELECT count(*)::int AS count FROM nodes`);
  return count;
}

export async function countRegions(): Promise<number> {
  const [{ count }] = await (await db()).query<{ count: number }>(`SELECT count(*)::int AS count FROM regions`);
  return count;
}

export async function rawQuery<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db()).query<T>(sql, params);
}
