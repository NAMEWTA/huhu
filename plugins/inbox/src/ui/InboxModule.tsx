import { ContentButton, EntryForm, EntryInput } from "@huhu/ui/controls";
import { useWebSelection } from "@huhu/workbench/web-location";
import { SystemDeleteDialog } from "@huhu/workbench";
import { ARCHIVE_ROOT, type ArchiveDetailDto, type TaskAttention, type TaskFolderTree } from "@huhu/contracts";
import { CompactMarkdownReader } from "@huhu/editor/reading";
import type { RichEditorPort } from "@huhu/editor/rich";
import { codeRanges, inCodeRange } from "@huhu/vault/markdown";
import {
  DisclosureSummary,
  ActionMenu,
  SelectionCheckbox,
  Badge,
  Banner,
  Button,
  CalendarDateField,
  CrossfadeSwitch,
  Dialog,
  EmptyState,
  Field,
  FormDialog,
  IconButton,
  MasterDetailPane,
  SearchBox,
  Select,
  SwipeActionRow,
  SwipeCategoryBar,
  announceImageArrival,
  controlMotion,
  awaitImageArrival,
  imageArrivalKey,
  runSharedImageTransition,
  VirtualRowGroups,
  useStableRowGroups,
  useMotionPolicy,
  useRetainedValue,
  useWorkbenchFeedback,
  type MasterDetailLayout,
} from "@huhu/ui";
import {
  requestOpenMailDelivery,
  requestOpenPath,
  requestOpenTask,
  useCapability,
  useDiscoveredCapabilities,
  useEngine,
  useQueryClient,
  useQuickActions,
  useReferenceIndex,
  useTaskAutomationViews,
  type ModuleProps,
  type OpenOrigin,
} from "@huhu/workbench";
import { Archive, ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronRight, CircleCheck, FileText, Inbox, ListFilter, MoreHorizontal, Paperclip, Pencil, Plus, RotateCcw, Trash2, Undo2, X } from "lucide-react";
import { Suspense, lazy, memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { archiveValues, checkDestination, type ArchiveTemplate } from "./archive-destination.js";
import { sourceGroup, sourceLabel, t } from "./i18n.js";
import { onOpenCaptureRequest, requestOpenCapture } from "./open-capture.js";

// 紧凑 OK 编辑器（S2c）按需加载：收件箱的首屏不带编辑器闭包
const CompactView = lazy(() => import("@huhu/editor/rich").then((m) => ({ default: m.CompactMarkdownView })));
const CompactInput = lazy(() => import("@huhu/editor/rich").then((m) => ({ default: m.CompactMarkdownInput })));

export interface Capture {
  path: string;
  id: string;
  title: string;
  body: string;
  source: string;
  status: "pending" | "processed" | "dismissed";
  result: { kind: string; id: string } | null;
  pendingConversion?: Target | null;
  version: string;
  createdAt?: string;
}
interface CaptureReceipt {
  item: Capture;
  previousVersions: ReadonlySet<string>;
}
interface CaptureChange {
  before: Capture;
  after: Capture;
}

function matchesFilter(item: Capture, source: string, term: string) {
  return (!source || sourceGroup(item.source) === source) && (!term || `${item.title}\n${item.body}`.toLowerCase().includes(term));
}

const CREATION = { task: "tasks.create", note: "notes.create", archive: "archives.create" } as const;
type Target = "task" | "note" | "archive";
type Status = Capture["status"];
const STATUSES: readonly Status[] = ["pending", "processed", "dismissed"];

const ATTENTION_TEXT: Record<TaskAttention["state"], string> = {
  pending: "待处理任务",
  blocked: "任务受阻",
  awaiting: "等待回答",
  "answer-unconfirmed": "回答待核实",
  "answer-failed": "回答未送达",
  "run-unknown": "运行待核实",
  "run-failed": "运行失败",
};
const DELIVERY_TEXT = { unknown: "投递结果待核实", "not-delivered": "投递未送达", "partially-accepted": "部分送达" } as const;
type DeliveryState = keyof typeof DELIVERY_TEXT | "accepted" | "sending";

function InboxAttention({ onNavigate }: { onNavigate: ModuleProps["onNavigate"] }) {
  const engine = useEngine();
  const tasks = useCapability<TaskAttention[]>("tasks.attention", {});
  const mail = useCapability<{ operations: { operationId: string; subject: string; state: DeliveryState; retained?: boolean }[] }>("mail.outbox.list", {});
  const taskRows = tasks.data ?? [];
  const deliveryRows = (mail.data?.operations ?? []).filter((entry): entry is typeof entry & { state: keyof typeof DELIVERY_TEXT } => entry.state !== "accepted" && entry.state !== "sending");
  return (
    <details className={`inbox-attention ${controlMotion.disclosure}`}>
      <DisclosureSummary>
        待处理事项 <Badge>{taskRows.length + deliveryRows.length}</Badge>
      </DisclosureSummary>
      {tasks.error || mail.error ? (
        <div className="inbox-attention-notice" role="status">
          {tasks.error ? "暂时无法查看任务摘要。" : ""}
          {mail.error ? "暂时无法查看投递摘要。" : ""}
        </div>
      ) : null}
      {taskRows.length || deliveryRows.length ? (
        <ul>
          {taskRows.map((task) => (
            <li key={`${task.taskId}:${task.questionId ?? task.runId ?? ""}`}>
              <Button
                variant="ghost"
                layout="item"
                onClick={() => {
                  requestOpenTask(task.taskId, task.runId ? { runId: task.runId, questionId: task.questionId } : undefined);
                  onNavigate?.("tasks");
                }}
              >
                <Badge>{ATTENTION_TEXT[task.state]}</Badge>
                <span>{task.title}</span>
              </Button>
            </li>
          ))}
          {deliveryRows.map(({ operationId, subject, state, retained }) => (
            <li key={operationId}>
              <Button
                variant="ghost"
                layout="item"
                onClick={() => {
                  requestOpenMailDelivery({ vaultId: engine.vaultId, operationId });
                  onNavigate?.("mail");
                }}
              >
                <Badge>{DELIVERY_TEXT[state]}</Badge>
                <span>{retained ? "保留的投递记录" : subject || "未填写主题"}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="inbox-attention-notice">{tasks.isPending || mail.isPending ? "正在读取待处理事项…" : "暂无待处理任务、问题或待核实投递。"}</div>
      )}
    </details>
  );
}
const TARGET_TEXT: Record<Target, string> = { task: "任务", note: "笔记", archive: "档案" };
const shortDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("zh-CN") : "");

interface CaptureListRowProps {
  item: Capture;
  selected: boolean;
  checked: boolean;
  readOnly: boolean;
  collapsing: boolean;
  position: number;
  total: number;
  onSelect(id: string): void;
  onCheck(id: string, checked: boolean): void;
  onMenu(id: string, anchor: HTMLElement): void;
  onDelete(item: Capture, invoker: HTMLElement): void;
  onCollapsed(id: string): void;
}

const CaptureListRow = memo(function CaptureListRow({ item, selected, checked, readOnly, collapsing, position, total, onSelect, onCheck, onMenu, onDelete, onCollapsed }: CaptureListRowProps) {
  return (
    <SwipeActionRow
      variant="marked"
      returnFocus="trigger"
      data-capture-row=""
      role="listitem"
      aria-posinset={position}
      aria-setsize={total}
      selected={selected}
      label={item.title}
      disabled={readOnly || !!item.pendingConversion}
      disabledReason={item.pendingConversion ? "请先核实原转换" : "当前无法删除"}
      collapsing={collapsing}
      onCollapsed={() => onCollapsed(item.id)}
      onDelete={(invoker) => onDelete(item, invoker)}
    >
      <div
        className={`inbox-knowledge-inbox-item${selected ? " active" : ""}`}
        data-record-id={item.id}
        onContextMenu={(event) => {
          const trigger = event.currentTarget.querySelector<HTMLElement>('[data-testid="capture-item"]');
          if (!trigger) return;
          event.preventDefault();
          onMenu(item.id, trigger);
        }}
      >
        <SelectionCheckbox variant="native" label={`选择收集记录 ${item.title}`} disabled={!!item.pendingConversion} checked={checked} onChange={(value) => onCheck(item.id, value)} />
        <ContentButton
          variant="preview"
          data-testid="capture-item"
          aria-current={selected || undefined}
          onClick={() => onSelect(item.id)}
          onKeyDown={(event) => {
            if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
              event.preventDefault();
              onMenu(item.id, event.currentTarget);
            }
          }}
        >
          <div className="inbox-knowledge-inbox-item-meta">
            <span>{sourceLabel(item.source)}</span>
            <time dateTime={item.createdAt}>{shortDate(item.createdAt)}</time>
          </div>
          <strong>{item.title}</strong>
          <p>{item.body.slice(0, 90)}</p>
          {item.result ? (
            <span className="inbox-knowledge-inbox-converted">
              <Check size={12} aria-hidden /> 已转为{TARGET_TEXT[item.result.kind as Target] ?? "关联内容"}
            </span>
          ) : null}
        </ContentButton>
        <IconButton icon={ChevronDown} controlSize="compact" aria-haspopup="menu" label={`整理记录 ${item.title}`} onClick={(event) => onMenu(item.id, event.currentTarget)} />
      </div>
    </SwipeActionRow>
  );
});

interface CaptureRowsProps extends Pick<CaptureListRowProps, "readOnly" | "onSelect" | "onCheck" | "onMenu" | "onDelete" | "onCollapsed"> {
  rows: readonly Capture[];
  selected: string | null;
  checked: ReadonlySet<string>;
  goneIds: ReadonlySet<string>;
  returnId: string | null;
}

const CaptureRows = memo(function CaptureRows({ rows, selected, checked, goneIds, returnId, ...actions }: CaptureRowsProps) {
  // Each capture has its own measured height. Pinning the return target, its keyboard
  // neighbours or the last item should only mount those individual swipe controls.
  const batches = useStableRowGroups(rows, 1, 1);
  const selectedIndex = rows.findIndex((item) => item.id === selected);
  const livePositions = useMemo(() => {
    if (!goneIds.size) return null;
    const positions = new Map<string, number>();
    for (const item of rows) if (!goneIds.has(item.id)) positions.set(item.id, positions.size + 1);
    return positions;
  }, [rows, goneIds]);
  const pinnedKeys = useMemo(() => {
    const keys = new Set<number>();
    for (const { key, start, end } of batches) {
      for (let index = start; index < end; index++) {
        const id = rows[index]!.id;
        if (goneIds.has(id) || id === returnId) {
          keys.add(key);
          break;
        }
      }
    }
    return keys;
  }, [batches, rows, goneIds, returnId]);
  return (
    <VirtualRowGroups
      batches={batches}
      selectedIndex={selectedIndex}
      pinnedKeys={pinnedKeys}
      windowed={rows.length > 64}
      estimatedRowHeight={110}
      scrollSelector=".hu-resource-list"
      rowSelector="[data-capture-row]"
      groupClassName="inbox-capture-block"
      renderBatch={({ start, end }) =>
        rows
          .slice(start, end)
          .map((item, index) => (
            <CaptureListRow
              key={item.id}
              item={item}
              selected={item.id === selected}
              checked={checked.has(item.id)}
              collapsing={goneIds.has(item.id)}
              position={livePositions?.get(item.id) ?? start + index + 1}
              total={livePositions?.size ?? rows.length}
              {...actions}
            />
          ))
      }
    />
  );
});

/** 列表栏管理快速捕获与筛选，读图区显示所选记录及其操作。 */
type InboxProps = Pick<ModuleProps, "onNavigate" | "registerLeaveGuard">;

export function InboxModule(props: InboxProps) {
  const engine = useEngine();
  return <InboxWorkspace key={engine.vaultId} {...props} />;
}

function InboxWorkspace({ onNavigate, registerLeaveGuard }: InboxProps) {
  const InboxScheduleDialog = useTaskAutomationViews()?.InboxScheduleDialog;
  const capabilities = useDiscoveredCapabilities();
  const vault = useCapability<{ readOnly: boolean }>("vault.info", {});
  const quickCapture = useQuickActions().find((action) => action.id === "inbox.capture");
  const every = useCapability<Capture[]>("inbox.list", {});
  const readOnly = !!vault.error || vault.data?.readOnly !== false || !!capabilities.error || every.isError;
  const grants = useMemo(() => new Set(capabilities.data?.map(({ name }) => name)), [capabilities.data]);
  const can = (name: string) => !readOnly && grants.has(name);
  const access = useRef(can);
  useLayoutEffect(() => {
    access.current = can;
  });
  const canSchedule = can("automations.plans.createUser");
  const canConvert = (target: Target) => can("inbox.convert") && grants.has(CREATION[target]);
  const [rowMenu, setRowMenu] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const openMenu = useCallback((id: string, anchor: HTMLElement) => setRowMenu({ id, anchor }), []);
  const menu = useRetainedValue(rowMenu);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLButtonElement | null>(null);
  const [schedule, setSchedule] = useState<"open" | "closing" | null>(null);
  const engine = useEngine();
  const feedback = useWorkbenchFeedback(`inbox:${engine.vaultId}`);
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>("pending");
  const [selected, setSelected] = useState<string | null>(null);
  // 窄屏下是否停在详情：与选中身份分开保存，返回列表后选中项仍保留，展宽时不丢
  const [reading, setReading] = useState(false);
  const [revealId, setRevealId] = useState<string | null>(null);
  const externalFocus = useRef<"reading" | "returning" | null>(null);
  const [layout, setLayout] = useState<MasterDetailLayout>("split");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const activeDetail = () => mainRef.current?.querySelector('[data-layer="active"]');
  const activeNote = () => activeDetail()?.querySelector<HTMLDivElement>(".inbox-knowledge-inbox-note");
  const deleteReturnFocus = useRef<HTMLElement | null>(null);
  const { reduced } = useMotionPolicy();
  // 从图片详情返回时要交还焦点的那张图（按记录 id + 图片路径）；用过一次就清掉
  const [returned, setReturned] = useState<{ id: string; image: string } | null>(null);
  const lastIndex = useRef(0);
  const focusOrigin = useRef<{ id: string; next?: string | undefined; previous?: string | undefined } | null>(null);
  const rememberOrigin = useCallback((id: string, order: readonly Capture[]) => {
    const index = order.findIndex((row) => row.id === id);
    lastIndex.current = Math.max(0, index);
    focusOrigin.current = { id, next: index >= 0 ? order[index + 1]?.id : undefined, previous: order[index - 1]?.id };
  }, []);
  // 窄屏返回会卸载详情：把阅读位置按记录 id 记下，重开同一条时恢复；换成另一条则从顶部开始
  const readingScroll = useRef<{ id: string; top: number } | null>(null);
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const shownSource = useRetainedValue(source || null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState("");
  const quickInput = useRef<HTMLInputElement>(null);
  const quickComposing = useRef(false);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const owner = useRef<typeof engine | null>(null);
  useLayoutEffect(() => {
    owner.current = engine;
    return () => {
      owner.current = null;
    };
  }, [engine]);
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ kind: "edit"; item: Capture | null } | { kind: "filter" } | { kind: "convert"; item: Capture; target: Target } | { kind: "delete"; group: readonly Capture[] } | null>(null);
  // 新建弹窗被关闭（按钮、Esc、遮罩）时草稿留在这里，下次打开恢复；保存成功才清空
  const [captureDraft, setCaptureDraft] = useState<CaptureDraft>(EMPTY_DRAFT);
  // 弹窗收起时保留最后一次内容，让它播完退出动画再卸载
  const shown = useRetainedValue(dialog);
  const [dialogKey, setDialogKey] = useState(0);
  const openDialog = useCallback(
    (next: NonNullable<typeof dialog>) => {
      // 已知只读：删除与新建不发请求
      if (next.kind !== "filter" && (readOnly || busyRef.current)) return;
      setDialogKey((key) => key + 1);
      setError(null);
      setDialog(next);
    },
    [readOnly],
  );
  // 已获删除回执、正在收起高度的行：从计数和列表数据里立即排除，行本身保留到收起结束
  const [gone, setGone] = useState<{ item: Capture; index: number }[]>([]);
  // 业务上已删除、等列表缓存追上的 id：与行收起的 DOM 生命周期（gone）分开，直到 inbox.list 不再返回它才放手
  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(new Set());
  const [receipts, setReceipts] = useState<ReadonlyMap<string, CaptureReceipt>>(new Map());
  const [pendingGroup, setPendingGroup] = useState<ReadonlyMap<string, Capture> | null>(null);
  useEffect(() => {
    if (!every.data || !receipts.size) return;
    const versions = new Map(every.data.map(({ id, version }) => [id, version]));
    setReceipts((current) => {
      const pending = new Map([...current].filter(([id, receipt]) => receipt.previousVersions.has(versions.get(id) ?? "")));
      return pending.size === current.size ? current : pending;
    });
  }, [every.data, receipts]);
  useEffect(() => {
    if (removedIds.size === 0 || !every.data) return;
    const present = new Set(every.data.map(({ id }) => id));
    const still = [...removedIds].filter((id) => present.has(id));
    if (still.length !== removedIds.size) setRemovedIds(new Set(still));
  }, [every.data, removedIds]);
  useEffect(
    () =>
      onOpenCaptureRequest(engine, ({ id, image }) => {
        focusOrigin.current = null;
        setRevealId(id);
        externalFocus.current = "reading";
        setSelected(id);
        setReading(true);
        setReturned(image === undefined ? null : { id, image });
      }),
    [engine],
  );
  const types = useCapability<ArchiveTemplate[]>("archives.types.list", {}, { enabled: grants.has("archives.types.list") });
  const refresh = () => qc.invalidateQueries({ queryKey: [engine.vaultId, "inbox.list"] });
  const { all, byId, sources } = useMemo(() => {
    const all = (every.data ?? []).flatMap((item) => {
      if (removedIds.has(item.id)) return [];
      const pending = pendingGroup?.get(item.id);
      const receipt = receipts.get(item.id);
      return [pending ?? (receipt?.previousVersions.has(item.version) ? receipt.item : item)];
    });
    return { all, byId: new Map(all.map((item) => [item.id, item])), sources: [...new Set(all.map(({ source }) => sourceGroup(source)))] };
  }, [every.data, pendingGroup, receipts, removedIds]);
  // 选中项按全量列表查找：处理后它会离开当前状态分组，但详情仍需显示（并提供撤销）
  const cur = selected === null || every.isError ? null : (byId.get(selected) ?? null);
  const goneIds = useMemo(() => new Set(gone.map(({ item }) => item.id)), [gone]);
  const lists = useMemo(() => {
    const term = query.trim().toLowerCase();
    const grouped: Record<Status, Capture[]> = { pending: [], processed: [], dismissed: [] };
    for (const item of all.toReversed()) {
      if (matchesFilter(item, source, term)) grouped[item.status].push(item);
    }
    return grouped;
  }, [all, source, query]);
  const items = lists[status];
  // Reconcile selection against the entire filtered queue, including virtual rows outside the DOM.
  const selectedGroup = useMemo(() => items.filter((item) => checked.has(item.id) && !item.pendingConversion), [items, checked]);
  useLayoutEffect(() => {
    if (!every.data || every.isError || selectedGroup.length === checked.size) return;
    setChecked(new Set(selectedGroup.map(({ id }) => id)));
  }, [selectedGroup, checked.size, every.data, every.isError]);
  // Row callbacks read the committed selection and order without changing identity on every click.
  const origin = focusOrigin.current;
  const returnId = [origin?.id ?? selected, origin?.next, origin?.previous].find((id) => id && items.some((item) => item.id === id)) ?? items[Math.min(lastIndex.current, items.length - 1)]?.id ?? null;
  const listState = useRef({ selected, items, returnId });
  useLayoutEffect(() => {
    listState.current = { selected, items, returnId };
  }, [selected, items, returnId]);
  // 宽屏进入收件箱默认选中第一条，右侧直接显示详情；窄屏停在列表，不自动推入详情
  const firstId = items[0]?.id ?? null;
  useLayoutEffect(() => {
    if (every.isError || !every.data) return;
    if (layout === "split" && !selected && firstId) setSelected((current) => current ?? firstId);
    if (selected && !cur && !revealId && !every.isFetching) {
      setSelected(returnId);
      setReading(false);
    }
  }, [layout, selected, cur, firstId, every.data, every.isError, every.isFetching, returnId, revealId]);

  // 记录里的图片：打开 Notes 的图片详情时带上来源（共享过渡 + 返回收集记录并交还焦点）；其余路径照旧直接请求 Notes 打开
  const openFromRecord = (target: string) => {
    const record = cur;
    const path = target.replace(/#.*$/, "");
    if (!record || !onNavigate || !IMAGE_PATH.test(path)) {
      requestOpenPath(target);
      onNavigate?.("notes");
      return;
    }
    const vaultId = engine.vaultId;
    const origin: OpenOrigin = {
      vaultId,
      backLabel: "返回收集记录",
      restore: () => {
        const arrived = awaitImageArrival(imageArrivalKey("record", vaultId, path));
        requestOpenCapture(engine, record.id, path);
        onNavigate("inbox");
        return arrived;
      },
    };
    runSharedImageTransition({
      source: recordImage(activeNote() ?? null, path),
      reduced,
      update: () => {
        const arrived = awaitImageArrival(imageArrivalKey("detail", vaultId, path));
        requestOpenPath(target, false, origin);
        onNavigate("notes");
        return arrived;
      },
    });
  };

  // 从图片详情返回：等记录里的那张图出现，向共享过渡报到并把焦点还给它；等不到就停在详情标题
  useEffect(() => {
    if (!returned || cur?.id !== returned.id) return;
    const key = imageArrivalKey("record", engine.vaultId, returned.image);
    const settle = (image: HTMLImageElement | null) => {
      announceImageArrival(key, image);
      const target = image ? (image.closest<HTMLElement>("a[href], button") ?? image) : activeDetail()?.querySelector<HTMLElement>("[data-detail-focus]");
      if (target && target === image && !image.hasAttribute("tabindex")) image.tabIndex = -1;
      target?.focus();
      setReturned(null);
    };
    const note = activeNote();
    const found = recordImage(note ?? null, returned.image);
    if (found) {
      settle(found);
      return;
    }
    if (!note) return;
    const observer = new MutationObserver(() => {
      const image = recordImage(note, returned.image);
      if (!image) return;
      observer.disconnect();
      window.clearTimeout(timer);
      settle(image);
    });
    const timer = window.setTimeout(() => {
      observer.disconnect();
      settle(null);
    }, 2000);
    observer.observe(note, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [returned, cur?.id, engine]);

  useLayoutEffect(() => {
    const memory = readingScroll.current;
    if (reading && selected !== null && memory?.id === selected && mainRef.current) mainRef.current.scrollTop = memory.top;
  }, [reading, selected]);

  const clearSelection = () => {
    setRevealId(null);
    externalFocus.current = null;
    setSelected(null);
    setReading(false);
  };
  const changeFilter = (nextQuery: string, nextSource: string) => {
    setQuery(nextQuery);
    setSource(nextSource);
    setChecked(new Set());
    if (cur && (cur.status !== status || !matchesFilter(cur, nextSource, nextQuery.trim().toLowerCase()))) {
      focusOrigin.current = null;
      clearSelection();
    }
  };
  const select = useCallback(
    (id: string) => {
      const { selected, items } = listState.current;
      setRevealId(null);
      setListError(null);
      setReturned(null);
      setError(null);
      if (id !== selected) {
        readingScroll.current = null;
        if (mainRef.current) mainRef.current.scrollTop = 0;
      }
      rememberOrigin(id, items);
      externalFocus.current = null;
      setSelected(id);
      setReading(true);
    },
    [rememberOrigin],
  );
  useWebSelection(
    "inbox",
    reading ? selected : null,
    (id) => {
      if (id && byId.has(id)) {
        select(id);
        setRevealId(id);
        externalFocus.current = "reading";
      } else clearSelection();
    },
    every.isSuccess,
  );
  // 触发行已离开当前分组（归档、转换）时，焦点落到同组相邻行，列表空了就落到「新建」
  const resolveReturnFocus = useCallback(() => {
    const panel = rootRef.current?.querySelector('[role="tabpanel"]:not([inert])');
    const target = Array.from(panel?.querySelectorAll<HTMLElement>("[data-record-id]") ?? []).find((row) => row.dataset.recordId === listState.current.returnId);
    return target?.querySelector<HTMLElement>('[data-testid="capture-item"]') ?? (quickInput.current?.disabled ? searchRef.current : quickInput.current) ?? null;
  }, []);
  useLayoutEffect(() => {
    if (!revealId || selected !== revealId) return;
    const item = byId.get(revealId);
    if (!item) return;
    if (item.status !== status || !matchesFilter(item, source, query.trim().toLowerCase())) {
      setStatus(item.status);
      setSource("");
      setQuery("");
      setChecked(new Set());
      return;
    }
    rememberOrigin(item.id, items);
    if (layout === "split" || !reading) resolveReturnFocus()?.scrollIntoView?.({ block: "nearest" });
    setRevealId(null);
  }, [revealId, selected, byId, status, source, query, items, layout, reading, rememberOrigin, resolveReturnFocus]);
  useLayoutEffect(() => {
    if (!reading && externalFocus.current === "returning") {
      externalFocus.current = null;
      const target = resolveReturnFocus();
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: "nearest" });
    }
  }, [reading, resolveReturnFocus]);
  const finishGone = useCallback(
    (id: string) => {
      setGone((rows) => rows.filter(({ item }) => item.id !== id));
      // 删除确认关闭后焦点原本回到这一行的按钮；行收起卸载后补到相邻行或「新建」，不落到 body
      queueMicrotask(() => {
        const active = document.activeElement;
        if (!active || active === document.body) resolveReturnFocus()?.focus({ preventScroll: true });
      });
    },
    [resolveReturnFocus],
  );
  const checkRow = useCallback((id: string, checked: boolean) => {
    setChecked((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const deleteRow = useCallback(
    (item: Capture, invoker: HTMLElement) => {
      deleteReturnFocus.current = invoker;
      rememberOrigin(item.id, listState.current.items);
      openDialog({ kind: "delete", group: [item] });
    },
    [openDialog, rememberOrigin],
  );

  async function write(reportError: (message: string | null) => void, run: () => Promise<void>): Promise<boolean> {
    if (busyRef.current || readOnly || owner.current !== engine) return false;
    busyRef.current = true;
    setBusy(true);
    reportError(null);
    try {
      await run();
      return true;
    } catch (error) {
      if (owner.current === engine) reportError(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      busyRef.current = false;
      if (owner.current === engine) {
        setBusy(false);
        void refresh();
      }
    }
  }

  function applyReceipts(changes: readonly CaptureChange[]) {
    if (owner.current !== engine || !changes.length) return;
    setReceipts((current) => {
      const next = new Map(current);
      for (const { before, after } of changes) {
        if (before.version === after.version) continue;
        const prior = next.get(before.id);
        const predecessors = prior?.item.version === before.version ? prior.previousVersions : [];
        next.set(before.id, { item: after, previousVersions: new Set([...predecessors, before.version]) });
      }
      return next;
    });
    // Only mounted controls have a visual exit. Checked records outside the window
    // still receive the same receipts and immediately leave the logical count.
    const mounted = new Set(Array.from(rootRef.current?.querySelectorAll<HTMLElement>('[role="tabpanel"]:not([inert]) [data-record-id]') ?? [], (row) => row.dataset.recordId));
    const changedIds = new Set(changes.map(({ before }) => before.id));
    const positions = new Map(items.map((item, index) => [item.id, index]));
    setGone((current) => {
      const next = current.filter(({ item }) => !changedIds.has(item.id));
      for (const { before, after } of changes) {
        const index = positions.get(before.id);
        if (after.status !== before.status && index !== undefined && status === before.status && mounted.has(before.id)) next.push({ item: before, index });
      }
      return next.toSorted((a, b) => a.index - b.index);
    });
  }

  async function changeCapture(capability: string, before: Capture, fields: object = {}): Promise<CaptureChange> {
    if (owner.current !== engine || !access.current(capability)) throw new Error("当前没有此操作的写入权限。");
    const receipt = await engine.call<Partial<Capture>>(capability, { id: before.id, expectedVersion: before.version, ...fields }, { write: true });
    if (receipt.id !== before.id || !receipt.version || !receipt.status) throw new Error("写入回执不完整，请刷新后核对记录。");
    return { before, after: { ...before, ...(capability === "inbox.update" ? fields : {}), ...receipt } };
  }

  function reportListError(message: string | null) {
    setListError(message);
    if (message) feedback(message, "error");
  }

  async function changeGroup(capability: "inbox.dismiss" | "inbox.restore", group: readonly Capture[]) {
    const changes: CaptureChange[] = [];
    const failures: string[] = [];
    // Engine events may refresh the query while the group is in flight. Keep the original rows
    // until the group has receipts, so successful rows collapse and counts change together.
    setPendingGroup(new Map(group.map((item) => [item.id, item])));
    try {
      const batchSize = 8;
      for (let index = 0; index < group.length && owner.current === engine; index += batchSize) {
        const results = await Promise.allSettled(group.slice(index, index + batchSize).map((item) => changeCapture(capability, item)));
        results.forEach((result, offset) => {
          if (result.status === "fulfilled") changes.push(result.value);
          else {
            const item = group[index + offset]!;
            failures.push(`「${item.title}」${result.reason instanceof Error ? result.reason.message : "写入失败"}`);
          }
        });
      }
      applyReceipts(changes);
      if (failures.length && owner.current === engine) {
        reportListError(`${failures.length} 条记录未能${capability === "inbox.dismiss" ? "归档" : "恢复"}。${failures.slice(0, 3).join("、")}。请核对后重试。`);
      }
      return changes;
    } finally {
      if (owner.current === engine) setPendingGroup(null);
    }
  }

  function archive(group: readonly Capture[]) {
    if (!group.length) return;
    void write(reportListError, async () => {
      const changes = await changeGroup("inbox.dismiss", group);
      if (owner.current !== engine || !changes.length) return;
      const archived = changes.map(({ after }) => after);
      const completed = new Set(archived.map(({ id }) => id));
      setChecked((current) => new Set([...current].filter((id) => !completed.has(id))));
      feedback(archived.length === 1 ? "记录已归档" : `已归档 ${archived.length} 条记录`, "success", {
        duration: 5000,
        action: {
          label: "撤销",
          onClick: (event) => {
            if (busyRef.current) {
              event.preventDefault();
              return;
            }
            void write(reportListError, async () => {
              const restored = await changeGroup("inbox.restore", archived);
              if (owner.current === engine && restored.length) feedback(`已恢复 ${restored.length} 条收集记录`);
            });
          },
        },
      });
    });
  }

  const liveConvert = dialog?.kind === "convert" ? byId.get(dialog.item.id) : undefined;
  const readyForConversion = (target: Target) => canConvert(target) && (target !== "archive" || (grants.has("archives.types.list") && grants.has("vault.list")));
  const checking = dialog?.kind === "convert" && (dialog.item.pendingConversion === dialog.target || liveConvert?.pendingConversion === dialog.target || liveConvert?.result?.kind === dialog.target);
  const noTypes = !types.error && !!types.data && types.data.length === 0;
  const canArchive = readyForConversion("archive") && !types.error && !!types.data?.length;
  const missingTargets = (["task", "note", "archive"] as const).filter((target) => !readyForConversion(target));
  const menuItem = menu && !every.isError ? items.find((item) => item.id === menu.id) : undefined;
  const menuTarget = menuItem?.pendingConversion;
  const openConversion = (item: Capture, target: Target) => {
    select(item.id);
    openDialog({ kind: "convert", item, target });
  };

  function restore(group: readonly Capture[]) {
    if (!group.length) return;
    void write(reportListError, async () => {
      const changes = await changeGroup("inbox.restore", group);
      if (owner.current !== engine || !changes.length) return;
      const processed = changes.filter(({ after }) => after.status === "processed").length;
      feedback(`已还原 ${changes.length} 条记录 · 待处理 ${changes.length - processed} · 已整理 ${processed}`);
    });
  }

  function revealCreated(id: string) {
    externalFocus.current = null;
    setStatus("pending");
    changeFilter("", "");
    focusOrigin.current = null;
    readingScroll.current = null;
    setSelected(id);
    setReading(false);
    setRevealId(id);
  }

  const rowsOf = (s: Status) => {
    if (!gone.length) return lists[s];
    const rows = lists[s].slice();
    for (const { item, index } of gone) {
      if (item.status === s && matchesFilter(item, source, query.trim().toLowerCase()) && !rows.some(({ id }) => id === item.id)) {
        rows.splice(Math.min(index, rows.length), 0, item);
      }
    }
    return rows;
  };
  const renderList = (s: Status) => {
    const list = lists[s];
    if (every.isPending)
      return (
        <div className="inbox-skeleton" role="status" aria-label="正在读取收件箱">
          {Array.from({ length: 4 }, (_, index) => (
            <div className="hu-skeleton" key={index} />
          ))}
        </div>
      );
    if (every.isError)
      return (
        <div role="alert">
          <EmptyState
            icon={Inbox}
            title="无法读取收件箱"
            action={
              <Button controlSize="compact" onClick={() => void every.refetch()}>
                重试读取
              </Button>
            }
          />
        </div>
      );
    return (
      <div className="inbox-knowledge-inbox-panel">
        <div className={controlMotion.reveal} data-visible={selectedGroup.length && s === status ? "" : undefined} inert={!selectedGroup.length || s !== status}>
          <div>
            <div className="inbox-knowledge-inbox-bulk" role="group" aria-label="所选记录">
              <span role="status">已选 {selectedGroup.length} 条</span>
              <Button controlSize="compact" variant="ghost" disabled={busy} title="选择当前筛选范围内全部可处理记录" onClick={() => setChecked(new Set(list.filter((item) => !item.pendingConversion).map(({ id }) => id)))}>
                全选
              </Button>
              {s === "dismissed" ? (
                <Button controlSize="compact" icon={RotateCcw} disabled={!can("inbox.restore")} loading={busy} onClick={() => restore(selectedGroup)}>
                  还原
                </Button>
              ) : (
                <Button controlSize="compact" icon={Archive} disabled={!can("inbox.dismiss")} loading={busy} onClick={() => archive(selectedGroup)}>
                  归档
                </Button>
              )}
              <Button
                controlSize="compact"
                variant="danger"
                disabled={!can("inbox.delete") || busy || !selectedGroup.length}
                onClick={(event) => {
                  deleteReturnFocus.current = event.currentTarget;
                  if (selectedGroup[0]) rememberOrigin(selectedGroup[0].id, items);
                  openDialog({ kind: "delete", group: selectedGroup });
                }}
              >
                删除
              </Button>
              <IconButton
                icon={X}
                label="取消选择"
                controlSize="compact"
                disabled={busy}
                onClick={() => {
                  setChecked(new Set());
                  resolveReturnFocus()?.focus({ preventScroll: true });
                }}
              />
            </div>
          </div>
        </div>
        <div className="hu-resource-list">
          <CaptureRows
            rows={rowsOf(s)}
            returnId={s === status ? returnId : null}
            selected={selected}
            checked={checked}
            goneIds={goneIds}
            readOnly={!can("inbox.delete") || busy}
            onMenu={openMenu}
            onSelect={select}
            onCheck={checkRow}
            onDelete={deleteRow}
            onCollapsed={finishGone}
          />
          {list.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title={query || source ? "没有匹配的内容" : s === "pending" ? "收件箱已清空" : "暂无记录"}
              hint={query ? "试试其他关键词。" : source ? "这个来源下没有匹配的记录，可以换一个来源。" : s === "pending" ? "现在可以安心专注于真正重要的事情。" : "处理后的记录会保留在这里。"}
              action={
                query || source ? (
                  <Button
                    variant="ghost"
                    controlSize="compact"
                    onClick={() => {
                      changeFilter("", "");
                      searchRef.current?.focus();
                    }}
                  >
                    {query ? "清空搜索" : "清除筛选"}
                  </Button>
                ) : s === "pending" && can("inbox.capture") ? (
                  <Button variant="ghost" controlSize="compact" onClick={() => quickInput.current?.focus()}>
                    捕获新想法
                  </Button>
                ) : null
              }
            />
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div ref={rootRef} className="hu-module-layout inbox-module" data-control-hit-box="" data-testid="inbox-module">
      <MasterDetailPane
        breakpoint={820}
        masterWidth="clamp(290px, 29%, 385px)"
        className={selected !== null && reading ? "inbox-reading-pane" : ""}
        open={selected !== null && reading}
        backLabel={t.title}
        onBack={() => {
          if (externalFocus.current === "reading") externalFocus.current = "returning";
          if (selected && !items.some((item) => item.id === selected)) {
            setSelected(returnId);
            readingScroll.current = null;
          }
          setReading(false);
        }}
        onLayoutChange={setLayout}
        resolveReturnFocus={resolveReturnFocus}
        testId="inbox-pane"
        master={
          <aside className="inbox-knowledge-inbox-list" aria-label={t.title}>
            <header className="inbox-list-head">
              <div className="inbox-list-head-row">
                <h1>{t.title}</h1>
                {quickCapture && <IconButton icon={Plus} label="快速捕获" data-testid="inbox-quick-capture" aria-haspopup="dialog" onClick={(event) => quickCapture.open(event.currentTarget)} />}
                {InboxScheduleDialog && canSchedule ? (
                  <>
                    <IconButton ref={setMenuAnchor} icon={MoreHorizontal} label="收件箱更多操作" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} />
                    <ActionMenu anchor={menuAnchor} label="收件箱更多操作" align="end" open={menuOpen} onOpenChange={setMenuOpen} items={[{ id: "schedule", label: "安排整理提醒", run: () => setSchedule("open") }]} />
                  </>
                ) : null}
              </div>
              <EntryForm
                onSubmit={(event) => {
                  event.preventDefault();
                  const body = draft.trim();
                  if (!can("inbox.capture") || !body || quickComposing.current) return;
                  const submitted = draft;
                  quickInput.current?.focus();
                  void write(reportListError, async () => {
                    const created = await engine.call<Capture>("inbox.capture", { body }, { write: true });
                    if (owner.current === engine) {
                      revealCreated(created.id);
                      setDraft((current) => (current === submitted ? "" : current));
                      feedback("已收进收件箱");
                    }
                  });
                }}
              >
                <EntryInput
                  ref={quickInput}
                  aria-label="快速捕获想法"
                  placeholder={t.placeholder}
                  value={draft}
                  disabled={!can("inbox.capture")}
                  onChange={(event) => setDraft(event.target.value)}
                  onCompositionStart={() => {
                    quickComposing.current = true;
                  }}
                  onCompositionEnd={() => {
                    quickComposing.current = false;
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && (event.repeat || quickComposing.current || event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault();
                  }}
                />
                <Button type="submit" data-control-hit-box="" variant="primary" aria-label="收集" title="收集" icon={ArrowRight} loading={busy} disabled={!can("inbox.capture") || !draft.trim()} />
              </EntryForm>
              <Button
                variant="primary"
                controlSize="compact"
                aria-haspopup="dialog"
                disabled={!can("inbox.capture") || busy}
                title={readOnly ? "当前 Vault 为只读" : undefined}
                onClick={() => {
                  if (draft.trim()) setCaptureDraft((current) => (current.body ? current : { ...current, body: draft }));
                  openDialog({ kind: "edit", item: null });
                }}
              >
                展开完整编辑
              </Button>
              {status === "pending" ? <InboxAttention onNavigate={onNavigate} /> : null}
              {vault.error || capabilities.error ? <Banner tone="danger">无法核实资料库写入权限，请重新连接。</Banner> : null}
              {listError ? <Banner tone="danger">{listError}</Banner> : null}
            </header>
            <SwipeCategoryBar<Status>
              testId="inbox-categories"
              animateCounts
              label="收集状态"
              value={status}
              onChange={(s) => {
                focusOrigin.current = null;
                setStatus(s);
                clearSelection();
                setChecked(new Set());
              }}
              categories={STATUSES.map((s) => ({ value: s, label: t.statuses[s], ...(!every.isError && !every.isPending && { count: lists[s].length }) }))}
              toolbar={
                <div className="inbox-knowledge-inbox-filters" data-control-toolbar="">
                  <SearchBox inputRef={searchRef} value={query} onChange={(value) => changeFilter(value, source)} placeholder="搜索收集内容…" />
                  <IconButton icon={ListFilter} label="筛选" aria-haspopup="dialog" aria-expanded={dialog?.kind === "filter"} onClick={() => openDialog({ kind: "filter" })} />
                  <div className={`inbox-source-reveal ${controlMotion.reveal}`} data-visible={source ? "" : undefined} inert={!source}>
                    <div>
                      {shownSource ? (
                        <ContentButton
                          variant="chip"
                          tone="accent"
                          aria-label={`清除来源筛选：${sourceLabel(shownSource)}`}
                          onClick={() => {
                            changeFilter(query, "");
                            searchRef.current?.focus();
                          }}
                        >
                          <span>来源：{sourceLabel(shownSource)}</span>
                          <X size={12} aria-hidden />
                        </ContentButton>
                      ) : null}
                    </div>
                  </div>
                </div>
              }
              renderPanel={renderList}
            />
          </aside>
        }
        detail={
          <section
            ref={mainRef}
            className="hu-view-content inbox-knowledge-inbox-main"
            onScroll={(event) => {
              if (selected !== null) readingScroll.current = { id: selected, top: event.currentTarget.scrollTop };
            }}
          >
            <CrossfadeSwitch
              activeKey={cur?.id ?? "empty"}
              mode={layout === "split" && !returned ? "peer" : "instant"}
              panes={[
                {
                  key: cur?.id ?? "empty",
                  node: cur ? (
                    <article className="inbox-knowledge-inbox-detail" data-detail-capture-id={cur.id}>
                      <div className="inbox-detail-crumb" aria-hidden="true">
                        <Inbox size={14} /> 收件箱 <ChevronRight size={12} /> 收集记录
                      </div>
                      <div className="hu-knowledge-inbox-detail-meta">
                        <Badge tone={cur.status === "pending" ? "violet" : cur.status === "processed" ? "success" : "neutral"}>{t.statuses[cur.status]}</Badge>
                        <span>{sourceLabel(cur.source)}</span>
                        {cur.createdAt ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <time dateTime={cur.createdAt}>{new Date(cur.createdAt).toLocaleString("zh-CN")}</time>
                          </>
                        ) : null}
                      </div>
                      <h2 tabIndex={-1} data-detail-focus className="inbox-knowledge-inbox-detail-title">
                        {cur.title}
                      </h2>
                      <div className="inbox-knowledge-inbox-note">
                        <CaptureReader item={cur} onOpen={openFromRecord} />
                      </div>
                      <div className="inbox-reader-actions">
                        {cur.status === "dismissed" ? (
                          <Button icon={RotateCcw} disabled={!can("inbox.restore")} loading={busy} onClick={() => restore([cur])}>
                            {t.restore}
                          </Button>
                        ) : (
                          <Button icon={Archive} disabled={!can("inbox.dismiss") || Boolean(cur.pendingConversion)} loading={busy} onClick={() => archive([cur])}>
                            {t.dismiss}
                          </Button>
                        )}
                        <IconButton icon={Trash2} label="删除收集记录" disabled={!can("inbox.delete") || !!cur.pendingConversion || busy} onClick={(event) => deleteRow(cur, event.currentTarget)} />
                        <IconButton icon={Pencil} label="编辑收集条目" disabled={!can("inbox.update") || !!cur.pendingConversion || busy} onClick={() => openDialog({ kind: "edit", item: cur })} />
                      </div>
                      {error && !dialog ? <Banner tone="danger">{error}</Banner> : null}
                      {cur.status === "pending" && cur.pendingConversion ? (
                        <div className="inbox-conversion-status">
                          <p role="status">转为{TARGET_TEXT[cur.pendingConversion]}的结果待核实。</p>
                          <Button
                            variant="primary"
                            disabled={!can("inbox.convert") || busy}
                            onClick={() => {
                              const target = cur.pendingConversion;
                              if (target) openDialog({ kind: "convert", item: cur, target });
                            }}
                          >
                            核实原转换
                          </Button>
                        </div>
                      ) : null}
                      {cur.status === "pending" && !cur.pendingConversion ? (
                        <div className="inbox-conversion-status">
                          <Button variant="primary" icon={CircleCheck} disabled={!canConvert("task") || busy} onClick={() => openConversion(cur, "task")}>
                            {t.toTask}
                          </Button>
                          <Button variant="ghost" icon={FileText} disabled={!canConvert("note") || busy} onClick={() => openConversion(cur, "note")}>
                            {t.toNote}
                          </Button>
                          <Button variant="ghost" icon={Archive} disabled={!canArchive || busy} title={noTypes ? t.noArchiveType : undefined} onClick={() => openConversion(cur, "archive")}>
                            {t.toArchive}
                          </Button>
                        </div>
                      ) : null}
                      {cur.status === "pending" && !cur.pendingConversion && !capabilities.isPending && missingTargets.length > 0 && (
                        <p className="small muted">{readOnly ? "当前资料库不可写。" : `暂不能转为${missingTargets.map((target) => TARGET_TEXT[target]).join("、")}，请检查插件状态和写入权限。`}</p>
                      )}
                      {cur.status === "pending" && !cur.pendingConversion && types.error && (
                        <Banner tone="danger" action={<Button onClick={() => void types.refetch()}>重试</Button>}>
                          无法读取档案类型。{types.error.message}
                        </Banner>
                      )}
                      {cur.status === "pending" && !cur.pendingConversion && noTypes && onNavigate ? (
                        <Button
                          variant="ghost"
                          icon={ArrowUpRight}
                          onClick={() => {
                            requestOpenPath(`${ARCHIVE_ROOT}/`, true);
                            onNavigate("notes");
                          }}
                        >
                          打开档案类型
                        </Button>
                      ) : null}
                      {cur.result ? (
                        <div className="inbox-converted-result">
                          <span className={`inbox-knowledge-result-check ${controlMotion.popIn}`} key={cur.version}>
                            <Check size={22} aria-hidden />
                          </span>
                          <div>
                            <h3>{t.processed}</h3>
                            <ConvertedTarget result={cur.result} onNavigate={onNavigate} />
                            {cur.status === "processed" && (
                              <Button
                                variant="ghost"
                                controlSize="compact"
                                icon={Undo2}
                                disabled={!can("inbox.undo")}
                                loading={busy}
                                onClick={() =>
                                  void write(setError, async () => {
                                    applyReceipts([await changeCapture("inbox.undo", cur)]);
                                    if (owner.current === engine) feedback("已撤销处理，原内容仍保留");
                                  })
                                }
                              >
                                {t.undo}
                              </Button>
                            )}
                          </div>
                        </div>
                      ) : null}
                    </article>
                  ) : (
                    <EmptyState icon={Inbox} title="选择一条收集内容" />
                  ),
                },
              ]}
            />
          </section>
        }
      />
      {menu && menuItem && (
        <ActionMenu
          label={`整理记录 ${menuItem.title}`}
          anchor={menu.anchor}
          open={!!rowMenu}
          onOpenChange={(open) => {
            if (!open) setRowMenu(null);
          }}
          items={[
            { id: "edit", icon: Pencil, label: "编辑收集条目", disabled: busy || !!menuTarget || !can("inbox.update"), run: () => openDialog({ kind: "edit", item: menuItem }) },
            ...(menuTarget
              ? [{ id: "check", label: "核实原转换", disabled: busy || !can("inbox.convert"), run: () => openConversion(menuItem, menuTarget) }]
              : menuItem.status === "pending"
                ? (["task", "note", "archive"] as const).map((target) => ({
                    id: target,
                    label: "转为" + TARGET_TEXT[target],
                    disabled: busy || (target === "archive" ? !canArchive : !canConvert(target)),
                    run: () => openConversion(menuItem, target),
                  }))
                : []),
            menuItem.status === "dismissed"
              ? { id: "restore", icon: RotateCcw, label: "还原", disabled: busy || !can("inbox.restore"), run: () => restore([menuItem]) }
              : { id: "archive-record", icon: Archive, label: t.dismiss, disabled: busy || !!menuTarget || !can("inbox.dismiss"), run: () => archive([menuItem]) },
            { id: "delete", icon: Trash2, label: "删除记录", tone: "danger", disabled: busy || !!menuTarget || !can("inbox.delete"), run: () => deleteRow(menuItem, menu.anchor) },
          ]}
        />
      )}
      {schedule && InboxScheduleDialog ? (
        <InboxScheduleDialog
          open={schedule === "open"}
          registerLeaveGuard={registerLeaveGuard}
          onClose={() => setSchedule("closing")}
          onClosed={() => {
            setSchedule(null);
            if (!document.activeElement || document.activeElement === document.body) menuAnchor?.focus({ preventScroll: true });
          }}
          onSaved={() => {
            setSchedule("closing");
            feedback("收件箱整理提醒已保存，可在自动化中启用。");
          }}
        />
      ) : null}
      {shown?.kind === "edit" ? (
        <EditDialog
          key={`edit-${dialogKey}`}
          open={dialog?.kind === "edit"}
          error={error}
          writable={can(shown.item ? "inbox.update" : "inbox.capture")}
          item={shown.item}
          draft={captureDraft}
          onDraft={setCaptureDraft}
          onClose={() => {
            setError(null);
            setDialog(null);
          }}
          onSave={({ title, body }) =>
            write(setError, async () => {
              if (shown.item) {
                const current = await changeCapture("inbox.update", shown.item, { title, body });
                applyReceipts([current]);
              } else {
                if (!access.current("inbox.capture")) throw new Error("当前没有收集权限。");
                const created = await engine.call<Capture>("inbox.capture", { ...(title.trim() && { title }), body }, { write: true });
                if (owner.current === engine) revealCreated(created.id);
              }
              if (owner.current !== engine) return;
              if (!shown.item) {
                setCaptureDraft(EMPTY_DRAFT);
                setDraft((current) => (current === captureDraft.body ? "" : current));
              }
              setDialog(null);
            })
          }
        />
      ) : null}
      {shown?.kind === "filter" ? (
        <FilterDialog
          key={`filter-${dialogKey}`}
          open={dialog?.kind === "filter"}
          query={query}
          source={source}
          sources={sources}
          onClose={() => setDialog(null)}
          onApply={(term, next) => {
            changeFilter(term, next);
            setDialog(null);
          }}
        />
      ) : null}
      {shown?.kind === "convert" ? (
        <ConvertDialog
          key={`convert-${dialogKey}`}
          open={dialog?.kind === "convert"}
          error={error}
          item={shown.item}
          target={shown.target}
          types={types.data ?? []}
          canSubmit={!!liveConvert && !every.isError && (checking ? can("inbox.convert") : liveConvert.status === "pending" && !liveConvert.pendingConversion && (shown.target === "archive" ? canArchive : canConvert(shown.target)))}
          refreshTypes={() => void types.refetch()}
          onClose={() => {
            setError(null);
            setDialog(null);
          }}
          checking={checking}
          resolveReturnFocus={() => (byId.get(shown.item.id)?.status === "pending" ? null : (activeDetail()?.querySelector<HTMLElement>("[data-detail-focus]") ?? resolveReturnFocus()))}
          onSubmit={(fields, resume) =>
            write(setError, async () => {
              const current = liveConvert ?? shown.item;
              const lostArchiveAccess = shown.target === "archive" && (!access.current("archives.types.list") || !access.current("vault.list"));
              if (!resume && (lostArchiveAccess || !access.current(CREATION[shown.target]) || current.status !== "pending" || current.pendingConversion)) {
                throw new Error("请检查来源状态和目标写入权限。");
              }
              if (!resume && (current.title !== shown.item.title || current.body !== shown.item.body || current.source !== shown.item.source)) {
                throw new Error("来源已变化，请重新打开并核对内容。");
              }
              let change: CaptureChange;
              try {
                change = await changeCapture("inbox.convert", current, {
                  target: shown.target,
                  fields,
                  ...(resume && { resume: true }),
                });
              } catch (failure) {
                const details = failure instanceof Error && "details" in failure ? failure.details : null;
                if (owner.current === engine && details && typeof details === "object" && "outcome" in details && details.outcome === "unknown") {
                  // The service has bound a target. Even before the list refresh, only resume that intent.
                  setDialog({ ...shown, item: { ...shown.item, pendingConversion: shown.target } });
                }
                throw failure;
              }
              if (change.after.status !== "processed" || change.after.result?.kind !== shown.target) {
                throw new Error("尚未收到正确的关联目标，请刷新后核实原转换。");
              }
              applyReceipts([change]);
              if (owner.current === engine) {
                setDialog(null);
                feedback("已转为" + TARGET_TEXT[shown.target] + "，可在已整理中查看");
              }
            })
          }
        />
      ) : null}
      {dialog?.kind === "delete" ? (
        <SystemDeleteDialog
          capability="inbox.delete"
          entries={dialog.group.map(({ path, title, id, version }) => ({ path, title, input: { id, expectedVersion: version } }))}
          description={`本次选择了 ${dialog.group.length} 条收件记录。此前转换生成的笔记、任务或档案会保留。`}
          returnFocusRef={deleteReturnFocus}
          beforeDelete={async () => {
            if (!access.current("inbox.delete")) throw new Error("删除权限已变化，请重新确认。");
            return true;
          }}
          onClose={() => {
            setDialog(null);
            if (document.activeElement === document.body || deleteReturnFocus.current?.closest("[inert]")) resolveReturnFocus()?.focus();
          }}
          onSettled={() => void refresh()}
          onRemoved={({ path }) => {
            const removed = dialog.group.find((item) => item.path === path);
            if (!removed || owner.current !== engine) return;
            const index = items.findIndex((item) => item.id === removed.id);
            setRemovedIds((ids) => new Set(ids).add(removed.id));
            if (index >= 0 && rootRef.current) {
              const mounted = Array.from(rootRef.current.querySelectorAll<HTMLElement>("[data-record-id]")).some((row) => row.dataset.recordId === removed.id);
              if (mounted) setGone((rows) => (rows.some(({ item }) => item.id === removed.id) ? rows : [...rows, { item: removed, index }].sort((a, b) => a.index - b.index)));
            }
            if (removed.id === selected) clearSelection();
          }}
          testId="inbox-delete-dialog"
        />
      ) : null}
    </div>
  );
}

function ConvertedTarget({ result, onNavigate }: { result: NonNullable<Capture["result"]>; onNavigate: ModuleProps["onNavigate"] }) {
  const { kind, id } = result;
  const task = useCapability<{ title: string }>("tasks.read", { id }, { enabled: kind === "task" });
  const notes = useCapability<{ id: string | null; title: string; path: string }[]>("notes.list", { filter: "all" }, { enabled: kind === "note" });
  const archive = useCapability<ArchiveDetailDto>("archives.read", { path: id }, { enabled: kind === "archive" });
  const note = kind === "note" ? notes.data?.find((entry) => entry.id === id) : undefined;
  const lookup = kind === "task" ? task : kind === "archive" ? archive : notes;
  const destination = lookup.error ? undefined : kind === "task" ? task.data?.title : kind === "archive" ? archive.data?.name : note?.title;
  const pending = kind === "task" ? task.isPending : kind === "archive" ? archive.isPending : notes.isPending;
  // Browser history restores a file selection. A folder request alone can
  // leave the narrow Notes drawer covering the record after navigation.
  const record = archive.data;
  const path = kind === "archive" ? (record?.version ? record.path + "index.md" : record?.path) : note?.path;
  const label = TARGET_TEXT[kind as Target] ?? "关联内容";
  return (
    <>
      <p>{destination ? `已转为${label} · ${destination}` : pending ? `正在读取原${label}…` : `原${label}暂不可用`}</p>
      {lookup.error && (
        <Button controlSize="compact" onClick={() => void lookup.refetch()}>
          重新读取{label}
        </Button>
      )}
      {destination && onNavigate ? (
        <Button
          variant="ghost"
          controlSize="compact"
          icon={ArrowUpRight}
          onClick={() => {
            if (kind === "task") {
              requestOpenTask(id);
              onNavigate("tasks");
            } else if (path) {
              requestOpenPath(path, true);
              onNavigate("notes");
            }
          }}
        >
          打开原{label}
        </Button>
      ) : null}
    </>
  );
}

const IMAGE_PATH = /\.(png|jpe?g|gif|webp|bmp|svg|avif|ico)$/i;
const IMAGE_MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", svg: "image/svg+xml", avif: "image/avif", ico: "image/x-icon" };

/** 记录正文里与某个图片路径对应的那张 <img>：先按文件名匹配 src / alt，正文里只有一张图时就是它。 */
function recordImage(root: ParentNode | null, path: string): HTMLImageElement | null {
  const images = [...(root?.querySelectorAll("img") ?? [])];
  const name = path.split("/").at(-1) ?? path;
  const readable = (value: string) => {
    try {
      return decodeURIComponent(value).replace(/[?#].*$/, "");
    } catch {
      return value;
    }
  };
  return (
    images.find((image) => image.dataset.recordImagePath === path) ??
    images.find((image) => !image.dataset.recordImagePath && (readable(image.getAttribute("src") ?? "").endsWith(name) || image.alt === name)) ??
    (images.length === 1 && !images[0]!.dataset.recordImagePath ? images[0]! : null)
  );
}

function CaptureReader({ item, onOpen }: { item: Capture; onOpen(path: string): void }) {
  const id = `inbox-${item.id}-${item.version}`;
  const value = item.body.trim() || "这条记录还没有补充内容。";
  const embedPattern = /^ {0,3}!\[\[([^\]\r\n|]+)(?:\|([^\]\r\n]*))?\]\][ \t]*\r?$/gm;
  const embeds = [...item.body.matchAll(embedPattern)].filter((match) => IMAGE_PATH.test(match[1]!.trim()));
  if (embeds.length) return <CaptureWithAttachments id={id} body={item.body} embeds={embeds} onOpen={onOpen} />;
  return <CaptureMarkdown id={id} value={value} onOpen={onOpen} />;
}

function CaptureMarkdown({ id, value, onOpen }: { id: string; value: string; onOpen(path: string): void }) {
  return <CompactMarkdownReader id={id} value={value} variant="article" renderFallback={(view) => <LinkedCaptureView key={id} {...view} onOpen={onOpen} />} />;
}

/** Standalone Vault image embeds use the reader's file strip. Inline and other Markdown stay in the existing reader. */
function CaptureWithAttachments({ id, body, embeds, onOpen }: { id: string; body: string; embeds: RegExpMatchArray[]; onOpen(path: string): void }) {
  const { pages } = useReferenceIndex();
  const ranges = codeRanges(body);
  const parts = [];
  let cursor = 0;
  for (const match of embeds) {
    const start = match.index!;
    if (inCodeRange(ranges, start)) continue;
    const target = match[1]!.trim().replace(/^\//, "");
    const path = resolveCaptureImage(target, pages);
    if (!path) continue;
    const copy = body.slice(cursor, start).trim();
    if (copy) parts.push(<CaptureMarkdown key={cursor} id={`${id}-${cursor}`} value={copy} onOpen={onOpen} />);
    parts.push(<CaptureAttachment key={start} path={path} alt={match[2]?.trim()} onOpen={onOpen} />);
    cursor = start + match[0].length;
  }
  const tail = body.slice(cursor).trim();
  if (tail) parts.push(<CaptureMarkdown key={cursor} id={`${id}-${cursor}`} value={tail} onOpen={onOpen} />);
  return parts;
}

function resolveCaptureImage(target: string, pages: readonly { path: string }[]): string | undefined {
  const exact = pages.find(({ path }) => path === target);
  if (exact) return exact.path;
  if (target.includes("/")) return undefined;
  const matches = pages.filter(({ path }) => path.split("/").at(-1) === target);
  return matches.length === 1 ? matches[0]?.path : undefined;
}

function CaptureAttachment({ path, alt, onOpen }: { path: string; alt: string | undefined; onOpen(path: string): void }) {
  const file = path.split("/").at(-1) ?? path;
  const ext = file.split(".").at(-1)?.toLowerCase() ?? "";
  const image = useCapability<{ base64: string }>("vault.readBinary", { path });
  const src = image.data?.base64 ? `data:${IMAGE_MIME[ext]};base64,${image.data.base64}` : undefined;
  const [failed, setFailed] = useState<string>();
  return (
    <ContentButton variant="card" data-testid="inbox-attachment" aria-label={`打开关联图片 ${file}`} onClick={() => onOpen(path)}>
      {src && failed !== src ? (
        <img src={src} alt={alt || file} data-record-image-path={path} onError={() => setFailed(src)} />
      ) : (
        <span className="inbox-attachment-placeholder">{image.error || failed ? "无法预览图片" : "正在读取图片…"}</span>
      )}
      <span className="inbox-attachment-caption">
        <span>
          <Paperclip size={16} aria-hidden /> <span className="inbox-attachment-name">{file}</span>
        </span>
        <small>
          {ext.toUpperCase()} <ArrowUpRight size={13} aria-hidden />
        </small>
      </span>
    </ContentButton>
  );
}

function LinkedCaptureView({ id, value, className, onOpen }: { id: string; value: string; className: string; onOpen(path: string): void }) {
  const refs = useReferenceIndex();
  return <CompactView id={id} value={value} pages={refs.pages} onOpenPath={onOpen} className={className} />;
}

function CaptureBodyInput({ value, onPort }: { value: string; onPort(port: RichEditorPort | null): void }) {
  const id = useId();
  const refs = useReferenceIndex();
  return (
    <div className="inbox-compact-input" data-testid="capture-body-input">
      <Suspense fallback={null}>
        <CompactInput id={`inbox-draft-${id}`} value={value} onChange={() => {}} onPort={onPort} pages={refs.pages} referenceSearch={refs.search} ariaLabel="内容" />
      </Suspense>
    </div>
  );
}

function useDialogSubmit() {
  const port = useRef<RichEditorPort | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function submit(initialBody: string, save: (body: string) => Promise<unknown>) {
    const editor = port.current;
    if (pending.current || editor?.isComposing()) return;
    pending.current = true;
    setSaving(true);
    setFailure(null);
    try {
      await editor?.flush();
      await save(editor?.getDraft() ?? initialBody);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : String(error));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return { port, saving, failure, submit };
}

interface CaptureDraft {
  title: string;
  body: string;
}
const EMPTY_DRAFT: CaptureDraft = { title: "", body: "" };

function EditDialog({
  writable,
  open,
  error,
  item,
  draft,
  onDraft,
  onClose,
  onSave,
}: {
  open: boolean;
  error: string | null;
  item: Capture | null;
  writable: boolean;
  draft: CaptureDraft;
  onDraft(draft: CaptureDraft): void;
  onClose(): void;
  onSave(v: CaptureDraft): Promise<boolean | undefined>;
}) {
  const [name, setName] = useState(item?.title ?? draft.title);
  const [validation, setValidation] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  const { port, saving, failure, submit } = useDialogSubmit();
  const initialBody = item?.body ?? draft.body;
  // 关闭、Esc、点遮罩都只收起；新建时把当前输入存回草稿，保存成功才由调用方清空
  const dismiss = () => {
    if (saving) return;
    if (!item) onDraft({ title: name, body: port.current?.getDraft() ?? initialBody });
    onClose();
  };
  return (
    <Dialog
      open={open}
      busy={saving}
      compact={!item}
      {...(item && { description: "先把想法放进来，稍后再决定它应该去哪里。" })}
      dismissOnBackdrop={!item}
      initialFocusRef={titleRef}
      error={!writable ? "当前没有写入权限，内容尚未保存。" : (validation ?? failure ?? error)}
      testId={item ? "edit-capture-dialog" : "quick-capture-dialog"}
      title={item ? "编辑收集条目" : "完整编辑收集记录"}
      onClose={dismiss}
      actions={
        <>
          <Button onClick={dismiss} disabled={saving}>
            {item ? "取消" : "关闭（保留草稿）"}
          </Button>
          <Button
            variant="primary"
            loading={saving}
            disabled={!writable}
            onClick={() => {
              if (!open || !writable) return;
              const title = name.trim();
              if (item && !title) {
                setValidation("请输入标题");
                titleRef.current?.focus();
                return;
              }
              void submit(initialBody, (body) => {
                if (!title && !body.trim()) {
                  setValidation("请输入标题或内容");
                  titleRef.current?.focus();
                  return Promise.resolve(false);
                }
                setValidation(null);
                return onSave({ title, body });
              });
            }}
          >
            {item ? "保存修改" : "收进收件箱"}
          </Button>
        </>
      }
    >
      <div className={item ? "hu-form-body" : "hu-form-body inbox-create-dialog"}>
        <Field label="标题" htmlFor={`${fieldId}-title`}>
          <input
            ref={titleRef}
            id={`${fieldId}-title`}
            name="title"
            aria-invalid={validation ? true : undefined}
            placeholder={item ? "记录一个想法、链接或行动" : "留空时使用内容首行"}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setValidation(null);
            }}
          />
        </Field>
        <Field label="内容">
          <CaptureBodyInput
            value={initialBody}
            onPort={(editor) => {
              port.current = editor;
            }}
          />
        </Field>
      </div>
    </Dialog>
  );
}

/** 筛选只在点「应用」后生效；取消、Esc、点遮罩都丢弃未应用的改动（组件随每次打开重新挂载）。 */
function FilterDialog({ open, query, source, sources, onApply, onClose }: { open: boolean; query: string; source: string; sources: string[]; onApply(query: string, source: string): void; onClose(): void }) {
  const [term, setTerm] = useState(query);
  const [value, setValue] = useState(source);
  const selectRef = useRef<HTMLSelectElement>(null);
  const selectId = useId();
  return (
    <FormDialog
      open={open}
      compact
      dismissOnBackdrop
      initialFocusRef={selectRef}
      testId="inbox-filter-dialog"
      title="筛选收集记录"
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === "Enter" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || event.repeat)) event.preventDefault();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (!open) return;
        onApply(term, value);
      }}
      main={
        <div className="hu-form-body">
          <SearchBox label="搜索收件记录" value={term} onChange={setTerm} placeholder="搜索标题和内容" />
          <Field label="来源" htmlFor={selectId}>
            <Select ref={selectRef} id={selectId} name="source" value={value} onChange={(e) => setValue(e.target.value)}>
              <option value="">全部来源</option>
              {sources.map((s) => (
                <option key={s} value={s}>
                  {sourceLabel(s)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      }
      actions={(formId) => (
        <>
          <Button onClick={onClose}>取消</Button>
          <Button type="submit" form={formId} variant="primary">
            应用筛选
          </Button>
        </>
      )}
    />
  );
}

function ConvertDialog({
  canSubmit,
  refreshTypes,
  open,
  error,
  item,
  target,
  types,
  checking,
  resolveReturnFocus,
  onClose,
  onSubmit,
}: {
  error: string | null;
  item: Capture;
  target: Target;
  types: ArchiveTemplate[];
  canSubmit: boolean;
  refreshTypes(): void;
  open: boolean;
  checking: boolean;
  resolveReturnFocus(): HTMLElement | null;
  onClose(): void;
  onSubmit(fields: Record<string, unknown>, resume?: boolean): Promise<boolean | undefined>;
}) {
  const engine = useEngine();
  const { port, saving, failure, submit } = useDialogSubmit();
  const label = TARGET_TEXT[target];
  const wasChecking = useRetainedValue(open ? { value: checking && (!saving || !!item.pendingConversion) } : null)?.value ?? checking;
  const [showFields] = useState(!item.pendingConversion);
  const [name, setName] = useState(item.title);
  const [due, setDue] = useState("");
  const [folder, setFolder] = useState("");
  const folders = useCapability<TaskFolderTree>("tasks.folders.list", {}, { enabled: target === "task" && !checking });
  const directories = useCapability<string[]>("notes.folders", {}, { enabled: target === "note" && !checking });
  const [archiveType, setArchiveType] = useState(types[0]?.path ?? "");
  const template = types.find((entry) => entry.path === archiveType);
  const [drafts, setDrafts] = useState<ReadonlyMap<string, ReadonlyMap<string, string>>>(new Map());
  const values = drafts.get(archiveType) ?? new Map<string, string>();
  const titleRef = useRef<HTMLInputElement>(null);
  const missingFolder = !!folder && (target === "task" ? !folders.data?.folders.some(({ id }) => id === folder) : !directories.data?.includes(folder));
  const blocked = !canSubmit || (!checking && (!name.trim() || missingFolder || (target === "archive" && (!template || !!template.encodingIssue))));

  async function convert(content: string) {
    const title = name.trim();
    if (target === "task") return onSubmit({ title, body: content, ...(due && { due }), ...(folder && { folderId: folder }) });
    if (target === "note") return onSubmit({ name: title, body: content, ...(folder && { folder }) });
    if (!template) throw new Error("请重新选择档案类型。");
    const fields = archiveValues(template, values);
    try {
      const expected = await checkDestination(engine, template, title);
      const saved = await onSubmit({ name: title, type: template.path, body: content, fields, expected });
      if (!saved) refreshTypes();
      return saved;
    } catch (error) {
      refreshTypes();
      throw error;
    }
  }

  return (
    <Dialog
      open={open}
      busy={saving}
      resolveReturnFocus={resolveReturnFocus}
      error={failure ?? error ?? (open && !canSubmit ? "无法确认来源或目标写入权限，请检查插件和资料库状态。" : null)}
      title={`转为${label}`}
      description={wasChecking ? "核对已受理的原目标，确认后完成这条收集记录。" : "原收件记录将保留在「已整理」，可从记录打开目标。"}
      {...(!wasChecking && { initialFocusRef: titleRef })}
      onClose={() => {
        if (!saving) onClose();
      }}
      testId="convert-dialog"
      actions={
        <>
          <Button onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button
            variant="primary"
            loading={saving}
            disabled={blocked}
            onClick={() => {
              if (open && !blocked) void (checking ? submit("", () => onSubmit({}, true)) : submit(item.body, convert));
            }}
          >
            {wasChecking ? "核实原转换" : `创建${label}并完成处理`}
          </Button>
        </>
      }
    >
      <p className="inbox-convert-source" data-testid="inbox-convert-source">
        <span>来源 · {sourceLabel(item.source)}</span>
        <strong>{item.title}</strong>
      </p>
      {showFields && (
        <div className="hu-form-body" hidden={wasChecking}>
          <Field label={`${label}名称`}>
            <input ref={titleRef} required readOnly={saving} aria-label={`${label}名称`} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          {target === "task" && (
            <>
              <Field label="任务文件夹">
                <Select aria-label="任务文件夹" value={folder} disabled={saving} onChange={(e) => setFolder(e.target.value)}>
                  <option value="">未分类</option>
                  {folders.data?.folders.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.path.join(" / ")}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="截止日期">
                <CalendarDateField label="截止日期" value={due || null} onChange={(next) => setDue(next ?? "")} />
              </Field>
            </>
          )}
          {target === "note" && (
            <Field label="保存到">
              <Select aria-label="保存到" value={folder} disabled={saving} onChange={(e) => setFolder(e.target.value)}>
                <option value="">资料库根目录</option>
                {directories.data?.filter(Boolean).map((path) => (
                  <option key={path} value={path}>
                    {path}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {missingFolder && <p role="alert">原文件夹已不可用，请重新选择。</p>}
          {target === "task" && folders.error && <p role="alert">无法读取任务文件夹。{folders.error.message}</p>}
          {target === "note" && directories.error && <p role="alert">无法读取笔记文件夹。{directories.error.message}</p>}
          {target === "archive" && (
            <>
              <Field label="档案类型">
                <Select aria-label="档案类型" value={archiveType} disabled={saving} onChange={(e) => setArchiveType(e.target.value)}>
                  {!template && <option value="">重新选择档案类型</option>}
                  {types.map((x) => (
                    <option key={x.path} value={x.path}>
                      {x.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {template?.encodingIssue && <p role="alert">{template.encodingIssue.message}</p>}
              {template?.fields.map((def) => (
                <Field key={template.path + def.name} label={def.name}>
                  <input
                    aria-label={def.name}
                    data-testid="inbox-archive-field"
                    readOnly={saving}
                    inputMode={def.type === "number" ? "decimal" : def.type === "url" ? "url" : "text"}
                    placeholder={def.type === "date" ? "YYYY-MM-DD" : def.type === "url" ? "https://" : ""}
                    value={values.get(def.name) ?? ""}
                    onChange={(event) => {
                      const next = new Map(values).set(def.name, event.target.value);
                      setDrafts((previous) => new Map(previous).set(template.path, next));
                    }}
                  />
                </Field>
              ))}
            </>
          )}
          <Field label="内容">
            <CaptureBodyInput
              value={item.body}
              onPort={(editor) => {
                port.current = editor;
              }}
            />
          </Field>
        </div>
      )}
    </Dialog>
  );
}
