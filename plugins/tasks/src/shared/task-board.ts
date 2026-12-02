import type { TaskDependencyProjection, TaskNextGroup, TaskReachableDependent } from "@huhu/contracts";
import { addCalendarDays, todayIn } from "./categories.js";
import { indexDependencies, topologicalIds, type DependencyIndex, type TaskGraphNode } from "./dependency-index.js";
import { compareTaskOrder } from "./folders.js";

type Readiness = Pick<TaskDependencyProjection, "readiness" | "waitingReasons" | "dependencyProblems">;
type Due = { effectiveDue: string; effectiveDueSourceId: string };
export const startTimeWaitingReason = (startAt: string) => `最早可做时间未到（${startAt}）`;
const startReached = (task: TaskGraphNode, now: number) => task.startAt === null || Date.parse(task.startAt) <= now;

// Adapted from NextTodo apps/web/src/domain/board.ts: forward readiness, reverse effective due, and longest paths.
export function computeReadiness(index: DependencyIndex, order: readonly string[], now: number): Map<string, Readiness> {
  const result = new Map<string, Readiness>();
  const ordered = new Set(order);
  for (const id of [...order, ...[...index.byId.keys()].filter((key) => !ordered.has(key))]) {
    const task = index.byId.get(id)!;
    const dependencyProblems: string[] = [];
    const waitingReasons: string[] = [];
    if (task.problem) dependencyProblems.push(task.problem);
    if (!ordered.has(id)) dependencyProblems.push(`任务依赖存在循环或通向循环（${id}）`);
    for (const prerequisite of index.before.get(id) ?? []) {
      const previous = index.byId.get(prerequisite);
      if (!previous) {
        dependencyProblems.push(`前置任务不存在或无法读取（${prerequisite}）`);
        continue;
      }
      if (previous.problem || result.get(prerequisite)?.dependencyProblems.length) dependencyProblems.push(`前置任务有依赖或文件问题（${prerequisite}）`);
      if (previous.status !== "completed") waitingReasons.push(`等待前置「${previous.title}」（${prerequisite}）`);
    }
    if (task.startAt && !startReached(task, now)) waitingReasons.push(startTimeWaitingReason(task.startAt));
    result.set(id, {
      readiness: task.status === "completed" ? "completed" : dependencyProblems.length ? "broken" : waitingReasons.length ? "waiting" : "ready",
      waitingReasons: task.status === "completed" ? [] : waitingReasons,
      dependencyProblems,
    });
  }
  return result;
}

export function computeEffectiveDue(index: DependencyIndex, order: readonly string[]): Map<string, Due> {
  const due = new Map<string, Due>();
  for (const task of index.byId.values()) if (task.due) due.set(task.id, { effectiveDue: task.due, effectiveDueSourceId: task.id });
  for (const id of [...order].reverse()) {
    if (index.byId.get(id)?.status !== "open") continue;
    for (const next of index.after.get(id) ?? []) {
      if (index.byId.get(next)?.status !== "open") continue;
      const candidate = due.get(next);
      const current = due.get(id);
      if (candidate && (!current || candidate.effectiveDue < current.effectiveDue || (candidate.effectiveDue === current.effectiveDue && current.effectiveDueSourceId !== id && candidate.effectiveDueSourceId < current.effectiveDueSourceId)))
        due.set(id, candidate);
    }
  }
  return due;
}

export function computeUnlocks(index: DependencyIndex, readiness: ReadonlyMap<string, Readiness>, now: number): Map<string, string[]> {
  const unlocks = new Map<string, string[]>();
  for (const task of index.byId.values()) {
    if (task.status !== "open" || readiness.get(task.id)?.readiness !== "waiting" || !startReached(task, now)) continue;
    const unfinished = index.before.get(task.id)!.filter((before) => index.byId.get(before)?.status !== "completed");
    if (unfinished.length !== 1) continue;
    const id = unfinished[0]!;
    const next = unlocks.get(id) ?? [];
    next.push(task.id);
    unlocks.set(id, next);
  }
  return unlocks;
}

export function computeChainProgress(index: DependencyIndex, order: readonly string[]): Map<string, NonNullable<TaskDependencyProjection["chainProgress"]>> {
  const depth = new Map<string, number>();
  const height = new Map<string, number>();
  const longest = (ids: readonly string[] | undefined, counts: ReadonlyMap<string, number>) => 1 + (ids ?? []).reduce((max, id) => Math.max(max, counts.get(id) ?? 0), 0);
  for (const id of order) depth.set(id, longest(index.before.get(id), depth));
  for (const id of [...order].reverse()) height.set(id, longest(index.after.get(id), height));
  const progress = new Map<string, NonNullable<TaskDependencyProjection["chainProgress"]>>();
  for (const id of order) {
    const d = depth.get(id)!;
    const total = d + height.get(id)! - 1;
    if (total > 1) progress.set(id, { depth: d, total, ratio: d / total });
  }
  return progress;
}

