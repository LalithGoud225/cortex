/** Shared domain types for Cortex. Used by both the server and the client. */

export const NODE_KINDS = ["concept", "lesson", "fix", "note", "article", "snippet", "question"] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export const SOURCE_TYPES = ["manual", "text", "url", "pdf", "image", "mcp", "import"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const EDGE_TYPES = ["related", "depends_on", "part_of", "learned_from", "contrasts_with", "used_in"] as const;
export type EdgeType = (typeof EDGE_TYPES)[number];

export const EDGE_LABELS: Record<EdgeType, string> = {
  related: "related to",
  depends_on: "depends on",
  part_of: "is part of",
  learned_from: "learned from",
  contrasts_with: "contrasts with",
  used_in: "used in",
};

export type NodeStatus = "ready" | "enriching" | "failed";
export type EdgeStatus = "confirmed" | "suggested";

export interface Region {
  id: string;
  name: string;
  description: string;
  color: string;
  keywords: string[];
  position: [number, number, number];
  sort: number;
}

export interface RegionStats extends Region {
  nodeCount: number;
  avgMastery: number;
  fadingCount: number;
  dueCount: number;
}

export interface Attachment {
  id: string;
  name: string;
  mime: string;
  size: number;
}

/** Full knowledge card. */
export interface Neuron {
  id: string;
  regionId: string;
  title: string;
  summary: string;
  body: string;
  kind: NodeKind;
  sourceType: SourceType;
  sourceUrl: string | null;
  tags: string[];
  concepts: string[];
  status: NodeStatus;
  confidence: number;
  reviewCount: number;
  ease: number;
  intervalDays: number;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  createdAt: string;
  updatedAt: string;
  attachments: Attachment[];
  mastery: number;
}

/** Lightweight neuron used to draw the brain. */
export interface NeuronLite {
  id: string;
  regionId: string;
  title: string;
  kind: NodeKind;
  sourceType: SourceType;
  tags: string[];
  status: NodeStatus;
  mastery: number;
  createdAt: string;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  degree: number;
}

export interface Synapse {
  id: string;
  sourceId: string;
  targetId: string;
  type: EdgeType;
  weight: number;
  status: EdgeStatus;
  reason: string | null;
  createdAt: string;
}

export interface BrainStats {
  neurons: number;
  synapses: number;
  suggested: number;
  dueReviews: number;
  fading: number;
  avgMastery: number;
  learnedThisWeek: number;
}

export interface BrainPayload {
  regions: RegionStats[];
  nodes: NeuronLite[];
  edges: Synapse[];
  stats: BrainStats;
  ai: { enabled: boolean; model: string | null; embeddings: string };
}

export interface NeuronDetail extends Neuron {
  region: Region;
  links: Array<{ edge: Synapse; node: NeuronLite; direction: "out" | "in" }>;
}

export interface Citation {
  index: number;
  id: string;
  title: string;
  regionId: string;
  score: number;
  via: "vector" | "keyword" | "graph";
}

export type AskEvent =
  | { type: "context"; citations: Citation[]; hops: Array<{ from: string; to: string }> }
  | { type: "delta"; text: string }
  | { type: "done"; usedAi: boolean }
  | { type: "error"; message: string };

export interface ReviewCard {
  node: Neuron;
  question: string;
  answer: string;
  style: "ai" | "cloze" | "recall";
}

export interface Gap {
  concept: string;
  reason: string;
  regionId: string | null;
  relatedIds: string[];
  source: "pair" | "mentioned" | "fading" | "ai";
}

export interface WeeklyReport {
  from: string;
  to: string;
  grew: Array<{ id: string; title: string; regionId: string; createdAt: string }>;
  reviewed: Array<{ id: string; title: string; count: number }>;
  faded: Array<{ id: string; title: string; mastery: number }>;
  connections: Array<{ source: string; target: string; type: EdgeType }>;
  regionGrowth: Array<{ regionId: string; name: string; added: number }>;
  streakDays: number;
  markdown: string;
}
