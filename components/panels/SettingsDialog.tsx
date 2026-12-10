"use client";
import { download } from "@/lib/client/files";
import { BRAND } from "@/lib/brand";
import { BASE_PATH, IS_STATIC } from "@/lib/runtime";

import { Check, Copy, Download, LogOut, Plus, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import type { BrainPayload, RegionStats } from "@/lib/types";
import { Button, Modal, Spinner } from "../ui/primitives";

export function SettingsDialog(props: {
  open: boolean;
  onClose: () => void;
  brain: BrainPayload | null;
  onChanged: () => void;
  toast: (m: string) => void;
}) {
  const [health, setHealth] = useState<{ db: string; ai: string; embeddings: string; queue: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [newRegion, setNewRegion] = useState("");
  const [origin, setOrigin] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!props.open) return;
    setOrigin(window.location.origin);
    api.health().then(setHealth).catch(() => undefined);
  }, [props.open]);

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await fn();
      props.toast(done);
      props.onChanged();
    } catch (e) {
      props.toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const mcpConfig = JSON.stringify(
    { mcpServers: { cortex: { command: "npx", args: ["tsx", "<path-to-cortex>/mcp/server.ts"], env: { CORTEX_URL: origin || "http://localhost:3000", CORTEX_ACCESS_TOKEN: "<your token, if set>" } } } },
    null,
    2,
  );
  const bookmarklet = `javascript:(()=>{const s=getSelection().toString();open('${origin}${BASE_PATH}/?capture=1&url='+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title)+'&text='+encodeURIComponent(s),'_blank')})()`;

  const section = "rounded-2xl border border-white/5 bg-white/[0.02] p-4";
  const h = "mb-2 text-xs font-semibold uppercase tracking-wider text-ink-400";

  return (
    <Modal open={props.open} onClose={props.onClose} title="Settings" wide>
      <div className="grid gap-4 md:grid-cols-2">
        <section className={section}>
          <h3 className={h}>Engine</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-ink-400">AI</dt>
            <dd className={health?.ai === "offline" ? "text-[#ffd84d]" : "text-spark"}>{health ? (health.ai === "offline" ? "Offline engine" : health.ai) : "…"}</dd>
            <dt className="text-ink-400">Embeddings</dt>
            <dd>{health?.embeddings ?? "…"}</dd>
            <dt className="text-ink-400">Database</dt>
            <dd>{health ? (IS_STATIC ? "In this browser (Postgres + pgvector, WASM)" : health.db === "pglite" ? "Embedded Postgres + pgvector" : "PostgreSQL + pgvector") : "…"}</dd>
            <dt className="text-ink-400">Queue</dt>
            <dd>{health?.queue ?? 0} enriching</dd>
          </dl>
          {IS_STATIC ? (
            <p className="mt-3 text-xs leading-relaxed text-ink-300">
              This is the browser edition: everything runs in this tab and your brain is saved in this browser only (export it below
              to back it up or move it). For Claude-powered answers and sync across devices, run the full app from{" "}
              <a href={BRAND.repo} target="_blank" rel="noopener noreferrer" className="text-synapse hover:underline">GitHub</a>.
            </p>
          ) : health?.ai === "offline" && (
            <p className="mt-3 text-xs leading-relaxed text-ink-300">
              Set <code className="text-ink-100">ANTHROPIC_API_KEY</code> in <code className="text-ink-100">.env.local</code> and restart to turn on Claude for
              enrichment, answers, explanations, quizzes and gap detection. Everything works offline meanwhile.
            </p>
          )}
        </section>

        <section className={section}>
          <h3 className={h}>Your data</h3>
          <p className="mb-3 text-xs text-ink-300">Export is an Obsidian-ready vault (Markdown + [[wikilinks]]) plus a lossless cortex.json.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="soft" onClick={() => download("/api/export", "cortex-vault.zip").catch((e) => props.toast(String(e.message ?? e)))}>
              <Download size={13} /> Export vault (.zip)
            </Button>
            <Button size="sm" variant="soft" onClick={() => download("/api/export?format=json", "cortex.json").catch((e) => props.toast(String(e.message ?? e)))}>
              <Download size={13} /> JSON
            </Button>
            <Button size="sm" variant="soft" onClick={() => fileRef.current?.click()} disabled={busy === "import"}>
              {busy === "import" ? <Spinner /> : <Upload size={13} />} Import
            </Button>
            <input
              ref={fileRef}
              type="file"
              hidden
              multiple
              accept=".json,.zip,.md,.markdown,.txt"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                if (files.length)
                  run("import", async () => {
                    const r = await api.import(files);
                    props.toast(`Imported ${r.neurons} neurons, ${r.synapses} synapses`);
                  }, "Import finished");
                e.target.value = "";
              }}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2 border-t border-white/5 pt-3">
            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => run("seed", () => api.admin("seed-demo"), "Demo brain loaded")}>
              {busy === "seed" ? <Spinner /> : null} Load demo brain
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={busy !== null}
              onClick={() => {
                if (confirm("Delete ALL neurons and synapses? Export first if you want a backup.")) run("clear", () => api.admin("clear"), "Brain cleared");
              }}
            >
              <Trash2 size={13} /> Clear brain
            </Button>
          </div>
        </section>

        <section className={section + " md:col-span-2"}>
          <h3 className={h}>Regions</h3>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {props.brain?.regions.map((r) => (
              <RegionRow key={r.id} region={r} all={props.brain!.regions} onChanged={props.onChanged} toast={props.toast} />
            ))}
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (newRegion.trim()) run("region", () => api.createRegion({ name: newRegion.trim() }).then(() => setNewRegion("")), "Region created");
            }}
          >
            <input value={newRegion} onChange={(e) => setNewRegion(e.target.value)} placeholder="New region, e.g. Kubernetes" className="flex-1 rounded-xl border border-white/10 bg-ink-900 px-3 py-1.5 text-sm outline-none focus:border-synapse/60" />
            <Button size="sm" variant="soft" type="submit"><Plus size={13} /> Add</Button>
          </form>
        </section>

        <section className={section}>
          <h3 className={h}>Use from Claude Code or any MCP client</h3>
          <p className="mb-2 text-xs text-ink-300">Add to your MCP config (e.g. <code>.mcp.json</code> or <code>claude mcp add</code>):</p>
          <CopyBlock text={mcpConfig} />
        </section>

        <section className={section}>
          <h3 className={h}>Capture from any web page</h3>
          <p className="mb-2 text-xs text-ink-300">Drag this to your bookmarks bar. Select text on a page and click it.</p>
          <a href={bookmarklet} onClick={(e) => e.preventDefault()} className="inline-flex items-center gap-2 rounded-xl border border-spark/40 bg-spark/10 px-3 py-1.5 text-sm text-spark">
            ⚡ Send to Cortex
          </a>
          <p className="mt-3 text-xs text-ink-400">On mobile, install Cortex (Add to Home Screen) and use the system Share sheet.</p>
          {!IS_STATIC && (
            <Button size="sm" variant="ghost" className="mt-3" onClick={async () => { await api.logout(); window.location.href = "/login"; }}>
              <LogOut size={13} /> Sign out
            </Button>
          )}
        </section>
      </div>
    </Modal>
  );
}

