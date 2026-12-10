import { useWebSelection } from "@huhu/workbench/web-location";
import { SystemDeleteDialog } from "@huhu/workbench";
import type { TaskAttention } from "@huhu/contracts";
import { CompactMarkdownReader } from "@huhu/editor/reading";
import type { RichEditorPort } from "@huhu/editor/rich";
import { codeRanges, inCodeRange } from "@huhu/vault/markdown";
import {
  Badge,
  Banner,
  Button,
  CalendarDateField,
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
  awaitImageArrival,
  imageArrivalKey,
  runSharedImageTransition,
  useCrossfadePaneActive,
  useMotionPolicy,
  useRetainedValue,
  useWorkbenchFeedback,
  WorkbenchToaster,
  type MasterDetailLayout,
} from "@huhu/ui";
import { requestOpenMailDelivery, requestOpenPath, requestOpenTask, useCapability, useDiscoveredCapabilities, useEngine, useQueryClient, useReferenceIndex, useTaskAutomationViews, type ModuleProps, type OpenOrigin } from "@huhu/workbench";
import { Archive, ArrowRight, ArrowUpRight, Check, ChevronRight, CircleCheck, FileText, Inbox, ListFilter, Paperclip, Pencil, Plus, RotateCcw, Sparkles, Trash2, Undo2, X } from "lucide-react";
import { Suspense, lazy, memo, startTransition, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { t } from "./i18n.js";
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
interface ArchiveType {
  path: string;
  name: string;
}
type Target = "task" | "note" | "archive";
type Status = Capture["status"];
const STATUSES: readonly Status[] = ["pending", "processed", "dismissed"];

const SOURCES = {
  quick: "快速捕获",
  "note-excerpt": "笔记摘录",
  homecli: "homecli",
  import: "手动导入",
} as const;
const sourceLabel = (source: string) => (Object.hasOwn(SOURCES, source) ? SOURCES[source as keyof typeof SOURCES] : source);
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
    <details className="inbox-attention">
      <summary>
        <ChevronRight size={15} aria-hidden />
        待处理事项 <Badge>{taskRows.length + deliveryRows.length}</Badge>
      </summary>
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
  onSelect(id: string): void;
  onCheck(id: string, checked: boolean): void;
  onDelete(item: Capture, invoker: HTMLElement): void;
  onCollapsed(id: string): void;
}

const CaptureListRow = memo(function CaptureListRow({ item, selected, checked, readOnly, collapsing, onSelect, onCheck, onDelete, onCollapsed }: CaptureListRowProps) {
  return (
    <SwipeActionRow
      className="inbox-knowledge-inbox-row"
      data-selected={selected ? "" : undefined}
      label={item.title}
      disabled={readOnly}
      disabledReason="当前 Vault 为只读"
      collapsing={collapsing}
      onCollapsed={() => onCollapsed(item.id)}
      onDelete={(invoker) => onDelete(item, invoker)}
    >
      <div className={`inbox-knowledge-inbox-item${selected ? " active" : ""}`} data-record-id={item.id}>
        <input type="checkbox" aria-label={`选择收集记录 ${item.title}`} checked={checked} onChange={(event) => onCheck(item.id, event.currentTarget.checked)} />
        <button type="button" data-testid="capture-item" aria-current={selected || undefined} onClick={() => onSelect(item.id)}>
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
        </button>
      </div>
    </SwipeActionRow>
  );
});

interface CaptureRowsProps extends Pick<CaptureListRowProps, "readOnly" | "onSelect" | "onCheck" | "onDelete" | "onCollapsed"> {
  rows: readonly Capture[];
  selected: string | null;
  checked: ReadonlySet<string>;
  goneIds: ReadonlySet<string>;
}

const CAPTURE_ROW_BATCH = 96;

const CaptureRows = memo(function CaptureRows({ rows, selected, checked, goneIds, ...actions }: CaptureRowsProps) {
  const active = useCrossfadePaneActive();
  const [shown, setShown] = useState(CAPTURE_ROW_BATCH);

  // The first screen must be interactive on entry. Mount the remainder in bounded commits so DOM
  // creation for a cold list does not all run inside the tab input task.
  useEffect(() => {
    if (!active || shown >= rows.length) return;
    const frame = requestAnimationFrame(() => {
      startTransition(() => setShown(Math.min(rows.length, shown + CAPTURE_ROW_BATCH)));
    });
    return () => cancelAnimationFrame(frame);
  }, [active, rows.length, shown]);

  return rows.slice(0, shown).map((item) => <CaptureListRow key={item.id} item={item} selected={item.id === selected} checked={checked.has(item.id)} collapsing={goneIds.has(item.id)} {...actions} />);
});

