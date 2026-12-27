import { lstatSync, mkdirSync, mkdtempDisposableSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { KnowledgeAccessGate } from "../src/knowledge-access.js";
import { createSearchPathSyntaxMemo } from "../src/search-path-syntax.js";
import { cli, expected, fixture, policy, rare, verify, wide } from "./search-restricted-fixture.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    lstatSync: vi.fn(fs.lstatSync),
    realpathSync: Object.assign(vi.fn(fs.realpathSync), { native: vi.fn(fs.realpathSync.native) }),
  };
});

test("获准普通索引路径三次真实身份检查只消除已证明相同的重复相对路径运算", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-confirmed-relative-"));
  const root = realpathSync.native(dir.path);
  await using f = await fixture(root);
  try {
    f.config.state = policy(100);
    const docs = f.docs.map((doc) => ({ relative: doc.path, absolute: path.join(root, doc.path) }));
    // Leave the last bucket for a nested directory, then the vault root.
    for (const relative of ["Scoped/g100/子目录/笔记.md", "root.md"]) {
      const absolute = path.join(root, relative);
      mkdirSync(path.dirname(absolute), { recursive: true });
      writeFileSync(absolute, "sample");
      docs.push({ relative, absolute });
    }
    const native = vi.mocked(realpathSync.native);
    const stats = vi.mocked(lstatSync);
    const relative = vi.spyOn(path, "relative");
    const join = vi.spyOn(path, "join");
    const separators = path.sep === "\\" ? vi.spyOn(String.prototype, "replaceAll") : undefined;
    native.mockClear();
    stats.mockClear();
    relative.mockClear();
    try {
      const memo = createSearchPathSyntaxMemo();
      for (let visit = 0; visit < 3; visit++) {
        // New guard on every visit, one invocation-owned pure syntax descriptor.
        const guard = f.gate.guard(cli, visit !== 2);
        for (const doc of docs) {
          const access = guard.searchIdentity(doc.relative, memo);
          expect(access).toMatchObject({ realRelative: doc.relative, dynamic: false });
          if (!access) throw new Error("预期获准的普通原文件");
          expect(access.stat.isFile()).toBe(true);
          expect(access.stat.nlink).toBe(1n);
        }
      }
      const expectedNative = docs.flatMap((doc) => [doc.absolute, root]);
      expect(native.mock.calls.map(([value]) => value)).toEqual([
        ...expectedNative,
        ...expectedNative,
        ...expectedNative,
      ]);
      expect(stats.mock.calls.filter(([, options]) => options?.bigint)).toHaveLength(3 * docs.length);
      const expectedFiles = new Set(docs.map(({ absolute }) => absolute));
      const relativeCalls = relative.mock.calls.filter(([from, to]) => from === root && expectedFiles.has(to));
      const sourcePaths = new Set(docs.map((doc) => doc.relative));
      const joined = join.mock.calls.filter(([from, to]) => from === root && to !== undefined && sourcePaths.has(to));
      // Only an already normalized local absolute root qualifies for direct joining.
      const local = path.sep === "/" || /^[a-z]:\\/i.test(root);
      expect(joined).toHaveLength(local ? 0 : 3 * docs.length);
      expect(relativeCalls).toHaveLength(local ? 0 : 3 * docs.length);
      if (local && separators) {
        // g1 → g10 changes the prefix length, g10 → g50 only its spelling.
        // Each pass may translate each contiguous parent prefix once.
        const parents = new Set(docs.map(({ absolute }) => path.dirname(absolute)));
        const conversions = separators.mock.calls.filter(([from, to]) => from === "/" && String(to) === "\\");
        expect(conversions.length).toBeLessThanOrEqual(3 * parents.size);
      }
    } finally {
      separators?.mockRestore();
      join.mockRestore();
      relative.mockRestore();
    }
  } finally {
    await f.index.close();
  }
});

test("普通目录末尾分隔符导致真实根与输入不同，仍逐次使用原相对路径解析", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-confirmed-relative-fallback-"));
  const root = realpathSync.native(dir.path),
    rawRoot = root + path.sep;
  await using f = await fixture(root);
  try {
    const gate = new KnowledgeAccessGate(
      rawRoot,
      () => policy(100),
      () => f.config.selected,
    );
    const target = f.docs[0]!.path,
      absolute = path.join(root, target);
    const native = vi.mocked(realpathSync.native),
      stats = vi.mocked(lstatSync),
      relative = vi.spyOn(path, "relative"),
      join = vi.spyOn(path, "join");
    native.mockClear();
    stats.mockClear();
    relative.mockClear();
    try {
      for (let visit = 0; visit < 3; visit++) {
        // Distinct authorized guard each time; no cached real root.
        const guard = gate.guard(cli, true);
        expect(guard.searchIdentity(target)).toMatchObject({ realRelative: target, dynamic: false });
      }
      expect(native.mock.calls.map(([value]) => value)).toEqual([
        absolute,
        rawRoot,
        absolute,
        rawRoot,
        absolute,
        rawRoot,
      ]);
      expect(stats.mock.calls.filter(([, options]) => options?.bigint)).toHaveLength(3);
      expect(relative.mock.calls.filter(([from, to]) => from === root && to === absolute)).toHaveLength(3);
      expect(join.mock.calls.filter(([from, to]) => from === rawRoot && to === target)).toHaveLength(3);
    } finally {
      join.mockRestore();
      relative.mockRestore();
    }
  } finally {
    await f.index.close();
  }
});

test("五档可见合成语料仍由真实 Dispatcher 提供原 BM25 分数、同分顺序和截断", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-confirmed-relative-ranking-"));
  const root = realpathSync.native(dir.path);
  await using f = await fixture(root);
  try {
    for (const visible of [0, 1, 10, 50, 100]) {
      f.config.state = policy(visible);
      for (const query of [rare, wide]) {
        verify(await f.call("cli", query), expected(f.docs.slice(0, visible), query));
      }
    }
  } finally {
    await f.index.close();
  }
});
