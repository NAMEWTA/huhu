// `@huhu/editor/ok-explorer` 的公共类型（package.json exports 的 "types" 条件指向这里）。
// 实现（explorer.tsx）依赖 Vite 的 `@/` 别名与 Lingui 宏，只能被 vendor tsconfig 检查；消费者（plugins/notes）靠这份声明获得类型。
import type { ComponentType } from "react";

export interface HostTreePathActions {
  copyFull: boolean;
  canCopyRestrictedPath?: ((path: string) => boolean) | undefined;
  copy(paths: readonly string[], kind: "full" | "relative"): Promise<void>;
  reveal?: ((path: string) => Promise<void>) | undefined;
  revealLabel(name: string, onlyAnchor: boolean): string;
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

export interface FilesRouteDeps {
  list(dir: string, signal?: AbortSignal): Promise<{ entries: HostFsEntry[]; truncated?: boolean }>;
  listDocumentPaths?(): Promise<HostFsEntry[]>;
  isDisplayHidden(path: string, kind: HostFsEntry["kind"]): boolean;
  showHidden(): boolean;
  rename(input: {
    kind: "file" | "folder" | "asset";
    fromPath: string;
    toPath: string;
  }): Promise<{ moved: Record<string, string> }>;
  duplicate(input: { kind: "file" | "folder" | "asset"; path: string }): Promise<{ path: string; paths: string[] }>;
  createPage(input: { path: string; template?: string }): Promise<{ path: string }>;
  listTemplates?(): Promise<string[]>;
  importTemplate?(sourcePath: string): Promise<{ path: string }>;
  createFolder(input: { path: string }): Promise<{ path: string }>;
  upload?(input: {
    file: File;
    dir: string;
    name: string;
    notePath?: string;
  }): Promise<{ path: string; deduped?: boolean }>;
  workspace(): { root: string; separator: "/" | "\\" };
}

export interface OkExplorerProps {
  hostPathActions?: HostTreePathActions | undefined;
  newNotePrefix?: (() => string) | undefined;
  treeCommand?: { kind: "collapse" | "locate" } | undefined;
  deps: FilesRouteDeps;
  visibleFilePaths: ReadonlySet<string> | null;
  folderCount(path: string): { text: string; description: string } | undefined;
  onOpen(target: { kind: "file" | "folder" | "asset"; path: string; restricted?: boolean }): void;
  onDelete(paths: string[]): void;
  /** 仅可写时提供。菜单打开后若权限变化，须重新打开。 */
  onHide: ((path: string, kind: "file" | "folder") => void | Promise<void>) | undefined;
  locale?: "en" | "zh-Hans" | null;
  refreshToken?: number;
  watchDirectories?: import("./tree-refresh.js").WatchDirectories;
  mode?: "light" | "dark";
  menuItems?: {
    capture(): () => boolean;
    items(
      path: string,
      kind: "file" | "folder",
      current: () => boolean,
    ): readonly {
      id: string;
      label: string;
      onSelect: () => void;
    }[];
  };
  activePath?: string | null;
  activeFolderPath?: string | null | undefined;
}

export const OkExplorer: ComponentType<OkExplorerProps>;
export function notifyExplorerChanged(): void;
