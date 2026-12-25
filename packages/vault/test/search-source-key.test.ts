import { createHash } from "node:crypto";
import { lstatSync, mkdtempDisposableSync, renameSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { searchFileKey, VaultIndex, type SearchAccess } from "../src/index.js";

const maxBytes = 10 * 1024 * 1024;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

test("排序来源验证返回本次文件键，包括同内容替换与回调摘要", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-source-key-"));
  const body = "common original";
  const rel = "text.md";
  const file = path.join(dir.path, rel);
  writeFileSync(file, body);
  const access = (dynamic = false, sha256?: string): SearchAccess => ({
    realRelative: rel,
    stat: lstatSync(file, { bigint: true }),
    dynamic,
    ...(sha256 !== undefined && { sha256 }),
  });
  const ix = new VaultIndex(dir.path);
  try {
    expect(ix.refreshPaths([rel])).toEqual(new Set());
    const initial = access();
    const oldKey = searchFileKey(initial.stat);
    for (const current of [initial, access(true), access(true, digest(body))])
      expect(ix.confirmedSearchFileKey(rel, current)).toBe(oldKey);
    expect(ix.confirmedSearchFileKey(rel, { ...initial, realRelative: "other.md" })).toBeUndefined();
    expect(ix.confirmedSearchFileKey("absent.md", { ...initial, realRelative: "absent.md" })).toBeUndefined();

    // 内容完全相同仍必须返回新身份，而不是原索引键。保留旧文件并改变时间以防文件系统重用身份。
    renameSync(file, path.join(dir.path, "previous.md"));
    writeFileSync(file, body);
    const time = new Date("2020-01-01T00:00:00Z");
    utimesSync(file, time, time);
    const liveKey = searchFileKey(access().stat);
    expect(liveKey).not.toBe(oldKey);
    for (const current of [access(), access(true), access(true, digest(body))])
      expect(ix.confirmedSearchFileKey(rel, current)).toBe(liveKey);

    const changed = "common changed!";
    writeFileSync(file, changed);
    for (const current of [access(), access(true), access(true, digest(changed))])
      expect(ix.confirmedSearchFileKey(rel, current)).toBeUndefined();
    truncateSync(file, maxBytes + 1);
    expect(ix.confirmedSearchFileKey(rel, access())).toBeUndefined();
  } finally {
    await ix.close();
  }
});

test("仅路径索引和超大文本也使用当前文件键，超大文本缩小后不再匹配旧来源", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-source-key-"));
  const asset = "image.bin";
  const large = "large.md";
  const access = (rel: string): SearchAccess => ({
    realRelative: rel,
    stat: lstatSync(path.join(dir.path, rel), { bigint: true }),
    dynamic: false,
  });
  writeFileSync(path.join(dir.path, asset), "a");
  writeFileSync(path.join(dir.path, large), "");
  truncateSync(path.join(dir.path, large), maxBytes + 1);
  const ix = new VaultIndex(dir.path);
  try {
    expect(ix.refreshPaths([asset, large])).toEqual(new Set());
    const originalAssetKey = searchFileKey(access(asset).stat);
    const originalLargeKey = searchFileKey(access(large).stat);
    expect(ix.confirmedSearchFileKey(asset, access(asset))).toBe(originalAssetKey);
    expect(ix.confirmedSearchFileKey(large, access(large))).toBe(originalLargeKey);
    writeFileSync(path.join(dir.path, asset), "changed");
    truncateSync(path.join(dir.path, large), maxBytes + 2);
    for (const [rel, previous] of [
      [asset, originalAssetKey],
      [large, originalLargeKey],
    ] as const) {
      const live = access(rel);
      const key = searchFileKey(live.stat);
      expect(key).not.toBe(previous);
      expect(ix.confirmedSearchFileKey(rel, live)).toBe(key);
    }
    truncateSync(path.join(dir.path, large), maxBytes);
    expect(ix.confirmedSearchFileKey(large, access(large))).toBeUndefined();
  } finally {
    await ix.close();
  }
});
