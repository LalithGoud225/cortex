"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ForceGraph3D, { type ForceGraphMethods } from "react-force-graph-3d";
import * as THREE from "three";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { BRAIN_RADII, ellipsoidRadius } from "@/lib/layout";
import { endId, type GLink, type GNode, RECENT_MS, regionNodeId } from "@/lib/client/graph";
import { FADING_THRESHOLD } from "@/lib/mastery";

export interface BrainViewProps {
  nodes: GNode[];
  links: GLink[];
  visible: Set<string>;
  selectedId: string | null;
  focusedRegion: string | null;
  highlight: Set<string>;
  highlightHops: Array<{ from: string; to: string }>;
  /** Hide synapses created after this time (timeline scrubber). */
  linkCutoff?: number | null;
  onSelect: (id: string | null) => void;
  onRegion: (id: string | null) => void;
  width: number;
  height: number;
}

/* ───────────────────────── shared GPU resources ───────────────────────── */

let glowTexture: THREE.Texture | null = null;
function getGlowTexture(): THREE.Texture {
  if (glowTexture) return glowTexture;
  const size = 128;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, "rgba(255,255,255,0.75)");
  g.addColorStop(0.45, "rgba(255,255,255,0.18)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glowTexture = new THREE.CanvasTexture(c);
  return glowTexture;
}

const sphereGeo = new THREE.SphereGeometry(1, 16, 12);
const ringGeo = new THREE.RingGeometry(1, 1.15, 40);
const FADED = new THREE.Color("#556");

interface NodeVisual {
  group: THREE.Group;
  core: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  glow: THREE.Sprite;
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | null;
  baseSize: number;
}

function neuronSize(n: GNode): number {
  return 2.2 + Math.min(4, Math.sqrt(n.degree) * 1.1);
}

