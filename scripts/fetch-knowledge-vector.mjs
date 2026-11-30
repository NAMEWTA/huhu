// Fetch the three published sqlite-vec loadable archives pinned by the M0 probe.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const version = "0.1.10-alpha.4";
const targets = {
  "linux-x64": ["linux-x86_64", "so", "0349d1cffea2da145eb195ee0fa0e7803544a9491a458c58aeacfb434517abf1"],
  "darwin-arm64": ["macos-aarch64", "dylib", "9c4c3c9fee1cd68d07028f90c9e31b67f13ca1a1737435ae569e8fe7a17b5a91"],
  "win32-x64": ["windows-x86_64", "dll", "39d29bd26252b61daf7e1d3d0b538336e5364e1022c61084bba91f6570941017"],
};

const target = process.argv[2] ?? `${process.platform}-${process.arch}`;
const entry = Object.hasOwn(targets, target) && targets[target];
if (!entry) throw new Error(`没有 sqlite-vec 构件：${target}`);
const [asset, extension, expectedSha256] = entry;
const name = `sqlite-vec-${version}-loadable-${asset}.tar.gz`;
const binary = `vec0.${extension}`;
const root = fileURLToPath(new URL("../", import.meta.url));
const output = path.join(root, "apps", "desktop", "resources", "knowledge-vector", target);
const cache = path.join(root, ".cache", "knowledge-vector", version, name);
const sha256 = (data) => createHash("sha256").update(data).digest("hex");

let bytes;
try {
  bytes = readFileSync(cache);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
if (!bytes || sha256(bytes) !== expectedSha256) {
  const response = await fetch(`https://github.com/asg017/sqlite-vec/releases/download/v${version}/${name}`, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`sqlite-vec 下载失败：HTTP ${response.status}`);
  bytes = Buffer.from(await response.arrayBuffer());
  if (sha256(bytes) !== expectedSha256) throw new Error(`sqlite-vec SHA-256 不匹配：${name}`);
  mkdirSync(path.dirname(cache), { recursive: true });
  writeFileSync(cache, bytes);
}

const unpacked = mkdtempSync(path.join(os.tmpdir(), "huhu-knowledge-vector-"));
try {
  execFileSync("tar", ["-xf", cache, "-C", unpacked]);
  mkdirSync(output, { recursive: true });
  const next = path.join(output, `.${binary}.${process.pid}.next`);
  try {
    writeFileSync(next, readFileSync(path.join(unpacked, binary)), { mode: 0o755 });
    renameSync(next, path.join(output, binary));
  } finally {
    rmSync(next, { force: true });
  }
} finally {
  rmSync(unpacked, { recursive: true, force: true });
}
