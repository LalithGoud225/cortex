"use client";

import { asset } from "@/lib/runtime";
import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Box,
  ChevronLeft,
  Filter,
  GraduationCap,
  List,
  MessageCircleQuestion,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  Square,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { buildGraph, type GNode } from "@/lib/client/graph";
import { FADING_THRESHOLD } from "@/lib/mastery";
import { NODE_KINDS, SOURCE_TYPES, type BrainPayload, type NodeKind, type SourceType } from "@/lib/types";
import ListView from "./brain/ListView";
import { AskPanel } from "./panels/AskPanel";
import { CaptureDialog, flushOutbox, type CapturePrefill } from "./panels/CaptureDialog";
import { CommandPalette } from "./panels/CommandPalette";
import { InsightsPanel } from "./panels/InsightsPanel";
import { KnowledgeCard } from "./panels/KnowledgeCard";
import { ReviewPanel } from "./panels/ReviewPanel";
import { SettingsDialog } from "./panels/SettingsDialog";
import { IconButton, Spinner } from "./ui/primitives";

const Brain3D = dynamic(() => import("./brain/Brain3D"), { ssr: false, loading: () => <BrainLoading /> });
const Brain2D = dynamic(() => import("./brain/Brain2D"), { ssr: false, loading: () => <BrainLoading /> });

type View = "3d" | "2d" | "list";
type MasteryFilter = "all" | "strong" | "fading" | "due" | "recent";
type Panel = null | "capture" | "ask" | "review" | "insights" | "settings" | "palette";

function BrainLoading() {
  return (
    <div className="grid h-dvh w-full place-items-center">
      <div className="flex flex-col items-center gap-3 text-ink-300">
        <div className="relative h-16 w-16">
          <span className="absolute inset-0 animate-ping rounded-full bg-synapse/30" />
          <span className="absolute inset-3 rounded-full bg-synapse/60 shadow-[0_0_40px_#7c9cff]" />
        </div>
        <span className="text-sm">Waking up your brain…</span>
      </div>
    </div>
  );
}

function useWindowSize() {
  const [size, setSize] = useState({ w: 1280, h: 800 });
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return size;
}

