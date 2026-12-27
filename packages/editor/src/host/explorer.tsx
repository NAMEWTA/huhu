// OkExplorer：上游 FileTree（OK 文件树 + 右键菜单）的 Huhu 宿主封装（S5，design §8）。
// 数据与写操作由宿主经 FilesRouteDeps 注入；本组件只负责提供者栈与 hostFetch / 隐藏钩子的生命周期。
// 经 `@huhu/editor/ok-explorer` 懒加载，notes 模块入口不静态引用 vendor（design §12）。
import "../rich/token-map.css";
import "../ok/ok-globals.css";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ExternalHandoffGateProvider } from "@/components/handoff/ExternalHandoffGate";
import { FileTree, type HostTreePathActions } from "@/components/FileTree";
import { PageListProvider } from "@/components/PageListContext";
import { DropdownMenuContainer } from "@/components/ui/dropdown-menu";
import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TreeRefresh, type WatchDirectories } from "./tree-refresh";
import { useEditorLanguage } from "./use-editor-language";
import { EditorLanguageNotice } from "./editor-language-notice";
import { emitDocumentsChanged } from "@/lib/documents-events";
import { setHostHiddenPaths, setHostMenuExtras } from "@/lib/host-hidden";
import { i18n } from "#huhu-editor-locale";
import { OkFetchContext } from "@/lib/ok-fetch";
import { HostConfigProvider } from "./config-provider";
import { DocumentProvider } from "./document-context";
import { createHostFetch } from "./host-fetch";
import { filesRoutes, type FilesRouteDeps } from "./routes/files";

export type { FilesRouteDeps } from "./routes/files";

export interface OkExplorerProps {
  hostPathActions?: HostTreePathActions | undefined;
  newNotePrefix?: (() => string) | undefined;
  treeCommand?: { kind: "collapse" | "locate" } | undefined;
  deps: FilesRouteDeps;
  visibleFilePaths: ReadonlySet<string> | null;
  folderCount(path: string): { text: string; description: string } | undefined;
  /** 用户在树里点开一个条目（文件 / 目录 / 非 Markdown 资源）。path 为 Vault 相对路径。 */
  onOpen(target: { kind: "file" | "folder" | "asset"; path: string; restricted?: boolean }): void;
  /** “隐藏”菜单：写显示规则偏好（仅树视图）。 */
  onDelete(paths: string[]): void;
  onHide(path: string, kind: "file" | "folder"): void | Promise<void>;
  locale?: "en" | "zh-Hans" | null;
  /** 宿主数据变化（外部 / 内部写入、隐藏规则变化）后递增，树据此重新列举。 */
  refreshToken?: number;
  watchDirectories?: WatchDirectories;
  /** 外观：跟随 Huhu 主题。 */
  mode?: "light" | "dark";
  /** 宿主追加的右键菜单项（Huhu 既有能力：移动到… / 星标 / 保存版本…）。 */
  menuItems?: (path: string, kind: "file" | "folder") => readonly { id: string; label: string; onSelect: () => void }[];
  /** 当前打开的文件（Vault 相对路径），树据此高亮。 */
  activePath?: string | null;
  /** Actual folder cursor, not a file or an inferred directory from an open document. */
  activeFolderPath?: string | null | undefined;
  children?: ReactNode;
}

/** 上游把 .txt 等文本文件也当作“文档”（docName 保留扩展名）；按已列举过的真实路径还原成 Vault 路径。 */
function resolveDocPath(docName: string, known: ReadonlySet<string>): string {
  for (const c of [`${docName}.md`, `${docName}.mdx`, docName]) if (known.has(c)) return c;
  return `${docName}.md`;
}

/** 通知树重新列举（外部变更监听 / 其他入口写入后调用）。 */
export function notifyExplorerChanged(): void {
  emitDocumentsChanged(["files"]);
}

