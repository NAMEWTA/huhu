import { expect, test } from "vitest";
import { buildDiffRows, buildPatchRows, prepareTextReview } from "../src/components/review-diff-model.js";

test("严格比较保留CRLF与末尾换行差异，行序和原始可见字节不丢", () => {
  const before = "  a \r\nb",
    after = "a\nb\n";
  expect(buildDiffRows(before, after)).toEqual({
    added: 2,
    removed: 2,
    split: [
      { kind: "change", left: 1, right: 1, old: "  a \r", new: "a" },
      { kind: "change", left: 2, right: 2, old: "b", new: "b" },
    ],
    unified: [
      { kind: "remove", left: 1, text: "  a \r" },
      { kind: "remove", left: 2, text: "b" },
      { kind: "add", right: 1, text: "a" },
      { kind: "add", right: 2, text: "b" },
    ],
  });
});

test("空白忽略只影响匹配，原始输入保留，匹配后显示仍使用右版本的真实行", () => {
  const before = "  a \r\nb",
    after = "a\nb\n";
  const prepared = prepareTextReview(before, after, true);
  expect(prepared.before).toBe(before);
  expect(prepared.after).toBe(after);
  expect(prepared.ignoreWhitespace).toBe(true);
  expect(prepared.result).toEqual({
    added: 0,
    removed: 0,
    split: [
      { kind: "same", left: 1, right: 1, old: "a", new: "a" },
      { kind: "same", left: 2, right: 2, old: "b", new: "b" },
    ],
    unified: [
      { kind: "same", left: 1, right: 1, text: "a" },
      { kind: "same", left: 2, right: 2, text: "b" },
    ],
  });
});

test("插入与EOF改动保留真实原行号，Git hunk 继续使用原始Git行号", () => {
  expect(buildDiffRows("line1\nsame\nlast", "line1\ninsert\nsame\nlast\n")).toMatchObject({
    added: 2,
    removed: 1,
    split: [
      { kind: "same", left: 1, right: 1, old: "line1", new: "line1" },
      { kind: "add", left: null, right: 2, new: "insert" },
      { kind: "same", left: 2, right: 3, old: "same", new: "same" },
      { kind: "change", left: 3, right: 4, old: "last", new: "last" },
    ],
  });
  expect(buildPatchRows("--- a/x\n+++ b/x\n@@ -7,2 +7,2 @@\n keep\n-old\n+new\n")).toMatchObject({
    added: 1,
    removed: 1,
    split: [
      { kind: "same", left: 7, right: 7, old: "keep", new: "keep" },
      { kind: "change", left: 8, right: 8, old: "old", new: "new" },
    ],
  });
});

test("原双版本字符预算仍是800,000且返回原提示，不能以忽略空白扩大预算", () => {
  const text = "x".repeat(400001);
  expect(prepareTextReview(text, text, true).result).toEqual({
    error: "文档较大，双版本合计超过 800,000 字符；请下载原文，使用本地差异工具审阅。",
  });
});
