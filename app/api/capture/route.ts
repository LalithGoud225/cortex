import { capture } from "@/lib/enrich";
import { json, route } from "@/lib/http";
import type { NodeKind } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_FILE = 25 * 1024 * 1024;

/**
 * Add knowledge. JSON: { text?, url?, title?, regionId?, tags?, kind?, wait? }
 * or multipart/form-data with a `file` (PDF, image, text) plus the same fields.
 * Returns the draft neuron immediately (status "enriching") unless wait=true.
 */
export const POST = route(async (req) => {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    let filePayload: { data: Uint8Array; name: string; mime: string } | undefined;
    if (file && typeof file !== "string") {
      if (file.size > MAX_FILE) return json({ error: "File too large (25 MB max)" }, { status: 413 });
      filePayload = { data: new Uint8Array(await file.arrayBuffer()), name: file.name || "upload", mime: file.type || "application/octet-stream" };
    }
    const tags = String(form.get("tags") ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const n = await capture({
      text: String(form.get("text") ?? ""),
      url: String(form.get("url") ?? "") || undefined,
      title: String(form.get("title") ?? "") || undefined,
      regionId: String(form.get("regionId") ?? "") || undefined,
      tags,
      file: filePayload,
      wait: form.get("wait") === "true",
    });
    return json(n, { status: 201 });
  }
  const b = (await req.json().catch(() => ({}))) as {
    text?: string;
    url?: string;
    title?: string;
    regionId?: string;
    tags?: string[];
    kind?: NodeKind;
    confidence?: number;
    wait?: boolean;
    source?: "mcp";
  };
  const n = await capture({ ...b, sourceType: b.source === "mcp" ? "mcp" : undefined });
  return json(n, { status: 201 });
});
