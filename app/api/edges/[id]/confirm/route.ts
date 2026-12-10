import * as repo from "@/lib/repo";
import { json, route, type Params } from "@/lib/http";

/** Accept an AI-suggested synapse (dotted → solid). */
export const PATCH = route(async (_req, { params }: Params<{ id: string }>) => json(await repo.confirmEdge((await params).id)));
export const POST = PATCH;
