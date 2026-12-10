import { regionGraph } from "@/lib/repo";
import { json, route, type Params } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Nodes and synapses for one region (lazy loading when you fly into a lobe). */
export const GET = route(async (_req, { params }: Params<{ id: string }>) => json(await regionGraph((await params).id)));
