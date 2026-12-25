import type { TaskDto } from "@huhu/contracts";
import {
  Banner,
  Button,
  Segmented,
  VirtualRowGroups,
  type VirtualRowGroup,
  type VirtualRowGroupGeometry,
} from "@huhu/ui";
import { List, Network } from "lucide-react";
import { Component, lazy, Suspense, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { plainRail, railLayout, type RailRow } from "../shared/task-rail.js";
import type { DependencyIndex } from "../shared/dependency-index.js";
import { t } from "./i18n.js";
import type { TaskGraphViewProps } from "./TaskGraphView.js";
import { TaskRow, type RowContext } from "./TaskRows.js";

export type FolderView = "list" | "graph";

/** 文件夹页头的「列表 / 关系图」切换。 */
export function FolderViewSwitch({ value, onChange }: { value: FolderView; onChange(view: FolderView): void }) {
  return (
    <Segmented<FolderView>
      label={t.view.label}
      testId="task-folder-view"
      value={value}
      onChange={onChange}
      options={[
        { value: "list", label: t.view.list, icon: List },
        { value: "graph", label: t.view.graph, icon: Network },
      ]}
    />
  );
}

/** 轨道最多占几道：桌面 5，窄屏 3。更多就不画线，改引导到关系图（标题会被挤窄）。 */
export const MAX_LANES = { narrow: 3, wide: 5 } as const;

/** 未完成任务沿拓扑次序排好后的依赖轨道；道数超限、次序与依赖冲突或没有任务时为 null。 */
export function useRail(tasks: readonly TaskDto[], index: DependencyIndex<TaskDto>, lanes: number) {
  return useMemo(() => (tasks.length ? railLayout(tasks, index, lanes) : null), [tasks, index, lanes]);
}
type Rail = NonNullable<ReturnType<typeof useRail>>;

/** 一任务一测量组。轨道按同一窗口实测高度绘制，数据和选择在工作台持有。 */
export function RailList({
  tasks,
  rail,
  ctx,
}: {
  tasks: readonly TaskDto[];
  rail: Rail | null;
  ctx: RowContext;
  index: DependencyIndex<TaskDto>;
  lanes: number;
}) {
  const windowed = tasks.length > 80;
  const batches = useMemo<VirtualRowGroup<string>[]>(
    () => tasks.map((task, start) => ({ key: task.id, start, end: start + 1 })),
    [tasks],
  );
  const selectedIndex = tasks.findIndex(({ id }) => id === ctx.selectedId);
  const renderRail = (geometry: VirtualRowGroupGeometry) => {
    if (!rail?.routeCount || !geometry.totalHeight || !geometry.batch(tasks.length - 1)) return null;
    function row(index: number): RailRow {
      // getTotalSize has populated the same complete measurement cache used
      // to position the mounted task groups (estimates only for unseen rows).
      const { top, bottom } = geometry.batch(index)!;
      return { top, mid: (top + bottom) / 2, bottom, clear: 12 };
    }
    const paths = rail.drawRows(row, windowed ? geometry.mountedIndexes : undefined);
    return (
      <svg className="tasks-rail" width={rail.gutter} height={geometry.totalHeight} aria-hidden="true">
        {paths.map((path) => (
          <path key={path.key} d={path.d} className={path.live ? "is-live" : undefined} />
        ))}
      </svg>
    );
  };
  return (
    <div
      className={ctx.selection ? "tasks-rail-selection" : "tasks-rail-list"}
      data-testid={ctx.selection ? undefined : "task-rail-list"}
      data-rail={ctx.selection ? undefined : rail ? "lines" : "plain"}
      style={ctx.selection ? undefined : ({ "--gutter": `${rail?.gutter ?? plainRail.gutter}px` } as CSSProperties)}
    >
      <VirtualRowGroups
        batches={batches}
        selectedIndex={selectedIndex}
        pinnedKeys={ctx.removing}
        windowed={windowed}
        scrollSelector=".tasks-scroll"
        rowSelector=".tasks-row-wrap"
        headingSelector="h2"
        estimatedRowHeight={ctx.selection ? 58 : 64}
        groupClassName="tasks-rail-batch"
        containerClassName="tasks-rail-window"
        {...(!ctx.selection && rail?.routeCount ? { renderOverlay: renderRail } : {})}
        renderBatch={({ start }) => {
          const task = tasks[start]!;
          return (
            <TaskRow
              key={task.id}
              task={task}
              ctx={ctx}
              position={start + 1}
              setSize={tasks.length}
              {...(ctx.selection ? {} : { railX: rail?.x(task) ?? plainRail.x })}
            />
          );
        }}
      />
    </div>
  );
}

/** 轨道过密时放在列表前的入口。 */
export function RailNote({ onGraph }: { onGraph(): void }) {
  return (
    <div className="tasks-rail-note" data-testid="task-rail-note">
      <span>{t.rail.dense}</span>
      <Button variant="ghost" controlSize="compact" data-testid="task-rail-to-graph" onClick={onGraph}>
        {t.rail.toGraph}
      </Button>
    </div>
  );
}

// @xyflow/react 与 elkjs 只在打开关系图时才下载：这里是唯一引用 TaskGraphView 的地方，而且是动态 import。
class GraphResourceError extends Error {}

const GraphView = lazy(() =>
  import("./TaskGraphView.js").catch((cause: unknown) => {
    throw new GraphResourceError(t.graph.loadFailed, { cause });
  }),
);

class GraphBoundary extends Component<{ children: ReactNode; onRetry(): void }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override render() {
    const error = this.state.error;
    if (!error) return this.props.children;
    const resourceFailed = error instanceof GraphResourceError;
    return (
      <div
        className="tasks-graph-loading"
        data-testid="task-graph-failed"
        data-failure={resourceFailed ? "resource" : "component"}
      >
        <Banner tone="danger">{resourceFailed ? t.graph.loadFailed : t.graph.renderFailed}</Banner>
        <Button onClick={resourceFailed ? () => window.location.reload() : this.props.onRetry}>
          {resourceFailed ? t.graph.reloadWorkbench : t.retry}
        </Button>
      </div>
    );
  }
}

export function GraphBody(props: TaskGraphViewProps) {
  const [attempt, setAttempt] = useState(0);
  return (
    <GraphBoundary key={attempt} onRetry={() => setAttempt((value) => value + 1)}>
      <Suspense
        fallback={
          <div className="tasks-graph-loading" role="status" data-testid="task-graph-loading">
            {t.graph.loading}
          </div>
        }
      >
        <GraphView {...props} />
      </Suspense>
    </GraphBoundary>
  );
}
