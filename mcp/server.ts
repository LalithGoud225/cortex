/**
 * Cortex MCP server: lets Claude Code, Claude Desktop or any MCP client read from and
 * write to your brain. It talks to a running Cortex instance over HTTP, so the web app
 * and your agents always see the same brain.
 *
 *   CORTEX_URL            where Cortex runs (default http://localhost:3000)
 *   CORTEX_ACCESS_TOKEN   the passphrase, if you set one on the server
 *
 * Run: npm run mcp   (stdio transport)
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const BASE = (process.env.CORTEX_URL ?? "http://localhost:3000").replace(/\/$/, "");
const TOKEN = process.env.CORTEX_ACCESS_TOKEN;

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (TOKEN) headers.set("authorization", `Bearer ${TOKEN}`);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers });
  } catch {
    throw new Error(`Cortex isn't reachable at ${BASE}. Start it with \`npm run dev\` or set CORTEX_URL.`);
  }
  if (res.status === 401) throw new Error("Cortex rejected the request: set CORTEX_ACCESS_TOKEN to your passphrase.");
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Cortex ${res.status}: ${detail.slice(0, 300)}`);
  }
  return (await res.json()) as T;
}

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const pct = (m: number) => `${Math.round(m * 100)}%`;

interface Hit { id: string; title: string; summary: string; regionId: string; tags: string[]; mastery: number; score?: number; via?: string }
interface Neuron { id: string; title: string; summary: string; body: string; regionId: string; kind: string; tags: string[]; mastery: number; sourceUrl: string | null; status: string; nextReviewAt: string | null }
interface Detail extends Neuron {
  region?: { name: string };
  links?: Array<{ edge: { type: string; status: string }; node: { id: string; title: string }; direction: "out" | "in" }>;
}

const server = new McpServer({ name: "cortex", version: "1.0.0" });

server.registerTool(
  "search_brain",
  {
    title: "Search my brain",
    description:
      "Hybrid semantic + keyword + graph search over the user's personal knowledge base (their 'second brain'). " +
      "Use it before answering questions about things the user has worked on, learned or noted. Returns neuron ids, titles, summaries and mastery.",
    inputSchema: { query: z.string().min(1).describe("What to look for, in natural language"), limit: z.number().int().min(1).max(30).optional() },
    annotations: { readOnlyHint: true },
  },
  async ({ query, limit }) => {
    const hits = await call<Hit[]>(`/api/search?q=${encodeURIComponent(query)}&k=${limit ?? 8}`);
    if (!hits.length) return text(`Nothing in the brain matches "${query}".`);
    return text(hits.map((h, i) => `${i + 1}. ${h.title} (id: ${h.id}, region: ${h.regionId}, mastery ${pct(h.mastery)}${h.via ? `, via ${h.via}` : ""})\n   ${h.summary}`).join("\n"));
  },
);

server.registerTool(
  "ask_brain",
  {
    title: "Ask my brain",
    description:
      "Ask a question and get an answer grounded only in the user's own notes (GraphRAG), with numbered citations to neurons. " +
      "Prefer this to search_brain when you want a synthesized answer.",
    inputSchema: { question: z.string().min(1) },
    annotations: { readOnlyHint: true },
  },
  async ({ question }) => {
    const headers = new Headers({ "content-type": "application/json" });
    if (TOKEN) headers.set("authorization", `Bearer ${TOKEN}`);
    const res = await fetch(`${BASE}/api/ask`, { method: "POST", headers, body: JSON.stringify({ question }) }).catch(() => null);
    if (!res?.ok || !res.body) throw new Error(`Cortex ask failed (${res?.status ?? "unreachable"})`);
    let answer = "";
    let sources: string[] = [];
    const lines = (await res.text()).split("\n").filter(Boolean);
    for (const line of lines) {
      const ev = JSON.parse(line) as { type: string; text?: string; message?: string; citations?: Array<{ index: number; id: string; title: string }> };
      if (ev.type === "delta") answer += ev.text ?? "";
      if (ev.type === "context") sources = (ev.citations ?? []).map((c) => `[${c.index}] ${c.title} (id: ${c.id})`);
      if (ev.type === "error") throw new Error(ev.message);
    }
    return text(`${answer.trim()}\n\nSources:\n${sources.join("\n") || "(none)"}`);
  },
);

server.registerTool(
  "get_neuron",
  {
    title: "Read a neuron",
    description: "Read one piece of knowledge in full (Markdown body, tags, mastery and its links) by id.",
    inputSchema: { id: z.string().min(1) },
    annotations: { readOnlyHint: true },
  },
  async ({ id }) => {
    const n = await call<Detail>(`/api/nodes/${encodeURIComponent(id)}`);
    const links = (n.links ?? []).map(
      (l) => `- ${l.direction === "in" ? "← " : ""}${l.edge.type}${l.edge.status === "suggested" ? " (suggested)" : ""}: ${l.node.title} (id: ${l.node.id})`,
    );
    return text(
      [
        `# ${n.title}`,
        `Region: ${n.region?.name ?? n.regionId} · kind: ${n.kind} · mastery ${pct(n.mastery)}${n.tags.length ? ` · tags: ${n.tags.join(", ")}` : ""}`,
        n.sourceUrl ? `Source: ${n.sourceUrl}` : "",
        "",
        n.summary,
        "",
        n.body,
        links.length ? `\n## Links\n${links.join("\n")}` : "",
      ].join("\n"),
    );
  },
);

server.registerTool(
  "capture_knowledge",
  {
    title: "Capture knowledge",
    description:
      "Save something worth remembering into the user's brain: a lesson learned, a fix, a decision, a concept, or a URL to digest. " +
      "Cortex files it into the right region, tags it and links it to related knowledge. Only capture what the user asked to keep, or a lesson they would clearly want saved.",
    inputSchema: {
      text: z.string().optional().describe("The knowledge, in Markdown. Keep the user's own words."),
      url: z.string().url().optional().describe("A web page or PDF to fetch and digest instead of / in addition to text"),
      title: z.string().optional(),
      tags: z.array(z.string()).optional(),
      regionId: z.string().optional().describe("Force a region id (otherwise chosen automatically)"),
    },
  },
  async (args) => {
    if (!args.text && !args.url) throw new Error("Give text or url.");
    const n = await call<Neuron>(`/api/capture`, { method: "POST", body: JSON.stringify({ ...args, wait: true, source: "mcp" }) });
    return text(`Captured "${n.title}" (id: ${n.id}) in region ${n.regionId}. ${n.summary}`);
  },
);

server.registerTool(
  "link_neurons",
  {
    title: "Link two neurons",
    description: "Create a synapse (relationship) between two neurons.",
    inputSchema: {
      sourceId: z.string(),
      targetId: z.string(),
      type: z.enum(["related", "depends_on", "part_of", "learned_from", "contrasts_with", "used_in"]).optional(),
      reason: z.string().optional(),
    },
  },
  async (args) => {
    const e = await call<{ id: string; type: string }>(`/api/edges`, { method: "POST", body: JSON.stringify({ ...args, type: args.type ?? "related" }) });
    return text(`Linked (${e.type}), synapse id ${e.id}.`);
  },
);

server.registerTool(
  "list_due_reviews",
  {
    title: "Due reviews",
    description: "List knowledge that is due for spaced-repetition review, with a question for each. Use it to quiz the user.",
    inputSchema: { limit: z.number().int().min(1).max(30).optional() },
    annotations: { readOnlyHint: true },
  },
  async ({ limit }) => {
    const cards = await call<Array<{ node: Neuron; question: string; answer: string }>>(`/api/reviews/due?limit=${limit ?? 5}`);
    if (!cards.length) return text("Nothing is due. The brain is fresh.");
    return text(cards.map((c, i) => `${i + 1}. ${c.node.title} (id: ${c.node.id}, mastery ${pct(c.node.mastery)})\n   Q: ${c.question}\n   A: ${c.answer}`).join("\n"));
  },
);

server.registerTool(
  "grade_review",
  {
    title: "Record a review",
    description: "Record how well the user recalled a neuron (1 = forgot, 2 = hard, 3 = good, 4 = easy). Updates mastery and the next review date.",
    inputSchema: { id: z.string(), grade: z.number().int().min(1).max(4) },
  },
  async ({ id, grade }) => {
    const n = await call<Neuron>(`/api/reviews/${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify({ grade }) });
    return text(`Recorded. "${n.title}" is now at ${pct(n.mastery)}; next review ${n.nextReviewAt ? new Date(n.nextReviewAt).toDateString() : "soon"}.`);
  },
);

server.registerTool(
  "weekly_report",
  {
    title: "Weekly brain report",
    description: "What the user learned, reviewed and is forgetting over the last N days, as Markdown.",
    inputSchema: { days: z.number().int().min(1).max(90).optional() },
    annotations: { readOnlyHint: true },
  },
  async ({ days }) => {
    const r = await call<{ markdown: string }>(`/api/insights/weekly?days=${days ?? 7}`);
    return text(r.markdown);
  },
);

await server.connect(new StdioServerTransport());
