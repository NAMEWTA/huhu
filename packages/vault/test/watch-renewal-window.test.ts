import { mkdtempDisposableSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import parcelWatcher from "@parcel/watcher";
import { expect, test, vi } from "vitest";
import { Vault, VaultIndex, VaultWatcher, type FileChange } from "../src/index.js";
import { IndexWatchPreparation } from "../src/index/index-watch-preparation.js";

const turn = () => new Promise<void>((resolve) => setImmediate(resolve));
const first = Array.from({ length: 64 }, (_, i) => ({ path: `note-${i}.md`, change: "created" as const }));

test.each([
  "新增后更新",
  "续期再失效",
  "停止",
  "取消索引",
  "已有路径重叠",
  "同名更新",
  "自写回执",
  "转轮询",
  "原生报错",
  "关闭",
] as const)(
  "原生创建批只等已有批次边界续期一次，停止和同名事件不等计时器（%s）",
  async (mode) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-renew-window-"));
    const root = realpathSync.native(dir.path);
    const vault = await Vault.open(root, { create: true });
    const index = new VaultIndex(root, vault.files);
    const native = vi.spyOn(parcelWatcher, "subscribe").mockResolvedValueOnce({ unsubscribe: async () => {} });
    const stage = vi.spyOn(IndexWatchPreparation.prototype, "stageFreshCreation");
    const fallback = vi.spyOn(index, "applyChanges");
    const before = vi.fn();
    const seen: FileChange[] = [];
    const watcher = new VaultWatcher({
      root,
      receipts: vault.files.receipts,
      batchMs: 250,
      prepareChanges: (changes, current, ...renewal) =>
        index.prepareWatchChanges(changes, current, before, ...renewal)?.then(() => {
          seen.push(...changes);
        }),
      onChanges: (changes) => {
        index.applyChanges(changes);
        seen.push(...changes);
      },
    });
    function write(name: string, type: "create" | "update", body = "ordinarytoken") {
      const file = path.join(root, name);
      writeFileSync(file, body);
      return { path: file, type };
    }
    try {
      await watcher.start((snapshot) => index.build(undefined, snapshot));
      const deliver = native.mock.calls[0]![1];
      // Freeze only the original watcher timers. The real private reads keep yielding.
      vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
      deliver(
        null,
        first.map((row) => write(row.path, "create")),
      );
      vi.advanceTimersByTime(500); // Native batch, then the rename hold.
      await turn();
      expect(stage).toHaveBeenCalledOnce();
      const same = mode === "同名更新";
      const later: FileChange[] = same
        ? [{ path: first[0]!.path, change: "modified" }]
        : [{ path: "b.md", change: "created" }];
      deliver(null, [same ? write(first[0]!.path, "update", "replacementtoken") : write("b.md", "create")]);
      vi.advanceTimersByTime(50);
      await turn();
      const interrupted =
        mode === "停止" ||
        mode === "取消索引" ||
        mode === "已有路径重叠" ||
        mode === "转轮询" ||
        mode === "原生报错" ||
        mode === "关闭" ||
        mode === "自写回执";
      if (mode === "原生报错") {
        deliver(new Error("native unavailable"), []);
        expect(watcher.mode).toBe("polling");
      } else if (mode === "转轮询") watcher.poll();
      else if (mode === "关闭") await watcher.close({ flush: true });
      else if (mode === "停止") watcher.stopPreparing();
      else if (mode === "取消索引") index.cancel();
      else if (mode === "已有路径重叠") {
        deliver(null, [write(first[0]!.path, "update", "replacementtoken")]);
        later.unshift({ path: first[0]!.path, change: "modified" });
      } else if (!same) {
        vi.advanceTimersByTime(150);
        deliver(null, [write("c.md", "create"), write("b.md", "update", "latesttoken")]);
        later.push({ path: "c.md", change: "created" });
        vi.advanceTimersByTime(49);
        await turn();
        expect(stage).toHaveBeenCalledOnce();
        expect(seen).toEqual([]);
        expect(index.entry(first[0]!.path)).toBeUndefined();
        if (mode === "自写回执") vault.files.receipts.record("own.md", "own-version");
        vi.advanceTimersByTime(1);
        await turn();
        if (mode !== "自写回执") {
          expect(stage).toHaveBeenCalledTimes(2);
          expect(stage.mock.calls[1]![0]).toEqual(first);
        }
        if (mode === "续期再失效") {
          deliver(null, [write("d.md", "create")]);
          later.push({ path: "d.md", change: "created" });
        }
      }
      // No more timer ticks, including during stop and a second invalidation.
      for (let i = 0; !seen.length && i < 100; i++) await turn();
      const flushed = mode === "转轮询" || mode === "关闭";
      expect(seen).toEqual(flushed ? [...first, ...later] : first);
      expect(before).toHaveBeenCalledOnce();
      if (interrupted) expect(stage).toHaveBeenCalledOnce();
      if (mode === "新增后更新") expect(fallback).not.toHaveBeenCalled();
      if (flushed) expect(fallback.mock.calls).toEqual([[first], [later]]);
      else if (mode === "续期再失效" || interrupted) expect(fallback).toHaveBeenCalledExactlyOnceWith(first);
      if (same || mode === "已有路径重叠")
        expect(index.query("replacementtoken").hits.map((hit) => hit.path)).toEqual([first[0]!.path]);
      await watcher.close({ flush: true });
      expect(seen).toEqual([...first, ...later]);
      if (later.some((item) => item.path === "c.md"))
        expect(index.query("latesttoken").hits.map((hit) => hit.path)).toEqual(["b.md"]);
    } finally {
      watcher.stopPreparing();
      vi.useRealTimers();
      try {
        await watcher.close();
      } finally {
        vi.restoreAllMocks();
        await index.close();
        await vault.close();
      }
    }
  },
  15_000,
);
