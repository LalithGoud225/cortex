import { seedDemo, clearBrain } from "@/lib/seed";
import { backfillEmbeddings } from "@/lib/enrich";
import { body, json, route } from "@/lib/http";

/** Maintenance: { action: "seed-demo" | "clear" | "reembed" }. */
export const POST = route(async (req) => {
  const { action } = await body<{ action: string }>(req);
  if (action === "seed-demo") return json(await seedDemo());
  if (action === "clear") {
    await clearBrain();
    return json({ ok: true });
  }
  if (action === "reembed") return json({ embedded: await backfillEmbeddings() });
  return json({ error: "Unknown action" }, { status: 400 });
});
