"use client";
import { useFileUrl } from "@/lib/client/files";
import { asset } from "@/lib/runtime";

import clsx from "clsx";
import {
  BrainCircuit,
  Check,
  ExternalLink,
  FileText,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, streamText } from "@/lib/client/api";
import { EDGE_LABELS, EDGE_TYPES, NODE_KINDS, type EdgeType, type NeuronDetail, type NeuronLite, type RegionStats } from "@/lib/types";
import { Markdown } from "../ui/Markdown";
import { Button, Chip, Drawer, MasteryDot, MasteryRing, Spinner, timeAgo } from "../ui/primitives";

type Tab = "notes" | "links" | "explain";

export function KnowledgeCard(props: {
  id: string | null;
  version: number;
  regions: RegionStats[];
  onClose: () => void;
  onSelect: (id: string) => void;
  onChanged: () => void;
  toast: (msg: string) => void;
}) {
  const { id } = props;
  const [detail, setDetail] = useState<NeuronDetail | null>(null);
  const [tab, setTab] = useState<Tab>("notes");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setDetail(await api.node(id));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    setEditing(false);
    setTab("notes");
    setDetail(null);
    load();
  }, [id, load]);

  useEffect(() => {
    if (id && !editing) load();
    // refresh when the brain changes (e.g. enrichment finished)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.version]);

  const region = props.regions.find((r) => r.id === detail?.regionId);
  const color = region?.color ?? "#7c9cff";

  return (
    <Drawer
      open={Boolean(id)}
      onClose={props.onClose}
      width={480}
      title={
        <span className="flex items-center gap-2">
          <BrainCircuit size={16} style={{ color }} />
          Knowledge card
        </span>
      }
    >
      {error && <p className="p-5 text-sm text-fade">{error}</p>}
      {!detail && !error && (
        <div className="space-y-3 p-5">
          <div className="shimmer h-6 w-3/4 rounded" />
          <div className="shimmer h-20 rounded" />
          <div className="shimmer h-40 rounded" />
        </div>
      )}
      {detail && !editing && (
        <article className="p-5" data-testid="knowledge-card">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Chip color={color}>{region?.name}</Chip>
            <Chip>{detail.kind}</Chip>
            {detail.sourceType !== "manual" && detail.sourceType !== "text" && <Chip>{detail.sourceType}</Chip>}
          </div>
          <h1 className="text-xl font-semibold leading-snug text-white">{detail.title}</h1>

          {detail.status === "enriching" && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-spark/30 bg-spark/10 px-3 py-2 text-xs text-spark">
              <Spinner className="!h-3 !w-3 border-spark/30 border-t-spark" /> AI is reading this and wiring it into your brain…
            </div>
          )}
          {detail.status === "failed" && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-fade/30 bg-fade/10 px-3 py-2 text-xs text-fade">
              <span>{detail.summary || "Enrichment failed."}</span>
              <Button size="sm" variant="soft" onClick={async () => { await api.reenrich(detail.id); props.onChanged(); load(); }}>
                <RefreshCw size={12} /> Retry
              </Button>
            </div>
          )}

          <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/5 bg-white/[0.02] p-3">
            <MasteryRing value={detail.mastery} color={color} />
            <dl className="grid flex-1 grid-cols-2 gap-x-3 gap-y-1 text-xs">
              <dt className="text-ink-400">Reviewed</dt>
              <dd>{detail.reviewCount}×</dd>
              <dt className="text-ink-400">Last review</dt>
              <dd>{timeAgo(detail.lastReviewedAt)}</dd>
              <dt className="text-ink-400">Next review</dt>
              <dd className={detail.nextReviewAt && new Date(detail.nextReviewAt) <= new Date() ? "text-fade" : ""}>
                {detail.nextReviewAt && new Date(detail.nextReviewAt) <= new Date() ? "due now" : timeAgo(detail.nextReviewAt)}
              </dd>
              <dt className="text-ink-400">Learned</dt>
              <dd>{timeAgo(detail.createdAt)}</dd>
            </dl>
          </div>

          {detail.summary && detail.status !== "failed" && (
            <p className="mt-4 border-l-2 pl-3 text-sm leading-relaxed text-ink-200" style={{ borderColor: color }}>
              {detail.summary}
            </p>
          )}

          {detail.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {detail.tags.map((t) => (
                <span key={t} className="text-xs text-ink-300">#{t}</span>
              ))}
            </div>
          )}

          <div role="tablist" className="mt-5 flex gap-1 border-b border-white/5">
            {(["notes", "links", "explain"] as Tab[]).map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={clsx("-mb-px border-b-2 px-3 py-2 text-xs font-medium capitalize", tab === t ? "border-synapse text-white" : "border-transparent text-ink-300 hover:text-white")}
              >
                {t === "links" ? `Links (${detail.links.length})` : t === "explain" ? "Explain this to me" : "Notes"}
              </button>
            ))}
          </div>

          <div className="pt-4">
            {tab === "notes" && <NotesTab detail={detail} onWiki={async (title) => {
              const hits = await api.titleSearch(title);
              const hit = hits.find((h) => h.title.toLowerCase() === title.toLowerCase()) ?? hits[0];
              if (hit) props.onSelect(hit.id);
              else props.toast(`No neuron called “${title}” yet`);
            }} />}
            {tab === "links" && <LinksTab detail={detail} regions={props.regions} onSelect={props.onSelect} onChanged={() => { load(); props.onChanged(); }} />}
            {tab === "explain" && <ExplainTab id={detail.id} />}
          </div>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-white/5 pt-4">
            <Button size="sm" variant="soft" onClick={() => setEditing(true)}>
              <Pencil size={13} /> Edit
            </Button>
            <Button size="sm" variant="soft" onClick={async () => { await api.reenrich(detail.id); props.toast("Re-enriching…"); props.onChanged(); load(); }}>
              <Sparkles size={13} /> Re-enrich
            </Button>
            <Button
              size="sm"
              variant="danger"
              className="ml-auto"
              onClick={async () => {
                if (!confirm(`Delete “${detail.title}”? This removes its synapses too.`)) return;
                await api.deleteNode(detail.id);
                props.toast("Neuron deleted");
                props.onChanged();
                props.onClose();
              }}
            >
              <Trash2 size={13} /> Delete
            </Button>
          </div>
        </article>
      )}
      {detail && editing && (
        <EditForm
          detail={detail}
          regions={props.regions}
          onCancel={() => setEditing(false)}
          onSaved={(d) => {
            setDetail(d);
            setEditing(false);
            props.onChanged();
            props.toast("Saved");
          }}
        />
      )}
    </Drawer>
  );
}

