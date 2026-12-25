import { lstatSync, realpathSync, type BigIntStats } from "node:fs";
import path from "node:path";
import { errors, type VaultListEntry } from "@huhu/contracts";
import { normalizeRelPath, protectedKindOf } from "./paths.js";

const texts = new Set([".md", ".mdx", ".txt", ".json", ".yaml", ".yml", ".toml", ".ini"]);

export function inWorkbenchAgents(relative: string): boolean {
  const [first, ...rest] = relative.split("/");
  return first === ".agents" && !rest.some((part) => part.startsWith(".") || protectedKindOf(part));
}

/** The only extra projection is the literal root .agents directory. No
 * symlinks, aliased paths, nested protected names or multi-link files. */
export function checkedWorkbenchAgents(root: string, relative: string) {
  const rel = normalizeRelPath(relative);
  if (!inWorkbenchAgents(rel) || rel !== relative) throw errors.permissionDenied("工作台技能文件");
  const physical = realpathSync(root);
  let absolute = physical;
  const parts = rel.split("/");
  let info: BigIntStats | undefined;
  for (const [index, part] of parts.entries()) {
    absolute = path.join(absolute, part);
    info = lstatSync(absolute, { bigint: true, throwIfNoEntry: false });
    if (!info) throw errors.notFound("工作台技能文件不存在");
    if ((index === 0 || index < parts.length - 1) && !info.isDirectory())
      throw errors.permissionDenied("工作台技能文件");
    if (info.isSymbolicLink() || (!info.isDirectory() && (!info.isFile() || info.nlink !== 1n)))
      throw errors.permissionDenied("工作台技能文件");
  }
  if (!info || realpathSync(absolute) !== absolute) throw errors.permissionDenied("工作台技能文件");
  return { relative: rel, absolute, info };
}

export function workbenchAgentsEntry(root: string, relative: string): VaultListEntry {
  const { info } = checkedWorkbenchAgents(root, relative);
  const name = relative.split("/").at(-1)!;
  return {
    name,
    path: relative,
    kind: info.isDirectory() ? "dir" : "file",
    protected: "agents",
    agentsAccess: info.isDirectory() ? "directory" : texts.has(path.extname(name).toLowerCase()) ? "text" : "metadata",
    ...(info.isFile() && { size: Number(info.size) }),
    mtimeMs: Number(info.mtimeMs),
  };
}

export function workbenchAgentsTextPath(root: string, relative: string): string {
  const { absolute, info } = checkedWorkbenchAgents(root, relative);
  if (!info.isFile() || !texts.has(path.extname(relative).toLowerCase()))
    throw errors.permissionDenied("仅普通技能文本可读取");
  return absolute;
}

/** The trusted release directory list, never a mutable file inside this Vault,
 * is the source for current bundled ownership. Unknown catalogue = unknown. */
export function workbenchAgentsOrigin(relative: string, bundledDirectories: readonly string[] | null) {
  if (bundledDirectories === null) return "unknown" as const;
  if (bundledDirectories.some((directory) => relative === directory || relative.startsWith(directory + "/")))
    return "bundled" as const;
  return "unmanaged" as const;
}
