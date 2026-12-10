import { getSetting, setSetting } from "@/lib/repo";
import { json, route } from "@/lib/http";
import { isAuthorized, SESSION_COOKIE } from "@/lib/auth";

const recent = new Map<string, number>();

/** Public: join the hosted-version waitlist (stored in your own database). */
export const POST = route(async (req) => {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if ((recent.get(ip) ?? 0) > Date.now() - 5000) return json({ error: "Slow down" }, { status: 429 });
  recent.set(ip, Date.now());
  const { email } = (await req.json().catch(() => ({}))) as { email?: string };
  const e = String(email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) || e.length > 200) return json({ error: "Invalid email" }, { status: 400 });
  const list = await getSetting<Array<{ email: string; at: string }>>("waitlist", []);
  if (!list.some((x) => x.email === e)) {
    list.push({ email: e, at: new Date().toISOString() });
    await setSetting("waitlist", list.slice(-50_000));
  }
  return json({ ok: true });
});

/** Owner only (protected by the access token when set): list sign-ups. */
export const GET = route(async (req) => {
  const token = process.env.CORTEX_ACCESS_TOKEN || null;
  if (!token) {
    const host = new URL(req.url).hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return json({ error: "Set CORTEX_ACCESS_TOKEN to view the waitlist remotely" }, { status: 403 });
  } else {
    // This path is public for POST, so the proxy doesn't guard it: check here.
    const auth = req.headers.get("authorization");
    const cookie = req.headers.get("cookie")?.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`))?.[1] ?? null;
    if (!(await isAuthorized(token, auth?.startsWith("Bearer ") ? auth.slice(7) : null, cookie))) return json({ error: "Unauthorized" }, { status: 401 });
  }
  return json(await getSetting("waitlist", []));
});
