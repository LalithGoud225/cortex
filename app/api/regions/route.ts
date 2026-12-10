import * as repo from "@/lib/repo";
import { body, json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = route(async () => json(await repo.regionStats()));

export const POST = route(async (req) => {
  const b = await body<{ name: string; description?: string; color?: string; keywords?: string[] }>(req);
  return json(await repo.createRegion(b), { status: 201 });
});
