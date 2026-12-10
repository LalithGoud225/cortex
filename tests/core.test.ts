import { describe, expect, it } from "vitest";
import { cosine, localEmbed } from "@/lib/embeddings";
import { FADING_THRESHOLD, mastery, schedule } from "@/lib/mastery";
import { cloze, deriveTitle, keywords, tokenize } from "@/lib/text";
import { htmlToText } from "@/lib/ingest";
import { guessKind } from "@/lib/ai/heuristic";

describe("text", () => {
  it("derives a title from a TIL note", () => {
    expect(deriveTitle("Today I learned that DynamoDB GSIs are eventually consistent. More text.")).toBe(
      "DynamoDB GSIs are eventually consistent",
    );
  });
  it("extracts acronyms and phrases as keywords", () => {
    const k = keywords("AOSS migrations need reindexing. The AOSS collection uses OCU capacity. OCU billing matters.");
    expect(k).toContain("AOSS");
    expect(k).toContain("OCU");
  });
  it("stems plurals", () => {
    expect(tokenize("indexes migrations")).toEqual(["index", "migration"]);
  });
  it("builds a cloze", () => {
    expect(cloze("A GSI is eventually consistent.", ["GSI"])).toEqual({ question: "A _____ is eventually consistent.", answer: "GSI" });
  });
});

describe("local embeddings", () => {
  it("are normalised and put related text closer than unrelated text", () => {
    const a = localEmbed("DynamoDB global secondary index eventually consistent");
    const b = localEmbed("GSI in DynamoDB: secondary indexes are eventually consistent");
    const c = localEmbed("Roundabout rules when driving: give way to the right");
    expect(Math.abs(cosine(a, a) - 1)).toBeLessThan(1e-6);
    expect(cosine(a, b)).toBeGreaterThan(cosine(a, c) + 0.2);
  });
});

describe("mastery & scheduling", () => {
  const now = Date.parse("2026-06-01T00:00:00Z");
  it("decays with time since review", () => {
    const base = { confidence: 0.7, reviewCount: 3, intervalDays: 6 };
    const fresh = mastery({ ...base, lastReviewedAt: new Date(now).toISOString(), createdAt: "2026-01-01" }, now);
    const old = mastery({ ...base, lastReviewedAt: new Date(now - 60 * 86_400_000).toISOString(), createdAt: "2026-01-01" }, now);
    expect(fresh).toBeGreaterThan(0.7);
    expect(old).toBeLessThan(FADING_THRESHOLD + 0.15);
  });
  it("grows intervals on good recalls and resets on failure", () => {
    let s = schedule({ ease: 2.5, intervalDays: 0, reviewCount: 0, confidence: 0.5 }, 4);
    expect(s.intervalDays).toBe(2);
    s = schedule(s, 4);
    expect(s.intervalDays).toBeGreaterThan(4);
    const failed = schedule(s, 1);
    expect(failed.intervalDays).toBe(1);
    expect(failed.ease).toBeLessThan(s.ease);
  });
});

describe("ingest", () => {
  it("extracts readable text from HTML", () => {
    const r = htmlToText(`<html><head><title>T &amp; S</title><meta name="description" content="desc"></head>
      <body><nav>menu</nav><article><h1>Hello</h1><p>World is <b>big</b>.</p><script>x()</script></article></body></html>`);
    expect(r.title).toBe("T & S");
    expect(r.description).toBe("desc");
    expect(r.text).toContain("# Hello");
    expect(r.text).toContain("World is big .");
    expect(r.text).not.toContain("menu");
    expect(r.text).not.toContain("x()");
  });
  it("guesses kinds", () => {
    expect(guessKind("Fixed the NPE: root cause was a null header", "text")).toBe("fix");
    expect(guessKind("TIL: something", "text")).toBe("lesson");
    expect(guessKind("anything", "url")).toBe("article");
  });
});

describe("text edge cases", () => {
  it("keeps underscores in identifiers and cuts long titles at a clause", async () => {
    const { stripMarkdown } = await import("@/lib/text");
    expect(stripMarkdown("Avoid `_cluster/settings` and **bold** _emph_ snake_case")).toBe("Avoid _cluster/settings and bold emph snake_case");
    expect(deriveTitle("TIL: Kafka consumer lag is the difference between the latest offset and the committed offset, so alarm on growth.")).toBe(
      "Kafka consumer lag",
    );
  });
});
