import { lstatSync, mkdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { findVaultRoot } from "@huhu/vault";

function within(vault: string, directory: string): boolean {
  const relative = path.relative(vault, directory);
  return relative === "" || (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(".." + path.sep));
}

/** A newly selected Vault may still be empty. Check the existing parent before creating anything. */
export function ensureServerState(vaultPath: string, stateDir?: string): string {
  const configured =
    stateDir ??
    process.env["HUHU_STATE_DIR"] ??
    path.join(process.env["XDG_STATE_HOME"] || path.join(homedir(), ".local", "state"), "huhu");
  if (!path.isAbsolute(configured)) throw new Error("服务状态目录需要使用绝对路径");
  const uid = process.getuid?.();
  if (uid === undefined) throw new Error("服务状态目录需要 Unix 属主与权限支持");
  const stateRoot = path.resolve(configured);
  const vault = realpathSync.native(vaultPath);
  let existing = stateRoot;
  while (!lstatSync(existing, { throwIfNoEntry: false })) {
    const parent = path.dirname(existing);
    if (parent === existing) throw new Error("服务状态目录不可用");
    existing = parent;
  }
  const target = path.join(realpathSync.native(existing), path.relative(existing, stateRoot));
  if (within(vaultPath, stateRoot) || within(vault, target) || findVaultRoot(stateRoot) || findVaultRoot(target))
    throw new Error("服务状态目录必须保存在 Vault 外");

  mkdirSync(target, { mode: 0o700, recursive: true });
  const state = lstatSync(stateRoot);
  if (!state.isDirectory() || state.uid !== uid || (state.mode & 0o022) !== 0)
    throw new Error("服务状态目录需由当前用户拥有且只允许该用户写入");
  if (realpathSync.native(stateRoot) !== target) throw new Error("服务状态目录已改变");
  return target;
}
