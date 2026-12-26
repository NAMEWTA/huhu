import { lstatSync, mkdirSync, mkdtempDisposableSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { normalizeRelPath, searchFileKey } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { KnowledgeAccessGate } from "../src/knowledge-access.js";
import { createSearchPathSyntaxMemo } from "../src/search-path-syntax.js";
import { cli, policy } from "./search-restricted-fixture.js";

vi.mock("@huhu/vault", async (original) => {
  const vault = await original<typeof import("@huhu/vault")>();
  return { ...vault, normalizeRelPath: vi.fn(vault.normalizeRelPath), searchFileKey: vi.fn(vault.searchFileKey) };
});

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    lstatSync: vi.fn(fs.lstatSync),
    realpathSync: Object.assign(vi.fn(fs.realpathSync), { native: vi.fn(fs.realpathSync.native) }),
  };
});

test("动态授权只复用语法，两侧逐项重读文件、根和目录项，六字段比较无需序列化", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-dynamic-identity-"));
  const root = realpathSync.native(dir.path);
  const relative = "Scoped/g1/资料.md";
  const absolute = path.join(root, relative);
  mkdirSync(path.dirname(absolute), { recursive: true });
  writeFileSync(absolute, "original");
  const allow = vi.fn(() => true);
  const gate = new KnowledgeAccessGate(
    root,
    () => ({ ...policy(100), allowUnregistered: allow }),
    () => ["scope-examplea"],
  );
  const memo = createSearchPathSyntaxMemo();
  const read = () => gate.guard(cli).searchIdentity(relative, memo);
  const native = vi.mocked(realpathSync.native).mockClear();
  const stat = vi.mocked(lstatSync).mockClear();
  const syntax = vi.mocked(normalizeRelPath).mockClear();
  const keys = vi.mocked(searchFileKey).mockClear();
  for (let visit = 0; visit < 3; visit++) expect(read()).toMatchObject({ realRelative: relative, dynamic: true });
  expect(allow).toHaveBeenCalledTimes(3);
  expect(native.mock.calls.map(([value]) => value)).toEqual(Array(6).fill([absolute, root]).flat());
  expect(stat.mock.calls.filter(([value, opts]) => value === absolute && opts?.bigint)).toHaveLength(6);
  allow.mockReturnValueOnce(false);
  expect(read()).toBe(false);
  allow.mockImplementationOnce(() => {
    writeFileSync(absolute, "a much longer replacement");
    return true;
  });
  expect(read).toThrow();
  expect(allow).toHaveBeenCalledTimes(5);
  expect(syntax.mock.calls.filter(([input]) => input === relative)).toHaveLength(1);
  expect(keys).not.toHaveBeenCalled();
});
