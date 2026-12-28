import { archiveSegments, todayInZone, type DocTab, type VaultIndexSnapshot } from "@huhu/contracts";
import type { useWorkbenchFeedback } from "@huhu/ui";
import { takeOpenRequest, rememberNoteVisit, useHasCapability, useCapability, type useEngine } from "@huhu/workbench";
import { useEffect, useCallback, useLayoutEffect, useRef, useMemo, useState, type Dispatch } from "react";
import { dailyNoteDate } from "../shared/daily.js";
import { unsupportedEncoding } from "../shared/text-encoding.js";
import { NoteExplorer, type ExplorerProps, type NoteRef, type Section } from "./NoteExplorer.js";
import type { NoteContextMenuProps } from "./NoteContextMenu.js";
import type { DialogState } from "./NotesModule.js";
import type { ShellAction, ShellState } from "./tabs/shellState.js";
import type { useNotesTabNavigation } from "./useNotesTabNavigation.js";

/** The file explorer owns the visit's filters and read projections. The shell
 * remains the only tab reducer and supplies its existing write/move authority. */
export function useNotesExplorerFilters() {
  const [section, setSection] = useState<Section>("all");
  const [tag, setTag] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [archiveQuery, setArchiveQuery] = useState("");
  const [textQuery, setTextQuery] = useState("");
  const canSearch = useHasCapability("vault.search");
  return {
    section,
    setSection,
    tag,
    setTag,
    query,
    setQuery,
    archiveQuery,
    setArchiveQuery,
    textQuery,
    setTextQuery,
    canSearch,
  };
}

type ExplorerFilters = ReturnType<typeof useNotesExplorerFilters>;

export function useNotesExplorerLists(
  { section, tag, setTag }: ExplorerFilters,
  selected: string | null,
  calendarClock: Date,
  calendarZone: string | undefined,
) {
  const filter = section === "tags" ? { tag } : section;
  const list = useCapability<NoteRef[]>("notes.list", { filter });
  const every = useCapability<NoteRef[]>("notes.list", { filter: "all" });
  const allNotes = every.data;
  const isFavorite = useCallback(
    (path: string) => allNotes?.find((note) => note.path === path)?.favorite === true,
    [allNotes],
  );
  const dailyDates = useMemo(
    () =>
      new Set(
        (every.data ?? []).flatMap(({ path }) => {
          const date = dailyNoteDate(path);
          return date ? [date] : [];
        }),
      ),
    [every.data],
  );
  const calendarToday = useMemo(() => todayInZone(calendarClock, calendarZone), [calendarClock, calendarZone]);
  const calendarDate = (selected && dailyNoteDate(selected)) || calendarToday;
  const folders = useCapability<string[]>("notes.folders", {});
  const tags = useCapability<{ tag: string; count: number }[]>("notes.tags", {});
  useEffect(() => {
    if (tag && tags.data && !tags.data.some((item) => item.tag === tag)) setTag(null);
  }, [tag, tags.data]);
  return { list, every, isFavorite, dailyDates, calendarToday, calendarDate, folders, tags };
}

type ExplorerLists = ReturnType<typeof useNotesExplorerLists>;

export function useNotesExplorerSearch(
  { section, tag, query, textQuery, canSearch }: ExplorerFilters,
  { list, every, folders }: ExplorerLists,
  context: ShellState["sidebar"]["context"],
  indexEnabled: boolean,
) {
  const q = query.trim().toLowerCase();
  const searching = !!q && canSearch && textQuery === query && context === "files";
  const fullText = useCapability<{ hits: { path: string }[]; indexing: boolean }>(
    "vault.search",
    { query: textQuery.trim(), limit: 200 },
    { enabled: searching },
  );
  // 文件树按需列举目录，未展开子树的文件数与附件元信息来自同一索引快照。
  const indexEntries = useCapability<VaultIndexSnapshot>("vault.indexSnapshot", {}, { enabled: indexEnabled });
  const fileRefs: NoteRef[] = useMemo(
    () =>
      (indexEntries.data?.entries ?? [])
        .filter(
          (e) =>
            e.type === "file" &&
            !/\.md$/i.test(e.path) &&
            (archiveSegments(e.path) || !e.path.split("/").some((seg) => seg.startsWith("."))),
        )
        .map((f) => ({
          path: f.path,
          id: null,
          title: f.path.split("/").at(-1) ?? f.path,
          file: { size: f.size ?? 0, mtimeMs: f.mtimeMs ?? 0 },
        })),
    [indexEntries.data],
  );
  const notes = useMemo(() => {
    const source = section === "all" && !tag ? [...(list.data ?? []), ...fileRefs] : (list.data ?? []);
    const items = source.filter(
      (item) =>
        (section !== "all" || !tag || item.tags?.includes(tag)) &&
        // Search can reach record files without exposing the vault's internal folders or template metadata.
        (!item.path
          .split("/")
          .slice(0, -1)
          .some((segment) => segment.startsWith(".")) ||
          (q && (archiveSegments(item.path)?.length ?? 0) >= 3 && !/\/index\.md$/i.test(item.path))),
    );
    if (searching) {
      if (fullText.error || !fullText.data) return [];
      const paths = new Map(items.map((item) => [item.path, item]));
      return fullText.data.hits.flatMap(({ path }) => paths.get(path) ?? []);
    }
    return q
      ? items.filter((item) =>
          [item.title, item.path, ...(item.tags ?? [])].some((part) => part.toLowerCase().includes(q)),
        )
      : items;
  }, [list.data, fileRefs, section, tag, searching, fullText.data, fullText.error, q]);
  const folderOptions = useMemo(() => {
    const dirs = [
      ...(folders.data ?? []),
      ...(every.data ?? []).flatMap((x) => (x.path.includes("/") ? [x.path.slice(0, x.path.lastIndexOf("/"))] : [])),
    ];
    return ["", ...new Set(dirs.filter((dir) => !dir.split("/").some((part) => part.startsWith("."))))].sort();
  }, [folders.data, every.data]);
  // 仅当两份列表都已加载后才裁剪回收、删除和改名的文件，保留正在恢复的标签。
  const listsReady = every.data !== undefined && indexEntries.data !== undefined;
  // A disabled, failed or refreshing query may only expose a stale cache.
  const canPrune =
    indexEnabled &&
    listsReady &&
    !every.isFetching &&
    !every.isError &&
    !indexEntries.isFetching &&
    !indexEntries.isError;
  const aliveKey = useMemo(
    () =>
      canPrune ? [...(every.data ?? []).map((x) => x.path), ...fileRefs.map((f) => f.path)].sort().join("\n") : null,
    [canPrune, every.data, fileRefs],
  );
  return { searching, fullText, indexEntries, fileRefs, notes, folderOptions, listsReady, aliveKey };
}

