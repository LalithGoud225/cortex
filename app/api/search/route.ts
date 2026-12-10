import { retrieve } from "@/lib/retrieval";
import { json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Hybrid semantic + keyword + graph search. */
export const GET = route(async (req) => {
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const k = Math.min(30, Number(url.searchParams.get("k") ?? 10));
  if (!q.trim()) return json([]);
  const { items } = await retrieve(q, { maxContext: k, hops: Number(url.searchParams.get("hops") ?? 1) });
  return json(
    items.map((i) => ({
      id: i.neuron.id,
      title: i.neuron.title,
      summary: i.neuron.summary,
      regionId: i.neuron.regionId,
      tags: i.neuron.tags,
      mastery: i.neuron.mastery,
      score: i.score,
      via: i.via,
    })),
  );
});
