import { getDb } from "@/lib/db";
import { config } from "@/lib/config";
import { queueSize } from "@/lib/enrich";
import { embeddingModel } from "@/lib/embeddings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    await db.query("SELECT 1");
    return Response.json({ ok: true, db: db.kind, ai: config.aiEnabled ? config.model : "offline", embeddings: embeddingModel(), queue: queueSize() });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 503 });
  }
}
