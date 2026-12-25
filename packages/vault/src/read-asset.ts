import { closeSync, constants, fstatSync, openSync, readSync, statSync, type BigIntStats } from "node:fs";
import { errors } from "@huhu/contracts";
import { resolveReadableAsset } from "./paths.js";
import { workbenchAgentsTextPath } from "./workbench-agents.js";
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
