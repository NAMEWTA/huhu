import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { normalizeRelPath } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import {
  createSearchPathSyntaxMemo,
  describeSearchPath,
  type SearchPathSyntaxMemo,
} from "../src/search-path-syntax.js";
import { cli, fixture, policy } from "./search-restricted-fixture.js";

vi.mock("@huhu/vault", async (original) => {
  const vault = await original<typeof import("@huhu/vault")>();
  return { ...vault, normalizeRelPath: vi.fn(vault.normalizeRelPath) };
});

test("路径描述只共享完全相同原字符串的纯规范化结果，保留大小写与 Unicode 语义", () => {
  const memo = createSearchPathSyntaxMemo();
  const first = describeSearchPath("./资料//Café.MD", memo);
  expect(first).toEqual({ normalized: "资料/Café.MD", initial: "资料/café.md", parent: "资料" });
  expect(Object.isFrozen(first)).toBe(true);
  expect(describeSearchPath("./资料//Café.MD", memo)).toBe(first);
  const decomposed = describeSearchPath("资料/Cafe\u0301.MD", memo);
  expect(decomposed).not.toBe(first);
  expect(decomposed.normalized).toBe("资料/Cafe\u0301.MD");
  expect(decomposed.initial).toBe(first.initial);
  expect(describeSearchPath("笔记.md", memo).parent).toBe("");
  expect(() => describeSearchPath("", memo)).toThrow();
  expect(describeSearchPath("./资料//Café.MD", createSearchPathSyntaxMemo())).not.toBe(first);
  const unknown = Object.freeze({}) as SearchPathSyntaxMemo;
  expect(describeSearchPath("笔记.md", unknown)).not.toBe(describeSearchPath("笔记.md", unknown));
});

test("路径描述缓存的条数及文本预算耗尽时仍走原语法核验", () => {
  const many = createSearchPathSyntaxMemo();
  const retained = describeSearchPath("item-0.md", many);
  for (let i = 1; i < 16_384; i++) describeSearchPath(`item-${i}.md`, many);
  expect(describeSearchPath("item-0.md", many)).toBe(retained);
  const beyond = describeSearchPath("more.md", many);
  expect(describeSearchPath("more.md", many)).toEqual(beyond);
  expect(describeSearchPath("more.md", many)).not.toBe(beyond);
  const long = createSearchPathSyntaxMemo();
  const prefix = "section/".repeat(450);
  for (let i = 0; i < 128; i++) describeSearchPath(`${prefix}item-${i}.md`, long);
  const last = describeSearchPath(`${prefix}more.md`, long);
  expect(describeSearchPath(`${prefix}more.md`, long)).toEqual(last);
  expect(describeSearchPath(`${prefix}more.md`, long)).not.toBe(last);
});

test("一次真实检索的纯语法可跨 guard 复用，而普通文件和当前策略必须逐次核验", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-path-syntax-"));
  await using f = await fixture(dir.path);
  const target = f.docs[0]!;
  const memo = createSearchPathSyntaxMemo();
  const normalize = vi.mocked(normalizeRelPath);
  normalize.mockClear();
  const read = () => f.gate.guard(cli).searchIdentity(target.path, memo);
  const first = read();
  expect(first).toMatchObject({ realRelative: target.path, dynamic: false });
  expect(normalize.mock.calls.filter(([relative]) => relative === target.path)).toHaveLength(1);
  expect(read()).toMatchObject({ realRelative: target.path });
  expect(normalize.mock.calls.filter(([relative]) => relative === target.path)).toHaveLength(1);
  f.config.state = policy(0);
  expect(read()).toBe(false);
  f.config.state = policy(50);
  const absolute = path.join(dir.path, target.path);
  writeFileSync(absolute, target.body + "普通新内容");
  const updated = read();
  expect(updated).toMatchObject({ realRelative: target.path });
  if (!first || !updated) throw new Error("预期普通已获准文件");
  expect(updated.stat.size).toBeGreaterThan(first.stat.size);
  expect(normalize.mock.calls.filter(([relative]) => relative === target.path)).toHaveLength(1);
  expect(f.gate.guard(cli).searchIdentity(target.path, createSearchPathSyntaxMemo())).toMatchObject({
    realRelative: target.path,
  });
  expect(normalize.mock.calls.filter(([relative]) => relative === target.path)).toHaveLength(2);
});
