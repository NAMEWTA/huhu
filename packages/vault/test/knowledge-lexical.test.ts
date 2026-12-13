import { expect, test } from "vitest";
import { fuseKnowledgeRanks, KnowledgeLexicalIndex } from "../src/index/knowledge-lexical.js";
import baseline from "./fixtures/knowledge-bm25-baseline.json";
import { eligibleSources, QUESTIONS, revisionKey } from "./fixtures/knowledge-benchmark.js";

test.each(QUESTIONS)("local search over eligible revisions · $id", (question) => {
  const documents = eligibleSources(question);
  const roots = new Map(documents.map((doc) => [revisionKey(doc), doc.root]));
  const index = new KnowledgeLexicalIndex();
  try {
    for (const doc of documents) index.add({ ...doc, id: revisionKey(doc), tags: "", kind: doc.format });
    expect(index.storageBytes).toBeGreaterThan(0);
    const result = index.search(question.query, baseline.limit);
    const fts = result.hits.map(({ id }) => id!);
    const exact = documents.filter(({ path }) => path === question.query).map(revisionKey);
    const matches = fuseKnowledgeRanks({ exact, fts }, (key) => roots.get(key)!);
    const found = matches.map(({ key }) => key);
    expect(fts.every((key) => roots.has(key) && !question.forbidden?.includes(key))).toBe(true);
    expect(new Set(found.map((key) => roots.get(key))).size).toBe(found.length);
    if (question.id === "long-fork") {
      expect(fts).toHaveLength(2);
      expect(found.map((key) => roots.get(key))).toEqual(["session01"]);
    } else if (!question.expected.length) {
      expect(found).toEqual([]);
    } else {
      expect(found).toEqual(expect.arrayContaining(question.expected));
    }
    if (question.id === "path") expect(matches).toEqual([{ key: "src-request01@r1", lanes: ["exact", "fts"] }]);
    expect(index.search(question.query, baseline.limit)).toEqual(result);
  } finally {
    index.close();
  }
});

test("each revision scores once per lane and its root occupies just one slot", () => {
  expect(fuseKnowledgeRanks({ exact: ["b", "fork"], fts: ["a", "a", "b", "c"] }, (key) => (key === "fork" ? "a" : key))).toEqual([
    { key: "b", lanes: ["exact", "fts"] },
    { key: "fork", lanes: ["exact"] },
    { key: "c", lanes: ["fts"] },
  ]);
});

test("a relaxed match needs two terms and a replacement drops the old revision", () => {
  const index = new KnowledgeLexicalIndex();
  const doc = { path: "plan.md", kind: "markdown", title: "Plan", tags: "" };
  try {
    index.add({ ...doc, id: "r1", body: "服務搬遷 海港" });
    expect(index.search("服务 海港 missing", 1)).toMatchObject({ relaxed: true, hits: [{ id: "r1" }] });
    expect(index.search("服务 missing absent", 1).hits).toEqual([]);
    index.add({ ...doc, id: "r2", body: "New location" });
    expect(index.search("服务", 1).hits).toEqual([]);
    expect(index.search("location", 1)).toMatchObject({ relaxed: false, hits: [{ id: "r2" }] });
  } finally {
    index.close();
  }
});
