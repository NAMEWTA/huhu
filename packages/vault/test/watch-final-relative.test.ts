import { lstatSync, mkdirSync, mkdtempDisposableSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { normalizeRelPath } from "../src/paths.js";
import { VaultIndex, type FileChange } from "../src/index.js";

vi.mock("../src/paths.js", async (original) => {
  const paths = await original<typeof import("../src/paths.js")>();
  return { ...paths, normalizeRelPath: vi.fn(paths.normalizeRelPath) };
});

// Count actual native calls only; this wrapper executes the original real fs functions and result.
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    lstatSync: vi.fn(fs.lstatSync),
    realpathSync: Object.assign(vi.fn(fs.realpathSync), { native: vi.fn(fs.realpathSync.native) }),
  };
});

async function witness(rawSpelling: boolean) {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-final-relative-"));
  const canonical = realpathSync.native(dir.path);
  const root = rawSpelling ? canonical + path.sep : canonical;
  writeFileSync(path.join(root, "seed.md"), "ordinary original note\n");
  const index = new VaultIndex(root);
  try {
    expect(await index.build()).toBe(true);
    mkdirSync(path.join(root, "new"));
    const changes: FileChange[] = Array.from({ length: 64 }, (_, i) => ({
      path: `new/item-${String(i).padStart(3, "0")}.md`,
      change: "created",
    }));
    for (const change of changes) writeFileSync(path.join(root, change.path), "ordinary confirmed note\n");
    const paths = changes.map((row) => path.join(root, row.path));
    const target = new Set(paths);
    const native = vi.mocked(realpathSync.native);
    const stats = vi.mocked(lstatSync);
    const relative = vi.spyOn(path, "relative");
    native.mockClear();
    stats.mockClear();
    relative.mockClear();
    const syntax = vi.mocked(normalizeRelPath);
    const before = vi.fn(() => {
      syntax.mockClear();
    });
    try {
      const pending = index.prepareWatchChanges(changes, () => true, before);
      if (!pending) throw new Error("普通新建批次未进入私有准备");
      await pending;
      expect(before).toHaveBeenCalledOnce();
      // No regrouping work in the final synchronous FTS commit. A later
      // guard must still be able to exclude exactly this parent.
      const names = new Set(changes.map(({ path }) => path));
      const regrouped = syntax.mock.calls.filter(([name]) => names.has(name));
      const allow = vi.fn(() => true);
      expect(index.query("confirmed", { allow, denyParent: (parent) => parent === "new" }).hits).toEqual([]);
      expect(allow.mock.calls).toEqual([["seed.md"]]);
      expect(regrouped).toHaveLength(0);
      expect(index.query("confirmed", { limit: 100 }).hits).toHaveLength(paths.length);
      expect(index.entry(changes.at(-1)!.path)).toBeDefined();
      const nativePaths = native.mock.calls.map(([arg]) => arg);
      const reads = nativePaths.flatMap((arg, i) => (typeof arg === "string" && target.has(arg) ? [i] : []));
      expect(reads.map((i) => nativePaths[i])).toEqual(paths);
      expect(reads.map((i) => nativePaths[i + 1])).toEqual(paths.map(() => root));
      for (const pathname of paths) {
        // Stage true stat/read-back and final lstat stay present. A weak host may
        // perform more current byte checks; never constrain or skip those.
        expect(
          stats.mock.calls.filter(([arg, opts]) => arg === pathname && opts?.bigint).length,
        ).toBeGreaterThanOrEqual(3);
      }
      const pureCalls = relative.mock.calls.filter(([from, to]) => from === canonical && target.has(to));
      const local = path.sep === "/" || /^[a-z]:\\/i.test(root);
      expect(pureCalls).toHaveLength(local && !rawSpelling ? 0 : paths.length);
    } finally {
      relative.mockRestore();
    }
  } finally {
    await index.close();
  }
}

test("普通新建逐文件的最终真实路径读取保持两次，仅省去两端已经完全相同的相对路径格式化", () => witness(false));
test("普通目录原始拼写与真实根不完全相同时保留最终实际相对路径运算", () => witness(true));
