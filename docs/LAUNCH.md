# Launch notes

Working notes for taking Cortex from a personal tool to a product.

## Before you market it

- **Name.** "Cortex" is widely used (Palantir, Cortex.io, Snowflake Cortex, the Cortex XDR security product, and
  others). Do a trademark search in your target markets before spending on the brand. The product name is one
  setting (`NEXT_PUBLIC_CORTEX_BRAND`), so renaming later is cheap in the app; domains and logos aren't.
- **Licence.** No licence file is included yet. Decide first: keep the code private (SaaS), or open-core
  (e.g. AGPL for self-hosting plus a paid hosted plan). The choice shapes everything below.
- **Privacy policy and terms**, before collecting waitlist emails from the public landing page (`/welcome`).
  Waitlist emails are stored in your own database (`settings` table) and nowhere else.

## Positioning

> Your second brain, rendered as a living 3D brain. Capture anything; Cortex files it, links it, and shows you
> what you know, what you're learning and what you're forgetting.

What's different from Obsidian, Notion or Reflect:

1. **You can see your knowledge.** Mastery, recency and decay are visible at a glance, not buried in pages.
2. **It keeps your knowledge alive.** Spaced repetition is built in and changes the picture: review, and the brain lights up.
3. **It's memory for your AI tools.** Through MCP, Claude Code and Claude Desktop read from and write to the same brain.
4. **Zero-effort organisation.** Capture is one box; filing, tagging and linking happen for you.

Audiences, in order: developers and engineers (MCP, code-heavy notes), students and lifelong learners
(spaced repetition), knowledge workers preparing for interviews or certifications.

## Pricing sketch (on the landing page as "coming soon")

| Plan | | |
|---|---|---|
| Self-hosted | Free | Everything, your hardware, your API key. |
| Pro (hosted) | ~$8/month | Hosted, sync across devices, Claude included up to a fair-use limit, backups. |
| Teams | later | Shared regions, team brain for onboarding. |

## Launch checklist

- [ ] Pick the name and domain; update `NEXT_PUBLIC_CORTEX_BRAND` and the icon.
- [ ] Record a 30-second screen capture: capture a note → it flies into the brain → ask a question → neurons light up.
- [ ] Deploy the landing page (`/welcome`) and collect waitlist sign-ups.
- [ ] Post: Show HN, r/ObsidianMD and r/PKMS, Product Hunt, X/LinkedIn with the video.
- [ ] Write up "using my brain as Claude's long-term memory via MCP", the most shareable angle for developers.

## Product roadmap ideas

- Hosted multi-user mode (auth, per-user databases, billing).
- Browser extension for one-click capture with highlights.
- Mobile-first capture screen and voice notes.
- Readwise, Kindle highlights, Notion and Obsidian vault sync.
- Shared "brain snapshots" you can publish (a public, read-only view of a region).
