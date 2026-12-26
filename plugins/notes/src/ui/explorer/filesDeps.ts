import { noteTemplateInput, type VaultListEntry, type VaultListOutput } from "@huhu/contracts";
import { attachFile } from "../attach.js";
import type { DisplayHidden } from "./displayRules.js";
import { changedDirectories } from "./tree-events.js";

/** 资源管理器的宿主依赖（OK 文件树 → Huhu 能力）。纯逻辑，可单测；React 与 vendor 都不在这里。 */
export interface EngineLike {
  call<T>(capability: string, input?: unknown, opts?: { write?: boolean; signal?: AbortSignal }): Promise<T>;
}

export interface HostFsEntry {
  name: string;
  path: string;
  kind: "file" | "dir" | "symlink";
  size?: number;
  mtimeMs?: number;
  protected?: string;
  agentsAccess?: VaultListEntry["agentsAccess"];
  linkOutside?: boolean;
  linkCycle?: boolean;
}

export interface ListedDirState {
  entries: Pick<HostFsEntry, "path" | "kind" | "agentsAccess">[];
  truncated: boolean;
}

/** 每份快照只扫描一次文件，再按目录汇总到祖先。点文件可见，点目录及其后代不可见。 */
export function indexedFolderCounts(
  entries: readonly { path: string; type: "file" | "dir" }[],
  hidden: DisplayHidden,
  visibleFilePaths: ReadonlySet<string> | null = null,
) {
  const direct = new Map<string, number>();
  for (const { path, type } of entries) {
    if (type === "file" && visibleFilePaths && !visibleFilePaths.has(path)) continue;
    const dir = type === "dir" ? path : dirOf(path);
    if (!dir || dir.startsWith(".") || dir.includes("/.")) continue;
    if (hidden(path, type)) continue;
    direct.set(dir, (direct.get(dir) ?? 0) + Number(type === "file"));
  }
  const counts = new Map<string, number>();
  for (const [dir, files] of direct) {
    for (let parent = dir; parent; parent = dirOf(parent)) counts.set(parent, (counts.get(parent) ?? 0) + files);
  }
  return counts;
}

/** 只保留可见的直属文件数和子目录边。不能据此打开文件或授权复制。 */
export interface FolderProjection {
  files: number;
  partial: boolean;
  children: string[];
}
export function projectFolder(listing: ListedDirState, hidden: DisplayHidden, visible: ReadonlySet<string> | null) {
  const result: FolderProjection = { files: 0, partial: listing.truncated, children: [] };
  for (const entry of listing.entries) {
    if (hidden(entry.path, entry.kind)) continue;
    if (entry.kind === "dir") result.children.push(entry.path);
    else if (!visible || visible.has(entry.path)) result.files++;
  }
  return result;
}

/** 按需合并已读目录与未展开子树。只读内存，子目录不完整时祖先也显示下限。 */
export function folderFileCounts(
  indexed: ReadonlyMap<string, number> | undefined,
  loaded: ReadonlyMap<string, ListedDirState>,
  hidden: DisplayHidden,
  visibleFilePaths: ReadonlySet<string> | null,
  retained?: ReadonlyMap<string, FolderProjection>,
) {
  type Count = { files: number; partial: boolean };
  const cache = new Map<string, Count>();
  const count = (dir: string): Count | undefined => {
    const cached = cache.get(dir);
    if (cached) return cached;
    const current = loaded.get(dir);
    const listing = current ? projectFolder(current, hidden, visibleFilePaths) : retained?.get(dir);
    // 索引由文件反推目录，因此已知快照中不含任何文件的目录没有条目。
    if (!listing) {
      // .agents is intentionally excluded from the index; an unread branch
      // is not an empty one.
      if (dir === ".agents" || dir.startsWith(".agents/")) return { files: 0, partial: true };
      return indexed && { files: indexed.get(dir) ?? 0, partial: false };
    }
    let { files, partial } = listing;
    for (const childPath of listing.children) {
      const child = count(childPath);
      files += child?.files ?? 0;
      partial ||= child?.partial ?? true;
    }
    const result = { files, partial };
    cache.set(dir, result);
    return result;
  };
  return (dir: string) => {
    const total = count(dir);
    return total && String(total.files) + (total.partial ? "+" : "");
  };
}

