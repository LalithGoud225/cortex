import { reviewCards } from "@/lib/insights";
import { json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Spaced-repetition queue (weakest first) with a question per card. */
export const GET = route(async (req) => {
  const limit = Math.min(50, Number(new URL(req.url).searchParams.get("limit") ?? 10));
  return json(await reviewCards(limit));
});