/** 列表栏管理快速捕获与筛选，读图区显示所选记录及其操作。 */
export function InboxModule({ onNavigate, registerLeaveGuard }: Pick<ModuleProps, "onNavigate" | "registerLeaveGuard">) {
  const InboxScheduleDialog = useTaskAutomationViews()?.InboxScheduleDialog;
  const capabilities = useDiscoveredCapabilities();
  const vault = useCapability<{ readOnly: boolean }>("vault.info", {});
  const readOnly = vault.data?.readOnly === true;
  const canSchedule = vault.data?.readOnly === false && capabilities.data?.some(({ name }) => name === "automations.plans.createUser");
  const [scheduling, setScheduling] = useState(false);
  const feedback = useWorkbenchFeedback("inbox");
  const engine = useEngine();
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>("pending");
  const [selected, setSelected] = useState<string | null>(null);
  // 窄屏下是否停在详情：与选中身份分开保存，返回列表后选中项仍保留，展宽时不丢
  const [reading, setReading] = useState(false);
  const [layout, setLayout] = useState<MasterDetailLayout>("split");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  const deleteReturnFocus = useRef<HTMLElement | null>(null);
  const { reduced } = useMotionPolicy();
  // 从图片详情返回时要交还焦点的那张图（按记录 id + 图片路径）；用过一次就清掉
  const [returned, setReturned] = useState<{ id: string; image: string } | null>(null);
  const lastIndex = useRef(0);
  // 窄屏返回会卸载详情：把阅读位置按记录 id 记下，重开同一条时恢复；换成另一条则从顶部开始
  const readingScroll = useRef<{ id: string; top: number } | null>(null);
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ kind: "edit"; item: Capture | null } | { kind: "filter" } | { kind: "convert"; item: Capture; target: Target } | { kind: "delete"; item: Capture } | { kind: "undo"; item: Capture } | null>(null);
  // 新建弹窗被关闭（按钮、Esc、遮罩）时草稿留在这里，下次打开恢复；保存成功才清空
  const [captureDraft, setCaptureDraft] = useState<CaptureDraft>(EMPTY_DRAFT);
  // 弹窗收起时保留最后一次内容，让它播完退出动画再卸载
  const shown = useRetainedValue(dialog);
  const [dialogKey, setDialogKey] = useState(0);
  const openDialog = useCallback(
    (next: NonNullable<typeof dialog>) => {
      // 已知只读：删除与新建不发请求
      if (readOnly && (next.kind === "delete" || (next.kind === "edit" && !next.item))) return;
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
  const every = useCapability<Capture[]>("inbox.list", {});
  useEffect(() => {
    if (removedIds.size === 0 || !every.data) return;
    const present = new Set(every.data.map(({ id }) => id));
    const still = [...removedIds].filter((id) => present.has(id));
    if (still.length !== removedIds.size) setRemovedIds(new Set(still));
  }, [every.data, removedIds]);
  useEffect(
    () =>
      onOpenCaptureRequest(engine, ({ id, image }) => {
        setSelected(id);
        setReading(true);
        setReturned(image === undefined ? null : { id, image });
      }),
    [engine],
  );
  const types = useCapability<ArchiveType[]>("archives.types.list", {});
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
  const { all, byId, sources } = useMemo(() => {
    const all = (every.data ?? []).filter(({ id }) => !removedIds.has(id));
    return { all, byId: new Map(all.map((item) => [item.id, item])), sources: [...new Set(all.map(({ source }) => source))] };
  }, [every.data, removedIds]);
  // 选中项按全量列表查找：处理后它会离开当前状态分组，但详情仍需显示（并提供撤销）
  const cur = selected === null ? null : (byId.get(selected) ?? null);
  const convertedTaskId = cur?.result?.kind === "task" ? cur.result.id : undefined;
  const goneIds = useMemo(() => new Set(gone.map(({ item }) => item.id)), [gone]);
  const lists = useMemo(() => {
    const term = query.toLowerCase();
    const grouped: Record<Status, Capture[]> = { pending: [], processed: [], dismissed: [] };
    for (const item of all.toReversed()) {
      if ((!source || item.source === source) && (!term || `${item.title}${item.body}`.toLowerCase().includes(term))) grouped[item.status].push(item);
    }
    return grouped;
  }, [all, source, query]);
  const items = lists[status];
  // Row callbacks read the committed selection and order without changing identity on every click.
  const listState = useRef({ selected, items });
  useLayoutEffect(() => {
    listState.current = { selected, items };
  }, [selected, items]);
  // 宽屏进入收件箱默认选中第一条，右侧直接显示详情；窄屏停在列表，不自动推入详情
  const firstId = items[0]?.id ?? null;
  useEffect(() => {
    if (layout === "split" && selected === null && firstId !== null) setSelected((current) => current ?? firstId);
  }, [layout, selected, firstId]);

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
      source: recordImage(noteRef.current, path),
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
      const target = image ? (image.closest<HTMLElement>("a[href], button") ?? image) : titleRef.current;
      if (target && target === image && !image.hasAttribute("tabindex")) image.tabIndex = -1;
      target?.focus();
      setReturned(null);
    };
    const found = recordImage(noteRef.current, returned.image);
    if (found) {
      settle(found);
      return;
    }
    const note = noteRef.current;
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
    setSelected(null);
    setReading(false);
  };
  const select = useCallback((id: string) => {
    const { selected, items } = listState.current;
    if (id !== selected) {
      readingScroll.current = null;
      if (mainRef.current) mainRef.current.scrollTop = 0;
    }
    lastIndex.current = Math.max(
      0,
      items.findIndex((c) => c.id === id),
    );
    setSelected(id);
    setReading(true);
  }, []);
  useWebSelection("inbox", reading ? selected : null, (id) => {
    if (id && byId.has(id)) select(id);
    else clearSelection();
  }, every.isSuccess);
  // 触发行已离开当前分组（归档、转换）时，焦点落到同组相邻行，列表空了就落到「新建」
  const resolveReturnFocus = useCallback(() => {
    const rows = rootRef.current?.querySelectorAll<HTMLElement>('[role="tabpanel"]:not([inert]) [data-testid="capture-item"]');
    const row = rows?.[Math.min(lastIndex.current, (rows?.length ?? 0) - 1)];
    return row ?? rootRef.current?.querySelector<HTMLElement>('button[aria-label="新建收集条目"]');
  }, []);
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
      deleteReturnFocus.current = invoker.closest(".hu-swipe-row")?.querySelector<HTMLElement>(".hu-swipe-row-more") ?? invoker;
      lastIndex.current = Math.max(
        0,
        listState.current.items.findIndex(({ id }) => id === item.id),
      );
      openDialog({ kind: "delete", item });
    },
    [openDialog],
  );

  async function act(capability: string, input: unknown, reportError = setError): Promise<boolean> {
    reportError(null);
    try {
      await engine.call(capability, input, { write: true });
      await refresh();
      return true;
    } catch (e) {
      if (capability === "inbox.convert") await refresh();
      reportError(e instanceof Error ? e.message : String(e));
      return false;
    }
  }
  const liveConvert = dialog?.kind === "convert" ? byId.get(dialog.item.id) : undefined;
  const noTypes = (types.data ?? []).length === 0;

  // 已获回执、仍在收起高度的行放回它原来的位置，直到收起结束
  const rowsOf = (s: Status) => {
    if (gone.length === 0) return lists[s];
    const rows = lists[s].slice();
    for (const { item, index } of gone) if (item.status === s) rows.splice(Math.min(index, rows.length), 0, item);
    return rows;
  };
  const renderList = (s: Status) => {
    const list = lists[s];
    if (every.isPending) return <p role="status">正在读取收件箱…</p>;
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
        {checked.size > 0 && s === status ? (
          <div className="inbox-knowledge-inbox-bulk">
            <span>已选 {checked.size} 条</span>
            {s !== "dismissed" ? (
              <button
                type="button"
                onClick={() =>
                  void (async () => {
                    for (const id of checked) await act("inbox.dismiss", { id }, setListError);
                    setChecked(new Set());
                  })()
                }
              >
                归档
              </button>
            ) : null}
            <button type="button" onClick={() => setChecked(new Set())}>
              取消
            </button>
          </div>
        ) : null}
        <div className="hu-resource-list">
          <CaptureRows rows={rowsOf(s)} selected={selected} checked={checked} goneIds={goneIds} readOnly={readOnly} onSelect={select} onCheck={checkRow} onDelete={deleteRow} onCollapsed={finishGone} />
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
                      setQuery("");
                      setSource("");
                      searchRef.current?.focus();
                    }}
                  >
                    {query ? "清空搜索" : "清除筛选"}
                  </Button>
                ) : s === "pending" && !readOnly ? (
                  <Button variant="ghost" controlSize="compact" onClick={() => openDialog({ kind: "edit", item: null })}>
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
    <div ref={rootRef} className="hu-module-layout hu-knowledge-root inbox-module" data-testid="inbox-module">
      <MasterDetailPane
        breakpoint={820}
        masterWidth="clamp(290px, 29%, 385px)"
        open={selected !== null && reading}
        backLabel={t.title}
        onBack={() => setReading(false)}
        onLayoutChange={setLayout}
        resolveReturnFocus={resolveReturnFocus}
        testId="inbox-pane"
        master={
          <aside className="inbox-knowledge-inbox-list" aria-label={t.title}>
            <header className="inbox-list-head">
              <div className="inbox-list-head-row">
                <h1>{t.title}</h1>
                <Button icon={Plus} variant="primary" aria-label="新建收集条目" aria-haspopup="dialog" disabled={readOnly} title={readOnly ? "当前 Vault 为只读" : undefined} onClick={() => openDialog({ kind: "edit", item: null })}>
                  新建
                </Button>
              </div>
              <div className="inbox-list-head-row">
                <span>
                  {items.length} 条{t.statuses[status]}记录
                </span>
                <Button icon={ListFilter} aria-label="筛选" variant="ghost" aria-haspopup="dialog" data-active={source ? "" : undefined} onClick={() => openDialog({ kind: "filter" })}>
                  筛选
                </Button>
              </div>
              <form
                className="inbox-quick-capture"
                onSubmit={(event) => {
                  event.preventDefault();
                  const body = draft.trim();
                  if (body) void act("inbox.capture", { body }, setListError).then((ok) => ok && setDraft(""));
                }}
              >
                <Sparkles size={15} aria-hidden />
                <input aria-label="快速捕获想法" placeholder={t.placeholder} value={draft} disabled={readOnly} onChange={(e) => setDraft(e.target.value)} />
                <Button type="submit" variant="primary" icon={ArrowRight} disabled={readOnly || !draft.trim()}>
                  收集
                </Button>
              </form>
              {status === "pending" ? <InboxAttention onNavigate={onNavigate} /> : null}
              {InboxScheduleDialog && canSchedule ? (
                <Button variant="ghost" onClick={() => setScheduling(true)}>
                  安排整理提醒
                </Button>
              ) : null}
              {listError ? <Banner tone="danger">{listError}</Banner> : null}
            </header>
            <SwipeCategoryBar<Status>
              className="inbox-knowledge-inbox-categories"
              label="收集状态"
              value={status}
              onChange={(s) => {
                setStatus(s);
                clearSelection();
                setChecked(new Set());
              }}
              categories={STATUSES.map((s) => ({ value: s, label: t.statuses[s], count: lists[s].length }))}
              toolbar={
                <div className="inbox-knowledge-inbox-filters" data-control-toolbar="">
                  <SearchBox inputRef={searchRef} value={query} onChange={setQuery} placeholder="搜索收集内容…" />
                  {source ? (
                    <button type="button" className="inbox-knowledge-inbox-source-chip" aria-label={`清除来源筛选：${source}`} onClick={() => setSource("")}>
                      <span>来源：{source}</span>
                      <X size={12} aria-hidden />
                    </button>
                  ) : null}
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
            {cur ? (
              <article className="inbox-knowledge-inbox-detail">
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
                <h2 ref={titleRef} tabIndex={-1} data-detail-focus className="inbox-knowledge-inbox-detail-title">
                  {cur.title}
                </h2>
                <div ref={noteRef} className="inbox-knowledge-inbox-note">
                  <CaptureReader item={cur} onOpen={openFromRecord} />
                </div>
                <div className="inbox-reader-actions">
                  {cur.status === "dismissed" ? (
                    <Button icon={RotateCcw} disabled={readOnly} onClick={() => void act("inbox.restore", { id: cur.id })}>
                      {t.restore}
                    </Button>
                  ) : (
                    <Button icon={Archive} disabled={readOnly || Boolean(cur.pendingConversion)} onClick={() => void act("inbox.dismiss", { id: cur.id })}>
                      {cur.status === "pending" ? t.dismiss : "归档记录"}
                    </Button>
                  )}
                  <IconButton icon={Trash2} label="删除收集记录" disabled={readOnly} onClick={() => openDialog({ kind: "delete", item: cur })} />
                  <IconButton icon={Pencil} label="编辑收集条目" disabled={readOnly} onClick={() => openDialog({ kind: "edit", item: cur })} />
                </div>
                {error && !dialog ? <Banner tone="danger">{error}</Banner> : null}
                {cur.status === "pending" && cur.pendingConversion ? (
                  <div className="inbox-conversion-status">
                    <p role="status">转为{TARGET_TEXT[cur.pendingConversion]}的结果待核实。</p>
                    <Button
                      variant="primary"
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
                    <Button variant="ghost" icon={CircleCheck} disabled={readOnly} onClick={() => openDialog({ kind: "convert", item: cur, target: "task" })}>
                      {t.toTask}
                    </Button>
                    <Button variant="ghost" icon={FileText} disabled={readOnly} onClick={() => openDialog({ kind: "convert", item: cur, target: "note" })}>
                      {t.toNote}
                    </Button>
                    <Button variant="ghost" icon={Archive} disabled={readOnly || noTypes} title={noTypes ? t.noArchiveType : undefined} onClick={() => openDialog({ kind: "convert", item: cur, target: "archive" })}>
                      {t.toArchive}
                    </Button>
                  </div>
                ) : null}
                {cur.status === "processed" ? (
                  <div className="hu-knowledge-converted-result">
                    <span className="inbox-knowledge-result-check">
                      <Check size={22} aria-hidden />
                    </span>
                    <div>
                      <h3>{t.processed}</h3>
                      <p>
                        已转为{TARGET_TEXT[(cur.result?.kind as Target) ?? "task"] ?? "关联内容"} · {cur.result?.id}
                      </p>
                      <div className="row">
                        {convertedTaskId && onNavigate ? (
                          <Button
                            variant="ghost"
                            icon={ArrowUpRight}
                            onClick={() => {
                              requestOpenTask(convertedTaskId);
                              onNavigate("tasks");
                            }}
                          >
                            打开原任务
                          </Button>
                        ) : null}
                        <Button variant="ghost" icon={Undo2} onClick={() => openDialog({ kind: "undo", item: cur })}>
                          {t.undo}
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </article>
            ) : (
              <EmptyState icon={Inbox} title="选择一条收集内容" />
            )}
          </section>
        }
      />
      <WorkbenchToaster scope="inbox" />
      {scheduling && InboxScheduleDialog ? (
        <InboxScheduleDialog
          registerLeaveGuard={registerLeaveGuard}
          onClose={() => setScheduling(false)}
          onSaved={() => {
            setScheduling(false);
            feedback("收件箱整理提醒已保存，可在自动化中启用。");
          }}
        />
      ) : null}
      {shown?.kind === "edit" ? (
        <EditDialog
          key={`edit-${dialogKey}`}
          open={dialog?.kind === "edit"}
          error={error}
          item={shown.item}
          draft={captureDraft}
          onDraft={setCaptureDraft}
          onClose={() => setDialog(null)}
          onSave={async (v) => {
            const ok = shown.item ? await act("inbox.update", { id: shown.item.id, expectedVersion: shown.item.version, title: v.title, body: v.body }) : await act("inbox.capture", { title: v.title, body: v.body, source: v.source });
            if (!ok) return false;
            if (!shown.item) setCaptureDraft(EMPTY_DRAFT);
            setDialog(null);
            return true;
          }}
        />
      ) : null}
      {shown?.kind === "filter" ? (
        <FilterDialog
          key={`filter-${dialogKey}`}
          open={dialog?.kind === "filter"}
          source={source}
          sources={sources}
          onClose={() => setDialog(null)}
          onApply={(next) => {
            setSource(next);
            setChecked(new Set());
            setDialog(null);
          }}
        />
      ) : null}
      {dialog?.kind === "convert" ? (
        <ConvertDialog
          error={error}
          item={dialog.item}
          target={dialog.target}
          types={types.data ?? []}
          onClose={() => setDialog(null)}
          checking={liveConvert?.pendingConversion === dialog.target || liveConvert?.result?.kind === dialog.target}
          onSubmit={async (fields, resume) =>
            (await act("inbox.convert", {
              id: dialog.item.id,
              expectedVersion: liveConvert?.version ?? dialog.item.version,
              target: dialog.target,
              fields,
              ...(resume && { resume: true }),
            })) && (setDialog(null), true)
          }
        />
      ) : null}
      {dialog?.kind === "delete" ? (
        <SystemDeleteDialog
          capability="inbox.delete"
          entries={[{ path: dialog.item.path, title: dialog.item.title, input: { id: dialog.item.id, expectedVersion: dialog.item.version } }]}
          description="此前转换生成的笔记、任务或档案会保留。"
          returnFocusRef={deleteReturnFocus}
          onClose={() => setDialog(null)}
          onRemoved={() => {
            const removed = dialog.item;
            setRemovedIds((ids) => new Set(ids).add(removed.id));
            setGone((rows) => (rows.some(({ item }) => item.id === removed.id) ? rows : [...rows, { item: removed, index: Math.max(0, lastIndex.current) }]));
            if (removed.id === selected) clearSelection();
          }}
          testId="inbox-delete-dialog"
        />
      ) : null}
      {dialog?.kind === "undo" ? (
        <Dialog
          open
          error={error}
          title="撤销这次处理？"
          description="条目会返回待处理。已生成的笔记、任务或档案不会被删除。"
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button onClick={() => setDialog(null)}>取消</Button>
              <Button variant="primary" onClick={() => void act("inbox.undo", { id: dialog.item.id }).then((ok) => ok && setDialog(null))}>
                撤销处理
              </Button>
            </>
          }
        >
          <p className="hu-confirm-description">撤销后可以重新选择整理方式。</p>
        </Dialog>
      ) : null}
    </div>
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
    <button type="button" className="inbox-attachment" aria-label={`打开关联图片 ${file}`} onClick={() => onOpen(path)}>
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
    </button>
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
  source: string;
  body: string;
}
const EMPTY_DRAFT: CaptureDraft = { title: "", source: "quick", body: "" };

function EditDialog({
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
  draft: CaptureDraft;
  onDraft(draft: CaptureDraft): void;
  onClose(): void;
  onSave(v: { title: string; body: string; source: string }): Promise<boolean | undefined>;
}) {
  const [v, setV] = useState(item ? { title: item.title, source: item.source } : { title: draft.title, source: draft.source });
  const [titleError, setTitleError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  const { port, saving, failure, submit } = useDialogSubmit();
  const initialBody = item?.body ?? draft.body;
  // 关闭、Esc、点遮罩都只收起；新建时把当前输入存回草稿，保存成功才由调用方清空
  const dismiss = () => {
    if (saving) return;
    if (!item) onDraft({ title: v.title, source: v.source, body: port.current?.getDraft() ?? initialBody });
    onClose();
  };
  return (
    <Dialog
      open={open}
      busy={saving}
      compact={!item}
      {...(item ? { description: "先把想法放进来，稍后再决定它应该去哪里。" } : { className: "inbox-create-dialog" })}
      dismissOnBackdrop={!item}
      initialFocusRef={titleRef}
      error={failure ?? error}
      testId={item ? "edit-capture-dialog" : "quick-capture-dialog"}
      title={item ? "编辑收集条目" : "快速捕获"}
      onClose={dismiss}
      actions={
        <>
          <Button onClick={dismiss} disabled={saving}>
            {item ? "取消" : "关闭（保留草稿）"}
          </Button>
          <Button
            variant="primary"
            loading={saving}
            onClick={() => {
              if (!open) return;
              if (!v.title.trim()) {
                setTitleError("请输入标题");
                titleRef.current?.focus();
                return;
              }
              void submit(initialBody, (body) => onSave({ ...v, body }));
            }}
          >
            {item ? "保存修改" : "收进收件箱"}
          </Button>
        </>
      }
    >
      <div className="hu-form-body">
        <Field label="标题" htmlFor={`${fieldId}-title`} error={titleError}>
          <input
            ref={titleRef}
            id={`${fieldId}-title`}
            name="title"
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? `${fieldId}-title-error` : undefined}
            placeholder="记录一个想法、链接或行动"
            value={v.title}
            onChange={(e) => {
              setV({ ...v, title: e.target.value });
              setTitleError(null);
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
        {item ? null : (
          <Field label="来源" htmlFor={`${fieldId}-source`}>
            <Select id={`${fieldId}-source`} name="source" className="inbox-dialog-source" value={v.source} onChange={(e) => setV({ ...v, source: e.target.value })}>
              {Object.entries(SOURCES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>
    </Dialog>
  );
}

/** 筛选只在点「应用」后生效；取消、Esc、点遮罩都丢弃未应用的改动（组件随每次打开重新挂载）。 */
function FilterDialog({ open, source, sources, onApply, onClose }: { open: boolean; source: string; sources: string[]; onApply(source: string): void; onClose(): void }) {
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
      onSubmit={(event) => {
        event.preventDefault();
        if (!open) return;
        onApply(value);
      }}
      main={
        <Field label="来源" htmlFor={selectId}>
          <Select ref={selectRef} id={selectId} name="source" className="inbox-dialog-source" value={value} onChange={(e) => setValue(e.target.value)}>
            <option value="">全部来源</option>
            {sources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </Field>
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
  error,
  item,
  target,
  types,
  checking,
  onClose,
  onSubmit,
}: {
  error: string | null;
  item: Capture;
  target: Target;
  types: ArchiveType[];
  checking: boolean;
  onClose(): void;
  onSubmit(fields: Record<string, unknown>, resume?: boolean): Promise<boolean | undefined>;
}) {
  const label = TARGET_TEXT[target];
  const [name, setName] = useState(item.title);
  const [body, setBody] = useState(item.body);
  const bodyId = useId();
  const [due, setDue] = useState("");
  const [type, setType] = useState(types[0]?.path ?? "");
  const { port, saving, failure, submit } = useDialogSubmit();

  function convert(content: string) {
    const title = name.trim();
    if (target === "task") return onSubmit({ title, body: content, ...(due ? { due } : {}) });
    if (target === "archive") return onSubmit({ name: title, type, body: content });
    return onSubmit({ name: title, body: content });
  }

  return (
    <Dialog
      open
      error={failure ?? error}
      title={`转为${label}`}
      description={checking ? "核对已受理的原目标，确认后完成这条收集记录。" : "原始收集记录会保留在已处理列表，并记录生成内容的关联。"}
      onClose={() => {
        if (!saving) onClose();
      }}
      testId="convert-dialog"
      actions={
        <>
          <Button onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button variant="primary" loading={saving} disabled={!checking && !name.trim()} onClick={() => void (checking ? submit("", () => onSubmit({}, true)) : submit(body, convert))}>
            {checking ? "核实原转换" : `创建${label}并完成处理`}
          </Button>
        </>
      }
    >
      {!checking ? (
        <div className="hu-form-body">
          <Field label={`${label}名称`}>
            <input autoFocus aria-label={`${label}名称`} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          {target === "task" ? (
            <Field label="截止日期">
              <CalendarDateField label="截止日期" value={due || null} onChange={(next) => setDue(next ?? "")} />
            </Field>
          ) : null}
          {target === "archive" ? (
            <Field label="档案类型">
              <Select aria-label="档案类型" value={type} onChange={(e) => setType(e.target.value)}>
                {types.map((x) => (
                  <option key={x.path} value={x.path}>
                    {x.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {target === "task" ? (
            <Field label="内容">
              <CaptureBodyInput
                value={body}
                onPort={(editor) => {
                  port.current = editor;
                }}
              />
            </Field>
          ) : (
            <div className="hu-field">
              <label className="hu-field-label" htmlFor={bodyId}>
                内容
              </label>
              <textarea id={bodyId} rows={5} value={body} disabled={saving} onChange={(e) => setBody(e.target.value)} />
            </div>
          )}
        </div>
      ) : null}
    </Dialog>
  );
}
