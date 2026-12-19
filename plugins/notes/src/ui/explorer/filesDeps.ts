import type { VaultListEntry, VaultListOutput } from "@huhu/contracts";
import { attachFile } from "../attach.js";
import { isHiddenPath } from "./hiddenPaths.js";

/** 资源管理器的宿主依赖（OK 文件树 → Huhu 能力）。纯逻辑，可单测；React 与 vendor 都不在这里。 */
export interface EngineLike {
  call<T>(capability: string, input?: unknown, opts?: { write?: boolean }): Promise<T>;
}

export interface HostFsEntry {
  name: string;
  path: string;
  kind: "file" | "dir" | "symlink";
  size?: number;
  mtimeMs?: number;
  protected?: string;
  linkOutside?: boolean;
  linkCycle?: boolean;
}

export interface ListedDirState {
  entries: { path: string; kind: "file" | "dir" | "symlink" }[];
  truncated: boolean;
}

/** 未展开的目录用现有索引预览，不逐个读取子目录。只计直属文件。 */
export function indexedFolderCounts(entries: readonly { path: string; type: "file" | "dir" }[], hidden: readonly string[], visibleFilePaths: ReadonlySet<string> | null = null) {
  const counts = new Map<string, number>();
  for (const { path, type } of entries) {
    if (type === "file" && visibleFilePaths && !visibleFilePaths.has(path)) continue;
    if (hidden.length && isHiddenPath(path, hidden)) continue;
    if (type === "dir") {
      if (!counts.has(path)) counts.set(path, 0);
    } else {
      const slash = path.lastIndexOf("/");
      if (slash < 0) continue;
      const dir = path.slice(0, slash);
      counts.set(dir, (counts.get(dir) ?? 0) + 1);
    }
  }
  return counts;
}

/** 已列举的目录以实际列表为准。截断时显示下限，未列举、未索引的目录不显示 0。 */
export function listedFolderCount(state: ListedDirState, hidden: readonly string[], visibleFilePaths: ReadonlySet<string> | null = null): string {
  let files = 0;
  for (const entry of state.entries) {
    if (entry.kind !== "dir" && (!visibleFilePaths || visibleFilePaths.has(entry.path)) && !isHiddenPath(entry.path, hidden)) files++;
  }
  return String(files) + (state.truncated ? "+" : "");
}

export interface FilesDepsOptions {
  engine: EngineLike;
  getHidden(): readonly string[];
  getShowHidden(): boolean;
  /** A08：移动 / 重命名 / 复制 / 删除之前，把打开着的相关文档落盘；返回 false 表示失败（不继续、不丢草稿）。 */
  beforeMutate(paths: string[]): Promise<boolean>;
  holdOpenPaths?<T>(from: string, move: () => Promise<T>): Promise<T>;
  /** 内部改名 / 移动完成：标签、选中项、展开状态据此重定位。 */
  onMoved(moved: Record<string, string>): void;
  /** 一层列举完成（计数用）。 */
  onListed?(dir: string, state: ListedDirState): void;
  getRoot(): string;
}

/** 单层分页上限：2000 条 × 10 页；超出标“已加载”，不冒充完整（A09）。 */
export const LIST_PAGE_LIMIT = 2000;
export const LIST_MAX_PAGES = 10;

const dirOf = (p: string): string => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
const baseOf = (p: string): string => p.split("/").at(-1) ?? p;
const join = (dir: string, name: string): string => (dir ? `${dir}/${name}` : name);

export function noteTemplateInput(template: string) {
  return ["blank", "quick-note", "meeting", "project", "daily"].includes(template) ? { template } : { templatePath: template };
}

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
  ...(e.linkTarget && !e.linkTarget.inside ? { linkOutside: true } : {}),
  ...(e.linkTarget?.cycle ? { linkCycle: true } : {}),
});

export function createFilesDeps(o: FilesDepsOptions) {
  const ensureFlushed = async (paths: string[]): Promise<void> => {
    if (!(await o.beforeMutate(paths))) throw new Error("打开的文档有未保存的修改且无法落盘，已取消操作（草稿未丢失）");
  };
  return {
    async list(dir: string) {
      const entries: HostFsEntry[] = [];
      let cursor: string | undefined;
      let truncated = false;
      for (let page = 0; page < LIST_MAX_PAGES; page++) {
        const r = await o.engine.call<VaultListOutput>("vault.list", { dir, includeProtected: false, limit: LIST_PAGE_LIMIT, ...(cursor ? { cursor } : {}) });
        entries.push(...r.entries.filter((entry) => !entry.protected && (entry.kind !== "dir" || !entry.name.startsWith("."))).map(toFs));
        cursor = r.nextCursor;
        if (!cursor) break;
        if (page === LIST_MAX_PAGES - 1) truncated = true;
      }
      o.onListed?.(dir, { entries, truncated });
      return { entries, truncated };
    },
    async listDocumentPaths(): Promise<HostFsEntry[]> {
      const notes = await o.engine.call<{ path: string }[]>("notes.list", { filter: "all" });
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
    hiddenPaths: () => o.getHidden(),
    showHidden: () => o.getShowHidden(),
    async rename(i: { kind: "file" | "folder" | "asset"; fromPath: string; toPath: string }) {
      const rename = async () => {
        await ensureFlushed([i.fromPath]);
        let moved: Record<string, string> = {};
        let cur = i.fromPath;
        try {
          if (dirOf(i.fromPath) !== dirOf(i.toPath)) {
            const r = await o.engine.call<{ moved: Record<string, string> }>("notes.move", { path: cur, targetDir: dirOf(i.toPath) }, { write: true });
            moved = r.moved;
            cur = join(dirOf(i.toPath), baseOf(i.fromPath));
          }
          if (baseOf(cur) !== baseOf(i.toPath)) {
            const r = await o.engine.call<{ moved: Record<string, string> }>("notes.rename", { path: cur, newName: baseOf(i.toPath) }, { write: true });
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
      const r = await o.engine.call<{ path: string; paths?: string[] }>("notes.duplicate", { path: i.path }, { write: true });
      return { path: r.path, paths: r.paths ?? [r.path] };
    },
    listTemplates: () => o.engine.call<string[]>("notes.templates.list"),
    importTemplate: (sourcePath: string) => o.engine.call<{ path: string }>("notes.templates.import", { path: sourcePath }, { write: true }),
    async createPage(i: { path: string; template?: string }) {
      const name = baseOf(i.path);
      if (/\.[A-Za-z0-9]+$/.test(name) && !/\.(md|mdx)$/i.test(name)) throw new Error("目前只能创建 Markdown 笔记（.md）");
      const folder = dirOf(i.path);
      const template = i.template ? noteTemplateInput(i.template) : {};
      const r = await o.engine.call<{ path: string }>("notes.create", { name: name.replace(/\.(md|mdx)$/i, ""), ...(folder ? { folder } : {}), ...template }, { write: true });
      return { path: r.path };
    },
    async createFolder(i: { path: string }) {
      await o.engine.call("folders.create", { path: i.path }, { write: true });
      return { path: i.path };
    },
    async upload(i: { file: File; dir: string; name: string; notePath?: string }) {
      const r = await attachFile(o.engine, { file: i.file, name: i.name, ...(i.notePath ? { notePath: i.notePath } : { dir: i.dir }) });
      return { path: r.path, ...(r.deduped ? { deduped: true } : {}) };
    },
    workspace: () => ({ root: o.getRoot(), separator: "/" as const }),
  };
}
