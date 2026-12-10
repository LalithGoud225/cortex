import * as repo from "@/lib/repo";
import { body, json, route } from "@/lib/http";
import type { EdgeType } from "@/lib/types";

export const dynamic = "force-dynamic";

export const GET = route(async () => json(await repo.listEdges()));

/** Create a synapse between two neurons (confirmed by default). */
export const POST = route(async (req) => {
  const b = await body<{ sourceId: string; targetId: string; type?: EdgeType; weight?: number; reason?: string; status?: "confirmed" | "suggested" }>(req);
  return json(await repo.createEdge(b), { status: 201 });
});
