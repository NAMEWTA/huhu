import { TaskDtoSchema, TaskPatchSchema, type TaskDto } from "@huhu/contracts";
import { CapabilityError, createPlanIntentId, type EngineClient } from "@huhu/workbench";
import type { RefObject } from "react";
import { draftFromTask, draftToWritable } from "../shared/draft.js";
import { detailPatch, mergeDetail, type TaskDetailSnapshot } from "./detail-draft.js";
import { draftSessionActive, taskReceipt, type CreateIntent, type useTaskDraft } from "./task-drafts.js";
import type { EditorDraft, TaskEditorComparison, TaskEditorProps } from "./task-editor-types.js";
import { recoverTaskReminder } from "./task-reminder-operations.js";

/** Reconcile only the original saved operation and local reminder continuation.
 * All editor state, owner refs, persistence and close actions remain supplied by
 * the mounted editor; this is a render-scoped callback factory, not a new writer. */
export function taskEditorRecoveryActions({
  engine,
  editorActive,
  recovery,
  start,
  frozen,
  checkingRecovery,
  rescue,
  persist,
  rebase,
  setCheckingRecovery,
  setRecovery,
  setComparison,
  setReviewLater,
  setFailure,
  onSaved,
  confirmDiscard,
  reminderTask,
  creating,
  setCreating,
  liveDraft,
  keepNew,
  savingRef,
  setReminderTask,
  setSaving,
  setDirty,
  setConfirmDiscard,
  onClose,
}: {
  engine: EngineClient;
  editorActive(): boolean;
  recovery: string | null;
  start: TaskDto | null;
  frozen: RefObject<boolean>;
  checkingRecovery: boolean;
  rescue: EditorDraft | null;
  persist: ReturnType<typeof useTaskDraft>["persist"];
  rebase(latest: TaskDto, value: EditorDraft): void;
  setCheckingRecovery(value: boolean): void;
  setRecovery(value: string | null): void;
  setComparison(value: TaskEditorComparison | null): void;
  setReviewLater(value: boolean): void;
  setFailure(value: string | null): void;
  onSaved: TaskEditorProps["onSaved"];
  confirmDiscard: boolean;
  reminderTask: TaskDto | "missing" | null;
  creating: CreateIntent | null;
  setCreating(intent: CreateIntent | null): void;
  liveDraft(): EditorDraft;
  keepNew(draft: EditorDraft, intent: CreateIntent | null): Promise<boolean>;
  savingRef: RefObject<boolean>;
  setReminderTask(value: TaskDto | "missing" | null): void;
  setSaving(value: boolean): void;
  setDirty(value: boolean): void;
  setConfirmDiscard(value: boolean): void;
  onClose: TaskEditorProps["onClose"];
}) {
  async function inspectRecovery() {
    if (!recovery || !start || checkingRecovery || !editorActive()) return;
    setCheckingRecovery(true);
    try {
      const saved = JSON.parse(recovery) as TaskDetailSnapshot;
      if (saved.taskId !== start.id || typeof saved.expectedVersion !== "string")
        throw new Error("草稿与当前任务不匹配");
      // Incomplete titles are valid drafts. The normal save path still validates the input.
      const patch = TaskPatchSchema.extend({ title: TaskDtoSchema.shape.title.optional() }).parse(saved.patch);
      const inflight = saved.inFlight;
      if (inflight && (inflight.capability !== "tasks.update" || !inflight.intentKey))
        throw new Error("草稿缺少原操作标识");
      const completed = inflight ? await taskReceipt(engine, "tasks.update", inflight, start.id, editorActive) : null;
      if (!editorActive()) return;
      const retry = inflight && completed === undefined ? inflight : null;
      const latest = completed ?? (await engine.call<TaskDto>("tasks.read", { id: start.id }));
      if (!editorActive()) return;
      const remaining = { ...patch };
      if (completed && inflight?.patch) {
        // A field changed back to its old value while saving drops out of the original patch.
        const local = rescue && draftToWritable(rescue);
        for (const key of Object.keys(inflight.patch) as (keyof typeof inflight.patch)[]) {
          if (local && !(key in remaining)) Object.assign(remaining, { [key]: local[key] });
          if (JSON.stringify(inflight.patch[key]) === JSON.stringify(remaining[key])) delete remaining[key];
        }
      }
      if (completed && !Object.keys(remaining).length) {
        if (!(await persist(null)) || frozen.current) return;
        setRecovery(null);
        rebase(latest, draftFromTask(latest));
        setFailure(null);
        onSaved(latest);
        return;
      }
      const recovered = draftFromTask(TaskDtoSchema.parse({ ...latest, ...remaining }));
      setComparison({ latest, draft: recovered, retry });
      setReviewLater(false);
      setFailure(
        retry
          ? "未查到原操作。请核对最新版本，重提将沿用原操作标识。"
          : latest.version !== saved.expectedVersion || latest.editHash !== saved.baseEditHash
            ? "任务版本已变化，请对照最新内容后决定是否恢复。"
            : null,
      );
    } catch (error) {
      if (editorActive())
        setFailure(
          error instanceof Error && error.name !== "ZodError" && !(error instanceof SyntaxError)
            ? error.message
            : "无法解析本机草稿，请先复制可恢复的内容。",
        );
    } finally {
      if (!frozen.current) setCheckingRecovery(false);
    }
  }

  async function readReminderTask(id: string) {
    try {
      return await engine.call<TaskDto>("tasks.read", { id });
    } catch (error) {
      if (error instanceof CapabilityError && error.code === "NOT_FOUND") {
        if (!frozen.current) setReminderTask("missing");
        throw new Error("找不到原任务，可能已被删除。可以重试或放弃本地续办记录。");
      }
      throw error;
    }
  }

  async function recoverCreate(
    original: CreateIntent,
    active: () => boolean,
    mayStartReminder: () => boolean,
  ): Promise<TaskDto | "retry" | false> {
    const task = original.taskId
      ? await readReminderTask(original.taskId)
      : await taskReceipt(engine, "tasks.create", original, undefined, active);
    if (!active()) return false;
    if (original.taskId && task?.id !== original.taskId) throw new Error("读取的任务与原任务不匹配。");
    // Only a missing receipt allows the locked form to retry with the original key.
    if (task === undefined) return "retry";
    if (task === null) {
      setCreating(null);
      await keepNew(liveDraft(), null);
      if (active()) setFailure("原创建操作已失败，请检查草稿后重新提交。");
      return false;
    }
    const current = liveDraft();
    if (current.reminderAt) {
      const intent = {
        ...original,
        taskId: task.id,
        reminderIntentId: original.reminderIntentId ?? createPlanIntentId(),
      };
      setReminderTask(task);
      setCreating(intent);
      if (!(await keepNew(current, intent)) || !active()) return false;
      await recoverTaskReminder(engine, task, current.reminderAt, intent.reminderIntentId, active, mayStartReminder);
    }
    if (!active() || !(await persist(null))) return false;
    return task;
  }

  async function discardReminderRecord() {
    if (
      !confirmDiscard ||
      reminderTask !== "missing" ||
      !creating?.taskId ||
      savingRef.current ||
      frozen.current ||
      !draftSessionActive(engine)
    )
      return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (!(await persist(null)) || frozen.current) return;
      setDirty(false);
      setConfirmDiscard(false);
      // Close directly: requestClose would write the intent back, onSaved would consume the quick draft.
      onClose();
    } finally {
      savingRef.current = false;
      if (!frozen.current) setSaving(false);
    }
  }

  return { inspectRecovery, recoverCreate, discardReminderRecord };
}

