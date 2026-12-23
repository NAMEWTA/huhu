import { createHash, randomUUID } from "node:crypto";
import {
  accessSync,
  constants,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";

const activeExports = new Map<string, number>();
const Lease = z.strictObject({ pid: z.int().positive(), createdAt: z.int().positive() });

function leaseDirectory(realRoot: string) {
  // The OS account, unlike a process's environment, is shared by the desktop, CLI and read-only engines.
  const home = os.userInfo().homedir;
  if (!path.isAbsolute(home)) throw new Error("无法定位保险箱导出租约目录");
  const base = realpathSync.native(home);
  const cache =
    process.platform === "win32"
      ? ["AppData", "Local"]
      : process.platform === "darwin"
        ? ["Library", "Caches"]
        : [".cache"];
  const parts = [...cache, "huhu", "safe-export-leases", createHash("sha256").update(realRoot).digest("hex")];
  const dir = path.join(base, ...parts);
  const relative = path.relative(realRoot, dir);
  if (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(".." + path.sep))
    throw new Error("保险箱导出租约需要资料库外的缓存目录");

  // Reject links or junctions before recursive mkdir can follow one into a read-only Vault.
  // Writers must also verify the existing parent before treating a missing lease directory as idle.
  let parent = base;
  accessSync(parent, constants.W_OK | constants.X_OK);
  for (const part of parts) {
    parent = path.join(parent, part);
    const entry = lstatSync(parent, { throwIfNoEntry: false });
    if (!entry) break;
    if (!entry.isDirectory()) throw new Error("保险箱导出租约目录无效");
    accessSync(parent, constants.W_OK | constants.X_OK);
  }
  return dir;
}

function registerReader(dir: string) {
  const file = path.join(dir, randomUUID() + ".lease");
  // A concurrent reader may remove its empty directory between mkdir and the exclusive create.
  for (let attempt = 0; ; attempt++) {
    try {
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      if (!lstatSync(dir).isDirectory()) throw new Error("保险箱导出租约目录无效");
      writeFileSync(file, JSON.stringify({ pid: process.pid, createdAt: Date.now() }), { flag: "wx", mode: 0o600 });
      return file;
    } catch (error) {
      if (attempt >= 2 || (error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}

// Register before selecting paths. Independent writers can still publish while the reader has its snapshot.
export async function withExportLease<T>(root: string, read: () => Promise<T>): Promise<T> {
  const realRoot = realpathSync.native(root);
  const dir = leaseDirectory(realRoot);
  const file = registerReader(dir);
  activeExports.set(realRoot, (activeExports.get(realRoot) ?? 0) + 1);
  try {
    return await read();
  } finally {
    const remaining = activeExports.get(realRoot)! - 1;
    if (remaining) activeExports.set(realRoot, remaining);
    else activeExports.delete(realRoot);
    try {
      unlinkSync(file);
      rmdirSync(dir);
    } catch {
      // Another reader may still own the directory. An unreleased lease only defers GC.
    }
  }
}

export function hasExportReader(root: string): boolean {
  try {
    const realRoot = realpathSync.native(root);
    if (activeExports.has(realRoot)) return true;
    const dir = leaseDirectory(realRoot);
    const stat = lstatSync(dir, { throwIfNoEntry: false });
    if (!stat) return false;
    if (!stat.isDirectory()) return true;
    for (const name of readdirSync(dir)) {
      if (!name.endsWith(".lease") || !z.uuid().safeParse(name.slice(0, -6)).success) return true;
      const file = path.join(dir, name);
      const info = lstatSync(file);
      if (!info.isFile() || info.nlink !== 1 || info.size > 1024) return true;
      const { pid } = Lease.parse(JSON.parse(readFileSync(file, "utf8")));
      try {
        process.kill(pid, 0);
        return true;
      } catch (error) {
        // EPERM and every other indeterminate result must protect the reader.
        if ((error as NodeJS.ErrnoException).code !== "ESRCH") return true;
        unlinkSync(file);
      }
    }
    return false;
  } catch {
    // Malformed, inaccessible or concurrently changing leases cannot prove the absence of readers.
    return true;
  }
}
