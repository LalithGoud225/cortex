"use client";

import clsx from "clsx";
import { Activity, Copy, Flame, Lightbulb, Plus, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import type { Gap, RegionStats, WeeklyReport } from "@/lib/types";
import { Markdown } from "../ui/Markdown";
import { Button, Chip, Drawer, Spinner } from "../ui/primitives";

export function InsightsPanel(props: {
  open: boolean;
  onClose: () => void;
  regions: RegionStats[];
  titles: Map<string, string>;
  aiEnabled: boolean;
  onSelect: (id: string) => void;
  onCapture: (text: string, regionId?: string) => void;
  toast: (m: string) => void;
}) {
  const [tab, setTab] = useState<"weekly" | "gaps">("weekly");
  const [report, setReport] = useState<(WeeklyReport & { narrative?: string }) | null>(null);
  const [gaps, setGaps] = useState<Gap[] | null>(null);
  const [narrating, setNarrating] = useState(false);

  useEffect(() => {
    if (!props.open) return;
    setReport(null);
    api.weekly().then(setReport).catch(() => undefined);
  }, [props.open]);

  useEffect(() => {
    if (props.open && tab === "gaps" && !gaps) api.gaps().then(setGaps).catch(() => setGaps([]));
  }, [props.open, tab, gaps]);

  const regionName = (id: string | null) => props.regions.find((r) => r.id === id)?.name;
  const regionColor = (id: string | null) => props.regions.find((r) => r.id === id)?.color;

  return (
    <Drawer open={props.open} onClose={props.onClose} width={480} icon={<Activity size={16} className="text-spark" />} title="Brain insights">
      <div className="flex gap-1 border-b border-white/5 px-5">
        {(["weekly", "gaps"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={clsx("-mb-px border-b-2 px-3 py-2.5 text-xs font-medium", tab === t ? "border-spark text-white" : "border-transparent text-ink-300 hover:text-white")}
          >
            {t === "weekly" ? "Weekly report" : "Knowledge gaps"}
          </button>
        ))}
      </div>

      {tab === "weekly" && (
        <div className="space-y-5 p-5" data-testid="weekly-report">
          {!report && <div className="shimmer h-40 rounded-xl" />}
          {report && (
            <>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { v: report.grew.length, l: "new" },
                  { v: report.reviewed.reduce((a, r) => a + r.count, 0), l: "reviews" },
                  { v: report.connections.length, l: "links" },
                  { v: report.streakDays, l: "day streak", icon: <Flame size={12} className="text-[#ff9f43]" /> },
                ].map((s) => (
                  <div key={s.l} className="rounded-xl border border-white/5 bg-white/[0.03] p-2.5 text-center">
                    <div className="flex items-center justify-center gap-1 text-xl font-semibold text-white">{s.icon}{s.v}</div>
                    <div className="text-[10px] uppercase tracking-wider text-ink-400">{s.l}</div>
                  </div>
                ))}
              </div>

              {report.regionGrowth.length > 0 && (
                <div className="space-y-1.5">
                  {report.regionGrowth.map((r) => {
                    const max = Math.max(...report.regionGrowth.map((x) => x.added));
                    return (
                      <div key={r.regionId} className="flex items-center gap-2 text-xs">
                        <span className="w-28 truncate text-ink-200">{r.name}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                          <div className="h-full rounded-full" style={{ width: `${(r.added / max) * 100}%`, background: regionColor(r.regionId), boxShadow: `0 0 10px ${regionColor(r.regionId)}` }} />
                        </div>
                        <span className="w-6 text-right text-ink-300">+{r.added}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {props.aiEnabled && (
                <div className="rounded-2xl border border-synapse/20 bg-synapse/5 p-3">
                  {report.narrative ? (
                    <p className="text-sm leading-relaxed text-ink-100">{report.narrative}</p>
                  ) : (
                    <Button size="sm" variant="soft" disabled={narrating} onClick={async () => { setNarrating(true); try { setReport(await api.weekly(true)); } finally { setNarrating(false); } }}>
                      {narrating ? <Spinner /> : <Sparkles size={13} />} Write my weekly update
                    </Button>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-white/5 p-4">
                <Markdown>{report.markdown.replace(/^# .+\n/, "")}</Markdown>
              </div>
              <Button
                size="sm"
                variant="soft"
                onClick={async () => {
                  await navigator.clipboard.writeText((report.narrative ? report.narrative + "\n\n" : "") + report.markdown);
                  props.toast("Report copied — paste it into your weekly update");
                }}
              >
                <Copy size={13} /> Copy as Markdown
              </Button>
            </>
          )}
        </div>
      )}

      {tab === "gaps" && (
        <div className="space-y-3 p-5" data-testid="gaps">
          <p className="text-sm text-ink-300">
            Things adjacent to what you know that would strengthen your brain{props.aiEnabled ? " — found by Claude and by Cortex's own analysis." : "."}
          </p>
          {!gaps && (
            <div className="flex items-center gap-2 text-sm text-ink-300">
              <Spinner /> Scanning your brain for gaps…
            </div>
          )}
          {gaps?.length === 0 && <p className="text-sm text-ink-400">No gaps found. Impressive.</p>}
          {gaps?.map((g, i) => (
            <div key={i} className="rounded-2xl border border-white/5 bg-white/[0.02] p-3.5">
              <div className="flex items-start gap-2">
                <Lightbulb size={15} className={clsx("mt-0.5 shrink-0", g.source === "fading" ? "text-fade" : "text-[#ffd84d]")} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-white">{g.concept}</span>
                    {g.regionId && <Chip color={regionColor(g.regionId)}>{regionName(g.regionId)}</Chip>}
                    <span className="text-[10px] uppercase tracking-wider text-ink-400">{g.source}</span>
                  </div>
                  <p className="mt-1 text-sm text-ink-300">{g.reason}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {g.source !== "fading" && (
                      <Button size="sm" variant="soft" onClick={() => props.onCapture(`${g.concept}: `, g.regionId ?? undefined)}>
                        <Plus size={12} /> Capture this
                      </Button>
                    )}
                    {g.relatedIds.slice(0, 2).map((id) => (
                      <Button key={id} size="sm" variant="ghost" onClick={() => props.onSelect(id)}>
                        <span className="max-w-[170px] truncate">{props.titles.get(id) ?? "Related neuron"}</span> →
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Drawer>
  );
}
