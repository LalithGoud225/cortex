import { createMemoryDb, useDb } from "@/lib/db";

/** Fresh in-memory Postgres for a test file; AI is forced off so tests are deterministic. */
export async function freshBrain() {
  process.env.CORTEX_AI = "off";
  process.env.CORTEX_EMBEDDINGS = "local";
  process.env.CORTEX_DATA_DIR = `.cortex-test-${process.pid}`;
  const db = await createMemoryDb();
  useDb(db);
  return db;
}
