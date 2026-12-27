import { ARCHIVE_ROOT, archiveSegments, isKnowledgeWikiPath, type DocTab } from "@huhu/contracts";
import { ContentButton } from "@huhu/ui/controls";
import { Folder } from "lucide-react";
import { useEffect, useRef, useState, type Dispatch, type RefObject } from "react";
import type { ImageOpenIntent } from "./viewers/image-origin.js";
import type { FileTreeCommand, NoteRef } from "./NoteExplorer.js";
import { a } from "./archives/i18n.js";
import { ArchivesSidebar, type ArchivesSidebarProps } from "./archives/ArchivesSidebar.js";
import { archiveFolderRoute, archiveNoteRoute, archiveOfFile, folderName } from "./archives/route.js";
import { documentSessions } from "./documents/useDocumentSession.js";
import { tabFilePath, tabKey } from "./tabs/docTabs.js";
import {
  archiveRecordTab,
  archiveSelectionOf,
  archiveTypeTab,
  archivesHomeTab,
  fileTab,
  type ShellAction,
  type ShellState,
} from "./tabs/shellState.js";

interface NotesTabNavigationOptions {
  shell: ShellState;
  dispatch: Dispatch<ShellAction>;
  tab: DocTab | null;
  selected: string | null;
  vaultId: string;
  vaultRef: RefObject<string>;
  generation: number;
  every: { readonly data: readonly NoteRef[] | undefined };
  narrow: boolean;
  setBrowse(open: boolean): void;
  setKnowledgeView(view: "files"): void;
  setSection(section: "all"): void;
  resetLocateSearch(path: string): void;
  prepareViewerOpen(path: string, restricted: boolean, presentation: "detail" | "catalog"): void;
  setError(error: string): void;
}

/** Owns the live visit's tab/path intent, temporary tree cursor and archive
 * browse position. The shell remains the only reducer and persistent tab store.
 * File writes, move barriers and browser/request subscriptions stay in NotesModule.
 */
