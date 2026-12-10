import { asset } from "@/lib/runtime";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  BrainCircuit,
  Download,
  GraduationCap,
  Lock,
  MessageCircleQuestion,
  Network,
  Sparkles,
  Terminal,
  Timer,
  Zap,
} from "lucide-react";
import HeroBrain from "@/components/HeroBrain";
import WaitlistForm from "@/components/WaitlistForm";

export const metadata: Metadata = {
  title: "Your second brain, alive in 3D",
  description:
    "Cortex shows everything you know as a living 3D brain. Capture anything, let AI connect it, ask questions across your knowledge, and keep it from fading.",
};

const FEATURES = [
  {
    icon: BrainCircuit,
    title: "A brain you can fly through",
    body: "Knowledge domains become lobes, ideas become neurons, relationships become synapses. Rotate, zoom, and click anything to open it.",
  },
  {
    icon: Sparkles,
    title: "Capture anything in seconds",
    body: "Paste a note, a URL, a PDF or a screenshot. AI writes the title and summary, picks the region, tags it and suggests links.",
  },
  {
    icon: MessageCircleQuestion,
    title: "Ask your brain",
    body: "GraphRAG answers walk the connections between your notes, cite their sources, and light up the neurons they used.",
  },
  {
    icon: Activity,
    title: "Glow = mastery",
    body: "Neurons glow with how well you know them: recency, reviews and confidence. Fading knowledge dims before you lose it.",
  },
  {
    icon: GraduationCap,
    title: "Spaced repetition, built in",
    body: "Fading neurons are quizzed first, with questions written from your own notes. One minute a day keeps your brain bright.",
  },
  {
    icon: Network,
    title: "Gap detection",
    body: "“You know DynamoDB GSIs but nothing about LSIs.” Cortex finds what's adjacent to your knowledge and missing.",
  },
  {
    icon: Timer,
    title: "Watch your brain grow",
    body: "Drag the timeline to replay months of learning. Every Friday, a brain report you can paste straight into your weekly update.",
  },
  {
    icon: Terminal,
    title: "Lives in your terminal too",
    body: "A built-in MCP server lets Claude Code, Copilot or Codex search, ask and capture into your brain while you work.",
  },
];

