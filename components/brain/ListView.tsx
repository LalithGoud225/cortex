"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { GNode } from "@/lib/client/graph";
import type { RegionStats } from "@/lib/types";
import { MasteryDot } from "../ui/primitives";

/** Accessible list/tree view of the brain: regions → neurons, fully keyboard navigable. */
export default function ListView(props: {
  regions: RegionStats[];
  nodes: GNode[];
  visible: Set<string>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  return (
    <div className="mx-auto h-full w-full max-w-3xl overflow-y-auto scroll-thin px-4 pb-40 pt-24" data-testid="brain-list">
      <ul role="tree" aria-label="Your brain" className="space-y-3">
        {props.regions.map((r) => {
          const items = props.nodes
            .filter((n) => n.kind === "neuron" && n.regionId === r.id && props.visible.has(n.id))
            .sort((a, b) => a.title.localeCompare(b.title));
          const open = !collapsed.has(r.id);
          return (
            <li key={r.id} role="treeitem" aria-expanded={open} className="glass rounded-2xl">
              <button
                className="flex w-full items-center gap-3 px-4 py-3 text-left"
                onClick={() => setCollapsed((c) => { const n = new Set(c); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })}
              >
                {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <span className="h-3 w-3 rounded-full" style={{ background: r.color, boxShadow: `0 0 12px ${r.color}` }} />
                <span className="font-semibold">{r.name}</span>
                <span className="ml-auto text-xs text-ink-300">
                  {items.length} neurons · {Math.round(r.avgMastery * 100)}% mastery
                </span>
              </button>
              {open && (
                <ul role="group" className="border-t border-white/5 px-2 py-2">
                  {items.map((n) => (
                    <li key={n.id} role="treeitem" aria-selected={props.selectedId === n.id}>
                      <button
                        onClick={() => props.onSelect(n.id)}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-white/5 ${props.selectedId === n.id ? "bg-white/10" : ""}`}
                      >
                        <MasteryDot mastery={n.mastery} color={n.color} />
                        <span className="flex-1 truncate">{n.title}</span>
                        <span className="text-xs text-ink-400">{n.neuron?.kind}</span>
                      </button>
                    </li>
                  ))}
                  {!items.length && <li className="px-3 py-2 text-sm text-ink-400">No neurons match the current filters.</li>}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
