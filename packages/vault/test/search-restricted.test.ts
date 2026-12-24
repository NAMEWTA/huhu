import { expect, test } from "vitest";
import { SearchIndex, type SearchDoc, type SearchHit } from "../src/index.js";

// 固定等长文档，插入次序与路径排序不同。每个查询词在正文恰好出现一次，
// 因此 BM25 的长度和词频因子都为 1。期望不调用分词器、FTS 或授权回调。
const docs: SearchDoc[] = Array.from({ length: 100 }, (_, i) => ({
  path: `area/n${99 - i}.md`,
  title: `Title${i}`,
  kind: i % 3 === 0 ? "task" : "note",
  ...(i % 3 === 0 && { id: `task-example${i}` }),
  body: `common project 知识库 marker${String(i).padStart(3, "0")}`,
  tags: "sample",
}));

function hit({ path, title, kind, id }: SearchDoc, score: number): SearchHit {
  return { path, title, kind, ...(id && { id }), score };
}

test.each([0, 1, 10, 50, 100])("可见 %i%%，按可见语料计算词频、前缀交集和同分截断", (count) => {
  const index = new SearchIndex();
  const visible = docs.slice(0, count);
  const paths = new Set(visible.map((doc) => doc.path));
  const allow = (path: string) => paths.has(path);
  try {
    for (const doc of docs) index.upsert(doc);
    for (const [term, terms] of [
      ["COMMON", 1],
      ["知识库", 2],
      ["proj 知识", 2],
    ] as const) {
      for (const kind of [undefined, "task", "note"]) {
        const matches = visible.filter((doc) => !kind || doc.kind === kind);
        for (const limit of [1, 5, 101]) {
          const rows = index.query(term, { allow, ...(kind && { kind }), limit });
          expect(rows).toStrictEqual(matches.slice(0, limit).map((doc) => hit(doc, terms * 1e-6)));
        }
      }
    }
    expect(index.query("absent", { allow })).toStrictEqual([]);
    expect(index.query("proj absent", { allow })).toStrictEqual([]);
    const rare = index.query("marker000", { allow });
    expect(rare).toHaveLength(count ? 1 : 0);
    if (count) {
      const score = Math.max(1e-6, Math.log((count - 0.5) / 1.5));
      expect(rare[0]!.score).toBeCloseTo(score, 12);
      expect(rare[0]).toStrictEqual(hit(visible[0]!, rare[0]!.score));
      const mixed = index.query("知识 marker000", { allow });
      expect(mixed.map((row) => row.path)).toEqual([visible[0]!.path]);
      expect(mixed[0]!.score).toBeCloseTo(score + 1e-6, 12);
    }
  } finally {
    index.close();
  }
});

test("全库前五均隐藏，更新隐藏词频不改可见分数，改名、删除、重插和撤权重排", () => {
  const index = new SearchIndex();
  const allowed = new Map(docs.slice(0, 10).map((doc) => [doc.path, doc]));
  const hidden = docs.slice(10).map((doc) => ({ ...doc, title: "common marker000", tags: "common marker000" }));
  const search = () => index.query("common", { allow: (path) => allowed.has(path), limit: 5 });
  const compare = () => {
    // 不复用待测索引的删除或排序结果。每个检查点只用剩余文档重建。
    const reference = new SearchIndex();
    try {
      for (const doc of allowed.values()) reference.upsert(doc);
      for (const query of ["common", "marker000", "project", "changed"]) {
        const actual = index.query(query, { allow: (path) => allowed.has(path), limit: 5 });
        expect(actual).toStrictEqual(reference.query(query, { limit: 5 }));
      }
    } finally {
      reference.close();
    }
  };
  try {
    for (const doc of [...hidden, ...allowed.values()]) index.upsert(doc);
    expect(index.query("common", { limit: 5 }).map((row) => row.path)).toStrictEqual(
      hidden.slice(0, 5).map((doc) => doc.path),
    );
    compare();
    const first = search();
    expect(first.map((row) => row.path)).toStrictEqual(docs.slice(0, 5).map((doc) => doc.path));
    for (const doc of hidden) index.upsert({ ...doc, title: "other", body: "outside the visible corpus", tags: "" });
    expect(search()).toStrictEqual(first);
    compare();

    const original = docs[0]!;
    const renamed = { ...original, path: "area/renamed.md" };
    allowed.delete(original.path);
    index.removePath(original.path);
    allowed.set(renamed.path, renamed);
    index.upsert(renamed);
    compare();
    expect(search().map((row) => row.path)).toStrictEqual(docs.slice(1, 6).map((doc) => doc.path));
    allowed.delete(renamed.path);
    index.removePath(renamed.path);
    compare();
    allowed.set(original.path, original);
    index.upsert(original);
    compare();
    const changed = { ...original, body: original.body.replace("project", "changed") };
    allowed.set(changed.path, changed);
    index.upsert(changed);
    compare();
    allowed.delete(docs[1]!.path);
    compare();
    expect(search()[0]!.path).toBe(docs[2]!.path);
  } finally {
    index.close();
  }
});

test.each([0, 1, 10, 50, 100])("异长文档可见 %i%% 与纯净 FTS5 逐项相等，缩权后旧分区清空", (percent) => {
  const index = new SearchIndex();
  const visible = new SearchIndex();
  const paths = new Set<string>();
  const allow = (path: string) => paths.has(path);
  try {
    for (const [i, row] of docs.entries()) {
      const item = {
        ...row,
        body: row.body + " " + Array.from({ length: i % 7 }, (_, j) => "term" + j).join(" "),
        title: i % 5 === 0 ? "common project" : row.title,
        tags: i % 4 === 0 ? "common" : row.tags,
      };
      index.upsert(item);
      if ((i * 37) % 100 < percent) {
        paths.add(item.path);
        visible.upsert(item);
      }
    }
    const context = { allow, scopeKey: "reader", policyStamp: "p1" };
    for (const term of ["common", "term3", "知识 proj", "marker00", "project common"]) {
      for (const limit of [1, 8, 101]) {
        for (const options of [{ limit }, { limit, kind: "task" }]) {
          const expected = visible.query(term, options);
          expect(index.query(term, { ...options, ...context })).toStrictEqual(expected);
          expect(index.query(term, { ...options, allow })).toStrictEqual(expected);
          expect(index.query(term, { ...options, allow })).toStrictEqual(expected);
        }
      }
    }
    index.query("common", context);
    paths.clear();
    expect(index.query("common", context)).toEqual([]);
    expect(index.query("common", { ...context, allow: (p) => p === docs[42]!.path })).toMatchObject([
      { path: docs[42]!.path },
    ]);
    index.invalidateVisibility();
    expect(index.query("common", { ...context, policyStamp: "p2" })).toEqual([]);
    index.clear();
    expect(index.query("common", { allow: () => true })).toEqual([]);
  } finally {
    index.close();
    visible.close();
  }
});
