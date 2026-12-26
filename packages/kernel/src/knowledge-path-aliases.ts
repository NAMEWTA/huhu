import { lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import { normalizeRelPath, type SearchAccess } from "@huhu/vault";
import { knowledgePathKey as KEY } from "./search-path-syntax.js";

/** A returned ordinary POSIX search path can use the same native physical
 * observation as the index identity check. The root and file are each
 * resolved afresh, and the directory entry is independently read on this
 * visit. Only exact canonical spellings of an actual ordinary file qualify.
 * This is a proof of an identical alias key, not a permission or byte check.
 * All other shapes and errors take the unchanged caller resolver. */
function ordinaryProjectedSearchPath(root: string, absolute: string): boolean {
  if (path.sep !== "/" || !path.isAbsolute(root)) return false;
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
  return (
    relative: string,
    normalized = normalizeRelPath(relative),
    initial = KEY(normalized),
    identity?: (value: SearchAccess) => void,
    projectedHit = false,
  ) => {
    if (!active) return [initial];
    // Only the requested spelling is constant. normalizeRelPath already excluded
    // empty components, dot segments, drives and backslashes in the suffix.
    // UNC, device, relative and non-canonical roots still use the platform join.
    if (identity)
      localSpelling ??=
        (path.sep === "/" ? path.isAbsolute(vaultRoot) : /^[a-z]:\\/i.test(vaultRoot)) &&
        !vaultRoot.endsWith(path.sep) &&
        path.normalize(vaultRoot) === vaultRoot;
    const absolute =
      identity && localSpelling
        ? vaultRoot + path.sep + (path.sep === "/" ? normalized : normalized.replaceAll("/", path.sep))
        : path.join(vaultRoot, normalized);
    if (projectedHit && !identity && ordinaryProjectedSearchPath(vaultRoot, absolute)) return [initial];
    try {
      // SearchIdentity visits every visible document before ranking and
      // again at both delivery checks. Use the same native canonicalization
      // as the index byte reader, independently for the file and root on
      // each visit. Never reuse either real path or a prior authorization.
      const canonical = identity ? realpathSync.native : realpathSync;
      const actual = canonical(absolute);
      const root = canonical(vaultRoot);
      // For a search visit on POSIX, the independently resolved absolute
      // strings may exactly equal the original normalized join and root.
      // Only then is the original normalized relative string already the
      // result of path.relative. No realpath, identity or policy is reused.
      const rel =
        identity && path.sep === "/" && root === vaultRoot && actual === absolute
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
