import * as repo from "@/lib/repo";
import { enqueue } from "@/lib/enrich";
import { json, route, type Params } from "@/lib/http";

/** Re-run enrichment (e.g. after adding an API key or when a capture failed). */
export const POST = route(async (_req, { params }: Params<{ id: string }>) => {
  const { id } = await params;
  await repo.updateNeuron(id, { status: "enriching" });
  enqueue(id);
  return json(await repo.getNeuron(id), { status: 202 });
});
