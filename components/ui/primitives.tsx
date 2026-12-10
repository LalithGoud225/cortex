"use client";

import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";

export function Button({
  children,
  variant = "ghost",
  size = "md",
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "soft"; size?: "sm" | "md" }) {
  return (
    <button
      {...rest}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all disabled:cursor-not-allowed disabled:opacity-40",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-synapse/70",
        size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm",
        variant === "primary" && "bg-gradient-to-r from-[#7c9cff] to-[#6a5cff] text-white shadow-[0_0_24px_-6px_#7c9cff] hover:brightness-110",
        variant === "ghost" && "text-ink-200 hover:bg-white/5 hover:text-white",
        variant === "soft" && "border border-white/10 bg-white/5 text-ink-100 hover:bg-white/10",
        variant === "danger" && "text-fade hover:bg-fade/10",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function IconButton({
  label,
  children,
  active,
  badge,
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean; badge?: number | string | null }) {
  return (
    <button
      {...rest}
      aria-label={label}
      title={label}
      className={clsx(
        "relative grid h-10 w-10 place-items-center rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-synapse/70",
        active ? "bg-synapse/20 text-white shadow-[0_0_18px_-4px_#7c9cff]" : "text-ink-200 hover:bg-white/5 hover:text-white",
        className,
      )}
    >
      {children}
      {badge != null && badge !== 0 && (
        <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-fade px-1 text-center text-[10px] font-bold leading-[18px] text-white">
          {badge}
        </span>
      )}
    </button>
  );
}

export function Chip({ children, color, className, onClick }: { children: ReactNode; color?: string; className?: string; onClick?: () => void }) {
  const Tag = onClick ? "button" : "span";
  return (
    <Tag
      onClick={onClick}
      className={clsx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs", onClick && "hover:brightness-125", className)}
      style={{
        borderColor: color ? `${color}55` : "rgba(124,156,255,0.25)",
        background: color ? `${color}18` : "rgba(124,156,255,0.08)",
        color: color ?? "#b9bde0",
      }}
    >
      {children}
    </Tag>
  );
}

export function MasteryDot({ mastery, color }: { mastery: number; color: string }) {
  const fading = mastery < 0.35;
  return (
    <span
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
      style={{ background: fading ? "#556" : color, opacity: 0.35 + mastery * 0.65, boxShadow: fading ? "none" : `0 0 ${4 + mastery * 10}px ${color}` }}
      title={`${Math.round(mastery * 100)}% mastery`}
    />
  );
}

export function MasteryRing({ value, color, size = 64 }: { value: number; color: string; size?: number }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const fading = value < 0.35;
  return (
    <div className="relative" style={{ width: size, height: size }} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-label="Mastery">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.08)" strokeWidth={5} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={fading ? "#ff6b6b" : color}
          strokeWidth={5}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value)}
          style={{ filter: `drop-shadow(0 0 6px ${fading ? "#ff6b6b" : color})`, transition: "stroke-dashoffset 0.8s ease" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-sm font-semibold">{Math.round(value * 100)}%</div>
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span className={clsx("inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white", className)} />;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 pt-[8vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={clsx("glass w-full rounded-2xl", wide ? "max-w-3xl" : "max-w-xl")}
            initial={{ y: 16, scale: 0.98, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 8, scale: 0.98, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          >
            <div className="flex items-center justify-between border-b border-white/5 px-5 py-3.5">
              <h2 className="text-sm font-semibold tracking-wide text-white">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-ink-300 hover:bg-white/5 hover:text-white">
                <X size={16} />
              </button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  children,
  side = "right",
  width = 460,
  icon,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  side?: "left" | "right";
  width?: number;
  icon?: ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          className={clsx(
            "glass glass-solid fixed bottom-3 top-[76px] z-40 flex flex-col rounded-2xl max-sm:inset-x-2 max-sm:bottom-2 max-sm:top-auto max-sm:max-h-[78vh]",
            side === "right" ? "right-3" : "left-3",
          )}
          style={{ width: `min(${width}px, calc(100vw - 16px))` }}
          initial={{ x: side === "right" ? 40 : -40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: side === "right" ? 40 : -40, opacity: 0 }}
          transition={{ type: "spring", stiffness: 340, damping: 34 }}
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-white/5 px-5 py-3.5">
            {icon}
            <div className="min-w-0 flex-1 text-sm font-semibold text-white">{title}</div>
            <button onClick={onClose} aria-label="Close panel" className="rounded-lg p-1 text-ink-300 hover:bg-white/5 hover:text-white">
              <X size={16} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto scroll-thin">{children}</div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

export function timeAgo(iso: string | null): string {
  if (!iso) return "never";
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  const fut = d < 0;
  const a = Math.abs(d);
  const s =
    a < 60 ? "just now" : a < 3600 ? `${Math.round(a / 60)}m` : a < 86400 ? `${Math.round(a / 3600)}h` : a < 86400 * 60 ? `${Math.round(a / 86400)}d` : `${Math.round(a / 86400 / 30)}mo`;
  if (s === "just now") return s;
  return fut ? `in ${s}` : `${s} ago`;
}
