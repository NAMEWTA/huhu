import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("文档属性区随编辑器高度限制自身占用，溢出字段仍能滚动访问", () => {
  const css = readFileSync(new URL("../src/editor.css", import.meta.url), "utf8");
  const panel = css.match(/\.editor-ok-document\s*>\s*\.editor-ok-properties\s*\{([^}]*)\}/)?.[1];
  expect(panel).toMatch(/max-block-size:\s*50%/);
  expect(panel).toMatch(/overflow-y:\s*auto/);
});
