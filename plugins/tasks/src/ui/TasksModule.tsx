import { useWebSelection } from "@huhu/workbench/web-location";
import { type TaskDto, type TaskFolderTree } from "@huhu/contracts";
import {
  Banner,
  Button,
  CrossfadeSwitch,
  MOTION_TOKENS,
  SlideDrawer,
  useCrossfadePaneActive,
  useWorkbenchFeedback,
} from "@huhu/ui";
import { MasterDetailPane } from "@huhu/ui/master-detail";
import { flushTaskDetail, checkTaskDetailLeave, leaveTaskDetail } from "./detail-draft.js";
import {
  requestOpenPath,
  captureOpenRequestSource,
  registerExitParticipant,
  type ExitRequest,
  onOpenTaskRequest,
  queryKey,
  SystemDeleteDialog,
  useCapability,
  useEngine,
  useQueryClient,
  useWorkbenchTimeZone,
  WorkbenchTimeZoneStatus,
  type ModuleProps,
  type TaskDestination,
} from "@huhu/workbench";
import { Plus } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { indexDependencies } from "../shared/dependency-index.js";
import { hasPendingQuickDraft, type QuickSource } from "./task-drafts.js";
import { reminderWrite } from "./TaskReminderPlans.js";
import { taskFolderScope } from "../shared/folders.js";
import { useTaskDayRefresh, useTaskToday } from "./useTaskToday.js";
import {
  COLUMN_WIDTHS,
  MID_SIDEBAR,
  observeWidth,
  resolveColumns,
  tierOf,
  useColumnWidths,
  useElementWidth,
} from "./columns.js";
import { ColumnSeparator } from "./ColumnSeparator.js";
import { useStoredCollapsed, useStoredFilter, useStoredSidebarHidden } from "./device-prefs.js";
import { EarlyTaskCompletionDialog } from "./EarlyTaskCompletionDialog.js";
import { longDate } from "./format.js";
import { t } from "./i18n.js";
import { folderBadgeLabels } from "./TaskBadges.js";
import { TaskDetail } from "./TaskDetail.js";
import { summaryKey, useTaskSummaryBatch } from "./task-summary-query.js";
import { TaskEditor, type EditorDraft } from "./TaskEditor.js";
import { TaskFilterDialog } from "./TaskFilterDialog.js";
import { TaskFolderEditor, type FolderEdit } from "./TaskFolderEditor.js";
import { TaskFolderMenu, type FolderMenuOrigin } from "./TaskFolderMenu.js";
import { FolderViewSwitch, GraphBody, MAX_LANES, type FolderView } from "./TaskFolderViews.js";
import {
  CalendarBody,
  CompletedBody,
  FolderBody,
  FolderMenuButton,
  GraphPage,
  NavToggle,
  NextBody,
  NextHeaderActions,
  PageShell,
  SearchBody,
  type FoldState,
  type ListStatus,
} from "./TaskPages.js";
import { TaskQuickAdd, useTaskQuickDraft } from "./TaskQuickAdd.js";
import { TaskReferenceScope } from "./TaskReferences.js";
import { isOpenSelect } from "./task-keys.js";
import { useTaskRowActions, type RowContext, type RowData } from "./TaskRows.js";
import { AutomationsLink, ROOT_KEY, TasksNav, type PageKey } from "./TasksNav.js";
import {
  batchTaskSelection,
  completedDays,
  folderTasksInScope,
  isFiltered,
  NO_FILTER,
  nextCount,
  nextSections,
  searchTasks,
} from "./task-lists.js";
import {
  BatchHeader,
  BatchToolbar,
  canOrganize,
  TaskDeletionRecovery,
  TaskOrganizationDialog,
  type OrganizationOutcome,
  type TaskDeleteReceipt,
  type TaskOperation,
} from "./TaskOrganization.js";
import { TASK_STATUS_FEEDBACK, useTaskStatusChanges } from "./useTaskStatusChanges.js";

type Folder = TaskFolderTree["folders"][number];
const EMPTY_FOLDERS: Folder[] = [];
const EMPTY_TASKS: TaskDto[] = [];
const EMPTY_FOLDER_SCOPE: ReadonlySet<string | null> = new Set();
const FRESH_MS = 1500;
const SCOPE_ALL = { category: "all" } as const;

type EditorInput = {
  scope: string;
  initial: Partial<EditorDraft>;
  source: QuickSource | undefined;
  clearQuickDraft(source: QuickSource | undefined): void;
};
type EditorState = EditorInput & { open: boolean; session: number };
type RowDeletion = { task: TaskDto; view: string; next: string[]; previous: string[]; sourceIndex: number };
type RowCompletion = Omit<RowDeletion, "sourceIndex"> & { settled: boolean };

function keepRowPosition(rows: TaskDto[], retained: RowDeletion | null) {
  if (!retained) return rows;
  const index = rows.findIndex(({ id }) => id === retained.task.id);
  if (index < 0) return rows;
  const others = rows.toSpliced(index, 1);
  const positions = new Map(others.map(({ id }, position) => [id, position]));
  for (const id of retained.next) {
    const next = positions.get(id);
    if (next !== undefined) return others.toSpliced(next, 0, retained.task);
  }
  for (const id of retained.previous) {
    const previous = positions.get(id);
    if (previous !== undefined) return others.toSpliced(previous + 1, 0, retained.task);
  }
  return others.toSpliced(index, 0, retained.task);
}

const TASK_TRIGGER = '[data-testid="task-open"], [data-testid="graph-node"]';

function canFocusTrigger(element: HTMLElement, returning: boolean) {
  // In stack mode the master only becomes interactive at the end of the shared return transition.
  const hidden = element.closest("[hidden], [inert]");
  return !element.matches(":disabled") && (!hidden || (returning && hidden.classList.contains("tasks-master")));
}

const taskOf = (element: HTMLElement) => element.closest<HTMLElement>("[data-task-id]")?.dataset["taskId"];

/**
 * 「今天」只按工作台全局时区计算，从不退回浏览器时区。首次读取未完成或失败时只显示读取状态与重试；
 * 一旦得到过时区，后台刷新失败不再卸载工作台（编辑草稿、提醒草稿与完成撤销窗口都挂在它下面），
 * 沿用最近一次的全局时区，并在页面内显示重试条。
 */
type TasksModuleProps = ModuleProps & { onCreateReady?(show: () => void): () => void };

export function TasksModule(props: TasksModuleProps) {
  const engine = useEngine();
  const { endpoint, connectionGeneration } = engine;
  const owner =
    endpoint.host.kind === "browser"
      ? [endpoint.vaultId, endpoint.host.draftScopeId, endpoint.host.sessionId]
      : [endpoint.vaultId, connectionGeneration];
  const active = useCrossfadePaneActive();
  const { registerLeaveGuard } = props;
  useLayoutEffect(() => {
    if (!active) return;
    const leave = (request: ExitRequest) => checkTaskDetailLeave(engine, request);
    const off = registerExitParticipant(leave);
    const offModule = registerLeaveGuard?.((request) => !hasPendingQuickDraft(engine) && leave(request));
    return () => {
      off();
      offModule?.();
    };
  }, [active, engine, registerLeaveGuard]);
  const timeZone = useWorkbenchTimeZone();
  const zone = timeZone.lastKnownZone;
  const today = useTaskToday(zone);
  if (today === null || zone === null) {
    return (
      <div className="hu-module-layout" data-testid="tasks-module">
        <WorkbenchTimeZoneStatus status={timeZone} />
      </div>
    );
  }
  return (
    <TaskReferenceScope active={active}>
      <TasksWorkbench key={JSON.stringify(owner)} {...props} today={today} zone={zone} timeZone={timeZone} />
    </TaskReferenceScope>
  );
}

