import { closeSync, constants, fstatSync, openSync, readSync, statSync, type BigIntStats } from "node:fs";
import { errors } from "@huhu/contracts";
import { resolveReadableAsset } from "./paths.js";
import { checkedWorkbenchAgents, workbenchAgentsRasterMime, workbenchAgentsTextPath } from "./workbench-agents.js";
import { versionOf, type VaultFiles } from "./write.js";

const assetVersion = (stat: BigIntStats): string =>
  `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`;

export function readAsset(
  root: string,
  rel: string,
  offset: number,
  length: number,
  expectedVersion?: string,
  maxSize?: number,
) {
  return readCheckedAsset(() => resolveReadableAsset(root, rel), rel, offset, length, expectedVersion, maxSize);
}

function readCheckedAsset(
  resolve: () => string,
  rel: string,
  offset: number,
  length: number,
  expectedVersion?: string,
  maxSize?: number,
) {
  const real = resolve();
  const pathStat = () => statSync(resolve(), { bigint: true });
  if (!pathStat().isFile()) throw errors.notFound(`文件不存在：${rel}`);
  const fd = openSync(real, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const initial = fstatSync(fd, { bigint: true });
    if (!initial.isFile()) throw errors.notFound(`文件不存在：${rel}`);
    const size = Number(initial.size);
    const version = assetVersion(initial);
    const verifyPath = () => {
      const current = assetVersion(pathStat());
      if (current !== version) throw errors.versionConflict(current);
    };
    if (expectedVersion !== undefined && expectedVersion !== version) throw errors.versionConflict(version);
    if (maxSize !== undefined && size > maxSize)
      throw errors.invalidInput(
        `文件超过 ${maxSize < 1024 * 1024 ? `${maxSize / 1024} KiB` : `${maxSize / 1024 / 1024} MiB`}，不支持预览`,
      );
    verifyPath();
    const bytes = Buffer.alloc(Math.min(length, Math.max(0, size - offset)));
    let read = 0;
    while (read < bytes.length) {
      const count = readSync(fd, bytes, read, bytes.length - read, offset + read);
      if (!count) throw errors.versionConflict(assetVersion(fstatSync(fd, { bigint: true })));
      read += count;
    }
    const current = assetVersion(fstatSync(fd, { bigint: true }));
    if (current !== version) throw errors.versionConflict(current);
    verifyPath();
    return { bytes, size, version };
  } finally {
    closeSync(fd);
  }
}

const AGENTS_TEXT_MAX = 4 * 1024 * 1024;
/** Existing bounded descriptor read, with only the separately authorized
 * workbench .agents text resolver. Generic readAsset remains unchanged. */
export function readWorkbenchAgentsText(files: VaultFiles, relative: string) {
  const resolve = () => {
    const checked = workbenchAgentsTextPath(files.root, relative);
    if (files.abs(relative) !== checked) throw errors.permissionDenied("工作台技能文件");
    return checked;
  };
  const { bytes } = readCheckedAsset(resolve, relative, 0, AGENTS_TEXT_MAX, undefined, AGENTS_TEXT_MAX);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw errors.invalidInput("仅支持 UTF-8 技能文本");
  }
  if (text.includes("\0")) throw errors.invalidInput("二进制技能文件不支持文本读取");
  return { path: relative, text, version: versionOf(bytes) };
}

const AGENTS_RASTER_MAX = 4 * 1024 * 1024;
const MAX_RASTER_AXIS = 8192;
const MAX_RASTER_PIXELS = 16 * 1024 * 1024;
const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function rasterDimensions(bytes: Buffer, mime: "image/png" | "image/jpeg") {
  if (mime === "image/png") {
    if (
      bytes.length < 33 ||
      !bytes.subarray(0, 8).equals(PNG_MAGIC) ||
      bytes.readUInt32BE(8) !== 13 ||
      bytes.toString("ascii", 12, 16) !== "IHDR"
    )
      return;
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return;
  // Walk pre-scan JPEG segments only. Baseline, extended sequential and
  // progressive raster headers are supported; never parse a foreign format.
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset++] !== 0xff) return;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === undefined || marker === 0xd9 || marker === 0xda) return;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) return;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) return;
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (length < 8) return;
      return { height: bytes.readUInt16BE(offset + 3), width: bytes.readUInt16BE(offset + 5) };
    }
    offset += length;
  }
}

/** Same checked descriptor read as ordinary assets, but this separate
 * resolver accepts only the literal workbench skill path and inert raster.
 * Fixed MIME, byte ceiling and decoded-dimension ceiling are mandatory. */
export function readWorkbenchAgentsRaster(files: VaultFiles, relative: string) {
  const mime = workbenchAgentsRasterMime(relative);
  if (!mime) throw errors.invalidInput("此技能文件不是受支持的栅格图片");
  const resolve = () => {
    const checked = checkedWorkbenchAgents(files.root, relative);
    if (!checked.info.isFile() || files.abs(relative) !== checked.absolute)
      throw errors.permissionDenied("工作台技能图片");
    return checked.absolute;
  };
  const { bytes, size } = readCheckedAsset(resolve, relative, 0, AGENTS_RASTER_MAX, undefined, AGENTS_RASTER_MAX);
  const shape = rasterDimensions(bytes, mime);
  if (
    !shape ||
    !shape.width ||
    !shape.height ||
    shape.width > MAX_RASTER_AXIS ||
    shape.height > MAX_RASTER_AXIS ||
    shape.width * shape.height > MAX_RASTER_PIXELS
  )
    throw errors.invalidInput("技能图片的文件头或尺寸不支持预览");
  return { mime, size, ...shape, version: versionOf(bytes), base64: bytes.toString("base64") };
}
