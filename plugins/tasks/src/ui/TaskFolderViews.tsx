import type { TaskDto } from "@huhu/contracts";
import { Banner, Button, Segmented, SortableControls, SortableList } from "@huhu/ui";
import { List, Network } from "lucide-react";
import { Component, lazy, Suspense, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { plainRail, railLayout } from "../shared/task-rail.js";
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

/** 左侧是轨道（实心圆点=可做、虚线=等待，线连到后续），每行固定 64px 与轨道对齐。无轨道时只留一道空的左边距。 */
export function RailList({ tasks, rail, ctx }: { tasks: readonly TaskDto[]; rail: Rail | null; ctx: RowContext }) {
  if (ctx.selection) return tasks.map((task) => <TaskRow key={task.id} task={task} ctx={ctx} showPath={false} />);
  const layout = rail ?? { ...plainRail, x: () => plainRail.x, paths: [], height: 0 };
  return (
    <div className="tasks-rail-list" data-testid="task-rail-list" data-rail={rail ? "lines" : "plain"} style={{ "--gutter": `${layout.gutter}px` } as CSSProperties}>
      {rail ? (
        <svg className="tasks-rail" width={rail.gutter} height={rail.height} aria-hidden="true">
          {rail.paths.map((path) => (
            <path key={path.key} d={path.d} className={path.live ? "is-live" : undefined} />
          ))}
        </svg>
      ) : null}
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} ctx={ctx} showPath={false} railX={layout.x(task)} />
      ))}
    </div>
  );
}

export function ManualTaskList({ tasks, ctx, onReorder }: { tasks: readonly TaskDto[]; ctx: RowContext; onReorder(ids: readonly string[], id: string): void }) {
  return (
    <SortableList
      as="div"
      aria-label="夹内手工顺序"
      items={tasks}
      getId={(task) => task.id}
      getLabel={(task) => task.title}
      disabled={ctx.readOnly}
      itemClassName="tasks-manual-row"
      onReorder={(ids, move) => onReorder(ids, move.id)}
      renderItem={(task, controls) => (
        <>
          <TaskRow task={task} ctx={ctx} showPath={false} />
          <SortableControls controls={controls} label={task.title} />
        </>
      )}
    />
  );
}

/** 轨道过密时放在列表前的入口。 */
export function RailNote({ onGraph }: { onGraph(): void }) {
  return (
    <div className="tasks-rail-note" data-testid="task-rail-note">
      <span>{t.rail.dense}</span>
      <Button variant="ghost" className="tasks-text-button" data-testid="task-rail-to-graph" onClick={onGraph}>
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
      <div className="tasks-graph-loading" data-testid="task-graph-failed" data-failure={resourceFailed ? "resource" : "component"}>
        <Banner tone="danger">{resourceFailed ? t.graph.loadFailed : t.graph.renderFailed}</Banner>
        <Button onClick={resourceFailed ? () => window.location.reload() : this.props.onRetry}>{resourceFailed ? t.graph.reloadWorkbench : t.retry}</Button>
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
