import { lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import { isCanonicalLocalRoot, normalizeRelPath, type SearchAccess } from "@huhu/vault";
import type { ProjectedFile } from "./knowledge-binding.js";
import { knowledgePathKey as KEY } from "./search-path-syntax.js";

/** Only prove equality of the logical and physical keys. Every projection
 * observes the root, file and link count anew. Any other spelling or error
 * takes the original resolver, including missing and non-file paths. */
function ordinaryProjectedFile(root: string, absolute: string, kind: ProjectedFile): boolean {
  const eligible =
    kind === "search" ? path.sep === "/" && path.isAbsolute(root) : path.sep === "\\" && isCanonicalLocalRoot(root);
  if (!eligible) return false;
  try {
    const currentFile = realpathSync.native(absolute);
    const currentRoot = realpathSync.native(root);
    if (currentFile !== absolute || currentRoot !== root) return false;
    const info = lstatSync(currentFile, { bigint: true });
    return info.isFile() && info.nlink === 1n;
  } catch {
    return false;
  }
}

/** Per-guard resolver over its requested root spelling, not the physical root.
 * Resolve both names and the actual directory entry on every individual visit;
 * the resolver retains no permissions, file identity or native result. */
export function createKnowledgePathAliases(vaultRoot: string, active: boolean) {
  let localSpelling: boolean | undefined;
  let parent: string | undefined;
  let requestedPrefix = "";
  return (
    relative: string,
    normalized = normalizeRelPath(relative),
    initial = KEY(normalized),
    identity?: (value: SearchAccess) => void,
    projection?: ProjectedFile,
  ) => {
    if (!active) return [initial];
    // Only the requested spelling is constant. normalizeRelPath already excluded
    // empty components, dot segments, drives and backslashes in the suffix.
    // UNC, device, relative and non-canonical roots still use the platform join.
    if (identity) localSpelling ??= isCanonicalLocalRoot(vaultRoot);
    let absolute: string;
    if (!identity || !localSpelling) absolute = path.join(vaultRoot, normalized);
    else if (path.sep === "/") absolute = vaultRoot + "/" + normalized;
    else {
      // Only the last requested Windows parent spelling is shared. Match
      // its exact length and case, including the trailing slash, before
      // appending a leaf that has no separators left to translate.
      const leaf = normalized.lastIndexOf("/") + 1;
      if (parent === undefined || parent.length !== leaf || !normalized.startsWith(parent)) {
        const raw = normalized.slice(0, leaf);
        requestedPrefix = vaultRoot + path.sep + raw.replaceAll("/", path.sep);
        parent = raw;
      }
      absolute = requestedPrefix + normalized.slice(leaf);
    }
    if (projection && !identity && relative === normalized && ordinaryProjectedFile(vaultRoot, absolute, projection))
      return [initial];
    try {
      // SearchIdentity visits every visible document before ranking and
      // again at both delivery checks. Use the same native canonicalization
      // as the index byte reader, independently for the file and root on
      // each visit. Never reuse either real path or a prior authorization.
      const canonical = identity ? realpathSync.native : realpathSync;
      const actual = canonical(absolute);
      const root = canonical(vaultRoot);
      // The normalized suffix is already the relative path only if both
      // native spellings match exactly. Retain platform volume/case rules
      // for every other Windows spelling, including UNC and device paths.
      const rel =
        identity && (path.sep === "/" || localSpelling) && root === vaultRoot && actual === absolute
          ? normalized
          : path.relative(root, actual).split(path.sep).join("/");
      if (rel === ".." || rel.startsWith("../") || path.isAbsolute(rel)) return [];
      const info = lstatSync(actual, { bigint: true });
      if ((identity && !info.isFile()) || (info.isFile() && info.nlink > 1n)) return [];
      identity?.({ realRelative: rel, stat: info, dynamic: false });
      // Both real paths and nlink have already been checked on this visit.
      // Only eliminate duplicate *string keys*, never a physical check.
      const physicalKey = rel === normalized ? initial : KEY(rel);
      return physicalKey === initial ? [initial] : [initial, physicalKey];
    } catch (error) {
      return !identity && (error as NodeJS.ErrnoException).code === "ENOENT" ? [initial] : [];
    }
  };
}
