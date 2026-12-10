import fs from "node:fs/promises";
import path from "node:path";
import dns from "node:dns/promises";
import net from "node:net";
import { fromBase64, toBase64, toUtf8 } from "./bytes";
import { config } from "./config";
import { newId } from "./ids";
import { IS_STATIC } from "./runtime";
import type { Attachment } from "./types";

/* ───────────────────────── URL capture ───────────────────────── */

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
}

/** Refuse URLs that point into the server's own network unless explicitly allowed (SSRF guard). */
export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("That doesn't look like a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http(s) URLs can be captured");
  // In the browser build the fetch runs from the visitor's own browser, so there is no server network to protect.
  if (IS_STATIC || process.env.CORTEX_ALLOW_PRIVATE_URLS === "true") return url;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) throw new Error("Private addresses are blocked");
  const addrs = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((a) => a.address);
  if (addrs.some(isPrivateIp)) throw new Error("Private addresses are blocked");
  return url;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

/** Readability-lite: keep headings, paragraphs, list items and code; drop chrome. */
export function htmlToText(html: string): { title: string; description: string; text: string } {
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim()).replace(/\s+/g, " ");
  const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i)?.[1];
  const description = decodeEntities(
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/i)?.[1] ??
      html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)/i)?.[1] ??
      "",
  );
  let body = html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? html;
  body = body
    .replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, code) => `\n\`\`\`\n${code.replace(/<[^>]+>/g, "")}\n\`\`\`\n`)
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, l, t) => `\n\n${"#".repeat(Number(l))} ${t.replace(/<[^>]+>/g, "").trim()}\n\n`)
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<(p|div|section|br|tr|blockquote)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decodeEntities(body)
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .filter((l, i, arr) => l.length > 0 || (i > 0 && arr[i - 1].length > 0))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title: decodeEntities(ogTitle ?? title), description, text: text.slice(0, 60_000) };
}

export async function fetchUrl(raw: string): Promise<{ url: string; title: string; description: string; text: string; pdf?: Uint8Array }> {
  const url = await assertPublicUrl(raw);
  if (IS_STATIC) return fetchUrlInBrowser(url);
  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
    headers: { "user-agent": "Mozilla/5.0 (compatible; CortexBot/1.0; personal knowledge capture)", accept: "text/html,application/pdf,text/plain;q=0.9,*/*;q=0.5" },
  });
  if (!res.ok) throw new Error(`Fetching the page failed (${res.status})`);
  await assertPublicUrl(res.url || url.toString()); // re-check after redirects
  const type = res.headers.get("content-type") ?? "";
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > 25 * 1024 * 1024) throw new Error("That page is too large to capture (25 MB max)");
  if (type.includes("pdf")) {
    const text = await pdfToText(buf);
    return { url: url.toString(), title: decodeURIComponent(url.pathname.split("/").pop() ?? "Document"), description: "", text, pdf: buf };
  }
  const body = toUtf8(buf);
  if (type.includes("html") || /<html|<body/i.test(body.slice(0, 2000))) return { url: url.toString(), ...htmlToText(body) };
  return { url: url.toString(), title: url.pathname.split("/").pop() || url.hostname, description: "", text: body.slice(0, 60_000) };
}

/**
 * Browsers may only read pages that allow cross-origin requests (most don't). When the
 * page can't be read, the link is still captured with whatever the user wrote about it.
 */
async function fetchUrlInBrowser(url: URL): Promise<{ url: string; title: string; description: string; text: string; pdf?: Uint8Array }> {
  const fallback = { url: url.toString(), title: url.hostname.replace(/^www\./, "") + decodeURIComponent(url.pathname.replace(/\/$/, "")), description: "", text: "" };
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return fallback;
    const type = res.headers.get("content-type") ?? "";
    const buf = new Uint8Array(await res.arrayBuffer());
    if (type.includes("pdf")) return { ...fallback, text: await pdfToText(buf).catch(() => ""), pdf: buf };
    const body = toUtf8(buf);
    return type.includes("html") || /<html|<body/i.test(body.slice(0, 2000)) ? { url: url.toString(), ...htmlToText(body) } : { ...fallback, text: body.slice(0, 60_000) };
  } catch {
    return fallback;
  }
}

/* ───────────────────────── PDFs ───────────────────────── */

export async function pdfToText(buf: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: true });
  return (Array.isArray(text) ? text.join("\n\n") : text).replace(/[ \t]+\n/g, "\n").slice(0, 120_000);
}

/* ───────────────────────── attachments ───────────────────────── */

const filesDir = () => path.join(config.dataDir, "files");

export async function storeFile(data: Uint8Array, name: string, mime: string): Promise<Attachment> {
  const id = newId();
  if (IS_STATIC) {
    // browser build: keep the bytes in the brain's own database (IndexedDB-backed)
    const { setSetting } = await import("./repo");
    await setSetting(`file:${id}`, { name, mime, data: toBase64(data) });
    return { id, name: name.slice(0, 200), mime, size: data.length };
  }
  await fs.mkdir(filesDir(), { recursive: true });
  await fs.writeFile(path.join(filesDir(), id), data);
  await fs.writeFile(path.join(filesDir(), `${id}.json`), JSON.stringify({ name, mime }));
  return { id, name: name.slice(0, 200), mime, size: data.length };
}

export async function readFile(id: string): Promise<{ data: Uint8Array; name: string; mime: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  if (IS_STATIC) {
    const { getSetting } = await import("./repo");
    const f = await getSetting<{ name: string; mime: string; data: string } | null>(`file:${id}`, null);
    return f ? { name: f.name, mime: f.mime, data: fromBase64(f.data) } : null;
  }
  try {
    const data = await fs.readFile(path.join(filesDir(), id));
    const meta = JSON.parse(await fs.readFile(path.join(filesDir(), `${id}.json`), "utf8")) as { name: string; mime: string };
    return { data, ...meta };
  } catch {
    return null;
  }
}
