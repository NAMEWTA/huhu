import { lstatSync, mkdirSync, mkdtempDisposableSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { readIndexBytes } from "../src/index/index-file-source.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, realpathSync: Object.assign(vi.fn(fs.realpathSync), { native: vi.fn(fs.realpathSync.native) }) };
});

test("同一真实读中只拼一次目录名，打开前、读前、读后都独立解析真实目录和根", () => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-read-directory-"));
  const root = realpathSync.native(temp.path);
  const dir = path.join(root, "Notes");
  mkdirSync(dir);
  const absolute = path.join(dir, "note.md");
  writeFileSync(absolute, "observed");
  const stat = lstatSync(absolute, { bigint: true });
  const native = vi.mocked(realpathSync.native);
  native.mockClear();
  const join = vi.spyOn(path, "join");
  try {
    const source = readIndexBytes(root, "Notes/note.md", stat);
    const joins = join.mock.calls.filter(([from, to]) => from === root && to === "Notes").length;
    expect(source?.kind === "text" && source.bytes.toString()).toBe("observed");
    expect(native.mock.calls.map(([name]) => name)).toEqual([dir, root, dir, root, dir, root]);
    expect(joins).toBe(1);
    native
      .mockImplementationOnce(() => dir)
      .mockImplementationOnce(() => root)
      .mockImplementationOnce(() => dir)
      .mockImplementationOnce(() => root)
      .mockImplementationOnce(() => root)
      .mockImplementationOnce(() => root);
    expect(readIndexBytes(root, "Notes/note.md", stat)).toBeUndefined();
  } finally {
    join.mockRestore();
  }
});
