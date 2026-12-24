import { useEngine, terminalToken, type EngineEndpoint } from "@huhu/workbench";
import { Button, EmptyState, IconButton, ResizeHandle } from "@huhu/ui";
import { type TerminalControl, type TerminalViewProps } from "@huhu/ui/terminal";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Columns2,
  Folder,
  GitBranch,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Rows2,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { leaves, type Pane, type PaneDrop, type PaneLeaf, type SplitDirection } from "../shared/workspace-layout.js";
import { AgentIcon } from "./AgentIcon.js";
import { WorkbenchMenu } from "./WorkbenchMenu.js";
import { t } from "./i18n.js";
import { ScopedTerminal, type TerminalWorkspace } from "./ScopedTerminal.js";
import type { Worktree } from "../engine/project-worktrees.js";
import { worktreeForDirectory, worktreeLabel } from "./WorkspaceWorktrees.js";

export function hasPane(pane: Pane) {
  return pane.kind === "split" || Boolean(pane.sessionId || pane.unbound);
}

export interface WorkspaceSession {
  id: string;
  spaceId: string;
  provider: string;
  name: string;
  state: string;
  terminalId: string | null;
  createdAt?: string;
  cwd?: string;
  generation?: string | undefined;
  controlled?: boolean | undefined;
  dispatchOwned?: boolean | undefined;
  exitCode?: number | null;
  error?: string;
  waiting?: {
    active: boolean;
    n?: number;
    kind: string | null;
    msg: string | null;
    taskRun?: { taskId: string; runId: string };
  };
}