type ExplorerSearch = ReturnType<typeof useNotesExplorerSearch>;

interface ExplorerCommands {
  dispatch: Dispatch<ShellAction>;
  beforeMutate: ExplorerProps["beforeMutate"];
  holdOpenPaths: ExplorerProps["holdOpenPaths"];
  run<T>(capability: string, input: unknown): Promise<T | null>;
  refresh(): Promise<unknown>;
  setDialog(dialog: DialogState): void;
  setMenu(menu: NoteContextMenuProps["menu"]): void;
  createNote(folder: string): void;
  selectDaily(date: string): void;
  engine: ReturnType<typeof useEngine>;
  feedback: ReturnType<typeof useWorkbenchFeedback>;
}

interface ExplorerContext {
  tab: DocTab | null;
  allowCreate: boolean;
  menu: NoteContextMenuProps["menu"];
  locale: string;
  calendarWeekStart: ExplorerProps["calendarWeekStart"];
}

/** Render the same NoteExplorer element at its original wide/drawer mount
 * position. No extra component, state owner, subscription, or permission. */
export function renderNotesExplorer(
  filters: ExplorerFilters,
  lists: ExplorerLists,
  search: ExplorerSearch,
  navigation: ReturnType<typeof useNotesTabNavigation>,
  commands: ExplorerCommands,
  context: ExplorerContext,
) {
  const { section, tag, setTag, query, setQuery, archiveQuery, setArchiveQuery, setTextQuery, canSearch } = filters;
  const { every, tags, calendarDate, calendarToday, dailyDates } = lists;
  const { notes, indexEntries, searching, fullText } = search;
  const {
    archiveTab,
    archivesActive,
    clearTreeRequest,
    remapSelected,
    selectedFolder,
    fileCommand,
    runFileCommand,
    openNote,
    chooseFolder,
    openArchivesHome,
    renderArchivesPanel,
    currentFolder,
  } = navigation;
  const {
    dispatch,
    beforeMutate,
    holdOpenPaths,
    run,
    refresh,
    setDialog,
    setMenu,
    createNote,
    selectDaily,
    engine,
    feedback,
  } = commands;
  const { tab, allowCreate, menu, locale, calendarWeekStart } = context;
  return (
    <NoteExplorer
      section={section}
      onSection={(s) => chooseNoteSection(filters, dispatch, clearTreeRequest, s)}
      notes={notes}
      indexEntries={indexEntries.error ? undefined : indexEntries.data?.entries}
      allCount={(every.data ?? []).length}
      beforeMutate={beforeMutate}
      holdOpenPaths={holdOpenPaths}
      onMoved={(moved) => {
        // 内部改名 / 移动：标签与选中项按映射重定位（文件夹按前缀）
        for (const [from, to] of Object.entries(moved)) remapSelected(from, to);
        void refresh();
      }}
      isFavorite={lists.isFavorite}
      onMenuAction={(action, path, kind) => {
        const note: NoteRef = (every.data ?? []).find((x) => x.path === path) ?? {
          path,
          id: null,
          title: path.split("/").at(-1) ?? path,
          ...(kind === "folder" ? { folder: true } : {}),
        };
        if (action === "favorite") void run("notes.setFavorite", { path, favorite: !(note.favorite === true) });
        else setDialog({ kind: action, note });
      }}
      onDelete={(paths) => setDialog({ kind: "delete", paths })}
      tags={tags.data ?? []}
      tag={tag}
      onTag={setTag}
      query={archivesActive ? archiveQuery : query}
      onQuery={
        archivesActive
          ? setArchiveQuery
          : (value) => {
              setTextQuery("");
              clearTreeRequest();
              setQuery(value);
            }
      }
      {...(canSearch && { onFullText: () => (searching ? void fullText.refetch() : setTextQuery(query)) })}
      searchError={searching ? fullText.error?.message : undefined}
      searchStatus={
        searching && !fullText.error
          ? fullText.isFetching
            ? "正在查找全文…"
            : `全文结果 · ${notes.length}（库内前 200 条中筛选）${fullText.data?.indexing ? " · 正在索引" : ""}`
          : undefined
      }
      selected={tab?.kind === "file" ? tab.path : null}
      selectedFolder={selectedFolder}
      fileCommand={fileCommand}
      onFileCommand={runFileCommand}
      onOpen={openNote}
      onOpenAgentsFile={(path) => openNote(path, true, "detail", true)}
      onFolderClick={chooseFolder}
      onOpenArchives={() => {
        clearTreeRequest();
        setArchiveQuery("");
        openArchivesHome();
      }}
      archivesActive={archivesActive}
      archiveSelected={!!archiveTab}
      archivesPanel={(command) => renderArchivesPanel(command, archiveQuery)}
      canCreate={allowCreate}
      onNewNote={(folder) => createNote(folder ?? currentFolder)}
      onNewFromTemplate={() => setDialog({ kind: "new", folder: currentFolder })}
      onNewFolder={(parent) => setDialog({ kind: "folder", parent: parent ?? currentFolder })}
      onMenu={(note, anchor, point) => setMenu({ note, anchor, open: true, ...(point && { point }) })}
      menuAnchor={menu?.open ? menu.anchor : null}
      onOpenDaily={selectDaily}
      onImport={(files) =>
        void (async () => {
          const pending = Array.from(files);
          if (pending.length === 0) return;
          const progress = feedback(`正在导入 0/${pending.length} 篇笔记`, "info", { duration: Infinity });
          let imported = 0;
          for (const [index, f] of pending.entries()) {
            try {
              const data = await f.arrayBuffer();
              let body: string;
              try {
                body = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data);
              } catch {
                throw new Error(unsupportedEncoding);
              }
              await engine.call(
                "notes.create",
                { name: f.name.replace(/\.(md|markdown|txt)$/i, ""), body },
                { write: true },
              );
              imported++;
            } catch (e) {
              feedback(`${f.name}：${e instanceof Error ? e.message : String(e)}`, "error");
            }
            feedback(`正在导入 ${index + 1}/${pending.length} 篇笔记`, "info", { id: progress, duration: Infinity });
          }
          feedback(`已导入 ${imported}/${pending.length} 篇笔记`, imported === pending.length ? "success" : "warning", {
            id: progress,
          });
          void refresh();
        })()
      }
      calendarDate={calendarDate}
      calendarToday={calendarToday}
      calendarLanguage={locale}
      calendarWeekStart={calendarWeekStart}
      calendarAvailableDates={dailyDates}
    />
  );
}