export interface FilesDepsOptions {
  engine: EngineLike;
  initialDocuments?(): Promise<readonly { path: string }[] | undefined>;
  isDisplayHidden: DisplayHidden;
  getShowHidden(): boolean;
  /** A08：移动 / 重命名 / 复制 / 删除之前，把打开着的相关文档落盘；返回 false 表示失败（不继续、不丢草稿）。 */
  beforeMutate(paths: string[]): Promise<boolean>;
  holdOpenPaths?<T>(from: string, move: () => Promise<T>): Promise<T>;
  /** 内部改名 / 移动完成：标签、选中项、展开状态据此重定位。 */
  onMoved(moved: Record<string, string>): void;
  /** 一层列举完成（计数用）。 */
  onListed?(dir: string, state: ListedDirState): void;
  isCurrent?(): boolean;
  getRoot(): string;
}

/** 单层分页上限：2000 条 × 10 页；超出标“已加载”，不冒充完整（A09）。 */
export const LIST_PAGE_LIMIT = 2000;
export const LIST_MAX_PAGES = 10;
const MAX_DEFERRED_PATHS = 256;

const dirOf = (p: string): string => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
const baseOf = (p: string): string => p.split("/").at(-1) ?? p;
const join = (dir: string, name: string): string => (dir ? `${dir}/${name}` : name);

/** 把“先移动、再改名”两步的结果合成 from → to。 */
export function composeMoves(first: Record<string, string>, second: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [a, b] of Object.entries(first)) out[a] = second[b] ?? b;
  for (const [a, b] of Object.entries(second)) if (!Object.values(first).includes(a)) out[a] = b;
  return out;
}

const toFs = (e: VaultListEntry): HostFsEntry => ({
  name: e.name,
  path: e.path,
  kind: e.kind,
  ...(e.size !== undefined ? { size: e.size } : {}),
  ...(e.mtimeMs !== undefined ? { mtimeMs: e.mtimeMs } : {}),
  ...(e.protected ? { protected: e.protected } : {}),
  ...(e.agentsAccess ? { agentsAccess: e.agentsAccess } : {}),
  ...(e.linkTarget && !e.linkTarget.inside ? { linkOutside: true } : {}),
  ...(e.linkTarget?.cycle ? { linkCycle: true } : {}),
});

