import { dump, exportZip } from "@/lib/portability";
import { json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Export everything: ?format=zip (Obsidian vault + cortex.json, default) or ?format=json. */
export const GET = route(async (req) => {
  const format = new URL(req.url).searchParams.get("format") ?? "zip";
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "json") {
    return json(await dump(), { headers: { "content-disposition": `attachment; filename="cortex-${stamp}.json"` } });
  }
  const zip = await exportZip();
  return new Response(Buffer.from(zip), {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="cortex-${stamp}.zip"` },
  });
});
