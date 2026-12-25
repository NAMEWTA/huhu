import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { useMemo } from "react";
import { indexDependencies } from "../shared/dependency-index.js";
import { taskFolderScope } from "../shared/folders.js";
import type { FoldersById } from "./TaskBadges.js";
import type { FolderView } from "./TaskFolderViews.js";
import type { PageKey } from "./TasksNav.js";
import {
  completedDays,
  folderTasksInScope,
  isFiltered,
  nextCount,
  nextSections,
  searchTasks,
  type TaskFilter,
} from "./task-lists.js";

type Folder = TaskFolderTree["folders"][number];
type RetainedRow = { task: TaskDto; next: string[]; previous: string[] };
type PreviewChange = { failed?: boolean; preview?: boolean };

export const EMPTY_TASKS: TaskDto[] = [];
const EMPTY_FOLDER_SCOPE: ReadonlySet<string | null> = new Set();

function keepRowPosition(rows: TaskDto[], retained: RetainedRow | null) {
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

interface TaskPageProjectionInput {
  tasks: TaskDto[];
  listTasks: TaskDto[];
  folderPage: boolean;
  folderView: FolderView;
  folderId: string | null;
  tree: TaskFolderTree | undefined;
  folders: Folder[];
  foldersById: FoldersById;
  retained: RetainedRow | null;
  today: string;
  zone: string;
  filter: TaskFilter;
  changes: ReadonlyMap<string, PreviewChange>;
  toggled: ReadonlySet<string>;
  page: PageKey;
  searching: boolean;
  query: string;
}

/** Project already-authoritative rows for each page. No reads, writes, focus or
 * selection lifetime are owned here. Keep the existing memo inputs and row
 * objects; the workbench still owns retention, eligibility and event fences. */
export function useTaskPageProjection({
  tasks,
  listTasks,
  folderPage,
  folderView,
  folderId,
  tree,
  folders,
  foldersById,
  retained,
  today,
  zone,
  filter,
  changes,
  toggled,
  page,
  searching,
  query,
}: TaskPageProjectionInput) {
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

  return {
    index,
    folderIds,
    taskById,
    visibleSections,
    visibleNextTasks,
    remaining,
    completedCount,
    filtered,
    allTags,
    dayGroups,
    folderOpen,
    folderDone,
    searchRows,
  };
}

export type TaskPageProjection = ReturnType<typeof useTaskPageProjection>;