export function useNotesTabNavigation({
  shell,
  dispatch,
  tab,
  selected,
  vaultId,
  vaultRef,
  generation,
  every,
  narrow,
  setBrowse,
  setKnowledgeView,
  setSection,
  resetLocateSearch,
  prepareViewerOpen,
  setError,
}: NotesTabNavigationOptions) {
  const activeTabRef = useRef(tab);
  activeTabRef.current = tab;
  const archiveTab = tab && tab.kind !== "file" ? tab : null;
  const [directories, setDirectories] = useState<ReadonlyMap<string, { path: string; expanded: readonly string[] }>>(
    new Map(),
  );
  const recordRoot =
    archiveTab?.kind === "archive-record" ? `${ARCHIVE_ROOT}/${archiveTab.type}/${archiveTab.name}/` : "";
  const browseState = directories.get(recordRoot);
  const directory = browseState?.path ?? "";
  const rememberDirectory = (record: string, path: string, expanded?: readonly string[]) => {
    setDirectories((previous) =>
      new Map(previous).set(record, { path, expanded: expanded ?? previous.get(record)?.expanded ?? [] }),
    );
  };
  const [treeRequest, setTreeRequest] = useState<{ tab: typeof tab; command: FileTreeCommand }>();
  // 切走后丢弃临时目标。标签对象会复用，不能在切回来时重新执行旧请求。
  if (treeRequest && treeRequest.tab !== tab) setTreeRequest(undefined);
  const pendingArchive = useRef<{ key: string } | null>(null);
  useEffect(
    () => () => {
      pendingArchive.current = null;
    },
    [],
  );
  const closeTab = (key: string) => {
    if (pendingArchive.current?.key === key) pendingArchive.current = null;
    dispatch({ type: "close", key });
  };

  const clearTreeRequest = () => setTreeRequest(undefined);
  const resetDirectories = () => setDirectories(new Map());
  const cancelPendingArchive = () => {
    pendingArchive.current = null;
  };
  const runFileCommand = (command: FileTreeCommand) => {
    if (command.kind === "locate") {
      resetLocateSearch(command.path);
      dispatch({ type: "sidebar", action: { type: "choose", context: "files" } });
      if (narrow) setBrowse(true);
    }
    setTreeRequest({ tab, command });
  };
  const revealFile = (path: string) => runFileCommand({ kind: "locate", path });
  const remapSelected = (from: string, to: string) => {
    dispatch({ type: "remap", from, to });
    setDirectories((previous) => {
      if (!previous.size) return previous;
      const relocate = (path: string) =>
        path === from || path.startsWith(from + "/") ? to + path.slice(from.length) : path;
      return new Map(
        [...previous].map(
          ([root, branch]) =>
            [relocate(root), { path: relocate(branch.path), expanded: branch.expanded.map(relocate) }] as const,
        ),
      );
    });
  };
  const expandTo = (dir: string) => {
    const parts = dir.split("/").filter(Boolean);
    parts.forEach((_, i) =>
      dispatch({
        type: "sidebar",
        action: { type: "expand", path: parts.slice(0, i + 1).join("/"), open: true, context: "files" },
      }),
    );
  };
  const revealInArchives = (key: string | null) => {
    const type = key && archiveSegments(key)?.[0];
    if (type)
      dispatch({
        type: "sidebar",
        action: { type: "expand", path: `${ARCHIVE_ROOT}/${type}`, open: true, context: "archives" },
      });
  };
  function showDocuments() {
    setTreeRequest(undefined);
    setBrowse(false);
    setKnowledgeView("files");
  }
  /** 打开档案首页（唯一的标签，重复点击只聚焦）。 */
  const openArchivesHome = () => {
    showDocuments();
    pendingArchive.current = null;
    dispatch({ type: "open", tab: archivesHomeTab(vaultRef.current) });
  };
  /** 打开档案类型页（真实标签）。 */
  const openArchiveType = (typePath: string) => {
    showDocuments();
    pendingArchive.current = null;
    const t = archiveTypeTab(vaultRef.current, typePath);
    if (!t) return openArchivesHome();
    dispatch({ type: "open", tab: t });
    revealInArchives(archiveSelectionOf(t));
  };
  /** 档案以文件夹路径标识；打开的是真实的档案记录标签（同一 index.md 与 Markdown 视图共用会话）。 */
  const openArchive = (dir: string): void => {
    pendingArchive.current = null;
    const t = archiveRecordTab(vaultRef.current, dir);
    if (!t) return openTarget(dir);
    const show = () => {
      showDocuments();
      dispatch({ type: "open", tab: t });
      revealInArchives(archiveSelectionOf(t));
    };
    const current = activeTabRef.current;
    if (current?.kind !== "file" || current.path !== tabFilePath(t)) {
      show();
      return;
    }
    const request = { key: tabKey(t) };
    pendingArchive.current = request;
    void (async () => {
      try {
        await documentSessions.get(t.vaultId, current.path)?.drainEditors();
        if (pendingArchive.current === request && activeTabRef.current === current && vaultRef.current === t.vaultId)
          show();
      } catch (e) {
        if (pendingArchive.current === request) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (pendingArchive.current === request) pendingArchive.current = null;
      }
    })();
  };
  const openArchiveFolder = (dir: string) => {
    const route = archiveFolderRoute(dir);
    if (route?.kind === "archive") return openArchive(route.path);
    if (route?.kind === "type") return openArchiveType(route.path);
    if (route?.kind === "home") openArchivesHome();
  };
  /** 双链 / 出链 / 反链的目标：文件夹按文件夹打开，其余在笔记里找；档案的 index.md 打开为档案记录标签。 */
  const openTarget = (target: string): void => {
    if (target.endsWith("/")) {
      const dir = target.replace(/\/+$/, "");
      const idx = (every.data ?? []).find((x) => x.path.toLowerCase() === `${dir.toLowerCase()}/index.md`);
      if (idx) return openLinked(idx.path);
      return archiveFolderRoute(dir) ? openArchiveFolder(dir) : (setSection("all"), expandTo(dir));
    }
    const hit = (every.data ?? []).find((x) => x.path === target || x.path === `${target}.md`);
    if (hit) openLinked(hit.path);
    else if (/\.[A-Za-z0-9]+$/.test(target) && target.includes("/")) openLinked(target); // 刚创建、列表还没刷新的文件
  };
  /** 文件树 / 标签条的打开：永远是文件标签（Markdown 视图）；档案的 index.md 在这里也是 Markdown（E04）。 */
  const openNote = (
    path: string,
    restricted = false,
    presentation: "detail" | "catalog" = "detail",
    agentsTree = false,
  ) => {
    // An explicit file open supersedes the previous folder cursor, including
    // reopening the same document/tab.
    setFolderSelection(null);
    showDocuments();
    pendingArchive.current = null;
    prepareViewerOpen(path, restricted, presentation);
    dispatch({
      type: "open",
      tab: fileTab(vaultRef.current, path, agentsTree ? "agents" : restricted ? "viewer" : "rich"),
    });
    if (!archiveSegments(path) && !isKnowledgeWikiPath(path)) expandTo(path.split("/").slice(0, -1).join("/"));
  };
  const [folderSelection, setFolderSelection] = useState<{
    folder: string;
    tab: typeof tab;
    vaultId: string;
    generation: number;
  } | null>(null);
  const selectedFolder =
    folderSelection &&
    folderSelection.tab === tab &&
    folderSelection.vaultId === vaultId &&
    folderSelection.generation === generation
      ? folderSelection.folder
      : null;
  const currentFolder =
    selectedFolder ?? (directory || (selected?.includes("/") ? selected.slice(0, selected.lastIndexOf("/")) : ""));
  /** 链接 / 请求 / 命令面板的打开：档案的 index.md 就是档案记录标签，其余是文件标签。 */
  const openLinked = (path: string): void => (archiveNoteRoute(path) ? openArchive(path) : openNote(path));
  const focusTab = (key: string) => {
    showDocuments();
    pendingArchive.current = null;
    const next = shell.tabs.tabs.find((x) => tabKey(x) === key);
    if (next?.kind === "archive-record" && tab?.kind === "file" && tab.path === tabFilePath(next)) {
      openArchive(tab.path);
      return;
    }
    dispatch({ type: "focus", key });
  };
  /** 档案记录标签 → 同一文件的 Markdown 标签。 */
  const openAsMarkdown = (path: string) => openNote(path);
  const restoreWebSelection = (
    path: string | null,
    fileRefs: readonly NoteRef[],
    retainedViewer: Pick<ImageOpenIntent, "path" | "vaultId"> | null,
  ) => {
    if (!path) {
      setBrowse(true);
      return;
    }
    const knownFile = fileRefs.some((file) => file.path === path);
    // Reattaching a parked Web pane replays its URL. Keep the live viewer in its
    // chosen mode. A fresh link or an explicit file click still opens the detail.
    if (knownFile && selected === path && retainedViewer?.vaultId === vaultId && retainedViewer.path === path) {
      showDocuments();
      return;
    }
    if (knownFile || every.data?.some((note) => note.path === path)) openLinked(path);
    else {
      setBrowse(true);
      setError("此文件不存在或当前身份无法访问。");
    }
  };
  const openRequestedPath = (
    path: string,
    folder: boolean | undefined,
    currentNotes: readonly NoteRef[] | undefined,
  ) => {
    setKnowledgeView("files");
    if (!folder) return openLinked(path);
    const folderNote = currentNotes?.find((x) => x.path === `${path}/index.md`);
    if (folderNote) return openLinked(folderNote.path); // 文件夹笔记：直接打开 index.md（档案则是档案记录标签）
    if (archiveFolderRoute(path)) return openArchiveFolder(path);
    setSection("all");
    expandTo(path);
  };
  const chooseFolder = (folder: string) => {
    setTreeRequest(undefined);
    setFolderSelection({ folder, tab, vaultId, generation });
  };
  const owningArchive = tab?.kind === "file" ? archiveOfFile(tab.path) : null;
  const archiveReturn =
    owningArchive && tab?.kind === "file" ? (
      <div className="notes-archive-crumb-bar">
        <Folder size={13} aria-hidden />
        <ContentButton
          variant="link"
          data-testid="archive-breadcrumb"
          onClick={() => {
            rememberDirectory(owningArchive, tab.path.slice(0, tab.path.lastIndexOf("/")));
            openArchive(owningArchive);
          }}
        >
          {a.breadcrumbBack(folderName(owningArchive))}
        </ContentButton>
        <small>{tab.path.slice(owningArchive.length)}</small>
      </div>
    ) : null;
  const archiveIndexOfTab = tab?.kind === "file" && archiveNoteRoute(tab.path) ? tab.path : null;
  const archivesActive = shell.sidebar.context === "archives";
  const renderArchivesPanel = (command: ArchivesSidebarProps["command"], archiveQuery: string) => (
    <ArchivesSidebar
      command={command}
      onExpand={(paths) => dispatch({ type: "sidebar", action: { type: "expandArchives", paths } })}
      query={archiveQuery}
      expanded={shell.sidebar.views.archives.expanded}
      selected={archiveSelectionOf(archiveTab)}
      onToggle={(key) =>
        dispatch({
          type: "sidebar",
          action: {
            type: "expand",
            path: key,
            open: !shell.sidebar.views.archives.expanded.includes(key),
            context: "archives",
          },
        })
      }
      onOpenHome={openArchivesHome}
      onOpenType={openArchiveType}
      onOpenArchive={openArchive}
    />
  );

  return {
    activeTabRef,
    archiveTab,
    recordRoot,
    browseState,
    directory,
    rememberDirectory,
    selectedFolder,
    currentFolder,
    fileCommand: treeRequest?.command,
    clearTreeRequest,
    resetDirectories,
    chooseFolder,
    cancelPendingArchive,
    closeTab,
    runFileCommand,
    revealFile,
    remapSelected,
    expandTo,
    showDocuments,
    openArchivesHome,
    openArchiveType,
    openArchive,
    openTarget,
    openNote,
    openLinked,
    focusTab,
    openAsMarkdown,
    archiveReturn,
    archiveIndexOfTab,
    archivesActive,
    renderArchivesPanel,
    restoreWebSelection,
    openRequestedPath,
  };
}
