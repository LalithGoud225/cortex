import { ask } from "@/lib/retrieval";
import { body, ndjson, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Ask your brain. Streams NDJSON events:
 *   {type:"context", citations, hops} → {type:"delta", text}… → {type:"done", usedAi}
 */
export const POST = route(async (req) => {
  const { question } = await body<{ question: string }>(req);
  return ndjson(ask(String(question ?? "")));
});
