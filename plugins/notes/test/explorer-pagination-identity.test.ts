import type { VaultListEntry, VaultListOutput } from "@huhu/contracts";
import { listDir } from "@huhu/vault";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import {
  createFilesDeps,
  folderFileCounts,
  indexedFolderCounts,
  LIST_PAGE_LIMIT,
  type EngineLike,
  type ListedDirState,
} from "../src/ui/explorer/filesDeps.js";
import { displayHidden, showAllDisplayEntries, type DisplayHidden } from "../src/ui/explorer/displayRules.js";
import { checkedTreePaths } from "../src/ui/explorer/tree-path-actions.js";
import { compileDisplayIgnore } from "../src/shared/display-ignore.js";

type Request = { dir: string; cursor?: string; limit: number; purpose: string; includeProtected: boolean };
function pageEngine(pages: (request: Request) => VaultListOutput, hidden: DisplayHidden = showAllDisplayEntries) {
  const requests: Request[] = [];
  const loaded = new Map<string, ListedDirState>();
  const engine: EngineLike = {
    async call<T>(capability: string, input?: unknown): Promise<T> {
      expect(capability).toBe("vault.list");
      const request = input as Request;
      expect(request).toMatchObject({ limit: LIST_PAGE_LIMIT, purpose: "workbench-files", includeProtected: false });
      requests.push(request);
      return pages(request) as T;
    },
  };
  const deps = createFilesDeps({
    engine,
    isDisplayHidden: hidden,
    getShowHidden: () => false,
    beforeMutate: async () => true,
    onMoved: () => {},
    onListed: (dir, value) => loaded.set(dir, value),
    getRoot: () => "/synthetic-vault",
  });
  return { deps, requests, loaded };
}
const file = (name: string, parent: string, mtimeMs = 1): VaultListEntry => ({
  kind: "file",
  name,
  path: parent + "/" + name,
  size: 1,
  mtimeMs,
});
const dir = (name: string, parent: string): VaultListEntry => ({
  kind: "dir",
  name,
  path: parent + "/" + name,
});
const indexOf = (entries: readonly VaultListEntry[]) =>
  entries.flatMap((entry) => (entry.kind === "symlink" ? [] : [{ path: entry.path, type: entry.kind }]));