function ExitOutput({ id }: { id: string }) {
  const engine = useEngine();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const read = async () => {
    if (message !== null) {
      setMessage(null);
      return;
    }
    setPending(true);
    try {
      const result = await engine.call<{ text: string; complete: boolean }>("homecli.sessions.output", {
        id,
        lines: 40,
      });
      setMessage(result.text?.trim().slice(-8192) || "终端没有留下输出。请在同一台机器的终端中检查启动命令。");
    } catch {
      setMessage("无法读取原终端，可能已回收或连接已改变。");
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="homecli-exit-output">
      <Button controlSize="compact" loading={pending} aria-expanded={message !== null} onClick={() => void read()}>
        {message === null ? "查看终端输出" : "收起终端输出"}
      </Button>
      {message !== null && (
        <pre tabIndex={0} aria-label="终端输出">
          {message}
        </pre>
      )}
    </div>
  );
}

const directions = [
  { id: "left", label: "向左分栏", icon: ArrowLeft },
  { id: "right", label: "向右分栏", icon: ArrowRight },
  { id: "up", label: "向上分栏", icon: ArrowUp },
  { id: "down", label: "向下分栏", icon: ArrowDown },
] as const;

const fineGap = 6;
const minPane = { width: 230, height: 215 };
type Size = { width: number; height: number };
type Bounds = Size & { left: number; top: number };
type Cell = { pane: PaneLeaf; bounds: Bounds };
type Divider = {
  id: string;
  vertical: boolean;
  bounds: Bounds;
  span: number;
  ratio: number;
  savedRatio: number;
  min: number;
  max: number;
};
type Preview = { id: string; ratio: number };
function minimumSpan(a: number, b: number, gap: number) {
  // Reserve travel even when one subtree reaches the 85% limit.
  return gap + Math.max(a + b + 64, Math.ceil((Math.max(a, b) + 64) / 0.85));
}

function minimum(pane: Pane, gap: number): Size {
  if (pane.kind === "leaf") return gap > fineGap ? { width: 232, height: 284 } : minPane;
  const a = minimum(pane.first, gap);
  const b = minimum(pane.second, gap);
  if (pane.axis === "columns")
    return { width: minimumSpan(a.width, b.width, gap), height: Math.max(a.height, b.height) };
  return { width: Math.max(a.width, b.width), height: minimumSpan(a.height, b.height, gap) };
}

function positions(
  pane: Pane,
  bounds: Bounds,
  cells: Cell[],
  dividers: Divider[],
  preview: Preview | null,
  gap: number,
) {
  if (pane.kind === "leaf") {
    cells.push({ pane, bounds });
    return;
  }
  const a = minimum(pane.first, gap);
  const b = minimum(pane.second, gap);
  const { left, top, width, height } = bounds;
  const vertical = pane.axis === "columns";
  const span = (vertical ? width : height) - gap;
  const min = Math.max(0.15, (vertical ? a.width : a.height) / span);
  const max = Math.min(0.85, 1 - (vertical ? b.width : b.height) / span);
  const first = Math.round(clamp(preview?.id === pane.id ? preview.ratio : pane.ratio, min, max) * span);
  const edge = vertical
    ? { left: left + first, top, width: gap, height }
    : { left, top: top + first, width, height: gap };
  dividers.push({ id: pane.id, vertical, bounds: edge, span, ratio: first / span, savedRatio: pane.ratio, min, max });
  const firstBounds = vertical ? { left, top, width: first, height } : { left, top, width, height: first };
  const secondBounds = vertical
    ? { left: edge.left + gap, top, width: span - first, height }
    : { left, top: edge.top + gap, width, height: span - first };
  positions(pane.first, firstBounds, cells, dividers, preview, gap);
  positions(pane.second, secondBounds, cells, dividers, preview, gap);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function focusedTerminalPane(canvas: HTMLElement) {
  const body = canvas.ownerDocument.activeElement?.closest(".homecli-workspace-pane-body");
  const leaf = body?.closest<HTMLElement>("[data-pane-id]:not([hidden])");
  return leaf && canvas.contains(leaf) ? leaf : null;
}

function revealTerminalPane(canvas: HTMLElement, pane: HTMLElement, mode: "focus" | "placement" = "focus") {
  const viewport = canvas.getBoundingClientRect();
  const top = viewport.top + canvas.clientTop;
  const bottom = top + canvas.clientHeight;
  const left = viewport.left + canvas.clientLeft;
  const right = left + canvas.clientWidth;
  const bounds = pane.getBoundingClientRect();
  // 高于画布的分栏无法整栏露出。键盘切入时优先保留实际输入行，避免对齐底边把光标卷出视口。
  const cursorRow =
    mode === "focus" && bounds.height > canvas.clientHeight && pane.querySelector(".xterm-helper-textarea:focus")
      ? pane.querySelector(".xterm-rows .xterm-cursor")?.parentElement
      : null;
  const target = cursorRow?.clientHeight ? cursorRow : pane;
  const vertical = target === pane ? bounds : target.getBoundingClientRect();
  if (mode === "placement") {
    // xterm 可能还没挂载。先露出正文前半段，给上栏保留空间，正文获焦后再滚到末行。
    const body = pane.querySelector(".homecli-workspace-pane-body")?.getBoundingClientRect();
    if (!body || !body.height || !body.width) return;
    const end = body.top + Math.min(body.height, canvas.clientHeight) / 2;
    if (end > bottom) canvas.scrollTop += Math.ceil(end - bottom);
    else if (body.top < top)
      canvas.scrollTop -= Math.ceil(top - (bounds.height <= canvas.clientHeight ? bounds.top : body.top));
  } else if (vertical.bottom > bottom) canvas.scrollTop += Math.ceil(vertical.bottom - bottom);
  else if (vertical.top < top && vertical.height <= canvas.clientHeight)
    canvas.scrollTop -= Math.ceil(top - vertical.top);
  if (mode === "placement" && bounds.width > canvas.clientWidth) canvas.scrollLeft += Math.round(bounds.left - left);
  else if (bounds.right > right) canvas.scrollLeft += Math.ceil(bounds.right - right);
  else if (bounds.left < left && bounds.width <= canvas.clientWidth) canvas.scrollLeft -= Math.ceil(left - bounds.left);
  if (mode === "placement") return;

  const main = canvas.closest<HTMLElement>(".homecli-main");
  if (main && main.scrollHeight > main.clientHeight) {
    const paneBounds = target.getBoundingClientRect();
    const mainTop = main.getBoundingClientRect().top + main.clientTop;
    const mainBottom = mainTop + main.clientHeight;
    if (paneBounds.bottom > mainBottom) main.scrollTop += Math.ceil(paneBounds.bottom - mainBottom);
    else if (paneBounds.top < mainTop && paneBounds.height <= main.clientHeight)
      main.scrollTop -= Math.ceil(mainTop - paneBounds.top);
  }
}

export function dropDirection(bounds: DOMRect, clientX: number, clientY: number): PaneDrop {
  const x = (clientX - bounds.left - bounds.width / 2) / bounds.width;
  const y = (clientY - bounds.top - bounds.height / 2) / bounds.height;
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.23) return "center";
  return Math.abs(x) >= Math.abs(y) ? (x < 0 ? "left" : "right") : y < 0 ? "up" : "down";
}

const dropLabels: Record<PaneDrop, string> = {
  left: "放到左侧",
  right: "放到右侧",
  up: "放到上方",
  down: "放到下方",
  center: "交换分栏",
};

function neighbor(cells: Cell[], active: string, direction: SplitDirection) {
  const source = cells.find(({ pane }) => pane.id === active);
  if (!source) return undefined;
  const vertical = direction === "up" || direction === "down";
  const sign = direction === "up" || direction === "left" ? -1 : 1;
  const center = ({ left, top, width, height }: Bounds) => ({ x: left + width / 2, y: top + height / 2 });
  const from = center(source.bounds);
  return cells
    .flatMap(({ pane, bounds }) => {
      const to = center(bounds);
      const distance = sign * (vertical ? to.y - from.y : to.x - from.x);
      const offset = Math.abs(vertical ? to.x - from.x : to.y - from.y);
      return distance > 0 ? [{ pane, distance: Math.hypot(distance, offset), offset }] : [];
    })
    .sort((a, b) => a.distance - b.distance || a.offset - b.offset)[0]?.pane;
}

interface CanvasProps {
  pane: Pane;
  renderFrame?(actions: ReactNode, canvas: ReactNode): ReactNode;
  shellDisplay?: TerminalViewProps["displayOptions"];
  visible?: boolean;
  remote?: boolean;
  active: string | null;
  terminalFocus?: { leaf: string; request: string } | undefined;
  zoom: string | null;
  retained: PaneLeaf | null;
  cached?: PaneLeaf[];
  sessions: WorkspaceSession[];
  worktrees?: readonly Worktree[] | undefined;
  endpoint: EngineEndpoint;
  workspace?: TerminalWorkspace | undefined;
  editable: boolean;
  launchable: boolean;
  showReview: boolean;
  onFocus(id: string, sessionId: string | null): void;
  onRequest(trigger: HTMLButtonElement, id: string, direction?: SplitDirection): void;
  onMoveStart(leaf: PaneLeaf): void;
  onMoveDrop(id: string, direction: PaneDrop): void;
  onHoverTab?(id: string): void;
  onSwap?(source: string, target: string): void;
  onDetach?(leaf: PaneLeaf): void;
  onMoveCancel(): void;
  onClose(id: string, trigger: HTMLButtonElement): void;
  canControl?(id: string): boolean;
  onOpenLink?(url: string): void;
  onZoom(id: string): void;
  onResize(id: string, ratio: number): void;
  onReview?(id: string): void;
  onRename?(id: string): void;
  onTerminalLost?(sessionId: string): void;
  onTerminalControl(leafId: string, control: TerminalControl | undefined): void;
  onInterrupt?(id: string, leaf: string): void;
  status(session: WorkspaceSession): ReactNode;
}

export function WorkspaceCanvas({
  pane,
  renderFrame,
  shellDisplay,
  visible = true,
  remote = false,
  active,
  terminalFocus,
  zoom,
  retained,
  cached,
  sessions,
  worktrees,
  endpoint,
  workspace,
  editable,
  launchable,
  showReview,
  onFocus,
  onRequest,
  onMoveStart,
  onMoveDrop,
  onHoverTab,
  onSwap,
  onDetach,
  onMoveCancel,
  onClose,
  canControl,
  onOpenLink,
  onZoom,
  onResize,
  onReview,
  onRename,
  onTerminalControl,
  onTerminalLost,
  onInterrupt,
  status,
}: CanvasProps) {
  const host = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLSpanElement>(null);
  const [measurement, setMeasurement] = useState<(Size & { gap: number }) | null>(null);
  const available = measurement ?? { ...minPane, gap: fineGap };
  const [preview, setPreview] = useState<Preview | null>(null);
  const [drop, setDrop] = useState<{ id: string; direction: PaneDrop } | null>(null);
  const moving = useRef<{ leaf: PaneLeaf; pointer: number; x: number; y: number; active: boolean } | null>(null);
  const latestCancel = useRef(onMoveCancel);
  latestCancel.current = onMoveCancel;
  const drag = useRef<{
    divider: Divider;
    start: number;
    pointer: number;
    ratio: number;
    element: HTMLElement;
    commit: CanvasProps["onResize"];
  } | null>(null);
  useLayoutEffect(() => {
    const element = host.current;
    const ruler = track.current;
    if (!element || !ruler) return;
    // 输入设备变化时画布大小可能不变。轨道和画布共用一次测量，所有层级按同一尺寸排版。
    const measure = () =>
      setMeasurement({ width: element.clientWidth, height: element.clientHeight, gap: ruler.offsetWidth || fineGap });
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    resize.observe(ruler);
    measure();
    return () => resize.disconnect();
  }, []);
  useEffect(() => {
    const cancel = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (moving.current) {
        const pointer = moving.current.pointer;
        const active = moving.current.active;
        moving.current = null;
        setDrop(null);
        if (host.current?.hasPointerCapture(pointer)) host.current.releasePointerCapture(pointer);
        if (active) latestCancel.current();
      }
      if (drag.current) {
        const current = drag.current;
        drag.current = null;
        setPreview(null);
        if (current.element.hasPointerCapture(current.pointer)) current.element.releasePointerCapture(current.pointer);
      }
    };
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", cancel, true);
    return () => {
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", cancel, true);
    };
  }, []);
  const needed = zoom || pane.kind === "leaf" ? { width: 0, height: 0 } : minimum(pane, available.gap);
  // 窄屏由画布局部滚动。给有分隔条的方向留出调节余量，避免两侧都卡在最小值。
  const size = {
    width: Math.max(available.width, needed.width),
    height: Math.max(available.height, needed.height),
  };
  const bounds = { left: 0, top: 0, ...size };
  const cells: Cell[] = [];
  const dividers: Divider[] = [];
  if (zoom) {
    for (const leaf of leaves(pane)) cells.push({ pane: leaf, bounds });
  } else positions(pane, bounds, cells, dividers, preview, available.gap);
  const activeCell = cells.find(({ pane }) => pane.id === active);
  const area = activeCell?.bounds;
  const measured = !!measurement && available.width > 0 && available.height > 0;
  const placedSession =
    visible && measured && !zoom && pane.kind === "split"
      ? sessions.find(({ id, state }) => id === activeCell?.pane.sessionId && state === "running")?.id
      : undefined;
  useLayoutEffect(() => {
    const canvas = host.current;
    if (!canvas || !visible || !measured) return;
    const leaf = focusedTerminalPane(canvas);
    if (leaf) revealTerminalPane(canvas, leaf);
  }, [visible, measured, zoom, area?.left, area?.top, area?.width, area?.height, available.width, available.height]);
  // 只在活动分栏就位、恢复或会话就绪时定位。输出和列表刷新不能撤销用户的手动滚动。
  useLayoutEffect(() => {
    const canvas = host.current;
    if (!canvas || !placedSession || focusedTerminalPane(canvas)) return;
    const leaf = canvas.querySelector<HTMLElement>('[data-active="true"][data-pane-id]:not([hidden])');
    if (leaf && leaf.dataset.paneId === active && leaf.dataset.sessionId === placedSession)
      revealTerminalPane(canvas, leaf, "placement");
  }, [active, placedSession, available.gap]);
  const paneCount = cells.length;
  for (const leaf of [...(retained ? [retained] : []), ...(cached ?? [])]) {
    if (!cells.some(({ pane }) => pane.id === leaf.id)) cells.push({ pane: leaf, bounds });
  }

  function pointerLocation(event: PointerEvent<HTMLDivElement>) {
    const element = event.currentTarget.ownerDocument.elementFromPoint(event.clientX, event.clientY);
    const item = element?.closest<HTMLElement>("[data-strip-tab]");
    const tab = item?.closest('[data-testid="homecli-workspace-tabstrip"]') ? item.dataset.stripTab : undefined;
    const pane = element?.closest<HTMLElement>("[data-pane-id]:not([hidden])");
    const destination =
      pane && event.currentTarget.contains(pane) && pane.dataset.paneId !== moving.current?.leaf.id
        ? {
            id: pane.dataset.paneId!,
            direction: dropDirection(pane.getBoundingClientRect(), event.clientX, event.clientY),
          }
        : null;
    return { tab, destination, strip: element?.closest('[data-testid="homecli-workspace-tabstrip"]') };
  }

  function cancelMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = moving.current;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    moving.current = null;
    setDrop(null);
    if (gesture.active) onMoveCancel();
  }

  function cancelDrag() {
    drag.current = null;
    setPreview(null);
  }

  function resizeRatio(divider: Divider, ratio: number): number {
    return clamp(clamp(ratio, divider.min, divider.max), 0.05, 0.95);
  }
  let actions: ReactNode = null;
  const panes = cells.map(({ pane: leaf, bounds }, index) => {
    const session = sessions.find(({ id }) => id === leaf.sessionId);
    const paused = remote && session?.state === "unknown";
    const paneStatus = session ? status(session) : null;
    const checkout = worktreeForDirectory(worktrees ?? [], session?.cwd);
    const directory = checkout?.root ?? session?.cwd;
    const name = session?.name ?? (leaf.sessionId ? "原会话" : leaf.unbound ? "未绑定终端" : "空分栏");
    const hidden = index >= paneCount || Boolean(zoom && zoom !== leaf.id);
    const isSource = retained?.id === leaf.id;
    const compact = paneCount === 1 && !!renderFrame && !hidden;
    const closeLabel =
      (session?.controlled || session?.dispatchOwned || session?.waiting?.taskRun
        ? "停止任务运行并关闭"
        : "终止并关闭") + name;
    const header = (
      <header
        className={compact ? "homecli-inline-actions" : "homecli-workspace-pane-header homecli-panel-heading"}
        onPointerDown={(event) => {
          if (
            compact ||
            !editable ||
            !event.isPrimary ||
            event.button !== 0 ||
            !host.current ||
            (event.target as HTMLElement).closest("button")
          )
            return;
          moving.current = { leaf, pointer: event.pointerId, x: event.clientX, y: event.clientY, active: false };
          host.current.setPointerCapture(event.pointerId);
        }}
      >
        {!compact && (
          <>
            <div className="homecli-pane-drag-handle">
              <AgentIcon id={session?.provider ?? "shell"} name={name} size={14} />
              <strong title={name}>{name}</strong>
              {paneStatus}
            </div>
            {session?.terminalId && (
              <code className="homecli-pane-address" title={session.terminalId}>
                {session.terminalId}
              </code>
            )}{" "}
          </>
        )}
        {leaf.sessionId ? (
          <>
            <IconButton
              icon={Columns2}
              label={retained ? "向右移动" : "向右分栏"}
              controlSize="micro"
              data-testid="workspace-split-right"
              disabled={!editable || isSource || (!retained && !launchable)}
              onClick={(event) => onRequest(event.currentTarget, leaf.id, "right")}
            />
            <IconButton
              icon={Rows2}
              label={retained ? "向下移动" : "向下分栏"}
              controlSize="micro"
              data-testid="workspace-split-down"
              disabled={!editable || isSource || (!retained && !launchable)}
              onClick={(event) => onRequest(event.currentTarget, leaf.id, "down")}
            />
          </>
        ) : (
          <IconButton
            icon={Plus}
            label="在此处新建"
            controlSize="micro"
            disabled={!editable || !launchable}
            data-testid="workspace-pane-launch"
            onClick={(event) => onRequest(event.currentTarget, leaf.id)}
          />
        )}
        {paneCount > 1 ? (
          <IconButton
            icon={zoom ? Minimize2 : Maximize2}
            label={zoom ? "还原分栏" : "放大分栏"}
            aria-pressed={Boolean(zoom)}
            controlSize="micro"
            onClick={() => onZoom(leaf.id)}
          />
        ) : null}
        {leaf.sessionId || retained ? (
          <WorkbenchMenu label="分栏更多操作" testId="workspace-pane-menu">
            {(close) => (
              <>
                <Button
                  role="menuitem"
                  tabIndex={-1}
                  variant="ghost"
                  disabled={!editable}
                  onClick={(event) => {
                    onClose(leaf.id, event.currentTarget);
                    close();
                  }}
                >
                  {closeLabel}
                </Button>
                {directions
                  .filter(({ id }) => retained || id === "left" || id === "up")
                  .map(({ id, label, icon }) => (
                    <Button
                      role="menuitem"
                      tabIndex={-1}
                      variant="ghost"
                      key={id}
                      icon={icon}
                      data-testid={id === "left" || id === "up" ? `workspace-split-${id}` : undefined}
                      disabled={!editable || isSource || (!retained && !launchable)}
                      onClick={() => {
                        // The launch menu is tethered to a persistent pane control.
                        const pane = host.current?.querySelector<HTMLElement>(
                          `[data-pane-id="${CSS.escape(leaf.id)}"]`,
                        );
                        const anchor = pane?.querySelector<HTMLButtonElement>('[data-testid="workspace-split-right"]');
                        close(() => {
                          if (anchor) onRequest(anchor, leaf.id, id);
                        });
                      }}
                    >
                      {retained ? label.replace("分栏", "移动") : label}
                    </Button>
                  ))}
                <Button
                  role="menuitem"
                  tabIndex={-1}
                  variant="ghost"
                  disabled={!editable}
                  data-testid="workspace-pane-move"
                  onClick={() => {
                    close();
                    if (isSource) onMoveCancel();
                    else onMoveStart(leaf);
                  }}
                >
                  {isSource ? "取消移动" : "移动分栏"}
                </Button>
                {onDetach && paneCount > 1 && !retained && (
                  <Button
                    role="menuitem"
                    tabIndex={-1}
                    variant="ghost"
                    disabled={!editable}
                    onClick={() => {
                      close();
                      onDetach(leaf);
                    }}
                  >
                    移至新标签页
                  </Button>
                )}
                {retained && !isSource && (
                  <Button
                    role="menuitem"
                    tabIndex={-1}
                    variant="ghost"
                    onClick={() => {
                      close();
                      onMoveDrop(leaf.id, "center");
                    }}
                  >
                    交换分栏
                  </Button>
                )}
                {!retained && onSwap && paneCount > 1 && (
                  <Button
                    role="menuitem"
                    tabIndex={-1}
                    variant="ghost"
                    disabled={!editable}
                    onClick={() => {
                      const adjacent =
                        neighbor(cells.slice(0, paneCount), leaf.id, "right") ??
                        neighbor(cells.slice(0, paneCount), leaf.id, "down") ??
                        neighbor(cells.slice(0, paneCount), leaf.id, "left") ??
                        neighbor(cells.slice(0, paneCount), leaf.id, "up");
                      close();
                      if (adjacent) onSwap(leaf.id, adjacent.id);
                    }}
                  >
                    与相邻分栏交换
                  </Button>
                )}
                {session?.state === "running" ? (
                  <>
                    {onInterrupt && canControl?.(leaf.id) && (
                      <Button
                        role="menuitem"
                        tabIndex={-1}
                        variant="ghost"
                        disabled={!editable}
                        onClick={() => {
                          close();
                          onInterrupt(session.id, leaf.id);
                        }}
                      >
                        {t.interrupt}
                      </Button>
                    )}
                    {onReview && (
                      <Button
                        role="menuitem"
                        tabIndex={-1}
                        variant="ghost"
                        data-testid="homecli-review-toggle"
                        onClick={() => {
                          close();
                          onReview(session.id);
                        }}
                      >
                        {active === leaf.id && showReview ? t.review.close : t.review.open}
                      </Button>
                    )}
                    {onRename && (
                      <Button
                        role="menuitem"
                        tabIndex={-1}
                        variant="ghost"
                        icon={Pencil}
                        disabled={!editable || canControl?.(leaf.id) === false}
                        onClick={() => {
                          close();
                          onRename(session.id);
                        }}
                      >
                        重命名
                      </Button>
                    )}
                  </>
                ) : null}
              </>
            )}
          </WorkbenchMenu>
        ) : null}
        {!compact && (
          <IconButton
            icon={X}
            label={closeLabel}
            controlSize="micro"
            data-testid="workspace-pane-close"
            disabled={!editable}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => onClose(leaf.id, event.currentTarget)}
          />
        )}
      </header>
    );
    if (compact) actions = header;
    return (
      <section
        key={leaf.id}
        className="homecli-workspace-leaf"
        style={bounds}
        aria-label={`${index + 1} · ${name}`}
        data-active={active === leaf.id}
        data-testid={index < paneCount ? "workspace-pane" : undefined}
        data-pane-id={leaf.id}
        data-session-id={leaf.sessionId ?? undefined}
        data-terminal-address={session?.terminalId ?? undefined}
        tabIndex={-1}
        hidden={hidden}
        data-drop-edge={drop?.id === leaf.id ? drop.direction : undefined}
        data-drop-label={drop?.id === leaf.id ? dropLabels[drop.direction] : undefined}
        onFocusCapture={(event) => {
          if (session?.state === "running" && host.current && event.target.closest(".homecli-workspace-pane-body")) {
            revealTerminalPane(host.current, event.currentTarget);
          } else if (
            event.target === event.currentTarget &&
            host.current &&
            !hidden &&
            active === leaf.id &&
            placedSession
          ) {
            // 父级可能在布局完成后才从旧栏移交焦点，此时输入框还未挂载。
            revealTerminalPane(host.current, event.currentTarget, "placement");
          }
          onFocus(leaf.id, leaf.sessionId);
        }}
        onPointerDown={() => onFocus(leaf.id, leaf.sessionId)}
      >
        {!compact && header}
        {paneCount > 1 && directory && (
          <div className="homecli-pane-directory">
            {checkout ? <GitBranch aria-hidden size={12} /> : <Folder aria-hidden size={12} />}
            {checkout && <strong>{worktreeLabel(checkout)}</strong>}
            <code title={directory}>{directory}</code>
          </div>
        )}
        <div className="homecli-workspace-pane-body hu-terminal-dark">
          {session && (session.state === "running" || paused) ? (
            <ScopedTerminal
              key={session.id}
              workspace={workspace}
              baseUrl={endpoint.baseUrl}
              token={terminalToken(endpoint)}
              sessionId={session.id}
              {...(!remote && session.provider === "shell" && shellDisplay && { displayOptions: shellDisplay })}
              {...(terminalFocus?.leaf === leaf.id && { focusRequest: terminalFocus.request })}
              visible={visible && !hidden}
              mobileControls={active === leaf.id}
              paused={paused}
              scrollbackSearch
              {...(onOpenLink && { onOpenLink })}
              ariaLabel={paneCount === 1 ? t.terminalLabel : `${t.terminalLabel} ${session.name}`}
              onTerminalControl={(control) => onTerminalControl(leaf.id, control)}
              onExit={(reason) => {
                if (reason === "lost") onTerminalLost?.(session.id);
              }}
            />
          ) : leaf.sessionId ? (
            <div className="homecli-session-ended">
              <EmptyState
                title={
                  session?.state === "exited"
                    ? t.exitedTitle(session.exitCode ?? null)
                    : (session?.error ?? "原会话当前不可用")
                }
                hint={
                  session?.exitCode === 126
                    ? "启动程序或依赖未能执行。请检查智能体设置中的程序路径、执行权限和启动脚本。"
                    : session?.exitCode === 127
                      ? "找不到启动程序。请检查目标机器的安装位置和 PATH。"
                      : undefined
                }
                action={
                  editable &&
                  launchable &&
                  session?.state === "exited" && (
                    <Button icon={Plus} onClick={(event) => onRequest(event.currentTarget, leaf.id)}>
                      新建会话
                    </Button>
                  )
                }
              />
              {!remote && session?.state === "exited" && session.terminalId && !!session.exitCode && (
                <ExitOutput key={session.id} id={session.id} />
              )}
            </div>
          ) : null}
        </div>
      </section>
    );
  });
  const canvas = (
    <div
      className="homecli-workspace-canvas"
      ref={host}
      data-testid="homecli-workspace-canvas"
      onPointerMove={(event) => {
        const gesture = moving.current;
        if (!gesture || gesture.pointer !== event.pointerId) return;
        if (!gesture.active) {
          if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 6) return;
          gesture.active = true;
          onMoveStart(gesture.leaf);
        }
        const { tab, destination } = pointerLocation(event);
        if (tab) onHoverTab?.(tab);
        setDrop((previous) =>
          previous?.id === destination?.id && previous?.direction === destination?.direction ? previous : destination,
        );
      }}
      onPointerUp={(event) => {
        const gesture = moving.current;
        if (!gesture || gesture.pointer !== event.pointerId) return;
        const { destination, strip } = pointerLocation(event);
        moving.current = null;
        setDrop(null);
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
        if (!gesture.active) return;
        if (strip && onDetach) onDetach(gesture.leaf);
        else if (destination) onMoveDrop(destination.id, destination.direction);
        else onMoveCancel();
      }}
      onPointerCancel={cancelMove}
      onLostPointerCapture={cancelMove}
      onKeyDownCapture={(event) => {
        if (
          !active ||
          !event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.nativeEvent.isComposing ||
          event.nativeEvent.keyCode === 229
        )
          return;
        if (event.key.toLowerCase() === "z" && !event.shiftKey) {
          event.preventDefault();
          event.stopPropagation();
          onZoom(active);
          return;
        }
        const direction = ({ ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" } as const)[
          event.key as "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown"
        ];
        if (!direction) return;
        event.preventDefault();
        event.stopPropagation();
        const target = zoom ? undefined : neighbor(cells.slice(0, paneCount), active, direction);
        if (!target) return;
        if (event.shiftKey) {
          if (editable) onSwap?.(active, target.id);
        } else {
          const leaf = host.current?.querySelector<HTMLElement>(`[data-pane-id="${CSS.escape(target.id)}"]`);
          (leaf?.querySelector<HTMLElement>(".xterm-helper-textarea") ?? leaf)?.focus({ preventScroll: true });
        }
      }}
    >
      <div className="homecli-workspace-surface" style={size}>
        <span ref={track} className="homecli-workspace-track" aria-hidden="true" />
        {panes}
        {dividers.map((divider) => (
          <ResizeHandle
            key={divider.id}
            variant="overlay"
            aria-label={divider.vertical ? "左右分栏宽度" : "上下分栏高度"}
            aria-orientation={divider.vertical ? "vertical" : "horizontal"}
            aria-valuenow={Math.round(100 * divider.ratio)}
            aria-valuemin={Math.round(100 * divider.min)}
            aria-valuemax={Math.round(100 * divider.max)}
            aria-disabled={!editable}
            bounds={divider.bounds}
            data-testid="workspace-divider"
            data-divider={divider.id}
            onDoubleClick={() => {
              if (editable) onResize(divider.id, 0.5);
            }}
            data-saved-ratio={Math.round(100 * divider.savedRatio)}
            onPointerDown={(event) => {
              if (!editable || !event.isPrimary || event.button !== 0 || drag.current) return;
              const start = divider.vertical ? event.clientX : event.clientY;
              event.currentTarget.focus({ preventScroll: true });
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = {
                divider,
                start,
                pointer: event.pointerId,
                ratio: divider.ratio,
                element: event.currentTarget,
                commit: onResize,
              };
            }}
            onPointerMove={(event) => {
              const current = drag.current;
              if (!current || current.divider.id !== divider.id || current.pointer !== event.pointerId) return;
              const position = current.divider.vertical ? event.clientX : event.clientY;
              current.ratio = resizeRatio(
                current.divider,
                current.divider.ratio + (position - current.start) / current.divider.span,
              );
              setPreview({ id: divider.id, ratio: current.ratio });
            }}
            onPointerUp={(event) => {
              const current = drag.current;
              if (!current || current.divider.id !== divider.id || current.pointer !== event.pointerId) return;
              cancelDrag();
              if (current.ratio !== current.divider.ratio) current.commit(divider.id, current.ratio);
            }}
            onPointerCancel={cancelDrag}
            onLostPointerCapture={cancelDrag}
            onKeyDown={(event) => {
              if (event.key === "Escape" && drag.current) {
                const { pointer } = drag.current;
                cancelDrag();
                if (event.currentTarget.hasPointerCapture(pointer)) event.currentTarget.releasePointerCapture(pointer);
                return;
              }
              if (!editable || drag.current) return;
              const decrease = divider.vertical ? "ArrowLeft" : "ArrowUp";
              const increase = divider.vertical ? "ArrowRight" : "ArrowDown";
              if (![decrease, increase, "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const step = event.shiftKey ? 0.1 : 0.05;
              const desired =
                event.key === "Home"
                  ? divider.min
                  : event.key === "End"
                    ? divider.max
                    : divider.ratio + (event.key === increase ? step : -step);
              const ratio = resizeRatio(divider, desired);
              if (ratio !== divider.ratio) onResize(divider.id, ratio);
            }}
          />
        ))}
      </div>
    </div>
  );
  return renderFrame ? renderFrame(actions, canvas) : canvas;
}
