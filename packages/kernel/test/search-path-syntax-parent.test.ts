import { normalizeRelPath } from "@huhu/vault";
import { expect, test } from "vitest";
import { createSearchPathSyntaxMemo, describeSearchPath, knowledgePathKey } from "../src/search-path-syntax.js";

function reference(relative: string) {
  const normalized = normalizeRelPath(relative),
    initial = knowledgePathKey(normalized);
  const end = initial.lastIndexOf("/");
  return { normalized, initial, parent: end < 0 ? "" : initial.slice(0, end) };
}
const attempt = (fn: () => unknown) => {
  try {
    return { result: fn() };
  } catch (error) {
    return { code: (error as { code?: string }).code, message: (error as Error).message };
  }
};

test("可复用的仅是已验证的原始父路径；大小写、Unicode、Windows 保留名和异常须逐项与标准函数一致", () => {
  const prefixes = [
    "Scoped/GROUP/",
    "Scoped/GROUP2/",
    "AA/one.dir/",
    "nEST/Case/Sub/",
    "",
    "./Scoped/GROUP/",
    "Scoped//GROUP/",
    "caf\u00e9/Scope/",
    "cafe\u0301/Scope/",
    "x/ΟΣ/",
    "x/İ/",
    "folder with spaces/",
    "q".repeat(256) + "/",
  ];
  const names = [
    "base.md",
    "A.TXT",
    "mixed-a_10.WIKI.md",
    ".hidden",
    "a#b.md",
    "song+2.md",
    "two..dots",
    "",
    ".",
    "..",
    "CON",
    "Con.md",
    "AUX.more.ext",
    "lPt9.txt",
    "COM10.ok",
    "NUL.",
    "a.",
    "trail ",
    "a:b",
    "x\\y",
    "a/b.txt",
    "one//two.md",
    "./legit.md",
    "é.md",
    "e\u0301.md",
    "I\u0307.md",
    "文件.md",
    "semi\n",
    "bad\0.md",
  ];
  const memo = createSearchPathSyntaxMemo();
  for (const prefix of prefixes) {
    for (const leaf of names) {
      const p = prefix + leaf;
      expect(attempt(() => describeSearchPath(p, memo))).toEqual(attempt(() => reference(p)));
    }
  }
});

test("循环复用父路径时，整个一万条基准路径的描述、次序及新请求隔离与独立计算一致", () => {
  const memo = createSearchPathSyntaxMemo();
  let last = "";
  for (let i = 0; i < 10_000; i++) {
    const tier = i < 100 ? 1 : i < 1000 ? 10 : i < 5000 ? 50 : 100;
    last = `Scoped/g${tier}/doc${String(i).padStart(5, "0")}.md`;
    expect(describeSearchPath(last, memo)).toEqual(reference(last));
  }
  expect(describeSearchPath(last, createSearchPathSyntaxMemo())).not.toBe(describeSearchPath(last, memo));
});