function AttachmentView({ a }: { a: NeuronDetail["attachments"][number] }) {
  const url = useFileUrl(a.id);
  if (!url) return <div className="h-10 animate-pulse rounded-lg bg-white/5" />;
  return a.mime.startsWith("image/") ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={a.name} className="max-h-72 rounded-xl border border-white/10" />
  ) : (
    <a href={url} target="_blank" rel="noopener" download={a.name} className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm hover:bg-white/5">
      <FileText size={14} /> {a.name} <span className="ml-auto text-xs text-ink-400">{Math.round(a.size / 1024)} KB</span>
    </a>
  );
}

function NotesTab({ detail, onWiki }: { detail: NeuronDetail; onWiki: (t: string) => void }) {
  return (
    <div className="space-y-4">
      {detail.body ? <Markdown onWikiLink={onWiki}>{detail.body}</Markdown> : <p className="text-sm text-ink-400">No notes yet.</p>}
      {detail.attachments.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-400">Attachments</h3>
          {detail.attachments.map((a) => (
            <AttachmentView key={a.id} a={a} />
          ))}
        </div>
      )}
      {detail.sourceUrl && (
        <a href={detail.sourceUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-xs text-synapse hover:underline">
          <ExternalLink size={12} /> {detail.sourceUrl}
        </a>
      )}
    </div>
  );
}

