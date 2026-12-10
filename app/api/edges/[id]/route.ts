import * as repo from "@/lib/repo";
import { body, json, route, type Params } from "@/lib/http";

export const PATCH = route(async (req, { params }: Params<{ id: string }>) => json(await repo.updateEdge((await params).id, await body(req))));

export const DELETE = route(async (_req, { params }: Params<{ id: string }>) => {
  await repo.deleteEdge((await params).id);
  return json({ ok: true });
});
