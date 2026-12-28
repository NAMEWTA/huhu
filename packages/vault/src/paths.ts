import { realpathSync, lstatSync } from "node:fs";
import path from "node:path";
import { archiveSegments, ARCHIVE_ROOT, isKnowledgeWikiPath, KINDS, errors, type ProtectedKind } from "@huhu/contracts";

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** Staging entries are reserved and must not enter workspace projections. */
export const CREATION_STAGE_PREFIX = ".huhu-create-";

/** Notes keeps per-Vault display rules here. They do not belong to portable note data. */
export const NOTES_DISPLAY_PREFERENCES_PATH = ".huhu/notes/ui-preferences.json";
export function isNotesDisplayPreferencesPath(relative: string): boolean {
  // A nested Git or package entry would create a directory in place of the preferences file.
  const normalized = relative.toLowerCase();
  return normalized === NOTES_DISPLAY_PREFERENCES_PATH || normalized.startsWith(NOTES_DISPLAY_PREFERENCES_PATH + "/");
}

export const AUTOMATION_DATABASE_PATH = ".huhu/automations/automations.sqlite";
export const AUTOMATION_DATABASE_FILES = ["", "-journal", "-wal", "-shm"].map(
  (suffix) => AUTOMATION_DATABASE_PATH + suffix,
);

export function isAutomationDatabasePath(relative: string): boolean {
  const normalized = relative.toLowerCase();
  return AUTOMATION_DATABASE_FILES.some((file) => normalized === file || normalized.startsWith(`${file}/`));
}

export const LOCAL_VAULT_DIR = ".huhu/local";
export function isVaultLocalPath(relative: string): boolean {
  const segments = relative
    .replaceAll("\\", "/")
    .toLowerCase()
    .split("/")
    .filter((s) => s && s !== ".");
  return segments[0] === ".huhu" && segments[1] === "local";
}

export const moduleDocumentRoots = [...new Set([ARCHIVE_ROOT, ...Object.values(KINDS).map(({ dir }) => dir)])];

export function isModuleDocument(relative: string): boolean {
  return moduleDocumentRoots.some(
    (root) => relative.startsWith(root + "/") && !protectedKindOf(relative.slice(root.length + 1)),
  );
}

const protectedNames = new Map<string, ProtectedKind>([
  [".huhu", "internal"],
  [".git", "git"],
  ["node_modules", "dependency"],
  [".agents", "agents"],
]);

export function protectedKindOf(rel: string): ProtectedKind | undefined {
  for (const segment of rel.split("/")) {
    if (segment.startsWith(CREATION_STAGE_PREFIX)) return "internal";
    const kind = protectedNames.get(segment.toLowerCase());
    if (kind) return kind;
  }
}

/** 校验并规范化 Vault 相对 POSIX 路径；非法则抛 PATH_OUTSIDE_VAULT。 */
export function normalizeRelPath(rel: string): string {
  if (rel.includes("\0") || rel.includes("\\")) throw errors.pathOutsideVault(rel);
  if (rel.startsWith("/") || /^[a-zA-Z]:/.test(rel)) throw errors.pathOutsideVault(rel);
  const parts = rel.split("/").filter((p) => p !== "" && p !== ".");
  for (const p of parts) {
    if (p === "..") throw errors.pathOutsideVault(rel);
    if (WINDOWS_RESERVED.test(p) || /[<>:"|?*]/.test(p) || /[. ]$/.test(p)) throw errors.pathOutsideVault(rel);
  }
  if (parts.length === 0) throw errors.pathOutsideVault(rel);
  return parts.join("/");
}

/** Pure spelling proof only. With a normalized POSIX-relative suffix,
 * joining this root adds exactly one separator without rewriting components.
 * Device, UNC, noncanonical and relative roots use the platform resolver. */
export function isCanonicalLocalRoot(root: string) {
  return (
    (path.sep === "/" ? path.isAbsolute(root) : /^[a-z]:\\/i.test(root)) &&
    !root.endsWith(path.sep) &&
    path.normalize(root) === root
  );
}

// Use native resolution only for an exact physical spelling. Retain the
// platform resolver for aliases, unavailable paths and uncommon spellings.
function exactNativeName(absolute: string) {
  try {
    return realpathSync.native(absolute) === absolute;
  } catch {
    return false;
  }
}

/**
 * 路径守卫：把 Vault 相对路径转为本机绝对路径，并确认真实路径（解析符号链接后）仍在 Vault 内。
 * 目标不存在时校验其最近的已存在祖先。
 */
export function resolveInVault(vaultRoot: string, rel: string, intent?: "read"): string {
  const norm = normalizeRelPath(rel);
  const exactRead =
    intent === "read" &&
    process.platform === "win32" &&
    norm === rel &&
    isCanonicalLocalRoot(vaultRoot) &&
    !protectedKindOf(norm) &&
    exactNativeName(vaultRoot);
  // Fix the root for this visit. Resolve the entry after lstat so replacing
  // a parent directory during the check cannot move the containment boundary.
  const root = exactRead ? vaultRoot : realpathSync(vaultRoot);
  const abs = path.join(root, ...norm.split("/").filter(Boolean));
  let probe = abs;
  // 只有缺失才继续向上探测，权限和 I/O 错误必须中止本次解析。
  let info = lstatSync(probe, { throwIfNoEntry: false });
  while (!info) {
    const parent = path.dirname(probe);
    if (parent === probe) throw errors.pathOutsideVault(rel);
    probe = parent;
    info = lstatSync(probe, { throwIfNoEntry: false });
  }
  if (exactRead && probe === abs && info.isFile() && info.nlink === 1 && exactNativeName(abs)) return abs;
  const real = realpathSync(probe);
  const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep;
  if (real !== root && !real.startsWith(rootWithSep)) throw errors.pathOutsideVault(rel);
  return abs;
}

/** 共享附件只读普通资源。允许库内链接，实际读取已经校验过的真实路径。 */
export function resolveReadableAsset(vaultRoot: string, rel: string): string {
  const normalized = normalizeRelPath(rel);
  if (protectedKindOf(normalized) && !isKnowledgeWikiPath(normalized) && (archiveSegments(normalized)?.length ?? 0) < 2)
    throw errors.permissionDenied(normalized);
  const root = realpathSync(vaultRoot);
  let real: string;
  try {
    real = realpathSync(resolveInVault(root, normalized));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw errors.notFound(`文件不存在：${rel}`);
    throw error;
  }
  const target = path.relative(root, real);
  if (target === ".." || target.startsWith(`..${path.sep}`) || path.isAbsolute(target))
    throw errors.pathOutsideVault(rel);
  const resolved = target.split(path.sep).join("/");
  if (
    protectedKindOf(resolved) &&
    (resolved !== normalized || (!isKnowledgeWikiPath(resolved) && (archiveSegments(resolved)?.length ?? 0) < 2))
  )
    throw errors.permissionDenied(normalized);
  const info = lstatSync(real);
  if (info.isFile() && info.nlink > 1) throw errors.permissionDenied(normalized);
  return real;
}
