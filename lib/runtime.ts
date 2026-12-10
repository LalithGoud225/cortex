/**
 * Build flavours. The normal build is a Next.js server. The static build
 * (`npm run build:static`) is a browser-only app for GitHub Pages: the same API
 * handlers and the same Postgres (PGlite, WASM) run inside the browser tab, and
 * the brain is saved in the browser's IndexedDB.
 */
export const IS_STATIC = process.env.NEXT_PUBLIC_CORTEX_STATIC === "1";

/** URL prefix when hosted under a sub-path (e.g. /cortex on GitHub Pages). */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Prefix a site-absolute path ("/icon.svg") with the base path. */
export const asset = (p: string): string => `${BASE_PATH}${p}`;
