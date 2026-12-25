import { expect, test } from "vitest";
import { compileDisplayIgnore } from "../src/shared/display-ignore.js";

const isHiddenPath = (path: string, rules: readonly string[]) =>
  compileDisplayIgnore(rules.join("\n")).isHidden(path, "file");

// The same four ordinary expectations first ran against the old path-prefix implementation.
test("B07 follows ordinary Git-style glob, anchored roots and negation", () => {
  expect(isHiddenPath("nested/x.tmp", ["*.tmp"])).toBe(true);
  expect(isHiddenPath("build/a.md", ["/build/"])).toBe(true);
  expect(isHiddenPath("out/z.md", ["out/*", "!out/keep.md"])).toBe(true);
  expect(isHiddenPath("out/keep.md", ["out/*", "!out/keep.md"])).toBe(false);
});
