import path from "node:path";
import { expect, test } from "vitest";
import { linkResourceTree } from "./fixtures/link-resource-tree.mjs";

test("the shared Notes resource-tree entry statically links to its real public feedback provider", async () => {
  const result = await linkResourceTree(path.resolve(import.meta.dirname, "../../.."));
  expect(result.entry).toBe(true);
  expect(result.modules).toEqual(
    expect.arrayContaining([
      "plugins/notes/src/ui/explorer/ResourceTree.tsx",
      "packages/ui/src/index.ts",
      "packages/workbench/src/index.ts",
      "packages/ui/src/components/feedback.tsx",
    ]),
  );
});
