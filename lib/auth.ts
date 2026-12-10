/** Access control helpers (Web Crypto so they work in the proxy and in route handlers). */

export const SESSION_COOKIE = "cortex_session";

export async function sessionValue(token: string): Promise<string> {
  const data = new TextEncoder().encode(`cortex-session:v1:${token}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function isAuthorized(token: string | null, bearer: string | null, cookie: string | null): Promise<boolean> {
  if (!token) return true;
  if (bearer && safeEqual(bearer, token)) return true;
  if (cookie && safeEqual(cookie, await sessionValue(token))) return true;
  return false;
}