export function OkExplorer({
  newNotePrefix,
  treeCommand,
  deps,
  visibleFilePaths,
  folderCount,
  onOpen,
  onDelete,
  onHide,
  locale = "en",
  refreshToken = 0,
  watchDirectories,
  mode = "light",
  activePath = null,
  activeFolderPath = null,
  menuItems,
  hostPathActions,
}: OkExplorerProps) {
  const [menuContainer, setMenuContainer] = useState<HTMLDivElement | null>(null);
  const attachExplorer = useCallback((node: HTMLDivElement | null) => {
    setMenuContainer(node?.closest("dialog") ? node : null);
  }, []);
  const target = locale ?? "en";
  const language = useEditorLanguage(target, locale !== null);
  const { ready, active } = language;
  const known = useMemo(() => new Set<string>(), [deps]);
  const restricted = useMemo(() => new Set<string>(), [deps]);
  const [queryClient] = useState(() => new QueryClient());
  const request = useMemo(() => {
    const tracked: FilesRouteDeps = {
      ...deps,
      list: async (dir, signal) => {
        const r = await deps.list(dir, signal);
        signal?.throwIfAborted();
        if (!r.truncated) {
          const prefix = dir ? dir + "/" : "";
          const children = new Set(r.entries.map((e) => e.path));
          for (const path of known) {
            if (!path.startsWith(prefix)) continue;
            const slash = path.indexOf("/", prefix.length);
            if (children.has(slash < 0 ? path : path.slice(0, slash))) continue;
            known.delete(path);
            restricted.delete(path);
          }
        }
        for (const e of r.entries) {
          known.add(e.path);
          if (e.protected || e.linkOutside || e.linkCycle) restricted.add(e.path);
          else restricted.delete(e.path);
        }
        return r;
      },
    };
    // 菜单回调变化时，子树的首次列举仍须命中已注册的文件路由。
    return createHostFetch(filesRoutes(tracked));
  }, [deps, known, restricted]);
  useEffect(() => {
    setHostHiddenPaths({ hide: (p, k) => onHide(p, k) });
    setHostMenuExtras(menuItems ? { items: menuItems } : null);
    return () => {
      setHostHiddenPaths(null);
      setHostMenuExtras(null);
    };
  }, [onHide, menuItems]);
  useEffect(() => {
    if (refreshToken > 0) notifyExplorerChanged();
  }, [refreshToken]);
  const host = useMemo(() => {
    const openFile = (kind: "asset" | "file", path: string) => onOpen({ kind, path, restricted: restricted.has(path) });
    return {
      // 选中高亮：树按 activeTarget / activeDocName 标出当前打开的文件
      activeDocName:
        !activeFolderPath && activePath && /\.(md|mdx)$/i.test(activePath)
          ? activePath.replace(/\.(md|mdx)$/i, "")
          : null,
      activeTarget: activeFolderPath
        ? { kind: "folder", target: activeFolderPath, folderPath: activeFolderPath }
        : !activePath
          ? null
          : /\.(md|mdx)$/i.test(activePath)
            ? {
                kind: "doc",
                target: activePath.replace(/\.(md|mdx)$/i, ""),
                docName: activePath.replace(/\.(md|mdx)$/i, ""),
              }
            : { kind: "asset", target: activePath, assetPath: activePath, mediaKind: null },
      openTarget: (t: { kind: string; docName?: string; folderPath?: string; assetPath?: string }) => {
        // 'large-file'：OK 对超过 512 KiB 的文档不进编辑器；Huhu 由查看器分派（viewers/dispatch.ts）决定上限，源码优先打开大笔记（P-S3-01）
        if (t.kind === "doc" || t.kind === "folder-index" || t.kind === "large-file")
          openFile("file", resolveDocPath(t.docName ?? "", known));
        else if (t.kind === "folder") onOpen({ kind: "folder", path: t.folderPath ?? "" });
        else if (t.kind === "asset") openFile("asset", t.assetPath ?? "");
      },
      openDocument: (docName: string) => openFile("file", resolveDocPath(docName, known)),
    };
  }, [onOpen, activePath, activeFolderPath, known, restricted]);
  const notice = <EditorLanguageNotice target={target} error={language.error} ready={ready} retry={language.retry} />;
  if (!ready) return notice;
  return (
    <>
      {notice}
      <I18nProvider i18n={i18n}>
        <ThemeProvider attribute="class" forcedTheme={mode}>
          <QueryClientProvider client={queryClient}>
            <TooltipProvider>
              <HostConfigProvider>
                <DocumentProvider host={host as never}>
                  <OkFetchContext value={request}>
                    <PageListProvider>
                      <ExternalHandoffGateProvider>
                        <SidebarProvider style={{ minHeight: 0, height: "100%", flex: 1 }}>
                          <div
                            ref={attachExplorer}
                            className="ok-root ok-explorer-root"
                            lang={active ?? target}
                            data-testid="ok-explorer"
                            style={{ display: "flex", flexDirection: "column", height: "100%", width: "100%" }}
                          >
                            <DropdownMenuContainer value={menuContainer}>
                              <TreeRefresh value={watchDirectories}>
                                <FileTree
                                  newNotePrefix={newNotePrefix}
                                  treeCommand={treeCommand}
                                  visibleFilePaths={visibleFilePaths}
                                  requestSystemDelete={onDelete}
                                  folderCount={folderCount}
                                  hostPathActions={hostPathActions}
                                />
                              </TreeRefresh>
                            </DropdownMenuContainer>
                          </div>
                        </SidebarProvider>
                      </ExternalHandoffGateProvider>
                    </PageListProvider>
                  </OkFetchContext>
                </DocumentProvider>
              </HostConfigProvider>
            </TooltipProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </I18nProvider>
    </>
  );
}
