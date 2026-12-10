import path from "node:path";

export { BRAND } from "./brand";

export const DEFAULT_MODEL = "claude-opus-5-5";

export const config = {
  get dataDir() {
    const dir = process.env.CORTEX_DATA_DIR ?? ".cortex-data";
    return path.isAbsolute(dir) ? dir : path.join(/* turbopackIgnore: true */ process.cwd(), dir);
  },
  get databaseUrl() {
    return process.env.DATABASE_URL || null;
  },
  get model() {
    return process.env.CORTEX_MODEL || DEFAULT_MODEL;
  },
  get effort(): "low" | "medium" | "high" | "xhigh" | "max" {
    const e = process.env.CORTEX_EFFORT;
    return e === "low" || e === "high" || e === "xhigh" || e === "max" ? e : "medium";
  },
  get aiEnabled() {
    if (process.env.CORTEX_AI === "off") return false;
    return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.CORTEX_AI === "on");
  },
  get embeddings(): "local" | "voyage" | "openai" {
    const e = process.env.CORTEX_EMBEDDINGS;
    return e === "voyage" || e === "openai" ? e : "local";
  },
  get accessToken() {
    return process.env.CORTEX_ACCESS_TOKEN || null;
  },
  get seedDemo() {
    return process.env.CORTEX_SEED_DEMO !== "false";
  },
};
