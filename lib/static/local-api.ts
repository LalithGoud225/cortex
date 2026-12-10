"use client";
/**
 * Browser build only: answers the app's own `/api/*` requests inside the page, by
 * calling the very same route handlers the server build uses, against an embedded
 * Postgres (PGlite) saved in IndexedDB. No server, no network, nothing leaves the browser.
 */
import { BASE_PATH, IS_STATIC } from "../runtime";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (req: Request, ctx: { params: Promise<any> }) => Promise<Response>;
type RouteModule = Partial<Record<"GET" | "POST" | "PATCH" | "PUT" | "DELETE", Handler>>;

const ROUTES: Array<[string, () => Promise<RouteModule>]> = [
  ["admin", () => import("@/app/api/admin/route")],
  ["ask", () => import("@/app/api/ask/route")],
  ["brain", () => import("@/app/api/brain/route")],
  ["capture", () => import("@/app/api/capture/route")],
  ["edges/[id]/confirm", () => import("@/app/api/edges/[id]/confirm/route")],
  ["edges/[id]", () => import("@/app/api/edges/[id]/route")],
  ["edges", () => import("@/app/api/edges/route")],
  ["export", () => import("@/app/api/export/route")],
  ["files/[id]", () => import("@/app/api/files/[id]/route")],
  ["health", () => import("@/app/api/health/route")],
  ["import", () => import("@/app/api/import/route")],
  ["insights/gaps", () => import("@/app/api/insights/gaps/route")],
  ["insights/weekly", () => import("@/app/api/insights/weekly/route")],
  ["nodes/[id]/enrich", () => import("@/app/api/nodes/[id]/enrich/route")],
  ["nodes/[id]/explain", () => import("@/app/api/nodes/[id]/explain/route")],
  ["nodes/[id]", () => import("@/app/api/nodes/[id]/route")],
  ["nodes", () => import("@/app/api/nodes/route")],
  ["regions/[id]/graph", () => import("@/app/api/regions/[id]/graph/route")],
  ["regions/[id]", () => import("@/app/api/regions/[id]/route")],
  ["regions", () => import("@/app/api/regions/route")],
  ["reviews/due", () => import("@/app/api/reviews/due/route")],
  ["reviews/[id]", () => import("@/app/api/reviews/[id]/route")],
  ["search", () => import("@/app/api/search/route")],
];

function match(path: string): { load: () => Promise<RouteModule>; params: Record<string, string> } | null {
  const parts = path.split("/").filter(Boolean);
  for (const [pattern, load] of ROUTES) {
    const segs = pattern.split("/");
    if (segs.length !== parts.length) continue;
    const params: Record<string, string> = {};
    if (segs.every((s, i) => (s.startsWith("[") ? ((params[s.slice(1, -1)] = decodeURIComponent(parts[i])), true) : s === parts[i]))) {
      return { load, params };
    }
  }
  return null;
}

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Handle one `/api/...` request in the page. */
export async function handleLocal(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = BASE_PATH && url.pathname.startsWith(`${BASE_PATH}/`) ? url.pathname.slice(BASE_PATH.length) : url.pathname;
  const rest = path.replace(/^\/api\//, "").replace(/\/$/, "");
  const m = match(rest);
  if (!m) return json({ error: "Not available in the browser version" }, 404);
  const mod = await m.load();
  const handler = mod[req.method.toUpperCase() as keyof RouteModule];
  if (!handler) return json({ error: "Method not allowed" }, 405);
  return handler(req, { params: Promise.resolve(m.params) });
}

function isLocalApi(url: URL): boolean {
  return url.origin === window.location.origin && (url.pathname.startsWith(`${BASE_PATH}/api/`) || url.pathname.startsWith("/api/"));
}

/** Route this page's `/api/*` fetches to the in-browser handlers. Idempotent. */
export function installLocalApi(): void {
  if (!IS_STATIC || typeof window === "undefined") return;
  const w = window as Window & { __cortexLocalApi?: boolean };
  if (w.__cortexLocalApi) return;
  w.__cortexLocalApi = true;
  const network = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.href);
    if (!isLocalApi(url)) return network(input, init);
    const req = input instanceof Request ? new Request(input, init) : new Request(url, init);
    try {
      return await handleLocal(req);
    } catch (e) {
      console.error("[cortex] local api", url.pathname, e);
      return json({ error: e instanceof Error ? e.message : "Something went wrong" }, 500);
    }
  };
}

installLocalApi();
