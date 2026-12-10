"use client";

import { useEffect, useId, useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";

function Mermaid({ code }: { code: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let alive = true;
    import("mermaid")
      .then(async ({ default: mermaid }) => {
        mermaid.initialize({ startOnLoad: false, theme: "dark", securityLevel: "strict", fontFamily: "Inter, system-ui" });
        const out = await mermaid.render(`m${id}`, code);
        if (alive) setSvg(out.svg);
      })
      .catch(() => alive && setErr(true));
    return () => {
      alive = false;
    };
  }, [code, id]);
  if (err) return <pre><code>{code}</code></pre>;
  if (!svg) return <div className="shimmer h-24 rounded-xl" />;
  return <div className="overflow-x-auto rounded-xl bg-white/[0.02] p-3" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/**
 * Markdown with GFM, syntax highlighting, Mermaid diagrams, [[wikilinks]]
 * and numeric citations like [3] (answers from "Ask your brain").
 */
export function Markdown({
  children,
  onCite,
  onWikiLink,
}: {
  children: string;
  onCite?: (index: number) => void;
  onWikiLink?: (title: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  let src = children;
  if (onWikiLink) src = src.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?]]/g, (_, t, label) => `[${label ?? t}](#wiki:${encodeURIComponent(t.trim())})`);
  if (onCite) src = src.replace(/\[(\d{1,2})](?!\()/g, (_, n) => `[${n}](#cite:${n})`);

  const components: Components = {
    a({ href, children: kids, ...rest }) {
      if (href?.startsWith("#cite:")) {
        const n = Number(href.slice(6));
        return (
          <a className="cite-chip" href={href} onClick={(e) => { e.preventDefault(); onCite?.(n); }}>
            {n}
          </a>
        );
      }
      if (href?.startsWith("#wiki:")) {
        const t = decodeURIComponent(href.slice(6));
        return (
          <a href={href} onClick={(e) => { e.preventDefault(); onWikiLink?.(t); }} className="!text-spark">
            {kids}
          </a>
        );
      }
      return <a {...rest} href={href} target="_blank" rel="noopener noreferrer">{kids}</a>;
    },
    code({ className, children: kids, ...rest }) {
      const lang = /language-(\w+)/.exec(className ?? "")?.[1];
      if (lang === "mermaid") return <Mermaid code={String(kids).trim()} />;
      return <code className={className} {...rest}>{kids}</code>;
    },
    pre({ children: kids }) {
      const child = Array.isArray(kids) ? kids[0] : kids;
      const props = (child as { props?: { className?: string } } | undefined)?.props;
      if (props?.className?.includes("language-mermaid")) return <>{kids}</>;
      return <pre>{kids}</pre>;
    },
  };

  return (
    <div ref={ref} className="prose-cortex">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]} components={components}>
        {src}
      </ReactMarkdown>
    </div>
  );
}
