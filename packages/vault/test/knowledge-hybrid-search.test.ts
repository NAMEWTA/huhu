import { createHash } from "node:crypto";
import { cpus, platform, release, totalmem } from "node:os";
import { expect, test } from "vitest";
import { fuseKnowledgeRanks, KnowledgeLexicalIndex, knowledgeTerms } from "../src/index/knowledge-lexical.js";
import { bundledKnowledgeVectorPath, KnowledgeVectorIndex, knowledgeChunks, knowledgeVector, KNOWLEDGE_EXACT_VECTOR_OPERATIONS } from "../src/index/knowledge-vector.js";
import { tokenize } from "../src/index/search.js";
import baseline from "./fixtures/knowledge-bm25-baseline.json";
import { eligibleSources, QUESTIONS, revisionKey, SOURCES } from "./fixtures/knowledge-benchmark.js";

const extension = bundledKnowledgeVectorPath(process.env["HUHU_KNOWLEDGE_VECTOR_RESOURCES"]);
const unit = (a: number, b: number) => knowledgeVector([a, b], 2)!;

test("native KNN and exact fallback rank the allowed revisions before limiting and collapse multiple chunks", () => {
  for (const path of [undefined, extension].filter((path, i) => i === 0 || path)) {
    const index = new KnowledgeVectorIndex(2, path);
    try {
      for (let i = 0; i < 800; i++) {
        index.add({ key: `other-${i}`, offset: 0, vector: unit(1, 0) });
        index.add({ key: "repeat", offset: i, vector: unit(1, 0) });
      }
      index.add({ key: "allowed", offset: 160, vector: unit(0.9, 0.2) });
      const selected = index.search(unit(1, 0), new Set(["repeat", "allowed"]), 2);
      expect(selected).toMatchObject({
        backend: path ? "sqlite-vec" : "exact-cosine",
        hits: [
          { key: "repeat", offset: 0 },
          { key: "allowed", offset: 160 },
        ],
      });
      index.delete((key) => key === "repeat");
      expect(index.search(unit(1, 0), new Set(["repeat", "allowed"]), 2).hits).toEqual([{ key: "allowed", offset: 160 }]);
    } finally {
      index.close();
    }
  }
});

test("bounded exact cosine counts allowed chunks and declines work above its cap", () => {
  const dimension = 1024;
  const vector = knowledgeVector(
    Array.from({ length: dimension }, () => 1),
    dimension,
  )!;
  const index = new KnowledgeVectorIndex(dimension, "/nonexistent/vec0.so");
  const allowed = new Set<string>();
  try {
    for (let i = 0; i <= KNOWLEDGE_EXACT_VECTOR_OPERATIONS / dimension; i++) {
      const key = String(i);
      index.add({ key, offset: 0, vector });
      allowed.add(key);
    }
    expect(index.search(vector, new Set(["365"]), 1)).toMatchObject({ hits: [{ key: "365" }], backend: "exact-cosine", reason: "extension-unavailable" });
    expect(index.search(vector, allowed, 1)).toEqual({ hits: [], backend: "unavailable", reason: "exact-budget" });
    expect(knowledgeVector([0, 0], 2)).toBeUndefined();
    expect(knowledgeVector([1, Infinity], 2)).toBeUndefined();
  } finally {
    index.close();
  }
});

test("RRF uses independent ranks and one slot per root", () => {
  const rrf = fuseKnowledgeRanks(
    {
      fts: [{ key: "a" }, { key: "a" }, { key: "b" }],
      vector: [{ key: "b", offset: 80 }, { key: "fork", offset: 30 }, { key: "c" }],
    },
    (key) => (key === "fork" ? "a" : key),
  );
  expect(rrf).toEqual([
    { key: "b", offset: 80, lanes: ["fts", "vector"] },
    { key: "a", lanes: ["fts"] },
    { key: "c", lanes: ["vector"] },
  ]);
});

const DIMENSION = 384;
const repeats = 12;
const limit = baseline.limit;
const hashFeatures = (text: string) => {
  const values: number[] = Array.from({ length: DIMENSION }, () => 0);
  for (const token of new Set(tokenize(knowledgeTerms(text)))) {
    const hash = createHash("sha256").update(token).digest();
    const bucket = hash.readUInt16LE(0) % DIMENSION;
    values[bucket] = values[bucket]! + (hash[2]! % 2 ? 1 : -1);
  }
  return knowledgeVector(values, DIMENSION);
};

function quantiles(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  return { p50: sorted[Math.ceil(sorted.length * 0.5) - 1], p95: sorted[Math.ceil(sorted.length * 0.95) - 1] };
}

function quality(results: { hits: string[]; expected: string[] }[]) {
  const relevant = results.filter((row) => row.expected.length);
  const dg = (ranks: number[]) => ranks.reduce((sum, rank) => sum + 1 / Math.log2(rank + 1), 0);
  const n = relevant.length;
  let recall = 0;
  let mrr = 0;
  let ndcg = 0;
  for (const { hits, expected } of relevant) {
    const ranks = expected.map((key) => hits.indexOf(key) + 1).filter((rank) => rank > 0);
    recall += ranks.length / expected.length;
    mrr += ranks.length ? 1 / Math.min(...ranks) : 0;
    ndcg += dg(ranks) / dg(expected.slice(0, limit).map((_, index) => index + 1));
  }
  const noAnswer = results.filter((row) => !row.expected.length);
  return { recall: recall / n, mrr: mrr / n, ndcg: ndcg / n, empty: noAnswer.filter(({ hits }) => !hits.length).length, noAnswer: noAnswer.length };
}

