import { encodeKnowledgeRef, type KnowledgeReadItem } from "@huhu/contracts";
import { KnowledgeLexicalIndex } from "@huhu/vault";
import { KnowledgeTables } from "../src/engine/knowledge/lexical.js";
import { expect, test, vi } from "vitest";
import { rankKnowledge, type SearchDocument } from "../src/engine/knowledge/search.js";

function document(n: number, roots: string[] = [], projectId = "project-a"): SearchDocument {
  const id = "mem-" + String(n).padStart(6, "0");
  const revision = "r1";
  const item: KnowledgeReadItem = {
    id,
    revision,
    ref: encodeKnowledgeRef({ kind: "memory", id, revision }),
    title: "港口手册 " + n,
    path: "memories/" + id + ".md",
    corpus: "memory",
    contentKind: "memory",
    sourceRefs: [],
    evidence: [],
    claimIds: [],
    rootEvidenceIds: roots,
    evidenceStatus: "none",
    trust: {
      status: "active",
      origin: "owner",
      confirmed: true,
      epistemic: "explicit",
      independentRoots: roots.length,
    },
    time: { recordedAt: "2026-12-12T00:00:00Z", validFrom: null, validTo: null },
    applicability: { scope: { projectId } },
    coverage: { state: "complete" },
    freshness: { state: "current", checkedAt: null, manifestRevision: null, processedThrough: null },
  };
  return { item, body: "铜湾码头\n\n## 人工记录\n\n夜间接驳", tags: "" };
}

const rank = (docs: SearchDocument[], query = "銅灣") => rankKnowledge(docs, query, query === "*", Infinity, true).hits;

test("exact titles, aliases, identifiers and paths can select page 201 before local comparison", () => {
  const docs = Array.from({ length: 205 }, (_, n) => document(n + 1));
  const target = docs[200]!;
  target.aliases = ["銅灣"];
  target.tags = "深水航道";
  target.links = [docs[0]!.item.title];
  docs[0]!.links = [target.item.title];
  for (const query of ["铜湾", target.item.id, target.item.path!, target.item.title]) {
    expect(rank(docs, query)[0]).toMatchObject({
      item: { ref: target.item.ref },
      lanes: expect.arrayContaining(["exact"]),
    });
  }
  expect(rank(docs, "深水航道")).toMatchObject([{ item: { ref: target.item.ref }, lanes: ["fts"] }]);
  const ids = (rows: SearchDocument[]) => rank(rows, "夜間接駁").map(({ item }) => item.id);
  // A single longer tag field is not a tie: BM25 penalizes its length.
  expect(ids(docs).at(-1)).toBe(target.item.id);
  for (const row of docs) if (row !== target) row.tags = "旅客码头";
  expect(ids(docs)).toEqual(docs.map(({ item }) => item.id));
  expect(ids([...docs].reverse())).toEqual(ids(docs));
  expect(rank(docs, "*")).toHaveLength(205);
});

test("same page and identical roots collapse, but partial, disputed, unrooted and cross-scope claims remain", () => {
  const first = document(1, ["a", "b"]);
  const corrected = { ...document(2, ["b", "a"]), preferred: true };
  const disputed = document(3, ["a", "b"]);
  disputed.item.trust.epistemic = "disputed";
  const others = [disputed, document(4, ["a"]), document(5), document(6), document(7, ["a", "b"], "project-b")];
  const rows = [first, first, corrected, ...others];
  expect(rank(rows).map(({ item }) => item.id)).toEqual([corrected, ...others].map(({ item }) => item.id));
  expect(rank(rows, "*").map(({ item }) => item.id)).toEqual([first, corrected, ...others].map(({ item }) => item.id));
});

function resident(
  pool: KnowledgeTables,
  docs: SearchDocument[],
  query: string,
  key = "visible",
  seq = 1,
  signal = new AbortController().signal,
) {
  return rankKnowledge(docs, query, false, Infinity, true, pool.scan(key, seq, signal));
}

