/**
 * Brain maintenance from the command line (uses the same DATABASE_URL / CORTEX_DATA_DIR as the app;
 * stop the dev server first when using the embedded database, which allows one process at a time).
 *
 *   npm run seed              add the demo brain (skips neurons that already exist)
 *   npm run seed -- --reset   wipe everything, then add the demo brain
 *   npm run seed -- --clear   wipe everything and keep the starting regions only
 *   npm run seed -- --reembed re-embed every neuron with the current embedding provider
 */
import { getDb } from "../lib/db";
import { backfillEmbeddings } from "../lib/enrich";
import * as repo from "../lib/repo";
import { clearBrain, ensureRegions, seedDemo } from "../lib/seed";

const args = new Set(process.argv.slice(2));

async function main() {
  const db = await getDb();
  if (args.has("--clear") || args.has("--reset")) {
    await clearBrain();
    console.log("Cleared the brain.");
  }
  await ensureRegions();
  if (args.has("--reembed")) {
    await repo.rawQuery(`UPDATE nodes SET embedding_model = NULL`);
    console.log(`Re-embedded ${await backfillEmbeddings()} neurons.`);
  } else if (!args.has("--clear")) {
    const r = await seedDemo();
    console.log(`Demo brain ready: ${r.neurons} neurons, ${r.synapses} synapses.`);
  }
  await db.close();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
