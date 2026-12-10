import * as repo from "@/lib/repo";
import { json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** List neurons. ?q= does a fast title/tag search (command palette); ?region= filters. */
export const GET = route(async (req) => {
  const url = new URL(req.url);
  const q = url.searchParams.get("q");
  if (q) return json(await repo.titleSearch(q, Number(url.searchParams.get("limit") ?? 20)));
  return json(
    await repo.listNeurons({
      regionId: url.searchParams.get("region") ?? undefined,
      limit: Number(url.searchParams.get("limit") ?? 500),
      offset: Number(url.searchParams.get("offset") ?? 0),
    }),
  );
});
