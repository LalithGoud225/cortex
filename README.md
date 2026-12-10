<div align="center">

# Cortex

**Your second brain, rendered as a living 3D brain.**

Capture what you learn. Cortex files it into the right region, links it to what you already know,
and shows your knowledge as a glowing brain: bright where you've mastered something, pulsing where you're
learning, dimming where you're forgetting.

**[Open the live app →](https://lalithgoud225.github.io/cortex/)** · no sign-up, runs entirely in your browser

![Cortex: overview of the 3D brain](docs/screenshots/overview.png)

</div>

---

## What it does

| | |
|---|---|
| **3D brain view** | Regions (lobes) are knowledge domains, neurons are pieces of knowledge, synapses are relationships. Glow = mastery, pulse = recent activity, dim = fading. Click a region to fly in; zoom in and labels appear. 2D and list views for large brains, low-power devices and accessibility. |
| **Capture anything** | Paste text, a URL, a PDF or a screenshot (or share to Cortex from your phone, or use the bookmarklet). Cortex writes a title, summary and tags, picks the region and suggests links. Your own words are never rewritten. |
| **Knowledge cards** | Markdown notes with code highlighting and Mermaid diagrams, `[[wikilinks]]`, links to other neurons, a mastery ring and **Explain this to me** (a tutor-style explanation that streams in). |
| **Ask your brain** | GraphRAG: hybrid vector + full-text search, then a walk over your synapses. Answers cite the neurons they came from, and those neurons light up in the 3D view. |
| **Spaced repetition** | Due cards (cloze or recall questions, generated from your notes) with 1–4 grading. The schedule drives mastery, so reviewing literally makes your brain glow. |
| **Gap detection** | Finds what's adjacent to what you know (you know GSI but not LSI; RAG but not fine-tuning) and fading knowledge worth a refresh. |
| **Weekly report** | What grew, what got connected, what's fading, your streak, ready to paste into a weekly update. |
| **MCP server** | Claude Code, Claude Desktop or any MCP client can search, ask, capture and quiz from your brain. Lessons from a coding session land straight in your brain. |
| **Timeline** | Scrub or play back how your brain grew. |
| **Yours** | Self-hosted, single user, works fully offline. Export to an Obsidian vault (Markdown + frontmatter + wikilinks) or lossless JSON; import Markdown or a Cortex export. |

### AI is optional

Everything works with **no API key**: enrichment, answers, explanations, quizzes and gaps fall back to a
built-in offline engine (keyword and graph heuristics, local hashing embeddings). Add an Anthropic API key
and Claude takes over: better titles and summaries, smarter region and link choices, synthesized answers
with citations, tutor-style explanations and better quiz questions.

---

## Two editions

| | **Browser edition** ([live](https://lalithgoud225.github.io/cortex/)) | **Full app** (self-hosted) |
|---|---|---|
| Runs | Entirely in your browser tab: the same API code and Postgres (PGlite + pgvector, WASM) | Node.js server |
| Your data | Saved in that browser (IndexedDB); export/import to move it | Postgres or embedded database on your server |
| Claude | Offline engine only | Claude when `ANTHROPIC_API_KEY` is set |
| Sync across devices, MCP | No | Yes |
| Hosting | GitHub Pages (free, static) | Docker, any Node host |

Every other feature (3D brain, capture, cards, ask, reviews, gaps, weekly report, export) works in both.

---

## Quick start

Requires Node.js 22+.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. A brand-new brain is filled with a demo knowledge graph so you can explore
right away. Clear it under **Settings → Data** when you're ready to start your own.

### Turn on Claude (recommended)

Create `.env.local` (see [`.env.example`](.env.example) for every option):

```bash
ANTHROPIC_API_KEY=sk-ant-...
```

Restart the dev server. **Settings** shows which engine is active.

### Keyboard

| Key | Action | | Key | Action |
|---|---|---|---|---|
| `⌘K` / `Ctrl K` | Search & commands | | `1` `2` `3` | 3D / 2D / list view |
| `C` | Capture | | `/` | Filters |
| `A` | Ask your brain | | `Esc` | Back out / close |
| `R` | Review due cards | | `Space`, `1`–`4` | Reveal / grade (in review) |
| `I` | Insights | | | |

---

## Use it from Claude (MCP)

```bash
claude mcp add cortex -- npx tsx /path/to/cortex/mcp/server.ts
```

Then ask Claude things like *"what do I know about AOSS migrations?"* or *"save this fix to my brain"*.
Tools: `search_brain`, `ask_brain`, `get_neuron`, `capture_knowledge`, `link_neurons`, `list_due_reviews`,
`grade_review`, `weekly_report`. Setup for Claude Desktop and remote instances: [docs/MCP.md](docs/MCP.md).

---

## Deploy

### Docker (Postgres + pgvector)

```bash
docker compose up -d
```

Put `ANTHROPIC_API_KEY` and `CORTEX_ACCESS_TOKEN` in a `.env` file next to `docker-compose.yml`.

### Single container, embedded database

```bash
docker build -t cortex .
```

```bash
docker run -d -p 3000:3000 -v cortex-data:/data -e CORTEX_ACCESS_TOKEN=change-me cortex
```

### Anything that runs Node

```bash
npm run build && npm start
```

With no `DATABASE_URL`, data lives in `./.cortex-data` (embedded Postgres via PGlite, one process at a time).
Set `DATABASE_URL` to a Postgres with the `vector` extension for anything shared or larger.

> **Exposing Cortex to the internet?** Set `CORTEX_ACCESS_TOKEN`. The web app then asks for the passphrase,
> and the API requires `Authorization: Bearer <token>`.

### Browser edition on GitHub Pages

```bash
npm run deploy:pages
```

This builds the static site (`out/`) and publishes it to the `gh-pages` branch, like a React portfolio. The
included GitHub Action does the same on every push to `main`. In the repository's **Settings → Pages**, the source
must be *Deploy from a branch → `gh-pages` / root*. The site is served under `/<repo-name>/`; set
`CORTEX_BASE_PATH` when building for a different path.

### Install on your phone

Cortex is a PWA: open it in your phone's browser and choose *Add to Home Screen*. On Android you can then
share links and text straight into Cortex. Captures made offline are queued and sent when you're back online.

---

## Configuration

| Variable | Default | |
|---|---|---|
| `ANTHROPIC_API_KEY` | | Enables Claude. |
| `CORTEX_MODEL` | `claude-opus-5-5` | Claude model. |
| `CORTEX_EFFORT` | `medium` | `low` … `max`: depth vs. cost and speed. |
| `CORTEX_AI` | auto | `off` forces the offline engine. |
| `DATABASE_URL` | | Postgres + pgvector. Empty = embedded database. |
| `CORTEX_DATA_DIR` | `./.cortex-data` | Embedded database and uploaded files. |
| `CORTEX_EMBEDDINGS` | `local` | `local`, `voyage` (`VOYAGE_API_KEY`) or `openai` (`OPENAI_API_KEY`). Switching re-embeds automatically. |
| `CORTEX_ACCESS_TOKEN` | | Passphrase for the app and bearer token for the API. |
| `CORTEX_SEED_DEMO` | `true` | Fill a brand-new brain with demo knowledge. |
| `NEXT_PUBLIC_CORTEX_BRAND` | `Cortex` | Product name shown in the UI (rebrand without code changes). |

## Maintenance

```bash
npm run seed -- --reset     # wipe and load the demo brain
npm run seed -- --clear     # wipe, keep the starting regions
npm run seed -- --reembed   # re-embed everything with the current provider
```

Stop the dev server first when using the embedded database.

## Development

```bash
npm test          # vitest: retrieval, capture pipeline, mastery, reviews, gaps, import/export
npm run lint      # type-check
```

How it's built, and why: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Launch and marketing notes: [docs/LAUNCH.md](docs/LAUNCH.md).

| | |
|---|---|
| ![Region focus](docs/screenshots/region.png) | ![Knowledge card](docs/screenshots/card.png) |
| ![Ask your brain](docs/screenshots/ask.png) | ![Review](docs/screenshots/review.png) |
