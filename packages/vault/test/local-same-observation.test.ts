import { lstatSync, mkdirSync, mkdtempDisposableSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { searchFileKey, Vault, VaultIndex } from "../src/index.js";

test("普通深层文件新增、编辑和改名后真实来源键、目录、标签和反向链接保持一致", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-local-projection-"));
  const vault = await Vault.open(dir.path, { create: true });
  const index = new VaultIndex(dir.path, vault.files);
  const main = "docs/sub/deep/note.md";
  const sibling = "docs/sub/other.md";
  const renamed = "docs/sub/deep/moved.md";
  const first = "---\ntags: [' first ', first, second]\n---\n# Note\nfirstword [[target]]\n";
  const later = "---\ntags: [changed, second]\n---\n# Note\nlaterword and a longer paragraph [[other]]\n";
  const current = (relative: string) => lstatSync(path.join(dir.path, relative), { bigint: true });
  const currentKey = (relative: string) => {
    const stat = current(relative);
    return index.confirmedSearchFileKey(relative, { realRelative: relative, stat, dynamic: false });
  };
  try {
    writeFileSync(path.join(dir.path, "target.md"), "a target");
    expect(await index.build()).toBe(true);
    mkdirSync(path.dirname(path.join(dir.path, main)), { recursive: true });
    writeFileSync(path.join(dir.path, main), first);
    writeFileSync(path.join(dir.path, sibling), "# Other\nanother note");
    index.applyChanges([
      { path: main, change: "created" },
      { path: sibling, change: "created" },
    ]);
    const folders = index
      .entries("docs")
      .filter((row) => row.type === "dir")
      .map((row) => row.path);
    expect(new Set(folders)).toEqual(new Set(["docs", "docs/sub", "docs/sub/deep"]));
    expect(folders).toHaveLength(3);
    const original = currentKey(main);
    expect(original).toBe(searchFileKey(current(main)));
    expect(index.query("firstword").hits.map((row) => row.path)).toEqual([main]);
    expect(index.tagsOf(main)).toEqual(["first", "second"]);
    expect(index.backlinks("target.md")).toEqual([{ path: main, title: "Note" }]);

    writeFileSync(path.join(dir.path, main), later);
    index.applyChanges([{ path: main, change: "modified" }]);
    expect(currentKey(main)).toBe(searchFileKey(current(main)));
    expect(currentKey(main)).not.toBe(original);
    expect(index.query("firstword").hits).toEqual([]);
    expect(index.query("laterword").hits.map((row) => row.path)).toEqual([main]);
    expect(index.tagsOf(main)).toEqual(["changed", "second"]);
    expect(index.backlinks("target.md")).toEqual([]);
    expect(index.backlinks(sibling)).toEqual([{ path: main, title: "Note" }]);

    renameSync(path.join(dir.path, main), path.join(dir.path, renamed));
    index.applyChanges([{ path: renamed, from: main, change: "renamed" }]);
    expect(index.entry(main)).toBeUndefined();
    expect(index.query("laterword").hits.map((row) => row.path)).toEqual([renamed]);
    expect(index.tagsOf(main)).toEqual([]);
    expect(index.tagsOf(renamed)).toEqual(["changed", "second"]);
    expect(currentKey(renamed)).toBe(searchFileKey(current(renamed)));
    expect(index.backlinks(sibling)).toEqual([{ path: renamed, title: "Note" }]);
    expect(index.searchIncomplete).toBe(false);
    expect(index.searchCacheFailure).toBeUndefined();
  } finally {
    await index.close();
    await vault.close();
  }
});
