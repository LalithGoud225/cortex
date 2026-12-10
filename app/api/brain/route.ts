import { brainPayload } from "@/lib/repo";
import { json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Regions + all neurons (light) + synapses + stats: everything needed to draw the brain. */
export const GET = route(async () => json(await brainPayload()));