function RegionRow({ region, all, onChanged, toast }: { region: RegionStats; all: RegionStats[]; onChanged: () => void; toast: (m: string) => void }) {
  const [name, setName] = useState(region.name);
  return (
    <div className="flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-white/5">
      <input
        type="color"
        value={region.color}
        onChange={async (e) => { await api.updateRegion(region.id, { color: e.target.value }); onChanged(); }}
        className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent"
        aria-label={`${region.name} color`}
      />
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={async () => { if (name.trim() && name !== region.name) { await api.updateRegion(region.id, { name }); onChanged(); } }}
        className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        aria-label="Region name"
      />
      <span className="text-xs text-ink-400">{region.nodeCount}</span>
      <button
        className="rounded p-1 text-ink-400 hover:text-fade"
        aria-label={`Delete ${region.name}`}
        onClick={async () => {
          const other = all.find((r) => r.id !== region.id);
          if (!confirm(region.nodeCount ? `Delete “${region.name}” and move its ${region.nodeCount} neurons to “${other?.name}”?` : `Delete “${region.name}”?`)) return;
          try {
            await api.deleteRegion(region.id, region.nodeCount ? other?.id : undefined);
            onChanged();
          } catch (e) {
            toast((e as Error).message);
          }
        }}
      >
        <Trash2 size={12} />
      </button>
    </div>
  );
}

function CopyBlock({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative">
      <pre className="max-h-40 overflow-auto rounded-xl bg-ink-950 p-3 text-[11px] leading-relaxed text-ink-200 scroll-thin">{text}</pre>
      <button
        className="absolute right-2 top-2 rounded-lg bg-white/10 p-1.5 text-ink-200 hover:bg-white/20"
        aria-label="Copy"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
      >
        {copied ? <Check size={12} /> : <Copy size={12} />}
      </button>
    </div>
  );
}
