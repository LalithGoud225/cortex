import { NextResponse } from "next/server";
import { boot } from "./boot";

/** Wrap a route handler: boot the brain once, map domain errors to HTTP statuses. */
export function route<C>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      await boot();
      return await fn(req, ctx);
    } catch (e) {
      const status = (e as { status?: number }).status ?? 500;
      const message = e instanceof Error ? e.message : String(e);
      if (status >= 500) console.error("[cortex]", e);
      return NextResponse.json({ error: message }, { status });
    }
  };
}

export const json = (data: unknown, init?: ResponseInit) => NextResponse.json(data, init);

export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw Object.assign(new Error("Invalid JSON body"), { status: 400 });
  }
}

/** Stream an async iterable of strings as text/plain. */
export function textStream(gen: AsyncIterable<string>): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of gen) controller.enqueue(enc.encode(chunk));
      } catch (e) {
        controller.enqueue(enc.encode(`\n\n> Error: ${e instanceof Error ? e.message : String(e)}`));
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

/** Stream objects as newline-delimited JSON. */
export function ndjson(gen: AsyncIterable<unknown>): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const ev of gen) controller.enqueue(enc.encode(JSON.stringify(ev) + "\n"));
      } catch (e) {
        controller.enqueue(enc.encode(JSON.stringify({ type: "error", message: e instanceof Error ? e.message : String(e) }) + "\n"));
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}

export type Params<T extends Record<string, string>> = { params: Promise<T> };