test("visible-only rebuild and resident scoring agree across changes of scope, paths, order and evidence", () => {
  const pool = new KnowledgeTables();
  const visible = Array.from({ length: 210 }, (_, i) => document(i + 1));
  const outside = Array.from({ length: 300 }, (_, i) => document(i + 301, [], "outside"));
  const last = visible[200]!;
  last.aliases = ["海灣"];
  last.body += " Backoff delay";
  const compare = (query: string) => {
    const expected = rank(visible, query);
    const actual = resident(pool, visible, query);
    expect(actual.partial).toBe(false);
    expect(actual.hits).toEqual(expected);
    for (let i = 0; i < expected.length; i += 20)
      expect(actual.hits.slice(i, i + 20)).toEqual(expected.slice(i, i + 20));
  };
  try {
    for (const query of [
      "海湾",
      "銅灣",
      "湾",
      "backoff",
      "Backoff delay missing",
      "港口",
      "unmatched",
      last.item.path!,
    ])
      compare(query);
    const before = resident(pool, visible, "铜湾");
    resident(pool, [...outside, ...visible], "铜湾", "owner");
    expect(resident(pool, visible, "铜湾")).toEqual(before);
    resident(pool, [...visible, ...outside], "铜湾");
    expect(resident(pool, visible, "铜湾")).toEqual(before);
    const old = last.item.path!;
    last.item.path = "moved/renamed.md";
    last.item.revision = "r2";
    last.item.ref = encodeKnowledgeRef({ kind: "memory", id: last.item.id, revision: "r2" });
    last.aliases = ["新址"];
    last.body = "轮渡变更";
    visible.reverse();
    for (const query of [old, last.item.path, "海湾", "新址", "backoff", "轮渡", "铜湾"]) compare(query);
    expect(resident(pool, visible, old).hits.some(({ lanes }) => lanes.includes("exact"))).toBe(false);
    visible.splice(visible.indexOf(last), 1);
    compare("轮渡");
    visible.push(last);
    compare("轮渡");
  } finally {
    pool.close();
  }
});

test("partial writes, cancellation, byte and table eviction, expiry and shutdown release handles", () => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  const close = vi.spyOn(KnowledgeLexicalIndex.prototype, "close");
  const add = vi.spyOn(KnowledgeLexicalIndex.prototype, "add");
  const pool = new KnowledgeTables({ bytes: 4 * 1024 * 1024, tables: 2, idleMs: 100 });
  const docs = [document(1), document(2)];
  try {
    resident(pool, docs, "铜湾", "a");
    const one = pool.stats.bytes;
    expect(one).toBeGreaterThan(0);
    resident(pool, docs, "铜湾", "b");
    resident(pool, docs, "夜间", "a");
    resident(pool, docs, "铜湾", "c");
    expect(close).toHaveBeenCalledTimes(1);
    expect(pool.stats).toMatchObject({ tables: 2, peakTables: 2 });
    expect(pool.progress("b", Date.now())).toBe(0);
    expect(pool.progress("a", Date.now())).toBe(1);
    vi.advanceTimersByTime(101);
    expect(close).toHaveBeenCalledTimes(3);
    expect(pool.stats).toMatchObject({ tables: 0, bytes: 0 });
    const small = new KnowledgeTables({ bytes: one, tables: 3, idleMs: 100 });
    try {
      for (const key of ["a", "b"]) resident(small, docs, "铜湾", key);
      expect(small.stats.tables).toBe(1);
      expect(small.stats.peakBytes).toBeLessThanOrEqual(one);
      expect(resident(small, [...docs, document(3)], "铜湾", "b").hits).toHaveLength(3);
      expect(small.stats.tables).toBe(0);
    } finally {
      small.close();
    }
    resident(pool, docs, "铜湾");
    docs[0]!.body = "新址";
    add.mockImplementationOnce(() => {
      throw new Error("injected write failure");
    });
    expect(resident(pool, docs, "铜湾")).toMatchObject({ failed: true, partial: true, hits: [] });
    expect(pool.stats.tables).toBe(0);
    expect(resident(pool, docs, "新址").hits).toEqual(rank(docs, "新址"));
    const abort = new AbortController();
    docs[0]!.body += "取消";
    add.mockImplementationOnce(() => abort.abort());
    expect(() => resident(pool, docs, "新址", "visible", 1, abort.signal)).toThrow();
    expect(pool.stats.tables).toBe(0);
    resident(pool, docs, "铜湾");
    pool.published(2, true);
    expect(pool.stats.tables).toBe(0);
    resident(pool, docs, "新址", "visible", 2);
    expect(pool.stats.tables).toBe(1);
    pool.close();
    expect(pool.stats).toMatchObject({ tables: 0, bytes: 0 });
    expect(new Set(close.mock.contexts).size).toBe(close.mock.calls.length);
  } finally {
    pool.close();
    add.mockRestore();
    close.mockRestore();
    vi.useRealTimers();
  }
});

