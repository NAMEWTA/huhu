import { expect, test } from "vitest";
import {
  changeDisplayIgnoreLiterals,
  parseDisplayLiteral,
  relocateDisplayIgnoreLiterals,
} from "../src/shared/display-literals.js";
import { compileDisplayIgnore, literalDisplayIgnoreRule } from "../src/shared/display-ignore.js";

test("移动精确锚定字面前缀，保留目录、反选含义、原后缀写法、空行和注释", () => {
  const before = [
    "\uFEFF/old/a b",
    "!/old/keep.md",
    "/old/sub/",
    "/older/file",
    "old/no",
    "/old/*.tmp",
    "/old/[xy]",
    "/old/a\\*b",
    "# /old/",
    "",
    "",
  ].join("\n");
  const next = relocateDisplayIgnoreLiterals(before, "old", "新 [集]");
  expect(next.split("\n")).toEqual([
    "\uFEFF/新\\ \\[集\\]/a b",
    "!/新\\ \\[集\\]/keep.md",
    "/新\\ \\[集\\]/sub/",
    "/older/file",
    "old/no",
    "/old/*.tmp",
    "/old/[xy]",
    "/新\\ \\[集\\]/a\\*b",
    "# /old/",
    "",
    "",
  ]);
  const matches = compileDisplayIgnore(next);
  expect(matches.isHidden("新 [集]/a*b", "file")).toBe(true);
  expect(matches.isHidden("新 [集]/ab", "file")).toBe(false);
  expect(matches.isHidden("old/x.tmp", "file")).toBe(true);
  expect(
    compileDisplayIgnore("/new/*\n" + relocateDisplayIgnoreLiterals("!/old/keep.md", "old", "new")).isHidden(
      "new/keep.md",
      "file",
    ),
  ).toBe(false);
});

test("单项与目录的可逆转义及逐项增删不破坏其他有序原文", () => {
  for (const path of ["项目/说明.md", "a/b c", "a/#note", "a/!draft", "a/x[y]", "a/x*y", "path/😀 "]) {
    for (const kind of ["file", "dir"] as const)
      expect(parseDisplayLiteral(literalDisplayIgnoreRule(path, kind))).toMatchObject({
        path,
        directory: kind === "dir",
        negative: false,
      });
  }
  const text = "# 注释\n*.log\n/one.md\n\n!/one.md\n/Other/\n";
  const changed = changeDisplayIgnoreLiterals(
    text,
    [{ path: "new#file", kind: "file" }],
    [{ path: "one.md", kind: "file" }],
  );
  expect(changed).toBe("# 注释\n*.log\n\n!/one.md\n/Other/\n/new\\#file\n");
  expect(changeDisplayIgnoreLiterals(changed, [{ path: "new#file", kind: "file" }], [])).toBe(changed);
  expect(changeDisplayIgnoreLiterals("/a\n", [], [{ path: "a", kind: "file" }])).toBe("");
  expect(() => changeDisplayIgnoreLiterals("", [{ path: "a", kind: "file" }], [{ path: "a", kind: "file" }])).toThrow();
});
