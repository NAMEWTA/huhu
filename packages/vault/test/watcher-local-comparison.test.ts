import {
  fstatSync,
  lstatSync,
  mkdirSync,
  mkdtempDisposableSync,
  openSync,
  readSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { searchFileKey, SearchIndex, VaultIndex } from "../src/index.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    realpathSync: Object.assign(vi.fn(fs.realpathSync), { native: vi.fn(fs.realpathSync.native) }),
    lstatSync: vi.fn(fs.lstatSync),
    fstatSync: vi.fn(fs.fstatSync),
    openSync: vi.fn(fs.openSync),
    readSync: vi.fn(fs.readSync),
  };
});

test("普通新文件整批原子入索引时原物理目录及文件字节核验完全保留，等字符串不重复解析", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-ordinary-comparison-"));
  const root = realpathSync.native(dir.path);
  const folder = "notes/deep";
  const canonical = path.join(root, folder);
  mkdirSync(canonical, { recursive: true });
  expect(realpathSync.native(canonical)).toBe(canonical);
  const seed = { path: `${folder}/seed.md`, kind: "note", title: "seed", body: "sharedwatch seedonly\n", tags: "" };
  writeFileSync(path.join(root, seed.path), seed.body);
  const index = new VaultIndex(root);
  const reference = new SearchIndex();
  reference.upsert(seed);
  const docs = Array.from({ length: 40 }, (_, i) => {
    const title = `doc${String(39 - i).padStart(2, "0")}`;
    return { path: `${folder}/${title}.md`, kind: "note", title, body: `sharedwatch ${title}content\n`, tags: "" };
  });
  try {
    expect(await index.build()).toBe(true);
    for (const doc of docs) {
      writeFileSync(path.join(root, doc.path), doc.body);
      reference.upsert(doc);
    }
    const native = vi.mocked(realpathSync.native);
    const stat = vi.mocked(lstatSync);
    const handleStat = vi.mocked(fstatSync);
    const open = vi.mocked(openSync);
    const read = vi.mocked(readSync);
    for (const mock of [native, stat, handleStat, open, read]) mock.mockClear();
    // Spy only: the original implementation is still called for all differing
    // spellings. The assertion counts only the exact same native/logical pair.
    const relative = vi.spyOn(path, "relative");
    let identical = 0;
    try {
      index.applyChanges(docs.map((doc) => ({ path: doc.path, change: "created" })));
      identical = relative.mock.calls.filter(([a, b]) => a === canonical && b === canonical).length;
    } finally {
      relative.mockRestore();
    }
    const nativeInputs = docs.flatMap(() => Array.from({ length: 4 }, () => [canonical, root]).flat());
    expect(native.mock.calls.map(([value]) => value)).toEqual(nativeInputs);
    expect(native.mock.results.every(({ type }) => type === "return")).toBe(true);
    expect(stat.mock.calls.map(([value]) => value)).toEqual(
      docs.flatMap((doc) => [path.join(root, doc.path), path.join(root, doc.path)]),
    );
    expect(stat.mock.calls.every(([, options]) => typeof options === "object" && options?.bigint === true)).toBe(true);
    expect(open.mock.calls.map(([value]) => value)).toEqual(docs.map((doc) => path.join(root, doc.path)));
    const fds = open.mock.results.map(({ value }) => value);
    expect(handleStat.mock.calls.map(([fd]) => fd)).toEqual(fds.flatMap((fd) => [fd, fd]));
    expect(handleStat.mock.calls.every(([, options]) => options?.bigint === true)).toBe(true);
    // Real short reads are allowed; every accepted row must still consume the
    // complete source followed by EOF and both fresh post-read observations.
    let position = 0;
    const expectedPhysicalOrder: string[] = [];
    for (const [i, doc] of docs.entries()) {
      let bytes = 0;
      expectedPhysicalOrder.push("native", "native", "stat", "native", "native", "open", "fstat", "native", "native");
      for (;;) {
        expect(read.mock.calls[position]?.[0]).toBe(fds[i]);
        const result = read.mock.results[position++];
        expect(result?.type).toBe("return");
        if (!result || result.type !== "return") throw new Error("未取得完整真实文件读数");
        expectedPhysicalOrder.push("read");
        if (!result.value) break;
        bytes += result.value;
      }
      expect(bytes).toBe(Buffer.byteLength(doc.body));
      expectedPhysicalOrder.push("fstat", "stat", "native", "native");
    }
    expect(position).toBe(read.mock.calls.length);
    const timeline = (
      [
        ["native", native],
        ["stat", stat],
        ["open", open],
        ["fstat", handleStat],
        ["read", read],
      ] as const
    ).flatMap(([name, mock]) => mock.mock.invocationCallOrder.map((order) => ({ name, order })));
    expect(timeline.sort((a, b) => a.order - b.order).map(({ name }) => name)).toEqual(expectedPhysicalOrder);
    // Same actual path and same logical path strings need no normalization.
    // Before this change, normal filesystem observations made 4 * 40 such calls.
    expect(identical).toBe(0);
    expect(index.searchIncomplete).toBe(false);
    expect(index.query("sharedwatch", { limit: 100 }).hits).toEqual(reference.query("sharedwatch", { limit: 100 }));
    for (const doc of docs) {
      const actual = lstatSync(path.join(root, doc.path), { bigint: true });
      expect(index.confirmedSearchFileKey(doc.path, { realRelative: doc.path, stat: actual, dynamic: false })).toBe(
        searchFileKey(actual),
      );
    }
  } finally {
    reference.close();
    await index.close();
  }
});
