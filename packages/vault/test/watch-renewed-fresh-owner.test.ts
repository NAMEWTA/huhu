import { createHash } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test, vi } from "vitest";
import {
  ReceiptLog,
  SearchIndex,
  tokenize,
  Vault,
  VaultIndex,
  VaultWatcher,
  type FileChange,
  type SearchDoc,
  type WatcherOptions,
} from "../src/index.js";
import { IndexWatchPreparation } from "../src/index/index-watch-preparation.js";

type Renewal = () => (() => boolean) | undefined;
type PrepareWithRenewal = (
  changes: FileChange[],
  current: () => boolean,
  beforeApply: () => void,
  renew?: Renewal,
) => Promise<void> | undefined;
type WatchOptions = WatcherOptions & {
  prepareChanges?: (changes: FileChange[], current: () => boolean, renew?: Renewal) => Promise<void> | undefined;
};

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
async function waitUntil(predicate: () => boolean) {
  const until = Date.now() + 10_000;
  while (!predicate() && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 10));
  expect(predicate()).toBe(true);
}
const seed: SearchDoc = {
  path: "seed.md",
  kind: "note",
  title: "seed",
  body: "sharedordinary originword\n",
  tags: "",
};
const fresh: SearchDoc[] = Array.from({ length: 64 }, (_, i) => {
  const title = "document" + String(i).padStart(3, "0");
  return { path: "new/" + title + ".md", kind: "note", title, body: "sharedordinary " + title + "\n", tags: "" };
});
const later: SearchDoc = {
  path: "later.md",
  kind: "note",
  title: "later",
  body: "sharedordinary laterword\n",
  tags: "",
};
const disk = (root: string) => {
  const db = new DatabaseSync(path.join(root, ".huhu/cache/search.sqlite"), { readOnly: true });
  try {
    return db.prepare("SELECT path, digest, terms FROM corpus ORDER BY path").all();
  } finally {
    db.close();
  }
};
function expectedCorpus(doc: SearchDoc) {
  const terms = JSON.stringify(
    [doc.title, doc.body, doc.tags, doc.path].map((value) => [...new Set(tokenize(value))].join(" ")),
  );
  const source = createHash("sha256").update(Buffer.from(doc.body)).digest();
  const metadata = JSON.stringify([doc.path, doc.kind, doc.id, doc.title, doc.tags]);
  return {
    path: doc.path,
    digest: createHash("sha256").update(source).update(metadata).update(terms).digest("hex"),
    terms,
  };
}
const sorted = (docs: SearchDoc[]) => docs.map(expectedCorpus).sort((a, b) => a.path.localeCompare(b.path, "en"));

