"use client";

import { asset } from "@/lib/runtime";
import { useState } from "react";

export default function Login() {
  const [pass, setPass] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_center,#11163a_0%,#05060d_65%)] p-6">
      <form
        className="glass w-full max-w-sm rounded-3xl p-8"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          const res = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passphrase: pass }) });
          setBusy(false);
          if (res.ok) {
            const next = new URLSearchParams(window.location.search).get("next");
            window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
          } else setErr(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Sign-in failed");
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={asset("/icon.svg")} alt="" className="mx-auto h-14 w-14" />
        <h1 className="mt-4 text-center text-xl font-semibold">Unlock your brain</h1>
        <p className="mt-1 text-center text-sm text-ink-300">Enter your Cortex passphrase.</p>
        <input
          type="password"
          autoFocus
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          className="mt-6 w-full rounded-xl border border-white/10 bg-ink-900 px-4 py-3 outline-none focus:border-synapse/60"
          placeholder="Passphrase"
          autoComplete="current-password"
        />
        {err && <p className="mt-2 text-sm text-fade">{err}</p>}
        <button disabled={busy || !pass} className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#7c9cff] to-[#6a5cff] py-3 font-medium text-white disabled:opacity-40">
          {busy ? "Unlocking…" : "Unlock"}
        </button>
      </form>
    </main>
  );
}
