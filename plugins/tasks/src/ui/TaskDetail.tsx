import { ContentButton } from "@huhu/ui/controls";
import type { RichEditorPort } from "@huhu/editor/rich";
import type { TaskFolderTree, TaskDto, TaskStatus } from "@huhu/contracts";
import { TaskEditor } from "./TaskEditor.js";
import { DisclosureSummary, Badge, Button, IconButton, controlMotion, type DateCalendarControl } from "@huhu/ui";
import { SystemDeleteDialog, useCapability, useDiscoveredCapabilities, useEngine, type ModuleProps, type TaskDestination } from "@huhu/workbench";
import { Bell, CalendarClock, CalendarDays, Copy, Folder, Paperclip, Pencil, Trash2, X } from "lucide-react";
import { useDeferredValue, useLayoutEffect, useRef, useState, type MouseEventHandler, type ReactNode } from "react";
import { t } from "./i18n.js";
import { TaskDescriptionView, TaskMarkdownInput, TaskMarkdownView } from "./compact.js";
import { TaskCompletion } from "./TaskRows.js";
import { formatInstant, readableReason, relativeDay } from "./format.js";
import type { TaskDispatchView, TaskRunSummary } from "../engine/dispatch-store.js";
import { TaskDispatchPanel } from "./TaskDispatchPanel.js";
import { TaskFollowUp } from "./TaskFollowUp.js";
import { TaskReminderPlans } from "./TaskReminderPlans.js";
import { TaskDependencyPanel } from "./TaskDependencyPanel.js";

interface Space {
  id: string;
  name: string;
  root: string;
}

const fmt = (v: string | null, zone?: string): string => (v ? new Date(v).toLocaleString(undefined, zone ? { timeZone: zone } : {}) : t.detail.none);

function creationSource(origin: TaskDto["origin"]): string {
  switch (origin.kind) {
    case "desktop":
      return "工作台";
    case "inbox":
      return "收件箱";
    case "automation":
      return "自动化";
    case "session":
      return "Agent 会话";
    case "plugin":
      return `插件（${origin.id}）`;
    case "external":
      return `外部 ${origin.caller.toUpperCase()}`;
  }
}

function Prop({
  icon: Icon,
  iconSize = 16,
  name,
  value,
  onClick,
  disabled,
  expanded,
}: {
  icon: typeof Folder;
  iconSize?: number;
  name: string;
  value: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement> | undefined;
  disabled?: boolean;
  expanded?: boolean;
}) {
  const content = (
    <>
      <Icon size={iconSize} aria-hidden />
      <span>{name}</span>
      <span className="tasks-prop-value">{value}</span>
    </>
  );
  return onClick ? (
    <ContentButton variant="property" disabled={disabled} onClick={onClick} aria-expanded={expanded} aria-haspopup={expanded === undefined ? undefined : "dialog"}>
      {content}
    </ContentButton>
  ) : (
    <div className="tasks-prop">{content}</div>
  );
}

type DateProperty = "startAt" | "due";
type CalendarAnchor = { anchor: HTMLButtonElement; open: boolean };

function stateLabel(task: TaskDto, previewStatus: TaskStatus | undefined): string {
  if (task.status === "completed") return t.detail.stateDone;
  if (previewStatus === "completed") return t.detail.statePending;
  return task.readiness === "ready" ? t.detail.stateReady : t.detail.stateWaiting;
}

/**
 * 任务详情：顶部完成圆圈与可改名标题、圆角属性区（分类/可做时间/截止/提醒）、
 * 正文与引用、前置与后续、提醒、评论、创建来源；只有 Agent 任务才有执行配置、授权、派发摘要与运行历史。
 */
