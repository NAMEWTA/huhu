import { DatabaseSync } from "node:sqlite";
import { expect, test, vi } from "vitest";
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

test("只复用实际FTS连接的两种排序语句，所有查询重新检查整个集合且缩权重建语句", () => {
  const index = new SearchIndex();
  const partial = docs.slice(0, 10);
  const reduced = partial.slice(1);
  const pure = (items: SearchDoc[]) => {
    const reference = new SearchIndex();
    try {
      for (const item of items) reference.upsert(item);
      return {
        all: reference.query("common", { limit: 5 }),
        notes: reference.query("project", { kind: "note", limit: 3 }),
        tasks: reference.query("知识库", { kind: "task", limit: 2 }),
        missing: reference.query("absent"),
      };
    } finally {
      reference.close();
    }
  };
  const fullExpected = pure(docs);
  const partialExpected = pure(partial);
  const reducedExpected = pure(reduced);
  const changed = { ...reduced[0]!, title: "新的标题", body: "changed 唯一新内容" };
  const changedExpected = pure([changed, ...reduced.slice(1)]);
  const prepare = vi.spyOn(DatabaseSync.prototype, "prepare");
  const rankingCount = () => prepare.mock.calls.filter(([sql]) => sql.includes("bm25(docs")).length;
  const allPaths = docs.map(({ path }) => path);
  let allowed = new Set(partial.map(({ path }) => path));
  const visits: string[] = [];
  const allow = (path: string) => {
    visits.push(path);
    return allowed.has(path);
  };
  const run = (term: string, expected: SearchHit[], options = {}, restricted = true) => {
    visits.length = 0;
    expect(
      index.query(term, { ...(restricted && { allow, scopeKey: "reader", policyStamp: "one" }), ...options }),
    ).toStrictEqual(expected);
    expect(visits).toStrictEqual(restricted ? allPaths : []);
  };
  try {
    for (const doc of docs) index.upsert(doc);
    for (let i = 0; i < 2; i++) {
      run("common", fullExpected.all, { limit: 5 }, false);
      run("project", fullExpected.notes, { kind: "note", limit: 3 }, false);
      run("知识库", fullExpected.tasks, { kind: "task", limit: 2 }, false);
      run("absent", fullExpected.missing, {}, false);
    }
    expect(rankingCount()).toBe(2);
    for (let i = 0; i < 2; i++) {
      run("common", partialExpected.all, { limit: 5 });
      run("project", partialExpected.notes, { kind: "note", limit: 3 });
      run("知识库", partialExpected.tasks, { kind: "task", limit: 2 });
      run("absent", partialExpected.missing);
    }
    expect(rankingCount()).toBe(4);

    // The current visible set changes while the context and query remain the same.
    allowed = new Set(reduced.map(({ path }) => path));
    run("common", reducedExpected.all, { limit: 5 });
    run("project", reducedExpected.notes, { kind: "note", limit: 3 });
    expect(rankingCount()).toBe(6);

    // A real write invalidates the previous partition. The main connection's
    // statements still execute against its current table; the new partition
    // compiles only its own statement shapes.
    index.upsert(changed);
    // Re-insertion retains rowid for same-score order, but Map iteration moves
    // the changed path to the end. Every current row must still be checked.
    const position = allPaths.indexOf(changed.path);
    allPaths.splice(position, 1);
    allPaths.push(changed.path);
    run("common", changedExpected.all, { limit: 5 });
    run("project", changedExpected.notes, { kind: "note", limit: 3 });
    expect(rankingCount()).toBe(8);

    allowed.clear();
    run("common", []);
    expect(rankingCount()).toBe(8);
    allowed = new Set(allPaths);
    run("absent", []);
    expect(rankingCount()).toBe(8);
  } finally {
    index.close();
    prepare.mockRestore();
  }
});

