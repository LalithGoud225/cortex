"use client";
import type { BrainPayload, EdgeStatus, EdgeType, NeuronLite, RegionStats } from "../types";

/** View-model objects shared by the 3D and 2D renderers. Positions live on these objects. */
export interface GNode {
  id: string;
  kind: "region" | "neuron";
  regionId: string;
  title: string;
  color: string;
  mastery: number;
  degree: number;
  status: string;
  createdAt: string;
  lastActivity: number;
  anchor: [number, number, number];
  neuron?: NeuronLite;
  region?: RegionStats;
  x?: number;
  y?: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  fx?: number;
  fy?: number;
  fz?: number;
}

export interface GLink {
  id: string;
  source: string | GNode;
  target: string | GNode;
  type: EdgeType;
  status: EdgeStatus;
  weight: number;
  createdAt: string;
  crossRegion: boolean;
}

export const regionNodeId = (id: string) => `region:${id}`;
export const endId = (end: string | GNode) => (typeof end === "string" ? end : end.id);

/**
 * Build graph data, reusing node objects from the previous build so the
 * layout doesn't jump when the brain is refreshed.
 */
export function buildGraph(b: BrainPayload, prev: Map<string, GNode>): { nodes: GNode[]; links: GLink[]; index: Map<string, GNode> } {
  const index = new Map<string, GNode>();
  const regionById = new Map(b.regions.map((r) => [r.id, r]));
  const nodes: GNode[] = [];

  for (const r of b.regions) {
    const id = regionNodeId(r.id);
    const g: GNode = Object.assign(prev.get(id) ?? {}, {
      id,
      kind: "region" as const,
      regionId: r.id,
      title: r.name,
      color: r.color,
      mastery: r.avgMastery,
      degree: r.nodeCount,
      status: "ready",
      createdAt: "1970-01-01T00:00:00Z",
      lastActivity: 0,
      anchor: r.position,
      region: r,
      fx: r.position[0],
      fy: r.position[1],
      fz: r.position[2],
    });
    index.set(id, g);
    nodes.push(g);
  }

  for (const n of b.nodes) {
    const r = regionById.get(n.regionId);
    if (!r) continue;
    const existing = prev.get(n.id);
    const jitter = () => (Math.random() - 0.5) * 30;
    const g: GNode = Object.assign(existing ?? { x: r.position[0] + jitter(), y: r.position[1] + jitter(), z: r.position[2] + jitter() }, {
      id: n.id,
      kind: "neuron" as const,
      regionId: n.regionId,
      title: n.title,
      color: r.color,
      mastery: n.mastery,
      degree: n.degree,
      status: n.status,
      createdAt: n.createdAt,
      lastActivity: Math.max(new Date(n.createdAt).getTime(), n.lastReviewedAt ? new Date(n.lastReviewedAt).getTime() : 0),
      anchor: r.position,
      neuron: n,
    });
    index.set(n.id, g);
    nodes.push(g);
  }

  const links: GLink[] = b.edges
    .filter((e) => index.has(e.sourceId) && index.has(e.targetId))
    .map((e) => ({
      id: e.id,
      source: e.sourceId,
      target: e.targetId,
      type: e.type,
      status: e.status,
      weight: e.weight,
      createdAt: e.createdAt,
      crossRegion: index.get(e.sourceId)!.regionId !== index.get(e.targetId)!.regionId,
    }));

  return { nodes, links, index };
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const v = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export const RECENT_MS = 3 * 86_400_000;
