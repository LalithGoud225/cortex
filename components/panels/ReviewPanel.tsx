"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Eye, PartyPopper } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import type { ReviewCard, RegionStats } from "@/lib/types";
import { Markdown } from "../ui/Markdown";
import { Button, Chip, MasteryRing, Modal, Spinner } from "../ui/primitives";

const GRADES = [
  { grade: 1, label: "Again", hint: "Forgot", key: "1", cls: "border-fade/40 text-fade hover:bg-fade/10" },
  { grade: 3, label: "Hard", hint: "Barely", key: "2", cls: "border-[#ffd84d]/40 text-[#ffd84d] hover:bg-[#ffd84d]/10" },
  { grade: 4, label: "Good", hint: "Recalled", key: "3", cls: "border-synapse/50 text-synapse hover:bg-synapse/10" },
  { grade: 5, label: "Easy", hint: "Instant", key: "4", cls: "border-spark/50 text-spark hover:bg-spark/10" },
];

/** Spaced-repetition session: fading neurons first, active recall, then grade. */
export function ReviewPanel(props: {
  open: boolean;
  onClose: () => void;
  regions: RegionStats[];
  onReviewed: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const [cards, setCards] = useState<ReviewCard[] | null>(null);
  const [i, setI] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [after, setAfter] = useState<number | null>(null);
  const [done, setDone] = useState(0);

  useEffect(() => {
    if (!props.open) return;
    setCards(null);
    setI(0);
    setDone(0);
    setRevealed(false);
    setAfter(null);
    api.due(12).then(setCards).catch(() => setCards([]));
  }, [props.open]);

  const card = cards?.[i];
  const color = props.regions.find((r) => r.id === card?.node.regionId)?.color ?? "#7c9cff";

  const grade = useCallback(
    async (g: number) => {
      if (!card || after !== null) return;
      const n = await api.grade(card.node.id, g);
      setAfter(n.mastery);
      setDone((d) => d + 1);
      props.onReviewed(card.node.id);
      setTimeout(() => {
        setAfter(null);
        setRevealed(false);
        setI((x) => x + 1);
      }, 900);
    },
    [card, after, props],
  );

  useEffect(() => {
    if (!props.open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "TEXTAREA" || (e.target as HTMLElement).tagName === "INPUT") return;
      if (e.key === " " && !revealed) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed) {
        const g = GRADES.find((x) => x.key === e.key);
        if (g) grade(g.grade);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.open, revealed, grade]);

  return (
    <Modal open={props.open} onClose={props.onClose} title={cards ? `Review · ${Math.min(i + 1, cards.length)} of ${cards.length}` : "Review"}>
      {!cards && (
        <div className="flex items-center gap-2 py-10 text-sm text-ink-300">
          <Spinner /> Preparing your fading neurons…
        </div>
      )}
      {cards && !card && (
        <div className="py-10 text-center" data-testid="review-done">
          <PartyPopper className="mx-auto mb-3 text-spark" size={32} />
          <p className="text-lg font-semibold">{done ? `${done} neurons strengthened.` : "Nothing is due."}</p>
          <p className="mt-1 text-sm text-ink-300">{done ? "They'll glow brighter in your brain." : "Your brain is in good shape. Come back later."}</p>
          <Button variant="primary" className="mt-5" onClick={props.onClose}>Back to my brain</Button>
        </div>
      )}
      {card && (
        <AnimatePresence mode="wait">
          <motion.div key={card.node.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} data-testid="review-card">
            <div className="mb-3 flex items-center gap-2">
              <Chip color={color}>{props.regions.find((r) => r.id === card.node.regionId)?.name}</Chip>
              <button className="truncate text-xs text-ink-300 hover:text-white hover:underline" onClick={() => props.onSelect(card.node.id)}>
                {card.node.title}
              </button>
              <div className="ml-auto">
                <MasteryRing value={after ?? card.node.mastery} color={color} size={44} />
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">{card.style === "ai" ? "Question" : card.style === "cloze" ? "Fill the blank" : "Recall"}</p>
              <p className="mt-2 text-lg leading-relaxed text-white">{card.question.replace(/^Fill the blank: /, "")}</p>
            </div>
            {!revealed ? (
              <Button variant="soft" className="mt-4 w-full" onClick={() => setRevealed(true)}>
                <Eye size={14} /> Show answer <span className="kbd">space</span>
              </Button>
            ) : (
              <>
                <div className="mt-4 max-h-64 overflow-y-auto scroll-thin rounded-2xl border border-synapse/20 bg-synapse/5 p-4">
                  <Markdown>{card.answer}</Markdown>
                </div>
                <div className="mt-4 grid grid-cols-4 gap-2">
                  {GRADES.map((g) => (
                    <button key={g.grade} onClick={() => grade(g.grade)} className={`rounded-xl border px-2 py-2.5 text-center transition ${g.cls}`} disabled={after !== null}>
                      <div className="text-sm font-semibold">{g.label}</div>
                      <div className="text-[10px] opacity-70">{g.hint} · {g.key}</div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </Modal>
  );
}
