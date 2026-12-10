/**
 * Mastery drives the glow of each neuron:
 *
 *   mastery = w1·confidence + w2·e^(−days_since_review / stability) + w3·log(1+reviews)/log(1+R)
 *
 * stability grows with the spaced-repetition interval, so well-reviewed
 * knowledge fades slowly and fresh knowledge fades fast.
 */
export const MASTERY_WEIGHTS = { confidence: 0.35, recency: 0.45, reviews: 0.2 } as const;
export const REVIEW_SATURATION = 8;
export const FADING_THRESHOLD = 0.35;
export const DAY_MS = 86_400_000;

export interface MasteryInput {
  confidence: number;
  reviewCount: number;
  intervalDays: number;
  lastReviewedAt: string | Date | null;
  createdAt: string | Date;
}

export function stabilityDays(intervalDays: number): number {
  return Math.max(4, intervalDays * 1.6);
}

export function daysSince(date: string | Date | null, now = Date.now()): number {
  if (!date) return 0;
  return Math.max(0, (now - new Date(date).getTime()) / DAY_MS);
}

export function mastery(n: MasteryInput, now = Date.now()): number {
  const days = daysSince(n.lastReviewedAt ?? n.createdAt, now);
  const recency = Math.exp(-days / stabilityDays(n.intervalDays));
  const reviews = Math.min(1, Math.log1p(n.reviewCount) / Math.log1p(REVIEW_SATURATION));
  const conf = Math.min(1, Math.max(0, n.confidence));
  const m = MASTERY_WEIGHTS.confidence * conf + MASTERY_WEIGHTS.recency * recency + MASTERY_WEIGHTS.reviews * reviews;
  return Math.round(Math.min(1, Math.max(0, m)) * 1000) / 1000;
}

export type Grade = 1 | 2 | 3 | 4 | 5; // again, hard-, hard, good, easy

export interface Schedule {
  ease: number;
  intervalDays: number;
  reviewCount: number;
  confidence: number;
  nextReviewAt: Date;
  lastReviewedAt: Date;
}

/**
 * SM-2 style scheduler. Grade < 3 resets the interval; the ease factor adapts.
 * Confidence moves toward the grade so mastery reflects how the review went.
 */
export function schedule(
  prev: { ease: number; intervalDays: number; reviewCount: number; confidence: number },
  grade: Grade,
  now = new Date(),
): Schedule {
  const q = grade;
  let ease = prev.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  ease = Math.max(1.3, Math.min(3.0, ease));
  let interval: number;
  if (q < 3) interval = 1;
  else if (prev.reviewCount === 0 || prev.intervalDays < 1) interval = q === 5 ? 4 : q === 4 ? 2 : 1;
  else interval = Math.round(prev.intervalDays * (q === 3 ? 1.2 : q === 5 ? ease * 1.3 : ease) * 10) / 10;
  interval = Math.min(365, Math.max(1, interval));
  const target = (q - 1) / 4; // 0..1
  const confidence = Math.round((prev.confidence * 0.5 + target * 0.5) * 1000) / 1000;
  return {
    ease: Math.round(ease * 100) / 100,
    intervalDays: interval,
    reviewCount: prev.reviewCount + 1,
    confidence,
    lastReviewedAt: now,
    nextReviewAt: new Date(now.getTime() + interval * DAY_MS),
  };
}

export function isFading(m: number): boolean {
  return m < FADING_THRESHOLD;
}
