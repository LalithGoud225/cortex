"use client";

import { ArrowUp, MessageCircleQuestion, Network, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { streamAsk } from "@/lib/client/api";
import type { Citation, RegionStats } from "@/lib/types";
import { Markdown } from "../ui/Markdown";
import { Drawer, Spinner } from "../ui/primitives";

interface Turn {
  q: string;
  a: string;
  citations: Citation[];
  hops: Array<{ from: string; to: string }>;
  done: boolean;
  usedAi?: boolean;
}

const SUGGESTIONS = [
  "What do I know about AOSS migrations?",
  "How do I fix DynamoDB throttling?",
  "How does RAG connect to search?",
  "What should I remember about virtual threads?",
];

export function AskPanel(props: {
  open: boolean;
  onClose: () => void;
  regions: RegionStats[];
  onSelect: (id: string) => void;
  onHighlight: (ids: string[], hops: Array<{ from: string; to: string }>) => void;
  initialQuestion?: string | null;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const regionColor = (id: string) => props.regions.find((r) => r.id === id)?.color ?? "#7c9cff";

  useEffect(() => {
    if (props.open) setTimeout(() => input.current?.focus(), 80);
  }, [props.open]);

  useEffect(() => {
    if (props.open && props.initialQuestion) ask(props.initialQuestion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.initialQuestion]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [turns]);

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    setQ("");
    setBusy(true);
    abort.current = new AbortController();
    setTurns((t) => [...t, { q: text, a: "", citations: [], hops: [], done: false }]);
    const patch = (fn: (t: Turn) => Turn) => setTurns((ts) => ts.map((t, i) => (i === ts.length - 1 ? fn(t) : t)));
    try {
      await streamAsk(
        text,
        (e) => {
          if (e.type === "context") {
            patch((t) => ({ ...t, citations: e.citations, hops: e.hops }));
            props.onHighlight(e.citations.map((c) => c.id), e.hops);
          } else if (e.type === "delta") patch((t) => ({ ...t, a: t.a + e.text }));
          else if (e.type === "done") patch((t) => ({ ...t, done: true, usedAi: e.usedAi }));
          else if (e.type === "error") patch((t) => ({ ...t, a: t.a + `\n\n> ${e.message}`, done: true }));
        },
        abort.current.signal,
      );
    } catch (e) {
      if ((e as Error).name !== "AbortError") patch((t) => ({ ...t, a: t.a + `\n\n> ${(e as Error).message}` }));
    } finally {
      patch((t) => ({ ...t, done: true }));
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={props.open}
      onClose={() => {
        abort.current?.abort();
        props.onHighlight([], []);
        props.onClose();
      }}
      side="left"
      width={460}
      icon={<MessageCircleQuestion size={16} className="text-synapse" />}
      title="Ask your brain"
    >
      <div className="flex h-full flex-col">
        <div ref={scroller} className="flex-1 space-y-6 overflow-y-auto scroll-thin p-5" data-testid="ask-panel">
          {turns.length === 0 && (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-ink-200">
                Ask anything. Cortex finds entry neurons by meaning and keywords, walks the synapses between them (GraphRAG), and answers
                with citations — the neurons it used light up in your brain.
              </p>
              <div className="space-y-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => ask(s)} className="block w-full rounded-xl border border-white/10 px-3 py-2 text-left text-sm text-ink-200 hover:border-synapse/40 hover:bg-synapse/5">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {turns.map((t, i) => (
            <div key={i} className="space-y-3">
              <div className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-md bg-synapse/20 px-3.5 py-2 text-sm text-white">{t.q}</div>
              {!t.a && !t.done && (
                <div className="flex items-center gap-2 text-xs text-ink-300">
                  <Spinner className="!h-3 !w-3" /> {t.citations.length ? `Reading ${t.citations.length} neurons…` : "Searching your brain…"}
                </div>
              )}
              {t.a && (
                <Markdown
                  onCite={(n) => {
                    const c = t.citations.find((x) => x.index === n);
                    if (c) props.onSelect(c.id);
                  }}
                >
                  {t.a}
                </Markdown>
              )}
              {t.citations.length > 0 && t.done && (
                <div className="rounded-xl border border-white/5 bg-white/[0.02] p-2.5">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-400">
                    <Network size={11} /> Neurons used
                  </div>
                  <ul className="space-y-0.5">
                    {t.citations.map((c) => (
                      <li key={c.id}>
                        <button onClick={() => props.onSelect(c.id)} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs hover:bg-white/5">
                          <span className="cite-chip !m-0">{c.index}</span>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: regionColor(c.regionId) }} />
                          <span className="flex-1 truncate">{c.title}</span>
                          <span className="text-[10px] text-ink-400">{c.via}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
        <form
          className="border-t border-white/5 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-ink-900/70 p-2 focus-within:border-synapse/50">
            <textarea
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  ask(q);
                }
              }}
              rows={1}
              placeholder="What do I know about…"
              className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-ink-400"
              data-testid="ask-input"
            />
            {busy ? (
              <button type="button" onClick={() => abort.current?.abort()} aria-label="Stop" className="grid h-9 w-9 place-items-center rounded-xl bg-white/10">
                <Square size={14} />
              </button>
            ) : (
              <button type="submit" aria-label="Ask" disabled={!q.trim()} className="grid h-9 w-9 place-items-center rounded-xl bg-synapse text-white disabled:opacity-30">
                <ArrowUp size={16} />
              </button>
            )}
          </div>
        </form>
      </div>
    </Drawer>
  );
}
