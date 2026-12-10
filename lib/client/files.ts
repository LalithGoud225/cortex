"use client";
import { useEffect, useState } from "react";
import { asset, IS_STATIC } from "../runtime";

/**
 * URL for a stored attachment. The server build links straight to the API; the browser
 * build serves files from the in-page database, so it hands out an object URL instead.
 */
export function useFileUrl(id: string): string | null {
  const direct = asset(`/api/files/${id}`);
  const [url, setUrl] = useState<string | null>(IS_STATIC ? null : direct);
  useEffect(() => {
    if (!IS_STATIC) return;
    let objectUrl: string | null = null;
    let live = true;
    fetch(direct)
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        if (b && live) setUrl((objectUrl = URL.createObjectURL(b)));
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [direct]);
  return url;
}

/** Download an API response as a file (works in both builds). */
export async function download(path: string, fallbackName: string): Promise<void> {
  const res = await fetch(asset(path));
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const name = res.headers.get("content-disposition")?.match(/filename="?([^";]+)"?/)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: decodeURIComponent(name) });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