/** A translucent point cloud shaped like two cerebral hemispheres with gyri. */
function makeBrainShell(): THREE.Points {
  const count = 9000;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const c1 = new THREE.Color("#3d4ea8");
  const c2 = new THREE.Color("#7c9cff");
  let i = 0;
  while (i < count) {
    const u = Math.random() * 2 - 1;
    const t = Math.random() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    let x = r * Math.cos(t);
    let y = u;
    let z = r * Math.sin(t);
    // flatten the base, leave room for the cerebellum
    if (y < -0.55 && z > -0.3) continue;
    // gyri: layered sinusoidal folds
    const fold = 1 + 0.035 * Math.sin(9 * x + 4 * z) * Math.sin(7 * y - 3 * z) + 0.02 * Math.sin(17 * z + 11 * y);
    // longitudinal fissure between the hemispheres
    const fissure = Math.abs(x) < 0.06 && y > -0.2 ? 0.9 : 1;
    x *= fold * fissure;
    y *= fold * fissure;
    z *= fold * fissure;
    pos[i * 3] = x * BRAIN_RADII.x * 1.08 + Math.sign(x) * 6;
    pos[i * 3 + 1] = y * BRAIN_RADII.y * 1.08;
    pos[i * 3 + 2] = z * BRAIN_RADII.z * 1.06;
    const mix = c1.clone().lerp(c2, Math.random() * 0.6);
    col[i * 3] = mix.r;
    col[i * 3 + 1] = mix.g;
    col[i * 3 + 2] = mix.b;
    i++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  // round, soft points (the default square sprites look like pixels up close)
  const dot = document.createElement("canvas");
  dot.width = dot.height = 32;
  const dctx = dot.getContext("2d")!;
  const grad = dctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  dctx.fillStyle = grad;
  dctx.fillRect(0, 0, 32, 32);
  const mat = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(dot),
    alphaTest: 0.01,
    size: 1.6,
    vertexColors: true,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = "cortex-shell";
  return pts;
}

/** Overview camera: pulled back on narrow (portrait) screens so the whole brain fits. */
function homePosition(width: number, height: number) {
  const aspect = width / Math.max(1, height);
  const k = Math.max(1, Math.min(1.8, 0.8 / Math.max(0.3, aspect)));
  return { x: 330 * k, y: 150 * k, z: 360 * k };
}

/* ───────────────────────── custom forces ───────────────────────── */

type ForceFn = ((alpha: number) => void) & { initialize?: (nodes: GNode[]) => void };

function regionForce(strength: number): ForceFn {
  let nodes: GNode[] = [];
  const f: ForceFn = (alpha) => {
    for (const n of nodes) {
      if (n.kind !== "neuron" || n.x == null) continue;
      const k = strength * alpha;
      n.vx! += (n.anchor[0] - n.x) * k;
      n.vy! += (n.anchor[1] - n.y!) * k;
      n.vz! += (n.anchor[2] - n.z!) * k;
    }
  };
  f.initialize = (ns) => (nodes = ns);
  return f;
}

function containForce(): ForceFn {
  let nodes: GNode[] = [];
  const f: ForceFn = (alpha) => {
    for (const n of nodes) {
      if (n.kind !== "neuron" || n.x == null) continue;
      const r = ellipsoidRadius(n.x, n.y!, n.z!);
      if (r > 0.92) {
        const k = (r - 0.92) * 0.6 * alpha;
        n.vx! -= n.x * k;
        n.vy! -= n.y! * k;
        n.vz! -= n.z! * k;
      }
    }
  };
  f.initialize = (ns) => (nodes = ns);
  return f;
}

/* ───────────────────────── component ───────────────────────── */

export default function Brain3D(props: BrainViewProps) {
  const fg = useRef<ForceGraphMethods<GNode, GLink> | undefined>(undefined);
  const visuals = useRef(new Map<string, NodeVisual>());
  const state = useRef(props);
  state.current = props;
  const [hover, setHover] = useState<GNode | null>(null);
  const hoverRef = useRef<GNode | null>(null);
  const lastInteraction = useRef(Date.now());
  const [ready, setReady] = useState(false);
  const labelLayer = useRef<HTMLDivElement>(null);
  const labelEls = useRef(new Map<string, HTMLDivElement>());

  const graphData = useMemo(() => ({ nodes: props.nodes, links: props.links }), [props.nodes, props.links]);

  // neighbour sets for hover/selection highlighting
  const neighbors = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const l of props.links) {
      const a = endId(l.source), b = endId(l.target);
      if (!m.has(a)) m.set(a, new Set());
      if (!m.has(b)) m.set(b, new Set());
      m.get(a)!.add(b);
      m.get(b)!.add(a);
    }
    return m;
  }, [props.links]);
  const neighborsRef = useRef(neighbors);
  neighborsRef.current = neighbors;

  /* ---- node objects (stable callback: never rebuilds everything) ---- */
  const nodeThreeObject = useCallback((node: GNode) => {
    const group = new THREE.Group();
    const color = new THREE.Color(node.color);
    if (node.kind === "region") {
      const core = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
      core.scale.setScalar(4.5);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: getGlowTexture(), color, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      glow.scale.setScalar(110);
      group.add(glow, core);
      visuals.current.set(node.id, { group, core, glow, ring: null, baseSize: 4.5 });
      return group;
    }
    const size = neuronSize(node);
    const core = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: color.clone(), transparent: true, opacity: 1 }));
    core.scale.setScalar(size);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: getGlowTexture(), color: color.clone(), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    glow.scale.setScalar(size * 7);
    group.add(glow, core);
    visuals.current.set(node.id, { group, core, glow, ring: null, baseSize: size });
    return group;
  }, []);

  /* ---- forces, bloom, shell: once ---- */
  useEffect(() => {
    const g = fg.current;
    if (!g) return;
    g.d3Force("region", regionForce(0.09) as never);
    g.d3Force("contain", containForce() as never);
    const charge = g.d3Force("charge") as unknown as { strength: (v: number) => void; distanceMax?: (v: number) => void } | undefined;
    charge?.strength(-22);
    charge?.distanceMax?.(120);
    const link = g.d3Force("link") as unknown as
      | { distance: (fn: (l: GLink) => number) => void; strength: (fn: (l: GLink) => number) => void }
      | undefined;
    link?.distance((l) => (l.crossRegion ? 80 : 20));
    link?.strength((l) => (l.crossRegion ? 0.02 : 0.25) * l.weight);
    g.d3Force("center", null);

    const scene = g.scene();
    if (!scene.getObjectByName("cortex-shell")) scene.add(makeBrainShell());
    const composer = g.postProcessingComposer();
    if (!composer.passes.some((p) => p instanceof UnrealBloomPass)) {
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(props.width, props.height), 1.05, 0.55, 0.1));
    }
    g.cameraPosition(homePosition(props.width, props.height), { x: 0, y: 0, z: 0 }, 0);
    const controls = g.controls() as { addEventListener?: (e: string, fn: () => void) => void };
    controls.addEventListener?.("start", () => (lastInteraction.current = Date.now()));
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---- animation loop: glow, pulse, semantic zoom labels, idle orbit ---- */
  useEffect(() => {
    let raf = 0;
    const tmp = new THREE.Vector3();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const g = fg.current;
      if (!g) return;
      const camera = g.camera() as THREE.PerspectiveCamera;
      const t = performance.now() / 1000;
      const now = Date.now();
      const s = state.current;
      const hov = hoverRef.current;
      const focusSet = new Set<string>();
      const activeId = hov?.kind === "neuron" ? hov.id : s.selectedId;
      if (activeId) {
        focusSet.add(activeId);
        neighborsRef.current.get(activeId)?.forEach((x) => focusSet.add(x));
      }
      const highlighting = s.highlight.size > 0;
      const shown = new Set<string>();
      const W = s.width, H = s.height;
      /** Labels are HTML, projected from 3D each frame: crisp text, untouched by bloom. */
      const candidates: { node: GNode; yOffset: number; opacity: number; cls: string; priority: number }[] = [];
      const placeLabel = (node: GNode, yOffset: number, opacity: number, cls: string, priority = 0) => {
        if (opacity > 0.02) candidates.push({ node, yOffset, opacity, cls, priority });
      };
      /** Greedy de-cluttering: higher priority labels claim screen space first; overlapping ones hide. */
      const taken: [number, number, number, number][] = [];
      const commitLabel = ({ node, yOffset, opacity, cls }: (typeof candidates)[number]) => {
        tmp.set(node.x!, node.y! + yOffset, node.z!).project(camera);
        if (tmp.z > 1 || tmp.x < -1.2 || tmp.x > 1.2 || tmp.y < -1.2 || tmp.y > 1.2) return;
        const sx = ((tmp.x + 1) / 2) * W, sy = ((1 - tmp.y) / 2) * H;
        const chars = Math.min(node.title.length, 44);
        const big = cls.includes("cx-region") || cls.includes("cx-selected");
        const w = chars * (big ? 7.6 : 6.2) + 18, h = big ? 24 : 19;
        const box: [number, number, number, number] = [sx - w / 2, sy - h, sx + w / 2, sy];
        if (taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return;
        taken.push(box);
        let el = labelEls.current.get(node.id);
        if (!el) {
          el = document.createElement("div");
          el.textContent = node.title.length > 44 ? node.title.slice(0, 42) + "…" : node.title;
          labelLayer.current?.appendChild(el);
          labelEls.current.set(node.id, el);
        }
        if (el.className !== cls) el.className = cls;
        el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
        el.style.opacity = String(Math.min(1, opacity));
        el.style.display = "";
        shown.add(node.id);
      };

      for (const node of s.nodes) {
        const v = visuals.current.get(node.id);
        if (!v || node.x == null) continue;
        tmp.set(node.x, node.y!, node.z!);
        const dist = camera.position.distanceTo(tmp);

        if (node.kind === "region") {
          const focused = s.focusedRegion === node.regionId;
          const dimmed = s.focusedRegion && !focused;
          v.glow.material.opacity = dimmed ? 0.04 : 0.14 + 0.06 * Math.sin(t * 0.8 + node.anchor[0]);
          // the focused region is named by the breadcrumb; others fade back
          const op = focused && dist < 320 ? 0 : dimmed ? 0.35 : dist < 90 ? 0.4 : 1;
          placeLabel(node, 14, op, "cx-label cx-region", dimmed ? 0 : 50);
          continue;
        }

        const visible = s.visible.has(node.id);
        v.group.visible = visible;
        if (!visible) continue;

        const m = node.mastery;
        const fading = m < FADING_THRESHOLD;
        const recent = now - node.lastActivity < RECENT_MS;
        const selected = s.selectedId === node.id;
        const isHighlighted = s.highlight.has(node.id);
        const inFocus = focusSet.size === 0 || focusSet.has(node.id);
        const regionDim = s.focusedRegion && s.focusedRegion !== node.regionId;
        let brightness = 0.25 + 0.75 * m;
        if (highlighting) brightness = isHighlighted ? 1.15 : brightness * 0.18;
        if (!inFocus) brightness *= 0.25;
        if (regionDim) brightness *= 0.3;
        if (selected) brightness = 1.3;

        let scale = v.baseSize;
        if (recent || node.status === "enriching") scale *= 1 + 0.22 * (0.5 + 0.5 * Math.sin(t * 3.2 + node.lastActivity));
        if (isHighlighted) scale *= 1.25 + 0.15 * Math.sin(t * 5);
        if (selected) scale *= 1.45;
        v.core.scale.setScalar(scale);
        v.core.material.opacity = Math.min(1, 0.08 + brightness * 0.92);
        if (fading && !selected && !isHighlighted) v.core.material.color.set(node.color).lerp(FADED, 0.55);
        else v.core.material.color.set(node.color);
        v.glow.scale.setScalar(scale * (fading ? 4 : 6 + 3 * m));
        v.glow.material.opacity = Math.max(0, Math.min(1, brightness * (fading ? 0.22 : 0.6)));

        // "spark" ring for neurons being enriched
        if (node.status === "enriching") {
          if (!v.ring) {
            v.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: "#2ee6a6", transparent: true, side: THREE.DoubleSide, depthWrite: false }));
            v.group.add(v.ring);
          }
          const p = (t * 0.9) % 1;
          v.ring.scale.setScalar(v.baseSize * (1.5 + p * 5));
          v.ring.material.opacity = 1 - p;
          v.ring.quaternion.copy(camera.quaternion);
        } else if (v.ring) {
          v.group.remove(v.ring);
          v.ring.material.dispose();
          v.ring = null;
        }

        // semantic zoom: labels appear as you get close, or for focused neurons
        const inFocusedRegion = s.focusedRegion === node.regionId && !s.selectedId;
        const wantLabel =
          selected || isHighlighted || hov?.id === node.id || (inFocusedRegion && dist < 420) || (dist < 140 && (inFocus || focusSet.size === 0) && !regionDim);
        if (wantLabel) {
          const op = selected || isHighlighted || hov?.id === node.id || inFocusedRegion ? 1 : Math.max(0.35, Math.min(1, (160 - dist) / 60));
          const pri = selected ? 100 : hov?.id === node.id ? 90 : isHighlighted ? 60 + m : 10 + m * 5 - dist / 100;
          placeLabel(node, v.baseSize * (selected ? 2.2 : 1.6) + 2, op, selected ? "cx-label cx-selected" : "cx-label", pri);
        }
      }

      candidates.sort((a, b) => b.priority - a.priority);
      for (const c of candidates) commitLabel(c);

      for (const [id, el] of labelEls.current) {
        if (!shown.has(id)) el.style.display = "none";
      }

      // slow idle orbit keeps the brain feeling alive
      if (!s.selectedId && !s.focusedRegion && !hov && now - lastInteraction.current > 15000) {
        const p = camera.position;
        const a = 0.0012;
        const x = p.x * Math.cos(a) - p.z * Math.sin(a);
        const z = p.x * Math.sin(a) + p.z * Math.cos(a);
        camera.position.set(x, p.y, z);
        camera.lookAt(0, 0, 0);
      }
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);

  /* ---- camera choreography ---- */
  useEffect(() => {
    const g = fg.current;
    if (!g || !ready) return;
    lastInteraction.current = Date.now();
    if (props.selectedId) {
      const n = props.nodes.find((x) => x.id === props.selectedId);
      if (n?.x != null) {
        const len = Math.hypot(n.x, n.y!, n.z!) || 1;
        const d = 115;
        g.cameraPosition(
          { x: n.x + (n.x / len) * d + 20, y: n.y! + (n.y! / len) * d + 15, z: n.z! + (n.z! / len) * d + 30 },
          { x: n.x, y: n.y!, z: n.z! },
          1100,
        );
      }
    } else if (props.focusedRegion) {
      const r = props.nodes.find((x) => x.id === regionNodeId(props.focusedRegion!));
      if (r) {
        const [x, y, z] = r.anchor;
        const len = Math.hypot(x, y, z) || 1;
        const d = 200;
        g.cameraPosition({ x: x + (x / len) * d, y: y + (y / len) * d + 30, z: z + (z / len) * d }, { x, y, z }, 1200);
      }
    } else {
      g.cameraPosition(homePosition(props.width, props.height), { x: 0, y: 0, z: 0 }, 1200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.selectedId, props.focusedRegion, ready]);

  useEffect(() => {
    const composer = fg.current?.postProcessingComposer();
    composer?.passes.forEach((p) => p instanceof UnrealBloomPass && p.setSize(props.width, props.height));
  }, [props.width, props.height]);

  /* ---- links ---- */
  const hopSet = useMemo(() => new Set(props.highlightHops.flatMap((h) => [`${h.from}|${h.to}`, `${h.to}|${h.from}`])), [props.highlightHops]);
  const activeId = hover?.kind === "neuron" ? hover.id : props.selectedId;

  const isLinkHot = useCallback(
    (l: GLink) => {
      const a = endId(l.source), b = endId(l.target);
      if (activeId && (a === activeId || b === activeId)) return true;
      if (props.highlight.size && (hopSet.has(`${a}|${b}`) || (props.highlight.has(a) && props.highlight.has(b)))) return true;
      return false;
    },
    [activeId, props.highlight, hopSet],
  );

  const linkColor = useCallback(
    (l: GLink) => {
      if (isLinkHot(l)) return l.status === "suggested" ? "rgba(46,230,166,0.95)" : "rgba(220,228,255,0.95)";
      const dim = props.highlight.size > 0 || activeId || props.focusedRegion;
      if (l.status === "suggested") return dim ? "rgba(46,230,166,0.12)" : "rgba(46,230,166,0.5)";
      return dim ? "rgba(124,156,255,0.06)" : l.crossRegion ? "rgba(180,140,255,0.22)" : "rgba(124,156,255,0.32)";
    },
    [isLinkHot, props.highlight, activeId, props.focusedRegion],
  );

  const linkVisibility = useCallback(
    (l: GLink) =>
      props.visible.has(endId(l.source)) && props.visible.has(endId(l.target)) && (props.linkCutoff == null || new Date(l.createdAt).getTime() <= props.linkCutoff),
    [props.visible, props.linkCutoff],
  );

  const nodeVisibility = useCallback((n: GNode) => n.kind === "region" || props.visible.has(n.id), [props.visible]);

  /* Suggested synapses are drawn dashed. */
  const linkThreeObject = useCallback((l: GLink) => {
    if (l.status !== "suggested") return undefined as unknown as THREE.Object3D;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    const line = new THREE.Line(
      geo,
      new THREE.LineDashedMaterial({ color: "#2ee6a6", dashSize: 2.5, gapSize: 2, transparent: true, opacity: 0.75, depthWrite: false }),
    );
    return line;
  }, []);

  const linkPositionUpdate = useCallback(
    (obj: THREE.Object3D, { start, end }: { start: { x: number; y: number; z: number }; end: { x: number; y: number; z: number } }, l: GLink) => {
      if (l.status !== "suggested" || !(obj instanceof THREE.Line)) return false;
      const attr = obj.geometry.getAttribute("position") as THREE.BufferAttribute;
      attr.setXYZ(0, start.x, start.y, start.z);
      attr.setXYZ(1, end.x, end.y, end.z);
      attr.needsUpdate = true;
      obj.geometry.computeBoundingSphere();
      obj.computeLineDistances();
      return true;
    },
    [],
  );

  return (
    <div className="relative" style={{ width: props.width, height: props.height }} data-testid="brain-3d">
      <div ref={labelLayer} className="pointer-events-none absolute inset-0 z-[1] overflow-hidden" aria-hidden />
      <ForceGraph3D<GNode, GLink>
        ref={fg}
        width={props.width}
        height={props.height}
        graphData={graphData}
        backgroundColor="rgba(0,0,0,0)"
        showNavInfo={false}
        nodeId="id"
        nodeThreeObject={nodeThreeObject}
        nodeVisibility={nodeVisibility}
        nodeLabel={() => ""}
        linkVisibility={linkVisibility}
        linkColor={linkColor}
        linkOpacity={1}
        linkWidth={0}
        linkThreeObject={linkThreeObject}
        linkPositionUpdate={linkPositionUpdate as never}
        linkDirectionalParticles={(l: GLink) => (isLinkHot(l) ? 3 : 0)}
        linkDirectionalParticleWidth={1.6}
        linkDirectionalParticleSpeed={0.008}
        linkDirectionalParticleColor={() => "#ffffff"}
        enableNodeDrag={false}
        warmupTicks={60}
        cooldownTicks={240}
        d3VelocityDecay={0.35}
        onNodeHover={(n: GNode | null) => {
          hoverRef.current = n;
          setHover(n);
          lastInteraction.current = Date.now();
          document.body.style.cursor = n ? "pointer" : "";
        }}
        onNodeClick={(n: GNode) => {
          lastInteraction.current = Date.now();
          if (n.kind === "region") state.current.onRegion(n.regionId);
          else state.current.onSelect(n.id);
        }}
        onBackgroundClick={() => {
          lastInteraction.current = Date.now();
          if (state.current.selectedId) state.current.onSelect(null);
          else if (state.current.focusedRegion) state.current.onRegion(null);
        }}
      />
      {hover && hover.kind === "neuron" && (
        <div className="pointer-events-none absolute left-1/2 top-20 -translate-x-1/2 rounded-full glass px-3 py-1.5 text-xs text-ink-100">
          <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: hover.color }} />
          {hover.title}
          <span className="ml-2 text-ink-300">{Math.round(hover.mastery * 100)}% mastery</span>
        </div>
      )}
      {hover && hover.kind === "region" && hover.region && (
        <div className="pointer-events-none absolute left-1/2 top-20 -translate-x-1/2 rounded-full glass px-3 py-1.5 text-xs text-ink-100">
          <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: hover.color }} />
          {hover.title} · {hover.region.nodeCount} neurons · {Math.round(hover.region.avgMastery * 100)}% avg mastery
        </div>
      )}
    </div>
  );
}
