import { strToU8, zipSync, unzipSync, strFromU8 } from "fflate";
import { enqueue, reembed } from "./enrich";
import * as repo from "./repo";

import type { EdgeType, Neuron, Region, Synapse } from "./types";
import { EDGE_LABELS } from "./types";

/**
 * Never locked in: export everything as an Obsidian-compatible vault
 * (one Markdown file per neuron, YAML front-matter, [[wikilinks]]) plus a
 * lossless cortex.json that can be imported back.
 */

export interface CortexDump {
  format: "cortex";
  version: 1;
  exportedAt: string;
  regions: Region[];
  neurons: Neuron[];
  synapses: Synapse[];
}

export async function dump(): Promise<CortexDump> {
  return {
    format: "cortex",
    version: 1,
    exportedAt: new Date().toISOString(),
    regions: await repo.listRegions(),
    neurons: await repo.listNeurons(),
    synapses: await repo.listEdges(),
  };
}

const yamlStr = (s: string) => JSON.stringify(s);

function fileName(title: string): string {
  return title.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) || "Untitled";
}

export function toMarkdown(n: Neuron, region: Region, links: Array<{ title: string; type: EdgeType; out: boolean; suggested: boolean }>): string {
  const fm = [
    "---",
    `id: ${n.id}`,
    `title: ${yamlStr(n.title)}`,
    `region: ${yamlStr(region.name)}`,
    `kind: ${n.kind}`,
    `tags: [${n.tags.map(yamlStr).join(", ")}]`,
    `concepts: [${n.concepts.map(yamlStr).join(", ")}]`,
    n.sourceUrl ? `source: ${yamlStr(n.sourceUrl)}` : null,
    `mastery: ${n.mastery}`,
    `confidence: ${n.confidence}`,
    `reviews: ${n.reviewCount}`,
    n.lastReviewedAt ? `last_reviewed: ${n.lastReviewedAt}` : null,
    n.nextReviewAt ? `next_review: ${n.nextReviewAt}` : null,
    `created: ${n.createdAt}`,
    `updated: ${n.updatedAt}`,
    "---",
  ].filter(Boolean);
  const parts = [fm.join("\n"), "", `# ${n.title}`, ""];
  if (n.summary) parts.push(`> ${n.summary.replace(/\n/g, "\n> ")}`, "");
  if (n.body) parts.push(n.body, "");
  const confirmed = links.filter((l) => !l.suggested);
  if (confirmed.length) {
    parts.push("## Links", "");
    for (const l of confirmed) parts.push(`- ${l.out ? EDGE_LABELS[l.type] : `← ${EDGE_LABELS[l.type]}`} [[${fileName(l.title)}]]`);
    parts.push("");
  }
  return parts.join("\n");
}