export default function BrainApp() {
  const [brain, setBrain] = useState<BrainPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [view, setView] = useState<View>("3d");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusedRegion, setFocusedRegion] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [askQuestion, setAskQuestion] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<{ ids: Set<string>; hops: Array<{ from: string; to: string }> }>({ ids: new Set(), hops: [] });
  const [prefill, setPrefill] = useState<CapturePrefill | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [mastery, setMastery] = useState<MasteryFilter>("all");
  const [kinds, setKinds] = useState<Set<NodeKind>>(new Set());
  const [sources, setSources] = useState<Set<SourceType>>(new Set());
  const [tag, setTag] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [timeline, setTimeline] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [legendOpen, setLegendOpen] = useState(true);
  const prevNodes = useRef(new Map<string, GNode>());
  const { w, h } = useWindowSize();

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    window.clearTimeout((toast as unknown as { t?: number }).t);
    (toast as unknown as { t?: number }).t = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const b = await api.brain();
      setBrain(b);
      setLoadError(null);
      setVersion((v) => v + 1);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, []);

  /* initial load, share-target / bookmarklet prefill, offline outbox */
  useEffect(() => {
    refresh();
    if (window.innerWidth < 768) setLegendOpen(false);
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("capture") || sp.get("url") || sp.get("text")) {
      setPrefill({ url: sp.get("url") ?? undefined, text: sp.get("text") ?? undefined, title: sp.get("title") ?? undefined });
      setPanel("capture");
      window.history.replaceState(null, "", asset("/"));
    }
    const sync = () =>
      flushOutbox().then((n) => {
        if (n) {
          toast(`Synced ${n} offline capture${n > 1 ? "s" : ""}`);
          refresh();
        }
      });
    sync();
    window.addEventListener("online", sync);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh, toast]);

  /* poll while neurons are being enriched */
  const enriching = brain?.nodes.some((n) => n.status === "enriching") ?? false;
  useEffect(() => {
    if (!enriching) return;
    const t = setInterval(refresh, 2500);
    return () => clearInterval(t);
  }, [enriching, refresh]);

  const graph = useMemo(() => {
    if (!brain) return null;
    const g = buildGraph(brain, prevNodes.current);
    prevNodes.current = g.index;
    return g;
  }, [brain]);

  const titleMap = useMemo(() => new Map((brain?.nodes ?? []).map((n) => [n.id, n.title])), [brain]);

  const timeRange = useMemo(() => {
    if (!brain?.nodes.length) return null;
    const ts = brain.nodes.map((n) => new Date(n.createdAt).getTime());
    return { min: Math.min(...ts), max: Date.now() };
  }, [brain]);

  /* timeline playback: watch your brain grow */
  useEffect(() => {
    if (!playing || !timeRange) return;
    const span = timeRange.max - timeRange.min;
    const step = span / 160;
    const t = setInterval(() => {
      setTimeline((cur) => {
        const next = (cur ?? timeRange.min) + step;
        if (next >= timeRange.max) {
          setPlaying(false);
          return null;
        }
        return next;
      });
    }, 50);
    return () => clearInterval(t);
  }, [playing, timeRange]);

  const visible = useMemo(() => {
    const set = new Set<string>();
    if (!brain) return set;
    const now = Date.now();
    const tagQ = tag.trim().toLowerCase().replace(/^#/, "");
    for (const n of brain.nodes) {
      if (timeline != null && new Date(n.createdAt).getTime() > timeline) continue;
      if (kinds.size && !kinds.has(n.kind)) continue;
      if (sources.size && !sources.has(n.sourceType)) continue;
      if (tagQ && !n.tags.some((t) => t.includes(tagQ)) && !n.title.toLowerCase().includes(tagQ)) continue;
      if (mastery === "strong" && n.mastery < 0.6) continue;
      if (mastery === "fading" && n.mastery >= FADING_THRESHOLD) continue;
      if (mastery === "due" && !(n.nextReviewAt && new Date(n.nextReviewAt).getTime() <= now)) continue;
      if (mastery === "recent" && now - new Date(n.createdAt).getTime() > 7 * 86_400_000) continue;
      set.add(n.id);
    }
    return set;
  }, [brain, timeline, kinds, sources, tag, mastery]);

  const filtersActive = mastery !== "all" || kinds.size > 0 || sources.size > 0 || tag.trim() !== "";

  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) setPanel((p) => (p === "insights" || p === "palette" ? null : p));
  }, []);

  const openCapture = useCallback((text?: string, regionId?: string) => {
    setPrefill(text || regionId ? { text, regionId } : null);
    setPanel("capture");
  }, []);

  const openAsk = useCallback((q?: string) => {
    setAskOpen(true);
    setAskQuestion(q ?? null);
    setPanel(null);
  }, []);

  /* keyboard shortcuts */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPanel((p) => (p === "palette" ? null : "palette"));
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || panel) return;
      const k = e.key.toLowerCase();
      if (k === "c") { e.preventDefault(); openCapture(); }
      else if (k === "a") { e.preventDefault(); openAsk(); }
      else if (k === "r") setPanel("review");
      else if (k === "i") setPanel("insights");
      else if (k === "/") { e.preventDefault(); setPanel("palette"); }
      else if (k === "1") setView("3d");
      else if (k === "2") setView("2d");
      else if (k === "3") setView("list");
      else if (k === "escape") {
        if (selectedId) setSelectedId(null);
        else if (focusedRegion) setFocusedRegion(null);
        else if (highlight.ids.size) setHighlight({ ids: new Set(), hops: [] });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel, selectedId, focusedRegion, highlight, openCapture, openAsk]);

  if (loadError && !brain) {
    return (
      <div className="grid h-dvh place-items-center p-6 text-center">
        <div>
          <p className="text-lg font-semibold">Cortex couldn't load your brain.</p>
          <p className="mt-2 text-sm text-ink-300">{loadError}</p>
          <button className="mt-4 rounded-xl bg-synapse px-4 py-2 text-sm" onClick={refresh}>Try again</button>
        </div>
      </div>
    );
  }
  if (!brain || !graph) return <BrainLoading />;

  const focused = brain.regions.find((r) => r.id === focusedRegion);
  const viewProps = {
    nodes: graph.nodes,
    links: graph.links,
    visible,
    selectedId,
    focusedRegion,
    highlight: highlight.ids,
    highlightHops: highlight.hops,
    linkCutoff: timeline,
    onSelect: select,
    onRegion: (id: string | null) => {
      setFocusedRegion(id);
      setSelectedId(null);
    },
    width: w,
    height: h,
  };

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[radial-gradient(ellipse_at_center,#11163a_0%,#05060d_65%)]">
      {/* starfield */}
      <div className="pointer-events-none absolute inset-0 opacity-50 [background-image:radial-gradient(1px_1px_at_20%_30%,#fff8,transparent),radial-gradient(1px_1px_at_70%_80%,#fff6,transparent),radial-gradient(1px_1px_at_40%_70%,#fff5,transparent),radial-gradient(1px_1px_at_85%_20%,#fff7,transparent),radial-gradient(1px_1px_at_10%_85%,#fff5,transparent)]" />

      {/* the brain */}
      <div className="absolute inset-0">
        {view === "3d" && <Brain3D {...viewProps} />}
        {view === "2d" && <Brain2D {...viewProps} />}
        {view === "list" && <ListView regions={brain.regions} nodes={graph.nodes} visible={visible} selectedId={selectedId} onSelect={(id) => select(id)} />}
      </div>

      {/* top-left: brand + stats */}
      <header className="pointer-events-none absolute left-3 right-3 top-3 z-30 flex items-start justify-between gap-3">
        <div className="pointer-events-auto glass flex items-center gap-4 rounded-2xl px-4 py-2.5">
          <a href={asset("/welcome/")} className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={asset("/icon.svg")} alt="" className="h-7 w-7" />
            <span className="text-[15px] font-semibold tracking-tight text-white">Cortex</span>
          </a>
          <div className="hidden items-center gap-4 text-xs text-ink-300 md:flex" data-testid="stats">
            <Stat v={brain.stats.neurons} l="neurons" />
            <Stat v={brain.stats.synapses} l="synapses" />
            <Stat v={`${Math.round(brain.stats.avgMastery * 100)}%`} l="mastery" />
            {brain.stats.fading > 0 && (
              <button className="pointer-events-auto text-fade hover:underline" onClick={() => setMastery(mastery === "fading" ? "all" : "fading")}>
                <Stat v={brain.stats.fading} l="fading" />
              </button>
            )}
            {enriching && (
              <span className="flex items-center gap-1.5 text-spark"><Spinner className="!h-3 !w-3 border-spark/30 border-t-spark" /> enriching</span>
            )}
          </div>
        </div>

        <button
          onClick={() => setPanel("palette")}
          className="pointer-events-auto glass hidden h-11 w-[min(420px,36vw)] items-center gap-3 rounded-2xl px-4 text-sm text-ink-300 hover:text-white lg:flex"
          data-testid="open-palette"
        >
          <Search size={15} /> Search or ask your brain… <span className="kbd ml-auto">⌘K</span>
        </button>

        <div className="pointer-events-auto glass flex items-center gap-1 rounded-2xl p-1">
          <IconButton label="Search (⌘K)" onClick={() => setPanel("palette")} className="lg:hidden"><Search size={17} /></IconButton>
          <IconButton label="3D brain (1)" active={view === "3d"} onClick={() => setView("3d")}><Box size={17} /></IconButton>
          <IconButton label="2D map (2)" active={view === "2d"} onClick={() => setView("2d")}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="8" r="2.5" /><circle cx="10" cy="18" r="2.5" /><path d="M8 7l8 1M7.5 8l2 8M16.5 10l-5 6" /></svg>
          </IconButton>
          <IconButton label="List view (3)" active={view === "list"} onClick={() => setView("list")}><List size={17} /></IconButton>
          <div className="mx-1 h-6 w-px bg-white/10" />
          <IconButton label="Settings" onClick={() => setPanel("settings")}><Settings size={17} /></IconButton>
        </div>
      </header>

      {/* breadcrumb when zoomed into a region */}
      <AnimatePresence>
        {focused && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute left-1/2 top-20 z-20 -translate-x-1/2">
            <button onClick={() => setFocusedRegion(null)} className="glass flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm">
              <ChevronLeft size={14} /> Brain <span className="text-ink-400">/</span>
              <span className="h-2 w-2 rounded-full" style={{ background: focused.color }} /> {focused.name}
              <span className="text-xs text-ink-400">· {focused.nodeCount} neurons</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* region legend */}
      {view !== "list" && (
        <nav aria-label="Regions" className="absolute left-3 top-[76px] z-20 max-sm:top-auto max-sm:bottom-40">
          <div className="glass w-60 rounded-2xl p-2 max-sm:w-auto">
            <button onClick={() => setLegendOpen(!legendOpen)} className="flex w-full items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-400">
              Regions <span>{legendOpen ? "–" : "+"}</span>
            </button>
            {legendOpen && (
              <ul className="mt-1 space-y-0.5" data-testid="legend">
                {brain.regions.map((r) => (
                  <li key={r.id}>
                    <button
                      onClick={() => { setFocusedRegion(focusedRegion === r.id ? null : r.id); setSelectedId(null); }}
                      className={clsx("group flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm", focusedRegion === r.id ? "bg-white/10" : "hover:bg-white/5")}
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color, boxShadow: `0 0 10px ${r.color}` }} />
                      <span className="flex-1 truncate">{r.name}</span>
                      <span className="text-xs text-ink-400">{r.nodeCount}</span>
                    </button>
                    <div className="mx-2 mb-1 h-0.5 overflow-hidden rounded bg-white/5">
                      <div className="h-full" style={{ width: `${r.avgMastery * 100}%`, background: r.color, opacity: 0.7 }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </nav>
      )}

      {/* empty brain */}
      {brain.stats.neurons === 0 && (
        <div className="absolute inset-0 z-10 grid place-items-center p-6">
          <div className="glass max-w-md rounded-3xl p-8 text-center">
            <h2 className="text-xl font-semibold">Your brain is empty — for now.</h2>
            <p className="mt-2 text-sm text-ink-300">Capture the first thing you learned today. Cortex will title it, place it in the right region and wire it to what you know.</p>
            <div className="mt-5 flex justify-center gap-2">
              <button className="rounded-xl bg-synapse px-4 py-2 text-sm font-medium text-white" onClick={() => openCapture()}>Capture something</button>
              <button className="rounded-xl border border-white/10 px-4 py-2 text-sm" onClick={async () => { await api.admin("seed-demo"); refresh(); }}>Load demo brain</button>
            </div>
          </div>
        </div>
      )}

      {/* bottom: timeline + filters + dock */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex flex-col items-center gap-2">
        <AnimatePresence>
          {filtersOpen && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="pointer-events-auto glass w-[min(640px,100%)] rounded-2xl p-4" data-testid="filters">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-ink-400">Show</span>
                {(["all", "strong", "fading", "due", "recent"] as MasteryFilter[]).map((m) => (
                  <FilterChip key={m} on={mastery === m} onClick={() => setMastery(m)}>
                    {m === "all" ? "Everything" : m === "strong" ? "Strong" : m === "fading" ? "Fading" : m === "due" ? "Due for review" : "Learned this week"}
                  </FilterChip>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-ink-400">Kind</span>
                {NODE_KINDS.map((k) => (
                  <FilterChip key={k} on={kinds.has(k)} onClick={() => setKinds(toggle(kinds, k))}>{k}</FilterChip>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-ink-400">Source</span>
                {SOURCE_TYPES.map((s) => (
                  <FilterChip key={s} on={sources.has(s)} onClick={() => setSources(toggle(sources, s))}>{s}</FilterChip>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Filter by #tag or title…" className="flex-1 rounded-xl border border-white/10 bg-ink-900 px-3 py-1.5 text-sm outline-none focus:border-synapse/60" />
                {filtersActive && (
                  <button className="text-xs text-ink-300 hover:text-white" onClick={() => { setMastery("all"); setKinds(new Set()); setSources(new Set()); setTag(""); }}>Reset</button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {timeRange && view !== "list" && (
          <div className="pointer-events-auto glass flex w-[min(640px,100%)] items-center gap-3 rounded-2xl px-3 py-1.5" data-testid="timeline">
            <button
              aria-label={playing ? "Pause timeline" : "Play: watch your brain grow"}
              title="Watch your brain grow"
              className="grid h-7 w-7 place-items-center rounded-lg text-ink-200 hover:bg-white/10"
              onClick={() => {
                if (!playing && (timeline == null || timeline >= timeRange.max)) setTimeline(timeRange.min);
                setPlaying(!playing);
              }}
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <input
              type="range"
              className="timeline flex-1"
              min={timeRange.min}
              max={timeRange.max}
              step={(timeRange.max - timeRange.min) / 500 || 1}
              value={timeline ?? timeRange.max}
              onChange={(e) => { setPlaying(false); const v = Number(e.target.value); setTimeline(v >= timeRange.max - 1000 ? null : v); }}
              aria-label="Timeline"
            />
            <span className="w-24 text-right text-xs tabular-nums text-ink-300">
              {timeline == null ? "Today" : new Date(timeline).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "2-digit" })}
            </span>
            {timeline != null && (
              <button aria-label="Back to today" className="grid h-7 w-7 place-items-center rounded-lg text-ink-300 hover:bg-white/10" onClick={() => { setPlaying(false); setTimeline(null); }}>
                <Square size={12} />
              </button>
            )}
          </div>
        )}

        <div className="pointer-events-auto glass flex items-center gap-1 rounded-2xl p-1.5" role="toolbar" aria-label="Actions">
          <button onClick={() => openCapture()} className="flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#7c9cff] to-[#6a5cff] px-4 text-sm font-medium text-white shadow-[0_0_24px_-6px_#7c9cff] hover:brightness-110" data-testid="capture-button">
            <Plus size={16} /> Capture <span className="kbd hidden !border-white/30 !text-white/80 sm:inline">C</span>
          </button>
          <IconButton label="Ask your brain (A)" active={askOpen} onClick={() => (askOpen ? setAskOpen(false) : openAsk())}><MessageCircleQuestion size={18} /></IconButton>
          <IconButton label="Review (R)" badge={brain.stats.dueReviews > 99 ? "99+" : brain.stats.dueReviews} onClick={() => setPanel("review")}><GraduationCap size={18} /></IconButton>
          <IconButton label="Insights (I)" onClick={() => setPanel("insights")}><Activity size={18} /></IconButton>
          <IconButton label="Filters" active={filtersOpen || filtersActive} onClick={() => setFiltersOpen(!filtersOpen)}><Filter size={17} /></IconButton>
        </div>
      </div>

      {/* panels */}
      <KnowledgeCard
        id={selectedId}
        version={version}
        regions={brain.regions}
        onClose={() => setSelectedId(null)}
        onSelect={(id) => select(id)}
        onChanged={refresh}
        toast={toast}
      />
      <AskPanel
        open={askOpen}
        onClose={() => setAskOpen(false)}
        regions={brain.regions}
        onSelect={(id) => select(id)}
        onHighlight={(ids, hops) => setHighlight({ ids: new Set(ids), hops })}
        initialQuestion={askQuestion}
      />
      <CaptureDialog
        open={panel === "capture"}
        prefill={prefill}
        regions={brain.regions}
        aiEnabled={brain.ai.enabled}
        onClose={() => setPanel(null)}
        onCaptured={(n) => {
          toast(`“${n.title.slice(0, 40)}” is sparking into your brain…`);
          refresh().then(() => setSelectedId(n.id));
        }}
        toast={toast}
      />
      <ReviewPanel open={panel === "review"} onClose={() => { setPanel(null); refresh(); }} regions={brain.regions} onReviewed={() => undefined} onSelect={(id) => { setPanel(null); select(id); }} />
      <InsightsPanel
        open={panel === "insights"}
        onClose={() => setPanel(null)}
        regions={brain.regions}
        titles={titleMap}
        aiEnabled={brain.ai.enabled}
        onSelect={(id) => { setPanel(null); select(id); }}
        onCapture={(text, regionId) => openCapture(text, regionId)}
        toast={toast}
      />
      <SettingsDialog open={panel === "settings"} onClose={() => setPanel(null)} brain={brain} onChanged={refresh} toast={toast} />
      <CommandPalette
        open={panel === "palette"}
        onClose={() => setPanel(null)}
        regions={brain.regions}
        onSelect={(id) => select(id)}
        onRegion={(id) => { setFocusedRegion(id); setSelectedId(null); }}
        actions={{
          capture: (t) => openCapture(t),
          ask: (q) => openAsk(q),
          review: () => setPanel("review"),
          insights: () => setPanel("insights"),
          settings: () => setPanel("settings"),
        }}
      />

      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="glass fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full px-4 py-2 text-sm"
            role="status"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

function Stat({ v, l }: { v: number | string; l: string }) {
  return (
    <span>
      <span className="font-semibold text-white tabular-nums">{v}</span> {l}
    </span>
  );
}

function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={clsx("rounded-full border px-2.5 py-1 text-xs capitalize transition", on ? "border-synapse/60 bg-synapse/20 text-white" : "border-white/10 text-ink-300 hover:text-white")}>
      {children}
    </button>
  );
}

function toggle<T>(set: Set<T>, v: T): Set<T> {
  const n = new Set(set);
  if (n.has(v)) n.delete(v);
  else n.add(v);
  return n;
}
