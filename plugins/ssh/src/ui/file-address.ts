export interface Crumb {
  path: string;
  name: string;
}

/** "/" 与每一级目录；当前目录没有以 / 开头（尚未载入）时没有路径段。 */
export function crumbs(cwd: string): Crumb[] {
  if (!cwd.startsWith("/")) return [];
  const result: Crumb[] = [{ path: "/", name: "/" }];
  for (const name of cwd.split("/").filter(Boolean))
    result.push({ path: `${result.at(-1)!.path.replace(/\/$/u, "")}/${name}`, name });
  return result;
}

/** 超过上限时保留开头与末尾各若干段，中间段进入折叠菜单（长路径折叠，参考 Netcatty SftpBreadcrumb 的收纳）。 */
export function foldCrumbs(
  parts: readonly Crumb[],
  limit = 5,
  edge = 2,
): { head: Crumb[]; folded: Crumb[]; tail: Crumb[] } {
  if (parts.length <= limit) return { head: [...parts], folded: [], tail: [] };
  return { head: parts.slice(0, edge), folded: parts.slice(edge, -edge), tail: parts.slice(-edge) };
}

/** 上级目录；根目录与未载入时没有上级。 */
export function parentDirectory(cwd: string): string | undefined {
  if (!cwd.startsWith("/") || cwd === "/") return undefined;
  return cwd.split("/").slice(0, -1).join("/") || "/";
}
