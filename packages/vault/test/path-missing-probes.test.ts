import { lstatSync, mkdirSync, mkdtempDisposableSync, realpathSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { resolveInVault } from "../src/paths.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    lstatSync: vi.fn(fs.lstatSync),
    realpathSync: Object.assign(vi.fn(fs.realpathSync), { native: fs.realpathSync.native }),
  };
});

test("缺少知识发布文件时仍逐级探测并核实真实祖先，正常缺失不产生异常", () => {
  using vault = mkdtempDisposableSync(path.join(tmpdir(), "huhu-missing-"));
  const root = realpathSync(vault.path);
  const base = path.join(root, ".huhu");
  mkdirSync(base);
  const knowledge = path.join(base, "knowledge");
  const state = path.join(knowledge, "state");
  const reads = vi.mocked(lstatSync);
  const paths = vi.mocked(realpathSync);
  for (const leaf of ["state/publication.json", "state/commits", ""]) {
    const relative = ".huhu/knowledge" + (leaf ? "/" + leaf : "");
    const target = path.join(root, relative);
    reads.mockClear();
    paths.mockClear();
    expect(resolveInVault(root, relative)).toBe(target);
    const expected = leaf ? [target, state, knowledge, base] : [knowledge, base];
    expect(reads.mock.calls.map(([file]) => file)).toEqual(expected);
    expect(paths.mock.calls.map(([file]) => file)).toEqual([root, base]);
    expect(reads.mock.results.every(({ type }) => type === "return")).toBe(true);
  }
});

test("缺失目标的祖先换成库外重定向后，下一次探测立即拒绝", () => {
  using vault = mkdtempDisposableSync(path.join(tmpdir(), "huhu-redirect-"));
  using outside = mkdtempDisposableSync(path.join(tmpdir(), "huhu-outside-"));
  const root = realpathSync(vault.path);
  const relative = "new/dir/file.md";
  expect(resolveInVault(root, relative)).toBe(path.join(root, relative));
  symlinkSync(outside.path, path.join(root, "new"), process.platform === "win32" ? "junction" : "dir");
  expect(() => resolveInVault(root, relative)).toThrow(/路径越界/);
});

test.each(["EACCES", "EIO", "ELOOP"])("目标探测报 %s 时不能当作路径缺失继续向上查找", (code) => {
  using vault = mkdtempDisposableSync(path.join(tmpdir(), "huhu-denied-"));
  const failure = Object.assign(new Error(code), { code });
  const reads = vi.mocked(lstatSync).mockClear();
  reads.mockImplementationOnce(() => {
    throw failure;
  });
  expect(() => resolveInVault(vault.path, "blocked/note.md")).toThrow(failure);
  expect(reads).toHaveBeenCalledOnce();
});