test("复用分区时仍逐项核对非命中行，缩短、延长和同数替换均按本次语料重新评分", () => {
  const index = new SearchIndex();
  const sample = docs.slice(0, 6).map((doc, i) => ({
    ...doc,
    body: doc.body + " " + Array.from({ length: i * 4 }, (_, j) => "padding" + j).join(" "),
  }));
  const all = sample.map((doc) => doc.path);
  const query = (rows: number[], reenter?: () => void) => {
    const reference = new SearchIndex();
    const allowed = new Set(rows.map((i) => sample[i]!.path));
    const visits: string[] = [];
    try {
      for (const i of rows) reference.upsert(sample[i]!);
      const result = index.query("marker000", {
        scopeKey: "reader",
        policyStamp: "same",
        limit: 1,
        allow(path) {
          visits.push(path);
          if (visits.length === all.length) reenter?.();
          return allowed.has(path);
        },
      });
      expect(visits).toEqual(all);
      expect(result).toStrictEqual(reference.query("marker000", { limit: 1 }));
      return result;
    } finally {
      reference.close();
    }
  };
  try {
    for (const doc of sample) index.upsert(doc);
    query([0, 1, 2, 3, 4, 5]);
    query([0, 1, 2, 4]);
    const first = query([0, 1, 2, 4]);
    expect(query([0, 1, 2, 5])).not.toEqual(first);
    query([0, 1, 2]);
    query([0, 1, 2, 5]);
    // The last callback closes the original connection while the outer
    // selection still has exactly the original sequence of visible rowids.
    query([0, 1, 2, 5], () => query([1, 2, 3, 4]));
    query([0, 1, 2, 3, 4, 5]);
    query([0, 1, 2]);
    query([]);
  } finally {
    index.close();
  }
});

test("只裁剪明确拒绝的规范父组，维护插入删除恢复及原全局行顺序，其余路径仍逐项检查", () => {
  const index = new SearchIndex();
  const sample = [
    { ...docs[0]!, path: "A/one.md" },
    { ...docs[1]!, path: "B/two.md" },
    { ...docs[2]!, path: "A/three.md" },
    { ...docs[3]!, path: "B/four.md" },
    { ...docs[4]!, path: "根/文件.md" },
    // The original generic SearchIndex accepts this input. It is deliberately
    // not a canonical Vault path, so it must not enter any shortcut group.
    { ...docs[5]!, path: "B/./other.md" },
  ];
  const observed: string[] = [];
  const groups: string[] = [];
  const denied = new Set(["B"]);
  const options = {
    allow: (relative: string) => {
      observed.push(relative);
      return !relative.startsWith("B/");
    },
    denyParent: (parent: string) => {
      groups.push(parent);
      return denied.has(parent);
    },
  };
  const verify = (live: SearchDoc[], expectedVisits: string[]) => {
    groups.length = 0;
    observed.length = 0;
    const actual = index.query("common", options);
    expect(observed).toEqual(expectedVisits);
    const reference = new SearchIndex();
    try {
      for (const doc of live.filter(({ path }) => !path.startsWith("B/"))) reference.upsert(doc);
      expect(actual).toStrictEqual(reference.query("common"));
    } finally {
      reference.close();
    }
  };
  try {
    for (const doc of sample) index.upsert(doc);
    verify(sample, [sample[0]!.path, sample[2]!.path, sample[4]!.path, sample[5]!.path]);
    expect(groups).toEqual(["A", "B", "根"]);
    // Repeated normal replacement retains the same rowid and group membership.
    // A duplicate count could incorrectly classify the whole corpus as denied.
    for (let i = 0; i < 4; i++) index.upsert(sample[1]!);
    verify(sample, [sample[0]!.path, sample[2]!.path, sample[4]!.path, sample[5]!.path]);
    expect(groups).toEqual(["A", "B", "根"]);
    index.removePath(sample[1]!.path);
    index.withdraw(sample[3]!.path);
    verify(
      sample.filter((_, i) => i !== 1 && i !== 3),
      [sample[0]!.path, sample[2]!.path, sample[4]!.path, sample[5]!.path],
    );
    expect(groups).toEqual(["A", "根"]);
    expect(index.restoreMissing(sample[3]!, { kind: "path", fileKey: "ordinary-fixture" }, () => true)).toBe(true);
    verify(
      sample.filter((_, i) => i !== 1),
      [sample[0]!.path, sample[2]!.path, sample[4]!.path, sample[5]!.path],
    );
    expect(groups).toEqual(["A", "根", "B"]);
    index.clear();
    expect(index.query("common", options)).toEqual([]);
  } finally {
    index.close();
  }
});