function TasksWorkbench({
  onNavigate,
  onCreateReady,
  today,
  zone,
  timeZone,
}: TasksModuleProps & { today: string; zone: string; timeZone: ReturnType<typeof useWorkbenchTimeZone> }) {
  const engine = useEngine();
  const paneActive = useCrossfadePaneActive();
  const depart = useCallback((action: () => void) => leaveTaskDetail(engine, action), [engine]);
  const qc = useQueryClient();
  const feedback = useWorkbenchFeedback(TASK_STATUS_FEEDBACK);
  const list = useCapability<TaskDto[]>("tasks.list", SCOPE_ALL);
  const { data, isLoading, error, refetch } = list;
  const reread = useCallback(() => void refetch(), [refetch]);
  useTaskDayRefresh(today, reread);
  const vault = useCapability<{ name: string; readOnly: boolean }>("vault.info", {});
  const folderQuery = useCapability<TaskFolderTree>("tasks.folders.list");
  const tree = folderQuery.data;
  const folders = tree?.folders ?? EMPTY_FOLDERS;
  const foldersById = useMemo(() => new Map(folders.map((folder) => [folder.id, folder])), [folders]);
  const tasks = data ?? EMPTY_TASKS;
  const writable = vault.data?.readOnly === false;

  // 视图状态
  const [page, setPage] = useState<PageKey>("next");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [folderView, setFolderView] = useState<FolderView>("list");
  const [graphCompleted, setGraphCompleted] = useState(true);
  const [picks, setPicks] = useState<ReadonlySet<string> | null>(null);
  const [calendarDay, setCalendarDay] = useState<string | null>(null);
  const [organization, setOrganization] = useState<{
    operation: TaskOperation;
    next?: TaskOperation | null;
    origin?: FolderMenuOrigin;
    removed?: boolean;
  } | null>(null);
  const [operationRevision, setOperationRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [taskRequest, setTaskRequest] = useState<{ taskId: string; destination: TaskDestination | undefined } | null>(
    null,
  );
  // A note return is a one-shot locator, not a retained editor, task DTO or read capability.
  const noteReturn = useRef<{ id: string; current(): boolean } | null>(null);
  const activeTaskOrigin = useRef<string | null>(null);
  useLayoutEffect(() => {
    activeTaskOrigin.current = paneActive ? selectedId : null;
    return () => {
      activeTaskOrigin.current = null;
    };
  }, [paneActive, selectedId]);
  useLayoutEffect(() => {
    if (!paneActive) {
      setSelectedId(null);
      setTaskRequest(null);
      return;
    }
    const origin = noteReturn.current;
    noteReturn.current = null;
    if (origin?.current()) {
      setSelectedId(origin.id);
      setTaskRequest({ taskId: origin.id, destination: undefined });
    }
  }, [paneActive]);
  const [filter, setFilter] = useStoredFilter(engine.vaultId);
  const [collapsedFolders, setCollapsedFolders] = useStoredCollapsed(engine.vaultId);
  const [sidebarHidden, setSidebarHidden] = useStoredSidebarHidden();
  const [navOpen, setNavOpen] = useState(false);
  const [toggled, setToggled] = useState<ReadonlySet<string>>(() => new Set());
  const detailedOpen = useRef(false);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const [editor, setEditor] = useState<EditorState | null>(null);
  const editorSession = useRef(0);
  const [folderEdit, setFolderEdit] = useState<{
    edit: FolderEdit;
    open: boolean;
    savedId?: string;
    origin?: FolderMenuOrigin;
  } | null>(null);
  const [folderMenu, setFolderMenu] = useState<{ origin: FolderMenuOrigin; open: boolean } | null>(null);
  const [filtering, setFiltering] = useState<"open" | "closing" | null>(null);
  const [deleting, setDeleting] = useState<(RowDeletion & { accepted?: boolean }) | null>(null);
  const [removed, setRemoved] = useState<(RowDeletion & { settled?: boolean }) | null>(null);
  const [completions, setCompletions] = useState<ReadonlyMap<string, RowCompletion>>(() => new Map());
  const [failure, setFailure] = useState<string | null>(null);
  const [reminderFailure, setReminderFailure] = useState<{ id: string; message: string } | null>(null);
  const {
    changes,
    changeStatus: applyStatus,
    earlyCompletion,
    cancelEarlyCompletion,
    confirmEarlyCompletion,
    departureFailure,
    dismissDepartureFailure,
    retryStatusReads,
  } = useTaskStatusChanges(collapseCompletion);
  function changeStatus(task: TaskDto, next: TaskDto["status"], offerUndo = false) {
    const saved = flushTaskDetail(engine, task);
    if (saved instanceof Promise)
      void saved.then((latest) => {
        if (latest) applyStatus(latest, next, offerUndo);
      });
    else applyStatus(saved, next, offerUndo);
  }
  useWebSelection(
    "tasks",
    selectedId,
    (id) => {
      setSelectedId(id);
      setTaskRequest(id ? { taskId: id, destination: undefined } : null);
      setNavOpen(false);
    },
    paneActive,
  );
  const lastSeenSelection = useRef<string | null>(null);
  const detailNeighbors = useRef<string[]>([]);
  const detailTrigger = useRef<HTMLElement | null>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const navId = useId();
  const detailId = useId();
  const freshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useLayoutEffect(() => {
    if (!paneActive) return;
    return onOpenTaskRequest((id, destination) =>
      depart(() => {
        setSelectedId(id);
        setTaskRequest({ taskId: id, destination });
        setNavOpen(false);
      }),
    );
  }, [paneActive, depart]);
  useEffect(() => () => void (freshTimer.current && clearTimeout(freshTimer.current)), []);

  // 布局：以 Tasks 自己的容器宽度为准
  const width = useElementWidth(workspace, 1280);
  const tier = tierOf(width);
  const { chosen, choose } = useColumnWidths();
  // 两条分隔轨沿用相同核心尺寸。量外层实际占宽，细指针下叠在栏边的把手不占布局空间。
  const [trackWidth, setTrackWidth] = useState(0);
  const listedTask = tasks.find((task) => task.id === selectedId);
  // An indexed hit can precede the list refresh. Resolve that identity without waiting on the list cache.
  const requestedId = selectedId === taskRequest?.taskId && !listedTask ? selectedId : null;
  const requested = useCapability<TaskDto>("tasks.read", { id: requestedId }, { enabled: requestedId !== null });
  const [dirtyTask, retainDraft] = useState<{ vault: string; task: TaskDto } | null>(null);
  const retainEditingTask = useCallback(
    (task: TaskDto | null) => retainDraft(task ? { vault: engine.vaultId, task } : null),
    [engine.vaultId],
  );
  const editingTask = dirtyTask?.vault === engine.vaultId && dirtyTask.task.id === selectedId ? dirtyTask.task : null;
  const selected =
    listedTask ??
    (requestedId && !requested.error ? requested.data : undefined) ??
    (editingTask ? { ...editingTask, readOnly: true } : null);
  const columns = resolveColumns({ width, trackWidth, sidebarHidden, hasDetail: selected !== null, chosen });
  const detailWidth = resolveColumns({ width, trackWidth, sidebarHidden, hasDetail: true, chosen }).detail;
  const narrow = tier === "narrow";
  const showSidebar = narrow ? navOpen : !sidebarHidden;
  const sidebarWidth = tier === "wide" ? columns.sidebar : MID_SIDEBAR;

  const searching = query.trim().length > 0;
  const folderKey = folderId ?? ROOT_KEY;
  const viewKey = searching ? "search" : page === "folder" ? `folder:${folderKey}` : page;
  const rowView = page === "folder" && !searching ? `${viewKey}:${folderView}` : viewKey;
  const deletion = removed ? (removed.settled ? null : removed) : deleting?.accepted ? null : deleting;
  const retained = deletion?.view === rowView && !tasks.some(({ id }) => id === deletion.task.id) ? deletion : null;
  // A deletion event can arrive before its receipt. Keep the originating list order while the row collapses.
  const listTasks = useMemo(() => {
    const rows = removed?.settled
      ? tasks.filter(({ id }) => id !== removed.task.id)
      : retained
        ? tasks.toSpliced(retained.sourceIndex, 0, retained.task)
        : tasks;
    if (!completions.size) return rows;
    return rows.flatMap((task) => {
      const completion = completions.get(task.id);
      if (completion?.view !== rowView) return [task];
      return completion.settled ? (task.status === "completed" ? [task] : []) : [completion.task];
    });
  }, [retained, removed, tasks, completions, rowView]);
  const pending = useMemo(
    () => new Set([...changes.values()].filter((change) => change.write).map((change) => change.task.id)),
    [changes],
  );
  const previewOf = useCallback(
    (task: TaskDto) => {
      if (completions.get(task.id)?.view === rowView && task.status === "open") return "completed";
      const change = changes.get(task.id);
      // 只有列表的撤销窗口可预览。详情直接写入，收到回执前保留原状态。
      return change?.preview && !change.failed ? change.next : undefined;
    },
    [changes, completions, rowView],
  );

  const {
    summaries,
    loading: summaryLoading,
    error: summaryError,
  } = useTaskSummaryBatch(tasks, requestedId && !requested.error ? requested.data : undefined);
  const folderPage = page === "folder" && !searching;
  const graphTasks = folderView === "graph" ? tasks : listTasks;
  const index = useMemo(() => (folderPage ? indexDependencies(graphTasks) : null), [folderPage, graphTasks]);
  const folderIds = useMemo(
    () => (folderPage && tree ? taskFolderScope(folders, folderId, graphTasks).folderIds : EMPTY_FOLDER_SCOPE),
    [folderPage, tree, folders, folderId, graphTasks],
  );
  const taskById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);

  const sections = useMemo(() => nextSections(tasks, today, filter, folders), [tasks, today, filter, folders]);
  const visibleSections = useMemo(
    () =>
      listTasks === tasks
        ? sections
        : nextSections(listTasks, today, filter, folders).map((section) => ({
            ...section,
            tasks: keepRowPosition(section.tasks, retained),
          })),
    [listTasks, tasks, sections, today, filter, folders, retained],
  );
  const visibleNextTasks = useMemo(
    () => visibleSections.flatMap(({ group, tasks }) => (toggled.has(`next-${group}`) ? [] : tasks)),
    [visibleSections, toggled],
  );
  // 预览只更新数量，保留原分组和虚拟批次的对象身份。
  const remaining = useMemo(() => {
    const counts = new Map(sections.map(({ group, tasks }) => [group, tasks.length]));
    if (!changes.size) return { counts, tree, total: nextCount(sections) };
    const previews: TaskDto[] = [];
    const deductions = new Map<string, number>();
    for (const [id, change] of changes) {
      const task = taskById.get(id);
      if (!task || task.status !== "open" || change.failed || !change.preview) continue;
      previews.push(task);
      let folder = task.folderId;
      while (folder) {
        deductions.set(folder, (deductions.get(folder) ?? 0) + 1);
        folder = foldersById.get(folder)?.parentId ?? null;
      }
    }
    const hidden = nextSections(previews, today, filter, folders);
    for (const { group, tasks } of hidden) counts.set(group, (counts.get(group) ?? 0) - tasks.length);
    const navigation =
      tree && previews.length
        ? {
            ...tree,
            root: { ...tree.root, openCount: Math.max(0, tree.root.openCount - previews.length) },
            folders: folders.map((folder) => ({
              ...folder,
              openCount: Math.max(0, folder.openCount - (deductions.get(folder.id) ?? 0)),
            })),
          }
        : tree;
    return { counts, tree: navigation, total: nextCount(sections) - nextCount(hidden) };
  }, [changes, taskById, sections, today, filter, folders, foldersById, tree]);
  const completedCount = useMemo(
    () => tasks.reduce((count, task) => count + Number(task.status === "completed"), 0),
    [tasks],
  );
  const filtered = isFiltered(filter);
  const allTags = useMemo(
    () => [...new Set(tasks.flatMap((task) => task.tags))].sort((a, b) => a.localeCompare(b)),
    [tasks],
  );

  const key = useMemo(() => queryKey(engine.vaultId, "tasks.list", SCOPE_ALL), [engine.vaultId]);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: key }), [qc, key]);
  const refreshFolders = () => void folderQuery.refetch();
  const deletionQuery = useCapability<TaskDeleteReceipt[]>(
    "tasks.deletions.list",
    {},
    { enabled: Boolean(vault.data) },
  );
  const refreshOrganization = async () => {
    await Promise.all([refetch(), folderQuery.refetch(), deletionQuery.refetch()]);
  };

  // 选中项被其他入口删除：关闭详情并说明原因
  useEffect(() => {
    if (requestedId !== null && !selected) {
      if (requested.error) {
        setSelectedId(null);
        setTaskRequest(null);
        setFailure(requested.error.message);
      }
      return;
    }
    if (!data || error) return;
    if (selectedId && !selected && lastSeenSelection.current === selectedId) {
      setSelectedId(null);
      setTaskRequest(null);
      setFailure("这项待办已被删除或已无法读取，详情已关闭。");
    }
    lastSeenSelection.current = selected?.id ?? null;
  }, [data, error, requested.error, requestedId, selected, selectedId]);

  const status: ListStatus = {
    loading: isLoading,
    error: error ? String(error) : null,
    retry: () => {
      if (!retryStatusReads()) reread();
    },
  };
  const folderStatus: ListStatus = {
    loading: status.loading || folderQuery.isLoading,
    error: folderQuery.error?.message ?? status.error,
    retry: () => {
      if (folderQuery.error) refreshFolders();
      if (status.error) status.retry();
    },
  };
  const folds: FoldState = {
    isCollapsed: (id, defaultClosed = false) => (defaultClosed ? !toggled.has(id) : toggled.has(id)),
    toggle: (id) =>
      setToggled((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
  };

  const pageTitle = searching
    ? t.searchTitle
    : page === "folder"
      ? folderId === null
        ? t.folderRoot
        : (folders.find(({ id }) => id === folderId)?.name ?? t.folderMissing)
      : t.categories[page];
  const activePage = useCallback(() => workspace.current?.querySelector('.tasks-views > [data-layer="active"]'), []);
  const observeTrack = useCallback(
    (track: HTMLDivElement | null) => {
      if (!track) return;
      const stop = observeWidth(track, setTrackWidth);
      return () => {
        stop?.();
        // 跨过三栏断点时，正在调宽的键盘焦点随可见页面移动。
        const doc = track.ownerDocument;
        if (!track.contains(doc.activeElement)) return;
        queueMicrotask(() => {
          if (track.isConnected || doc.activeElement !== doc.body) return;
          const detail = workspace.current?.querySelector<HTMLElement>(
            ".tasks-detail-pane:not([inert]) [data-detail-focus]",
          );
          (detail ?? activePage()?.querySelector<HTMLElement>('[data-testid="task-nav-toggle"]'))?.focus({
            preventScroll: true,
          });
        });
      };
    },
    [activePage],
  );
  const pageHeading = useCallback(
    () => activePage()?.querySelector<HTMLElement>('[data-testid="task-page-title"]'),
    [activePage],
  );
  const focusTitle = () => requestAnimationFrame(() => pageHeading()?.focus({ preventScroll: true }));
  const closeNav = () => setNavOpen(false);
  const triggers = useCallback(
    (returning = false) =>
      [...(activePage()?.querySelectorAll<HTMLElement>(TASK_TRIGGER) ?? [])].filter((element) =>
        canFocusTrigger(element, returning),
      ),
    [activePage],
  );
  function rowPosition(id: string) {
    const ids = triggers().flatMap((element) => taskOf(element) ?? []);
    const at = ids.indexOf(id);
    return at < 0 ? { next: [], previous: [] } : { next: ids.slice(at + 1), previous: ids.slice(0, at).reverse() };
  }
  function neighbors(id: string) {
    const origin = document.activeElement;
    detailTrigger.current =
      origin instanceof HTMLElement && origin.matches(TASK_TRIGGER) && taskOf(origin) === id ? origin : null;
    if (page === "next" && !searching) {
      const index = visibleNextTasks.findIndex((task) => task.id === id);
      if (index < 0) return [id];
      return [...visibleNextTasks.slice(index), ...visibleNextTasks.slice(0, index).reverse()].map((task) => task.id);
    }
    const { next, previous } = rowPosition(id);
    return [id, ...next, ...previous];
  }

  function collapseCompletion(task: TaskDto) {
    if (searching || (page !== "next" && (page !== "folder" || folderView !== "list")) || deletion?.task.id === task.id)
      return;
    if (!triggers().some((trigger) => taskOf(trigger) === task.id)) return;
    const position = rowPosition(task.id);
    setCompletions((current) => new Map(current).set(task.id, { task, view: rowView, settled: false, ...position }));
  }

  const resolveFocus = useCallback(
    (ids: readonly string[], returning = false) => {
      const origin = detailTrigger.current;
      if (origin && taskOf(origin) === ids[0] && activePage()?.contains(origin) && canFocusTrigger(origin, returning))
        return origin;
      const candidates = triggers(returning);
      for (const id of ids) {
        const match = candidates.find((element) => taskOf(element) === id);
        if (match) return match;
      }
      return candidates[0] ?? pageHeading();
    },
    [activePage, triggers, pageHeading],
  );

  function go(next: Exclude<PageKey, "folder">) {
    depart(() => {
      setPicks(null);
      if (next === "calendar" && selected?.due) setCalendarDay(selected.due);
      setPage(next);
      setQuery("");
      setSelectedId(null);
      setTaskRequest(null);
      setNavOpen(false);
      if (narrow && !navOpen) focusTitle();
    });
  }
  function openFolder(id: string | null) {
    depart(() => {
      setPicks(null);
      setPage("folder");
      setFolderId(id);
      setFolderView("list");
      setQuery("");
      setSelectedId(null);
      setTaskRequest(null);
      setNavOpen(false);
      if (narrow && !navOpen) focusTitle();
    });
  }
  const open = (task: TaskDto) => {
    depart(() => {
      detailNeighbors.current = neighbors(task.id);
      setTaskRequest(null);
      setSelectedId((current) => (current === task.id ? null : task.id));
    });
  };
  const openById = (id: string) => {
    depart(() => {
      detailNeighbors.current = neighbors(id);
      setTaskRequest(null);
      setSelectedId(id);
    });
  };
  function closeDetail() {
    depart(() => {
      // Move focus before removing the focused pane. The list is already interactive
      // in split mode and the browser need not lay out a half-removed separator.
      const origin = tier === "wide" ? resolveFocus(detailNeighbors.current) : null;
      origin?.focus({ preventScroll: true });
      setSelectedId(null);
      setTaskRequest(null);
      if (tier === "wide") {
        requestAnimationFrame(() => {
          if (workspace.current?.dataset["detail"] === "open") return;
          const target =
            origin?.isConnected && origin === document.activeElement ? origin : resolveFocus(detailNeighbors.current);
          if (target && target !== document.activeElement) target.focus({ preventScroll: true });
          if (target?.matches('[data-testid="task-open"]'))
            target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
        });
      }
    });
  }
  const resolveReturnFocus = () => resolveFocus(detailNeighbors.current, true);

  const day = calendarDay ?? today;
  const due = page === "calendar" ? day : undefined;
  const draftScope = page === "folder" ? `folder:${folderId ?? "root"}` : due ? `calendar:${due}` : page;
  const defaultTarget =
    page === "folder"
      ? folderId
      : page === "next"
        ? (folders.find(({ id }) => filter.folders.includes(id))?.id ?? null)
        : null;
  const quick = useTaskQuickDraft(draftScope, defaultTarget, due, !writable, created);
  const targetName = (id: string | null) =>
    id === null ? t.folderRoot : (folders.find((folder) => folder.id === id)?.path.join(" / ") ?? t.folderMissing);

  function created(task: TaskDto) {
    void refresh();
    refreshFolders();
    setFresh(new Set([task.id]));
    if (freshTimer.current) clearTimeout(freshTimer.current);
    freshTimer.current = setTimeout(() => setFresh(new Set()), FRESH_MS);
    feedback(t.quick.added(task.title, targetName(task.folderId)), "info", { duration: 2400 });
  }

  const dayGroups = useMemo(
    () =>
      page === "completed"
        ? completedDays(listTasks, zone).map((day) => ({ ...day, tasks: keepRowPosition(day.tasks, retained) }))
        : [],
    [page, listTasks, zone, retained],
  );
  const folderRows = useMemo(
    () => (index ? folderTasksInScope(index, folderIds) : { open: EMPTY_TASKS, done: EMPTY_TASKS }),
    [index, folderIds],
  );
  const folderOpen = keepRowPosition(folderRows.open, retained);
  const folderDone = keepRowPosition(folderRows.done, retained);
  const searchRows = searching ? keepRowPosition(searchTasks(listTasks, query), retained) : EMPTY_TASKS;
  const visibleDone = () =>
    dayGroups.flatMap(({ day: completed, tasks: rows }) => (folds.isCollapsed(`done-${completed}`) ? [] : rows));
  const visibleFolderRows = (open: boolean, done: boolean) => [
    ...(open ? folderOpen : []),
    ...(done ? folderDone : []),
  ];
  const batchDisabled =
    !writable ||
    status.loading ||
    Boolean(status.error) ||
    (folderPage && (!tree || folderStatus.loading || Boolean(folderStatus.error)));
  const selectable = picks !== null && !batchDisabled && !searching && (page === "completed" || folderPage);
  const showOpen = folderView === "graph" || !folds.isCollapsed(`active-${folderKey}`);
  const showDone = folderView === "graph" ? graphCompleted : !folds.isCollapsed(`ended-${folderKey}`, true);
  const { visible, picked } = selectable
    ? batchTaskSelection(
        page === "completed" ? visibleDone() : visibleFolderRows(showOpen, showDone),
        folderPage ? folderIds : undefined,
        picks,
        (task) => taskById.has(task.id) && canOrganize(task) && !pending.has(task.id) && !previewOf(task),
      )
    : { visible: [], picked: [] };
  const selectedIds = new Set(picked.map(({ id }) => id));
  const eligibleIds = new Set(visible.map(({ id }) => id));
  // A folded group or refreshed classification can make a previously checked task ineligible.
  // Render with current eligibility immediately. Only prune the exact selection
  // that produced this committed view; never overwrite a newer click.
  const pruned = !writable ? null : selectable && selectedIds.size !== picks.size ? selectedIds : picks;
  useLayoutEffect(() => {
    if (picks !== pruned) setPicks((current) => (current === picks ? pruned : current));
  }, [picks, pruned]);
  const selection = selectable
    ? {
        selected: selectedIds,
        eligible: eligibleIds,
        toggle(task: TaskDto) {
          if (!eligibleIds.has(task.id)) return;
          setPicks((current) => {
            if (!current) return null;
            const next = new Set(current);
            if (!next.delete(task.id)) next.add(task.id);
            return next;
          });
        },
      }
    : undefined;

  const focusAfterRowExit = useCallback(
    (row: Pick<RowDeletion, "view" | "next" | "previous">) => {
      if (row.view !== rowView) return;
      requestAnimationFrame(() => {
        if (document.activeElement === document.body)
          resolveFocus([...row.next, ...row.previous])?.focus({ preventScroll: true });
      });
    },
    [rowView, resolveFocus],
  );

  useEffect(() => {
    if (!completions.size) return;
    const obsolete = [...completions].filter(
      ([id, completion]) =>
        completion.view !== rowView || (completion.settled && tasks.find((task) => task.id === id)?.status !== "open"),
    );
    if (obsolete.length) {
      setCompletions((current) => {
        const next = new Map(current);
        for (const [id, entry] of obsolete) if (next.get(id) === entry) next.delete(id);
        return next;
      });
    }
    const active = [...completions].filter(
      ([id, completion]) =>
        !completion.settled &&
        completion.view === rowView &&
        tasks.some((task) => task.id === id && task.status === "completed"),
    );
    if (!active.length) return;
    // A fold, filter or navigation can remove the row before its animation reports completion.
    const timeout = setTimeout(() => {
      setCompletions((current) => {
        const next = new Map(current);
        for (const [id, entry] of active) if (next.get(id) === entry) next.set(id, { ...entry, settled: true });
        return next;
      });
    }, MOTION_TOKENS.settle * 3);
    return () => clearTimeout(timeout);
  }, [completions, rowView, tasks]);

  useEffect(() => {
    if (!removed) return;
    if (removed.settled) {
      if (!tasks.some(({ id }) => id === removed.task.id)) setRemoved(null);
      return;
    }
    // The original page may have left before the row can report its animation ending.
    const timeout = setTimeout(
      () => setRemoved((current) => (current === removed ? { ...removed, settled: true } : current)),
      600,
    );
    return () => clearTimeout(timeout);
  }, [removed, tasks]);

  const badgeRows = searching
    ? folds.isCollapsed("hits")
      ? EMPTY_TASKS
      : searchRows
    : page === "completed"
      ? visibleDone()
      : page === "next"
        ? visibleNextTasks
        : folderPage && folderView === "list"
          ? visibleFolderRows(showOpen, showDone)
          : EMPTY_TASKS;

  function locateFolder(id: string | null) {
    if (id !== null) {
      const folder = foldersById.get(id);
      if (!folder) return;
      revealFolder(folder.parentId);
    }
    openFolder(id);
    if (narrow) return;
    setSidebarHidden(false);
    requestAnimationFrame(() =>
      workspace.current?.querySelector<HTMLElement>('[data-testid="task-folder-link"][aria-current="page"]')?.focus(),
    );
  }

  const rowActions = useTaskRowActions({
    onStatus: (task, next) => changeStatus(task, next, true),
    onOpen: open,
    onOpenTask: openById,
    onDelete: (task) => {
      if (!removed)
        setDeleting({
          task,
          view: rowView,
          ...rowPosition(task.id),
          sourceIndex: Math.max(
            0,
            tasks.findIndex(({ id }) => id === task.id),
          ),
        });
    },
    onOpenFolder: locateFolder,
    onPick: (task) => selection?.toggle(task),
  });
  const onRemoved = useCallback(
    (task: TaskDto) => {
      if (removed?.task.id === task.id) {
        setRemoved({ ...removed, settled: true });
        focusAfterRowExit(removed);
      }
      const completion = completions.get(task.id);
      if (!completion || completion.settled) return;
      setCompletions((current) =>
        current.get(task.id) === completion ? new Map(current).set(task.id, { ...completion, settled: true }) : current,
      );
      focusAfterRowExit(completion);
    },
    [removed, completions, focusAfterRowExit],
  );
  const rowData = useMemo<RowData>(() => {
    const { onOpenFolder, onPick: _onPick, ...actions } = rowActions;
    return {
      today,
      zone,
      readOnly: !writable,
      preview: previewOf,
      pending: (task) => pending.has(task.id),
      summary: (task) => summaries.get(summaryKey(task)),
      taskById: (id) => taskById.get(id),
      hasFollowing: (task) => task.dependentIds.some((id) => taskById.get(id)?.status === "open"),
      folderBadges: { foldersById, labels: folderBadgeLabels(badgeRows, foldersById), onOpenFolder },
      removing: new Set([
        ...(removed?.view === rowView && !removed.settled ? [removed.task.id] : []),
        ...[...completions].flatMap(([id, completion]) =>
          completion.view === rowView && !completion.settled && taskById.get(id)?.status === "completed" ? [id] : [],
        ),
      ]),
      ...actions,
      onRemoved,
    };
  }, [
    today,
    zone,
    writable,
    previewOf,
    pending,
    summaries,
    taskById,
    foldersById,
    badgeRows,
    removed,
    rowView,
    completions,
    rowActions,
    onRemoved,
  ]);
  const ctx: RowContext = {
    ...rowData,
    selectedId,
    selection: selection && { ...selection, toggle: rowActions.onPick },
  };

  const {
    draft: quickTitle,
    folderId: quickFolder,
    due: quickDue,
    source: quickSource,
    isSending,
    clearSubmittedText,
  } = quick;
  const openDetailed = useCallback(() => {
    if (!writable || detailedOpen.current || isSending()) return;
    detailedOpen.current = true;
    const session = ++editorSession.current;
    setEditor({
      open: true,
      session,
      scope: draftScope,
      initial: { title: quickTitle, folderId: quickFolder, ...(quickDue && { due: quickDue }) },
      source: quickSource,
      clearQuickDraft: clearSubmittedText,
    });
  }, [writable, isSending, draftScope, quickTitle, quickFolder, quickDue, quickSource, clearSubmittedText]);
  const committedCreate = useRef(openDetailed);
  useLayoutEffect(() => {
    committedCreate.current = openDetailed;
  }, [openDetailed]);
  const createReady = paneActive && !quick.loading && Boolean(vault.data || vault.error);
  useLayoutEffect(() => {
    if (!createReady || !onCreateReady) return;
    let live = true;
    const unregister = onCreateReady(() => {
      if (live) committedCreate.current();
    });
    return () => {
      live = false;
      unregister();
    };
  }, [createReady, onCreateReady]);

  const createAction = (
    <Button
      icon={Plus}
      variant="primary"
      disabled={!writable || quick.loading || quick.checking || quick.sending}
      aria-haspopup="dialog"
      data-testid="task-new"
      onClick={openDetailed}
    >
      {t.create}
    </Button>
  );
  const entry = (
    <TaskQuickAdd
      {...quick}
      folders={folders}
      readOnly={!writable}
      onSubmit={() => {
        if (!detailedOpen.current) void quick.onSubmit();
      }}
      onDetailed={openDetailed}
    />
  );
  const activeFilters = [
    ...filter.folders.map((id) => ({
      id: `folder:${id}`,
      label: foldersById.get(id)?.path.join(" / ") ?? t.folderMissing,
      remove: () => setFilter({ ...filter, folders: filter.folders.filter((value) => value !== id) }),
    })),
    ...(filter.type
      ? [
          {
            id: "type",
            label: filter.type === "agent" ? t.agent : t.manual,
            remove: () => setFilter({ ...filter, type: "" }),
          },
        ]
      : []),
    ...filter.tags.map((tag) => ({
      id: `tag:${tag}`,
      label: `#${tag}`,
      remove: () => setFilter({ ...filter, tags: filter.tags.filter((value) => value !== tag) }),
    })),
  ];
  const navButton = (
    <NavToggle
      label={narrow ? t.nav.open : sidebarHidden ? t.nav.expand : t.nav.collapse}
      expanded={narrow ? navOpen : !sidebarHidden}
      controls={navId}
      onClick={() => {
        if (narrow) {
          setNavOpen(true);
        } else {
          setSidebarHidden(!sidebarHidden);
        }
      }}
    />
  );
  const folder = page === "folder" && folderId !== null ? folders.find(({ id }) => id === folderId) : undefined;
  const readOnlyBanner = !writable && vault.data ? <Banner tone="warning">{t.readOnlyVault}</Banner> : null;

  function toggleBatch() {
    depart(() => {
      if (batchDisabled) return;
      if (picks) {
        setPicks(null);
      } else {
        setSelectedId(null);
        setTaskRequest(null);
        setPicks(new Set());
      }
      focusTitle();
    });
  }
  const batchHeader = (
    <div className="tasks-batch-head">
      <BatchHeader
        active={Boolean(selection)}
        disabled={batchDisabled}
        visible={visible}
        picked={picked}
        onToggle={toggleBatch}
        onSelectAll={() =>
          setPicks(picked.length === visible.length ? new Set() : new Set(visible.map(({ id }) => id)))
        }
      />
    </div>
  );
  const toolbar = selection ? (
    <BatchToolbar
      tasks={picked}
      completed={page === "completed"}
      disabled={batchDisabled}
      onAction={openOrganization}
    />
  ) : null;
  const selectionTitle = selection ? `已选 ${picked.length} 项` : pageTitle;

  function openOrganization(operation: TaskOperation, origin?: FolderMenuOrigin) {
    setOrganization({ operation, ...(origin && { origin }) });
  }

  function closeOrganization(next: TaskOperation | null = null) {
    setOrganization((current) => {
      if (!current) return null;
      const removed =
        current.removed ||
        (next?.kind === "receipt" && next.receipt.foldersRemoved.includes(current.origin?.folder?.id ?? ""));
      return { ...current, next, removed };
    });
  }

  function finishOrganization() {
    const next = organization?.next;
    if (next === undefined) return;
    if (next?.kind === "copy-result") openFolder(next.receipt.folderId);
    if (next?.kind === "receipt") {
      if (selectedId && next.receipt.items.some(({ id, result }) => id === selectedId && result.status === "removed"))
        closeDetail();
      if (folderId && next.receipt.foldersRemoved.includes(folderId)) openFolder(null);
    }
    if (!next && organization?.operation.kind === "copy-result") focusTitle();
    setOperationRevision((revision) => revision + 1);
    setOrganization((current) =>
      current === organization && current
        ? next
          ? {
              operation: next,
              ...(current.origin && { origin: current.origin }),
              ...(current.removed && { removed: true }),
            }
          : null
        : current,
    );
  }

  function organizationChanged(result: OrganizationOutcome) {
    setFailure(null);
    setPicks(null);
    if (typeof result === "string") {
      feedback(result, "success", { duration: 4000 });
      closeOrganization();
    } else {
      closeOrganization(result);
    }
    void refreshOrganization();
  }

  function openFolderMenu(origin: FolderMenuOrigin) {
    setFolderMenu((current) => ({
      origin,
      open: !current?.open || current.origin.anchor !== origin.anchor || Boolean(origin.point),
    }));
  }

  function folderReturnFocus(origin: FolderMenuOrigin | undefined, removed = false) {
    if (!origin) return null;
    const find = (id: string | null) =>
      [...(workspace.current?.querySelectorAll<HTMLElement>("[data-folder-id]") ?? [])]
        .find((row) => row.dataset.folderId === (id ?? ROOT_KEY))
        ?.querySelector<HTMLElement>('[data-testid="task-folder-link"]');
    const candidates = [
      ...(!removed ? [origin.anchor, find(origin.folder?.id ?? null)] : []),
      find(origin.folder?.parentId ?? null),
      activePage()?.querySelector<HTMLElement>('[data-testid="task-nav-toggle"]'),
      pageHeading(),
    ];
    return (
      candidates.find(
        (candidate) =>
          candidate?.isConnected && !candidate.closest("[hidden], [inert], [aria-hidden='true'], :disabled"),
      ) ?? null
    );
  }

  function openFolderEditor(edit: FolderEdit, origin?: FolderMenuOrigin) {
    setFolderEdit({ edit, open: true, ...(origin && { origin }) });
  }

  function revealFolder(parentId: string | null) {
    if (!collapsedFolders.size) return;
    const parents = new Map(folders.map(({ id, parentId: parent }) => [id, parent]));
    const next = new Set(collapsedFolders);
    next.delete(ROOT_KEY);
    for (let id = parentId; id !== null; id = parents.get(id) ?? null) next.delete(id);
    if (next.size !== collapsedFolders.size) setCollapsedFolders(next);
  }

  let pageNode;
  if (searching) {
    pageNode = (
      <PageShell
        page="search"
        crumb={t.title}
        title={pageTitle}
        navButton={navButton}
        actions={createAction}
        busy={isLoading}
      >
        <SearchBody
          results={searchRows}
          query={query}
          ctx={ctx}
          folds={folds}
          status={status}
          onClear={() => setQuery("")}
        />
      </PageShell>
    );
  } else if (page === "next") {
    pageNode = (
      <PageShell
        page="next"
        crumb={longDate(today)}
        title={pageTitle}
        navButton={navButton}
        actions={<NextHeaderActions filters={activeFilters} onOpen={() => setFiltering("open")} />}
        entry={entry}
        busy={isLoading}
      >
        <NextBody
          sections={visibleSections}
          counts={remaining.counts}
          data={rowData}
          selectedId={selectedId}
          fresh={fresh}
          folds={folds}
          filtered={filtered}
          status={status}
          onClearFilter={() => setFilter(NO_FILTER)}
        />
      </PageShell>
    );
  } else if (page === "completed") {
    pageNode = (
      <PageShell
        page="completed"
        crumb={longDate(today)}
        title={selectionTitle}
        navButton={navButton}
        actions={
          <>
            {batchHeader}
            {!selection && createAction}
          </>
        }
        busy={isLoading}
      >
        <CompletedBody days={dayGroups} today={today} ctx={ctx} folds={folds} status={status} toolbar={toolbar} />
      </PageShell>
    );
  } else if (page === "calendar") {
    pageNode = (
      <PageShell
        page="calendar"
        crumb={longDate(today)}
        title={pageTitle}
        navButton={navButton}
        entry={entry}
        busy={isLoading}
      >
        <CalendarBody tasks={listTasks} day={day} ctx={ctx} status={status} onDay={setCalendarDay} />
      </PageShell>
    );
  } else if (index) {
    pageNode = (
      <PageShell
        page="folder"
        crumb={folder ? folder.path.slice(0, -1).join(" / ") || t.folderRoot : t.title}
        title={selectionTitle}
        navButton={navButton}
        actions={
          <>
            <FolderViewSwitch value={folderView} onChange={setFolderView} />
            {batchHeader}
            <FolderMenuButton
              open={Boolean(folderMenu?.open && folderMenu.origin.anchor.dataset.testid === "task-folder-menu-open")}
              disabled={!writable || !tree || (folderId !== null && !folder)}
              onMenu={(anchor) => openFolderMenu({ folder: folder ?? null, anchor })}
            />
          </>
        }
        entry={selection ? undefined : entry}
        busy={folderStatus.loading}
        body={
          <CrossfadeSwitch
            className="tasks-folder-views"
            activeKey={folderView}
            panes={[
              {
                key: folderView,
                node:
                  folderView === "graph" ? (
                    <GraphPage status={folderStatus}>
                      {toolbar}
                      <GraphBody
                        folderIds={folderIds}
                        index={index}
                        foldersById={foldersById}
                        onOpenFolder={locateFolder}
                        includeCompleted={graphCompleted}
                        onToggleCompleted={() => setGraphCompleted((shown) => !shown)}
                        selection={selection}
                        selectedId={selectedId}
                        surfaceActive={!(narrow && navOpen) && (tier === "wide" || !selected)}
                        across={!narrow}
                        writable={writable}
                        onOpen={open}
                        onChanged={refresh}
                      />
                    </GraphPage>
                  ) : (
                    <div
                      className="tasks-scroll"
                      tabIndex={-1}
                      aria-busy={folderStatus.loading}
                      data-testid="task-list"
                    >
                      <FolderBody
                        scopeKey={folderKey}
                        open={folderOpen}
                        done={folderDone}
                        toolbar={toolbar}
                        index={index}
                        lanes={MAX_LANES[narrow ? "narrow" : "wide"]}
                        ctx={ctx}
                        folds={folds}
                        status={folderStatus}
                        onGraph={() => setFolderView("graph")}
                      />
                    </div>
                  ),
              },
            ]}
          />
        }
      ></PageShell>
    );
  }

  useEffect(() => {
    const container = workspace.current;
    if (!container || !paneActive || !selected || tier !== "wide") return;
    const id = selected.id;
    const dismissDetail = (event: MouseEvent) => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const target = event.target;
      if (target.closest("[data-task-id], .tasks-detail-pane, [role=separator], dialog")) return;
      // Let rows, view switches, popovers and resize handles own their clicks.
      if (!target.closest(".tasks-master, .tasks-sidebar") && !target.matches(".tasks-main")) return;
      if (
        !target.closest('.tasks-search, [data-testid="task-quick-title"]') &&
        target.closest("button, input, textarea, select, a, label, [role=button], [role=tab], [contenteditable], svg")
      )
        return;
      depart(() => {
        if (lastSeenSelection.current !== id) return;
        setSelectedId(null);
        setTaskRequest(null);
      });
    };
    container.addEventListener("click", dismissDetail);
    return () => container.removeEventListener("click", dismissDetail);
  }, [paneActive, selected, tier, depart]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key !== "Escape" ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229 ||
      isOpenSelect(event.target)
    )
      return;
    if (event.target instanceof Element && event.target.closest("dialog, [role='dialog']")) return;
    if (narrow && navOpen) closeNav();
    else if (picks) setPicks(null);
    else if (selectedId) closeDetail();
    else if (query) setQuery("");
    else return;
    event.preventDefault();
  };

  async function duplicate(task: TaskDto) {
    setFailure(null);
    try {
      const copy = await engine.call<TaskDto>("tasks.duplicate", { id: task.id }, { write: true });
      await refresh();
      setSelectedId(copy.id);
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : String(cause));
    }
  }

  // The detail's presence changes flex layout. Keep its inherited width token stable when opening a row.
  const style = {
    "--tasks-sidebar-width": `${sidebarWidth}px`,
    "--tasks-detail-width": `${detailWidth}px`,
  } as CSSProperties;
  const navigation = (
    <TasksNav
      id={navId}
      page={page}
      folderId={folderId}
      searching={searching}
      query={query}
      nextCount={data ? remaining.total : undefined}
      completedCount={data ? completedCount : undefined}
      tree={remaining.tree}
      collapsed={collapsedFolders}
      writable={writable}
      drawer={narrow}
      footer={onNavigate ? <AutomationsLink onClick={() => depart(() => onNavigate("automations"))} /> : null}
      onQuery={(value) => {
        setPicks(null);
        setQuery(value);
      }}
      onPage={go}
      onFolder={openFolder}
      onCollapsed={setCollapsedFolders}
      onNewFolder={(parentId) => openFolderEditor({ mode: "create", parentId })}
      onFolderMenu={openFolderMenu}
      activeMenuFolder={
        folderMenu?.open
          ? folderMenu.origin.anchor.closest<HTMLElement>("[data-folder-id]")?.dataset.folderId
          : undefined
      }
      onClose={closeNav}
    />
  );
  return (
    <div className="hu-module-layout tasks-module" data-testid="tasks-module" onKeyDown={onKeyDown}>
      <div
        ref={workspace}
        className="tasks-workspace"
        data-tier={tier}
        data-sidebar={showSidebar ? "open" : "closed"}
        data-detail={selected ? "open" : "closed"}
        style={style}
        data-testid="task-workspace"
      >
        {narrow ? (
          <SlideDrawer
            open={navOpen}
            onClose={closeNav}
            onClosed={focusTitle}
            title={t.title}
            closeLabel={t.nav.close}
            variant="navigation"
            testId="task-nav-drawer"
            keepMounted
          >
            {navigation}
          </SlideDrawer>
        ) : (
          <aside className="tasks-sidebar" hidden={!showSidebar} inert={!showSidebar}>
            {navigation}
          </aside>
        )}
        {tier === "wide" && showSidebar ? (
          <ColumnSeparator
            ref={observeTrack}
            column="sidebar"
            label={t.nav.sidebarEdge}
            controls={navId}
            value={columns.sidebar}
            max={columns.sidebarMax}
            onChange={(value) => choose("sidebar", value)}
            onReset={() => choose("sidebar", COLUMN_WIDTHS.sidebar.standard)}
          />
        ) : null}
        <main className="tasks-main">
          {timeZone.error ? (
            <div className="tasks-time-zone-status">
              <WorkbenchTimeZoneStatus status={timeZone} />
            </div>
          ) : null}
          {departureFailure ? (
            <Banner tone="danger">
              {departureFailure}{" "}
              <Button variant="ghost" onClick={dismissDepartureFailure}>
                {t.done}
              </Button>
            </Banner>
          ) : null}
          {failure ? <Banner tone="danger">{failure}</Banner> : null}
          {reminderFailure ? (
            <Banner tone="danger">
              {reminderFailure.message}{" "}
              <Button variant="ghost" onClick={() => setReminderFailure(null)}>
                {t.done}
              </Button>
            </Banner>
          ) : null}
          {readOnlyBanner}
          <TaskDeletionRecovery
            records={deletionQuery.data ?? []}
            writable={writable}
            onOpen={(receipt) => openOrganization({ kind: "receipt", receipt })}
          />
          {folderQuery.error && !folderPage ? <Banner tone="danger">{folderQuery.error.message}</Banner> : null}
          <MasterDetailPane
            className={`tasks-pane${selected ? "" : " is-detail-empty"}`}
            masterClassName="tasks-master"
            detailClassName="tasks-detail-pane"
            breakpoint={tier === "wide" ? 1 : Number.POSITIVE_INFINITY}
            open={selected !== null}
            backLabel={pageTitle}
            backAction="corner"
            onBack={closeDetail}
            resolveReturnFocus={resolveReturnFocus}
            testId="task-pane"
            master={
              <CrossfadeSwitch
                className="tasks-views"
                paneClassName="tasks-view"
                activeKey={viewKey}
                panes={[{ key: viewKey, node: pageNode }]}
              />
            }
            separator={
              tier === "wide" && selected ? (
                <ColumnSeparator
                  ref={observeTrack}
                  column="detail"
                  label={t.nav.detailEdge}
                  controls={detailId}
                  value={columns.detail}
                  max={columns.detailMax}
                  onChange={(value) => choose("detail", value)}
                  onReset={() => choose("detail", COLUMN_WIDTHS.detail.standard)}
                />
              ) : null
            }
            detail={
              selected ? (
                <TaskDetail
                  key={`detail:${engine.vaultId}:${selected.id}`}
                  id={detailId}
                  task={selected}
                  dispatchSummary={{
                    value: summaries.get(summaryKey(selected)),
                    loading: summaryLoading,
                    error: summaryError,
                  }}
                  tasks={tasks}
                  today={today}
                  writable={writable && canOrganize(selected)}
                  retainEditingTask={retainEditingTask}
                  keepDraft={!!editingTask}
                  destination={taskRequest?.taskId === selected.id ? taskRequest.destination : undefined}
                  pending={pending.has(selected.id)}
                  previewStatus={previewOf(selected)}
                  onStatus={changeStatus}
                  onCommentComplete={(fresh) => applyStatus(fresh, "completed", true)}
                  onChanged={() => void refresh()}
                  onOpenFolder={openFolder}
                  onOpenRelated={openById}
                  onOpenNotes={(path, stillCurrent) => {
                    const id = selected.id;
                    const source = captureOpenRequestSource(engine, "notes");
                    const returnSource = captureOpenRequestSource(engine, "tasks");
                    const isCurrent = () =>
                      activeTaskOrigin.current === id && source() && (!stillCurrent || stillCurrent());
                    depart(() => {
                      if (activeTaskOrigin.current !== id || !source()) return;
                      if (stillCurrent && !stillCurrent()) {
                        setFailure("资源已变化，请重新核对后打开。");
                        return;
                      }
                      onNavigate?.("notes", undefined, {
                        isCurrent,
                        beforeEnter: () => {
                          requestOpenPath(path, true);
                          noteReturn.current = { id, current: returnSource };
                        },
                      });
                    });
                  }}
                  onOpenAgent={() => depart(() => onNavigate?.("homecli"))}
                  onNavigate={onNavigate && ((moduleId, section) => depart(() => onNavigate(moduleId, section)))}
                  folders={folders}
                  onSaved={(saved) => {
                    if (saved.due && saved.due !== selected.due) setCalendarDay(saved.due);
                    qc.setQueryData<TaskDto[]>(key, (rows) => rows?.map((row) => (row.id === saved.id ? saved : row)));
                    qc.setQueryData(queryKey(engine.vaultId, "tasks.read", { id: saved.id }), saved);
                    void refresh();
                    refreshFolders();
                  }}
                  onDuplicate={() => depart(() => void duplicate(selected))}
                  onDelete={() => {
                    setSelectedId(null);
                    void refresh();
                    refreshFolders();
                  }}
                  onClose={closeDetail}
                  onReminderSaved={() =>
                    setReminderFailure((current) => (current?.id === selected.id ? null : current))
                  }
                  onMessage={setFailure}
                />
              ) : null
            }
          />
        </main>
      </div>
      <EarlyTaskCompletionDialog
        task={earlyCompletion}
        onCancel={cancelEarlyCompletion}
        onConfirm={confirmEarlyCompletion}
      />
      {filtering ? (
        <TaskFilterDialog
          open={filtering === "open"}
          onClosed={() => setFiltering((current) => (current === "closing" ? null : current))}
          filter={filter}
          folders={folders}
          tags={allTags}
          onClose={() => setFiltering("closing")}
          onApply={(next) => {
            setFilter(next);
            setFiltering("closing");
          }}
        />
      ) : null}
      {deleting ? (
        <SystemDeleteDialog
          capability="tasks.delete"
          entries={[
            { path: deleting.task.path, input: { id: deleting.task.id, expectedVersion: deleting.task.version } },
          ]}
          onClose={() => {
            setDeleting(null);
            if (deleting.accepted || !tasks.some(({ id }) => id === deleting.task.id)) focusAfterRowExit(deleting);
          }}
          onRemoved={() => {
            if (selectedId === deleting.task.id) setSelectedId(null);
            setDeleting({ ...deleting, accepted: true });
            setRemoved(deleting);
            void refresh();
            refreshFolders();
          }}
          testId="task-row-delete-dialog"
        />
      ) : null}
      {folderMenu && tree ? (
        <TaskFolderMenu
          origin={folderMenu.origin}
          open={folderMenu.open}
          onClosed={() =>
            setFolderMenu((current) => (current?.origin === folderMenu.origin && !current.open ? null : current))
          }
          resolveReturnFocus={() => folderReturnFocus(folderMenu.origin)}
          onCopy={(folder) =>
            openOrganization({ kind: "copy", folder, treeVersion: tree.treeVersion }, folderMenu.origin)
          }
          onDelete={(folder) => openOrganization({ kind: "folder-delete", folder }, folderMenu.origin)}
          onClose={() => setFolderMenu((current) => (current?.open ? { ...current, open: false } : current))}
          onNew={(parentId) => openFolderEditor({ mode: "create", parentId }, folderMenu.origin)}
          onEdit={(folder) => openFolderEditor({ mode: "edit", folder }, folderMenu.origin)}
          onMove={(folder) => openFolderEditor({ mode: "move", folder }, folderMenu.origin)}
        />
      ) : null}
      {tree && folderEdit ? (
        <TaskFolderEditor
          edit={folderEdit.edit}
          open={folderEdit.open}
          resolveReturnFocus={() => folderReturnFocus(folderEdit.origin)}
          tree={tree}
          onClose={() => setFolderEdit({ ...folderEdit, open: false })}
          onClosed={() => {
            if (folderEdit.open) return;
            if (folderEdit.savedId && folderEdit.edit.mode === "create") openFolder(folderEdit.savedId);
            setFolderEdit((current) => (current === folderEdit ? null : current));
          }}
          onSaved={(saved) => {
            if (folderEdit.edit.mode !== "edit") revealFolder(saved.parentId);
            setFolderEdit({ ...folderEdit, open: false, savedId: saved.id });
            const verb = folderEdit.edit.mode === "create" ? "新建" : folderEdit.edit.mode === "move" ? "移动" : "更新";
            feedback(`已${verb}分类「${saved.name}」`, "success");
            refreshFolders();
            void refresh();
          }}
        />
      ) : null}
      {organization ? (
        <TaskOrganizationDialog
          key={operationRevision}
          operation={organization.operation}
          open={organization.next === undefined}
          resolveReturnFocus={() => folderReturnFocus(organization.origin, organization.removed)}
          folders={folders}
          tasks={tasks}
          writable={writable}
          onClose={() => closeOrganization()}
          onClosed={finishOrganization}
          onChanged={organizationChanged}
          onRepreview={closeOrganization}
          onRefresh={() => void refreshOrganization()}
        />
      ) : null}
      {editor ? (
        <TaskEditor
          key={editor.session}
          open={editor.open}
          onClosed={() =>
            setEditor((current) => (current?.session === editor.session && !current.open ? null : current))
          }
          task={null}
          initial={editor.initial}
          folders={folders}
          candidates={tasks}
          writable={writable}
          draftScope={editor.scope}
          quickSource={editor.source}
          onCreate={async (input, reminderAt, intent) => {
            if (!writable) throw new Error(t.readOnlyVault);
            const saved = await engine.call<TaskDto>("tasks.create", input, {
              write: true,
              intentKey: intent.intentKey,
            });
            // 任务已有回执。提醒的失败只能重试提醒，不能让新建表单再提交任务。
            if (reminderAt) {
              try {
                const reminder = reminderWrite(engine, saved.id, intent.reminderIntentId);
                const plan = await reminder.save(engine.call.bind(engine), {
                  taskId: saved.id,
                  scheduledFor: reminderAt,
                });
                if (!plan) {
                  const { error, pending } = reminder.snapshot();
                  const next = pending ? "提醒结果待核对，请在详情核对原提醒。" : "提醒未创建，请在详情重新添加。";
                  setReminderFailure({ id: saved.id, message: `任务「${saved.title}」已创建。${next}${error}` });
                }
              } catch (error) {
                setReminderFailure({
                  id: saved.id,
                  message: `任务「${saved.title}」已创建。请在详情核对提醒。${error instanceof Error ? error.message : String(error)}`,
                });
              }
            }
            return saved;
          }}
          onClose={() => {
            detailedOpen.current = false;
            setEditor({ ...editor, open: false });
          }}
          onSaved={(saved, source) => {
            detailedOpen.current = false;
            editor.clearQuickDraft(source);
            setEditor({ ...editor, open: false });
            depart(() => {
              detailNeighbors.current = [saved.id];
              detailTrigger.current = null;
              if (page === "completed" && !searching) setPage("next");
              if (saved.due) setCalendarDay(saved.due);
              setSelectedId(saved.id);
            });
            void refresh();
            refreshFolders();
          }}
        />
      ) : null}
    </div>
  );
}
