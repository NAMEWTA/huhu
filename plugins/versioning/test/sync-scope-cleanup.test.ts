import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { createScopeDirectory } from "../src/engine/sync-scope-cleanup.js";
import { withPrivateScopeRepository } from "../src/engine/sync-scope-snapshot.js";

const fault = vi.hoisted(() => ({
  inspect: undefined as ((name: string) => void) | undefined,
  remove: undefined as ((name: string) => void) | undefined,
}));
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    lstatSync(...args: Parameters<typeof fs.lstatSync>) {
      if (typeof args[0] === "string") fault.inspect?.(args[0]);
      return Reflect.apply(fs.lstatSync, fs, args);
    },
    unlinkSync(...args: Parameters<typeof fs.unlinkSync>) {
      if (typeof args[0] === "string") fault.remove?.(args[0]);
      return fs.unlinkSync(...args);
    },
  };
});
const dirs: string[] = [];
afterEach(() => {
  fault.inspect = fault.remove = undefined;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

test.each(["替换已登记文件", "新增标准名称"])("清点中断后不会重新接管其他程序的文件 · %s", async (scenario) => {
  const { root, cleanup } = createScopeDirectory();
  const saved = mkdtempSync(path.join(tmpdir(), "scope-original-"));
  dirs.push(root, saved);
  for (const name of ["config", "HEAD"]) writeFileSync(path.join(root, name), "original");
  let first = "";
  let foreign = "";
  fault.inspect = (file) => {
    if (path.dirname(file) !== root) return;
    if (!first) {
      first = file;
      return;
    }
    fault.inspect = undefined;
    if (scenario === "替换已登记文件") {
      renameSync(first, path.join(saved, "original"));
      foreign = first;
    } else foreign = path.join(root, "index");
    writeFileSync(foreign, "foreign", { flag: "wx" });
    throw Object.assign(new Error("fixture: inspection interrupted"), { code: "EBUSY" });
  };
  await expect(cleanup()).rejects.toThrow();
  expect(readFileSync(foreign, "utf8")).toBe("foreign");
});

test("只读 loose object 删除短暂被拒后重试，保留相同目录与对象的身份约束", async () => {
  const { root, cleanup } = createScopeDirectory();
  dirs.push(root);
  const dir = path.join(root, "objects", "ab");
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "a".repeat(38));
  writeFileSync(file, "object", { mode: 0o444 });
  let calls = 0;
  fault.remove = (name) => {
    if (name === file && !calls++) throw Object.assign(new Error("fixture: object busy"), { code: "EPERM" });
  };
  expect(await cleanup()).toBe(true);
  expect(calls).toBe(2);
  expect(existsSync(root)).toBe(false);
});

test("中止操作遗留未登记内容时，保留原始业务异常和未登记内容", async () => {
  const original = new Error("fixture: permission revoked");
  let file = "";
  await expect(
    withPrivateScopeRepository(new AbortController().signal, async (git) => {
      const root = path.normalize((await git.run(["rev-parse", "--absolute-git-dir"])).stdout.trimEnd());
      if (!/^huhu-explicit-scope-[a-zA-Z0-9]{6}$/.test(path.basename(root)))
        throw new Error("unexpected temporary directory");
      dirs.push(root);
      file = path.join(root, "index.lock");
      writeFileSync(file, "retained", { flag: "wx" });
      throw original;
    }),
  ).rejects.toBe(original);
  expect(readFileSync(file, "utf8")).toBe("retained");
});
