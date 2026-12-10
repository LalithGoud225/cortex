import { backfillEmbeddings } from "./enrich";
import { DAY_MS, schedule } from "./mastery";
import * as repo from "./repo";
import { SEED_EDGES, SEED_NEURONS, SEED_REGIONS, SEED_SUGGESTED } from "./seed-data";
import { keywords } from "./text";

/** Create the starting regions (empty brain). */
export async function ensureRegions(): Promise<void> {
  if ((await repo.countRegions()) > 0) return;
  for (const r of SEED_REGIONS) {
    await repo.createRegion({ id: r.id, name: r.name, description: r.description, keywords: [...r.keywords] });
  }
}

/** Fill the brain with the demo knowledge graph. Idempotent per neuron title. */
export async function seedDemo(): Promise<{ neurons: number; synapses: number }> {
  await ensureRegions();
  const now = Date.now();
  const ids = new Map<string, string>();
  let created = 0;
  for (const s of SEED_NEURONS) {
    const existing = await repo.findByTitle(s.title);
    if (existing) {
      ids.set(s.key, existing.id);
      continue;
    }
    const createdAt = new Date(now - s.age * DAY_MS - Math.floor(Math.random() * 6) * 3_600_000).toISOString();
    const n = await repo.createNeuron({
      regionId: s.region,
      title: s.title,
      summary: s.summary,
      body: s.body,
      kind: s.kind,
      tags: s.tags,
      concepts: keywords(`${s.title}\n${s.summary}\n${s.body}`, 6),
      sourceType: s.source ? "url" : "text",
      sourceUrl: s.source ?? null,
      confidence: s.memory[2],
      createdAt,
    });
    ids.set(s.key, n.id);
    created++;

    // Replay a plausible review history so mastery, glow and fading look real.
    // Recency is compressed a little so a fresh demo brain is mostly lit, with a believable fading tail.
    const [rawCount, rawLastAgo] = s.memory;
    const count = rawCount > 0 ? rawCount + 2 : 0;
    const lastAgo = rawLastAgo == null ? null : Math.round(rawLastAgo * 0.55);
    let state = { ease: 2.5, intervalDays: 0, reviewCount: 0, confidence: s.memory[2] };
    let last: Date | null = null;
    let next = new Date(new Date(createdAt).getTime() + DAY_MS);
    if (count > 0 && lastAgo != null) {
      const span = s.age - lastAgo;
      for (let i = 0; i < count; i++) {
        const at = new Date(now - (s.age - (span * (i + 1)) / count) * DAY_MS);
        const sch = schedule(state, s.memory[2] > 0.7 ? 5 : s.memory[2] > 0.5 ? 4 : 3, at);
        state = { ease: sch.ease, intervalDays: sch.intervalDays, reviewCount: sch.reviewCount, confidence: s.memory[2] };
        last = at;
        next = sch.nextReviewAt;
        await repo.rawQuery(`INSERT INTO reviews (id, node_id, grade, mastery_before, mastery_after, reviewed_at) VALUES (gen_random_uuid()::text, $1, 4, 0.5, 0.6, $2)`, [n.id, at.toISOString()]);
      }
    }
    await repo.rawQuery(
      `UPDATE nodes SET ease=$2, interval_days=$3, review_count=$4, last_reviewed_at=$5, next_review_at=$6, updated_at=$7 WHERE id=$1`,
      [n.id, state.ease, state.intervalDays, state.reviewCount, last?.toISOString() ?? null, next.toISOString(), createdAt],
    );
    await repo.rawQuery(`UPDATE events SET created_at=$2 WHERE node_id=$1 AND type='node.created'`, [n.id, createdAt]);
  }

  let synapses = 0;
  for (const [a, b, type, weight] of SEED_EDGES) {
    const sa = ids.get(a), sb = ids.get(b);
    if (!sa || !sb) continue;
    const later = SEED_NEURONS.find((x) => x.key === a)!.age < SEED_NEURONS.find((x) => x.key === b)!.age ? a : b;
    const at = new Date(now - SEED_NEURONS.find((x) => x.key === later)!.age * DAY_MS + 3_600_000).toISOString();
    await repo.createEdge({ sourceId: sa, targetId: sb, type, weight: weight ?? 1, createdAt: at }).catch(() => undefined);
    synapses++;
  }
  for (const [a, b, type, reason] of SEED_SUGGESTED) {
    const sa = ids.get(a), sb = ids.get(b);
    if (sa && sb) await repo.createEdge({ sourceId: sa, targetId: sb, type, status: "suggested", reason, weight: 0.6 }).catch(() => undefined);
  }
  await repo.rawQuery(`UPDATE events SET created_at = (SELECT created_at FROM edges WHERE edges.id = events.data->>'edgeId') WHERE type='edge.created' AND data ? 'edgeId'`);
  await backfillEmbeddings();
  await repo.setSetting("demo-seeded", true);
  return { neurons: created, synapses };
}

/** Remove every neuron (keeps regions). */
export async function clearBrain(): Promise<void> {
  await repo.rawQuery(`DELETE FROM edges`);
  await repo.rawQuery(`DELETE FROM reviews`);
  await repo.rawQuery(`DELETE FROM nodes`);
  await repo.rawQuery(`DELETE FROM events`);
  await repo.setSetting("demo-seeded", false);
}
