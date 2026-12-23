import type { TaskDto } from "@huhu/contracts";
import { Banner, Button, Segmented } from "@huhu/ui";
import { List, Network } from "lucide-react";
import {
  Component,
  lazy,
  Suspense,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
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

/** 标签折行后按实际行高绘制，轨道仍经过各行的完成圆圈。 */
export function RailList({
  tasks,
  rail,
  ctx,
  index,
  lanes,
}: {
  tasks: readonly TaskDto[];
  rail: Rail | null;
  ctx: RowContext;
  index: DependencyIndex<TaskDto>;
  lanes: number;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<number[]>([]);
  const hasTracks = Boolean(rail?.paths.length) && !ctx.selection;
  useLayoutEffect(() => {
    if (!hasTracks || !list.current) return;
    const rows = [...list.current.children].filter(
      (element): element is HTMLElement =>
        element instanceof HTMLElement && element.classList.contains("tasks-row-wrap"),
    );
    function measure() {
      const measured = rows.map((row) => row.offsetHeight || 64);
      setHeights((previous) =>
        previous.length === measured.length && previous.every((height, i) => height === measured[i])
          ? previous
          : measured,
      );
    }
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    for (const row of rows) observer.observe(row);
    return () => observer.disconnect();
  }, [hasTracks, tasks]);
  const measuredRail = useMemo(() => {
    if (!hasTracks || heights.length !== tasks.length || heights.every((height) => height === 64)) return rail;
    let top = 0;
    const rows = heights.map((height): RailRow => {
      const row = { top, mid: top + height / 2, bottom: top + height, clear: 12 };
      top = row.bottom;
      return row;
    });
    return railLayout(tasks, index, lanes, (i) => rows[i]!) ?? rail;
  }, [hasTracks, heights, index, lanes, rail, tasks]);
  if (ctx.selection) return tasks.map((task) => <TaskRow key={task.id} task={task} ctx={ctx} />);
  const layout = measuredRail ?? { ...plainRail, x: () => plainRail.x, paths: [], height: 0 };
  return (
    <div
      ref={list}
      className="tasks-rail-list"
      data-testid="task-rail-list"
      data-rail={rail ? "lines" : "plain"}
      style={{ "--gutter": `${layout.gutter}px` } as CSSProperties}
    >
      {layout.paths.length > 0 ? (
        <svg className="tasks-rail" width={layout.gutter} height={layout.height} aria-hidden="true">
          {layout.paths.map((path) => (
            <path key={path.key} d={path.d} className={path.live ? "is-live" : undefined} />
          ))}
        </svg>
      ) : null}
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} ctx={ctx} railX={layout.x(task)} />
      ))}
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
