import { mkdtempDisposableSync, mkdirSync, truncateSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";
import { Vault, VaultIndex } from "../src/index.js";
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
    const ordered = new Map([...snap].sort(([a], [b]) => a.localeCompare(b)));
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
      expect(await index.build()).toBe(true);
      expect(index.counts().notes).toBe(kind === "withdraw" ? 82 : 83);
    });
  },
  20000,
);
