import { accessSync, constants, existsSync, lstatSync, readdirSync, statSync } from "node:fs";
import path from "node:path/posix";
import { archiveSegments, errors } from "@huhu/contracts";
import {
  directoryIdentity,
  isModuleDocument,
  normalizeRelPath,
  protectedKindOf,
  resolveReadableAsset,
  type VaultFiles,
} from "@huhu/vault";
import { hasProtectedSegment } from "../shared/attachments.js";
import { validateName } from "../shared/templates.js";
import { assertUnlinkedPath } from "./vault-path.js";

export function assertValidSegments(rel: string): void {
  for (const seg of rel.split("/")) {
    const err = validateName(seg);
    if (err) throw errors.invalidInput(err);
  }
}
export function assertUnprotectedDestination(files: VaultFiles, rel: string): void {
  if (hasProtectedSegment(rel)) throw errors.permissionDenied(rel);
  if (archiveSegments(rel)?.length) return void assertUnlinkedPath(files, rel);
  let probe = rel;
  while (probe !== ".") {
    const absolute = files.abs(probe);
    if (existsSync(absolute)) {
      resolveReadableAsset(files.root, probe);
      return;
    }
    probe = path.dirname(probe);
  }
}

/** 磁盘目录的真实后代，按相对路径列出，不跟随子目录链接。 */
export function filesUnder(
  files: VaultFiles,
  rel: string,
  options: { includeDirectories?: boolean; validate?: (child: string, symlink: boolean) => void } = {},
): string[] {
  const abs = files.abs(rel);
  if (!existsSync(abs) || !statSync(abs).isDirectory()) return [];
  const out: string[] = [];
  const walk = (dirRel: string): void => {
    for (const e of readdirSync(files.abs(dirRel), { withFileTypes: true })) {
      const child = `${dirRel}/${e.name}`;
      options.validate?.(child, e.isSymbolicLink());
      if (e.isDirectory()) {
        if (options.includeDirectories !== false) out.push(child);
        walk(child);
      } else out.push(child);
    }
  };
  walk(rel);
  return out;
}
/** 大小写不敏感地查找已存在条目（文件或目录）。 */
export function findCaseInsensitive(files: VaultFiles, rel: string): string | null {
  const lower = rel.toLowerCase();
  const parent = path.dirname(rel) === "." ? "" : path.dirname(rel);
  const dir = parent ? files.abs(parent) : files.root;
  if (!existsSync(dir)) return null;
  const hit = readdirSync(dir).find((n) => (parent ? `${parent}/${n}` : n).toLowerCase() === lower);
  return hit ? (parent ? `${parent}/${hit}` : hit) : null;
}

/** Dedicated task-reference creation only. Neither the index nor a
 * projected file list proves absence. Never infer a different extension,
 * implicitly create a missing parent, or assign an existing entry. */
export function referenceLocation(files: VaultFiles, relative: string) {
  try {
    files.assertWritable();
    const rel = normalizeRelPath(relative);
    if (
      rel !== relative ||
      !rel.endsWith(".md") ||
      protectedKindOf(rel) ||
      isModuleDocument(rel) ||
      rel.split("/").some((segment) => segment.startsWith(".") || segment.trim() !== segment || validateName(segment))
    )
      return;
    const name = path.basename(rel, ".md");
    if (name.trim() !== name || validateName(name)) return;
    const folder = path.dirname(rel) === "." ? "" : path.dirname(rel);
    assertUnlinkedPath(files, rel);
    const parent = folder ? files.abs(folder) : files.root;
    if (!lstatSync(parent, { throwIfNoEntry: false })?.isDirectory()) return;
    accessSync(parent, constants.W_OK);
    return { path: rel, folder, name, parentIdentity: directoryIdentity(parent) };
  } catch {
    // Missing, unsupported or unprovable parent permissions/identity must
    // never be presented as permission to create.
    return;
  }
}