export function createFilesDeps(o: FilesDepsOptions) {
  let initialDocuments = o.initialDocuments;
  const checkAccess = () => {
    if (o.isCurrent && !o.isCurrent()) throw new Error("目录读取已失效，请重新打开。");
  };
  // Check again between cursor pages, after a draft flush and before the second step of
  // a move+rename. Preserve successful write receipts even if the UI loses access in flight.
  const guardedEngine: EngineLike = {
    async call<T>(capability: string, input?: unknown, opts?: { write?: boolean; signal?: AbortSignal }) {
      checkAccess();
      const result = await o.engine.call<T>(capability, input, opts);
      if (!opts?.write) checkAccess();
      return result;
    },
  };
  const ensureFlushed = async (paths: string[]): Promise<void> => {
    checkAccess();
    if (!(await o.beforeMutate(paths))) throw new Error("打开的文档有未保存的修改且无法落盘，已取消操作（草稿未丢失）");
  };
  type DirectoryFilter = (dir: string) => boolean;
  const watchers = new Map<(affected: DirectoryFilter) => void, () => string[]>();
  const pending = new Set<{ dir: string; publish: boolean }>();
  // Bound to this engine and access generation. Only re-listing can wait for a
  // retained pane to return. Pending cursors and path checks are retired now.
  const deferred = new Set<string>();
  function invalidate(affected: DirectoryFilter, notify: boolean) {
    for (const receipt of pending) if (affected(receipt.dir)) pending.delete(receipt);
    if (!notify) return;
    for (const changed of watchers.keys()) changed(affected);
  }
  async function readDirectory(dir: string, publish: boolean, signal?: AbortSignal) {
    const receipt = { dir, publish };
    pending.add(receipt);
    try {
      const entriesByPath = new Map<string, HostFsEntry | null>();
      let cursor: string | undefined;
      let truncated = false;
      let repeated = false;
      for (let page = 0; page < LIST_MAX_PAGES; page++) {
        signal?.throwIfAborted();
        const r = await guardedEngine.call<VaultListOutput>(
          "vault.list",
          {
            dir,
            includeProtected: false,
            purpose: "workbench-files",
            limit: LIST_PAGE_LIMIT,
            ...(cursor ? { cursor } : {}),
          },
          signal ? { signal } : undefined,
        );
        signal?.throwIfAborted();
        if (!pending.has(receipt)) throw new Error("目录已变化，请刷新后重试。");
        for (const entry of r.entries) {
          if (entriesByPath.has(entry.path)) {
            // The same path may change kind between cursor pages. Even a
            // filtered receipt makes this an observed incomplete snapshot.
            repeated = true;
            truncated = true;
            // A menu action needs an unambiguous live identity. Other selected
            // paths remain verifiable. The normal tree still uses the latest row.
            if (!publish) {
              entriesByPath.set(entry.path, null);
              continue;
            }
          }
          const agents = entry.path === ".agents" || entry.path.startsWith(".agents/");
          const visible = agents
            ? entry.protected === "agents" &&
              ((entry.kind === "dir" && entry.agentsAccess === "directory") ||
                (entry.kind === "file" && (entry.agentsAccess === "text" || entry.agentsAccess === "metadata")))
            : !entry.protected && !entry.agentsAccess && (entry.kind !== "dir" || !entry.name.startsWith("."));
          // Keep the path identity, but never retain metadata from an earlier
          // visible receipt if this one fails the existing projection.
          entriesByPath.set(entry.path, visible ? toFs(entry) : null);
        }
        cursor = r.nextCursor;
        if (!cursor) break;
        if (page === LIST_MAX_PAGES - 1) truncated = true;
      }
      const entries = [...entriesByPath.values()].filter((entry): entry is HostFsEntry => entry !== null);
      if (repeated) {
        // Match listDir's directory-first, code-point order for the latest kind.
        const key = (entry: HostFsEntry) => `${entry.kind === "dir" ? 0 : 1}:${entry.name}`;
        entries.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
      }
      checkAccess();
      // Path actions verify the live directory independently. They may not replace a tree
      // listing or retire its pending cursor. Structural invalidation still covers both.
      if (!publish) return { entries, truncated };
      // A later success supersedes earlier reads even when no event arrived.
      // Keep newer requests live, and do not retire a valid read on a failed retry.
      for (const previous of pending) {
        if (previous === receipt) break;
        if (previous.publish && previous.dir === dir) pending.delete(previous);
      }
      o.onListed?.(dir, { entries, truncated });
      return { entries, truncated };
    } finally {
      pending.delete(receipt);
    }
  }
  return {
    expandedDirectories() {
      return new Set([...watchers.values()].flatMap((expanded) => expanded()));
    },
    watchDirectories(listener: (affected: DirectoryFilter) => void, expanded: () => string[]) {
      watchers.set(listener, expanded);
      return () => {
        watchers.delete(listener);
      };
    },
    invalidateDirectories(paths: readonly string[], active: boolean) {
      const affected = changedDirectories(paths);
      invalidate(affected, active);
      if (!active && !deferred.has("")) {
        // Only the wake-up notification can be coalesced. Even after overflow
        // the next event must retire newly started reads above.
        for (const path of paths) {
          deferred.add(path);
          if (!path || deferred.size > MAX_DEFERRED_PATHS) break;
        }
        if (!paths.length || deferred.has("") || deferred.size > MAX_DEFERRED_PATHS) {
          deferred.clear();
          deferred.add("");
        }
      }
      return affected;
    },
    resumeDirectories(refreshAll: boolean) {
      if (!deferred.size) return;
      const affected = refreshAll ? undefined : changedDirectories(deferred);
      deferred.clear();
      // A new projection already reloads the root and all expanded children.
      // Starting a second child read here would race that full refresh.
      if (affected) invalidate(affected, true);
    },
    list: (dir: string, signal?: AbortSignal) => readDirectory(dir, true, signal),
    inspectDirectory: (dir: string) => readDirectory(dir, false),
    async listDocumentPaths(): Promise<HostFsEntry[]> {
      checkAccess();
      // Only seed the first page catalog from its enclosing pane. Explicit
      // refreshes must see changes even before the next directory event.
      const seed = initialDocuments;
      initialDocuments = undefined;
      const current = seed && (await seed());
      checkAccess();
      const notes = current ?? (await guardedEngine.call<{ path: string }[]>("notes.list", { filter: "all" }));
      return notes
        .filter(
          (n) =>
            !n.path
              .split("/")
              .slice(0, -1)
              .some((part) => part.startsWith(".")),
        )
        .map((n) => ({ name: baseOf(n.path), path: n.path, kind: "file" as const }));
    },
    isDisplayHidden: o.isDisplayHidden,
    showHidden: () => o.getShowHidden(),
    async rename(i: { kind: "file" | "folder" | "asset"; fromPath: string; toPath: string }) {
      const rename = async () => {
        await ensureFlushed([i.fromPath]);
        let moved: Record<string, string> = {};
        let cur = i.fromPath;
        try {
          if (dirOf(i.fromPath) !== dirOf(i.toPath)) {
            const r = await guardedEngine.call<{ moved: Record<string, string> }>(
              "notes.move",
              { path: cur, targetDir: dirOf(i.toPath) },
              { write: true },
            );
            moved = r.moved;
            cur = join(dirOf(i.toPath), baseOf(i.fromPath));
          }
          if (baseOf(cur) !== baseOf(i.toPath)) {
            const r = await guardedEngine.call<{ moved: Record<string, string> }>(
              "notes.rename",
              { path: cur, newName: baseOf(i.toPath) },
              { write: true },
            );
            moved = composeMoves(moved, r.moved);
          }
          return { moved };
        } finally {
          if (Object.keys(moved).length) o.onMoved(moved);
        }
      };
      return o.holdOpenPaths ? o.holdOpenPaths(i.fromPath, rename) : rename();
    },
    async duplicate(i: { kind: "file" | "folder" | "asset"; path: string }) {
      await ensureFlushed([i.path]);
      const r = await guardedEngine.call<{ path: string; paths?: string[] }>(
        "notes.duplicate",
        { path: i.path },
        { write: true },
      );
      return { path: r.path, paths: r.paths ?? [r.path] };
    },
    listTemplates: () => guardedEngine.call<string[]>("notes.templates.list"),
    importTemplate: (sourcePath: string) =>
      guardedEngine.call<{ path: string }>("notes.templates.import", { path: sourcePath }, { write: true }),
    async createPage(i: { path: string; template?: string }) {
      const name = baseOf(i.path);
      if (/\.[A-Za-z0-9]+$/.test(name) && !/\.(md|mdx)$/i.test(name))
        throw new Error("目前只能创建 Markdown 笔记（.md）");
      const folder = dirOf(i.path);
      const template = i.template ? noteTemplateInput(i.template) : {};
      const r = await guardedEngine.call<{ path: string }>(
        "notes.create",
        { name: name.replace(/\.(md|mdx)$/i, ""), ...(folder ? { folder } : {}), ...template },
        { write: true },
      );
      return { path: r.path };
    },
    async createFolder(i: { path: string }) {
      await guardedEngine.call("folders.create", { path: i.path }, { write: true });
      return { path: i.path };
    },
    async upload(i: { file: File; dir: string; name: string; notePath?: string }) {
      const r = await attachFile(guardedEngine, {
        file: i.file,
        name: i.name,
        ...(i.notePath ? { notePath: i.notePath } : { dir: i.dir }),
      });
      return { path: r.path, ...(r.deduped ? { deduped: true } : {}) };
    },
    workspace: () => ({ root: o.getRoot(), separator: "/" as const }),
  };
}
