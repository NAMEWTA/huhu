import type { TaskDto } from "@huhu/contracts";
import { localExitRequest, type EngineClient, type ExitParticipant, type ExitRequest } from "@huhu/workbench";
import { draftFromTask, draftToWritable, type TaskDraft } from "../shared/draft.js";

// 顺序由任务服务和批量移位共用。新建继续由服务分配，详情仅在用户修改时写入。
export type DetailDraft = TaskDraft & { order?: number };
type Writable = ReturnType<typeof draftToWritable> & { order?: number };

export function detailDraftFromTask(task: TaskDto): DetailDraft {
  return { ...draftFromTask(task), order: task.order };
}

export function detailValues(task: TaskDto): Writable {
  return { ...draftToWritable(draftFromTask(task)), order: task.order };
}

export function detailPatch(base: TaskDto, draft: DetailDraft): Partial<Writable> {
  const before = detailValues(base);
  const after = { ...draftToWritable(draft), order: draft.order ?? base.order };
  // The rich editor exposes LF offsets and strips the file BOM. Opening an existing
  // task with a different Markdown envelope must not turn a title edit into a body write.
  const editorBody = (text: string) => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (editorBody(after.body) === editorBody(before.body)) after.body = before.body;
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key as keyof Writable])));
}

export interface TaskDetailSnapshot {
  taskId: string;
  expectedVersion: string;
  baseEditHash: TaskDto["editHash"];
  patch: Partial<Writable>;
  inFlight: { capability: "tasks.update"; intentKey: string; operationId?: string } | null;
}

export interface TaskDetailSession {
  leave: ExitParticipant;
  freeze(): TaskDetailSnapshot | null;
}

// Match the mounted client instance, including its authenticated session.
type DetailOwner = Pick<EngineClient, "vaultId">;
const active = new WeakMap<DetailOwner, TaskDetailSession>();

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
