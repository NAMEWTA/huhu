import { matchesTags, type TaskDto, type TaskFolderTree, type TaskNextGroup } from "@huhu/contracts";
import type { DependencyIndex } from "../shared/dependency-index.js";
import { NEXT_GROUPS, compareNextTasks, taskNextGroup } from "../shared/task-board.js";
import { compareTaskOrder, folderScope } from "../shared/folders.js";
import { matchesQuery } from "../shared/search.js";
import { topologicalFolderTasks } from "../shared/task-graph.js";
import { dayInZone } from "./format.js";

type Folder = TaskFolderTree["folders"][number];

/** 页头筛选：分类（空表示全部，选父夹含子树）、任务类型、普通标签（全部匹配）。 */
export interface TaskFilter {
  folders: string[];
  type: TaskDto["type"] | "";
  tags: string[];
}
export const NO_FILTER: TaskFilter = { folders: [], type: "", tags: [] };
export const isFiltered = (filter: TaskFilter) => filter.folders.length > 0 || filter.type !== "" || filter.tags.length > 0;

/** 已选分类的并集（含子树）。未选返回 undefined，表示不限。 */
export function filterScope(folders: readonly Folder[], selected: readonly string[]): ReadonlySet<string | null> | undefined {
  const known = selected.filter((id) => folders.some((folder) => folder.id === id));
  if (known.length === 0) return undefined;
  const scope = new Set<string | null>();
  for (const id of known) for (const member of folderScope(folders, id, true)) scope.add(member);
  return scope;
}

export function matchesFilter(task: TaskDto, filter: TaskFilter, scope: ReadonlySet<string | null> | undefined): boolean {
  return (!scope || scope.has(task.folderId)) && (!filter.type || task.type === filter.type) && matchesTags(task.tags, filter.tags);
}

/** 分类的排序名次：根最前，其后按树顺序。 */
export function folderRank(folders: readonly Folder[]): Map<string | null, number> {
  return new Map<string | null, number>([[null, 0], ...folders.map(({ id }, index): [string, number] => [id, index + 1])]);
}

export interface NextSection {
  group: TaskNextGroup;
  tasks: TaskDto[];
}

/**
 * 「接下来」：只列可做的未完成项，按工作台今天重新分组（不依赖服务端上一次推导的日期），
 * 非空组按 已逾期 / 今天 / 7 天内 / 以后 / 无截止时间 排列，组内按有效截止、分类树顺序、任务顺序、ID 排序。
 */
export function nextSections(tasks: readonly TaskDto[], today: string, filter: TaskFilter, folders: readonly Folder[]): NextSection[] {
  const scope = filterScope(folders, filter.folders);
  const rank = folderRank(folders);
  const groups = new Map<TaskNextGroup, TaskDto[]>(NEXT_GROUPS.map((group) => [group, []]));
  for (const task of tasks) {
    if (task.status !== "open" || task.readiness !== "ready" || !matchesFilter(task, filter, scope)) continue;
    groups.get(taskNextGroup(task.effectiveDue, today))!.push(task);
  }
  return NEXT_GROUPS.flatMap((group) => {
    const rows = groups.get(group)!.sort((a, b) => compareNextTasks(a, b, rank));
    return rows.length ? [{ group, tasks: rows }] : [];
  });
}

export function nextCount(sections: readonly NextSection[]): number {
  return sections.reduce((total, section) => total + section.tasks.length, 0);
}

export interface CompletedDay {
  day: string;
  tasks: TaskDto[];
}

/** 已完成历史：按工作台全局时区的完成日分组，日期和组内都是新到旧。 */
export function completedDays(tasks: readonly TaskDto[], zone: string): CompletedDay[] {
  const done = tasks.filter((task): task is TaskDto & { completedAt: string } => task.status === "completed" && task.completedAt !== null).sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt) || a.id.localeCompare(b.id));
  const days = new Map<string, TaskDto[]>();
  for (const task of done) {
    const day = dayInZone(task.completedAt, zone);
    days.set(day, [...(days.get(day) ?? []), task]);
  }
  return [...days].map(([day, rows]) => ({ day, tasks: rows }));
}

/** 搜索范围跨分类与完成状态：标题、正文、分类路径多词 AND，先未完成后已完成。 */
export function searchTasks(tasks: readonly TaskDto[], query: string): TaskDto[] {
  return tasks.filter((task) => matchesQuery(task, query)).sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed"));
}

function splitFolderTasks(tasks: readonly TaskDto[]): { open: TaskDto[]; done: TaskDto[] } {
  return {
    open: tasks.filter((task) => task.status === "open"),
    done: tasks.filter((task) => task.status === "completed"),
  };
}

/** 直属任务供分类页的手动顺序使用。 */
export function folderTasks(tasks: readonly TaskDto[], folderId: string | null): { open: TaskDto[]; done: TaskDto[] } {
  const rows = splitFolderTasks(tasks.filter((task) => task.folderId === folderId));
  rows.open.sort(compareTaskOrder);
  rows.done.sort((a, b) => Date.parse(b.completedAt ?? "") - Date.parse(a.completedAt ?? "") || a.id.localeCompare(b.id));
  return rows;
}

/** 子树未完成项统一按拓扑排序，已完成项按完成时间倒序。 */
export function folderTasksInScope(index: DependencyIndex<TaskDto>, folderIds: ReadonlySet<string | null>): { open: TaskDto[]; done: TaskDto[] } {
  const members = [...index.byId.values()].filter(({ folderId }) => folderIds.has(folderId));
  return splitFolderTasks(topologicalFolderTasks(index, members));
}

/** Preserve rendered order for batch commands, including commands with just one checked task. */
export function batchTaskSelection(rendered: readonly TaskDto[], folderIds: ReadonlySet<string | null> | undefined, checked: ReadonlySet<string>, canPick: (task: TaskDto) => boolean) {
  const visible = new Map<string, TaskDto>();
  for (const task of rendered) {
    if (folderIds && !folderIds.has(task.folderId)) continue;
    if (canPick(task) && !visible.has(task.id)) visible.set(task.id, task);
  }
  const rows = [...visible.values()];
  return { visible: rows, picked: rows.filter(({ id }) => checked.has(id)) };
}

export interface FolderNode {
  folder: Folder;
  children: FolderNode[];
}

/** 把父优先的平铺分类列表变成树，同级按顺序键、ID 排序。 */
export function folderTree(folders: readonly Folder[]): FolderNode[] {
  const nodes = new Map(folders.map((folder) => [folder.id, { folder, children: [] as FolderNode[] }]));
  const roots: FolderNode[] = [];
  for (const node of nodes.values()) (node.folder.parentId === null ? roots : (nodes.get(node.folder.parentId)?.children ?? roots)).push(node);
  const sort = (list: FolderNode[]) => {
    list.sort((a, b) => compareTaskOrder(a.folder, b.folder));
    for (const node of list) sort(node.children);
  };
  sort(roots);
  return roots;
}
