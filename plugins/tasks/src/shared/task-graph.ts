import { compareTaskOrder } from "./folders.js";
import type { DependencyEdge, DependencyIndex, TaskGraphNode } from "./dependency-index.js";

/** NextTodo board.ts order: traverse unfinished outside ancestors, then run Kahn with branch priority. */
export function topologicalFolderTasks<T extends TaskGraphNode>(index: DependencyIndex<T>, members: readonly T[]): T[] {
  const open = members.filter((task) => task.status === "open");
  const completed = members
    .filter((task) => task.status === "completed")
    .sort((a, b) => Date.parse(b.completedAt ?? "") - Date.parse(a.completedAt ?? "") || a.id.localeCompare(b.id));
  const byId = new Map(open.map((task) => [task.id, task]));
  const relevant = new Set<string>();
  const pending = [...byId.keys()];
  while (pending.length) {
    const id = pending.pop()!;
    if (relevant.has(id)) continue;
    relevant.add(id);
    for (const parent of index.before.get(id) ?? []) {
      if (byId.has(parent) || index.byId.get(parent)?.status === "open") pending.push(parent);
    }
  }
  const counts = new Map<string, number>();
  const free: string[] = [];
  for (const id of relevant) {
    const n = (index.before.get(id) ?? []).filter((parent) => relevant.has(parent)).length;
    counts.set(id, n);
    if (!n) free.push(id);
  }
  const release = (id: string) => {
    for (const child of index.after.get(id) ?? []) {
      if (!counts.has(child)) continue;
      const n = counts.get(child)! - 1;
      counts.set(child, n);
      if (n === 0) free.push(child);
    }
  };
  const branches: T[][] = [[]];
  const result: T[] = [];
  const emitted = new Set<string>();
  for (;;) {
    const branch = branches.at(-1)!;
    while (free.length) {
      const id = free.pop()!;
      const task = byId.get(id);
      if (task) branch.push(task);
      else release(id);
    }
    branch.sort((a, b) => compareTaskOrder(b, a));
    while (branches.length > 1 && !branches.at(-1)!.length) branches.pop();
    const next = branches.at(-1)!.pop();
    if (!next) break;
    emitted.add(next.id);
    result.push(next);
    branches.push([]);
    release(next.id);
  }
  // Externally corrupted cycles are still visible and keep a stable display order.
  return [...result, ...open.filter(({ id }) => !emitted.has(id)).sort(compareTaskOrder), ...completed];
}

/** Leaves out A → C when A → B → C is there too. Dependencies have no cycles. */
export function transitiveReduction(edges: readonly DependencyEdge[]): DependencyEdge[] {
  const out = new Map<string, DependencyEdge[]>();
  const waiting = new Map<string, number>();
  for (const e of edges) {
    const list = out.get(e[0]);
    if (list) list.push(e);
    else out.set(e[0], [e]);
    waiting.set(e[0], waiting.get(e[0]) ?? 0);
    waiting.set(e[1], (waiting.get(e[1]) ?? 0) + 1);
  }
  // Each task's place in a topological order (Kahn's algorithm).
  const rank = new Map<string, number>();
  const ready = [...waiting].filter(([, n]) => n === 0).map(([id]) => id);
  while (ready.length) {
    const id = ready.pop()!;
    rank.set(id, rank.size);
    for (const [, b] of out.get(id) ?? []) {
      waiting.set(b, waiting.get(b)! - 1);
      if (waiting.get(b) === 0) ready.push(b);
    }
  }
  if (rank.size !== waiting.size) return [...edges];
  // Going through a task's successors in that order, one that an earlier one leads to is implied.
  // Nothing past the last successor can be one, so the walks stop there.
  const redundant = new Set<DependencyEdge>();
  for (const list of out.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((x, y) => rank.get(x[1])! - rank.get(y[1])!);
    const last = rank.get(sorted.at(-1)![1])!;
    const reached = new Set<string>();
    for (const e of sorted) {
      if (reached.has(e[1])) {
        redundant.add(e);
        continue;
      }
      const stack = [e[1]];
      while (stack.length) {
        for (const [, b] of out.get(stack.pop()!) ?? []) {
          if (rank.get(b)! <= last && !reached.has(b)) {
            reached.add(b);
            stack.push(b);
          }
        }
      }
    }
  }
  return edges.filter((e) => !redundant.has(e));
}

export function edgesAmong(index: DependencyIndex, ids: ReadonlySet<string>): DependencyEdge[] {
  return transitiveReduction(index.edges.filter(([before, after]) => ids.has(before) && ids.has(after)));
}

/** NextTodo graph.ts scene: shown tasks in the selected folders plus direct connections elsewhere. */
export function buildGraphScene<T extends TaskGraphNode>(
  index: DependencyIndex<T>,
  folderIds: ReadonlySet<string | null>,
  includeCompleted = false,
): { tasks: T[]; outside: Set<string>; edges: DependencyEdge[] } {
  const visible = (task: T) => includeCompleted || task.status === "open";
  const members = [...index.byId.values()].filter((task) => folderIds.has(task.folderId) && visible(task));
  const own = topologicalFolderTasks(index, members);
  const ids = new Set(own.map(({ id }) => id));
  const outside = new Map<string, T>();
  for (const task of own) {
    for (const id of [...(index.before.get(task.id) ?? []), ...(index.after.get(task.id) ?? [])]) {
      const neighbor = index.byId.get(id);
      if (!ids.has(id) && neighbor && visible(neighbor)) outside.set(id, neighbor);
    }
  }
  const edges = index.edges.filter(
    ([before, after]) =>
      (ids.has(before) && (ids.has(after) || outside.has(after))) || (outside.has(before) && ids.has(after)),
  );
  return { tasks: [...own, ...outside.values()], outside: new Set(outside.keys()), edges: transitiveReduction(edges) };
}
