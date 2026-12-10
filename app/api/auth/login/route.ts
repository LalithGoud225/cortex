import { NextResponse } from "next/server";
import { safeEqual, sessionValue, SESSION_COOKIE } from "@/lib/auth";

const attempts = new Map<string, { n: number; at: number }>();

export async function POST(req: Request) {
  const token = process.env.CORTEX_ACCESS_TOKEN;
  if (!token) return NextResponse.json({ ok: true });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const a = attempts.get(ip);
  if (a && a.n >= 10 && Date.now() - a.at < 15 * 60_000) {
    return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  }
  const { passphrase } = (await req.json().catch(() => ({}))) as { passphrase?: string };
  if (!passphrase || !safeEqual(passphrase, token)) {
    attempts.set(ip, { n: (a && Date.now() - a.at < 15 * 60_000 ? a.n : 0) + 1, at: Date.now() });
    await new Promise((r) => setTimeout(r, 400));
    return NextResponse.json({ error: "Wrong passphrase" }, { status: 401 });
  }
  attempts.delete(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await sessionValue(token), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && req.url.startsWith("https"),
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
  return res;
}
