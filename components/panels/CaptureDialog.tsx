"use client";

import { FileUp, ImageIcon, Link as LinkIcon, Sparkles, Type, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import type { Neuron, RegionStats } from "@/lib/types";
import { Button, Modal, Spinner } from "../ui/primitives";

const OUTBOX = "cortex-outbox";

interface Outboxed {
  text?: string;
  url?: string;
  regionId?: string;
  tags?: string[];
  at: string;
}

export function readOutbox(): Outboxed[] {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX) ?? "[]") as Outboxed[];
  } catch {
    return [];
  }
}

/** Send captures that were made offline. Returns how many were synced. */
export async function flushOutbox(): Promise<number> {
  const items = readOutbox();
  if (!items.length || !navigator.onLine) return 0;
  const left: Outboxed[] = [];
  let sent = 0;
  for (const it of items) {
    try {
      await api.capture({ text: it.text, url: it.url, regionId: it.regionId, tags: it.tags });
      sent++;
    } catch {
      left.push(it);
    }
  }
  localStorage.setItem(OUTBOX, JSON.stringify(left));
  return sent;
}

export interface CapturePrefill {
  text?: string;
  url?: string;
  title?: string;
  regionId?: string;
}

export function CaptureDialog(props: {
  open: boolean;
  prefill: CapturePrefill | null;
  regions: RegionStats[];
  aiEnabled: boolean;
  onClose: () => void;
  onCaptured: (n: Neuron) => void;
  toast: (msg: string) => void;
}) {
  const [text, setText] = useState("");
  const [regionId, setRegionId] = useState("");
  const [tags, setTags] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!props.open) return;
    const p = props.prefill;
    setText([p?.title && !p.url ? p.title : "", p?.text ?? "", p?.url ?? ""].filter(Boolean).join("\n\n"));
    setRegionId(p?.regionId ?? "");
    setTags("");
    setFile(null);
    setTimeout(() => ta.current?.focus(), 60);
  }, [props.open, props.prefill]);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const trimmed = text.trim();
  const isUrl = /^https?:\/\/\S+$/.test(trimmed);
  const mode = file ? (file.type.startsWith("image/") ? "image" : file.type === "application/pdf" ? "pdf" : "file") : isUrl ? "url" : "text";

  const submit = async () => {
    if (!trimmed && !file) return;
    setBusy(true);
    const tagList = tags.split(",").map((t) => t.trim()).filter(Boolean);
    try {
      let n: Neuron;
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("text", trimmed);
        if (regionId) fd.append("regionId", regionId);
        fd.append("tags", tagList.join(","));
        n = await api.capture(fd);
      } else {
        n = await api.capture(isUrl ? { url: trimmed, regionId: regionId || undefined, tags: tagList } : { text: trimmed, regionId: regionId || undefined, tags: tagList });
      }
      props.onCaptured(n);
      props.onClose();
    } catch (e) {
      if (!file && (!navigator.onLine || e instanceof TypeError)) {
        const box = readOutbox();
        box.push({ text: isUrl ? undefined : trimmed, url: isUrl ? trimmed : undefined, regionId: regionId || undefined, tags: tagList, at: new Date().toISOString() });
        localStorage.setItem(OUTBOX, JSON.stringify(box));
        props.toast("You're offline — saved locally, will sync when you're back");
        props.onClose();
      } else props.toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={props.open} onClose={props.onClose} title="Capture knowledge">
      <div
        className={`relative rounded-2xl border transition ${drag ? "border-spark bg-spark/5" : "border-white/10"}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files[0];
          if (f) setFile(f);
          else {
            const t = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
            if (t) setText(t);
          }
        }}
      >
        <textarea
          ref={ta}
          data-testid="capture-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const img = [...e.clipboardData.items].find((i) => i.type.startsWith("image/"));
            if (img) {
              const f = img.getAsFile();
              if (f) {
                e.preventDefault();
                setFile(new File([f], `screenshot-${Date.now()}.png`, { type: f.type }));
              }
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
          }}
          rows={7}
          placeholder={"Today I learned…\n\nPaste text, a URL, or a screenshot. Drop a PDF or image here."}
          className="w-full resize-none rounded-2xl bg-transparent px-4 py-3 text-[15px] leading-relaxed outline-none placeholder:text-ink-400"
        />
        {file && (
          <div className="mx-3 mb-3 flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {preview ? <img src={preview} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <FileUp size={20} className="m-2 text-ink-300" />}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm">{file.name}</div>
              <div className="text-xs text-ink-400">{Math.round(file.size / 1024)} KB · {mode === "image" && !props.aiEnabled ? "stored as attachment (add an API key to read images)" : "will be read and summarised"}</div>
            </div>
            <button onClick={() => setFile(null)} aria-label="Remove file" className="rounded p-1 text-ink-300 hover:text-white"><X size={14} /></button>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-300">
        <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2 py-1">
          {mode === "url" ? <LinkIcon size={12} /> : mode === "image" ? <ImageIcon size={12} /> : mode === "text" ? <Type size={12} /> : <FileUp size={12} />}
          {mode === "url" ? "Link — the page will be fetched and digested" : mode === "text" ? "Note" : mode === "pdf" ? "PDF" : mode === "image" ? "Image" : "File"}
        </span>
        <button className="inline-flex items-center gap-1 rounded-full px-2 py-1 hover:bg-white/5" onClick={() => fileInput.current?.click()}>
          <FileUp size={12} /> Attach file
        </button>
        <input ref={fileInput} type="file" hidden accept=".pdf,image/*,.txt,.md" onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-xs text-ink-300">
          Region
          <select value={regionId} onChange={(e) => setRegionId(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-ink-900 px-3 py-2 text-sm">
            <option value="">✨ Auto — let {props.aiEnabled ? "AI" : "Cortex"} decide</option>
            {props.regions.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-300">
          Tags (optional)
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="aws, migration" className="mt-1 w-full rounded-xl border border-white/10 bg-ink-900 px-3 py-2 text-sm outline-none focus:border-synapse/60" />
        </label>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-xs text-ink-400">
          <Sparkles size={12} className="text-spark" />
          {props.aiEnabled ? "Claude will title, summarise, place and link it." : "Offline engine will title, summarise, place and link it."}
        </p>
        <Button variant="primary" onClick={submit} disabled={busy || (!trimmed && !file)} data-testid="capture-submit">
          {busy ? <Spinner /> : null} Add to brain <span className="kbd ml-1 !border-white/30 !text-white/80">⌘↵</span>
        </Button>
      </div>
    </Modal>
  );
}
