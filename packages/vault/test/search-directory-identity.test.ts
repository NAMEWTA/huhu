import { lstatSync, mkdirSync, mkdtempDisposableSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import * as identity from "../src/search-identity-path.js";
import { IndexSourceReader, readIndexBytes } from "../src/index/index-file-source.js";

test("同一真实读中只拼一次目录名，打开前、读前、读后都独立解析真实目录和根", () => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-read-directory-"));
  const root = realpathSync.native(temp.path);
  const dir = path.join(root, "Notes");
  mkdirSync(dir);
  const absolute = path.join(dir, "note.md");
  writeFileSync(absolute, "observed");
  const stat = lstatSync(absolute, { bigint: true });
  const resolve = vi.spyOn(identity, "resolveSearchIdentityPath");
  const join = vi.spyOn(path, "join");
  try {
    const source = readIndexBytes(root, "Notes/note.md", stat);
    const joins = join.mock.calls.filter(([from, to]) => from === root && to === "Notes").length;
    expect(source?.kind === "text" && source.bytes.toString()).toBe("observed");
    expect(resolve.mock.calls.map(([name]) => name)).toEqual([dir, root, dir, root, dir, root]);
    expect(joins).toBe(1);
    resolve
      .mockImplementationOnce(() => dir)
      .mockImplementationOnce(() => root)
      .mockImplementationOnce(() => dir)
      .mockImplementationOnce(() => root)
      .mockImplementationOnce(() => root)
      .mockImplementationOnce(() => root);
    expect(readIndexBytes(root, "Notes/note.md", stat)).toBeUndefined();
  } finally {
    resolve.mockRestore();
    join.mockRestore();
  }
});

test("读取时路径确认失败不重试，缺失父目录仍按 Node 的 ENOENT 分类", () => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-index-missing-"));
  const root = realpathSync.native(temp.path);
  const absolute = path.join(root, "note.md");
  writeFileSync(absolute, "before");
  const stat = lstatSync(absolute, { bigint: true });
  const resolve = vi.spyOn(identity, "resolveSearchIdentityPath");
  try {
    const reader = new IndexSourceReader(root, undefined);
    expect(reader.statPath("missing/note.md")).toBeUndefined();
    expect(resolve).not.toHaveBeenCalled();
    const failure = new Error("unverifiable parent");
    resolve.mockImplementationOnce(() => {
      throw failure;
    });
    expect(() => readIndexBytes(root, "note.md", stat)).toThrow(failure);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(readIndexBytes(root, "note.md", stat)?.kind).toBe("text");
  } finally {
    resolve.mockRestore();
  }
});
