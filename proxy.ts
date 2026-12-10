import { NextResponse, type NextRequest } from "next/server";
import { isAuthorized, SESSION_COOKIE } from "./lib/auth";

const PUBLIC = [/^\/login/, /^\/welcome/, /^\/api\/auth\//, /^\/api\/health$/, /^\/api\/waitlist$/, /^\/manifest\.webmanifest$/, /^\/sw\.js$/, /^\/icon/, /^\/apple-icon/, /^\/og/];

/** Optional passphrase protection, enabled by setting CORTEX_ACCESS_TOKEN. */
export async function proxy(req: NextRequest) {
  const token = process.env.CORTEX_ACCESS_TOKEN || null;
  if (!token) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname))) return NextResponse.next();

  const auth = req.headers.get("authorization");
  const bearer = auth?.startsWith("Bearer ") ? auth.slice(7) : null;
  if (await isAuthorized(token, bearer, req.cookies.get(SESSION_COOKIE)?.value ?? null)) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
