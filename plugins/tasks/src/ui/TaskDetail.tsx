import type { RichEditorPort } from "@huhu/editor/rich";
import type { TaskDto, TaskStatus } from "@huhu/contracts";
import { Badge, Button, IconButton } from "@huhu/ui";
import { requestOpenPath, SystemDeleteDialog, useCapability, useEngine, type ModuleProps, type TaskDestination } from "@huhu/workbench";
import { AlertTriangle, Bell, CalendarClock, CalendarDays, Copy, Folder, Pencil, Trash2, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { t } from "./i18n.js";
import { TaskMarkdownInput, TaskMarkdownView } from "./compact.js";
import { useReferenceIndex } from "./references.js";
import { TaskCompletion } from "./TaskRows.js";
import { confirmsComposition, MAX_TITLE, titleProblem } from "./TaskQuickAdd.js";
import { formatInstant } from "./format.js";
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

/** 详情顶部的标题：点击改名，回车或失焦保存（输入法合成中的回车不保存），Esc 放弃。 */
function DetailTitle({ task, writable, onChanged, onMessage }: { task: TaskDto; writable: boolean; onChanged(): void; onMessage(message: string): void }) {
  const engine = useEngine();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const field = useRef<HTMLTextAreaElement>(null);
  const original = useRef(task);
  const [savingTitle, setSavingTitle] = useState(false);
  const [titleError, setTitleError] = useState(false);
  const saving = useRef(false);
  useLayoutEffect(() => {
    if (!editing) return;
    const element = field.current;
    if (!element) return;
    element.focus();
    element.setSelectionRange(element.value.length, element.value.length);
  }, [editing]);
  useLayoutEffect(() => {
    // 没有 field-sizing 的环境里按内容撑高，保证长标题换行完整可见。
    const element = field.current;
    if (!element || (typeof CSS !== "undefined" && CSS.supports?.("field-sizing", "content"))) return;
    element.style.blockSize = "auto";
    element.style.blockSize = `${element.scrollHeight}px`;
  }, [draft, editing]);

  function stopEditing() {
    setEditing(false);
    setTitleError(false);
  }

  async function commit(explicit = false) {
    if (saving.current || (titleError && !explicit)) return;
    const title = draft.trim();
    const start = original.current;
    if (title === start.title) {
      stopEditing();
      return;
    }
    const problem = titleProblem(title);
    if (problem) {
      onMessage(problem);
      setTitleError(true);
      return;
    }
    saving.current = true;
    setSavingTitle(true);
    try {
      await engine.call("tasks.update", { id: start.id, expectedVersion: start.version, ...(start.editHash && { baseEditHash: start.editHash }), patch: { title } }, { write: true });
      stopEditing();
      onChanged();
    } catch (error) {
      setTitleError(true);
      onChanged();
      onMessage(error instanceof Error ? error.message : String(error));
    } finally {
      saving.current = false;
      setSavingTitle(false);
    }
  }
  const key = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape" && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
      event.preventDefault();
      event.stopPropagation();
      if (!saving.current) stopEditing();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!confirmsComposition(event)) void commit(true);
    }
  };
  return (
    <h2 className="tasks-detail-heading" data-testid="detail-title">
      {editing ? (
        <textarea
          ref={field}
          className="tasks-title-field"
          rows={1}
          maxLength={MAX_TITLE * 2}
          value={draft}
          readOnly={savingTitle}
          aria-invalid={titleError || undefined}
          aria-label={t.detail.titleLabel}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onBlur={() => void commit()}
          onKeyDown={key}
        />
      ) : writable && !task.readOnly ? (
        <button
          type="button"
          className="tasks-title-button"
          title={t.detail.renameTitle}
          onClick={() => {
            original.current = task;
            setDraft(task.title);
            setEditing(true);
          }}
        >
          {task.title}
        </button>
      ) : (
        task.title
      )}
    </h2>
  );
}

