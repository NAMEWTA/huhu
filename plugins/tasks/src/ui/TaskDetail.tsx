import type { RichEditorPort } from "@huhu/editor/rich";
import type { TaskDto, TaskStatus } from "@huhu/contracts";
import { Badge, Button, IconButton } from "@huhu/ui";
import { requestOpenPath, SystemDeleteDialog, useCapability, useEngine, type ModuleProps, type TaskDestination } from "@huhu/workbench";
import { AlertTriangle, Copy, FileText, Pencil, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { t } from "./i18n.js";
import { TaskMarkdownInput, TaskMarkdownView } from "./compact.js";
import { useReferenceIndex } from "./references.js";
import { TaskCompletion } from "./TaskViews.js";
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

/**
 * 任务详情（Issue 式）：标题、类型、状态、标签 → 不可派发原因 / 文件问题 → `<task>` 渲染 → 引用列表（带失效标记）→ 评论时间线 → 运行记录 → 底部评论输入框（支持 `@` 补全）。
 * 列表、看板、详情读的是同一份数据。
 */
export function TaskDetail({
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
  const spaces = useCapability<Space[]>("homecli.workspaces.local.list", {});
  const space = agent ? (spaces.data ?? []).find((s) => s.id === agent.spaceId) : undefined;
  const file = useCapability<{ text: string }>("vault.readFile", { path: task.path });
  const zone = useCapability<{ dateTime: { zone: string } }>("settings.get", {}).data?.dateTime.zone;
  const refs = useReferenceIndex();
  const openWiki = (target: string) => {
    requestOpenPath(target);
    onOpenNotes();
  };
  return (
    <aside className="tasks-task-detail" aria-label={t.detail.label(task.title)} data-testid="task-detail">
      <div className="hu-tw-detail-toolbar">
        <span>
          <FileText size={14} aria-hidden />
          {task.path}
        </span>
        <IconButton icon={Copy} label={t.detail.duplicate} onClick={onDuplicate} />
        <IconButton icon={Trash2} label={t.detail.delete} onClick={() => setConfirmDelete(true)} data-testid="detail-delete" />
        <IconButton icon={Pencil} label={t.detail.edit} onClick={onEdit} data-testid="detail-edit" />
        <IconButton icon={X} label={t.detail.close} onClick={onClose} />
      </div>
      <div className="tasks-detail-scroll">
        <div className="hu-tw-detail-title">
          <TaskCompletion task={task} status={previewStatus} pending={pending} onStatus={onStatus} />
          <h2 data-testid="detail-title">{task.title}</h2>
          <Badge>{task.type === "agent" ? t.agent : t.manual}</Badge>
        </div>
        {task.tags.length > 0 ? (
          <div className="tasks-tags" data-testid="detail-tags">
            {task.tags.map((tag) => (
              <span key={tag} className="tasks-tag">
                {tag}
              </span>
            ))}
          </div>
        ) : null}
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
        <dl className="tasks-detail-facts">
          <div>
            <dt>{t.detail.due}</dt>
            <dd>{task.due ?? t.detail.dueNone}</dd>
          </div>
          {task.startAt ? (
            <div>
              <dt>最早可做时间</dt>
              <dd>
                <time dateTime={task.startAt}>{zone ? fmt(task.startAt, zone) : task.startAt}</time>
              </dd>
            </div>
          ) : null}
          {task.effectiveDue && task.effectiveDueSourceId !== task.id ? (
            <div>
              <dt>有效截止</dt>
              <dd>
                <time dateTime={task.effectiveDue}>{task.effectiveDue}</time>
                <Button variant="ghost" onClick={() => onOpenRelated(task.effectiveDueSourceId!)}>
                  {tasks.find(({ id }) => id === task.effectiveDueSourceId)?.title ?? task.effectiveDueSourceId}
                </Button>
              </dd>
            </div>
          ) : null}
          <div>
            <dt>最早派遣时间</dt>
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
            <dd>{agent ? t.detail.targetAgent(space ? `${space.name} · ${space.root}` : (agent.spaceId ?? t.detail.none), agent.provider ?? t.detail.none) : t.manual}</dd>
          </div>
          <div>
            <dt>创建来源</dt>
            <dd data-testid="task-creation-source">{creationSource(task.origin)}</dd>
          </div>
          <div>
            <dt>{t.detail.folder}</dt>
            <dd>
              {task.folderProblem ? (
                t.folderMissing
              ) : (
                <button type="button" className="tasks-tag" onClick={() => onOpenFolder(task.folderId)}>
                  {task.folderPath.join(" / ") || t.folderRoot}
                </button>
              )}
            </dd>
          </div>
        </dl>
        {task.dependencyProblems.length || task.waitingReasons.length ? (
          <ul data-testid="task-readiness-reasons">
            {[...task.dependencyProblems, ...task.waitingReasons].map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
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
        <TaskReminderPlans task={task} onNavigate={onNavigate} />
        <TaskDependencyPanel task={task} tasks={tasks} writable={writable} onOpen={onOpenRelated} onChanged={onChanged} />
        {task.type === "agent" ? <TaskFollowUp task={task} onNavigate={onNavigate} /> : null}
        <Timeline task={task} zone={zone} refs={refs} onOpen={openWiki} />
        {agent ? <RunRecords task={task} zone={zone} destination={destination} onOpenAgent={onOpenAgent} onNavigate={onNavigate} /> : null}
        <CommentComposer key={task.id} task={task} refs={refs} onChanged={onChanged} onMessage={onMessage} onWaitingCompletion={(updated) => onStatus(updated, "completed")} />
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
    </aside>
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