/** Actions on the existing inline revision. Focus uses the editor's real
 * title element, and resume/rebase still use the original writer's refs. */
export function taskEditorInlineRecoveryActions({
  start,
  comparison,
  conflict,
  writeAllowed,
  frozen,
  retryIntent,
  rebase,
  setTagInput,
  setRecovery,
  setComparison,
  setReviewLater,
  setFailure,
  selectSave,
  persist,
  liveDraft,
  setConflict,
  titleInput,
  operation,
}: {
  start: TaskDto;
  comparison: TaskEditorComparison | null;
  conflict: TaskDto | null;
  writeAllowed: RefObject<boolean>;
  frozen: RefObject<boolean>;
  retryIntent: RefObject<TaskDetailSnapshot["inFlight"]>;
  rebase(latest: TaskDto, value: EditorDraft): void;
  setTagInput(value: string): void;
  setRecovery(value: string | null): void;
  setComparison(value: TaskEditorComparison | null): void;
  setReviewLater(value: boolean): void;
  setFailure(value: string | null): void;
  selectSave(selected: boolean): void;
  persist: ReturnType<typeof useTaskDraft>["persist"];
  liveDraft(): EditorDraft;
  setConflict(value: TaskDto | null): void;
  titleInput: RefObject<HTMLInputElement | null>;
  operation: RefObject<TaskDetailSnapshot["inFlight"]>;
}) {
  const cancelLeave = () => {
    setReviewLater(true);
    titleInput.current?.focus();
  };
  const restore = (submit: boolean) => {
    if (!comparison || !writeAllowed.current || frozen.current) return;
    retryIntent.current = comparison.retry;
    rebase(comparison.latest, comparison.draft);
    setTagInput("");
    setRecovery(null);
    setComparison(null);
    setReviewLater(false);
    setFailure(null);
    selectSave(submit);
    void keepRestored(comparison.latest, comparison.draft);
  };
  async function keepRestored(latest: TaskDto, value: EditorDraft) {
    const patch = detailPatch(latest, value);
    await persist(
      Object.keys(patch).length
        ? {
            taskId: latest.id,
            expectedVersion: latest.version,
            baseEditHash: latest.editHash,
            patch,
            inFlight: retryIntent.current,
            draft: value,
          }
        : null,
    );
  }
  const resolveConflict = (acceptRemote: boolean) => {
    if (!conflict || !writeAllowed.current || frozen.current) return;
    setReviewLater(false);
    rebase(conflict, mergeDetail(start, liveDraft(), conflict, acceptRemote).draft);
    setTagInput("");
    setConflict(null);
    setFailure(null);
    selectSave(true);
  };
  const discardLocalChanges = () => {
    operation.current = null;
    rebase(start, draftFromTask(start));
    setRecovery(null);
    setComparison(null);
    setTagInput("");
    setFailure(null);
    setConflict(null);
    void persist(null);
  };
  const deleteRecoveredDraft = async () => {
    if (!(await persist(null))) return;
    setRecovery(null);
    setComparison(null);
    setReviewLater(false);
    setFailure(null);
  };
  return { cancelLeave, restore, resolveConflict, discardLocalChanges, deleteRecoveredDraft };
}
