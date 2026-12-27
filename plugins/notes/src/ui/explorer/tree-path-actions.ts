import type { host } from "@huhu/workbench";
import type { EngineLike, HostFsEntry } from "./filesDeps.js";

const failure = () => new Error("当前所选路径无法完整复制，请重新选择后重试。");
const parentOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const validPath = (path: string) =>
  !!path &&
  !/[\r\n\0]/.test(path) &&
  !path.startsWith("/") &&
  !path.endsWith("/") &&
  path.split("/").every((part) => !!part && part !== "." && part !== "..");

/** Marker from the dedicated authenticated workbench-files projection; no
 * generic protected result or path string by itself authorizes copying. */
export function isAgentsCopyMarker(entry: Pick<HostFsEntry, "path" | "kind" | "agentsAccess">): boolean {
  const [first, ...parts] = entry.path.split("/");
  return (
    first === ".agents" &&
    validPath(entry.path) &&
    !parts.some((part) => part.startsWith(".") || part.toLowerCase() === "node_modules") &&
    ((entry.kind === "dir" && entry.agentsAccess === "directory") ||
      (entry.kind === "file" && (entry.agentsAccess === "text" || entry.agentsAccess === "metadata")))
  );
}

interface TreeAccess {
  list(dir: string): Promise<{ entries: HostFsEntry[] }>;
  allowed(entry: HostFsEntry): boolean;
  current(): boolean;
}

export async function prepareTreeCopy(
  paths: readonly string[],
  kind: "full" | "relative",
  options: TreeAccess & { engine: EngineLike; native: ReturnType<typeof host> },
) {
  if (!paths.length || !options.current()) throw failure();
  let local: { root: string; platform: string } | undefined;
  if (kind === "full") {
    const { engine, native } = options;
    if (!native) throw failure();
    const [location, info, state] = await Promise.all([
      engine.call<{ root: string }>("vault.location", {}),
      native.appInfo(),
      native.vault.state(),
    ]);
    if (!state.path || !options.current()) throw failure();
    local = { root: location.root, platform: info.platform };
  }
  // Checking the actual selected parents must remain the final asynchronous read.
  const selected = await checkedTreePaths(paths, { ...options, allowAgentsCopy: true });
  return { count: selected.length, text: treePathText(selected, kind, local) };
}

/** Re-read only the actual parents of the captured selection via the authorized
 * listing. A denied/missing/filtered target rejects the entire batch. Never
 * read file contents or expand/load descendants for copying. */
export async function checkedTreePaths(
  paths: readonly string[],
  options: TreeAccess & {
    /** Only the copy path opts into this exact list projection; reveal never does. */
    allowAgentsCopy?: true;
  },
): Promise<string[]> {
  const exact = [...new Set(paths)];
  if (!exact.length || exact.some((path) => !validPath(path)) || !options.current()) throw failure();
  const parents = new Map<string, string[]>();
  for (const path of exact) {
    const dir = parentOf(path);
    const group = parents.get(dir);
    if (group) group.push(path);
    else parents.set(dir, [path]);
  }
  const verified: HostFsEntry[] = [];
  for (const [dir, paths] of parents) {
    if (!options.current()) throw failure();
    const { entries } = await options.list(dir);
    if (!options.current()) throw failure();
    const byPath = new Map<string, HostFsEntry | null>();
    for (const entry of entries) byPath.set(entry.path, byPath.has(entry.path) ? null : entry);
    for (const path of paths) {
      const entry = byPath.get(path);
      if (
        !entry ||
        ((entry.protected || path.split("/")[0] === ".agents") &&
          !(options.allowAgentsCopy && entry.protected === "agents" && isAgentsCopyMarker(entry))) ||
        entry.linkCycle ||
        entry.linkOutside ||
        !options.allowed(entry)
      )
        throw failure();
      verified.push(entry);
    }
  }
  // A view condition can change while a later parent is being read.
  if (!options.current() || verified.some((entry) => !options.allowed(entry))) throw failure();
  return exact;
}

/** The host/engine supplies the real local root and platform. No default root,
 * root-shaped relative fallback or Web path fabrication. */
export function treePathText(
  paths: readonly string[],
  kind: "relative" | "full",
  local?: { root: string; platform: string },
): string {
  if (!paths.length || paths.some((path) => !validPath(path))) throw failure();
  let rows = [...paths];
  if (kind === "full") {
    if (!local || /[\r\n\0]/.test(local.root)) throw failure();
    const windows = local.platform === "win32";
    if (windows ? !/^(?:[A-Za-z]:[\\/]|\\\\[^\\]+\\[^\\]+)/.test(local.root) : !local.root.startsWith("/"))
      throw failure();
    if (windows && paths.some((path) => path.includes("\\") || path.includes(":"))) throw failure();
    const separator = windows ? "\\" : "/";
    const root = windows ? local.root.replaceAll("/", "\\").replace(/\\+$/, "") : local.root.replace(/\/+$/, "");
    rows = paths.map((path) => root + separator + (windows ? path.replaceAll("/", "\\") : path));
  }
  const text = rows.join("\n");
  // The existing native clipboard IPC caps text at 100,000 characters.
  // Fail before clipboard write rather than reporting an ignored write.
  if (text.length > 100_000) throw failure();
  return text;
}
