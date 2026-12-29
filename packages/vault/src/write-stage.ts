import { closeSync, fstatSync, linkSync, lstatSync, openSync, realpathSync } from "node:fs";
import path from "node:path";
import { errors, HuhuError } from "@huhu/contracts";
import { publishByMove, renameNoReplace } from "./rename.js";
import { filesystemIdentity } from "./identity.js";

// Preserve the spelling of the published name when the caller used a case alias.
export const replacementPath = process.platform === "win32" ? realpathSync.native : realpathSync;
/** File birth time also guards against reuse of a previously released inode. */
export function publicationIdentity(
  info: Parameters<typeof filesystemIdentity>[0] & { birthtimeNs: bigint },
): string | null {
  const file = filesystemIdentity(info);
  return file && info.birthtimeNs > 0n ? `${file}:${info.birthtimeNs}` : null;
}
export interface TransactionWrite {
  stage: string;
  takeReserved(path: string): { fd: number; identity: string } | undefined;
  prepare(relative: string, parentIdentity: string): void;
  identify(identity: string): void;
  accept(target: string): void;
  replace(target: string, stage: string): void;
}

export interface Stage {
  path: string;
  parent: string;
  identity: string;
}

export function directoryIdentity(directory: string): string {
  const info = lstatSync(directory, { bigint: true });
  const identity = info.isDirectory() && publicationIdentity(info);
  if (!identity) throw errors.invalidInput("无法核验暂存父目录身份");
  return identity;
}

/** No allocation or new check for ordinary writes. Only the opt-in caller
 * chooses this no-mkdir path and supplies its earlier parent identity. */
export function confirmedExistingParent(requested: string, expected: string) {
  try {
    if (directoryIdentity(requested) === expected) {
      const directory = replacementPath(requested);
      const identity = directoryIdentity(directory);
      if (identity === expected) return { directory, identity };
    }
  } catch {
    // Missing parents and parents whose identity cannot be established both
    // require the user to check the intended folder again.
  }
  throw new HuhuError("VERSION_CONFLICT", "已确认的父目录发生变化，请重新核对");
}

// Bind the exclusive handle to its current name before the journal records it.
// A reserved stage will be checked again by the writer before receiving bytes.
export function identifyEmptyStage(fd: number, name: string, parent: string): string {
  const stat = fstatSync(fd, { bigint: true });
  const identity = publicationIdentity(stat);
  if (
    !identity ||
    stat.size !== 0n ||
    !stat.isFile() ||
    stat.nlink !== 1n ||
    !matchesStage({ path: name, identity, parent })
  )
    throw new Error("无法核验预留的空文件");
  return identity;
}

export function matchesStage(stage: Stage, target?: string): boolean {
  if (directoryIdentity(path.dirname(stage.path)) !== stage.parent) return false;
  const info = lstatSync(stage.path, { bigint: true, throwIfNoEntry: false });
  if (!info?.isFile() || publicationIdentity(info) !== stage.identity) return false;
  if (info.nlink === 1n) return true;
  const other = target && lstatSync(target, { bigint: true, throwIfNoEntry: false });
  return info.nlink === 2n && !!other && publicationIdentity(other) === stage.identity;
}

function linkUnsupported(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "EPERM" || code === "EXDEV" || code === "ENOTSUP" || code === "EOPNOTSUPP";
}

/** NTFS may give the incoming file a recently removed name's birth time.
 * Keep a handle on the identified stage through the move and journal the
 * identity from that same handle. Never trust a new occupant by path. */
export function publishCreatedFile(
  evidence: Stage,
  target: string,
  rel: string,
  exclusiveCreateMove: boolean | undefined,
  validate: () => void,
  check: () => void,
  identify?: (identity: string) => void,
) {
  const stage = evidence.path;
  const fd = process.platform === "win32" && identify ? openSync(stage, "r") : undefined;
  try {
    if (fd !== undefined) {
      if (publicationIdentity(fstatSync(fd, { bigint: true })) !== evidence.identity) throw errors.versionConflict(rel);
      check();
    }
    if (exclusiveCreateMove) renameNoReplace(stage, target, rel);
    else if (!publishByMove(stage, target, rel)) {
      validate();
      try {
        linkSync(stage, target);
      } catch (error) {
        check();
        if (!linkUnsupported(error)) throw error;
        validate();
        renameNoReplace(stage, target, rel);
      }
    }
    if (fd !== undefined) {
      check();
      const published = publicationIdentity(fstatSync(fd, { bigint: true }));
      if (!published || publicationIdentity(lstatSync(target, { bigint: true })) !== published)
        throw errors.versionConflict(rel);
      if (published !== evidence.identity) identify?.(published);
    }
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}
