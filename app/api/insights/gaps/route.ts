import { findGaps } from "@/lib/insights";
import { json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => json(await findGaps(new URL(req.url).searchParams.get("ai") !== "0")));
