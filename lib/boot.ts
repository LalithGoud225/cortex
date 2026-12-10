import { config } from "./config";
import { backfillEmbeddings, resumePending } from "./enrich";
import * as repo from "./repo";
import { ensureRegions, seedDemo } from "./seed";

/**
 * First-request bootstrapping: create starting regions, seed the demo brain
 * on a brand-new install, resume interrupted enrichment and backfill
 * embeddings after an embedding-provider change.
 */
const g = globalThis as unknown as { __cortexBoot?: Promise<void> };

export function boot(): Promise<void> {
  g.__cortexBoot ??= (async () => {
    const fresh = (await repo.countRegions()) === 0;
    await ensureRegions();
    if (fresh && config.seedDemo) await seedDemo();
    await resumePending();
    const n = await backfillEmbeddings();
    if (n) console.log(`[cortex] embedded ${n} neurons with the current provider`);
  })().catch((e) => {
    g.__cortexBoot = undefined;
    throw e;
  });
  return g.__cortexBoot;
}
