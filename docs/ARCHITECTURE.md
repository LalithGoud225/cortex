# Architecture

Cortex is one TypeScript codebase: a Next.js app (UI + API) over Postgres with pgvector, plus an MCP server
that talks to that API.

```
 Browser (React, three.js)          Claude Code / Desktop
   3D · 2D · list views                    │ stdio
   capture · ask · review                  ▼
        │  fetch / NDJSON stream     mcp/server.ts
        ▼                                  │ HTTP (Bearer token)
 ┌──────────────── Next.js (app/api/*) ────┴────────────────┐
 │ proxy.ts (passphrase)  →  route() wrapper (boot, errors) │
 │                                                          │
 │ lib/enrich.ts   capture → queue → enrich → embed → link  │
 │ lib/retrieval.ts  hybrid search + graph walk → answer    │
 │ lib/insights.ts   reviews · gaps · weekly report         │
 │ lib/ai/claude.ts  ◄─ ANTHROPIC_API_KEY ─►  heuristic.ts  │
 │ lib/repo.ts       SQL, row mappers                       │
 └──────────────────────────┬───────────────────────────────┘
                            ▼
        PGlite (embedded, WASM) or Postgres + pgvector
```

## Browser edition

`npm run build:static` produces a static site from the same code:

- `next.config.ts` switches to `output: "export"` with a base path, and only `.tsx` pages are built
  (route handlers, the manifest route and the auth proxy are server-only).
- `lib/static/local-api.ts` patches `fetch` in the page so `/api/*` requests are answered by the very same route
  handlers, imported into the browser bundle. The server build aliases that module to a no-op, so no server code
  reaches its client bundles.
- The database is PGlite with pgvector in WASM, stored in IndexedDB (`idb://cortex-brain`). Writes are flushed
  asynchronously (`relaxedDurability`), which makes first-visit seeding about 10× faster.
- Node-only modules (`fs`, `dns`, `net`, `pg`) are aliased to stubs in the browser; the few functions that need
  them have a browser path (attachments are kept in the database, URL capture degrades gracefully when a site
  blocks cross-origin reads).

## Data model

| Table | |
|---|---|
| `regions` | Lobes. Name, colour, keywords (used for routing captures), a fixed 3D position. |
| `nodes` | Neurons. Title, summary, Markdown body, kind, tags, concepts, source, `embedding vector`, SM-2 state (ease, interval, next review), confidence, a generated `tsvector` for full-text search. |
| `edges` | Synapses. Typed (`related`, `depends_on`, `part_of`, `learned_from`, `contrasts_with`, `used_in`), weighted, `confirmed` or `suggested`. Unique per (source, target, type). |
| `reviews` | Every grade, with mastery before and after. |
| `events` | Activity log: drives "pulse", streaks and the weekly report. |
| `settings` | Key-value (quiz cache, etc.). |

Migrations are plain SQL in `lib/db/schema.ts`, applied in order at startup on either engine.

## Mastery

```
mastery = 0.35 · confidence
        + 0.45 · e^(−days_since_review / stability)      stability = max(4, interval_days × 1.6)
        + 0.20 · log(1 + reviews) / log(9)
```

Glow follows mastery; below 0.35 a neuron is **fading** (desaturated, dim, offered for review). Grading uses
SM-2 (1 forgot … 4 easy), so reviewing raises both the recall term and the stability.

## Capture pipeline

1. `POST /api/capture` stores a draft neuron right away (`status: enriching`, original input kept in `raw_input`),
   so the UI can show it pulsing immediately.
2. An in-process, database-backed queue (concurrency 2) enriches it. Interrupted jobs resume on the next boot.
3. URLs are fetched with an SSRF guard (public addresses only, 15 s timeout, 25 MB cap) and reduced to text;
   PDFs go through `unpdf`; images go to Claude's vision when AI is on.
4. Nearest existing neurons are found by vector search and passed as candidates.
5. **Claude** (structured output, validated with Zod) or the **offline engine** returns a title, summary, kind, tags,
   concepts, a region (existing or new) and link suggestions with reasons.
6. The body keeps the user's words verbatim; a digest is added for URLs, PDFs and images.
7. The neuron is embedded and suggested synapses are created for the user to confirm or dismiss.

## Ask your brain (GraphRAG)

1. **Hybrid retrieval**: vector search (cosine, pgvector) and Postgres full-text search (`websearch_to_tsquery`,
   with an OR-prefix fallback), fused with Reciprocal Rank Fusion (k = 60).
2. **Graph expansion**: two hops over confirmed synapses from the top hits, scored `0.5^hops × edge weight`.
3. **Answer**: Claude streams an answer that may only use the numbered context and must cite it as `[n]`.
   Offline, an extractive answer leads with the best match and adds the most relevant sentences, rank-weighted.
4. The stream (NDJSON) sends the citations first, so the 3D view lights up the neurons used while the answer is still being written.

## Embeddings

The default is a local, offline **feature-hashing** embedder (1536 dimensions: unigrams, bigrams, character
trigrams, an acronym boost). It's surprisingly good for personal notes and costs nothing. Voyage or OpenAI can be
switched on with one variable; each neuron records which model embedded it, and mismatches are re-embedded at boot.

## Claude integration

`lib/ai/claude.ts` uses the official `@anthropic-ai/sdk`:

- `claude-opus-5-5` by default (`CORTEX_MODEL`), with `output_config.effort` (`CORTEX_EFFORT`, default `medium`)
  and adaptive thinking.
- Structured outputs (`messages.parse` + Zod) for enrichment, quizzes and gaps; streaming for answers and explanations.
- Server-side refusal fallbacks are enabled (`server-side-fallback-2026-07-01`, `fallbacks: "default"`), so a
  declined request is retried on a fallback model instead of failing.
- User content is passed inside XML tags with an instruction to treat it as data, never as instructions.
- Any failure falls back to the offline engine for that request, so the app never breaks for lack of AI.

## 3D rendering

`components/brain/Brain3D.tsx` uses `react-force-graph-3d` (three.js) with:

- custom d3 forces: each neuron is pulled to its region's anchor and kept inside an ellipsoid "skull";
- a point-cloud brain shell and Unreal bloom post-processing;
- a per-frame loop (refs, not React state) that sets glow, pulse, dimming and the enrichment "spark";
- HTML labels projected from 3D each frame, with greedy de-cluttering by priority (selected > hovered > highlighted > nearby);
- camera choreography: fly to a region or neuron, idle orbit, an overview distance adapted to the screen's aspect ratio.

The 2D view (canvas) and the list view use the same data and filters.

## Security

- Optional passphrase (`CORTEX_ACCESS_TOKEN`): an HTTP-only session cookie holding a SHA-256 of the token, or a
  `Bearer` token for API clients; constant-time comparison; rate-limited login.
- SSRF protection on URL capture (resolves DNS and rejects private, loopback and link-local addresses).
- Uploaded files are stored under the data directory with generated names and served with their stored MIME type
  and `nosniff`.
- No telemetry. Nothing leaves your machine unless you configure Claude or a remote embedding provider.