export async function exportZip(): Promise<Uint8Array> {
  const d = await dump();
  const regionById = new Map(d.regions.map((r) => [r.id, r]));
  const nodeById = new Map(d.neurons.map((n) => [n.id, n]));
  const files: Record<string, Uint8Array> = {};
  const used = new Set<string>();

  for (const n of d.neurons) {
    const region = regionById.get(n.regionId)!;
    const links = d.synapses
      .filter((e) => e.sourceId === n.id || e.targetId === n.id)
      .map((e) => {
        const out = e.sourceId === n.id;
        const other = nodeById.get(out ? e.targetId : e.sourceId);
        return other ? { title: other.title, type: e.type, out, suggested: e.status === "suggested" } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    let path = `Cortex/${fileName(region.name)}/${fileName(n.title)}.md`;
    for (let i = 2; used.has(path.toLowerCase()); i++) path = `Cortex/${fileName(region.name)}/${fileName(n.title)} ${i}.md`;
    used.add(path.toLowerCase());
    files[path] = strToU8(toMarkdown(n, region, links));
  }
  files["Cortex/cortex.json"] = strToU8(JSON.stringify(d, null, 2));
  files["Cortex/README.md"] = strToU8(
    `# Cortex export\n\nExported ${d.exportedAt}: ${d.neurons.length} neurons in ${d.regions.length} regions, ${d.synapses.length} synapses.\n\n` +
      `- Open this folder as an Obsidian vault: links between notes are [[wikilinks]].\n` +
      `- \`cortex.json\` is a lossless copy you can import back into Cortex (Settings → Import).\n`,
  );
  return zipSync(files, { level: 6 });
}

/* ───────────────────────── import ───────────────────────── */

export async function importDump(d: CortexDump): Promise<{ regions: number; neurons: number; synapses: number }> {
  if (d.format !== "cortex") throw new repo.ValidationError("Not a Cortex export");
  const existingRegions = new Map((await repo.listRegions()).map((r) => [r.id, r]));
  const regionMap = new Map<string, string>();
  let regions = 0;
  for (const r of d.regions) {
    const byName = [...existingRegions.values()].find((x) => x.name.toLowerCase() === r.name.toLowerCase());
    if (existingRegions.has(r.id)) regionMap.set(r.id, r.id);
    else if (byName) regionMap.set(r.id, byName.id);
    else {
      const created = await repo.createRegion({ id: r.id, name: r.name, description: r.description, color: r.color, keywords: r.keywords });
      regionMap.set(r.id, created.id);
      regions++;
    }
  }
  let neurons = 0;
  for (const n of d.neurons) {
    try {
      await repo.getNeuron(n.id);
      continue; // keep what you already have
    } catch {
      /* not present */
    }
    await repo.createNeuron({
      id: n.id,
      regionId: regionMap.get(n.regionId) ?? [...regionMap.values()][0],
      title: n.title,
      summary: n.summary,
      body: n.body,
      kind: n.kind,
      sourceType: n.sourceType,
      sourceUrl: n.sourceUrl,
      tags: n.tags,
      concepts: n.concepts,
      confidence: n.confidence,
      createdAt: n.createdAt,
      status: "ready",
    });
    await repo.rawQuery(
      `UPDATE nodes SET review_count=$2, ease=$3, interval_days=$4, last_reviewed_at=$5, next_review_at=$6 WHERE id=$1`,
      [n.id, n.reviewCount, n.ease, n.intervalDays, n.lastReviewedAt, n.nextReviewAt],
    );
    await reembed(n.id);
    neurons++;
  }
  let synapses = 0;
  for (const e of d.synapses) {
    try {
      await repo.createEdge({ sourceId: e.sourceId, targetId: e.targetId, type: e.type, weight: e.weight, status: e.status, reason: e.reason, createdAt: e.createdAt });
      synapses++;
    } catch {
      /* endpoint missing */
    }
  }
  return { regions, neurons, synapses };
}

function parseFrontmatter(md: string): { meta: Record<string, string>; body: string } {
  const m = md.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: md };
  const meta: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  return { meta, body: m[2] };
}

function parseYamlList(v: string | undefined): string[] {
  if (!v) return [];
  const inner = v.replace(/^\[|\]$/g, "");
  return inner
    .split(",")
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

/** Import loose Markdown notes (e.g. from Obsidian). Each becomes a neuron; [[wikilinks]] become synapses. */
export async function importMarkdown(files: Array<{ path: string; content: string }>): Promise<{ neurons: number; synapses: number }> {
  const regions = await repo.listRegions();
  const created: Array<{ id: string; title: string; links: string[] }> = [];
  for (const f of files) {
    if (!f.path.toLowerCase().endsWith(".md") || /readme\.md$/i.test(f.path)) continue;
    const { meta, body } = parseFrontmatter(f.content);
    const titleFromBody = body.match(/^#\s+(.+)$/m)?.[1];
    const title = (meta.title ? meta.title.replace(/^"|"$/g, "") : null) ?? titleFromBody ?? f.path.split("/").pop()!.replace(/\.md$/i, "");
    if (await repo.findByTitle(title)) continue;
    const folder = f.path.split("/").slice(-2, -1)[0];
    const regionName = meta.region?.replace(/^"|"$/g, "") ?? folder;
    let region = regions.find((r) => r.name.toLowerCase() === regionName?.toLowerCase());
    if (!region && regionName && regionName !== "Cortex") {
      region = await repo.createRegion({ name: regionName });
      regions.push(region);
    }
    const cleanBody = body
      .replace(/^#\s+.+\n+/, "")
      .replace(/^> .+(\n> .+)*\n*/, "")
      .replace(/\n## Links\n[\s\S]*$/, "")
      .trim();
    const summary = body.match(/^> (.+(?:\n> .+)*)/m)?.[1].replace(/\n> /g, " ") ?? "";
    const n = await repo.createNeuron({
      regionId: region?.id ?? regions[0].id,
      title,
      summary,
      body: cleanBody,
      tags: parseYamlList(meta.tags),
      concepts: parseYamlList(meta.concepts),
      sourceType: "import",
      sourceUrl: meta.source?.replace(/^"|"$/g, "") ?? null,
      status: summary ? "ready" : "enriching",
      rawInput: JSON.stringify({ text: cleanBody, url: null, hint: null, attachmentId: null, title, regionLocked: Boolean(region) }),
    });
    if (n.status === "enriching") enqueue(n.id);
    else await reembed(n.id);
    created.push({ id: n.id, title, links: [...body.matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?]]/g)].map((m) => m[1].trim()) });
  }
  let synapses = 0;
  for (const c of created) {
    for (const l of c.links) {
      const target = await repo.findByTitle(l);
      if (target && target.id !== c.id) {
        await repo.createEdge({ sourceId: c.id, targetId: target.id, type: "related" }).catch(() => undefined);
        synapses++;
      }
    }
  }
  return { neurons: created.length, synapses };
}

export function readZip(data: Uint8Array): Array<{ path: string; content: string }> {
  const out: Array<{ path: string; content: string }> = [];
  for (const [path, bytes] of Object.entries(unzipSync(data))) {
    if (path.endsWith("/")) continue;
    out.push({ path, content: strFromU8(bytes) });
  }
  return out;
}

