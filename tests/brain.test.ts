import { beforeAll, describe, expect, it } from "vitest";
import { freshBrain } from "./setup";
import * as repo from "@/lib/repo";
import { seedDemo } from "@/lib/seed";
import { capture } from "@/lib/enrich";
import { ask, retrieve } from "@/lib/retrieval";
import { findGaps, reviewCards, weeklyReport } from "@/lib/insights";
import { dump, exportZip, importDump, importMarkdown, readZip } from "@/lib/portability";
import { createMemoryDb, useDb } from "@/lib/db";

beforeAll(async () => {
  await freshBrain();
  await seedDemo();
});

describe("demo brain", () => {
  it("seeds regions, neurons, synapses and embeddings", async () => {
    const b = await repo.brainPayload();
    expect(b.regions.length).toBe(5);
    expect(b.nodes.length).toBeGreaterThan(40);
    expect(b.stats.synapses).toBeGreaterThan(40);
    expect(b.stats.suggested).toBe(3);
    expect(b.stats.fading).toBeGreaterThan(0);
    expect(b.nodes.every((n) => n.mastery >= 0 && n.mastery <= 1)).toBe(true);
    expect((await repo.nodesMissingEmbeddings()).length).toBe(0);
  });

  it("is idempotent", async () => {
    const before = await repo.countNeurons();
    await seedDemo();
    expect(await repo.countNeurons()).toBe(before);
  });
});

describe("retrieval (GraphRAG)", () => {
  it("finds AOSS migration knowledge and expands along synapses", async () => {
    const { items, hops } = await retrieve("What do I know about AOSS migrations?");
    const titles = items.map((i) => i.neuron.title);
    expect(titles[0]).toMatch(/AOSS|OpenSearch Serverless/);
    expect(titles.some((t) => t.includes("migration checklist"))).toBe(true);
    expect(items.some((i) => i.via === "graph")).toBe(true);
    expect(hops.length).toBeGreaterThan(0);
  });

  it("streams an offline answer with citations", async () => {
    const events = [];
    for await (const e of ask("How do I fix DynamoDB throttling?")) events.push(e);
    expect(events[0].type).toBe("context");
    const text = events.filter((e) => e.type === "delta").map((e) => (e as { text: string }).text).join("");
    expect(text).toMatch(/\[\d+]/);
    expect(events.at(-1)).toEqual({ type: "done", usedAi: false });
  });
});

describe("capture pipeline (offline)", () => {
  it("enriches a note: title, region, tags, embedding and suggested links", async () => {
    const n = await capture({
      text: "TIL: DynamoDB GSI writes can throttle the base table when the GSI is under-provisioned. Keep GSI capacity >= table capacity.",
      wait: true,
    });
    expect(n.status).toBe("ready");
    expect(n.regionId).toBe("cloud-aws");
    expect(n.title).toMatch(/DynamoDB GSI writes/);
    expect(n.summary.length).toBeGreaterThan(10);
    expect(n.tags.length).toBeGreaterThan(0);
    const d = await repo.getNeuronDetail(n.id);
    expect(d.links.some((l) => l.edge.status === "suggested")).toBe(true);
  });

  it("confirms a suggested synapse", async () => {
    const edges = (await repo.listEdges()).filter((e) => e.status === "suggested");
    const e = await repo.confirmEdge(edges[0].id);
    expect(e.status).toBe("confirmed");
  });
});

describe("reviews, gaps and weekly report", () => {
  it("serves due cards and reschedules after a grade", async () => {
    const cards = await reviewCards(5, false);
    expect(cards.length).toBeGreaterThan(0);
    const before = cards[0].node;
    const after = await repo.recordReview(before.id, 5);
    expect(after.reviewCount).toBe(before.reviewCount + 1);
    expect(new Date(after.nextReviewAt!).getTime()).toBeGreaterThan(Date.now());
    expect(after.mastery).toBeGreaterThan(before.mastery);
  });

  it("detects the GSI → LSI gap", async () => {
    const gaps = await findGaps(false);
    expect(gaps.some((g) => g.concept === "LSI" && g.source === "pair")).toBe(true);
  });

  it("builds a weekly report", async () => {
    const r = await weeklyReport();
    expect(r.grew.length).toBeGreaterThan(0);
    expect(r.markdown).toContain("# Brain report");
    expect(r.streakDays).toBeGreaterThanOrEqual(1);
  });
});

describe("portability", () => {
  it("exports an Obsidian vault + JSON and re-imports losslessly", async () => {
    const zip = await exportZip();
    const files = readZip(zip);
    expect(files.some((f) => f.path === "Cortex/cortex.json")).toBe(true);
    const md = files.find((f) => f.path.includes("AOSS migration checklist"))!;
    expect(md.content).toMatch(/^---\nid: /);
    expect(md.content).toContain("[[OpenSearch Serverless (AOSS) basics]]");

    const original = await dump();
    const other = await createMemoryDb();
    useDb(other);
    const res = await importDump(JSON.parse(files.find((f) => f.path === "Cortex/cortex.json")!.content));
    expect(res.neurons).toBe(original.neurons.length);
    expect((await repo.listEdges()).length).toBe(original.synapses.length);
  });

  it("imports loose Markdown with wikilinks", async () => {
    const res = await importMarkdown([
      { path: "vault/Cloud & AWS/Alpha note.md", content: "# Alpha note\n\n> Alpha summary.\n\nLinks to [[Beta note]]." },
      { path: "vault/Cloud & AWS/Beta note.md", content: "---\ntitle: \"Beta note\"\ntags: [x, y]\n---\n# Beta note\n\n> Beta summary.\n\nBody." },
    ]);
    expect(res.neurons).toBe(2);
    expect(res.synapses).toBe(1);
  });
});
