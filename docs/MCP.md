# Cortex MCP server

The MCP server lets Claude (or any MCP client) use your brain as long-term memory: look things up before
answering, save lessons from a session, and quiz you.

It is a small stdio process (`mcp/server.ts`) that calls a running Cortex over HTTP. The web app and your
agents therefore share one brain, and the MCP process holds no state of its own.

## Setup

Cortex must be running (`npm run dev`, `npm start` or Docker).

### Claude Code

```bash
claude mcp add cortex -- npx tsx /absolute/path/to/cortex/mcp/server.ts
```

If Cortex is not on `http://localhost:3000`, or has a passphrase:

```bash
claude mcp add cortex -e CORTEX_URL=https://brain.example.com -e CORTEX_ACCESS_TOKEN=your-passphrase -- npx tsx /absolute/path/to/cortex/mcp/server.ts
```

### Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "cortex": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/cortex/mcp/server.ts"],
      "env": { "CORTEX_URL": "http://localhost:3000" }
    }
  }
}
```

**Settings → Use from Claude Code or any MCP client** in the Cortex app shows this snippet with your server URL filled in.

## Tools

| Tool | What it does |
|---|---|
| `search_brain` | Hybrid semantic + keyword + graph search. Returns ids, titles, summaries, mastery. |
| `ask_brain` | A GraphRAG answer grounded only in your notes, with numbered sources. |
| `get_neuron` | One neuron in full: Markdown body, tags, mastery, links. |
| `capture_knowledge` | Save text and/or a URL. Cortex titles, tags, files and links it (source is recorded as `mcp`). |
| `link_neurons` | Create a synapse: `related`, `depends_on`, `part_of`, `learned_from`, `contrasts_with`, `used_in`. |
| `list_due_reviews` | Due spaced-repetition cards, with questions and answers. |
| `grade_review` | Record recall (1 forgot … 4 easy); updates mastery and the schedule. |
| `weekly_report` | The weekly report as Markdown. |

Read-only tools carry the `readOnlyHint` annotation, so clients can auto-approve them.

## Ideas

- Add to your `CLAUDE.md`: *"Before answering questions about our systems, check my brain with `search_brain`.
  When we fix a non-obvious bug, offer to save the lesson with `capture_knowledge`."*
- *"Quiz me on three things I'm forgetting"* → `list_due_reviews` + `grade_review`.
- *"Summarize my week for standup"* → `weekly_report`.
