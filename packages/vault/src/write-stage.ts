import { lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import { errors, HuhuError } from "@huhu/contracts";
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

export function matchesStage(stage: Stage, target?: string): boolean {
  if (directoryIdentity(path.dirname(stage.path)) !== stage.parent) return false;
  const info = lstatSync(stage.path, { bigint: true, throwIfNoEntry: false });
  if (!info?.isFile() || publicationIdentity(info) !== stage.identity) return false;
  if (info.nlink === 1n) return true;
  const other = target && lstatSync(target, { bigint: true, throwIfNoEntry: false });
  return info.nlink === 2n && !!other && publicationIdentity(other) === stage.identity;
}