test("B08 ordinary directory-to-file change between real cursor pages is counted once and keeps the ancestor lower bound", async () => {
  // Only an owned synthetic directory, and three tiny legal cursor pages.
  // The production client requests 2000; recorded two-entry pages let the
  // ordinary cursor/kind boundary be observed without 2001 real files.
  const root = mkdtempSync(path.join(tmpdir(), "huhu-b08-list-identity-"));
  const parent = "outer/parent";
  const replaced = parent + "/zz.md";
  try {
    for (const [rel, body] of [
      [parent + "/a.md", "a"],
      [parent + "/hidden.tmp", "hidden"],
      [parent + "/keep.tmp", "keep"],
      [replaced + "/old.md", "original child"],
      ["outer/sibling/only.md", "sibling"],
    ] as const) {
      mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      writeFileSync(path.join(root, rel), body);
    }
    const outerPage = listDir(root, "outer");
    const capturedIndex = [
      ...outerPage.entries,
      ...listDir(root, parent).entries,
      ...listDir(root, replaced).entries,
      ...listDir(root, "outer/sibling").entries,
    ];
    const first = listDir(root, parent, { limit: 2 });
    expect(first.entries.map(({ path, kind }) => [path, kind])).toEqual([
      [replaced, "dir"],
      [parent + "/a.md", "file"],
    ]);
    expect(first.nextCursor).toBe("1:a.md");

    // A normal move out of the folder, then a same-name ordinary file. The
    // original child remains intact outside the displayed branch.
    renameSync(path.join(root, replaced), path.join(root, "retired-original"));
    writeFileSync(path.join(root, replaced), "replacement file");
    const middle = listDir(root, parent, { limit: 2, cursor: first.nextCursor });
    expect(middle.entries.map(({ path }) => path)).toEqual([parent + "/hidden.tmp", parent + "/keep.tmp"]);
    expect(middle.nextCursor).toBe("1:keep.tmp");
    const last = listDir(root, parent, { limit: 2, cursor: middle.nextCursor });
    expect(last.entries.map(({ path, kind }) => [path, kind])).toEqual([[replaced, "file"]]);
    expect(last.nextCursor).toBeUndefined();
    expect(last.total).toBe(4);
    expect(readFileSync(path.join(root, "retired-original", "old.md"), "utf8")).toBe("original child");

    const hidden = displayHidden(compileDisplayIgnore("*.tmp\n!outer/parent/keep.tmp"));
    const { deps, requests, loaded } = pageEngine((request) => {
      expect(request.dir).toBe(parent);
      if (request.cursor === undefined) return first;
      if (request.cursor === first.nextCursor) return middle;
      if (request.cursor === middle.nextCursor) return last;
      throw new Error("意外的目录游标");
    }, hidden);
    const result = await deps.list(parent);
    expect(requests.map(({ cursor }) => cursor)).toEqual([undefined, first.nextCursor, middle.nextCursor]);
    expect.soft(result.entries.map(({ path, kind }) => [path, kind])).toEqual([
      [parent + "/a.md", "file"],
      [parent + "/hidden.tmp", "file"],
      [parent + "/keep.tmp", "file"],
      [replaced, "file"],
    ]);
    expect.soft(result.truncated).toBe(true);
    expect.soft(loaded.get(parent)).toEqual(result);
    loaded.set("outer", { entries: outerPage.entries, truncated: false });
    const indexed = indexedFolderCounts(indexOf(capturedIndex), hidden);
    const count = folderFileCounts(indexed, loaded, hidden, null);
    expect.soft(count(parent)).toBe("3+");
    expect.soft(count("outer")).toBe("4+");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("B08 repeated ordinary file metadata across page receipts remains one exact tagged item", async () => {
  const parent = "outer";
  const a = file("a.md", parent, 1);
  const b = file("b.md", parent);
  const c = file("c.md", parent);
  const updated = file("a.md", parent, 2);
  // Synthetic replayed same-kind receipt, not a claim that stable listDir
  // returns same-kind duplicates under an unchanged directory.
  const { deps, loaded } = pageEngine((request) => {
    if (request.cursor === undefined) return { entries: [a, b], nextCursor: "1:b.md" };
    expect(request.cursor).toBe("1:b.md");
    return { entries: [updated, c] };
  });
  const result = await deps.list(parent);
  expect.soft(result.entries.map(({ path, mtimeMs }) => [path, mtimeMs])).toEqual([
    [updated.path, 2],
    [b.path, 1],
    [c.path, 1],
  ]);
  expect.soft(result.truncated).toBe(true);
  const matching = new Set([a.path]);
  const hidden = displayHidden(compileDisplayIgnore("/outer/c.md"));
  const indexed = indexedFolderCounts(indexOf([a, b, c]), hidden, matching);
  expect.soft(folderFileCounts(indexed, loaded, hidden, matching)(parent)).toBe("1+");
});

test("B08 duplicate same-page receipt keeps the latest metadata and ordinary directory-first order", async () => {
  const parent = "outer";
  const latest = file("zz.md", parent, 5);
  const { deps, loaded } = pageEngine(() => ({
    entries: [dir("zz.md", parent), dir("real", parent), file("a.md", parent), latest],
  }));
  const result = await deps.list(parent);
  expect.soft(result.entries.map(({ path, kind, mtimeMs }) => [path, kind, mtimeMs])).toEqual([
    [parent + "/real", "dir", undefined],
    [parent + "/a.md", "file", 1],
    [latest.path, "file", 5],
  ]);
  expect.soft(result.truncated).toBe(true);
  expect.soft(loaded.get(parent)).toEqual(result);
});

test("B08 complete ordinary pages preserve order and same basenames in different directories count independently", async () => {
  const a = dir("a", "outer");
  const b = dir("b", "outer");
  const aNote = file("same.md", a.path);
  const bNote = file("same.md", b.path);
  const hidden = displayHidden(compileDisplayIgnore("/outer/b/same.md\n!/outer/b/same.md"));
  const { deps, loaded, requests } = pageEngine((request) => {
    if (request.dir === "outer") return request.cursor ? { entries: [b] } : { entries: [a], nextCursor: "0:a" };
    if (request.dir === a.path) return { entries: [aNote] };
    if (request.dir === b.path) return { entries: [bNote] };
    throw new Error("意外的目录路径");
  }, hidden);
  const result = await deps.list("outer");
  expect(result.entries.map(({ path }) => path)).toEqual([a.path, b.path]);
  expect(result.truncated).toBe(false);
  expect((await deps.list(a.path)).entries.map(({ path }) => path)).toEqual([aNote.path]);
  expect((await deps.list(b.path)).entries.map(({ path }) => path)).toEqual([bNote.path]);
  expect(requests.map(({ dir }) => dir)).toEqual(["outer", "outer", a.path, b.path]);
  const matching = new Set([aNote.path, bNote.path]);
  const indexed = indexedFolderCounts(indexOf([a, b, aNote, bNote]), hidden, matching);
  expect(folderFileCounts(indexed, loaded, hidden, matching)("outer")).toBe("2");
  expect(folderFileCounts(indexed, loaded, hidden, matching)(a.path)).toBe("1");
  expect(folderFileCounts(indexed, loaded, hidden, matching)(b.path)).toBe("1");
});

test("B08 ordinary dot directory-to-file change crosses a real cursor and preserves the lower bound", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-b08-dot-list-identity-"));
  const parent = "outer";
  const swapped = parent + "/.swap.md";
  try {
    mkdirSync(path.join(root, swapped), { recursive: true });
    writeFileSync(path.join(root, swapped, "old.md"), "original child");
    writeFileSync(path.join(root, parent, "tail.md"), "tail");
    const first = listDir(root, parent, { limit: 1 });
    expect(first.entries.map(({ path, kind }) => [path, kind])).toEqual([[swapped, "dir"]]);
    expect(first.nextCursor).toBe("0:.swap.md");
    renameSync(path.join(root, swapped), path.join(root, "retired-original"));
    writeFileSync(path.join(root, swapped), "now an ordinary dot file");
    const middle = listDir(root, parent, { limit: 1, cursor: first.nextCursor });
    expect(middle.entries.map(({ path, kind }) => [path, kind])).toEqual([[swapped, "file"]]);
    expect(middle.nextCursor).toBe("1:.swap.md");
    const last = listDir(root, parent, { limit: 1, cursor: middle.nextCursor });
    expect(last.entries.map(({ path }) => path)).toEqual([parent + "/tail.md"]);
    expect(last.nextCursor).toBeUndefined();
    expect(last.total).toBe(2);
    expect(readFileSync(path.join(root, "retired-original", "old.md"), "utf8")).toBe("original child");

    const { deps, loaded, requests } = pageEngine((request) => {
      expect(request.dir).toBe(parent);
      if (request.cursor === undefined) return first;
      if (request.cursor === first.nextCursor) return middle;
      if (request.cursor === middle.nextCursor) return last;
      throw new Error("意外的目录游标");
    });
    const result = await deps.list(parent);
    expect(requests.map(({ cursor }) => cursor)).toEqual([undefined, "0:.swap.md", "1:.swap.md"]);
    expect(result.entries.map(({ path, kind }) => [path, kind])).toEqual([
      [swapped, "file"],
      [parent + "/tail.md", "file"],
    ]);
    expect.soft(result.truncated).toBe(true);
    expect.soft(folderFileCounts(undefined, loaded, showAllDisplayEntries, null)(parent)).toBe("2+");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("B08 defense: a repeated receipt with no exact protected projection removes the previous visible metadata", async () => {
  // Schema-valid synthetic receipts; current vault.list with workbench-files
  // omits ordinary protected rows and always marks actual .agents projection.
  // This tests rejection in the aggregation, not an alternative authorization.
  const parent = ".agents/docs";
  const previous: VaultListEntry = { ...file("a.md", parent, 17), protected: "agents", agentsAccess: "text" };
  const previousOther: VaultListEntry = { ...file("b.md", parent, 18), protected: "agents", agentsAccess: "metadata" };
  const noProjection: VaultListEntry = { ...file("a.md", parent, 19), protected: "agents" };
  const denied: VaultListEntry = { ...file("b.md", parent, 20), protected: "internal" };
  const keep: VaultListEntry = { ...file("c.md", parent), protected: "agents", agentsAccess: "text" };
  const { deps, loaded } = pageEngine((request) => {
    if (request.cursor === undefined) return { entries: [previous, previousOther], nextCursor: "1:b.md" };
    expect(request.cursor).toBe("1:b.md");
    return { entries: [noProjection, denied, keep] };
  });
  const result = await deps.list(parent);
  expect
    .soft(result.entries.map(({ path, mtimeMs, agentsAccess }) => [path, mtimeMs, agentsAccess]))
    .toEqual([[keep.path, keep.mtimeMs, "text"]]);
  expect.soft(result.truncated).toBe(true);
  expect.soft(loaded.get(parent)).toEqual(result);
  expect.soft(folderFileCounts(undefined, loaded, showAllDisplayEntries, null)(parent)).toBe("1+");
});

test("B08 defense: a later filtered dot directory removes the same-path old ordinary dot file", async () => {
  // Schema-valid synthetic replay: an actual directory-first cursor places
  // a file-to-directory change before that old file cursor. It would not
  // normally return on the later page.
  const parent = "outer";
  const previous = file(".swap.md", parent, 17);
  const filtered = dir(".swap.md", parent);
  const keep = file("tail.md", parent);
  const { deps, loaded } = pageEngine((request) => {
    if (request.cursor === undefined) return { entries: [previous], nextCursor: "1:.swap.md" };
    expect(request.cursor).toBe("1:.swap.md");
    return { entries: [filtered, keep] };
  });
  const result = await deps.list(parent);
  expect.soft(result.entries.map(({ path }) => path)).toEqual([keep.path]);
  expect.soft(result.truncated).toBe(true);
  expect.soft(folderFileCounts(undefined, loaded, showAllDisplayEntries, null)(parent)).toBe("1+");
});

test("B08 unique filtered rows and authorized ordinary rows do not mark complete pages partial", async () => {
  const parent = "outer";
  const actual = file("a.md", parent);
  const dot = dir(".hidden", parent);
  const denied: VaultListEntry = { ...dir("node_modules", parent), protected: "dependency" };
  const { deps, loaded } = pageEngine((request) => {
    if (request.cursor === undefined) return { entries: [dot, denied], nextCursor: "0:node_modules" };
    expect(request.cursor).toBe("0:node_modules");
    return { entries: [actual] };
  });
  const result = await deps.list(parent);
  expect(result.entries.map(({ path }) => path)).toEqual([actual.path]);
  expect(result.truncated).toBe(false);
  expect(folderFileCounts(undefined, loaded, showAllDisplayEntries, null)(parent)).toBe("1");
});

test("B09 选区中的同一路径跨页身份变化拒绝整批，旁项仍可单独核对", async () => {
  const stable = file("keep.md", "docs");
  const changed = file("swap.md", "docs");
  const { deps, loaded } = pageEngine(({ cursor }) =>
    cursor ? { entries: [{ ...changed, mtimeMs: 2 }] } : { entries: [stable, changed], nextCursor: "second" },
  );
  const options = { list: deps.inspectDirectory, current: () => true, allowed: () => true };
  await expect(checkedTreePaths([stable.path, changed.path], options)).rejects.toThrow();
  await expect(checkedTreePaths([stable.path], options)).resolves.toEqual([stable.path]);
  expect(loaded.size).toBe(0);
  const visible = await deps.list("docs");
  expect(visible.truncated).toBe(true);
  expect(visible.entries.map(({ path }) => path)).toEqual([stable.path, changed.path]);
});
