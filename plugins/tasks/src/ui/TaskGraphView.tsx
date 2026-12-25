import { ContentButton } from "@huhu/ui/controls";
// 文件夹的关系图：ELK worker 排列节点和连线，React Flow 负责平移缩放。
// 选节点高亮经过它的整条链并打开同一个详情；「连线」依次选前置与后续；点线或用键盘面板删除前先确认。
// 本文件、graph-layout.ts 和 task-graph.css 是 @xyflow/react 与 elkjs 唯一的入口，只经 React.lazy 在打开关系图时加载。
import type { TaskDto } from "@huhu/contracts";
import {
  Disclosure,
  Banner,
  Button,
  Dialog,
  IconButton,
  MOTION_TOKENS,
  Select,
  SelectionCheckbox,
  controlMotion,
  useCrossfadePaneActive,
  useMotionPolicy,
} from "@huhu/ui";
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeProps,
  type NodeHandle,
  type NodeProps,
  type Viewport,
} from "@xyflow/react";
import { Check, CheckCheck, GitBranch, X } from "lucide-react";
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { wouldCreateCycle, type DependencyEdge, type DependencyIndex } from "../shared/dependency-index.js";
import { buildGraphScene } from "../shared/task-graph.js";
import { useDependencyEdit } from "./dependency-edit.js";
import { layout, type Layout } from "./graph-layout.js";
import { edgeKey, lineage, nodeSize, widest, type Size } from "./graph-scene.js";
import { createGraphProjection, type DepEdge, type GraphActions, type TaskNode } from "./task-graph-projection.js";
import { t } from "./i18n.js";
import { isOpenSelect } from "./task-keys.js";
import { folderBadgeLabels, TaskFolderBadge, type FoldersById } from "./TaskBadges.js";
import type { TaskSelection } from "./TaskOrganization.js";
import "./task-graph.css";

/** 首屏最多缩小到这个倍数以显示全部，标题仍可读。 */
const MIN_START_ZOOM = 0.8;
const MIN_ZOOM = 0.35;
function frameGraph(width: number, height: number, graph: Size, minZoom: number): Viewport {
  const zoom = Math.max(minZoom, Math.min(1, width / graph.width, height / graph.height));
  return { x: 0, y: 0, zoom };
}

export interface TaskGraphViewProps {
  folderIds: ReadonlySet<string | null>;
  index: DependencyIndex<TaskDto>;
  foldersById: FoldersById;
  onOpenFolder(id: string | null): void;
  includeCompleted: boolean;
  onToggleCompleted(): void;
  selection?: TaskSelection | undefined;
  selectedId: string | null;
  surfaceActive: boolean;
  /** 横排（桌面与 ≥680 的容器）或竖排（更窄）。 */
  across: boolean;
  writable: boolean;
  onOpen(task: TaskDto): void;
  /** 关系写入后（成功或失败）重读任务，让图、列表和详情回到同一份数据。 */
  onChanged(): void | Promise<void>;
}

const handles: NodeHandle[] = [
  { type: "target", position: Position.Top, x: 0, y: 0 },
  { type: "source", position: Position.Bottom, x: 0, y: 0 },
];
const nodeTypes = { task: memo(TaskNodeView) };
const edgeTypes = { dep: memo(DepEdgeView) };

/** Nodes outlive transient UI states; only delegate into the last committed canvas. */
function useCommittedActions(open: GraphActions["open"], pick: GraphActions["pick"], folder: GraphActions["folder"]) {
  const current = useRef<GraphActions | null>(null);
  useLayoutEffect(() => {
    current.current = { open, pick, folder };
    return () => {
      current.current = null;
    };
  }, [open, pick, folder]);
  return useMemo<GraphActions>(
    () => ({
      open: (id) => current.current?.open(id),
      pick: (id) => current.current?.pick(id),
      folder: (id) => current.current?.folder(id),
    }),
    [],
  );
}

export default function TaskGraphView(props: TaskGraphViewProps) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}

