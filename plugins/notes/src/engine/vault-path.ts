import { errors } from "@huhu/contracts";
import { CREATION_STAGE_PREFIX, normalizeRelPath, protectedKindOf, type VaultFiles } from "@huhu/vault";
import { lstatSync, readdirSync } from "node:fs";
import path from "node:path";

/** Reject links in existing parents too, even when the destination does not exist yet. */
export function assertUnlinkedPath(files: VaultFiles, rel: string) {
  let entry = files.root;
  const segments = normalizeRelPath(rel).split("/");
  for (const [index, segment] of segments.entries()) {
    entry = path.join(entry, segment);
    const info = lstatSync(entry, { throwIfNoEntry: false, bigint: true });
    if (!info) return;
    if (info.isSymbolicLink()) throw errors.permissionDenied(rel);
    if (info.isFile() && info.nlink > 1n) {
      // Linux keeps a second name for an exclusive create until OperationLog commits.
      const owned =
        info.nlink === 2n &&
        readdirSync(path.dirname(entry)).some((name) => {
          if (
            !name.startsWith(CREATION_STAGE_PREFIX) ||
            !files.receipts.isTemporaryFile(path.posix.join(path.posix.dirname(rel), name))
          )
            return false;
          const stage = lstatSync(path.join(path.dirname(entry), name), { throwIfNoEntry: false, bigint: true });
          return stage?.isFile() && stage.dev === info.dev && stage.ino === info.ino;
        });
      if (!owned) throw errors.permissionDenied(rel);
    }
    if (index === segments.length - 1) return info;
    if (!info.isDirectory()) throw errors.invalidInput(`不是文件夹：${segment}`);
  }
}

export function ordinaryNotePath(files: VaultFiles, rel: string): string {
  const normalized = normalizeRelPath(rel);
  if (protectedKindOf(normalized)) throw errors.permissionDenied(normalized);
  assertUnlinkedPath(files, normalized);
  return normalized;
}