export default function Welcome() {
  return (
    <main className="min-h-dvh overflow-x-hidden bg-ink-950 text-ink-100">
      {/* nav */}
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/icon.svg")} alt="" className="h-8 w-8" />
          <span className="text-lg font-semibold tracking-tight text-white">Cortex</span>
        </div>
        <div className="flex items-center gap-6 text-sm text-ink-300">
          <a href="#features" className="hidden hover:text-white sm:inline">Features</a>
          <a href="#how" className="hidden hover:text-white sm:inline">How it works</a>
          <a href="#pricing" className="hidden hover:text-white sm:inline">Pricing</a>
          <Link href="/" className="rounded-xl bg-white/10 px-4 py-2 font-medium text-white hover:bg-white/15">Open my brain</Link>
        </div>
      </nav>

      {/* hero */}
      <section className="relative mx-auto grid max-w-6xl items-center gap-8 px-6 pb-16 pt-6 lg:grid-cols-2 lg:pt-12">
        <div className="relative z-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-synapse/30 bg-synapse/10 px-3 py-1 text-xs text-[#c9d4ff]">
            <Zap size={12} /> Second brain · GraphRAG · spaced repetition
          </span>
          <h1 className="mt-5 text-5xl font-semibold leading-[1.05] tracking-tight text-white sm:text-6xl">
            Everything you know,
            <span className="block bg-gradient-to-r from-[#7c9cff] via-[#b48cff] to-[#2ee6a6] bg-clip-text text-transparent">alive in 3D.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-200">
            Cortex turns your notes, links and lessons into a living brain. Capture anything, let AI wire it to what you already know,
            ask questions across all of it — and watch the parts you&apos;re forgetting dim before they&apos;re gone.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/" className="rounded-xl bg-gradient-to-r from-[#7c9cff] to-[#6a5cff] px-6 py-3 font-medium text-white shadow-[0_0_40px_-8px_#7c9cff] hover:brightness-110">
              Open the live demo →
            </Link>
            <a href="#selfhost" className="rounded-xl border border-white/15 px-6 py-3 font-medium text-white hover:bg-white/5">Self-host free</a>
          </div>
          <p className="mt-4 text-xs text-ink-400">Works fully offline. Bring your own Claude API key for AI superpowers.</p>
        </div>
        <div className="relative aspect-square w-full lg:-mr-16">
          <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle,#7c9cff22_0%,transparent_65%)]" />
          <HeroBrain />
        </div>
      </section>

      {/* how */}
      <section id="how" className="border-y border-white/5 bg-white/[0.015]">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 py-16 md:grid-cols-4">
          {[
            ["1", "Capture", "“Today I learned…”, a URL, a PDF, a screenshot. From the app, your phone's share sheet, a bookmarklet, or your terminal."],
            ["2", "Connect", "AI titles and summarises it, drops it into the right lobe and proposes synapses to related neurons. You confirm with one click."],
            ["3", "Ask", "Questions are answered from your knowledge graph with citations. The neurons it used light up in the brain."],
            ["4", "Remember", "Glow shows mastery. Fading neurons get quick quizzes so the knowledge you worked for stays yours."],
          ].map(([n, t, b]) => (
            <div key={n}>
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-synapse/15 text-sm font-semibold text-[#c9d4ff]">{n}</div>
              <h3 className="mt-3 font-semibold text-white">{t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-300">{b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* features */}
      <section id="features" className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">A note app files things away. Cortex keeps them alive.</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="glass rounded-2xl p-5">
              <f.icon size={20} className="text-synapse" />
              <h3 className="mt-3 font-semibold text-white">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-300">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* terminal */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 pb-20 lg:grid-cols-2">
        <div>
          <h2 className="text-3xl font-semibold tracking-tight text-white">Your brain, inside your AI tools.</h2>
          <p className="mt-4 leading-relaxed text-ink-300">
            Cortex ships an MCP server. Your coding assistant can recall how you fixed that throttling incident last spring, or file away
            today&apos;s lesson without you leaving the terminal.
          </p>
        </div>
        <pre className="glass overflow-x-auto rounded-2xl p-5 text-[13px] leading-relaxed text-ink-200">
{`$ claude mcp add cortex -- npx tsx cortex/mcp/server.ts

> what did I learn about AOSS migrations?

⏺ cortex.ask_brain("AOSS migrations")
  Snapshots can't be restored into AOSS — reindex
  through OSIS or scroll→bulk [1]. Time-series
  collections reject custom _id, so upserts break;
  use a search collection [1]. Recreate templates and
  swap the alias atomically at cut-over [2].

  [1] AOSS migration checklist  [2] Zero-downtime reindex`}
        </pre>
      </section>

      {/* privacy */}
      <section id="selfhost" className="border-y border-white/5 bg-white/[0.015]">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 py-16 md:grid-cols-3">
          <div>
            <Lock className="text-spark" size={20} />
            <h3 className="mt-3 font-semibold text-white">It&apos;s your brain</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-300">Self-host it with one command. Single-tenant, passphrase-protected, embedded Postgres. Nothing leaves your machine unless you add an API key.</p>
          </div>
          <div>
            <Download className="text-spark" size={20} />
            <h3 className="mt-3 font-semibold text-white">Never locked in</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-300">Export everything as an Obsidian-ready vault — Markdown, front-matter and [[wikilinks]] — plus a lossless JSON you can import back.</p>
          </div>
          <div>
            <Zap className="text-spark" size={20} />
            <h3 className="mt-3 font-semibold text-white">Fast and offline-first</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-300">Installable as an app. Captures made offline sync when you&apos;re back. A 2D and an accessible list view are always one key away.</p>
          </div>
        </div>
      </section>

      {/* pricing */}
      <section id="pricing" className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-3xl font-semibold tracking-tight text-white">Simple plans</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            { name: "Personal", price: "Free", note: "self-hosted", items: ["Unlimited neurons", "Offline AI engine", "Bring your own Claude key", "MCP server", "Export anytime"], cta: "Open the demo", href: "/" },
            { name: "Pro", price: "Hosted", note: "coming soon", items: ["Everything in Personal", "Hosted & backed up", "AI included", "Mobile capture", "Browser extension"], cta: null, href: null, highlight: true },
            { name: "Teams", price: "Shared brains", note: "coming soon", items: ["Share selected regions", "Team knowledge gaps", "SSO", "Admin controls"], cta: null, href: null },
          ].map((p) => (
            <div key={p.name} className={`rounded-2xl border p-6 ${p.highlight ? "border-synapse/50 bg-synapse/5 shadow-[0_0_60px_-20px_#7c9cff]" : "border-white/10"}`}>
              <h3 className="font-semibold text-white">{p.name}</h3>
              <div className="mt-2 text-2xl font-semibold text-white">{p.price}</div>
              <div className="text-xs text-ink-400">{p.note}</div>
              <ul className="mt-5 space-y-2 text-sm text-ink-200">
                {p.items.map((i) => (
                  <li key={i}>✓ {i}</li>
                ))}
              </ul>
              {p.href ? (
                <Link href={p.href} className="mt-6 inline-block rounded-xl bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/15">{p.cta}</Link>
              ) : (
                <p className="mt-6 text-xs text-ink-400">Join the waitlist below.</p>
              )}
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col items-center gap-3 text-center">
          <h3 className="text-xl font-semibold text-white">Get early access to Cortex Pro</h3>
          <WaitlistForm />
        </div>
      </section>

      <footer className="border-t border-white/5 py-8 text-center text-xs text-ink-400">
        Cortex · Your second brain, alive in 3D
      </footer>
    </main>
  );
}