export function chooseNoteSection(
  filters: ExplorerFilters,
  dispatch: Dispatch<ShellAction>,
  clearTreeRequest: () => void,
  section: Section,
  tag: string | null = null,
) {
  filters.setSection(section);
  filters.setTag(tag);
  clearTreeRequest();
  filters.setQuery("");
  filters.setTextQuery("");
  filters.setArchiveQuery("");
  // Changing the sidebar filter never closes or replaces an open tab.
  dispatch({ type: "sidebar", action: { type: "choose", context: "files" } });
}

export function useNotesRequestHandler(
  engine: ReturnType<typeof useEngine>,
  documentPath: string | null,
  openPath: (path: string, folder: boolean) => void,
  search: (query: string) => void,
  filterTag: (tag: string) => void,
) {
  useEffect(() => {
    if (documentPath) rememberNoteVisit(engine, documentPath);
  }, [engine, documentPath]);
  // Keep one subscription per engine, but always deliver to the latest
  // committed selection, list and responsive layout.
  const current = useRef({ engine, openPath, search, filterTag });
  useLayoutEffect(() => {
    current.current = { engine, openPath, search, filterTag };
  });
  return useCallback(() => {
    const target = current.current;
    if (target.engine !== engine) return;
    const request = takeOpenRequest();
    if (!request) return;
    if (request.kind === "path") return target.openPath(request.path, request.folder);
    if (request.vaultId !== engine.vaultId) return;
    if (request.kind === "knowledge-tag") target.filterTag(request.tag);
    else target.search(request.query);
  }, [engine]);
}

// EngineProvider has already purged knowledge, memory and wiki reads before publishing the event.
// Resetting them again here would refetch old inputs before React commits the cleared search.
export function isPolicyScopedNoteRead(name: unknown) {
  return name === "history.timeline" || name === "git.history";
}
