import { lstatSync, rmSync } from "node:fs";
import { errors, HuhuError } from "@huhu/contracts";
import { renameNoReplace } from "../rename.js";

/** Bind both publication and rollback to the directory returned by mkdir. */
export function stagedDirectory(stage: string) {
  const original = lstatSync(stage, { bigint: true });
  if (!original.isDirectory() || !original.ino) throw errors.invalidInput("无法核验暂存目录身份");
  function current() {
    const entry = lstatSync(stage, { bigint: true, throwIfNoEntry: false });
    return (
      !!entry &&
      entry.isDirectory() &&
      entry.dev === original.dev &&
      entry.ino === original.ino &&
      entry.birthtimeNs === original.birthtimeNs
    );
  }
  function verify() {
    if (!current()) throw errors.invalidInput("暂存目录已更换，已停止发布");
  }
  function cleanup() {
    let owned = false;
    try {
      owned = current();
    } catch {
      // Preserve the original failure, including cancellation.
    }
    if (owned) rmSync(stage, { recursive: true, force: true });
    else console.error("[huhu] staging directory identity unavailable or changed, cleanup skipped");
  }
  return { verify, cleanup };
}

function accessDenied(error: unknown) {
  const code =
    error instanceof HuhuError ? error.details?.["systemCode"] : (error as NodeJS.ErrnoException | null)?.code;
  return code === 5 || code === "EPERM" || code === "EACCES";
}

// Windows can briefly deny moving a newly populated directory. Never replay a
// successful move or switch to a replacing rename. The caller owns cancellation
// and must verify its specific stage again after each wait.
export function* publishDirectory(stage: string, target: string, label: string, verify: () => void) {
  for (let attempt = 0; ; attempt++) {
    verify();
    try {
      renameNoReplace(stage, target, label);
      return;
    } catch (error) {
      if (process.platform !== "win32" || attempt >= 2 || !accessDenied(error)) throw error;
      yield 25 * (attempt + 1);
      if (lstatSync(target, { throwIfNoEntry: false })) throw errors.nameConflict(label);
    }
  }
}
