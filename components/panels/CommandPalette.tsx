"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Activity, BrainCircuit, CornerDownLeft, GraduationCap, MessageCircleQuestion, Plus, Search, Settings, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import type { NeuronLite, RegionStats } from "@/lib/types";
import { MasteryDot } from "../ui/primitives";

type Item =
  | { kind: "neuron"; id: string; title: string; regionId: string; mastery: number; sub?: string }
  | { kind: "action"; id: string; title: string; icon: React.ReactNode; run: () => void; hint?: string };

export function CommandPalette(props: {
  open: boolean;
  onClose: () => void;
  regions: RegionStats[];
  onSelect: (id: string) => void;
  onRegion: (id: string) => void;
  actions: { capture: (text?: string) => void; ask: (q?: string) => void; review: () => void; insights: () => void; settings: () => void };
}) {
  const [q, setQ] = useState("");
  const [titleHits, setTitleHits] = useState<NeuronLite[]>([]);
  const [semantic, setSemantic] = useState<Array<{ id: string; title: string; regionId: string; mastery: number; via: string }>>([]);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (props.open) {
      setQ("");
      setActive(0);
      setTimeout(() => input.current?.focus(), 30);
    }
  }, [props.open]);

  useEffect(() => {
    const query = q.trim();
    if (!query) {
      setTitleHits([]);
      setSemantic([]);
      return;
    }
    const t1 = setTimeout(() => api.titleSearch(query).then(setTitleHits).catch(() => undefined), 90);
    const t2 = setTimeout(() => (query.length > 2 ? api.search(query).then(setSemantic).catch(() => undefined) : setSemantic([])), 260);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [q]);

  const items: Item[] = useMemo(() => {
    const query = q.trim();
    const actions: Item[] = [
      { kind: "action", id: "capture", title: query ? `Capture “${query.slice(0, 50)}”` : "Capture knowledge", icon: <Plus size={15} />, run: () => props.actions.capture(query || undefined), hint: "C" },
      { kind: "action", id: "ask", title: query ? `Ask your brain: “${query.slice(0, 50)}”` : "Ask your brain", icon: <MessageCircleQuestion size={15} />, run: () => props.actions.ask(query || undefined), hint: "A" },
      { kind: "action", id: "review", title: "Start a review session", icon: <GraduationCap size={15} />, run: props.actions.review, hint: "R" },
      { kind: "action", id: "insights", title: "Weekly report & knowledge gaps", icon: <Activity size={15} />, run: props.actions.insights, hint: "I" },
      { kind: "action", id: "settings", title: "Settings, import & export", icon: <Settings size={15} />, run: props.actions.settings },
    ];
    const regionItems: Item[] = props.regions
      .filter((r) => !query || r.name.toLowerCase().includes(query.toLowerCase()))
      .map((r) => ({ kind: "action", id: `region:${r.id}`, title: `Fly to ${r.name}`, icon: <BrainCircuit size={15} style={{ color: r.color }} />, run: () => props.onRegion(r.id) }));
    const seen = new Set<string>();
    const neurons: Item[] = [];
    for (const h of titleHits) {
      seen.add(h.id);
      neurons.push({ kind: "neuron", id: h.id, title: h.title, regionId: h.regionId, mastery: h.mastery });
    }
    for (const s of semantic) {
      if (seen.has(s.id)) continue;
      neurons.push({ kind: "neuron", id: s.id, title: s.title, regionId: s.regionId, mastery: s.mastery, sub: s.via === "graph" ? "connected" : "related" });
    }
    if (!query) return [...actions, ...regionItems];
    return [...neurons.slice(0, 10), ...actions.slice(0, 2), ...regionItems.slice(0, 3)];
  }, [q, titleHits, semantic, props.regions, props.actions, props.onRegion]);

  const choose = (it: Item) => {
    props.onClose();
    if (it.kind === "neuron") props.onSelect(it.id);
    else it.run();
  };

  return (
    <AnimatePresence>
      {props.open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[12vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}
        >
          <motion.div
            className="glass w-full max-w-xl overflow-hidden rounded-2xl"
            initial={{ y: -10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -6, opacity: 0 }}
            role="dialog"
            aria-label="Command palette"
          >
            <div className="flex items-center gap-3 border-b border-white/5 px-4">
              <Search size={16} className="text-ink-300" />
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") props.onClose();
                  else if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActive((a) => Math.min(items.length - 1, a + 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActive((a) => Math.max(0, a - 1));
                  } else if (e.key === "Enter" && items[active]) choose(items[active]);
                }}
                placeholder="Search neurons, ask, capture…"
                className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-400"
                data-testid="palette-input"
              />
              <span className="kbd">esc</span>
            </div>
            <ul className="max-h-[50vh] overflow-y-auto p-2 scroll-thin" role="listbox">
              {items.map((it, i) => (
                <li key={it.kind + it.id} role="option" aria-selected={i === active}>
                  <button
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(it)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${i === active ? "bg-synapse/15 text-white" : "text-ink-200"}`}
                  >
                    {it.kind === "neuron" ? (
                      <MasteryDot mastery={it.mastery} color={props.regions.find((r) => r.id === it.regionId)?.color ?? "#7c9cff"} />
                    ) : (
                      <span className="text-ink-300">{it.icon}</span>
                    )}
                    <span className="flex-1 truncate">{it.title}</span>
                    {it.kind === "neuron" && it.sub && (
                      <span className="flex items-center gap-1 text-[10px] text-ink-400"><Sparkles size={10} />{it.sub}</span>
                    )}
                    {it.kind === "action" && it.hint && <span className="kbd">{it.hint}</span>}
                    {i === active && <CornerDownLeft size={13} className="text-ink-400" />}
                  </button>
                </li>
              ))}
              {!items.length && <li className="px-3 py-6 text-center text-sm text-ink-400">Nothing found.</li>}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
