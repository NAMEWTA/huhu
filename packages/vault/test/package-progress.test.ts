import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { zipSync } from "fflate";
import { afterEach, expect, test } from "vitest";
import { AUTOMATION_DATABASE_PATH, exportPackage, importPackage, PACKAGE_MANIFEST } from "../src/index.js";

// Independent expected observation shape: the tests-first source reaches
// the original actual export/import calls even before the shared DTO exists.
type PackageByteProgress =
  | { phase: "compress" | "checksum"; processedBytes: number; totalBytes: null }
  | { phase: "unpack"; processedBytes: number; totalBytes: number }
  | { phase: "finalize" };

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function fixture() {
  const dir = mkdtempSync(path.join(tmpdir(), "huhu-package-progress-"));
  dirs.push(dir);
  const root = path.join(dir, "vault");
  mkdirSync(path.join(root, ".huhu"), { recursive: true });
  const metadata = Buffer.from(
    JSON.stringify({
      kind: "huhu-vault",
      id: "vault-abc123",
      name: "合成进度库",
      description: "",
      formatVersion: 1,
      createdAt: "2026-11-10T00:00:00Z",
    }),
  );
  writeFileSync(path.join(root, ".huhu/vault.json"), metadata);
  const contents = Buffer.alloc(2 * 1024 * 1024 + 37, 41);
  writeFileSync(path.join(root, "payload.bin"), contents);
  const local = path.join(root, AUTOMATION_DATABASE_PATH);
  mkdirSync(path.dirname(local), { recursive: true });
  writeFileSync(local, "本机计划库不参加导出");
  return { dir, root, metadata, contents };
}
const samples = (list: PackageByteProgress[]) => (value: PackageByteProgress) => {
  list.push(value);
};
test("真实压缩逐块计量无伪造分母，清单精确还原已验证内容字节，发布不是字节进度", async () => {
  const f = fixture(),
    output = path.join(f.dir, "output.zip"),
    target = path.join(f.dir, "restored");
  const encoded: PackageByteProgress[] = [];
  const result = await exportPackage(f.root, output, { onProgress: samples(encoded) });
  const expected = result.files.reduce((sum, file) => sum + file.size, 0);
  const compress = encoded.filter(
    (value): value is PackageByteProgress & { phase: "compress" } => value.phase === "compress",
  );
  expect(compress.length).toBeGreaterThan(2);
  expect(compress.map((value) => value.totalBytes)).toEqual(compress.map(() => null));
  expect(compress.map((value) => value.processedBytes)).toEqual(
    [...new Set(compress.map((value) => value.processedBytes))].sort((a, b) => a - b),
  );
  expect(compress.at(-1)?.processedBytes).toBe(expected);
  expect(result.files.map((file) => file.path)).not.toContain(AUTOMATION_DATABASE_PATH);
  expect(encoded.at(-1)).toEqual({ phase: "finalize" });

  const decoded: PackageByteProgress[] = [];
  await importPackage(output, target, { signal: new AbortController().signal, onProgress: samples(decoded) });
  const unpack = decoded.filter((value) => value.phase === "unpack");
  expect(unpack[0]).toEqual({ phase: "unpack", processedBytes: 0, totalBytes: expected });
  expect(unpack.at(-1)).toEqual({ phase: "unpack", processedBytes: expected, totalBytes: expected });
  expect(unpack.every((value) => value.totalBytes === expected)).toBe(true);
  expect(unpack.length).toBeGreaterThan(2);
  expect(decoded.at(-1)).toEqual({ phase: "finalize" });
  const actualContents = readFileSync(path.join(target, "payload.bin"));
  expect(actualContents.equals(f.contents)).toBe(true);
  const oneByteDifferent = Buffer.from(actualContents);
  oneByteDifferent.writeUInt8(oneByteDifferent.at(-1)! ^ 1, oneByteDifferent.length - 1);
  expect(oneByteDifferent.length).toBe(f.contents.length);
  expect(oneByteDifferent.equals(f.contents)).toBe(false);
  expect(existsSync(path.join(target, AUTOMATION_DATABASE_PATH))).toBe(false);
});

test("真实旧包的本机计划条目只计入解压并核对字节，不还原到目标；取消或观察显示失败不改变发布契约", async () => {
  const f = fixture();
  const local = Buffer.alloc(130_111, 22);
  const entries = new Map([
    [".huhu/vault.json", f.metadata],
    ["payload.bin", f.contents],
    [AUTOMATION_DATABASE_PATH, local],
  ]);
  const manifest = {
    format: "huhu-package",
    version: 1,
    vaultId: "vault-abc123",
    vaultName: "合成进度库",
    createdAt: "2026-11-10T00:00:00Z",
    files: [...entries].map(([path, value]) => ({
      path,
      size: value.length,
      sha256: createHash("sha256").update(value).digest("hex"),
    })),
  };
  const archive = path.join(f.dir, "legacy.zip");
  writeFileSync(
    archive,
    zipSync({ ...Object.fromEntries(entries), [PACKAGE_MANIFEST]: Buffer.from(JSON.stringify(manifest)) }),
  );
  const total = [...entries.values()].reduce((n, value) => n + value.length, 0);
  const aborted = new AbortController();
  const target = path.join(f.dir, "cancelled");
  await expect(
    importPackage(archive, target, {
      signal: aborted.signal,
      onProgress: (value) => {
        if (value.phase === "unpack" && value.processedBytes > 0) aborted.abort();
      },
    }),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(existsSync(target)).toBe(false);
  const decoded: PackageByteProgress[] = [];
  const restored = path.join(f.dir, "restored");
  await importPackage(archive, restored, {
    signal: new AbortController().signal,
    onProgress(value) {
      decoded.push(value);
      // An observational display callback is not a second archive writer.
      throw new Error("synthetic display observer unavailable");
    },
  });
  expect(decoded.filter((v) => v.phase === "unpack").at(-1)).toEqual({
    phase: "unpack",
    processedBytes: total,
    totalBytes: total,
  });
  expect(decoded.at(-1)).toEqual({ phase: "finalize" });
  expect(readFileSync(path.join(restored, "payload.bin")).equals(f.contents)).toBe(true);
  expect(existsSync(path.join(restored, AUTOMATION_DATABASE_PATH))).toBe(false);
});
