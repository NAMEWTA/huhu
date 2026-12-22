import { createHash } from "node:crypto";
import { readFileSync, readdirSync, lstatSync, type Dirent } from "node:fs";
import path from "node:path";
import { filesystemIdentity } from "../identity.js";
import { CREATION_STAGE_PREFIX, isModuleDocument, moduleDocumentRoots } from "../paths.js";

export const IGNORED_DIRS = new Set([".git", "node_modules", ".huhu", ".agents"]);
export const IGNORED_FILES = new Set([".DS_Store", "Thumbs.db"]);
const HASH_LIMIT = 1024 * 1024;

export interface FileInfo {
  identity: string | null;
  size: number;
  mtimeMs: number;
  revision: string;
  /** 仅小文件：内容哈希，用于无 inode 时的重命名配对。 */
  hash: string | null;
}

export const moduleAncestor = (rel: string) => moduleDocumentRoots.some((root) => root.startsWith(rel + "/"));

export function isIgnored(rel: string): boolean {
  const parts = rel.split("/");
  const last = parts[parts.length - 1] ?? "";
  return IGNORED_FILES.has(last) || (!isModuleDocument(rel) && !moduleDocumentRoots.includes(rel) && parts.some((p) => IGNORED_DIRS.has(p.toLowerCase()) || p.startsWith(CREATION_STAGE_PREFIX)));
}

export function infoOf(abs: string, withHash: boolean | "fallback"): FileInfo | null {
  try {
    const st = lstatSync(abs, { bigint: true });
    if (!st.isFile() || st.nlink > 1n) return null;
    const size = Number(st.size);
    const identity = filesystemIdentity(st);
    const hash = (withHash === true || (withHash === "fallback" && !identity)) && size <= HASH_LIMIT ? createHash("sha256").update(readFileSync(abs)).digest("hex").slice(0, 16) : null;
    return { identity, revision: st.mtimeNs + ":" + st.ctimeNs, size, mtimeMs: Number(st.mtimeMs), hash };
  } catch {
    return null;
  }
}

/** 遍历 Vault，返回相对路径 → 文件信息（忽略 .git/.huhu 等）。 */
export function takeSnapshot(root: string, withHash: boolean | "fallback" = "fallback", signal?: AbortSignal): Map<string, FileInfo> {
  const out = new Map<string, FileInfo>();
  const walk = (dir: string, rel: string) => {
    signal?.throwIfAborted();
    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      // A child directory may be moved or removed after its parent was listed.
      if (rel && ["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "")) return;
      throw error;
    }
    for (const ent of entries) {
      signal?.throwIfAborted();
      const childRel = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.name.startsWith(CREATION_STAGE_PREFIX)) continue;
      if (ent.isDirectory()) {
        if (!isIgnored(childRel) || moduleAncestor(childRel)) walk(path.join(dir, ent.name), childRel);
      } else if (ent.isFile() && !isIgnored(childRel)) {
        const info = infoOf(path.join(dir, ent.name), withHash);
        if (info) out.set(childRel, info);
      }
    }
  };
  walk(root, "");
  return out;
}
