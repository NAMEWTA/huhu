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

test("path removal and rename preserve independent visible-only BM25 scores", () => {
  const resident = new KnowledgeLexicalIndex();
  const visible = new KnowledgeLexicalIndex();
  const initial = {
    id: "a",
    path: "before.md",
    kind: "wiki",
    title: "東灣",
    tags: "港",
    body: "夜間接駁 Backoff delay",
  };
  const renamed = { ...initial, id: "a2", path: "after.md" };
  const second = { ...initial, id: "b", path: "b.md", body: "东湾只有夜间轮渡" };
  try {
    resident.add(initial);
    resident.add(second);
    for (let n = 0; n < 250; n++)
      resident.add({ ...initial, id: "h" + n, path: "private/" + n, body: "东湾 夜间 接驳" });
    for (let n = 0; n < 250; n++) resident.removePath("private/" + n);
    resident.removePath(initial.path);
    resident.removePath(initial.path);
    resident.add(renamed);
    visible.add(second);
    visible.add(renamed);
    for (const query of ["before", "after", "東灣", "东", "夜间", "港", "BACKOFF", "backoff delay unknown", "缺席词"]) {
      expect(resident.search(query, 50)).toEqual(visible.search(query, 50));
    }
    expect(resident.search("before", 5).hits).toEqual([]);
    expect(resident.search("after", 5).hits).toMatchObject([{ id: "a2" }]);
  } finally {
    resident.close();
    visible.close();
  }
});

test("each revision scores once per lane and its root occupies just one slot", () => {
  expect(
    fuseKnowledgeRanks({ exact: ["b", "fork"], fts: ["a", "a", "b", "c"] }, (key) => (key === "fork" ? "a" : key)),
  ).toEqual([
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