test("后一真实原生普通文件事件只让已认领的新建批次私有观察续期一次，不同步重放整批或提前发布", async () => {
  using temporary = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-renewed-owner-"));
  const root = temporary.path;
  writeFileSync(path.join(root, seed.path), seed.body);
  mkdirSync(path.join(root, "new"));
  const vault = await Vault.open(root, { create: true });
  const index = new VaultIndex(root, vault.files);
  const reference = new SearchIndex();
  reference.upsert(seed);
  const entered = deferred(),
    release = deferred();
  let firstCurrent: (() => boolean) | undefined;
  let firstRows = 0;
  const stageBatches: string[][] = [];
  let renewRequests = 0;
  let renewedCurrent: (() => boolean) | undefined;
  const before = vi.fn();
  const published: string[] = [];
  const fallback = vi.spyOn(index, "applyChanges");
  const actualStage = IndexWatchPreparation.prototype.stageFreshCreation;
  // Pause only the first actual private read result, not a synthetic
  // index, parser, SQLite operation, source identity or native notification.
  const stage = vi.spyOn(IndexWatchPreparation.prototype, "stageFreshCreation").mockImplementation(async function (
    this: IndexWatchPreparation,
    ...args
  ) {
    const rows = await actualStage.apply(this, args);
    stageBatches.push(args[0].map(({ path: relative }) => relative));
    if (stageBatches.length === 1) {
      firstRows = rows?.length ?? 0;
      entered.resolve();
      await release.promise;
    }
    return rows;
  });
  // Calling an old three-argument implementation with an optional fourth
  // parameter is intentionally supported by this test-only type, so the
  // old product reaches the original real fallback and all original results.
  const prepare: PrepareWithRenewal = index.prepareWatchChanges.bind(index);
  const options: WatchOptions = {
    root,
    receipts: vault.files.receipts,
    batchMs: 150,
    renameWindowMs: 20,
    onChanges: (changes) => {
      index.applyChanges(changes);
      published.push(...changes.map(({ path: relative }) => relative));
    },
    prepareChanges: (changes, current, renew) => {
      if (changes.length < 32) return;
      firstCurrent = current;
      return prepare(changes, current, before, () => {
        renewRequests++;
        renewedCurrent = renew?.();
        return renewedCurrent;
      })?.then(() => {
        published.push(...changes.map(({ path: relative }) => relative));
      });
    },
  };
  const watcher = new VaultWatcher(options);
  try {
    await watcher.start((snapshot) => index.build(undefined, snapshot));
    expect(watcher.mode).toBe("native");
    expect(index.searchIncomplete).toBe(false);
    expect(disk(root)).toEqual(sorted([seed]));
    const generation = index.searchGeneration;
    for (const doc of fresh) writeFileSync(path.join(root, doc.path), doc.body);
    await waitUntil(() => !!firstCurrent && stageBatches.length > 0);
    await entered.promise;
    expect(firstRows).toBe(fresh.length);
    expect(new Set(stageBatches[0])).toEqual(new Set(fresh.map(({ path: relative }) => relative)));
    expect(firstCurrent?.()).toBe(true);
    expect(index.searchGeneration).toBe(generation);
    expect(index.query("sharedordinary", { allow: () => true, limit: 200 }).hits.map((row) => row.path)).toEqual([
      seed.path,
    ]);
    expect(disk(root)).toEqual(sorted([seed]));
    expect(published).toEqual([]);

    // A distinct ordinary native event arrives after the real private
    // observation has completed but before its old batch is published.
    writeFileSync(path.join(root, later.path), later.body);
    await waitUntil(() => firstCurrent?.() === false);
    expect(index.searchGeneration).toBe(generation);
    expect(disk(root)).toEqual(sorted([seed]));
    expect(published).toEqual([]);
    release.resolve();
    await waitUntil(() => published.includes(later.path) && fresh.every((doc) => published.includes(doc.path)));
    await watcher.close({ flush: true });

    // Both old and new must actually complete every ordinary file, preserve
    // event order, exact full BM25 and persisted token rows, before the new
    // bounded-preparation criterion is checked.
    expect(published).toHaveLength(fresh.length + 1);
    expect(new Set(published)).toEqual(new Set([...fresh, later].map(({ path: relative }) => relative)));
    expect(published.at(-1)).toBe(later.path);
    const docsByPath = new Map([...fresh, later].map((doc) => [doc.path, doc]));
    for (const relative of published) reference.upsert(docsByPath.get(relative)!);
    expect(index.query("sharedordinary", { allow: () => true, limit: 200 }).hits).toEqual(
      reference.query("sharedordinary", { allow: () => true, limit: 200 }),
    );
    expect(disk(root)).toEqual(sorted([seed, ...fresh, later]));
    expect(index.searchIncomplete).toBe(false);
    expect(before).toHaveBeenCalledOnce();
    expect(renewRequests).toBe(1);
    expect(renewedCurrent).toBeTypeOf("function");
    expect(stageBatches).toHaveLength(2);
    expect(stageBatches[1]).toEqual(stageBatches[0]);
    expect(
      fallback.mock.calls.filter(([changes]) => changes.some(({ path: relative }) => relative.startsWith("new/"))),
    ).toEqual([]);
  } finally {
    release.resolve();
    try {
      await watcher.close({ flush: true });
    } finally {
      stage.mockRestore();
      fallback.mockRestore();
      reference.close();
      await index.close();
      await vault.close();
    }
  }
}, 30_000);

test("原生批次续期只消费一次，正在等待时下一次真实轮询与stop仍否决且保持真实文件通知", async () => {
  using temporary = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-renew-fence-"));
  const release = deferred();
  let first: (() => boolean) | undefined;
  let renew: Renewal | undefined;
  const published: string[] = [];
  const receive = (changes: FileChange[]) => published.push(...changes.map(({ path: relative }) => relative));
  const options: WatchOptions = {
    root: temporary.path,
    receipts: new ReceiptLog(),
    batchMs: 10,
    onChanges: receive,
    prepareChanges: (changes, current, renewal) => {
      if (!changes.some(({ path: relative }) => relative === "one.md")) return;
      first = current;
      renew = renewal;
      return release.promise.then(() => {
        receive(changes);
      });
    },
  };
  const watcher = new VaultWatcher(options);
  let initialRenewalValid = false;
  let nextFenceInvalidated = false;
  let secondRenewDenied = false;
  let stoppedRenewDenied = false;
  try {
    await watcher.start();
    expect(watcher.mode).toBe("native");
    writeFileSync(path.join(temporary.path, "one.md"), "ordinary one\n");
    await waitUntil(() => !!first);
    expect(first?.()).toBe(true);
    writeFileSync(path.join(temporary.path, "two.md"), "ordinary two\n");
    await waitUntil(() => first?.() === false);
    const renewed = renew?.();
    initialRenewalValid = renewed?.() === true;
    // This actual public poll queues behind the admitted batch and advances
    // the existing eventRevision fence; the one consumed renewal may not
    // authorize another attempt.
    watcher.poll();
    nextFenceInvalidated = renewed?.() === false;
    secondRenewDenied = renew?.() === undefined;
    watcher.stopPreparing();
    stoppedRenewDenied = renew?.() === undefined;
    expect(published).toEqual([]);
    release.resolve();
    await watcher.close({ flush: true });
    // Old product reaches and preserves the original two actual events.
    expect(published).toEqual(["one.md", "two.md"]);
    expect(initialRenewalValid).toBe(true);
    expect(nextFenceInvalidated).toBe(true);
    expect(secondRenewDenied).toBe(true);
    expect(stoppedRenewDenied).toBe(true);
  } finally {
    release.resolve();
    await watcher.close({ flush: true });
  }
}, 30_000);
