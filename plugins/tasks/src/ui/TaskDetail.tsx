import { Button, ContentButton } from "@huhu/ui/controls";
import type { RichEditorPort } from "@huhu/editor/rich";
import { flushTaskDetail, taskDetailDrafts } from "./detail-draft.js";
import type { TaskDispatchSummary, TaskFolderTree, TaskDto, TaskStatus } from "@huhu/contracts";
import { TaskEditor } from "./TaskEditor.js";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { AnchoredPopover, Badge, IconButton, controlMotion } from "@huhu/ui";
import { SystemDeleteDialog, useCapability, useEngine, type ModuleProps, type TaskDestination } from "@huhu/workbench";
import { Ellipsis, Copy, Paperclip, Trash2, X } from "lucide-react";
import { useDeferredValue, useLayoutEffect, useRef, useState } from "react";
import { t } from "./i18n.js";
import { TaskDescriptionView, TaskMarkdownInput, TaskMarkdownView } from "./compact.js";
import { TaskCompletion } from "./TaskRows.js";
import { readableReason, relativeDay } from "./format.js";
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

const fmt = (v: string | null, zone?: string): string => (v ? formatVaultInstant(v, zone) : t.detail.none);

function creationSource(origin: TaskDto["origin"]): string {
  switch (origin.kind) {
    case "desktop":
      return "工作台";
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

function stateLabel(task: TaskDto, previewStatus: TaskStatus | undefined): string {
  if (task.status === "completed") return t.detail.stateDone;
  if (previewStatus === "completed") return t.detail.statePending;
  return task.readiness === "ready" ? t.detail.stateReady : t.detail.stateWaiting;
}

/**
 * 任务详情：顶部完成圆圈与可改名标题、圆角属性区（分类/截止/提醒）、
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
  onCommentComplete,
  folders,
  onDuplicate,
  onDelete,
  onClose,
  onMessage,
  onChanged,
  onSaved,
  onReminderSaved,
  retainEditingTask,
  keepDraft,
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
  onCommentComplete(task: TaskDto): void;
  folders: TaskFolderTree["folders"];
  onDuplicate(): void;
  onDelete(): void;
  onClose(): void;
  onMessage(m: string): void;
  onChanged(): void;
  onSaved(task: TaskDto): void;
  onReminderSaved(): void;
  retainEditingTask(task: TaskDto | null): void;
  keepDraft: boolean;
  onOpenFolder(id: string | null): void;
  onOpenRelated(id: string): void;
  onOpenNotes(target: string): void;
  onOpenAgent(): void;
  onNavigate?: ModuleProps["onNavigate"];
}) {
  const detail = useRef<HTMLElement>(null);
  const engine = useEngine();
  const [more, setMore] = useState<HTMLButtonElement | null>(null);
  const [deleting, setDeleting] = useState<TaskDto | null>(null);
  const summary = useCapability<TaskDispatchSummary[]>(
    "tasks.dispatch.summaries",
    { inputs: [{ taskId: task.id, inputRevision: task.inputRevision, inputHash: task.inputHash }] },
    { enabled: task.type === "agent" },
  );
  const occupied = summary.data?.[0]?.occupied;
  const locked = task.type === "agent" && (!!occupied || summary.isLoading || !!summary.error);
  const lockReason = occupied ? (
    <Button
      variant="ghost"
      onClick={() => {
        const target = summary.data?.[0]?.latest?.runId;
        const run = target ? detail.current?.querySelector<HTMLElement>(`[data-run-id="${CSS.escape(target)}"]`) : null;
        (run ?? detail.current?.querySelector<HTMLElement>(".tasks-task-run"))?.focus();
      }}
    >
      任务正在运行，查看运行记录
    </Button>
  ) : locked ? (
    <span role="status">{summary.error ? "无法核对运行状态，暂时不能更换目标。" : "正在核对运行状态…"}</span>
  ) : null;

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
  const secondaryReady = useDeferredValue(true, false);
  const problems = task.folderProblem ? [...task.problems, task.folderProblem] : task.problems;
  const agent = task.type === "agent" ? task.execution : null;
  const spaces = useCapability<Space[]>("homecli.workspaces.local.list", {}, { enabled: task.type === "agent" });
  const space = agent ? (spaces.data ?? []).find((s) => s.id === agent.spaceId) : undefined;
  const zone = useCapability<{ dateTime: { zone: string } }>("settings.get", {}).data?.dateTime.zone;
  const openWiki = (target: string) => {
    onOpenNotes(target);
  };
  const previewing = !pending && previewStatus === "completed" && task.status !== "completed";
  const reasons = [...task.dependencyProblems, ...task.waitingReasons];
  const completion = (
    <TaskCompletion
      task={task}
      status={previewStatus}
      previewing={previewing}
      pending={pending}
      readOnly={!writable || task.readOnly}
      onStatus={onStatus}
    />
  );
  const state = (
    <span
      className={
        task.status === "open" && task.readiness !== "ready" && !previewing ? "tasks-state is-wait" : "tasks-state"
      }
      data-testid="detail-state"
    >
      {stateLabel(task, previewStatus)}
    </span>
  );
  const reminders = (
    <TaskReminderPlans
      task={task}
      writable={writable && !task.readOnly}
      onNavigate={onNavigate}
      onSaved={onReminderSaved}
    />
  );
  const dependencies = (
    <TaskDependencyPanel task={task} tasks={tasks} writable={writable} onOpen={onOpenRelated} onChanged={onChanged} />
  );
  const actions = (
    <>
      <IconButton
        icon={Ellipsis}
        label="更多操作"
        aria-haspopup="dialog"
        aria-expanded={!!more}
        onClick={(event) => setMore(more ? null : event.currentTarget)}
      />
      <AnchoredPopover
        variant="panel"
        role="dialog"
        aria-label="任务操作"
        anchor={more}
        open={!!more}
        align="end"
        onOpenChange={(open) => {
          if (!open) setMore(null);
        }}
      >
        <div className="tasks-more">
          <Button
            icon={Copy}
            disabled={!writable || task.readOnly}
            onClick={() => {
              setMore(null);
              onDuplicate();
            }}
          >
            {t.detail.duplicate}
          </Button>
          <Button
            icon={Trash2}
            variant="danger"
            data-testid="detail-delete"
            disabled={!writable || task.readOnly}
            onClick={async () => {
              setMore(null);
              const saved = await flushTaskDetail(engine, task);
              if (saved) setDeleting(saved);
            }}
          >
            {t.detail.delete}
          </Button>
        </div>
      </AnchoredPopover>
      <IconButton icon={X} label={t.detail.close} data-testid="detail-close" onClick={onClose} />
    </>
  );
  return (
    <section
      ref={detail}
      id={id}
      className="tasks-task-detail"
      aria-label={t.detail.label(task.title)}
      data-testid="task-detail"
      data-detail-task-id={task.id}
    >
      <div className="tasks-detail-scroll">
        <div className={controlMotion.fadeIn} data-testid="detail-content">
          {(writable && !task.readOnly) || keepDraft ? (
            <TaskEditor
              open
              task={task}
              onOpenPath={openWiki}
              folders={folders}
              writable={writable && !task.readOnly}
              onClose={onClose}
              retainEditingTask={retainEditingTask}
              onSaved={onSaved}
              detail={{ locked, lockReason, actions, status: state, completion, reminders, dependencies }}
            />
          ) : (
            <>
              <div className="tasks-edit-bar">
                <span>{task.type === "agent" ? "Agent 执行" : "个人待办"}</span>
                {actions}
              </div>
              <div className="tasks-detail-head">
                {completion}
                <h2
                  className="tasks-detail-heading"
                  data-status={task.status}
                  data-testid="detail-title"
                  data-detail-focus
                  tabIndex={-1}
                >
                  {task.title}
                </h2>
                {state}
              </div>
              <div className="tasks-props" data-testid="detail-props">
                <ContentButton variant="property" onClick={() => onOpenFolder(task.folderId)}>
                  分类 · {task.folderPath.join(" / ") || t.folderRoot}
                </ContentButton>
                <div className="tasks-prop">标签 · {task.tags.join("、") || t.detail.none}</div>
                <div className="tasks-prop">截止 · {task.due ?? t.detail.dueNone}</div>
                {reminders}
              </div>
              <section className="tasks-detail-section">
                <h3>描述</h3>
                <div className="tasks-detail-card tasks-detail-description" data-testid="detail-body">
                  <TaskDescriptionView
                    id={`task-body-${task.id}`}
                    value={task.body.trim() || t.detail.noBody}
                    onOpen={openWiki}
                  />
                </div>
              </section>
              {dependencies}
            </>
          )}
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
          {task.effectiveDue &&
          task.effectiveDueSourceId !== null &&
          task.effectiveDueSourceId !== task.id &&
          task.status === "open" ? (
            <p className="tasks-effective-due" data-testid="detail-effective-due">
              后续「
              <ContentButton onClick={() => onOpenRelated(task.effectiveDueSourceId!)}>
                {tasks.find(({ id }) => id === task.effectiveDueSourceId)?.title ?? task.effectiveDueSourceId}
              </ContentButton>
              」<time dateTime={task.effectiveDue}>{relativeDay(task.effectiveDue, today)}</time>截止
            </p>
          ) : null}
          {task.type === "human" && reasons.length > 0 ? (
            <ul className="tasks-reasons" data-testid="task-readiness-reasons">
              {reasons.map((reason) => (
                <li key={reason}>{readableReason(reason)}</li>
              ))}
            </ul>
          ) : null}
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
          {task.type === "agent" ? (
            <section className="tasks-detail-section" data-testid="detail-agent">
              <div className="tasks-detail-section-head">
                <h3>{t.detail.agentSection}</h3>
              </div>
              <RunRecords
                task={writable ? task : { ...task, readOnly: true }}
                zone={zone}
                destination={destination}
                onOpenAgent={onOpenAgent}
                onNavigate={onNavigate}
              />
              {agent ? (
                <dl className="tasks-detail-facts">
                  <div>
                    <dt>{t.detail.execution}</dt>
                    <dd>
                      {t.detail.targetAgent(
                        space
                          ? `${space.name} · ${space.root}`
                          : agent.spaceId?.startsWith("space-task")
                            ? "本机临时目录"
                            : (agent.spaceId ?? t.detail.none),
                        agent.provider ?? t.detail.none,
                      )}
                    </dd>
                  </div>
                </dl>
              ) : null}
              <TaskFollowUp task={writable ? task : { ...task, readOnly: true }} onNavigate={onNavigate} />
            </section>
          ) : null}
          {secondaryReady && (
            <>
              <Timeline task={task} zone={zone} onOpen={openWiki} />
              <CommentComposer
                writable={writable && !task.readOnly}
                key={task.id}
                task={task}
                onChanged={onChanged}
                onMessage={onMessage}
                onComplete={onCommentComplete}
              />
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
          </section>
        </div>
      </div>
      {deleting ? (
        <SystemDeleteDialog
          capability="tasks.delete"
          entries={[{ path: deleting.path, input: { id: deleting.id, expectedVersion: deleting.version } }]}
          onClose={() => setDeleting(null)}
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
        <article
          key={c.id}
          className={`tasks-comment tasks-comment-${c.source}`}
          data-testid="task-comment"
          data-comment-id={c.id}
          data-source={c.source}
        >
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

/** 发表评论：追加一条 source=human 的评论；只写活动时间线，不改变执行输入。 */
function CommentComposer({
  writable,
  task,
  onChanged,
  onMessage,
  onComplete,
}: {
  writable: boolean;
  task: TaskDto;
  onChanged(): void;
  onMessage(m: string): void;
  onComplete(task: TaskDto): void;
}) {
  const engine = useEngine();
  const { comments } = taskDetailDrafts(engine);
  const [text, setText] = useState(() => comments.get(task.id) ?? "");
  function editComment(value: string) {
    if (value) comments.set(task.id, value);
    else comments.delete(task.id);
    setText(value);
  }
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
      if (close && (!(await flushTaskDetail(engine, task)) || !allowed.current)) return;
      await engine.call("tasks.comments.add", { taskId: task.id, body }, { write: true });
      if (comments.get(task.id)?.trim() === body) editComment("");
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
        if (
          event.key === "Enter" &&
          (event.ctrlKey || event.metaKey) &&
          !event.nativeEvent.isComposing &&
          event.nativeEvent.keyCode !== 229
        ) {
          event.preventDefault();
          void submit(false);
        }
      }}
      className="hu-tw-detail-section tw-composer"
      data-testid="comment-composer"
    >
      <h3>{t.detail.addComment}</h3>
      <div className="tasks-composer-editor" data-testid="comment-input">
        <TaskMarkdownInput
          id={`comment-input-${task.id}`}
          value={text}
          onChange={editComment}
          onPort={setPort}
          placeholder={t.detail.addComment}
        />
      </div>
      <div className="row">
        <Button
          variant="primary"
          loading={busy}
          disabled={!port || !text.trim() || busy}
          data-testid="comment-submit"
          onClick={() => void submit(false)}
        >
          {t.detail.postComment}
        </Button>
        {task.status !== "completed" ? (
          <Button
            loading={busy}
            disabled={!port || !text.trim() || busy}
            data-testid="comment-submit-close"
            onClick={() => void submit(true)}
          >
            {t.detail.postAndClose}
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function RunRecords({
  task,
  zone,
  onOpenAgent,
  onNavigate,
  destination,
}: {
  task: TaskDto;
  zone: string | undefined;
  onOpenAgent(): void;
  onNavigate?: ModuleProps["onNavigate"];
  destination?: TaskDestination | undefined;
}) {
  const runs = useCapability<TaskRunSummary[]>("tasks.runs", { id: task.id });
  const managed = useCapability<TaskDispatchView[]>("tasks.dispatch.list", { taskId: task.id });
  return (
    <TaskDispatchPanel
      task={task}
      zone={zone}
      destination={destination}
      runs={runs.data ?? []}
      rows={managed.data}
      readError={managed.error ?? runs.error}
      onOpenAgent={onOpenAgent}
      onNavigate={onNavigate}
    />
  );
}
