import { createHash } from "node:crypto";
import { cpus, platform, release, totalmem } from "node:os";
import { describe, expect, test } from "vitest";
import { SearchIndex } from "../src/index/search.js";
import {
  ANSWER_PROTOCOL,
  eligibleSources,
  QUESTIONS,
  revisionKey,
  SOURCES,
  type Question,
} from "./fixtures/knowledge-benchmark.js";
import baseline from "./fixtures/knowledge-bm25-baseline.json";

const LIMIT = baseline.limit;
const REPEATS = 30;
const percentile = (samples: readonly number[], fraction: number) =>
  [...samples].sort((a, b) => a - b)[Math.ceil(samples.length * fraction) - 1];

function openBaseline(question: Question, distractors: number) {
  const documents = eligibleSources(question);
  const index = new SearchIndex();
  let inputBytes = 0;
  for (const source of documents) {
    index.upsert({ ...source, id: revisionKey(source), kind: source.format, tags: "" });
    inputBytes += Buffer.byteLength(source.body);
  }
  for (let i = 0; i < distractors; i++) {
    const body = `Synthetic notes on maintenance task ${i}. 服务巡检与注释。`;
    index.upsert({ path: `noise/n${i}.md`, kind: "markdown", title: `Maintenance ${i}`, body, tags: "" });
    inputBytes += Buffer.byteLength(body);
  }
  return { index, inputBytes };
}

describe("frozen knowledge BM25 baseline", () => {
  test("freezes answers, reference sets, and original FTS5 rankings at small and expanded scale", () => {
    expect(new Set(SOURCES.map(revisionKey)).size).toBe(SOURCES.length);
    const fixturesDigest = createHash("sha256")
      .update(JSON.stringify({ SOURCES, QUESTIONS, ANSWER_PROTOCOL }))
      .digest("hex");
    expect(fixturesDigest).toBe(baseline.fixturesDigest);
    const runs = [0, 10_000].map((distractors) => {
      const cold: number[] = [];
      const warm: number[] = [];
      const indexing: number[] = [];
      const rssStart = process.memoryUsage().rss;
      let inputBytes = 0;
      let documents = 0;
      let indexBytes = 0;
      const results = QUESTIONS.map((question) => {
        const allowed = eligibleSources(question);
        const desired = question.expected;
        expect(desired.every((key) => allowed.some((source) => revisionKey(source) === key))).toBe(true);
        const indexingStart = performance.now();
        const { index, inputBytes: bytes } = openBaseline(question, distractors);
        indexing.push(performance.now() - indexingStart);
        inputBytes = Math.max(inputBytes, bytes);
        documents = Math.max(documents, index.size);
        try {
          const start = performance.now();
          const hits = index.query(question.query, { limit: LIMIT });
          cold.push(performance.now() - start);
          for (let i = 0; i < REPEATS; i++) {
            const started = performance.now();
            index.query(question.query, { limit: LIMIT });
            warm.push(performance.now() - started);
          }
          indexBytes = Math.max(indexBytes, index.storageBytes);

          const placed = hits.map(({ id }) => id);
          expect(placed.some((id) => id !== undefined && question.forbidden?.includes(id))).toBe(false);
          const ranks = desired.map((id) => placed.indexOf(id) + 1).filter((rank) => rank > 0);
          const dcg = (values: number[]) => values.reduce((sum, rank) => sum + 1 / Math.log2(rank + 1), 0);
          return {
            id: question.id,
            expected: desired,
            hits: hits.map(({ id, path, score }) => ({ ref: id ?? path, score })),
            recall: desired.length ? ranks.length / desired.length : null,
            reciprocalRank: desired.length ? (ranks.length ? 1 / Math.min(...ranks) : 0) : null,
            ndcg: desired.length ? dcg(ranks) / dcg(desired.slice(0, LIMIT).map((_, i) => i + 1)) : null,
          };
        } finally {
          index.close();
        }
      });
      const average = (metric: "recall" | "reciprocalRank" | "ndcg") => {
        const values = results.flatMap((row) => (row[metric] === null ? [] : [row[metric]]));
        return values.reduce((sum, value) => sum + value, 0) / values.length;
      };
      expect(Object.fromEntries(results.map(({ id, hits }) => [id, hits.map(({ ref }) => ref)]))).toEqual(
        baseline.rankedRefs,
      );
      const ms = (samples: number[]) => ({ p50: percentile(samples, 0.5), p95: percentile(samples, 0.95) });
      return {
        documents,
        distractors,
        inputBytes,
        indexBytes,
        corpus: "authority-filtered synthetic inputs",
        indexingMs: ms(indexing),
        coldQueryMs: ms(cold),
        warmQueryMs: ms(warm),
        rssStart,
        rssEnd: process.memoryUsage().rss,
        processPeakRssKiB: process.resourceUsage().maxRSS,
        recallAt5: average("recall"),
        mrrAt5: average("reciprocalRank"),
        ndcgAt5: average("ndcg"),
        results,
      };
    });
    expect(runs.map(({ results }) => results.length)).toEqual([20, 20]);
    expect(runs[0]?.indexBytes).toBeGreaterThan(0);
    expect(runs[1]?.indexBytes).toBeGreaterThan(runs[0]!.indexBytes);
    console.log(
      JSON.stringify({
        fixturesDigest,
        model: ANSWER_PROTOCOL.model,
        machine: {
          os: platform(),
          kernel: release(),
          cpu: cpus()[0]?.model,
          logicalCpus: cpus().length,
          memoryBytes: totalmem(),
          node: process.version,
        },
        limit: LIMIT,
        repeats: REPEATS,
        runs,
      }),
    );
  }, 20_000);
});
