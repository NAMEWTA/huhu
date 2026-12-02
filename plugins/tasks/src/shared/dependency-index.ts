import type { TaskStatus } from "@huhu/contracts";

export type DependencyEdge = [beforeId: string, afterId: string];

export interface TaskGraphNode {
  id: string;
  title: string;
  status: TaskStatus;
  completedAt?: string | null;
  due: string | null;
  startAt: string | null;
  folderId: string | null;
  order: number;
  prerequisiteIds: readonly string[];
  problem?: string;
}

export function indexDependencies<T extends TaskGraphNode>(tasks: readonly T[]) {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const before = new Map<string, string[]>();
  const after = new Map<string, string[]>();
  const edges: DependencyEdge[] = [];
  for (const task of byId.values()) {
    const ids = [...new Set(task.prerequisiteIds)].sort();
    before.set(task.id, ids);
    for (const id of ids) {
      if (!byId.has(id)) continue;
      const next = after.get(id) ?? [];
      next.push(task.id);
      after.set(id, next);
      edges.push([id, task.id]);
    }
  }
  for (const ids of after.values()) ids.sort();
  return { byId, before, after, edges };
}
export type DependencyIndex<T extends TaskGraphNode = TaskGraphNode> = ReturnType<typeof indexDependencies<T>>;

// NextTodo crates/core/src/dag.rs (6d9f9316): breadth-first path from the new edge's target to its source.
export function wouldCreateCycle(index: DependencyIndex, beforeId: string, afterId: string): string[] | undefined {
  const queue = [afterId];
  const from = new Map<string, string | null>([[afterId, null]]);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]!;
    if (id === beforeId) {
      const path = [id];
      for (let parent = from.get(id); parent != null; parent = from.get(parent)) path.push(parent);
      return [beforeId, ...path.reverse()];
    }
    for (const next of index.after.get(id) ?? []) {
      if (from.has(next)) continue;
      from.set(next, id);
      queue.push(next);
    }
  }
}

export function findCycle(index: DependencyIndex): string[] | undefined {
  const visited = new Set<string>();
  const active = new Map<string, number>();
  for (const id of index.byId.keys()) {
    if (visited.has(id)) continue;
    const stack = [{ id, cursor: 0 }];
    active.set(id, 0);
    while (stack.length) {
      const current = stack.at(-1)!;
      const next = index.after.get(current.id)?.[current.cursor++];
      if (next === undefined) {
        visited.add(current.id);
        active.delete(current.id);
        stack.pop();
      } else if (active.has(next)) {
        return [...stack.slice(active.get(next)!).map((frame) => frame.id), next];
      } else if (!visited.has(next)) {
        active.set(next, stack.length);
        stack.push({ id: next, cursor: 0 });
      }
    }
  }
}

export function topologicalIds(index: DependencyIndex): string[] {
  const remaining = new Map<string, number>();
  const ordered: string[] = [];
  for (const [id, ids] of index.before) {
    const n = ids.filter((before) => index.byId.has(before)).length;
    if (n) remaining.set(id, n);
    else ordered.push(id);
  }
  for (let i = 0; i < ordered.length; i++) {
    for (const id of index.after.get(ordered[i]!) ?? []) {
      const n = remaining.get(id)! - 1;
      remaining.set(id, n);
      if (n === 0) ordered.push(id);
    }
  }
  return ordered;
}
