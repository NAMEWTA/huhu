import { mkdtempDisposableSync, mkdirSync, renameSync, truncateSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { IndexSourceReader } from "../src/index/index-file-source.js";
import { expect, test, vi } from "vitest";
import { Vault, VaultIndex } from "../src/index.js";
import { InitialIndexReaders } from "../src/index/initial-index-readers.js";
import { takeSnapshot } from "../src/watch/snapshot.js";

const entry = (code: string) => new URL("data:text/javascript," + encodeURIComponent(code));
const reader = entry(
  [
    "import { register } from " +
      JSON.stringify(pathToFileURL(createRequire(import.meta.url).resolve("tsx/esm/api")).href),
    "register()",
    "await import(" + JSON.stringify(new URL("../src/index/initial-index-worker.ts", import.meta.url).href) + ")",
  ].join(";\n"),
);

async function withLibrary(run: (root: string, index: VaultIndex) => Promise<void>) {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-index-pool-"));
  const vault = await Vault.open(dir.path, { create: true });
  const index = new VaultIndex(vault.root, vault.files);
  try {
    mkdirSync(path.join(vault.root, "Foxtrot"));
    for (let i = 0; i < 83; i++) {
      writeFileSync(
        path.join(vault.root, "Foxtrot", "note-" + i + ".md"),
        "---\ntags: [tag,tag,tag" + i + "]\n---\n# hello\nCommon [[destination]] " + i,
      );
    }
    await run(vault.root, index);
  } finally {
    await index.close();
    await vault.close();
  }
}

test("首建与本地重建按让出点提交私有 FTS，每个同步片段只提交一次", async () => {
  await withLibrary(async (root, index) => {
    const repeated = [12, 13, 62];
    for (const i of repeated) {
      writeFileSync(
        path.join(root, "Foxtrot/note-" + i + ".md"),
        "---\ntags: [batch, batch]\n---\n# title" + i + "\nCommon [[target" + i + "]] word" + i,
      );
    }
    const entries = takeSnapshot(root);
    const ordered = Array.from({ length: 83 }, (_, i) => "Foxtrot/note-" + i + ".md");
    const snapshot = new Map([...ordered.map((name) => [name, entries.get(name)!] as const), ...entries]);
    const checkRepeated = () => {
      expect(index.allTags()).toContainEqual({ tag: "batch", count: 3 });
      for (const i of repeated) {
        expect(index.backlinks("target" + i + ".md")).toEqual([{ path: ordered[i], title: "title" + i }]);
        expect(index.query("word" + i).hits.map((row) => row.path)).toEqual([ordered[i]]);
      }
    };
    const counts: number[] = [];
    const original = DatabaseSync.prototype.exec;
    let open = false;
    let yielded = false;
    const spy = vi.spyOn(DatabaseSync.prototype, "exec").mockImplementation(function (this: DatabaseSync, sql: string) {
      const fts =
        (sql === "BEGIN" || sql === "COMMIT") && this.prepare("SELECT name FROM sqlite_schema WHERE name='docs'").get();
      original.call(this, sql);
      if (!fts) return;
      open = this.isTransaction;
      if (sql === "BEGIN")
        queueMicrotask(() => {
          if (open) yielded = true;
        });
      else counts.push(Number(this.prepare("SELECT count(*) AS n FROM docs").get()!.n));
    });
    try {
      expect(await index.build(undefined, snapshot, reader)).toBe(true);
      const hits = index.query("common", { limit: 100 }).hits;
      expect(hits).toHaveLength(83);
      checkRepeated();
      expect(counts.splice(0)).toEqual([12, 50, 62, 83]);
      expect(await index.build(undefined, snapshot)).toBe(true);
      expect(index.query("common", { limit: 100 }).hits).toEqual(hits);
      checkRepeated();
      expect(counts.splice(0)).toEqual([49, 83]);

      const controller = new AbortController();
      const active = index.searchGeneration;
      const interrupted = index.build(controller.signal, snapshot);
      controller.abort();
      expect(await interrupted).toBe(false);
      expect(counts).toEqual([49]);
      expect(index.searchGeneration).toBe(active);
      expect(yielded).toBe(false);
      expect(open).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });
}, 30000);

test("私有 FTS 第二次提交失败不替换旧搜索，下一次重建仍可提交", async () => {
  await withLibrary(async (root, index) => {
    expect(await index.build()).toBe(true);
    const before = index.query("common", { limit: 100 }).hits;
    const generation = index.searchGeneration;
    writeFileSync(path.join(root, "Foxtrot/note-0.md"), "newprivateword");
    const original = DatabaseSync.prototype.exec;
    let commits = 0;
    let rolledBack = false;
    const spy = vi.spyOn(DatabaseSync.prototype, "exec").mockImplementation(function (this: DatabaseSync, sql: string) {
      const fts =
        (sql === "COMMIT" || sql === "ROLLBACK") &&
        this.prepare("SELECT name FROM sqlite_schema WHERE name='docs'").get();
      if (fts && sql === "COMMIT" && ++commits === 2) throw new Error("private index commit");
      original.call(this, sql);
      if (fts && sql === "ROLLBACK") rolledBack = !this.isTransaction;
    });
    try {
      await expect(index.build()).rejects.toThrow("private index commit");
      expect(rolledBack).toBe(true);
    } finally {
      spy.mockRestore();
    }
    expect(index.searchGeneration).toBe(generation);
    expect(index.query("common", { limit: 100 }).hits).toEqual(before);
    expect(index.query("newprivateword").hits).toEqual([]);
    expect(await index.build()).toBe(true);
    expect(index.searchGeneration).not.toBe(generation);
    expect(index.query("newprivateword").hits.map((hit) => hit.path)).toEqual(["Foxtrot/note-0.md"]);
    expect(index.searchCacheFailure).toBeUndefined();
  });
}, 30000);

test("按快照顺序交给同一写入者，笔记元数据、超限、路径、同分排序和重建一致", async () => {
  await withLibrary(async (root, index) => {
    const add = (name: string, body: string) => writeFileSync(path.join(root, "Foxtrot", name), body);
    add("index.md", "# Non-title\nCommon");
    add("plain.txt", "Common [[destination]]");
    add("raw.json", "hiddenbody");
    add("big.md", "largebody".repeat(8500));
    add("oversize.txt", "oversizebody");
    truncateSync(path.join(root, "Foxtrot/oversize.txt"), 10 * 1024 * 1024 + 1);
    add("kind.md", "---\nhuhu: {kind: task, id: test}\n---\nCommon");
    const snap = takeSnapshot(root);
    // Place the special files outside the first main-thread slice.
    const ordinary = [...snap].filter(([name]) => name.startsWith("Foxtrot/note-"));
    const special = [...snap].filter(([name]) => !name.startsWith("Foxtrot/note-"));
    const ordered = new Map([...ordinary.slice(0, 12), ...special, ...ordinary.slice(12)]);
    expect([...ordered.keys()].slice(12, 31)).toEqual(
      expect.arrayContaining(
        ["big.md", "kind.md", "index.md", "plain.txt", "oversize.txt", "raw.json"].map((n) => "Foxtrot/" + n),
      ),
    );
    expect(await index.build(undefined, ordered, reader)).toBe(true);
    const current = () => ({
      counts: index.counts(),
      tags: index.allTags(),
      refs: index.backlinks("destination.md"),
      queries: ["common", "foxtrot", "raw", "hiddenbody", "largebody", "oversizebody", "oversize"].map(
        (q) => index.query(q, { limit: 200 }).hits,
      ),
    });
    const initial = current();
    expect(initial.queries[0]!.length).toBeGreaterThanOrEqual(86);
    expect(initial.queries[3]).toEqual([]);
    expect(initial.queries[4]).toHaveLength(1);
    expect(initial.queries[5]).toEqual([]);
    expect(initial.refs).toHaveLength(84);
    expect(index.searchCacheFailure).toBeUndefined();
    expect(await index.build(undefined, ordered, entry("throw Error('after publication')"))).toBe(true);
    expect(current()).toEqual(initial);
  });
}, 30000);

test.each([
  [
    "回包伪造来源",
    "import {parentPort} from 'node:worker_threads';parentPort.on('message',paths=>parentPort.postMessage(paths.map(path=>({path,kind:'ready',doc:{path,kind:'note',title:'fake',body:'fake',tags:''},source:{}}))))",
  ],
  ["首建线程提前退出", "process.exit(0)"],
  ["首建线程报错", "throw Error('broken reader')"],
  [
    "回包缺行",
    "import {parentPort} from 'node:worker_threads';parentPort.on('message',()=>parentPort.postMessage([]))",
  ],
])("%s 不得发布残缺索引，关闭后可重新构建", async (_label, code) => {
  await withLibrary(async (root, index) => {
    await expect(index.build(undefined, takeSnapshot(root), entry(code))).rejects.toThrow();
    expect(index.hasContentIndex).toBe(false);
    expect(index.indexing).toBe(false);
    expect(await index.build()).toBe(true);
    expect(index.counts().notes).toBe(83);
  });
});

test.each(["cancel", "abort", "withdraw"] as const)(
  "首次采集期间 %s 丢弃所有未发布行并回收",
  async (kind) => {
    await withLibrary(async (root, index) => {
      const controller = new AbortController();
      const pending = index.build(controller.signal, takeSnapshot(root), reader);
      if (kind === "abort") controller.abort();
      if (kind === "cancel") index.cancel();
      if (kind === "withdraw") index.invalidateVisibility(new Set(["Foxtrot/note-1.md"]));
      expect(await pending).toBe(false);
      expect(index.hasContentIndex).toBe(false);
      const folder = path.join(root, "Foxtrot");
      renameSync(folder, folder + "-moved");
      renameSync(folder + "-moved", folder);
      expect(await index.build()).toBe(true);
      expect(index.counts().notes).toBe(kind === "withdraw" ? 82 : 83);
    });
  },
  20000,
);

const silentReader = entry(
  "import {parentPort} from 'node:worker_threads';parentPort.on('message',()=>{});setTimeout(()=>process.exit(0),2500)",
);

test("线程存活且无回复也必须能中止，宿主不等线程自行退出", async () => {
  await withLibrary(async (root, index) => {
    const controller = new AbortController();
    const pending = index.build(controller.signal, takeSnapshot(root), silentReader);
    controller.abort();
    await expect(pending).resolves.toBe(false);
    expect(index.hasContentIndex).toBe(false);
    expect(await index.build()).toBe(true);
  });
});

test.each(["local", "reply"] as const)("同步 %s 首行触发取消后立即停止余行", async (kind) => {
  const readers = new InitialIndexReaders();
  const rows: string[] = [];
  const emit = (path: string) => {
    rows.push(path);
    readers.cancel();
  };
  const echo = entry(
    "import {parentPort} from 'node:worker_threads';parentPort.on('message',paths=>parentPort.postMessage(paths.map(path=>({path,kind:'local'}))))",
  );
  const done = await readers.run(
    echo,
    "",
    Array.from({ length: 50 }, (_, i) => String(i)),
    undefined,
    {
      batch: (write) => write(),
      local(path) {
        if (kind === "local") emit(path);
      },
      accept: (row) => emit(row.path),
    },
  );
  expect({ done, rows }).toEqual({ done: false, rows: [kind === "local" ? "0" : "12"] });
});

test("首行读取内关闭必须先等所有读取线程退出，随后才可释放语料库", async () => {
  await withLibrary(async (root, index) => {
    let close: Promise<void> | undefined;
    let closed = false;
    let exits = 0;
    let signal!: () => void;
    let release!: () => void;
    const barrier = new Promise<void>((r) => {
      release = r;
    });
    const arrived = new Promise<void>((r) => {
      signal = r;
    });
    const terminate = Worker.prototype.terminate;
    const indexFile = IndexSourceReader.prototype.indexFile;
    const end = vi.spyOn(Worker.prototype, "terminate").mockImplementation(async function (this: Worker) {
      if (++exits === 2) signal();
      await barrier;
      return terminate.call(this);
    });
    const first = vi.spyOn(IndexSourceReader.prototype, "indexFile").mockImplementationOnce(function (
      this: IndexSourceReader,
      ...args
    ) {
      close = index.close().then(() => {
        closed = true;
      });
      return indexFile.apply(this, args);
    });
    const building = index.build(undefined, takeSnapshot(root), silentReader);
    try {
      await arrived;
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(closed).toBe(false);
    } finally {
      release();
      end.mockRestore();
      first.mockRestore();
      await building;
      await close;
    }
    expect(closed).toBe(true);
    expect(await building).toBe(false);
  });
});
