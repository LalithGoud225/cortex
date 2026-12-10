import * as repo from "@/lib/repo";
import { body, json, route, type Params } from "@/lib/http";
import type { Grade } from "@/lib/mastery";

/** Grade a review: 1 again · 2 hard- · 3 hard · 4 good · 5 easy. */
export const POST = route(async (req, { params }: Params<{ id: string }>) => {
  const { grade } = await body<{ grade: Grade }>(req);
  return json(await repo.recordReview((await params).id, Number(grade) as Grade));
});
