import { createHash } from "node:crypto";
import { readFileSync, readdirSync, lstatSync, type Dirent, openSync, readSync, closeSync } from "node:fs";
import path from "node:path";
import { filesystemIdentity, RootChanged } from "../identity.js";
import { CREATION_STAGE_PREFIX, isModuleDocument, moduleDocumentRoots } from "../paths.js";

export const IGNORED_DIRS = new Set([".git", "node_modules", ".huhu", ".agents"]);
export const IGNORED_FILES = new Set([".DS_Store", "Thumbs.db"]);
const HASH_LIMIT = 1024 * 1024;

export interface FileInfo {
  identity: string | null;
  size: number;
  mtimeMs: number;
  revision: string;
  /** 无连续事件证据时用于内容核对，也用于无 inode 时的重命名配对。 */
  hash: string | null;
}

export const moduleAncestor = (rel: string) => moduleDocumentRoots.some((root) => root.startsWith(rel + "/"));

export function isIgnored(rel: string): boolean {
  const parts = rel.split("/");
  const last = parts[parts.length - 1] ?? "";
  return (
    IGNORED_FILES.has(last) ||
    (!isModuleDocument(rel) &&
      !moduleDocumentRoots.includes(rel) &&
      parts.some((p) => IGNORED_DIRS.has(p.toLowerCase()) || p.startsWith(CREATION_STAGE_PREFIX)))
  );
}

type HashMode = boolean | "fallback" | "verify";

function contentHash(abs: string, size: number, check?: () => void) {
  check?.();
  const hash = createHash("sha256");
  if (size <= HASH_LIMIT) hash.update(readFileSync(abs));
  else {
    const chunk = Buffer.allocUnsafe(64 * 1024);
    const fd = openSync(abs, "r");
    try {
      for (;;) {
        check?.();
        const n = readSync(fd, chunk);
        if (!n) break;
        hash.update(chunk.subarray(0, n));
      }
    } finally {
      closeSync(fd);
    }
  }
  return hash.digest("hex");
}

/** An enumerated entry could not be accounted for during root recovery. */
export class SnapshotIncomplete extends Error {
  constructor() {
    super("无法完整核实恢复后的目录快照");
  }
}

function isMissing(error: unknown): boolean {
  return ["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException | undefined)?.code ?? "");
}

// A failed digest is not proof of deletion. Check the ordinary directory
// entry itself before classifying a not-found error as actual absence.
function confirmedMissing(abs: string): boolean {
  try {
    return lstatSync(abs, { throwIfNoEntry: false }) === undefined;
  } catch (error) {
    return isMissing(error);
  }
}

export function infoOf(
  abs: string,
  withHash: HashMode,
  check?: () => void,
  requireComplete = false,
  observationSizeLimit?: number,
): FileInfo | null {
  check?.();
  try {
    const st = lstatSync(abs, { bigint: true });
    if (!st.isFile() || st.nlink > 1n) return null;
    const size = Number(st.size);
    // The private fresh watcher may decline a stat-observed file before
    // allocating or hashing its bytes. The original unbounded observation
    // and its recovery path still use the same lstat and digest behavior.
    if (observationSizeLimit !== undefined && size > observationSizeLimit) return null;
    const identity = filesystemIdentity(st);
    const verify =
      withHash === "verify" || ((withHash === true || (withHash === "fallback" && !identity)) && size <= HASH_LIMIT);
    const hash = verify ? contentHash(abs, size, check) : null;
    return { identity, revision: st.mtimeNs + ":" + st.ctimeNs, size, mtimeMs: Number(st.mtimeMs), hash };
  } catch (error) {
    if (error instanceof RootChanged) throw error;
    if (requireComplete && !(isMissing(error) && confirmedMissing(abs))) throw new SnapshotIncomplete();
    return null;
  } finally {
    check?.();
  }
}

/** 遍历 Vault，返回相对路径 → 文件信息（忽略 .git/.huhu 等）。 */
export function takeSnapshot(
  root: string,
  withHash: HashMode = "fallback",
  signal?: AbortSignal,
  check?: () => void,
  requireComplete = false,
): Map<string, FileInfo> {
  const out = new Map<string, FileInfo>();
  const walk = (dir: string, rel: string) => {
    signal?.throwIfAborted();
    check?.();
    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      check?.();
      // A child directory may be moved or removed after its parent was listed.
      if (rel && isMissing(error) && (!requireComplete || confirmedMissing(dir))) return;
      if (requireComplete) throw new SnapshotIncomplete();
      throw error;
    }
    for (const ent of entries) {
      signal?.throwIfAborted();
      const childRel = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.name.startsWith(CREATION_STAGE_PREFIX)) continue;
      if (ent.isDirectory()) {
        if (!isIgnored(childRel) || moduleAncestor(childRel)) walk(path.join(dir, ent.name), childRel);
      } else if (ent.isFile() && !isIgnored(childRel)) {
        const info = infoOf(path.join(dir, ent.name), withHash, check, requireComplete);
        if (info) out.set(childRel, info);
      }
    }
  };
  walk(root, "");
  check?.();
  return out;
}
