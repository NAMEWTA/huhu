import { SystemDeleteDialog } from "@huhu/workbench";
import type { TaskAttention } from "@huhu/contracts";
import { CompactMarkdownReader } from "@huhu/editor/reading";
import type { RichEditorPort } from "@huhu/editor/rich";
import { Badge, Banner, Button, CalendarDateField, Dialog, EmptyState, Field, IconButton, MasterDetailPane, PageHead, SearchBox, Select, SwipeCategoryBar, useWorkbenchFeedback, WorkbenchToaster, type MasterDetailLayout } from "@huhu/ui";
import { requestOpenMailDelivery, requestOpenPath, requestOpenTask, useCapability, useDiscoveredCapabilities, useEngine, useQueryClient, useReferenceIndex, useTaskAutomationViews, type ModuleProps } from "@huhu/workbench";
import { Archive, ArrowRight, ArrowUpRight, Check, ChevronRight, CircleCheck, FileText, Inbox, Pencil, Plus, RotateCcw, Sparkles, Trash2, Undo2 } from "lucide-react";
import { Suspense, lazy, useEffect, useId, useRef, useState } from "react";
import { t } from "./i18n.js";
import { onOpenCaptureRequest } from "./open-capture.js";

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

/** 收件箱（原型 InboxView）：左侧状态分段 + 搜索 + 来源筛选 + 批量归档的列表；右侧快速捕获条与详情（待处理的三种整理方式 / 已处理的结果 / 已归档的恢复）。 */
export function InboxModule({ onNavigate, registerLeaveGuard }: Pick<ModuleProps, "onNavigate" | "registerLeaveGuard">) {
  const InboxScheduleDialog = useTaskAutomationViews()?.InboxScheduleDialog;
  const capabilities = useDiscoveredCapabilities();
  const vault = useCapability<{ readOnly: boolean }>("vault.info", {});
  const canSchedule = vault.data?.readOnly === false && capabilities.data?.some(({ name }) => name === "automations.create");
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
  const mainRef = useRef<HTMLElement>(null);
  const lastIndex = useRef(0);
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ kind: "edit"; item: Capture | null } | { kind: "convert"; item: Capture; target: Target } | { kind: "delete"; item: Capture } | { kind: "undo"; item: Capture } | null>(null);
  const every = useCapability<Capture[]>("inbox.list", {});
  useEffect(
    () =>
      onOpenCaptureRequest(engine, (id) => {
        setSelected(id);
        setReading(true);
      }),
    [engine],
  );
  const types = useCapability<ArchiveType[]>("archives.types.list", {});
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
  const all = every.data ?? [];
  // 选中项按全量列表查找：处理后它会离开当前状态分组，但详情仍需显示（并提供撤销）
  const cur = all.find((c) => c.id === selected) ?? null;
  const convertedTaskId = cur?.result?.kind === "task" ? cur.result.id : undefined;
  const sources = [...new Set(all.map((c) => c.source))];
  const matching = all.filter((c) => (!source || c.source === source) && `${c.title}${c.body}`.toLowerCase().includes(query.toLowerCase())).reverse();
  const lists: Record<Status, Capture[]> = {
    pending: matching.filter((c) => c.status === "pending"),
    processed: matching.filter((c) => c.status === "processed"),
    dismissed: matching.filter((c) => c.status === "dismissed"),
  };
  const items = lists[status];
  // 宽屏进入收件箱默认选中第一条，右侧直接显示详情；窄屏停在列表，不自动推入详情
  const firstId = items[0]?.id ?? null;
  useEffect(() => {
    if (layout === "split" && selected === null && firstId !== null) setSelected((current) => current ?? firstId);
  }, [layout, selected, firstId]);

  const clearSelection = () => {
    setSelected(null);
    setReading(false);
  };
  const select = (id: string) => {
    if (id !== selected && mainRef.current) mainRef.current.scrollTop = 0;
    lastIndex.current = Math.max(
      0,
      items.findIndex((c) => c.id === id),
    );
    setSelected(id);
    setReading(true);
  };
  // 触发行已离开当前分组（归档、转换）时，焦点落到同组相邻行，列表空了就落到「新建」
  const resolveReturnFocus = () => {
    const rows = rootRef.current?.querySelectorAll<HTMLElement>('[role="tabpanel"]:not([inert]) [data-testid="capture-item"]');
    const row = rows?.[Math.min(lastIndex.current, (rows?.length ?? 0) - 1)];
    return row ?? rootRef.current?.querySelector<HTMLElement>('button[aria-label="新建收集条目"]');
  };

  async function act(capability: string, input: unknown): Promise<boolean> {
    setError(null);
    try {
      await engine.call(capability, input, { write: true });
      await refresh();
      return true;
    } catch (e) {
      if (capability === "inbox.convert") await refresh();
      setError(e instanceof Error ? e.message : String(e));
      return false;
    }
  }
  const liveConvert = dialog?.kind === "convert" ? all.find(({ id }) => id === dialog.item.id) : undefined;
  const noTypes = (types.data ?? []).length === 0;

  const renderList = (s: Status) => {
    const list = lists[s];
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
                    for (const id of checked) await act("inbox.dismiss", { id });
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
          {list.map((c) => (
            <div key={c.id} className={`inbox-knowledge-inbox-item ${c.id === selected ? "active" : ""}`} data-record-id={c.id}>
              <input
                type="checkbox"
                aria-label={`选择收集记录 ${c.title}`}
                checked={checked.has(c.id)}
                onChange={(e) =>
                  setChecked((set) => {
                    const n = new Set(set);
                    if (e.target.checked) n.add(c.id);
                    else n.delete(c.id);
                    return n;
                  })
                }
              />
              <button type="button" data-testid="capture-item" onClick={() => select(c.id)}>
                <div className="inbox-knowledge-inbox-item-meta">
                  <span>{c.source}</span>
                  <time>{shortDate(c.createdAt)}</time>
                </div>
                <strong>{c.title}</strong>
                <p>{c.body.slice(0, 90)}</p>
                {c.result ? (
                  <span className="inbox-knowledge-inbox-converted">
                    <Check size={12} aria-hidden /> 已转为{TARGET_TEXT[c.result.kind as Target] ?? "关联内容"}
                  </span>
                ) : null}
              </button>
            </div>
          ))}
          {list.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title={query ? "没有匹配的内容" : s === "pending" ? "收件箱已清空" : "暂无记录"}
              hint={query ? "试试其他关键词。" : s === "pending" ? "现在可以安心专注于真正重要的事情。" : "处理后的记录会保留在这里。"}
              action={
                query ? (
                  <Button variant="ghost" onClick={() => setQuery("")}>
                    清空搜索
                  </Button>
                ) : (
                  <Button variant="ghost" onClick={() => setDialog({ kind: "edit", item: null })}>
                    捕获新想法
                  </Button>
                )
              }
            />
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div ref={rootRef} className="hu-module-layout hu-knowledge-root knowledge-inbox" data-testid="inbox-module">
      <MasterDetailPane
        breakpoint={820}
        masterWidth="clamp(270px, 30%, 360px)"
        open={selected !== null && reading}
        backLabel={t.title}
        onBack={() => setReading(false)}
        onLayoutChange={setLayout}
        resolveReturnFocus={resolveReturnFocus}
        testId="inbox-pane"
        master={
          <aside className="inbox-knowledge-inbox-list" aria-label={t.title}>
            <div className="hu-resource-head">
              <div className="row">
                <strong className="hu-flex-fill">
                  {t.title}
                  <span className="inbox-knowledge-count">{items.length}</span>
                </strong>
                <IconButton icon={Plus} label="新建收集条目" onClick={() => setDialog({ kind: "edit", item: null })} />
              </div>
            </div>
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
                <div className="inbox-knowledge-inbox-filters">
                  <SearchBox value={query} onChange={setQuery} placeholder="搜索收集内容…" />
                  <Select aria-label="按来源筛选" value={source} onChange={(e) => setSource(e.target.value)}>
                    <option value="">全部来源</option>
                    {sources.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </div>
              }
              renderPanel={renderList}
            />
            <div className="hu-knowledge-resource-footer">
              <span>保留来源 · 保留上下文</span>
              <Inbox size={14} aria-hidden />
            </div>
          </aside>
        }
        detail={
          <section ref={mainRef} className="hu-view-content inbox-knowledge-inbox-main">
            <PageHead
              title={t.title}
              description="捕获想法，整理为笔记、任务或档案。"
              actions={
                <>
                  {InboxScheduleDialog && canSchedule ? <Button onClick={() => setScheduling(true)}>安排整理提醒</Button> : null}
                  <Button icon={Plus} onClick={() => setDialog({ kind: "edit", item: null })}>
                    快速捕获
                  </Button>
                </>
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
            <form
              className="inbox-quick-capture"
              onSubmit={(e) => {
                e.preventDefault();
                const body = draft.trim();
                if (body) void act("inbox.capture", { body }).then((ok) => ok && setDraft(""));
              }}
            >
              <Sparkles size={18} aria-hidden />
              <input aria-label="快速捕获想法" placeholder={t.placeholder} value={draft} onChange={(e) => setDraft(e.target.value)} />
              <Button type="submit" variant="primary" icon={ArrowRight} disabled={!draft.trim()}>
                收集
              </Button>
            </form>
            {error ? <Banner tone="danger">{error}</Banner> : null}
            {status === "pending" ? <InboxAttention onNavigate={onNavigate} /> : null}
            {cur ? (
              <article className="inbox-knowledge-inbox-detail">
                <div className="hu-knowledge-inbox-detail-meta">
                  <Badge tone={cur.status === "pending" ? "violet" : cur.status === "processed" ? "success" : "neutral"}>{t.statuses[cur.status]}</Badge>
                  <span>{cur.source}</span>
                  <span>·</span>
                  <span>{new Date(cur.createdAt ?? 0).toLocaleString("zh-CN")}</span>
                  <span className="hu-flex-fill" />
                  <IconButton icon={Pencil} label="编辑收集条目" onClick={() => setDialog({ kind: "edit", item: cur })} />
                  <IconButton icon={Trash2} label="删除收集记录" onClick={() => setDialog({ kind: "delete", item: cur })} />
                </div>
                <h2 tabIndex={-1} data-detail-focus className="inbox-knowledge-inbox-detail-title">
                  {cur.title}
                </h2>
                <div className="inbox-knowledge-inbox-note">
                  <CaptureReader
                    item={cur}
                    onOpen={(target) => {
                      requestOpenPath(target);
                      onNavigate?.("notes");
                    }}
                  />
                </div>
                {cur.status === "pending" && cur.pendingConversion ? (
                  <div className="hu-knowledge-dismissed-result">
                    <p role="status">转为{TARGET_TEXT[cur.pendingConversion]}的结果待核实。</p>
                    <Button
                      variant="primary"
                      onClick={() => {
                        const target = cur.pendingConversion;
                        if (target) setDialog({ kind: "convert", item: cur, target });
                      }}
                    >
                      核实原转换
                    </Button>
                  </div>
                ) : null}
                {cur.status === "pending" && !cur.pendingConversion ? (
                  <>
                    <div className="inbox-knowledge-processing-heading">
                      <h3>{t.next}</h3>
                      <p>选择一种整理方式，保留原始记录与关联。</p>
                    </div>
                    <div className="inbox-knowledge-convert-options">
                      <button type="button" onClick={() => setDialog({ kind: "convert", item: cur, target: "task" })}>
                        <span>
                          <CircleCheck size={21} aria-hidden />
                        </span>
                        <strong>{t.toTask}</strong>
                        <p>一个需要完成的行动</p>
                        <ArrowUpRight size={15} aria-hidden />
                      </button>
                      <button type="button" onClick={() => setDialog({ kind: "convert", item: cur, target: "note" })}>
                        <span>
                          <FileText size={21} aria-hidden />
                        </span>
                        <strong>{t.toNote}</strong>
                        <p>值得继续思考的内容</p>
                        <ArrowUpRight size={15} aria-hidden />
                      </button>
                      <button type="button" disabled={noTypes} title={noTypes ? t.noArchiveType : undefined} onClick={() => setDialog({ kind: "convert", item: cur, target: "archive" })}>
                        <span>
                          <Archive size={21} aria-hidden />
                        </span>
                        <strong>{t.toArchive}</strong>
                        <p>{noTypes ? t.noArchiveType : "需要长期保存的信息"}</p>
                        <ArrowUpRight size={15} aria-hidden />
                      </button>
                    </div>
                    <div className="hu-knowledge-inbox-bottom">
                      <span className="muted small">暂时没有后续行动？可以归档保留。</span>
                      <Button icon={Archive} onClick={() => void act("inbox.dismiss", { id: cur.id })}>
                        {t.dismiss}
                      </Button>
                    </div>
                  </>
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
                        <Button variant="ghost" icon={Undo2} onClick={() => setDialog({ kind: "undo", item: cur })}>
                          {t.undo}
                        </Button>
                        <Button variant="ghost" icon={Archive} onClick={() => void act("inbox.dismiss", { id: cur.id })}>
                          归档记录
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}
                {cur.status === "dismissed" ? (
                  <div className="hu-knowledge-dismissed-result">
                    <Archive size={26} aria-hidden />
                    <h3>这条记录已归档</h3>
                    <p>内容仍然保留。需要继续处理时，可以放回收件箱。</p>
                    <Button icon={RotateCcw} onClick={() => void act("inbox.restore", { id: cur.id })}>
                      {t.restore}
                    </Button>
                  </div>
                ) : null}
              </article>
            ) : (
              <EmptyState icon={Inbox} title="一张清爽的工作桌" hint="新的灵感可以先放在这里，再从容地整理。" />
            )}
          </section>
        }
      />
      {dialog?.kind === "edit" ? (
        <EditDialog
          error={error}
          item={dialog.item}
          onClose={() => setDialog(null)}
          onSave={async (v) =>
            (dialog.item ? await act("inbox.update", { id: dialog.item.id, expectedVersion: dialog.item.version, title: v.title, body: v.body }) : await act("inbox.capture", { title: v.title, body: v.body, source: v.source })) &&
            (setDialog(null), true)
          }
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
          entries={[{ path: dialog.item.path, input: { id: dialog.item.id, expectedVersion: dialog.item.version } }]}
          description="此前转换生成的笔记、任务或档案会保留。"
          onClose={() => setDialog(null)}
          onRemoved={clearSelection}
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

function CaptureReader({ item, onOpen }: { item: Capture; onOpen(path: string): void }) {
  const id = `inbox-${item.id}-${item.version}`;
  const value = item.body.trim() || "这条记录还没有补充内容。";
  return <CompactMarkdownReader id={id} value={value} renderFallback={(view) => <LinkedCaptureView key={id} {...view} onOpen={onOpen} />} />;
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

function EditDialog({ error, item, onClose, onSave }: { error: string | null; item: Capture | null; onClose(): void; onSave(v: { title: string; body: string; source: string }): Promise<boolean | undefined> }) {
  const [v, setV] = useState({ title: item?.title ?? "", source: item?.source ?? "quick" });
  const { port, saving, failure, submit } = useDialogSubmit();
  return (
    <Dialog
      open
      error={failure ?? error}
      testId={item ? "edit-capture-dialog" : "quick-capture-dialog"}
      title={item ? "编辑收集条目" : "快速捕获"}
      description="先把想法放进来，稍后再决定它应该去哪里。"
      onClose={() => {
        if (!saving) onClose();
      }}
      actions={
        <>
          <Button onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button variant="primary" loading={saving} disabled={!v.title.trim()} onClick={() => void submit(item?.body ?? "", (body) => onSave({ ...v, body }))}>
            {item ? "保存修改" : "收进收件箱"}
          </Button>
        </>
      }
    >
      <div className="hu-form-body">
        <Field label="标题">
          <input autoFocus aria-label="标题" placeholder="记录一个想法、链接或行动" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
        </Field>
        <Field label="内容">
          <CaptureBodyInput
            value={item?.body ?? ""}
            onPort={(editor) => {
              port.current = editor;
            }}
          />
        </Field>
        {item ? null : (
          <Field label="来源">
            <Select aria-label="来源" value={v.source} onChange={(e) => setV({ ...v, source: e.target.value })}>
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
