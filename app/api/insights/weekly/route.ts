import { weeklyReport } from "@/lib/insights";
import { json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const url = new URL(req.url);
  return json(await weeklyReport({ days: Number(url.searchParams.get("days") ?? 7), narrative: url.searchParams.get("narrative") === "1" }));
});
