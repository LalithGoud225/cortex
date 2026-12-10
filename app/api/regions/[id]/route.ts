import * as repo from "@/lib/repo";
import { body, json, route, type Params } from "@/lib/http";

export const PATCH = route(async (req, { params }: Params<{ id: string }>) => {
  const { id } = await params;
  return json(await repo.updateRegion(id, await body(req)));
});

export const DELETE = route(async (req, { params }: Params<{ id: string }>) => {
  const { id } = await params;
  const moveTo = new URL(req.url).searchParams.get("moveTo") ?? undefined;
  await repo.deleteRegion(id, moveTo);
  return json({ ok: true });
});