export function TaskDetail({
  id,
  task,
  tasks,
  today,
  writable,
  destination,
  pending,
  previewStatus,
  onStatus,
  folders,
  onDuplicate,
  onDelete,
  onClose,
  onMessage,
  onChanged,
  onSaved,
  onReminderSaved,
  onOpenFolder,
  onOpenRelated,
  onOpenNotes,
  onOpenAgent,
  onNavigate,
}: {
  id: string;
  task: TaskDto;
  tasks: readonly TaskDto[];
  today: string;
  writable: boolean;
  destination?: TaskDestination | undefined;
  pending: boolean;
  previewStatus?: TaskStatus | undefined;
  onStatus(task: TaskDto, next: TaskStatus, offerUndo?: boolean): void;
  folders: TaskFolderTree["folders"];
  onDuplicate(): void;
  onDelete(): void;
  onClose(): void;
  onMessage(m: string): void;
  onChanged(): void;
  onSaved(task: TaskDto): void;
  onReminderSaved(): void;
  onOpenFolder(id: string | null): void;
  onOpenRelated(id: string): void;
  onOpenNotes(target: string): void;
  onOpenAgent(): void;
  onNavigate?: ModuleProps["onNavigate"];
}) {
  const [mode, setEditing] = useState<boolean | null>(() => (writable ? true : null));
  const editing = mode ?? writable;
  const detail = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const wasEditing = useRef(editing);
  useLayoutEffect(() => {
    const finished = wasEditing.current && !editing;
    wasEditing.current = editing;
    // 保存按钮会先禁用，再随表单卸载。只接回丢失的焦点，保留等待期间用户主动选中的控件。
    const title = heading.current;
    if (finished && title && title.ownerDocument.activeElement === title.ownerDocument.body) title.focus();
  }, [editing]);
  useLayoutEffect(() => {
    const section = detail.current;
    const pane = section?.closest(".tasks-detail-pane");
    if (!section || !pane || typeof ResizeObserver === "undefined") return;
    // 横竖屏切换会改变可滚动区域，保留正在编辑的字段和光标位置。
    const observer = new ResizeObserver(() => {
      const field = section.ownerDocument.activeElement;
      if (field && section.contains(field) && field.closest(".tasks-inline-editor")) {
        field.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }
    });
    observer.observe(pane);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (mode === null && writable) setEditing(true);
  }, [mode, writable]);
  const onEdit = () => setEditing(true);
  // The heading, body editor and draft guard belong to the first commit. React can
  // interrupt the lower form fields and timeline when the user picks another row.
  const secondaryReady = useDeferredValue(true, false);
  const [calendars, setCalendars] = useState<Partial<Record<DateProperty, CalendarAnchor>>>({});
  function openCalendar(field: DateProperty, anchor: HTMLButtonElement) {
    setEditing(true);
    setCalendars((current) => ({ ...current, [field]: { anchor, open: !current[field]?.open } }));
  }
  function calendarControl(field: DateProperty): DateCalendarControl | undefined {
    const calendar = calendars[field];
    if (!calendar) return undefined;
    return {
      ...calendar,
      open: calendar.open && writable && !task.readOnly,
      onOpenChange(open) {
        setCalendars((current) => (current[field]?.anchor === calendar.anchor ? { ...current, [field]: { ...calendar, open } } : current));
      },
      onClosed() {
        setCalendars((current) => {
          const previous = current[field];
          if (!previous || previous.anchor !== calendar.anchor || previous.open) return current;
          const next = { ...current };
          delete next[field];
          return next;
        });
      },
    };
  }
  const startCalendar = calendarControl("startAt");
  const dueCalendar = calendarControl("due");
  const problems = task.folderProblem ? [...task.problems, task.folderProblem] : task.problems;
  const [source, setSource] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const agent = task.type === "agent" ? task.execution : null;
  const spaces = useCapability<Space[]>("homecli.workspaces.local.list", {}, { enabled: task.type === "agent" });
  const space = agent ? (spaces.data ?? []).find((s) => s.id === agent.spaceId) : undefined;
  const file = useCapability<{ text: string }>("vault.readFile", { path: task.path }, { enabled: source });
  const zone = useCapability<{ dateTime: { zone: string } }>("settings.get", {}).data?.dateTime.zone;
  const canListReminders = useDiscoveredCapabilities().data?.some(({ name }) => name === "automations.plans.list");
  const plans = useCapability<{ plans: unknown[]; nextCursor: string | null }>("automations.plans.list", { limit: 20, reminderTaskId: task.id }, { enabled: canListReminders !== false }).data;
  const reminderCount = plans?.plans.length;
  const reminders = useRef<HTMLDivElement>(null);
  const openWiki = (target: string) => {
    onOpenNotes(target);
  };
  const previewing = !pending && previewStatus === "completed" && task.status !== "completed";
  const reasons = [...task.dependencyProblems, ...task.waitingReasons];
  return (
    <section ref={detail} id={id} className="tasks-task-detail" aria-label={t.detail.label(task.title)} data-testid="task-detail" data-detail-task-id={task.id}>
      <div className="tasks-detail-scroll">
        <div className="tasks-detail-head">
          <TaskCompletion task={task} status={previewStatus} previewing={previewing} pending={pending} readOnly={!writable} onStatus={onStatus} />
          <div className="tasks-detail-name">
            <h2 ref={heading} className="tasks-detail-heading" data-status={previewStatus ?? task.status} data-testid="detail-title" data-detail-focus tabIndex={-1}>
              {writable && !editing ? <ContentButton onClick={onEdit}>{task.title}</ContentButton> : task.title}
            </h2>
            <div className="tasks-detail-chips">
              <span className={`tasks-state${task.status === "open" && task.readiness !== "ready" && !previewing ? " is-wait" : ""}`} data-testid="detail-state">
                {stateLabel(task, previewStatus)}
              </span>
              {task.type === "agent" ? <span className="tasks-detail-type">Agent 任务</span> : null}
            </div>
          </div>
          <span className="tasks-detail-close">
            <IconButton icon={X} label={t.detail.close} data-control-hit-box="" data-testid="detail-close" onClick={onClose} />
          </span>
        </div>
        <div className={controlMotion.fadeIn} data-testid="detail-content">
          {problems.length > 0 ? (
            <div role="alert" className="hu-callout danger" data-testid="detail-problems">
              <p>
                <strong>{t.detail.fileProblems}</strong>
              </p>
              <ul>
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {task.recoveryProblem ? <p role="status">{task.recoveryProblem}</p> : null}
          <div className="tasks-props" data-testid="detail-props">
            <Prop icon={Folder} name={t.detail.folder} value={task.folderProblem ? t.folderMissing : task.folderPath.join(" / ") || t.folderRoot} onClick={task.folderProblem ? undefined : () => onOpenFolder(task.folderId)} />
            <Prop
              icon={CalendarClock}
              iconSize={14}
              name={t.detail.startAt}
              value={task.startAt ? <time dateTime={task.startAt}>{zone ? formatInstant(task.startAt, zone) : task.startAt}</time> : t.detail.dueNone}
              expanded={startCalendar?.open ?? false}
              onClick={(event) => openCalendar("startAt", event.currentTarget)}
              disabled={!writable || task.readOnly}
            />
            <Prop icon={CalendarDays} name="截止" value={task.due ?? t.detail.dueNone} expanded={dueCalendar?.open ?? false} onClick={(event) => openCalendar("due", event.currentTarget)} disabled={!writable || task.readOnly} />
            <Prop
              icon={Bell}
              name={t.detail.reminders}
              value={reminderCount === undefined || plans?.nextCursor ? t.detail.reminderManage : reminderCount === 0 ? t.detail.dueNone : `${reminderCount} 个计划`}
              onClick={() => reminders.current?.scrollIntoView?.({ block: "nearest" })}
            />
          </div>
          {task.effectiveDue && task.effectiveDueSourceId !== null && task.effectiveDueSourceId !== task.id && task.status === "open" ? (
            <p className="tasks-effective-due" data-testid="detail-effective-due">
              后续「
              <ContentButton onClick={() => onOpenRelated(task.effectiveDueSourceId!)}>{tasks.find(({ id }) => id === task.effectiveDueSourceId)?.title ?? task.effectiveDueSourceId}</ContentButton>」
              <time dateTime={task.effectiveDue}>{relativeDay(task.effectiveDue, today)}</time>截止
            </p>
          ) : null}
          {task.type === "human" && reasons.length > 0 ? (
            <ul className="tasks-reasons" data-testid="task-readiness-reasons">
              {reasons.map((reason) => (
                <li key={reason}>{readableReason(reason, zone ?? "UTC")}</li>
              ))}
            </ul>
          ) : null}
          {editing ? (
            <TaskEditor
              task={task}
              onOpenPath={openWiki}
              open
              folders={folders}
              writable={writable}
              showDates={secondaryReady || Boolean(startCalendar?.open || dueCalendar?.open)}
              startCalendar={startCalendar}
              dueCalendar={dueCalendar}
              onClose={() => {
                setEditing(false);
                setCalendars({});
              }}
              onSaved={(saved) => {
                setEditing(false);
                setCalendars({});
                onSaved(saved);
              }}
            />
          ) : (
            <section className="tasks-detail-section">
              <div className="tasks-detail-section-head">
                <h3>描述</h3>
                <Button icon={Pencil} variant="ghost" controlSize="compact" aria-label={t.detail.edit} data-testid="detail-edit" disabled={!writable || task.readOnly} onClick={onEdit}>
                  编辑
                </Button>
              </div>
              <div className="tasks-detail-card tasks-detail-description" data-testid="detail-body">
                <TaskDescriptionView id={`task-body-${task.id}`} value={task.body.trim() || t.detail.noBody} onOpen={openWiki} />
              </div>
            </section>
          )}
          {task.references.length > 0 ? (
            <section className="tasks-detail-section" data-testid="detail-references">
              <div className="tasks-detail-section-head">
                <h3>相关资源</h3>
              </div>
              <ul className="tasks-detail-card tasks-detail-links">
                {task.references.map((r) => (
                  <li key={`${r.from}:${r.path}`} title={r.path}>
                    <ContentButton variant="link" disabled={!r.exists} onClick={() => openWiki(r.path)}>
                      <Paperclip size={14} aria-hidden />
                      {r.path}
                    </ContentButton>
                    {!r.exists ? <small data-testid="reference-missing">{t.detail.missing}</small> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {task.tags.length ? (
            <div className="tasks-detail-tags">
              {task.tags.map((tag) => (
                <span key={tag} className="tasks-tag" data-testid="detail-tag">
                  {tag}
                </span>
              ))}
            </div>
          ) : null}
          <TaskDependencyPanel task={task} tasks={tasks} writable={writable} onOpen={onOpenRelated} onChanged={onChanged} />
          <div ref={reminders}>
            <TaskReminderPlans task={task} writable={writable} onNavigate={onNavigate} onSaved={onReminderSaved} />
          </div>
          {task.type === "agent" ? (
            <section className="tasks-detail-section" data-testid="detail-agent">
              <div className="tasks-detail-section-head">
                <h3>{t.detail.agentSection}</h3>
              </div>
              <RunRecords task={writable ? task : { ...task, readOnly: true }} zone={zone} destination={destination} onOpenAgent={onOpenAgent} onNavigate={onNavigate} />
              {agent ? (
                <dl className="tasks-detail-facts">
                  <div>
                    <dt>{t.detail.execution}</dt>
                    <dd>{t.detail.targetAgent(space ? `${space.name} · ${space.root}` : (agent.spaceId ?? t.detail.none), agent.provider ?? t.detail.none)}</dd>
                  </div>
                </dl>
              ) : null}
              <TaskFollowUp task={writable ? task : { ...task, readOnly: true }} onNavigate={onNavigate} />
            </section>
          ) : null}
          {secondaryReady && (
            <>
              <Timeline task={task} zone={zone} onOpen={openWiki} />
              <CommentComposer writable={writable && !task.readOnly} key={task.id} task={task} onChanged={onChanged} onMessage={onMessage} onComplete={(updated) => onStatus(updated, "completed", true)} />
            </>
          )}
          <section className="hu-tw-detail-section" data-testid="detail-activity">
            <h3>{t.detail.activity}</h3>
            <dl className="tasks-detail-facts">
              <div>
                <dt>{t.detail.createdFrom}</dt>
                <dd data-testid="task-creation-source">{creationSource(task.origin)}</dd>
              </div>
              {task.completedAt ? (
                <div>
                  <dt>{t.detail.completedAt}</dt>
                  <dd>
                    <time dateTime={task.completedAt}>{fmt(task.completedAt, zone)}</time>
                  </dd>
                </div>
              ) : null}
            </dl>
            <details className="tasks-detail-source" onToggle={(event) => setSource(event.currentTarget.open)}>
              <DisclosureSummary>更多信息</DisclosureSummary>
              <dl className="tasks-detail-facts">
                <div>
                  <dt>排序优先级</dt>
                  <dd>{task.order}</dd>
                </div>
                <div>
                  <dt>{t.detail.path}</dt>
                  <dd className="tasks-path-text">{task.path}</dd>
                </div>
              </dl>
              <pre className="hu-tw-source-preview" data-testid="detail-source">
                {file.data?.text ?? ""}
              </pre>
            </details>
          </section>
          <div className="tasks-detail-actions" data-control-toolbar="">
            <Button icon={Copy} controlSize="compact" disabled={!writable || task.readOnly} onClick={onDuplicate}>
              {t.detail.duplicate}
            </Button>
            <Button variant="danger" icon={Trash2} controlSize="compact" data-testid="detail-delete" disabled={!writable || task.readOnly} onClick={() => setConfirmDelete(true)}>
              {t.detail.delete}
            </Button>
          </div>
        </div>
      </div>
      {confirmDelete ? (
        <SystemDeleteDialog
          capability="tasks.delete"
          entries={[{ path: task.path, input: { id: task.id, expectedVersion: task.version } }]}
          onClose={() => setConfirmDelete(false)}
          onRemoved={onDelete}
          testId="detail-delete-dialog"
          confirmTestId="detail-delete-confirm"
        />
      ) : null}
    </section>
  );
}

/** 评论时间线：评论、系统事件、请求卡片、结果卡片都来自任务文件里的 `<comments>`（外部编辑器改了也会刷新）。 */
function Timeline({ task, zone, onOpen }: { task: TaskDto; zone: string | undefined; onOpen(target: string): void }) {
  if (task.comments.length === 0) return null;
  return (
    <section className="hu-tw-detail-section tw-timeline" data-testid="task-timeline" aria-label={t.detail.timeline}>
      <h3>{t.detail.timeline}</h3>
      {task.comments.map((c) => (
        <article key={c.id} className={`tasks-comment tasks-comment-${c.source}`} data-testid="task-comment" data-comment-id={c.id} data-source={c.source}>
          <header>
            <Badge>{t.detail.source[c.source]}</Badge>
            {c.author ? <strong>{c.author}</strong> : null}
            {c.event ? <small>{c.event}</small> : null}
            <time>{fmt(c.at, zone)}</time>
          </header>
          {c.ask ? <p className="tasks-ask">{t.detail.needsYou}</p> : null}
          <div>
            <TaskMarkdownView id={`comment-${c.id}`} value={c.body} onOpen={onOpen} />
          </div>
        </article>
      ))}
    </section>
  );
}

/** 发表评论：追加一条 source=human 的评论；不会启动 Agent、不改变 inputRevision，会进入下一次派发的快照。 */
function CommentComposer({ writable, task, onChanged, onMessage, onComplete }: { writable: boolean; task: TaskDto; onChanged(): void; onMessage(m: string): void; onComplete(task: TaskDto): void }) {
  const engine = useEngine();
  const [text, setText] = useState("");
  const [port, setPort] = useState<RichEditorPort | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const allowed = useRef(writable);
  useLayoutEffect(() => {
    allowed.current = writable;
    return () => {
      allowed.current = false;
    };
  }, [writable]);
  async function submit(close: boolean) {
    if (!allowed.current || !port || port.isComposing() || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      await port.flush();
      const body = port.getDraft().trim();
      if (!body || !allowed.current) return;
      await engine.call("tasks.comments.add", { taskId: task.id, body }, { write: true });
      setText("");
      onChanged();
      if (close && allowed.current) {
        // 评论会推进同一个任务文件版本。关闭使用追加评论后的版本做 CAS。
        const updated = await engine.call<TaskDto>("tasks.read", { id: task.id });
        if (allowed.current && !updated.readOnly && updated.status !== "completed") onComplete(updated);
      }
    } catch (e) {
      onMessage(e instanceof Error ? e.message : String(e));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  if (!writable) return null;
  return (
    <section
      onKeyDown={(event) => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
          event.preventDefault();
          void submit(false);
        }
      }}
      className="hu-tw-detail-section tw-composer"
      data-testid="comment-composer"
    >
      <h3>{t.detail.addComment}</h3>
      <div className="tasks-composer-editor" data-testid="comment-input">
        <TaskMarkdownInput id={`comment-input-${task.id}`} value={text} onChange={setText} onPort={setPort} placeholder={t.detail.addComment} />
      </div>
      <div className="row">
        <Button variant="primary" loading={busy} disabled={!port || !text.trim() || busy} data-testid="comment-submit" onClick={() => void submit(false)}>
          {t.detail.postComment}
        </Button>
        {task.status !== "completed" ? (
          <Button loading={busy} disabled={!port || !text.trim() || busy} data-testid="comment-submit-close" onClick={() => void submit(true)}>
            {t.detail.postAndClose}
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function RunRecords({ task, zone, onOpenAgent, onNavigate, destination }: { task: TaskDto; zone: string | undefined; onOpenAgent(): void; onNavigate?: ModuleProps["onNavigate"]; destination?: TaskDestination | undefined }) {
  const runs = useCapability<TaskRunSummary[]>("tasks.runs", { id: task.id });
  const managed = useCapability<TaskDispatchView[]>("tasks.dispatch.list", { taskId: task.id });
  return <TaskDispatchPanel task={task} zone={zone} destination={destination} runs={runs.data ?? []} rows={managed.data} readError={managed.error ?? runs.error} onOpenAgent={onOpenAgent} onNavigate={onNavigate} />;
}