test("frozen corpus compares BM25, normalized lexical, vector and RRF under scope interference", () => {
  const runs = [0, 10_000].map((noise) => {
    const vector = new KnowledgeVectorIndex(DIMENSION, extension);
    const initialRss = process.memoryUsage().rss;
    const start = performance.now();
    const precomputed = SOURCES.flatMap((source) =>
      knowledgeChunks(source.body).map(({ text, offset }) => ({
        key: revisionKey(source),
        offset,
        value: hashFeatures(text),
      })),
    );
    const documentEmbeddingMs = performance.now() - start;
    const add = (key: string, value: Float32Array | undefined, offset = 0) => {
      if (value) vector.add({ key, offset, vector: value });
    };
    for (const { key, value, offset } of precomputed) add(key, value, offset);
    const interference = hashFeatures("Orion Q3 gross revenue 2026-11-01. 代理服務");
    for (let i = 0; i < noise; i++) add(`other-scope-${i}`, interference);
    const vectorBuildMs = performance.now() - start - documentEmbeddingMs;
    const vectorBytes = vector.storageBytes;
    const vectorBackend = vector.backend;
    const roots = new Map(SOURCES.map((source) => [revisionKey(source), source.root]));
    const cold: number[] = [];
    const warm: number[] = [];
    const lexicalBuild: number[] = [];
    const queryEmbedding: number[] = [];
    let lexicalBytes = 0;
    const rankings = {
      baseline: [] as { hits: string[]; expected: string[] }[],
      lexical: [] as { hits: string[]; expected: string[] }[],
      vector: [] as { hits: string[]; expected: string[] }[],
      rrf: [] as { hits: string[]; expected: string[] }[],
    };
    try {
      for (const question of QUESTIONS) {
        const buildStarted = performance.now();
        const documents = eligibleSources(question);
        const allowed = new Set(documents.map(revisionKey));
        const lexical = new KnowledgeLexicalIndex();
        try {
          for (const doc of documents) lexical.add({ ...doc, id: revisionKey(doc), tags: "", kind: doc.format });
          lexicalBuild.push(performance.now() - buildStarted);
          lexicalBytes = Math.max(lexical.storageBytes, lexicalBytes);
          const modelStarted = performance.now();
          const query = hashFeatures(question.query);
          queryEmbedding.push(performance.now() - modelStarted);
          const search = () => {
            const fts = lexical.search(question.query, limit).hits.map(({ id }) => ({ key: id! }));
            const knn = query ? vector.search(query, allowed, limit).hits : [];
            const rrf = fuseKnowledgeRanks({ fts, vector: knn }, (key) => roots.get(key) ?? key).slice(0, limit);
            return { lexical: fts, vector: knn, rrf };
          };
          const first = performance.now();
          const found = search();
          cold.push(performance.now() - first);
          for (let i = 0; i < repeats; i++) {
            const before = performance.now();
            search();
            warm.push(performance.now() - before);
          }
          rankings.baseline.push({ hits: baseline.rankedRefs[question.id as keyof typeof baseline.rankedRefs], expected: question.expected });
          for (const lane of ["lexical", "vector", "rrf"] as const) {
            const hits = found[lane].map(({ key }) => key);
            expect(hits.every((key) => allowed.has(key))).toBe(true);
            rankings[lane].push({ hits, expected: question.expected });
          }
        } finally {
          lexical.close();
        }
      }
    } finally {
      vector.close();
    }

    expect(rankings.lexical[QUESTIONS.findIndex(({ id }) => id === "simplified")]!.hits).toEqual(expect.arrayContaining(["src-routing01@r1", "src-routing02@r1"]));
    expect(rankings.lexical[QUESTIONS.findIndex(({ id }) => id === "traditional")]!.hits).toEqual(expect.arrayContaining(["src-routing01@r1", "src-routing02@r1"]));
    return {
      noise,
      vectorBackend,
      vectorBytes,
      lexicalBytes,
      documentEmbeddingMs,
      vectorBuildMs,
      lexicalBuildMs: quantiles(lexicalBuild),
      coldQueryMs: quantiles(cold),
      warmQueryMs: quantiles(warm),
      queryEmbeddingMs: quantiles(queryEmbedding),
      initialRss,
      finalRss: process.memoryUsage().rss,
      peakRssKiB: process.resourceUsage().maxRSS,
      scores: Object.fromEntries(Object.entries(rankings).map(([lane, rows]) => [lane, quality(rows)])),
      rankings,
    };
  });
  expect(runs[1]?.rankings).toEqual(runs[0]?.rankings);
  console.log(
    JSON.stringify({
      machine: { os: platform(), kernel: release(), cpu: cpus()[0]?.model, logicalCpus: cpus().length, memoryBytes: totalmem(), node: process.version },
      limit,
      repeats,
      model: "deterministic signed token-hash fixture",
      dimensions: DIMENSION,
      runs,
    }),
  );
}, 20_000);
