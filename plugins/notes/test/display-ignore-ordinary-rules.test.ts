import { expect, test } from "vitest";
import { isHiddenPath } from "../src/ui/explorer/hiddenPaths.js";

// First-red witness only, before the old path-prefix API is removed.
test("B07 currently cannot evaluate ordinary Git-style glob, anchored roots and negation", () => {
  expect(isHiddenPath("nested/x.tmp", ["*.tmp"])).toBe(true);
  expect(isHiddenPath("build/a.md", ["/build/"])).toBe(true);
  expect(isHiddenPath("out/z.md", ["out/*", "!out/keep.md"])).toBe(true);
  expect(isHiddenPath("out/keep.md", ["out/*", "!out/keep.md"])).toBe(false);
});
