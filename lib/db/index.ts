import fs from "node:fs";
import path from "node:path";
import { config } from "../config";
import { IS_STATIC } from "../runtime";
import { MIGRATIONS } from "./schema";

/**
 * A minimal database facade over either embedded Postgres (PGlite, the
 * zero-config default) or a real Postgres server (DATABASE_URL). Both speak
 * the same SQL, including pgvector, so the rest of the app never cares.
 */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: Pick<Db, "query" | "exec">) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  kind: "pglite" | "postgres";
}

async function createPglite(dataDir: string | null): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { vector } = await import("@electric-sql/pglite-pgvector");
  if (dataDir && !dataDir.startsWith("idb://")) fs.mkdirSync(dataDir, { recursive: true });
  const pg = await PGlite.create({
    dataDir: dataDir ?? undefined,
    extensions: { vector },
    // IndexedDB: flush to storage after each query asynchronously instead of blocking on it (much faster seeding)
    relaxedDurability: dataDir?.startsWith("idb://") ?? false,
  });
  const wrap = (q: { query: typeof pg.query; exec: typeof pg.exec }) => ({
    async query<T>(sql: string, params: unknown[] = []) {
      return (await q.query<T>(sql, params)).rows;
    },
    async exec(sql: string) {
      await q.exec(sql);
    },
  });
  return {
    kind: "pglite",
    ...wrap(pg),
    async transaction(fn) {
      return pg.transaction(async (tx) => fn(wrap(tx as unknown as { query: typeof pg.query; exec: typeof pg.exec })));
    },
    async close() {
      await pg.close();
    },
  };
}

async function createPostgres(url: string): Promise<Db> {
  const { Pool } = (await import("pg")).default;
  const pool = new Pool({ connectionString: url, max: 10 });
  return {
    kind: "postgres",
    async query<T>(sql: string, params: unknown[] = []) {
      return (await pool.query(sql, params)).rows as T[];
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn({
          async query<T>(sql: string, params: unknown[] = []) {
            return (await client.query(sql, params)).rows as T[];
          },
          async exec(sql: string) {
            await client.query(sql);
          },
        });
        await client.query("COMMIT");
        return result;
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

export async function migrate(db: Db): Promise<void> {
  await db.exec(`CREATE TABLE IF NOT EXISTS _migrations (id INT PRIMARY KEY, name TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const applied = new Set((await db.query<{ id: number }>(`SELECT id FROM _migrations`)).map((r) => r.id));
  for (const m of MIGRATIONS) {
    if (applied.has(m.id)) continue;
    await db.transaction(async (tx) => {
      await tx.exec(m.sql);
      await tx.query(`INSERT INTO _migrations (id, name) VALUES ($1, $2)`, [m.id, m.name]);
    });
  }
}

type Holder = { db?: Promise<Db>; onReady: Array<(db: Db) => Promise<void>> };
const g = globalThis as unknown as { __cortexDb?: Holder };
const holder: Holder = (g.__cortexDb ??= { onReady: [] });

/** Open (once per process) and migrate the database. */
export function getDb(): Promise<Db> {
  if (!holder.db) {
    holder.db = (async () => {
      const db = IS_STATIC
        ? await createPglite("idb://cortex-brain") // browser build: saved in this browser's IndexedDB
        : config.databaseUrl
          ? await createPostgres(config.databaseUrl)
          : await createPglite(path.join(config.dataDir, "pg"));
      await migrate(db);
      return db;
    })();
    holder.db.catch(() => (holder.db = undefined));
  }
  return holder.db;
}

/** For tests: an isolated in-memory database. */
export async function createMemoryDb(): Promise<Db> {
  const db = await createPglite(null);
  await migrate(db);
  return db;
}

/** For tests and scripts: use a specific database instance for this process. */
export function useDb(db: Db): void {
  holder.db = Promise.resolve(db);
}
