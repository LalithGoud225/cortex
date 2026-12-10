import type { NextConfig } from "next";

/**
 * Two flavours from one codebase:
 *   npm run build          Next.js server (API routes, Postgres or embedded PGlite on disk)
 *   npm run build:static   browser-only site for GitHub Pages: the API handlers and PGlite run
 *                          in the page and the brain is saved in IndexedDB (see lib/static/local-api.ts)
 */
const STATIC = process.env.CORTEX_STATIC === "1";
const basePath = STATIC ? (process.env.CORTEX_BASE_PATH ?? "/cortex") : "";

// Node-only modules the shared server code imports; never called in the browser build.
const stub = "./lib/static/node-stub.ts";
const browserStubs = Object.fromEntries(
  ["node:fs", "node:fs/promises", "node:path", "node:dns/promises", "node:net", "pg"].map((m) => [m, { browser: stub }]),
);

const nextConfig: NextConfig = {
  // Native / WASM packages that must be loaded by Node at runtime, not bundled.
  serverExternalPackages: ["@electric-sql/pglite", "@electric-sql/pglite-pgvector", "pg", "unpdf"],
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_CORTEX_STATIC: STATIC ? "1" : "0",
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
  turbopack: {
    resolveAlias: {
      "cortex-local-api": STATIC ? "./lib/static/local-api.ts" : "./lib/static/noop.ts",
      ...(STATIC ? browserStubs : {}),
    },
  },
  ...(STATIC
    ? {
        output: "export" as const,
        basePath,
        trailingSlash: true,
        // route handlers (route.ts), the manifest route and the auth proxy are server-only:
        // only .tsx pages are part of the static site
        pageExtensions: ["tsx"],
        images: { unoptimized: true },
      }
    : { output: process.env.CORTEX_STANDALONE ? ("standalone" as const) : undefined }),
};

export default nextConfig;
