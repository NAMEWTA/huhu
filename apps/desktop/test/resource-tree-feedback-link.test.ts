import { mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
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

test("the actual Vite linker retains the same public owners through a workspace symlink or Windows junction", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "huhu-resource-tree-link-"));
  try {
    // Vite resolves the physical source path. Windows node:path inputs may also use
    // backslashes while Vite reports module IDs with forward slashes.
    const alias = path.join(directory, "checkout");
    await symlink(
      path.resolve(import.meta.dirname, "../../.."),
      alias,
      process.platform === "win32" ? "junction" : "dir",
    );
    const result = await linkResourceTree(alias);
    expect(result.entry).toBe(true);
    expect(result.modules).toEqual(
      expect.arrayContaining([
        "plugins/notes/src/ui/explorer/ResourceTree.tsx",
        "packages/ui/src/index.ts",
        "packages/workbench/src/index.ts",
        "packages/ui/src/components/feedback.tsx",
      ]),
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
