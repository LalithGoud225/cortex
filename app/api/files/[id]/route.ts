import { readFile } from "@/lib/ingest";
import { json, route, type Params } from "@/lib/http";

export const GET = route(async (_req, { params }: Params<{ id: string }>) => {
  const f = await readFile((await params).id);
  if (!f) return json({ error: "Not found" }, { status: 404 });
  const safeInline = f.mime.startsWith("image/") || f.mime === "application/pdf";
  return new Response(new Uint8Array(f.data), {
    headers: {
      "content-type": safeInline ? f.mime : "application/octet-stream",
      "content-disposition": `${safeInline ? "inline" : "attachment"}; filename="${encodeURIComponent(f.name)}"`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
});