function Canvas({
  folderIds,
  index,
  foldersById,
  onOpenFolder,
  includeCompleted,
  onToggleCompleted,
  selection,
  selectedId,
  surfaceActive,
  across,
  writable,
  onOpen,
  onChanged,
}: TaskGraphViewProps) {
  const flow = useReactFlow();
  const active = useCrossfadePaneActive();
  const { reduced } = useMotionPolicy();
  const wrap = useRef<HTMLDivElement>(null);
  const placedAcross = useRef<boolean | null>(null);
  const pan = useRef<{ target: Viewport; endsAt: number } | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const unlinkRequest = useRef<symbol | null>(null);
  const [connect, setConnect] = useState<{ from: string | null } | null>(null);
  const [notice, setNotice] = useState("");
  const [unlinking, setUnlinking] = useState<{
    id: symbol;
    beforeId: string;
    afterId: string;
    expectedGraphVersion: string;
    beforeTitle: string;
    afterTitle: string;
    open: boolean;
  } | null>(null);
  const [layoutAttempt, setLayoutAttempt] = useState(0);
  const [latestLayout, setLatestLayout] = useState<{ across: boolean; graph: Layout } | null>(null);
  const laid = latestLayout?.across === across ? latestLayout.graph : null;
  const [layoutError, setLayoutError] = useState("");
  const edits = useDependencyEdit(onChanged);

  const scene = useMemo(
    () => buildGraphScene(index, folderIds, includeCompleted),
    [index, folderIds, includeCompleted],
  );
  const labels = useMemo(() => folderBadgeLabels(scene.tasks, foldersById), [scene, foldersById]);
  const sceneById = useMemo(() => new Map(scene.tasks.map((task) => [task.id, task])), [scene]);
  const inScene = (id: string | null): id is string => id !== null && sceneById.has(id);
  // 选择节点不改变布局输入。只在场景或排布方向变化时重新排序和统计层宽。
  const topology = useMemo(() => {
    const ids = scene.tasks.map((task) => task.id).sort();
    const sorted = [...scene.edges].sort((a, b) => (edgeKey(a) < edgeKey(b) ? -1 : 1));
    return { ids, sorted, perLayer: across ? 1 : widest(ids, sorted) };
  }, [scene, across]);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = wrap.current;
    if (!element || !active || !surfaceActive) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, surfaceActive, scene.tasks.length]);
  const nodeWidth = !width ? 0 : across ? 150 : Math.min(116, nodeSize(false, topology.perLayer, width).width);
  const shape = useMemo(
    () => JSON.stringify([topology.ids, topology.sorted, { width: nodeWidth, height: 64 }, across]),
    [topology, nodeWidth, across],
  );
  useEffect(() => {
    const controller = new AbortController();
    const [list, links, size, wide] = JSON.parse(shape) as [string[], DependencyEdge[], Size, boolean];
    if (!size.width || list.length === 0) return;
    setLayoutError("");
    void layout(list, links, size, wide, controller.signal).then(
      (next) => {
        if (controller.signal.aborted) return;
        setLatestLayout({ across: wide, graph: next });
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) setLayoutError(cause instanceof Error ? cause.message : String(cause));
      },
    );
    return () => controller.abort();
  }, [shape, layoutAttempt]);

  const linking = writable && connect !== null;
  useEffect(() => {
    if (!writable) setConnect(null);
  }, [writable]);

  useLayoutEffect(() => {
    const element = wrap.current;
    if (
      !active ||
      !surfaceActive ||
      !laid ||
      placedAcross.current === across ||
      !element?.clientWidth ||
      !element.clientHeight
    )
      return;
    placedAcross.current = across;
    pan.current = null;
    void flow.setViewport(frameGraph(element.clientWidth, element.clientHeight, laid, MIN_START_ZOOM), { duration: 0 });
  }, [active, surfaceActive, across, laid, flow, width]);

  // 详情挤窄画布后，连线需要看到前置和后续。图或画布尺寸变化时重新取景，点选前置不会重置平移。
  useLayoutEffect(() => {
    const element = wrap.current;
    if (!active || !surfaceActive || !linking || !laid || !element) return;
    let width = 0;
    let height = 0;
    const fit = () => {
      if (width === element.clientWidth && height === element.clientHeight) return;
      width = element.clientWidth;
      height = element.clientHeight;
      if (!width || !height) return;
      pan.current = null;
      void flow.setViewport(frameGraph(width, height, laid, MIN_ZOOM), { duration: 0 });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, surfaceActive, linking, laid, flow]);

  // 浏览详情时，选中的节点不在视野里就平移过去，缩放不变。
  useLayoutEffect(() => {
    if (!active || !surfaceActive || linking) return;
    const finishing = reduced && pan.current && performance.now() < pan.current.endsAt ? pan.current.target : null;
    if (reduced) pan.current = null;
    const at = selectedId ? laid?.at.get(selectedId) : undefined;
    const element = wrap.current;
    if (!at || !laid || !element) return;
    let width = 0;
    let height = 0;
    const reveal = () => {
      if (width === element.clientWidth && height === element.clientHeight) return;
      width = element.clientWidth;
      height = element.clientHeight;
      if (!width || !height) return;
      const { x, y, zoom } = flow.getViewport();
      const [left, top] = [at.x * zoom + x, at.y * zoom + y];
      if (left >= 0 && top >= 0 && left + laid.node.width * zoom <= width && top + laid.node.height * zoom <= height)
        return;
      const target = {
        x: width / 2 - (at.x + laid.node.width / 2) * zoom,
        y: height / 2 - (at.y + laid.node.height / 2) * zoom,
        zoom,
      };
      const movement = reduced ? null : { target, endsAt: performance.now() + MOTION_TOKENS.move };
      pan.current = movement;
      void flow.setViewport(target, { duration: reduced ? MOTION_TOKENS.instant : MOTION_TOKENS.move }).then(() => {
        if (pan.current === movement) pan.current = null;
      });
    };
    if (finishing) {
      width = element.clientWidth;
      height = element.clientHeight;
      void flow.setViewport(finishing, { duration: 0 });
    } else reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(element);
    return () => observer.disconnect();
  }, [selectedId, laid, flow, reduced, linking, active, surfaceActive]);

  // Native popups and text editing can consume Esc before the canvas cancels connection mode.
  useLayoutEffect(() => {
    if (!active || !surfaceActive || !linking) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      const canvas = wrap.current;
      if (
        !canvas ||
        canvas.closest("[hidden], [inert], [aria-hidden='true']") ||
        canvas.ownerDocument.querySelector("dialog[open], [role='dialog'][aria-modal='true']")
      )
        return;
      const target = event.target;
      if (target instanceof Element) {
        if (target !== document.body && !target.closest(".tasks-module")) return;
        if (target.closest("dialog, [role='dialog'], input, textarea, [contenteditable='true']")) return;
        if (isOpenSelect(target)) return;
      }
      event.preventDefault();
      event.stopPropagation();
      setConnect(null);
      setNotice("");
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [active, surfaceActive, linking]);

  const title = (id: string) => index.byId.get(id)?.title ?? id;
  const hl = inScene(selectedId) ? selectedId : null;
  const chain = useMemo(() => (hl ? lineage(scene.edges, hl) : null), [scene, hl]);
  const source = linking && connect?.from && inScene(connect.from) ? connect.from : null;

  async function link(beforeId: string, afterId: string) {
    setNotice("");
    edits.clear();
    const [before, after] = [index.byId.get(beforeId), index.byId.get(afterId)];
    if (!before || !after) return;
    if (!writable) return setNotice(t.graph.readOnly);
    if (beforeId === afterId) return setNotice(t.graph.selfLoop(before.title));
    if (before.readOnly || after.readOnly) return setNotice(t.graph.readOnly);
    if (index.before.get(afterId)?.includes(beforeId)) return setNotice(t.graph.exists);
    // 成环时列出路径，原图不变，不发请求。
    const cycle = wouldCreateCycle(index, beforeId, afterId);
    if (cycle) return setNotice(t.graph.cycle(cycle.map(title).join(" → ")));
    await edits.run("add", beforeId, afterId, before.graphVersion);
  }
  function requestUnlink(beforeId: string, afterId: string) {
    if (edits.isBusy() || unlinkRequest.current !== null) return;
    setNotice("");
    edits.clear();
    const before = index.byId.get(beforeId);
    const after = index.byId.get(afterId);
    if (!writable || !before || !after || after.readOnly) return setNotice(t.graph.readOnly);
    const id = Symbol();
    unlinkRequest.current = id;
    setUnlinking({
      id,
      beforeId,
      afterId,
      expectedGraphVersion: before.graphVersion,
      beforeTitle: before.title,
      afterTitle: after.title,
      open: true,
    });
  }
  const closeUnlink = (id: symbol) =>
    setUnlinking((current) => (current?.id === id ? { ...current, open: false } : current));
  function cancelUnlink() {
    if (unlinking?.open && !edits.isBusy()) closeUnlink(unlinking.id);
  }
  async function confirmUnlink() {
    if (!unlinking?.open || edits.isBusy()) return;
    const { id, beforeId, afterId, expectedGraphVersion } = unlinking;
    const removed = await edits.run("remove", beforeId, afterId, expectedGraphVersion);
    if (!removed && unlinkRequest.current === id) setNotice(t.graph.confirmAgain);
    closeUnlink(id);
  }
  const tap = (task: TaskDto) => {
    if (!linking) return onOpen(task);
    if (!source) return setConnect({ from: task.id });
    // Keep the selected prerequisite so the user can still choose a different target.
    if (source === task.id) {
      setNotice(t.graph.selfLoop(task.title));
      return;
    }
    void link(source, task.id);
    setConnect({ from: null });
  };
  const toggleConnect = () => {
    setNotice("");
    setConnect(connect ? null : { from: null });
  };

  const actions = useCommittedActions(
    (id) => {
      const task = sceneById.get(id);
      if (task) tap(task);
    },
    (id) => {
      const task = sceneById.get(id);
      if (task && !scene.outside.has(id) && selection?.eligible.has(id)) selection.toggle(task);
    },
    onOpenFolder,
  );
  const project = useMemo(() => createGraphProjection(handles, actions), [actions]);
  const badges = useMemo(() => ({ foldersById, labels, onOpenFolder: actions.folder }), [foldersById, labels, actions]);
  const { eligible, selected: checked } = selection ?? {};
  const { nodes, edges } = useMemo(
    () => project({ scene, layout: laid, badges, highlight: hl, chain, linking, source, eligible, selected: checked }),
    [project, scene, laid, badges, hl, chain, linking, source, eligible, checked],
  );

  const from = source ? index.byId.get(source) : undefined;
  const selected = hl ? index.byId.get(hl) : undefined;
  return (
    <div
      className="tasks-graph"
      data-testid="task-graph"
      data-reduced-motion={reduced ? "" : undefined}
      data-direction={across ? "across" : "down"}
      role="group"
      aria-label={t.graph.label}
      onKeyDown={(event) => {
        // 节点、连线和工具使用原生空格激活。空白画布仍交给 React Flow 平移。
        if (
          event.key === " " &&
          event.target instanceof Element &&
          event.target.closest("button, summary, input, select, textarea, [contenteditable]")
        )
          event.stopPropagation();
      }}
    >
      <div className="tasks-graph-tools">
        {writable ? (
          <Button
            variant="ghost"
            icon={linking ? Check : GitBranch}
            controlSize="compact"
            aria-pressed={linking}
            data-testid="graph-connect-toggle"
            onClick={toggleConnect}
          >
            {connect ? t.graph.endConnect : t.graph.connect}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          icon={CheckCheck}
          controlSize="compact"
          aria-pressed={includeCompleted}
          data-testid="graph-done-toggle"
          onClick={onToggleCompleted}
        >
          {includeCompleted ? "隐藏已完成" : t.graph.showDone}
        </Button>
      </div>
      {notice ? (
        <Banner tone="danger" data-testid="graph-notice">
          {notice}
        </Banner>
      ) : null}
      {edits.error ? (
        <Banner tone="danger" data-testid="graph-error">
          {edits.error}
        </Banner>
      ) : null}
      {layoutError ? (
        <div className="tasks-graph-loading" data-testid="graph-layout-error">
          <Banner tone="danger">
            {t.graph.layoutFailed}：{layoutError}
          </Banner>
          <Button onClick={() => setLayoutAttempt((attempt) => attempt + 1)}>{t.retry}</Button>
        </div>
      ) : null}
      {linking ? (
        <p className="tasks-graph-banner" role="status" data-testid="graph-connect-banner">
          {from ? t.graph.pickAfter(from.title) : t.graph.pickBefore}
        </p>
      ) : null}
      <div
        className="tasks-graph-wrap"
        ref={wrap}
        hidden={scene.tasks.length === 0}
        style={laid ? ({ "--tasks-graph-height": `${laid.height}px` } as CSSProperties) : undefined}
      >
        {scene.tasks.length > 0 && !laid && !layoutError ? (
          <p className="tasks-graph-banner" role="status">
            {t.graph.loading}
          </p>
        ) : null}
        {scene.tasks.length > 0 ? (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onEdgeClick={(_, edge) => requestUnlink(edge.source, edge.target)}
            onMoveStart={(event) => {
              if (event) pan.current = null;
            }}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={false}
            panOnScroll
            minZoom={MIN_ZOOM}
            maxZoom={2.5}
            proOptions={{ hideAttribution: true }}
          >
            {/* React Flow 以直径接收 size，原型渐变里的 0.8px 是半径。 */}
            <Background variant={BackgroundVariant.Dots} gap={15} size={1.6} color="var(--line-strong)" />
          </ReactFlow>
        ) : null}
      </div>
      {scene.tasks.length === 0 ? (
        <p className="tasks-empty" data-testid="graph-empty">
          {t.graph.empty}
        </p>
      ) : null}
      {scene.edges.length > 0 ? (
        <div className="tasks-graph-relations">
          <Disclosure label="查看连线" count={scene.edges.length} data-testid="graph-relations">
            <ul>
              {scene.edges.map(([before, after]) => (
                <li key={edgeKey([before, after])}>
                  <span>
                    {title(before)} → {title(after)}
                  </span>
                  {writable && !index.byId.get(after)?.readOnly ? (
                    <IconButton
                      icon={X}
                      label={`移除连线 ${title(before)} → ${title(after)}`}
                      disabled={edits.busy}
                      onClick={() => requestUnlink(before, after)}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </Disclosure>
        </div>
      ) : null}
      {selected ? (
        <GraphKeys
          key={selected.id}
          index={index}
          selected={selected}
          candidates={scene.tasks}
          writable={writable}
          busy={edits.busy}
          onLink={(beforeId, afterId) => void link(beforeId, afterId)}
          onUnlink={requestUnlink}
        />
      ) : null}
      {unlinking ? (
        <Dialog
          open={active && surfaceActive && unlinking.open}
          onClosed={() => {
            if (unlinkRequest.current === unlinking.id) unlinkRequest.current = null;
            setUnlinking((current) => (current?.id === unlinking.id ? null : current));
          }}
          title={t.graph.unlinkTitle}
          description={t.graph.unlinkBody(unlinking.beforeTitle, unlinking.afterTitle)}
          testId="graph-unlink-dialog"
          initialFocusRef={cancel}
          busy={edits.busy}
          error={edits.error}
          onClose={cancelUnlink}
          actions={
            <>
              <Button ref={cancel} data-testid="graph-unlink-cancel" disabled={edits.busy} onClick={cancelUnlink}>
                {t.graph.keep}
              </Button>
              <Button
                variant="danger"
                disabled={edits.busy}
                data-testid="graph-unlink-confirm"
                onClick={() => void confirmUnlink()}
              >
                {t.graph.unlink}
              </Button>
            </>
          }
        >
          <ul className="tasks-graph-endpoints">
            <li>
              <span>{t.graph.before}</span>
              <strong>{unlinking.beforeTitle}</strong>
            </li>
            <li>
              <span>{t.graph.after}</span>
              <strong>{unlinking.afterTitle}</strong>
            </li>
          </ul>
        </Dialog>
      ) : null}
    </div>
  );
}

/** 不依赖拖动画布的键盘等价入口：对选中的节点添加前置/后续、逐条移除关系，写入走同一个 tasks.dependencies.add / remove。 */
function GraphKeys({
  index,
  selected,
  candidates,
  writable,
  busy,
  onLink,
  onUnlink,
}: {
  index: DependencyIndex<TaskDto>;
  selected: TaskDto;
  candidates: readonly TaskDto[];
  writable: boolean;
  busy: boolean;
  onLink(beforeId: string, afterId: string): void;
  onUnlink(beforeId: string, afterId: string): void;
}) {
  const prerequisites = (index.before.get(selected.id) ?? []).filter((id) => index.byId.has(id));
  const dependents = index.after.get(selected.id) ?? [];
  const options = (taken: readonly string[]) =>
    candidates.filter((task) => task.id !== selected.id && !task.readOnly && !taken.includes(task.id));
  const name = (id: string) => index.byId.get(id)?.title ?? id;
  const relation = (ids: readonly string[], isBefore: boolean) =>
    ids.length === 0 ? (
      <p className="tasks-graph-none">{t.graph.keys.none}</p>
    ) : (
      <ul>
        {ids.map((id) => (
          <li key={id}>
            <span className="tasks-truncate">{name(id)}</span>
            {writable ? (
              <Button
                variant="ghost"
                disabled={busy}
                aria-label={t.graph.keys.remove(name(id))}
                data-testid="graph-key-remove"
                onClick={() => (isBefore ? onUnlink(id, selected.id) : onUnlink(selected.id, id))}
              >
                {t.graph.unlink}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    );
  return (
    <section className="tasks-graph-keys" aria-label={t.graph.keys.label} data-testid="graph-keys">
      <p className="tasks-graph-selected">{t.graph.keys.selected(selected.title)}</p>
      <h3>{t.graph.keys.prerequisites}</h3>
      {relation(prerequisites, true)}
      {writable ? (
        <GraphPicker
          candidates={options(prerequisites)}
          kind="before"
          label={t.graph.keys.addBefore}
          busy={busy}
          onCommit={(id) => onLink(id, selected.id)}
        />
      ) : null}
      <h3>{t.graph.keys.dependents}</h3>
      {relation(dependents, false)}
      {writable ? (
        <GraphPicker
          candidates={options(dependents)}
          kind="after"
          label={t.graph.keys.addAfter}
          busy={busy}
          onCommit={(id) => onLink(selected.id, id)}
        />
      ) : null}
    </section>
  );
}

function GraphPicker({
  candidates,
  kind,
  label,
  busy,
  onCommit,
}: {
  candidates: readonly TaskDto[];
  kind: "before" | "after";
  label: string;
  busy: boolean;
  onCommit(id: string): void;
}) {
  const [value, setValue] = useState("");
  const allowed = candidates.some(({ id }) => id === value);
  // Hide a removed choice immediately; the effect also prevents it from reappearing when the list grows again.
  useEffect(() => {
    if (value && !allowed) setValue("");
  }, [value, allowed]);
  return (
    <div className="tasks-graph-add">
      <Select
        aria-label={`${label}：${t.graph.keys.pickTask}`}
        value={allowed ? value : ""}
        data-testid={`graph-key-${kind}-select`}
        onChange={(event) => setValue(event.currentTarget.value)}
      >
        <option value="">{t.graph.keys.pickTask}</option>
        {candidates.map((task) => (
          <option key={task.id} value={task.id}>
            {[...task.folderPath, task.title].join(" / ")}
          </option>
        ))}
      </Select>
      <Button
        disabled={busy || !allowed}
        data-testid={`graph-key-${kind}-add`}
        onClick={() => {
          if (busy || !candidates.some(({ id }) => id === value)) return;
          onCommit(value);
          setValue("");
        }}
      >
        {label}
      </Button>
    </div>
  );
}

function TaskNodeView({ data, width, height }: NodeProps<TaskNode>) {
  const metaId = useId();
  const cls = [
    "tasks-gnode",
    "nopan",
    controlMotion.opacity,
    `is-${data.state}`,
    data.outside && "is-outside",
    data.pick && "is-pickable",
    (data.selected || data.pick?.checked) && "is-selected",
    data.dim && "is-dim",
    data.source && "is-source",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={false} />
      <div className={cls} style={{ width, height }}>
        {data.pick ? (
          <label className="tasks-gnode-pick nodrag nopan">
            <SelectionCheckbox
              variant="native"
              label={`选择 ${data.task.title}`}
              checked={data.pick.checked}
              onChange={data.pick.toggle}
            />
          </label>
        ) : null}
        <ContentButton
          aria-label={data.label}
          aria-describedby={metaId}
          aria-current={data.selected ? "true" : undefined}
          aria-pressed={data.source || undefined}
          title={data.task.title}
          data-testid="graph-node"
          data-task-id={data.task.id}
          data-scope={data.outside ? "outside" : "inside"}
          onClick={data.onClick}
        >
          <span className="tasks-gnode-title">{data.task.title}</span>
        </ContentButton>
        <div className="tasks-gnode-meta">
          <TaskFolderBadge compact task={data.task} {...data.badge} />
          <span id={metaId} className="tasks-gnode-status">
            {data.meta}
          </span>
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
    </>
  );
}

function DepEdgeView({ data }: EdgeProps<DepEdge>) {
  return <BaseEdge path={data!.d} interactionWidth={18} />;
}