test("W09 alternating cold, warm and one-page cost on the same 320 visible documents", () => {
  const base = Array.from({ length: 320 }, (_, i) => ({
    ...document(i + 1),
    body: "铜湾码头 " + i + " service schedule 夜間接駁",
  }));
  const edited = base.map((row, i) => (i === 200 ? { ...row, body: "海湾改址 service schedule" } : row));
  const workload: [string, SearchDocument[], string][] = [
    ["cold", base, "接驳"],
    ["warm", base, "schedule"],
    ["edit", edited, "改址"],
  ];
  const samples = new Map<string, number[]>();
  const add = vi.spyOn(KnowledgeLexicalIndex.prototype, "add");
  const remove = vi.spyOn(KnowledgeLexicalIndex.prototype, "removePath");
  const search = vi.spyOn(KnowledgeLexicalIndex.prototype, "search");
  const close = vi.spyOn(KnowledgeLexicalIndex.prototype, "close");
  let peakBytes = 0;
  let rss = 0;
  try {
    for (let round = 0; round < 6; round++) {
      const prior = new Map<string, ReturnType<typeof rank>>();
      for (const reuse of round % 2 ? [true, false] : [false, true]) {
        const pool = new KnowledgeTables();
        const built = new Set<unknown>();
        try {
          for (const [phase, docs, query] of workload) {
            add.mockClear();
            remove.mockClear();
            search.mockClear();
            const start = performance.now();
            const result = reuse ? resident(pool, docs, query) : rankKnowledge(docs, query, false, Infinity, true);
            const elapsed = performance.now() - start;
            const key = (reuse ? "reuse-" : "rebuild-") + phase;
            expect(result.partial).toBe(false);
            expect(result.hits.length).toBeGreaterThan(0);
            expect(search).toHaveBeenCalledTimes(1);
            const handle = search.mock.contexts[0]!;
            expect(built.has(handle)).toBe(reuse && phase !== "cold");
            built.add(handle);
            expect(add).toHaveBeenCalledTimes(!reuse || phase === "cold" ? docs.length : phase === "edit" ? 1 : 0);
            expect(remove).toHaveBeenCalledTimes(reuse && phase === "edit" ? 1 : 0);
            if (prior.has(phase)) expect(result.hits).toEqual(prior.get(phase));
            else prior.set(phase, result.hits);
            samples.set(key, [...(samples.get(key) ?? []), elapsed]);
            peakBytes = Math.max(peakBytes, pool.stats.peakBytes);
            rss = Math.max(rss, process.memoryUsage().rss);
          }
        } finally {
          pool.close();
        }
        for (const handle of built) expect(close.mock.contexts).toContain(handle);
      }
    }
    const timings = Object.fromEntries(
      [...samples].map(([key, ms]) => {
        ms.sort((a, b) => a - b);
        return [key, { min: ms[0], p50: ms[2], p95: ms[5], max: ms[5] }];
      }),
    );
    console.info("W09 lexical milliseconds", { timings, peakBytes, rss, handlesClosed: close.mock.calls.length });
  } finally {
    add.mockRestore();
    remove.mockRestore();
    search.mockRestore();
    close.mockRestore();
  }
}, 30_000);
