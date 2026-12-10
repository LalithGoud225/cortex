"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import ForceGraph2D, { type ForceGraphMethods } from "react-force-graph-2d";
import { endId, type GLink, type GNode, RECENT_MS, regionNodeId } from "@/lib/client/graph";
import { FADING_THRESHOLD } from "@/lib/mastery";
import type { BrainViewProps } from "./Brain3D";

/** Lightweight 2D canvas view: same data, handles large brains and low-power devices. */
export default function Brain2D(props: BrainViewProps) {
  const fg = useRef<ForceGraphMethods<GNode, GLink> | undefined>(undefined);
  const state = useRef(props);
  state.current = props;
  const fitted = useRef(false);
  /** screen-space boxes of labels drawn this frame, so labels don't pile on top of each other */
  const labelBoxes = useRef<[number, number, number, number][]>([]);
  /** per-region centroid of its neurons, so region glow + name sit on the actual cluster */
  const centroids = useRef(new Map<string, [number, number]>());

  // 2D copies so the 3D layout (x/y/z) isn't disturbed.
  const data = useMemo(() => {
    const nodes = props.nodes.map((n) => ({
      ...n,
      x: n.kind === "region" ? n.anchor[0] * 1.6 : undefined,
      y: n.kind === "region" ? -n.anchor[2] * 1.2 : undefined,
      z: undefined,
      fx: n.kind === "region" ? n.anchor[0] * 1.6 : undefined,
      fy: n.kind === "region" ? -n.anchor[2] * 1.2 : undefined,
      fz: undefined,
      vx: undefined,
      vy: undefined,
    }));
    const links = props.links.map((l) => ({ ...l, source: endId(l.source), target: endId(l.target) }));
    return { nodes, links };
  }, [props.nodes, props.links]);

  const frameStart = useCallback(() => {
    labelBoxes.current = [];
    const acc = new Map<string, [number, number, number]>();
    for (const n of data.nodes) {
      if (n.kind !== "neuron" || n.x == null || n.y == null) continue;
      const a = acc.get(n.regionId) ?? [0, 0, 0];
      acc.set(n.regionId, [a[0] + n.x, a[1] + n.y, a[2] + 1]);
    }
    centroids.current = new Map([...acc].map(([k, [x, y, c]]) => [k, [x / c, y / c]]));
  }, [data.nodes]);

  useEffect(() => {
    const g = fg.current;
    if (!g) return;
    let nodes: GNode[] = [];
    const pull = Object.assign(
      (alpha: number) => {
        for (const n of nodes) {
          if (n.kind !== "neuron" || n.x == null) continue;
          n.vx! += (n.anchor[0] * 1.6 - n.x) * 0.22 * alpha;
          n.vy! += (-n.anchor[2] * 1.2 - n.y!) * 0.22 * alpha;
        }
      },
      { initialize: (ns: GNode[]) => (nodes = ns) },
    );
    g.d3Force("region", pull as never);
    const charge = g.d3Force("charge") as unknown as { strength: (v: number) => void; distanceMax: (v: number) => void } | undefined;
    charge?.strength(-45);
    charge?.distanceMax(90); // lobes don't push each other apart
    const link = g.d3Force("link") as unknown as {
      distance: (f: (l: GLink) => number) => void;
      strength: (f: (l: GLink) => number) => void;
    } | undefined;
    // cross-region synapses shouldn't drag lobes together
    link?.distance((l) => (l.crossRegion ? 120 : 26));
    link?.strength((l) => (l.crossRegion ? 0.01 : 0.2) * l.weight);
    g.d3Force("center", null);
  }, []);

  useEffect(() => {
    const g = fg.current;
    if (!g) return;
    const target = props.selectedId
      ? data.nodes.find((n) => n.id === props.selectedId)
      : props.focusedRegion
        ? data.nodes.find((n) => n.id === regionNodeId(props.focusedRegion!))
        : null;
    if (target?.x != null) {
      g.centerAt(target.x, target.y, 800);
      g.zoom(props.selectedId ? 3.2 : 1.8, 800);
      return;
    }
    // positions only exist once the simulation has run a few ticks
    const timers = [600, 2600].map((ms) => setTimeout(() => g.zoomToFit(700, 60), ms));
    return () => timers.forEach(clearTimeout);
  }, [props.selectedId, props.focusedRegion, data.nodes]);

  const draw = useCallback((node: GNode, ctx: CanvasRenderingContext2D, scale: number) => {
    const s = state.current;
    if (node.x == null || node.y == null) return;
    if (node.kind === "region") {
      const [cx, cy] = centroids.current.get(node.regionId) ?? [node.x, node.y];
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 90);
      g.addColorStop(0, node.color + "40");
      g.addColorStop(1, node.color + "00");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 90, 0, Math.PI * 2);
      ctx.fill();
      const fs = 15 / Math.sqrt(scale);
      ctx.font = `600 ${fs}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const w = ctx.measureText(node.title).width;
      labelBoxes.current.push([cx - w / 2, cy - fs * 0.7, cx + w / 2, cy + fs * 0.7]);
      ctx.fillStyle = s.focusedRegion && s.focusedRegion !== node.regionId ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.55)";
      ctx.fillText(node.title, cx, cy);
      ctx.textBaseline = "alphabetic";
      return;
    }
    if (!s.visible.has(node.id)) return;
    const selected = s.selectedId === node.id;
    const hl = s.highlight.has(node.id);
    const dim = (s.highlight.size && !hl) || (s.focusedRegion && s.focusedRegion !== node.regionId);
    const r = (3 + Math.min(5, Math.sqrt(node.degree) * 1.3)) * (selected ? 1.6 : hl ? 1.3 : 1);
    const fading = node.mastery < FADING_THRESHOLD;
    const recent = Date.now() - node.lastActivity < RECENT_MS;
    ctx.globalAlpha = dim ? 0.18 : 0.35 + 0.65 * node.mastery;
    if (!fading) {
      ctx.shadowColor = node.color;
      ctx.shadowBlur = 8 + 14 * node.mastery;
    }
    ctx.fillStyle = fading ? "#667" : node.color;
    ctx.beginPath();
    ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (recent || node.status === "enriching") {
      ctx.strokeStyle = node.status === "enriching" ? "#2ee6a6" : "rgba(255,255,255,0.6)";
      ctx.lineWidth = 1 / scale;
      ctx.beginPath();
      ctx.arc(node.x, node.y, r + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (scale > 1.2 || selected || hl) {
      const text = node.title.length > 40 ? node.title.slice(0, 38) + "…" : node.title;
      ctx.font = `${11 / scale}px Inter, system-ui, sans-serif`;
      const w = ctx.measureText(text).width, h = 13 / scale;
      const ty = node.y + r + 11 / scale;
      const box: [number, number, number, number] = [node.x - w / 2, ty - h, node.x + w / 2, ty + 2 / scale];
      const clash = labelBoxes.current.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
      if (!clash || selected || hl) {
        labelBoxes.current.push(box);
        ctx.textAlign = "center";
        ctx.fillStyle = dim ? "rgba(227,229,247,0.3)" : "#e3e5f7";
        ctx.fillText(text, node.x, ty);
      }
    }
  }, []);

  return (
    <div data-testid="brain-2d">
      <ForceGraph2D<GNode, GLink>
        ref={fg}
        width={props.width}
        height={props.height}
        graphData={data}
        backgroundColor="rgba(0,0,0,0)"
        nodeCanvasObject={draw}
        onRenderFramePre={frameStart}
        nodePointerAreaPaint={(n: GNode, color, ctx) => {
          if (n.x == null || n.y == null) return;
          ctx.fillStyle = color;
          ctx.beginPath();
          const [px, py] = n.kind === "region" ? (centroids.current.get(n.regionId) ?? [n.x, n.y]) : [n.x, n.y];
          ctx.arc(px, py, n.kind === "region" ? 20 : 8, 0, Math.PI * 2);
          ctx.fill();
        }}
        linkVisibility={(l: GLink) => props.visible.has(endId(l.source)) && props.visible.has(endId(l.target)) && (props.linkCutoff == null || new Date(l.createdAt).getTime() <= props.linkCutoff)}
        linkColor={(l: GLink) => {
          const a = endId(l.source), b = endId(l.target);
          const hot = props.selectedId && (a === props.selectedId || b === props.selectedId);
          if (hot) return "rgba(230,235,255,0.9)";
          if (l.status === "suggested") return "rgba(46,230,166,0.5)";
          return props.highlight.size ? "rgba(124,156,255,0.08)" : "rgba(124,156,255,0.3)";
        }}
        linkLineDash={(l: GLink) => (l.status === "suggested" ? [3, 2] : null)}
        linkWidth={(l: GLink) => (props.selectedId && (endId(l.source) === props.selectedId || endId(l.target) === props.selectedId) ? 1.6 : 0.6)}
        enableNodeDrag={false}
        cooldownTicks={200}
        onEngineStop={() => {
          const s = state.current;
          if (!s.selectedId && !s.focusedRegion && !fitted.current) {
            fitted.current = true;
            fg.current?.zoomToFit(600, 50);
          }
        }}
        onNodeClick={(n: GNode) => (n.kind === "region" ? props.onRegion(n.regionId) : props.onSelect(n.id))}
        onBackgroundClick={() => (props.selectedId ? props.onSelect(null) : props.onRegion(null))}
      />
    </div>
  );
}
