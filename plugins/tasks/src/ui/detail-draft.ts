import type { TaskDto } from "@huhu/contracts";
import { localExitRequest, type EngineClient, type ExitParticipant, type ExitRequest } from "@huhu/workbench";
import { draftFromTask, draftToWritable, type TaskDraft } from "../shared/draft.js";

type Writable = ReturnType<typeof draftToWritable>;

export function detailValues(task: TaskDto): Writable {
  return draftToWritable(draftFromTask(task));
}

export function detailPatch(base: TaskDto, draft: TaskDraft): Partial<Writable> {
  const before = detailValues(base);
  const after = draftToWritable(draft);
  // The rich editor exposes LF offsets and strips the file BOM. Opening an existing
  // task with a different Markdown envelope must not turn a title edit into a body write.
  const editorBody = (text: string) => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (editorBody(after.body) === editorBody(before.body)) after.body = before.body;
  if (draft.type === "human") {
    after.execution = before.execution;
    after.availableAt = before.availableAt;
  }
  return Object.fromEntries(
    Object.entries(after).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key as keyof Writable]),
    ),
  );
}

/** 三方合并。仅相对原基线发生过变化、且双方值仍不同的字段需要裁决。 */
export function mergeDetail(base: TaskDto, draft: TaskDraft, latest: TaskDto, acceptRemote = false) {
  const patch = detailPatch(base, draft);
  const remote = detailPatch(base, draftFromTask(latest));
  const conflicts = (Object.keys(patch) as (keyof Writable)[]).filter(
    (key) => Object.hasOwn(remote, key) && JSON.stringify(patch[key]) !== JSON.stringify(remote[key]),
  );
  if (acceptRemote) for (const key of conflicts) delete patch[key];
  return { conflicts, draft: draftFromTask({ ...latest, ...patch }) };
}
export interface TaskDetailSnapshot {
  taskId: string;
  expectedVersion: string;
  baseEditHash: TaskDto["editHash"];
  patch: Partial<Writable>;
  inFlight: { capability: "tasks.update"; intentKey: string; operationId?: string; patch?: Partial<Writable> } | null;
}

export interface TaskDetailSession {
  leave: ExitParticipant;
  taskId: string;
  flush(): Promise<TaskDto | false>;
  freeze(): TaskDetailSnapshot | null;
}

// Match the mounted client instance, including its authenticated session.
type DetailOwner = Pick<EngineClient, "vaultId">;
const active = new WeakMap<DetailOwner, TaskDetailSession>();

// Never serialize incomplete targets as executable tasks. Keep the original
// revision for conflict checks when reopening in the same authenticated client.
export type PendingAgentEdit = { base: TaskDto; draft: TaskDraft; problems: string[] };
type DetailDrafts = { edits: Map<string, PendingAgentEdit>; comments: Map<string, string> };
const drafts = new WeakMap<DetailOwner, DetailDrafts>();

export function taskDetailDrafts(engine: DetailOwner): DetailDrafts {
  let current = drafts.get(engine);
  if (!current) {
    current = { edits: new Map(), comments: new Map() };
    drafts.set(engine, current);
  }
  return current;
}

export function registerTaskDetailSession(engine: DetailOwner, session: TaskDetailSession) {
  active.set(engine, session);
  return () => {
    if (active.get(engine) === session) active.delete(engine);
  };
}

/** Called synchronously by the session owner before unmounting an expired engine. */
export function freezeTaskDetailDraft(engine: DetailOwner): TaskDetailSnapshot | null {
  return active.get(engine)?.freeze() ?? null;
}

export function checkTaskDetailLeave(engine: DetailOwner, request: ExitRequest) {
  return active.get(engine)?.leave(request) ?? true;
}

export function flushTaskDetail(engine: DetailOwner, task: TaskDto): TaskDto | Promise<TaskDto | false> {
  const session = active.get(engine);
  if (session?.taskId !== task.id) return task;
  // 前置状态等派生字段不会改变任务文件版本。同版时保留本次操作看到的最新任务，避免退回编辑器基线。
  return session.flush().then((saved) => (saved && saved.version === task.version ? task : saved));
}

export function leaveTaskDetail(engine: DetailOwner, action: () => void) {
  const permission = checkTaskDetailLeave(engine, localExitRequest("navigation"));
  if (typeof permission === "boolean") {
    if (permission) action();
  } else {
    void permission.then((allowed) => {
      if (allowed) action();
    });
  }
}
