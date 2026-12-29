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
  const next = relocateDisplayIgnoreLiterals(before, "old", "新 [集]", true);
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
    compileDisplayIgnore("/new/*\n" + relocateDisplayIgnoreLiterals("!/old/keep.md", "old", "new", true)).isHidden(
      "new/keep.md",
      "file",
    ),
  ).toBe(false);
});

test("B07 移动文件与目录时区分目录限定、否定规则和转义后的后代", () => {
  const text = "/a\\ b/\n!/a\\ b/\n/a\\ b/c\n!/a\\ b/c\n/a\\ b\n!/a\\ b";
  expect(relocateDisplayIgnoreLiterals(text, "a b", "d", false)).toBe(
    "/a\\ b/\n!/a\\ b/\n/a\\ b/c\n!/a\\ b/c\n/d\n!/d",
  );
  expect(relocateDisplayIgnoreLiterals(text, "a b", "d", true)).toBe("/d/\n!/d/\n/d/c\n!/d/c\n/d\n!/d");
});

test("B07 目录字面项按实际类型移除，不误删文件同名的目录限定规则", () => {
  const dir = { path: "out", kind: "dir" } as const;
  const text = "/out\n/out/\n!/out/keep.md\n/out-2\n/out/*\n# /out\n";
  expect(changeDisplayIgnoreLiterals(text, [], [dir])).toBe("!/out/keep.md\n/out-2\n/out/*\n# /out\n");
  expect(changeDisplayIgnoreLiterals("/out\n", [dir], [])).toBe("/out\n");
  expect(changeDisplayIgnoreLiterals("/out/\n/out", [], [{ path: "out", kind: "file" }])).toBe("/out/");
  expect(changeDisplayIgnoreLiterals("/out/\n/out", [], [{ path: "out", kind: "symlink" }])).toBe("/out/");
});

test("B07 移除多项后保留后续行首的字面 BOM，包括与原首行相同的文本", () => {
  const removed = [{ path: "a.md", kind: "file" }] as const;
  for (const text of ["/a.md\n/a.md\n\uFEFF保留.md", "\uFEFF/a.md\n\uFEFF/a.md"]) {
    const kept = changeDisplayIgnoreLiterals(text, [], removed);
    expect(kept).toBe("\n" + text.split("\n").at(-1));
    for (const name of ["保留.md", "\uFEFF保留.md"]) {
      expect(compileDisplayIgnore(kept).isHidden(name, "file")).toBe(compileDisplayIgnore(text).isHidden(name, "file"));
    }
  }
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
