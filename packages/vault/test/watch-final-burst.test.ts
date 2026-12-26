import { mkdirSync, mkdtempDisposableSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test, vi } from "vitest";
import { SearchIndex, Vault, VaultIndex } from "../src/index.js";
import { IndexSourceReader } from "../src/index/index-file-source.js";
import { IndexWatchPreparation } from "../src/index/index-watch-preparation.js";

const term = (group: number) => "e2burstgroup" + String(group).padStart(3, "0") + "x";
const docs = Array.from({ length: 2000 }, (_, i) => {
  const group = Math.floor(i / 100);
  const id = String(i).padStart(4, "0");
  const title = "Burst " + id;
  return {
    group,
    title,
    path: "ExternalBurst/ext-" + id + ".md",
    text: "# " + title + "\n\n" + term(group) + " external " + id + "\n",
  };
});

function persisted(root: string) {
  const db = new DatabaseSync(path.join(root, ".huhu/cache/search.sqlite"), { readOnly: true });
  try {
    return db
      .prepare("SELECT path FROM corpus WHERE path LIKE 'ExternalBurst/%' ORDER BY path")
      .all()
      .map((row) => row.path);
  } finally {
    db.close();
  }
}

// Structural witness at the real index boundary, not a replacement for the
// separate external writer, native event stream and 20ms E2 heartbeat.
test("2,000 项新建在同一最终窗口逐项核实物理身份并整批发布，路径拼写不在该窗口内重复构造", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-window-"));
  const root = realpathSync.native(dir.path);
  mkdirSync(path.join(root, "ExternalBurst"));
  writeFileSync(path.join(root, "seed.md"), "ordinary existing seed\n");
  const vault = await Vault.open(root, { create: true });
  const index = new VaultIndex(root, vault.files);
  try {
    expect(await index.build()).toBe(true);
    const absolute = docs.map((doc) => path.join(root, doc.path));
    const target = new Set(absolute);
    const paths = docs.map((doc) => doc.path);
    const relative = new Set(paths);
    docs.forEach((doc, i) => writeFileSync(absolute[i]!, doc.text, { flag: "wx" }));
    const changes = paths.map((path) => ({ path, change: "created" as const }));
    const fallback = vi.spyOn(index, "applyChanges");
    const transaction = vi.spyOn(SearchIndex.prototype, "commitCreationBatch");
    const confirm = IndexWatchPreparation.prototype.confirmPreparedCreationRows;
    const key = IndexSourceReader.prototype.confirmedSourceKey;
    const verified: string[] = [];
    const files: string[] = [];
    const roots: unknown[] = [];
    let joins = 0;
    const final = vi.spyOn(IndexWatchPreparation.prototype, "confirmPreparedCreationRows").mockImplementation(function (
      this: IndexWatchPreparation,
      rows,
    ) {
      // Only count formatting before native confirmation. Any independent
      // full byte re-read on a weak host retains its own original path work.
      let inKey = false;
      const source = vi.spyOn(IndexSourceReader.prototype, "confirmedSourceKey").mockImplementation(function (
        this: IndexSourceReader,
        ...args
      ) {
        verified.push(args[0]);
        inKey = true;
        try {
          return key.apply(this, args);
        } finally {
          inKey = false;
        }
      });
      const join = path.join;
      const formatting = vi.spyOn(path, "join").mockImplementation((...parts) => {
        if (!inKey && parts[0] === root && parts[1] && relative.has(parts[1])) joins++;
        return join(...parts);
      });
      const native = vi.spyOn(realpathSync, "native");
      try {
        return confirm.call(this, rows);
      } finally {
        const calls = native.mock.calls;
        calls.forEach(([file], i) => {
          if (typeof file === "string" && target.has(file)) {
            files.push(file);
            roots.push(calls[i + 1]?.[0]);
          }
        });
        native.mockRestore();
        formatting.mockRestore();
        source.mockRestore();
      }
    });
    const generation = index.searchGeneration;
    const before = vi.fn(() => {
      expect(index.searchGeneration).toBe(generation);
      expect(index.entries("ExternalBurst").filter((entry) => entry.type === "file")).toEqual([]);
      expect(persisted(root)).toEqual([]);
    });
    const pending = index.prepareWatchChanges(changes, () => true, before);
    if (!pending) throw new Error("普通新建批次未进入私有准备");
    await pending;
    expect(fallback).not.toHaveBeenCalled();
    expect(final).toHaveBeenCalledOnce();
    expect(before).toHaveBeenCalledOnce();
    expect(transaction).toHaveBeenCalledOnce();
    expect(files).toEqual(absolute);
    expect(roots).toEqual(paths.map(() => root));
    expect(verified).toEqual(paths);
    expect(index.searchIncomplete).toBe(false);
    expect(persisted(root)).toEqual(paths);
    for (let group = 0; group < 20; group++) {
      const result = index.query(term(group), { kind: "note", limit: 200 });
      expect(result.indexing).toBe(false);
      expect(result.hits.map(({ path, title }) => [path, title]).sort()).toEqual(
        docs.filter((doc) => doc.group === group).map(({ path, title }) => [path, title]),
      );
    }
    expect(
      index
        .entries("ExternalBurst")
        .filter((entry) => entry.type === "file")
        .map((entry) => entry.path)
        .sort(),
    ).toEqual(paths);
    expect(absolute.map((file) => readFileSync(file, "utf8"))).toEqual(docs.map((doc) => doc.text));
    expect(joins).toBe(0);
  } finally {
    vi.restoreAllMocks();
    await index.close();
    await vault.close();
  }
}, 60000);
