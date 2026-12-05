import type { TaskDto } from "@huhu/contracts";
import type { DependencyEdge, DependencyIndex } from "../shared/dependency-index.js";
import { buildGraphScene } from "../shared/task-graph.js";

/** 关系图用到的纯函数。不引入 @xyflow/react 与 elkjs：这两个只在打开关系图后才加载。 */
export interface Size {
  width: number;
  height: number;
}

export const NODE_HEIGHT = 60;
export const edgeKey = ([before, after]: DependencyEdge) => `${before}>${after}`;

/** 范围内的任务以及紧邻的外部任务。显式依赖仍保留在索引中。 */
export function sceneOf(index: DependencyIndex<TaskDto>, folder: string | null | ReadonlySet<string | null>, includeCompleted: boolean) {
  const folderIds = typeof folder === "string" || folder === null ? new Set([folder]) : folder;
  return buildGraphScene(index, folderIds, includeCompleted);
}

/** id 之前的全部前置与之后的全部后续（直接或间接）。 */
export function lineage(edges: readonly DependencyEdge[], id: string): { up: Set<string>; down: Set<string> } {
  const walk = (from: 0 | 1) => {
    const next = new Map<string, string[]>();
    for (const edge of edges) next.set(edge[from], [...(next.get(edge[from]) ?? []), edge[1 - from]!]);
    const found = new Set<string>();
    const stack = [id];
    while (stack.length) {
      for (const member of next.get(stack.pop()!) ?? []) {
        if (!found.has(member)) {
          found.add(member);
          stack.push(member);
        }
      }
    }
    return found;
  };
  return { up: walk(1), down: walk(0) };
}

/** 同一层里并排最多的节点数，决定竖排时节点可以多宽。 */
export function widest(ids: readonly string[], edges: readonly DependencyEdge[]): number {
  const after = new Map<string, string[]>();
  const incoming = new Map(ids.map((id) => [id, 0]));
  for (const [a, b] of edges) {
    const links = after.get(a) ?? [];
    links.push(b);
    after.set(a, links);
    incoming.set(b, (incoming.get(b) ?? 0) + 1);
  }
  const queue = ids.filter((id) => incoming.get(id) === 0);
  const levels = new Map<string, number>();
  const counts = new Map<number, number>();
  let width = 1;
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]!;
    const level = levels.get(id) ?? 0;
    const count = (counts.get(level) ?? 0) + 1;
    counts.set(level, count);
    width = Math.max(width, count);
    for (const next of after.get(id) ?? []) {
      levels.set(next, Math.max(level + 1, levels.get(next) ?? 0));
      const remaining = incoming.get(next)! - 1;
      incoming.set(next, remaining);
      if (remaining === 0) queue.push(next);
    }
  }
  // ELK can lay out cycles. Use a conservative width for nodes the topological pass couldn't place.
  return Math.max(width, ids.length - queue.length);
}

/** 横排每个节点 184 宽；竖排按一层最多的节点数和容器宽度收窄到 104–146。 */
export function nodeSize(across: boolean, perLayer: number, containerWidth: number): Size {
  if (across) return { width: 184, height: NODE_HEIGHT };
  return { width: Math.floor(Math.max(104, Math.min(146, (containerWidth - 48 - (perLayer - 1) * 12) / perLayer))), height: NODE_HEIGHT };
}
