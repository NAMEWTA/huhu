// Fetch the three published sqlite-vec loadable archives pinned by the M0 probe.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

function extractTarFile(archive, wanted) {
  const tar = gunzipSync(archive);
  for (let offset = 0; offset + 512 <= tar.length;) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const rawName = header.subarray(0, 100).toString("utf8").replace(/\0.*$/u, "");
    const rawPrefix = header.subarray(345, 500).toString("utf8").replace(/\0.*$/u, "");
    const fullName = rawPrefix ? `${rawPrefix}/${rawName}` : rawName;
    const sizeText = header.subarray(124, 136).toString("ascii").replace(/\0.*$/u, "").trim();
    const size = sizeText ? Number.parseInt(sizeText, 8) : 0;
    const dataStart = offset + 512;
    const dataEnd = dataStart + size;
    if (path.posix.basename(fullName) === wanted) return tar.subarray(dataStart, dataEnd);
    offset = dataStart + Math.ceil(size / 512) * 512;
  }
  throw new Error(`sqlite-vec 归档缺少 ${wanted}`);
}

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

const extracted = extractTarFile(bytes, binary);
mkdirSync(output, { recursive: true });
const next = path.join(output, `.${binary}.${process.pid}.next`);
try {
  writeFileSync(next, extracted, { mode: 0o755 });
  renameSync(next, path.join(output, binary));
} finally {
  rmSync(next, { force: true });
}
