import { lstatSync } from "node:fs";
import { constants } from "node:os";
import { errors, HuhuError } from "@huhu/contracts";
import { platformRename } from "./rename-platform.js";

let exclusiveRename: ((from: string, to: string) => number) | undefined;

/** On Windows publish the stage as a single name without an intermediate hard link. */
export function publishByMove(from: string, to: string, label: string): boolean {
  if (process.platform !== "win32") return false;
  renameNoReplace(from, to, label);
  return true;
}

/** Publishes a directory entry without replacing any entry already at the destination. */
export function renameNoReplace(from: string, to: string, label: string): void {
  try {
    exclusiveRename ??= platformRename();
  } catch (error) {
    throw errors.invalidInput(`独占移动不可用：${label}（${error instanceof Error ? error.message : String(error)}）`);
  }
  const code = exclusiveRename(from, to);
  if (code === 0) return;
  const errno = constants.errno;
  const conflicts = process.platform === "win32" ? [80, 183] : [errno.EEXIST, errno.ENOTEMPTY];
  if (conflicts.includes(code) || lstatSync(to, { throwIfNoEntry: false })) throw errors.nameConflict(label);
  const unsupported =
    process.platform === "win32" ? [1, 17, 50, 87] : [errno.EXDEV, errno.EINVAL, errno.ENOTSUP, errno.ENOSYS];
  const reason = unsupported.includes(code) ? "目标所在卷不支持安全的独占移动" : "无法独占移动";
  throw new HuhuError("INVALID_INPUT", `${reason}：${label}（系统错误 ${code}）`, { details: { systemCode: code } });
}
