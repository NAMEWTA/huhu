import type { TaskDto } from "@huhu/contracts";
import { controlMotion } from "@huhu/ui";
import type { Edge, Node, NodeHandle } from "@xyflow/react";
import type { DependencyEdge } from "../shared/dependency-index.js";
import type { Layout } from "./graph-layout.js";
import { edgeKey, type lineage } from "./graph-scene.js";
import { t } from "./i18n.js";
import { taskFolderBadgeProps, type TaskFolderBadges } from "./TaskBadges.js";

type Badge = ReturnType<typeof taskFolderBadgeProps>;
interface GraphNodeData extends Record<string, unknown> {
  task: TaskDto;
  badge: Badge;
  state: "ready" | "wait" | "done";
  outside: boolean;
  pick?: { checked: boolean; toggle(): void };
  selected: boolean;
  dim: boolean;
  source: boolean;
  meta: string;
  label: string;
  onClick(): void;
}

export type TaskNode = Node<GraphNodeData, "task">;
export type DepEdge = Edge<{ d: string }, "dep">;
export interface GraphActions {
  open(id: string): void;
  pick(id: string): void;
  folder(id: string | null): void;
}
type Scene = { tasks: readonly TaskDto[]; outside: ReadonlySet<string>; edges: readonly DependencyEdge[] };
interface View {
  scene: Scene;
  layout: Layout | null;
  badges: TaskFolderBadges;
  highlight: string | null;
  chain: ReturnType<typeof lineage> | null;
  linking: boolean;
  source: string | null;
  eligible: ReadonlySet<string> | undefined;
  selected: ReadonlySet<string> | undefined;
}
function unchanged<T>(a: T[], b: T[]) {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

/** One disposable render cache per canvas, bounded by its current scene.
 * New projections never mutate previously returned React Flow objects.
 * Events route by ID through stable actions, never through stale task/permission snapshots.
 */
export function createGraphProjection(handles: NodeHandle[], actions: GraphActions) {
  let nodes: TaskNode[] = [];
  let edges: DepEdge[] = [];
  let byTask = new Map<string, TaskNode>();
  let byEdge = new Map<string, DepEdge>();
  return ({ scene, layout, badges, highlight, chain, linking, source, eligible, selected }: View) => {
    const nextNodes: TaskNode[] = [];
    const nextEdges: DepEdge[] = [];
    if (layout) {
      for (const task of scene.tasks) {
        const id = task.id;
        const at = layout.at.get(id);
        if (!at) continue;
        const outside = scene.outside.has(id);
        const state = task.status === "completed" ? "done" : task.readiness === "ready" ? "ready" : "wait";
        const meta = outside
          ? "外部依赖"
          : state === "done"
            ? t.graph.done
            : state === "wait"
              ? t.graph.waiting
              : t.graph.ready;
        const label = linking
          ? source
            ? t.graph.asAfter(task.title)
            : t.graph.asBefore(task.title)
          : t.openTask(task.title);
        const active = id === highlight;
        const dim = !!chain && !active && !chain.up.has(id) && !chain.down.has(id);
        const isSource = id === source;
        const checked = !outside && eligible?.has(id) ? selected?.has(id) === true : undefined;
        const badge = taskFolderBadgeProps(task, badges);
        const old = byTask.get(id);
        const d = old?.data;
        if (
          old &&
          d &&
          d.task === task &&
          d.state === state &&
          d.outside === outside &&
          d.dim === dim &&
          d.selected === active &&
          d.source === isSource &&
          d.meta === meta &&
          d.label === label &&
          d.pick?.checked === checked &&
          d.badge.folder === badge.folder &&
          d.badge.label === badge.label &&
          d.badge.onOpenFolder === badge.onOpenFolder &&
          old.width === layout.node.width &&
          old.height === layout.node.height &&
          old.position.x === at.x &&
          old.position.y === at.y
        ) {
          nextNodes.push(old);
          continue;
        }
        const pick =
          checked === undefined
            ? undefined
            : d?.pick?.checked === checked
              ? d.pick
              : { checked, toggle: d?.pick?.toggle ?? (() => actions.pick(id)) };
        nextNodes.push({
          id,
          type: "task",
          position: at,
          ...layout.node,
          handles,
          data: {
            task,
            badge,
            state,
            outside,
            ...(pick && { pick }),
            selected: active,
            dim,
            source: isSource,
            meta,
            label,
            onClick: d?.onClick ?? (() => actions.open(id)),
          },
        });
      }
      const side = (set: ReadonlySet<string>, id: string) => id === highlight || set.has(id);
      for (const edge of scene.edges) {
        const id = edgeKey(edge);
        const d = layout.paths.get(id);
        if (!d) continue;
        const [before, after] = edge;
        const lit =
          !!chain &&
          ((side(chain.up, before) && side(chain.up, after)) || (side(chain.down, before) && side(chain.down, after)));
        const className = `${controlMotion.opacity} ${lit ? "is-lit" : chain ? "is-dim" : ""}`.trim();
        const old = byEdge.get(id);
        nextEdges.push(
          old && old.source === before && old.target === after && old.className === className && old.data?.d === d
            ? old
            : { id, source: before, target: after, type: "dep", className, data: { d } },
        );
      }
    }
    if (!unchanged(nodes, nextNodes)) {
      nodes = nextNodes;
      byTask = new Map(nodes.map((node) => [node.id, node]));
    }
    if (!unchanged(edges, nextEdges)) {
      edges = nextEdges;
      byEdge = new Map(edges.map((edge) => [edge.id, edge]));
    }
    return { nodes, edges };
  };
}