export function taskNextGroup(due: string | null, today: string, end = addCalendarDays(today, 7)): TaskNextGroup {
  return due === null ? "none" : due < today ? "overdue" : due === today ? "today" : due <= end ? "week" : "later";
}

export const NEXT_GROUPS: readonly TaskNextGroup[] = ["overdue", "today", "week", "later", "none"];
export function compareNextTasks(a: Pick<TaskGraphNode, "folderId" | "order" | "id"> & Pick<TaskDependencyProjection, "effectiveDue">, b: typeof a, folderRank: ReadonlyMap<string | null, number>): number {
  return (a.effectiveDue ?? "9999-99-99").localeCompare(b.effectiveDue ?? "9999-99-99") || (folderRank.get(a.folderId) ?? Infinity) - (folderRank.get(b.folderId) ?? Infinity) || compareTaskOrder(a, b);
}

export function computeNextGroups<T extends Pick<TaskGraphNode, "folderId" | "order" | "id"> & Pick<TaskDependencyProjection, "effectiveDue" | "nextGroup">>(
  tasks: readonly T[],
  folderRank: ReadonlyMap<string | null, number>,
): { group: TaskNextGroup; tasks: T[] }[] {
  const byGroup = new Map(NEXT_GROUPS.map((group) => [group, { group, tasks: [] as T[] }]));
  for (const task of tasks) if (task.nextGroup !== null) byGroup.get(task.nextGroup)!.tasks.push(task);
  for (const entry of byGroup.values()) entry.tasks.sort((a, b) => compareNextTasks(a, b, folderRank));
  return [...byGroup.values()];
}

export function computeTaskBoard<T extends TaskGraphNode>(tasks: readonly T[], now: Date, zone: string) {
  const index = indexDependencies(tasks);
  const today = todayIn(zone, now);
  const instant = now.getTime();
  const end = addCalendarDays(today, 7);
  const order = topologicalIds(index);
  const readiness = computeReadiness(index, order, instant);
  const due = computeEffectiveDue(index, order);
  const unlocks = computeUnlocks(index, readiness, instant);
  const progress = computeChainProgress(index, order);
  const byId = new Map<string, TaskDependencyProjection>();
  for (const id of index.byId.keys()) {
    const state = readiness.get(id)!;
    const effectiveDue = due.get(id)?.effectiveDue ?? null;
    byId.set(id, {
      ...state,
      dependentIds: index.after.get(id) ?? [],
      effectiveDue,
      effectiveDueSourceId: due.get(id)?.effectiveDueSourceId ?? null,
      unlocksCount: unlocks.get(id)?.length ?? 0,
      chainProgress: progress.get(id) ?? null,
      nextGroup: state.readiness === "ready" ? taskNextGroup(effectiveDue, today, end) : null,
    });
  }
  return { index, byId, unlocks, today, instant };
}
export type TaskBoardSnapshot<T extends TaskGraphNode = TaskGraphNode> = ReturnType<typeof computeTaskBoard<T>>;

export function reachableDependents(board: TaskBoardSnapshot, id: string): TaskReachableDependent[] {
  const result: TaskReachableDependent[] = [];
  const unlocks = new Set(board.unlocks.get(id));
  const seen = new Set([id]);
  const pending = [...(board.index.after.get(id) ?? [])];
  for (let i = 0; i < pending.length; i++) {
    const next = pending[i]!;
    if (seen.has(next)) continue;
    seen.add(next);
    const task = board.index.byId.get(next)!;
    if (task.status === "completed") continue;
    const state = board.byId.get(next)!;
    const unlocksOnCompletion = unlocks.has(next);
    const reasons = [...state.dependencyProblems];
    for (const before of board.index.before.get(next) ?? []) {
      if (before === id) continue;
      const prerequisite = board.index.byId.get(before);
      if (prerequisite?.status === "open") reasons.push(`另需前置「${prerequisite.title}」（${before}）`);
    }
    if (task.startAt && !startReached(task, board.instant)) reasons.push(startTimeWaitingReason(task.startAt));
    result.push({
      id: next,
      title: task.title,
      unlocksOnCompletion,
      reasons: unlocksOnCompletion ? ["完成后可做"] : reasons,
    });
    for (const child of board.index.after.get(next) ?? []) pending.push(child);
  }
  return result;
}
