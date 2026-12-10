"use client";

import { useState } from "react";

export default function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  return state === "done" ? (
    <p className="text-sm text-spark">You&apos;re on the list. We&apos;ll be in touch.</p>
  ) : (
    <form
      className="flex w-full max-w-md gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setState("busy");
        const res = await fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
        setState(res.ok ? "done" : "error");
      }}
    >
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
        className="min-w-0 flex-1 rounded-xl border border-white/10 bg-ink-900/80 px-4 py-2.5 text-sm outline-none focus:border-synapse/60"
        aria-label="Email address"
      />
      <button disabled={state === "busy"} className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-ink-950 hover:bg-ink-100 disabled:opacity-50">
        {state === "busy" ? "…" : "Join the waitlist"}
      </button>
      {state === "error" && <span className="self-center text-xs text-fade">Try again</span>}
    </form>
  );
}