function Prop({ icon: Icon, name, value, onClick, disabled }: { icon: typeof Folder; name: string; value: ReactNode; onClick?: (() => void) | undefined; disabled?: boolean }) {
  const content = (
    <>
      <Icon size={16} aria-hidden />
      <span>{name}</span>
      <span className="tasks-prop-value">{value}</span>
    </>
  );
  return onClick ? (
    <button type="button" className="tasks-prop" disabled={disabled} onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="tasks-prop">{content}</div>
  );
}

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
  writable,
  destination,
  pending,
  previewStatus,
  onStatus,
  onEdit,
  onDuplicate,
  onDelete,
  onClose,
  onMessage,
  onChanged,
  onOpenFolder,
  onOpenRelated,
  onOpenNotes,
  onOpenAgent,
  onNavigate,
}: {
  id: string;
  task: TaskDto;
  tasks: readonly TaskDto[];
  writable: boolean;
  destination?: TaskDestination | undefined;
  pending: boolean;
  previewStatus?: TaskStatus | undefined;
  onStatus(task: TaskDto, next: TaskStatus): void;
  onEdit(): void;
  onDuplicate(): void;
  onDelete(): void;
  onClose(): void;
  onMessage(m: string): void;
  onChanged(): void;
  onOpenFolder(id: string | null): void;
  onOpenRelated(id: string): void;
  onOpenNotes(): void;
  onOpenAgent(): void;
  onNavigate?: ModuleProps["onNavigate"];
}) {
  const problems = task.folderProblem ? [...task.problems, task.folderProblem] : task.problems;
  const [source, setSource] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const agent = task.type === "agent" ? task.execution : null;
  const spaces = useCapability<Space[]>("homecli.workspaces.local.list", {}, { enabled: task.type === "agent" });
  const space = agent ? (spaces.data ?? []).find((s) => s.id === agent.spaceId) : undefined;
  const file = useCapability<{ text: string }>("vault.readFile", { path: task.path }, { enabled: source });
  const zone = useCapability<{ dateTime: { zone: string } }>("settings.get", {}).data?.dateTime.zone;
  const refs = useReferenceIndex();
  const reminders = useRef<HTMLDivElement>(null);
  const openWiki = (target: string) => {
    requestOpenPath(target);
    onOpenNotes();
  };
  const previewing = previewStatus === "completed" && task.status !== "completed";
  const reasons = [...task.dependencyProblems, ...task.waitingReasons];
  return (
    <section id={id} className="tasks-task-detail" aria-label={t.detail.label(task.title)} data-testid="task-detail" data-detail-task-id={task.id}>
      <div className="tasks-detail-scroll">
        <div className="tasks-detail-head">
          <TaskCompletion task={task} status={previewStatus} previewing={previewing} pending={pending} readOnly={!writable} onStatus={onStatus} />
          <div className="tasks-detail-name">
            <DetailTitle task={task} writable={writable} onChanged={onChanged} onMessage={onMessage} />
            <div className="tasks-detail-chips">
              <span className={`tasks-state${task.status === "open" && task.readiness !== "ready" && !previewing ? " is-wait" : ""}`} data-testid="detail-state">
                {stateLabel(task, previewStatus)}
              </span>
              <Badge>{task.type === "agent" ? t.agent : t.manual}</Badge>
              {task.tags.map((tag) => (
                <span key={tag} className="tasks-tag" data-testid="detail-tag">
                  {tag}
                </span>
              ))}
            </div>
          </div>
          <IconButton icon={X} label={t.detail.close} data-detail-focus data-testid="detail-close" onClick={onClose} />
        </div>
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
            name={t.detail.startAt}
            value={task.startAt ? <time dateTime={task.startAt}>{zone ? formatInstant(task.startAt, zone) : task.startAt}</time> : t.detail.dueNone}
            onClick={onEdit}
            disabled={!writable || task.readOnly}
          />
          <Prop icon={CalendarDays} name={t.detail.due} value={task.due ?? t.detail.dueNone} onClick={onEdit} disabled={!writable || task.readOnly} />
          <Prop icon={Bell} name={t.detail.reminders} value={t.detail.reminderManage} onClick={() => reminders.current?.scrollIntoView?.({ block: "nearest" })} />
        </div>
        {task.effectiveDue && task.effectiveDueSourceId !== null && task.effectiveDueSourceId !== task.id && task.status === "open" ? (
          <p className="tasks-effective-due" data-testid="detail-effective-due">
            {t.detail.effectiveDue}
            <Button variant="ghost" onClick={() => onOpenRelated(task.effectiveDueSourceId!)}>
              {tasks.find(({ id }) => id === task.effectiveDueSourceId)?.title ?? task.effectiveDueSourceId}
            </Button>
            <time dateTime={task.effectiveDue}>{task.effectiveDue}</time>
          </p>
        ) : null}
        {reasons.length > 0 ? (
          <ul className="tasks-reasons" data-testid="task-readiness-reasons">
            {reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null}
        {task.type === "agent" && task.status === "open" && task.dispatchBlockers.length > 0 ? (
          <div role="status" className="hu-callout" data-testid="detail-blockers">
            <p>
              <AlertTriangle size={14} aria-hidden /> <strong>{t.detail.blocked}</strong>
            </p>
            <ul>
              {task.dispatchBlockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="hu-tw-content-tabs">
          <button type="button" aria-pressed={!source} onClick={() => setSource(false)}>
            {t.detail.content}
          </button>
          <button type="button" aria-pressed={source} onClick={() => setSource(true)}>
            {t.detail.markdown}
          </button>
        </div>
        {source ? (
          <pre className="hu-tw-source-preview" data-testid="detail-source">
            {file.data?.text ?? ""}
          </pre>
        ) : (
          <div className="automations-markdown" data-testid="detail-body">
            <TaskMarkdownView id={`task-body-${task.id}`} value={task.body.trim() || t.detail.noBody} refs={refs} onOpen={openWiki} />
          </div>
        )}
        {task.references.length > 0 ? (
          <section className="hu-tw-detail-section" data-testid="detail-references">
            <h3>{t.detail.references}</h3>
            {task.references.map((r) => (
              <p key={`${r.from}:${r.path}`} className={`tasks-reference${r.exists ? "" : " is-missing"}`} title={r.path}>
                <button type="button" disabled={!r.exists} onClick={() => openWiki(r.path)}>
                  {r.path}
                </button>
                {!r.exists ? <small data-testid="reference-missing">{t.detail.missing}</small> : null}
              </p>
            ))}
          </section>
        ) : null}
        <TaskDependencyPanel task={task} tasks={tasks} writable={writable} onOpen={onOpenRelated} onChanged={onChanged} />
        <div ref={reminders}>
          <TaskReminderPlans task={task} writable={writable} onNavigate={onNavigate} />
        </div>
        {agent ? (
          <section className="hu-tw-detail-section" data-testid="detail-agent">
            <h3>{t.detail.agentSection}</h3>
            <dl className="tasks-detail-facts">
              <div>
                <dt>{t.detail.availableAt}</dt>
                <dd>
                  {task.availableAt ? (
                    <time dateTime={task.availableAt}>
                      {fmt(task.availableAt, zone ?? "UTC")} · {zone ?? "UTC"}
                    </time>
                  ) : (
                    t.detail.none
                  )}
                </dd>
              </div>
              <div>
                <dt>{t.detail.execution}</dt>
                <dd>{t.detail.targetAgent(space ? `${space.name} · ${space.root}` : (agent.spaceId ?? t.detail.none), agent.provider ?? t.detail.none)}</dd>
              </div>
            </dl>
            <TaskFollowUp task={task} onNavigate={onNavigate} />
            <RunRecords task={task} zone={zone} destination={destination} onOpenAgent={onOpenAgent} onNavigate={onNavigate} />
          </section>
        ) : null}
        <Timeline task={task} zone={zone} refs={refs} onOpen={openWiki} />
        <CommentComposer key={task.id} task={task} refs={refs} onChanged={onChanged} onMessage={onMessage} onWaitingCompletion={(updated) => onStatus(updated, "completed")} />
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
            <div>
              <dt>{t.detail.path}</dt>
              <dd className="tasks-path-text">{task.path}</dd>
            </div>
          </dl>
        </section>
        <div className="tasks-detail-actions">
          <Button icon={Pencil} data-testid="detail-edit" disabled={!writable || task.readOnly} onClick={onEdit}>
            {t.detail.edit}
          </Button>
          <Button icon={Copy} disabled={!writable || task.readOnly} onClick={onDuplicate}>
            {t.detail.duplicate}
          </Button>
          <Button variant="danger" icon={Trash2} data-testid="detail-delete" disabled={!writable || task.readOnly} onClick={() => setConfirmDelete(true)}>
            {t.detail.delete}
          </Button>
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
function Timeline({ task, zone, refs, onOpen }: { task: TaskDto; zone: string | undefined; refs: ReturnType<typeof useReferenceIndex>; onOpen(target: string): void }) {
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
          <div className="automations-markdown">
            <TaskMarkdownView id={`comment-${c.id}`} value={c.body} refs={refs} onOpen={onOpen} />
          </div>
        </article>
      ))}
    </section>
  );
}

/** 发表评论：追加一条 source=human 的评论；不会启动 Agent、不改变 inputRevision，会进入下一次派发的快照。 */
function CommentComposer({ task, refs, onChanged, onMessage, onWaitingCompletion }: { task: TaskDto; refs: ReturnType<typeof useReferenceIndex>; onChanged(): void; onMessage(m: string): void; onWaitingCompletion(task: TaskDto): void }) {
  const engine = useEngine();
  const [text, setText] = useState("");
  const [port, setPort] = useState<RichEditorPort | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  async function submit(close: boolean) {
    if (!port || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      await port.flush();
      const body = port.getDraft().trim();
      if (!body) return;
      await engine.call("tasks.comments.add", { taskId: task.id, body }, { write: true });
      setText("");
      onChanged();
      if (close) {
        // 评论会推进同一个任务文件版本。关闭使用追加评论后的版本做 CAS。
        const updated = await engine.call<TaskDto>("tasks.read", { id: task.id });
        if (updated.status !== "completed") {
          if (updated.waitingReasons.length) {
            onWaitingCompletion(updated);
            return;
          }
          await engine.call("tasks.setStatus", { id: updated.id, status: "completed", expectedVersion: updated.version }, { write: true });
          onChanged();
        }
      }
    } catch (e) {
      onMessage(e instanceof Error ? e.message : String(e));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="hu-tw-detail-section tw-composer" data-testid="comment-composer">
      <h3>{t.detail.addComment}</h3>
      <div className="tasks-composer-editor" data-testid="comment-input">
        <TaskMarkdownInput id={`comment-input-${task.id}`} value={text} onChange={setText} onPort={setPort} refs={refs} placeholder={t.detail.addComment} />
      </div>
      <div className="row">
        <Button variant="primary" loading={busy} disabled={!port || busy} data-testid="comment-submit" onClick={() => void submit(false)}>
          {t.detail.postComment}
        </Button>
        {task.status !== "completed" ? (
          <Button loading={busy} disabled={!port || busy} data-testid="comment-submit-close" onClick={() => void submit(true)}>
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
