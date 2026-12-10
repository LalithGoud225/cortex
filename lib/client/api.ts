"use client";
import { installLocalApi } from "cortex-local-api";
import { BASE_PATH } from "../runtime";
import type { AskEvent, BrainPayload, Gap, NeuronDetail, NeuronLite, ReviewCard, Synapse, WeeklyReport, EdgeType, Neuron, Region } from "../types";

// Browser build: serve /api/* inside the page. A no-op in the server build.
installLocalApi();

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { ...(init?.body && !(init.body instanceof FormData) ? { "content-type": "application/json" } : {}), ...init?.headers } });
  if (res.status === 401 && typeof window !== "undefined") {
    window.location.href = `${BASE_PATH}/login?next=${encodeURIComponent(window.location.pathname)}`;
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => ({ error: res.statusText }))) as { error?: string };
    throw new Error(err.error ?? `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export const api = {
  brain: () => req<BrainPayload>("/api/brain", { cache: "no-store" }),
  node: (id: string) => req<NeuronDetail>(`/api/nodes/${id}`, { cache: "no-store" }),
  updateNode: (id: string, patch: Partial<Neuron>) => req<NeuronDetail>(`/api/nodes/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  deleteNode: (id: string) => req<{ ok: true }>(`/api/nodes/${id}`, { method: "DELETE" }),
  reenrich: (id: string) => req<Neuron>(`/api/nodes/${id}/enrich`, { method: "POST" }),
  titleSearch: (q: string) => req<NeuronLite[]>(`/api/nodes?q=${encodeURIComponent(q)}&limit=12`),
  search: (q: string) =>
    req<Array<{ id: string; title: string; summary: string; regionId: string; score: number; via: string; mastery: number }>>(
      `/api/search?q=${encodeURIComponent(q)}&k=8`,
    ),
  capture: (body: { text?: string; url?: string; title?: string; regionId?: string; tags?: string[] } | FormData) =>
    req<Neuron>("/api/capture", { method: "POST", body: body instanceof FormData ? body : JSON.stringify(body) }),
  createEdge: (b: { sourceId: string; targetId: string; type: EdgeType }) => req<Synapse>("/api/edges", { method: "POST", body: JSON.stringify(b) }),
  confirmEdge: (id: string) => req<Synapse>(`/api/edges/${id}/confirm`, { method: "PATCH" }),
  updateEdge: (id: string, patch: { type?: EdgeType }) => req<Synapse>(`/api/edges/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  deleteEdge: (id: string) => req<{ ok: true }>(`/api/edges/${id}`, { method: "DELETE" }),
  due: (limit = 10) => req<ReviewCard[]>(`/api/reviews/due?limit=${limit}`, { cache: "no-store" }),
  grade: (id: string, grade: number) => req<Neuron>(`/api/reviews/${id}`, { method: "POST", body: JSON.stringify({ grade }) }),
  weekly: (narrative = false) => req<WeeklyReport & { narrative?: string }>(`/api/insights/weekly${narrative ? "?narrative=1" : ""}`, { cache: "no-store" }),
  gaps: () => req<Gap[]>("/api/insights/gaps", { cache: "no-store" }),
  createRegion: (b: { name: string; description?: string }) => req<Region>("/api/regions", { method: "POST", body: JSON.stringify(b) }),
  updateRegion: (id: string, b: Partial<Region>) => req<Region>(`/api/regions/${id}`, { method: "PATCH", body: JSON.stringify(b) }),
  deleteRegion: (id: string, moveTo?: string) => req<{ ok: true }>(`/api/regions/${id}${moveTo ? `?moveTo=${moveTo}` : ""}`, { method: "DELETE" }),
  admin: (action: "seed-demo" | "clear" | "reembed") => req<Record<string, unknown>>("/api/admin", { method: "POST", body: JSON.stringify({ action }) }),
  import: (files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append("file", f));
    return req<{ regions: number; neurons: number; synapses: number }>("/api/import", { method: "POST", body: fd });
  },
  health: () => req<{ ok: boolean; db: string; ai: string; embeddings: string; queue: number }>("/api/health"),
  logout: () => req<{ ok: true }>("/api/auth/logout", { method: "POST" }),
};

/** Stream a text response chunk by chunk. */
export async function streamText(url: string, onChunk: (text: string) => void, signal?: AbortSignal): Promise<void> {
  const res = await fetch(url, { method: "POST", signal });
  if (!res.ok || !res.body) throw new Error(`Request failed (${res.status})`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    onChunk(dec.decode(value, { stream: true }));
  }
}

/** Ask your brain: parse the NDJSON event stream. */
export async function streamAsk(question: string, onEvent: (e: AskEvent) => void, signal?: AbortSignal): Promise<void> {
  const res = await fetch("/api/ask", { method: "POST", body: JSON.stringify({ question }), headers: { "content-type": "application/json" }, signal });
  if (!res.ok || !res.body) throw new Error(`Request failed (${res.status})`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) onEvent(JSON.parse(line) as AskEvent);
    }
  }
  if (buf.trim()) onEvent(JSON.parse(buf) as AskEvent);
}
