import * as repo from "@/lib/repo";
import { reembed } from "@/lib/enrich";
import { body, json, route, type Params } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Full knowledge card with links. */
export const GET = route(async (_req, { params }: Params<{ id: string }>) => json(await repo.getNeuronDetail((await params).id)));

/** Edit notes, tags, region, confidence… Re-embeds when the text changes. */
export const PATCH = route(async (req, { params }: Params<{ id: string }>) => {
  const { id } = await params;
  const patch = await body<repo.NeuronPatch>(req);
  delete (patch as { status?: unknown }).status;
  const { textChanged } = await repo.updateNeuron(id, patch);
  if (textChanged) await reembed(id);
  return json(await repo.getNeuronDetail(id));
});

export const DELETE = route(async (_req, { params }: Params<{ id: string }>) => {
  await repo.deleteNeuron((await params).id);
  return json({ ok: true });
});