function LinksTab({ detail, onSelect, onChanged }: { detail: NeuronDetail; regions: RegionStats[]; onSelect: (id: string) => void; onChanged: () => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<NeuronLite[]>([]);
  const [type, setType] = useState<EdgeType>("related");
  useEffect(() => {
    if (!q.trim()) return setResults([]);
    const t = setTimeout(() => api.titleSearch(q).then((r) => setResults(r.filter((x) => x.id !== detail.id))), 180);
    return () => clearTimeout(t);
  }, [q, detail.id]);

  const suggested = detail.links.filter((l) => l.edge.status === "suggested");
  const confirmed = detail.links.filter((l) => l.edge.status === "confirmed");

  return (
    <div className="space-y-5">
      {suggested.length > 0 && (
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-spark">
            <Sparkles size={12} /> Suggested by AI
          </h3>
          <ul className="space-y-1.5">
            {suggested.map((l) => (
              <li key={l.edge.id} className="rounded-xl border border-dashed border-spark/30 bg-spark/5 p-2.5">
                <div className="flex items-center gap-2">
                  <button onClick={() => onSelect(l.node.id)} className="flex-1 truncate text-left text-sm hover:underline">
                    {EDGE_LABELS[l.edge.type]} <strong>{l.node.title}</strong>
                  </button>
                  <button aria-label="Confirm link" className="rounded-lg p-1.5 text-spark hover:bg-spark/15" onClick={async () => { await api.confirmEdge(l.edge.id); onChanged(); }}>
                    <Check size={14} />
                  </button>
                  <button aria-label="Dismiss link" className="rounded-lg p-1.5 text-ink-300 hover:bg-white/10" onClick={async () => { await api.deleteEdge(l.edge.id); onChanged(); }}>
                    <X size={14} />
                  </button>
                </div>
                {l.edge.reason && <p className="mt-1 text-xs text-ink-300">{l.edge.reason}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-400">Synapses</h3>
        {confirmed.length === 0 && <p className="text-sm text-ink-400">Not connected to anything yet.</p>}
        <ul className="space-y-1">
          {confirmed.map((l) => (
            <li key={l.edge.id} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5">
              <MasteryDot mastery={l.node.mastery} color="#7c9cff" />
              <span className="shrink-0 text-xs text-ink-400">{l.direction === "out" ? EDGE_LABELS[l.edge.type] : `← ${EDGE_LABELS[l.edge.type]}`}</span>
              <button onClick={() => onSelect(l.node.id)} className="flex-1 truncate text-left text-sm hover:underline">
                {l.node.title}
              </button>
              <button aria-label="Remove link" className="invisible rounded p-1 text-ink-400 hover:text-fade group-hover:visible" onClick={async () => { await api.deleteEdge(l.edge.id); onChanged(); }}>
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-xl border border-white/5 p-3">
        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-400">
          <Link2 size={12} /> Add a synapse
        </h3>
        <div className="flex gap-2">
          <select value={type} onChange={(e) => setType(e.target.value as EdgeType)} className="rounded-lg border border-white/10 bg-ink-900 px-2 text-xs" aria-label="Link type">
            {EDGE_TYPES.map((t) => (
              <option key={t} value={t}>{EDGE_LABELS[t]}</option>
            ))}
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a neuron…" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-ink-900 px-3 py-1.5 text-sm outline-none focus:border-synapse/60" />
        </div>
        {results.length > 0 && (
          <ul className="mt-2 max-h-48 overflow-y-auto scroll-thin">
            {results.map((r) => (
              <li key={r.id}>
                <button
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/5"
                  onClick={async () => {
                    await api.createEdge({ sourceId: detail.id, targetId: r.id, type });
                    setQ("");
                    onChanged();
                  }}
                >
                  <Plus size={13} className="text-spark" /> {r.title}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ExplainTab({ id }: { id: string }) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const run = async () => {
    abort.current?.abort();
    abort.current = new AbortController();
    setText("");
    setLoading(true);
    try {
      await streamText(asset(`/api/nodes/${id}/explain`), (c) => setText((t) => t + c), abort.current.signal);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setText(`> ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  };
  return (
    <div>
      {!text && !loading && (
        <div className="rounded-2xl border border-synapse/20 bg-synapse/5 p-4 text-center">
          <p className="mb-3 text-sm text-ink-200">Get a tutor-style explanation built from your own notes and everything this neuron connects to.</p>
          <Button variant="primary" onClick={run}>
            <Sparkles size={14} /> Explain this to me
          </Button>
        </div>
      )}
      {loading && !text && <div className="shimmer h-32 rounded-xl" />}
      {text && <Markdown>{text}</Markdown>}
      {text && !loading && (
        <Button size="sm" variant="ghost" className="mt-3" onClick={run}>
          <RefreshCw size={12} /> Regenerate
        </Button>
      )}
    </div>
  );
}

function EditForm({
  detail,
  regions,
  onCancel,
  onSaved,
}: {
  detail: NeuronDetail;
  regions: RegionStats[];
  onCancel: () => void;
  onSaved: (d: NeuronDetail) => void;
}) {
  const [f, setF] = useState({
    title: detail.title,
    summary: detail.summary,
    body: detail.body,
    tags: detail.tags.join(", "),
    regionId: detail.regionId,
    kind: detail.kind,
    confidence: detail.confidence,
  });
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const input = "w-full rounded-xl border border-white/10 bg-ink-900/80 px-3 py-2 text-sm outline-none focus:border-synapse/60";
  return (
    <form
      className="space-y-3 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
          onSaved(
            await api.updateNode(detail.id, {
              title: f.title,
              summary: f.summary,
              body: f.body,
              tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
              regionId: f.regionId,
              kind: f.kind,
              confidence: f.confidence,
            }),
          );
        } finally {
          setSaving(false);
        }
      }}
    >
      <label className="block text-xs text-ink-300">
        Title
        <input className={input + " mt-1"} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs text-ink-300">
          Region
          <select className={input + " mt-1"} value={f.regionId} onChange={(e) => setF({ ...f, regionId: e.target.value })}>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-ink-300">
          Kind
          <select className={input + " mt-1"} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as typeof f.kind })}>
            {NODE_KINDS.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-xs text-ink-300">
        Summary
        <textarea className={input + " mt-1"} rows={3} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} />
      </label>
      <div>
        <div className="flex items-center justify-between text-xs text-ink-300">
          <span>Notes (Markdown, code blocks, ```mermaid diagrams, [[wikilinks]])</span>
          <button type="button" className="text-synapse" onClick={() => setPreview(!preview)}>{preview ? "Edit" : "Preview"}</button>
        </div>
        {preview ? (
          <div className="mt-1 min-h-[200px] rounded-xl border border-white/10 p-3"><Markdown>{f.body}</Markdown></div>
        ) : (
          <textarea className={input + " mt-1 font-mono text-[13px]"} rows={14} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
        )}
      </div>
      <label className="block text-xs text-ink-300">
        Tags (comma separated)
        <input className={input + " mt-1"} value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} />
      </label>
      <label className="block text-xs text-ink-300">
        How confident are you? {Math.round(f.confidence * 100)}%
        <input type="range" min={0} max={1} step={0.05} value={f.confidence} onChange={(e) => setF({ ...f, confidence: Number(e.target.value) })} className="mt-1 w-full accent-[#7c9cff]" />
      </label>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={saving}>{saving ? <Spinner /> : <Check size={14} />} Save</Button>
      </div>
    </form>
  );
}
