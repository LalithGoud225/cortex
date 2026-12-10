import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native / WASM packages that must be loaded by Node at runtime, not bundled.
  serverExternalPackages: [
    "@electric-sql/pglite",
    "@electric-sql/pglite-pgvector",
    "pg",
    "unpdf",
  ],
  poweredByHeader: false,
  output: process.env.CORTEX_STANDALONE ? "standalone" : undefined,
};

export default nextConfig;
