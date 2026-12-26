import { mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { Vault, VaultIndex, type FileChange } from "../src/index.js";

test("同一真实索引的私有批次、发布、撤回、恢复与自写刷新保持同代数据及原磁盘字节", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-vault-index-owner-boundary-"));
  const vault = await Vault.open(dir.path, { create: true });
  const index = new VaultIndex(vault.root, vault.files);
  const source = "---\ntags: [ownerstage]\n---\n# Ordinary\nownerbatch [[target]]\n";
  const edited = "---\ntags: [owneredit]\n---\n# Edited\nownerlater\n";
  const changes: FileChange[] = Array.from({ length: 64 }, (_, i) => ({
    path: `ordinary/note-${String(i).padStart(3, "0")}.md`,
    change: "created",
  }));
  const first = changes[0]!.path;
  try {
    writeFileSync(path.join(vault.root, "target.md"), "# Target\nseedowner\n");
    expect(await index.build()).toBe(true);
    const generation = index.searchGeneration;
    const revision = index.treeRevision;
    mkdirSync(path.join(vault.root, "ordinary"));
    for (const row of changes) writeFileSync(path.join(vault.root, row.path), source);
    let before = 0;
    const pending = index.prepareWatchChanges(
      changes,
      () => true,
      () => {
        before++;
        expect(index.searchGeneration).toBe(generation);
        expect(index.treeRevision).toBe(revision);
        expect(index.entry(first)).toBeUndefined();
        expect(index.query("ownerbatch", { limit: 100 }).hits).toEqual([]);
      },
    );
    if (!pending) throw new Error("普通新建批次未进入私有准备");
    await pending;
    expect(before).toBe(1);
    expect(index.searchGeneration).not.toBe(generation);
    expect(index.treeRevision).toBeGreaterThan(revision);
    expect(
      index
        .entries("ordinary")
        .filter((entry) => entry.type === "file")
        .map((entry) => entry.path),
    ).toEqual(changes.map((row) => row.path));
    expect(index.query("ownerbatch", { limit: 100 }).hits).toHaveLength(64);
    expect(index.backlinks("target.md")).toHaveLength(64);
    expect(index.allTags()).toContainEqual({ tag: "ownerstage", count: 64 });
    expect(index.searchIncomplete).toBe(false);

    expect(index.invalidateVisibility(new Set([first]))).toBe(true);
    expect(index.query("ownerbatch", { limit: 100 }).hits).toHaveLength(63);
    expect(index.tagsOf(first)).toEqual([]);
    expect(index.entry(first)?.type).toBe("file");
    expect(readFileSync(path.join(vault.root, first), "utf8")).toBe(source);
    expect(index.invalidateVisibility(new Set())).toBe(true);
    expect(index.query("ownerbatch", { limit: 100 }).hits).toHaveLength(64);
    expect(index.tagsOf(first)).toEqual(["ownerstage"]);

    writeFileSync(path.join(vault.root, first), edited);
    expect(index.refreshPaths([first]).size).toBe(0);
    expect(index.query("ownerbatch", { limit: 100 }).hits).toHaveLength(63);
    expect(index.query("ownerlater").hits.map((row) => row.path)).toEqual([first]);
    expect(index.tagsOf(first)).toEqual(["owneredit"]);
    expect(index.backlinks("target.md")).toHaveLength(63);
    expect(index.searchCacheFailure).toBeUndefined();
  } finally {
    await index.close();
    await vault.close();
  }
  const reopened = await Vault.open(dir.path);
  const restored = new VaultIndex(reopened.root, reopened.files);
  try {
    expect(await restored.build()).toBe(true);
    expect(restored.query("ownerbatch", { limit: 100 }).hits).toHaveLength(63);
    expect(restored.query("ownerlater").hits.map((row) => row.path)).toEqual([first]);
    expect(restored.allTags()).toContainEqual({ tag: "ownerstage", count: 63 });
    expect(restored.tagsOf(first)).toEqual(["owneredit"]);
    expect(restored.backlinks("target.md")).toHaveLength(63);
    expect(restored.searchCacheFailure).toBeUndefined();
    for (const row of changes)
      expect(readFileSync(path.join(reopened.root, row.path), "utf8")).toBe(row.path === first ? edited : source);
  } finally {
    await restored.close();
    await reopened.close();
  }
});
