import { afterEach, expect, test, vi } from "vitest";
import { codeRanges } from "../src/markdown/codeRanges.js";
import { parseWikiLinks } from "../src/index/links.js";

vi.mock("../src/markdown/codeRanges.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/markdown/codeRanges.js")>();
  return { ...actual, codeRanges: vi.fn(actual.codeRanges) };
});

afterEach(() => {
  vi.clearAllMocks();
});

test("没有开括号的批量普通笔记无需扫描代码区域，仍无任何双链", () => {
  // 与 E2 外部新增批的正文结构一致，不改变原始性能验收的规模或驱动。
  for (let i = 0; i < 2_000; i++) {
    const n = String(i).padStart(4, "0");
    const group = String(Math.floor(i / 100)).padStart(3, "0");
    expect(parseWikiLinks(`# Burst ${n}\n\ne2burstgroup${group}x external ${n}\n`)).toEqual([]);
  }
  expect(codeRanges).not.toHaveBeenCalled();
});

test("有双链候选仍按原代码区域语义扫描", () => {
  const markdown = [
    "```md",
    "[[fenced]]",
    "```",
    "",
    "    [[indented]]",
    "",
    "`[[inline]]`",
    "[[target#Heading|alias]]",
  ].join("\n");
  expect(parseWikiLinks(markdown)).toEqual([
    { target: "target", alias: "alias", heading: "Heading" },
  ]);
  expect(codeRanges).toHaveBeenCalledTimes(1);
});

test("没有原始连续双开括号时，剔除行内代码仍可形成双链", () => {
  const markdown = "[`x`[joined]]";
  expect(markdown).not.toContain("[[");
  expect(parseWikiLinks(markdown)).toEqual([{ target: "joined", alias: null, heading: null }]);
  expect(codeRanges).toHaveBeenCalledTimes(1);
});
