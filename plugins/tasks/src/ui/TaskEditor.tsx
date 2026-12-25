import { futureReminderTime, TaskDtoSchema, TaskPatchSchema, type TaskFolderTree } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { TaskExecutionFields, useTaskExecutionSetup } from "./TaskExecutionFields.js";
import { TaskEditorTagField } from "./TaskEditorTagField.js";
import { FolderOptions } from "./TaskFolderEditor.js";
import type { RichEditorPort } from "@huhu/editor/rich";
import { normalizeTag, type TaskDto } from "@huhu/contracts";
import { Button } from "@huhu/ui/controls";
import {
  Banner,
  ConfirmDialog,
  ConflictResolver,
  CopyFeedbackButton,
  KeyValueGrid,
  copyText,
  Segmented,
  Combobox,
  Field,
  FormDialog,
  Select,
} from "@huhu/ui";
import { CalendarDateField, DateTimeField } from "@huhu/ui/date-controls";
import {
  type SavePermit,
  CapabilityError,
  createRequestId,
  createPlanIntentId,
  host,
  useDiscoveredCapabilities,
  useEngine,
  useWorkbenchTimeZone,
  WorkbenchTimeZoneStatus,
} from "@huhu/workbench";
import { Bot, User } from "lucide-react";
import { type ReactNode, useCallback, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { draftFromTask, draftToWritable, emptyDraft, validateDraft, type TaskDraft } from "../shared/draft.js";
import {
  taskDetailDrafts,
  type PendingAgentEdit,
  mergeDetail,
  detailPatch,
  type TaskDetailSnapshot,
} from "./detail-draft.js";
import { conflictFields, rescueText } from "./task-fields.js";
import { useTaskDirtyDocOwner, type TaskDirtyActions } from "./useTaskDirtyDocOwner.js";
import { type TaskEditorWritePort, useTaskEditorWritePort } from "./useTaskEditorWritePort.js";
import { useTaskDetailSessionOwner } from "./useTaskDetailSessionOwner.js";
import {
  draftSessionActive,
  NewTaskDraft,
  pendingCreate,
  rejectedWrite,
  taskReceipt,
  useTaskDraft,
  type CreateIntent,
  type QuickSource,
} from "./task-drafts.js";
import { t } from "./i18n.js";
import { confirmsComposition } from "./TaskQuickAdd.js";
import { dependencyChoices } from "./TaskDependencyPanel.js";
import { recoverTaskReminder } from "./TaskReminderPlans.js";
import { TaskMarkdownInput } from "./compact.js";

export type EditorDraft = TaskDraft & { prerequisiteId?: string | undefined; reminderAt?: string | null | undefined };

/** 新建与编辑共用表单，Agent 执行配置排在通用字段之后。 */
export function TaskEditor({
  open,
  task,
  initial,
  draftScope,
  quickSource,
  candidates,
  folders,
  onClose,
  onClosed,
  onCreate,
  onOpenPath,
  detail,
  retainEditingTask,
  writable = true,
  onSaved,
}: {
  open: boolean;
  task: TaskDto | null;
  initial?: Partial<EditorDraft>;
  draftScope?: string;
  quickSource?: QuickSource | undefined;
  candidates?: readonly TaskDto[];
  folders: TaskFolderTree["folders"];
  onClose(): void;
  onClosed?(): void;
  onOpenPath?(path: string, stillCurrent?: () => boolean): void;
  retainEditingTask?(task: TaskDto | null): void;
  detail?: {
    locked: boolean;
    lockReason: ReactNode;
    actions: ReactNode;
    status: ReactNode;
    completion: ReactNode;
    reminders: ReactNode;
    dependencies: ReactNode;
  };
  writable?: boolean;
  onCreate?(
    input: ReturnType<typeof draftToWritable> & { prerequisiteIds?: string[] },
    reminderAt: string | null | undefined,
    intent: CreateIntent,
  ): Promise<TaskDto>;
  onSaved(saved: TaskDto, source?: QuickSource): void;
}) {
  const engine = useEngine();
  const { edits } = taskDetailDrafts(engine);
  const [pending] = useState(() => task && edits.get(task.id));
  const [start, setStart] = useState(pending?.base ?? task);
  const invalidAgent = useRef<PendingAgentEdit | null>(null);
  const slot = useTaskDraft(engine, task ? "tasks/" + task.id : "tasks-new/" + draftScope);
  const { persist } = slot;
  const [recovery, setRecovery] = useState<string | null>(null);
  const [creating, setCreating] = useState<CreateIntent | null>(null);
  const [reminderTask, setReminderTask] = useState<TaskDto | "missing" | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [reviewLater, setReviewLater] = useState(false);
  const [draftInvalid, setDraftInvalid] = useState(false);
  const [restored, setRestored] = useState(false);
  const [checkingRecovery, setCheckingRecovery] = useState(false);
  const [comparison, setComparison] = useState<{
    latest: TaskDto;
    draft: TaskDraft;
    retry: TaskDetailSnapshot["inFlight"];
  } | null>(null);
  const retryIntent = useRef<TaskDetailSnapshot["inFlight"]>(null);
  const rescue = useMemo(() => {
    if (!recovery) return null;
    try {
      return NewTaskDraft.shape.draft.parse(JSON.parse(recovery).draft);
    } catch {
      return null;
    }
  }, [recovery]);
  const [draft, renderDraft] = useState<EditorDraft>(
    () => pending?.draft ?? (start ? draftFromTask(start) : emptyDraft(initial)),
  );
  const currentDraft = useRef(draft);
  const base = useRef(start);
  const composing = useRef(false);
  const afterComposition = useRef(false);
  const selection = useRef<TaskEditorWritePort | null>(null);
  const [selectionTicket, setSelectionTicket] = useState(0);
  function selectSave(selected: boolean) {
    selection.current = selected ? writer : null;
    if (selected) setSelectionTicket((prior) => prior + 1);
  }
  const savingTask = useRef<Promise<boolean> | null>(null);
  const queued = useRef(false);
  const [dirty, setDirty] = useState(!!pending);
  useLayoutEffect(() => {
    if (task && !dirty) edits.delete(task.id);
  }, [edits, task?.id, dirty]);
  const unsaved = dirty || !!recovery;
  useLayoutEffect(() => {
    if (!start || !retainEditingTask || !unsaved) return;
    retainEditingTask(start);
    return () => retainEditingTask(null);
  }, [start, retainEditingTask, unsaved]);
  const contentRevision = useRef(0);
  const lastBody = useRef(draft.body);
  function replaceDraft(next: EditorDraft) {
    if (JSON.stringify(currentDraft.current) !== JSON.stringify(next)) contentRevision.current++;
    currentDraft.current = next;
    renderDraft(next);
  }
  function setDraft(update: (d: EditorDraft) => EditorDraft, immediate = true) {
    replaceDraft(update(currentDraft.current));
    setDirty(true);
    if (start && immediate) selectSave(true);
  }
  const [planning, setPlanning] = useState(Boolean(initial?.prerequisiteId || initial?.reminderAt));
  const [reminderUnresolved, setReminderUnresolved] = useState(false);
  const planId = useId();
  const canRemind = useDiscoveredCapabilities().data?.some(({ name }) => name === "automations.plans.createUser");
  const prerequisites = useMemo(
    () => (planning && candidates ? dependencyChoices(candidates, new Set()) : []),
    [planning, candidates],
  );
  const [tagInput, renderTagInput] = useState("");
  const tagBuffer = useRef("");
  function setTagInput(value: string) {
    if (value !== tagBuffer.current) contentRevision.current++;
    tagBuffer.current = value;
    renderTagInput(value);
  }
  const composingTag = useRef(false);
  const composingTitle = useRef(false);
  const titleId = useId();
  const folderFieldId = useId();
  const typeId = useId();
  const tagId = useId();
  const spaceId = useId();
  const providerId = useId();
  const targetId = useId();
  const titleInput = useRef<HTMLInputElement>(null);
  // A restored form owns its original source, never the quick text visible when it reopened.
  const source = useRef(quickSource);
  const creatingIntent = useRef<CreateIntent | null>(null);
  const keepNew = (value: EditorDraft, intent: CreateIntent | null) => {
    creatingIntent.current = intent;
    return persist({ draft: value, intent, source: source.current });
  };
  const observedVersion = useRef(task?.version);
  const [problems, setProblems] = useState<string[]>(pending?.problems ?? []);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const bodyPort = useRef<RichEditorPort | null>(null);
  const connectBodyPort = useCallback((port: RichEditorPort | null) => {
    bodyPort.current = port;
  }, []);
  const [failure, setFailure] = useState<string | null>(null);
  const [conflict, setConflict] = useState<TaskDto | null>(null);
  const operation = useRef<TaskDetailSnapshot["inFlight"]>(null);
  const [dispatchUnresolved, setDispatchUnresolved] = useState(false);
  const unresolved = reminderUnresolved || (draft.type === "agent" && dispatchUnresolved);
  const frozen = useRef(false);
  const writeAllowed = useRef(writable);
  useLayoutEffect(() => {
    writeAllowed.current = writable;
  }, [writable]);
  const timeZone = useWorkbenchTimeZone();
  const zone = timeZone.lastKnownZone;
  const scheduleZone = useMemo(() => {
    if (!zone) return null;
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: zone });
      return zone;
    } catch {
      return null;
    }
  }, [zone]);
  const set = <K extends keyof EditorDraft>(k: K, v: EditorDraft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }), k !== "title" && k !== "body");
    if (k === "title" || k === "type")
      setProblems((previous) =>
        previous.filter((problem) => (k === "title" ? problem !== "title" : problem === "title")),
      );
  };
  const execution = useTaskExecutionSetup({
    engine,
    taskId: task?.id,
    open,
    draft,
    setDraft,
    setProblems,
    canPick: () => !frozen.current && writeAllowed.current && currentDraft.current.type === "agent",
  });
  const { directoryIssue, targets } = execution;
  // 合并远端正文后，下一次队列写入可能早于富文本端口接收新值。
  const awaitingBody = useRef(false);
  useLayoutEffect(() => {
    awaitingBody.current = false;
  }, [draft]);
  const editorValue = () =>
    awaitingBody.current ? currentDraft.current.body : (bodyPort.current?.getDraft() ?? currentDraft.current.body);
  const readDraft = async (): Promise<EditorDraft> => {
    const port = bodyPort.current;
    if (!port || awaitingBody.current) return currentDraft.current;
    await port.flush();
    return { ...currentDraft.current, body: editorValue() };
  };
  const requestClose = async () => {
    if (!open || savingRef.current) return;
    try {
      const current = await readDraft();
      const next = includeTag(current);
      if (!start && slot.ready && !draftInvalid && (dirty || restored || creating) && !(await keepNew(next, creating)))
        return;
      if (!frozen.current) onClose();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : String(e));
    }
  };

  const addTag = (raw: string) => {
    const tag = normalizeTag(raw);
    if (tag && !draft.tags.includes(tag) && draft.tags.length < 20) set("tags", [...draft.tags, tag]);
    setTagInput("");
  };
  function includeTag(current: EditorDraft) {
    const tag = normalizeTag(tagBuffer.current);
    return tag && !current.tags.includes(tag) && current.tags.length < 20
      ? { ...current, tags: [...current.tags, tag] }
      : current;
  }

  function liveDraft() {
    return includeTag({ ...currentDraft.current, body: editorValue() });
  }
  function inComposition() {
    return composing.current || composingTag.current || composingTitle.current || bodyPort.current?.isComposing();
  }
  function rebase(next: TaskDto, value: EditorDraft) {
    if (currentDraft.current.body !== value.body) awaitingBody.current = true;
    base.current = next;
    setStart(next);
    replaceDraft(value);
    setDirty(!!Object.keys(detailPatch(next, value)).length);
  }
  const observeRemoteVersion = useEffectEvent(() => {
    if (!task || observedVersion.current === task.version) return;
    observedVersion.current = task.version;
    if (
      !base.current ||
      base.current.id !== task.id ||
      base.current.version === task.version ||
      frozen.current ||
      savingRef.current ||
      operation.current ||
      recovery ||
      conflict ||
      unresolved ||
      inComposition() ||
      tagInput
    )
      return;
    if (!Object.keys(detailPatch(base.current, liveDraft())).length) rebase(task, draftFromTask(task));
  });
  useLayoutEffect(() => {
    observeRemoteVersion();
  }, [task?.id, task?.version]);
  useLayoutEffect(() => {
    if (!slot.ready || !slot.initial || pending) return;
    if (task) {
      setRecovery(slot.initial);
      return;
    }
    try {
      const saved = NewTaskDraft.parse(JSON.parse(slot.initial));
      source.current = saved.source;
      replaceDraft(saved.draft);
      setPlanning(!!(saved.draft.prerequisiteId || saved.draft.reminderAt));
      setCreating(saved.intent);
      setRestored(true);
    } catch {
      setDraftInvalid(true);
    }
  }, [slot.initial, slot.ready, task?.id, pending]);

  function snapshot(): TaskDetailSnapshot | null {
    const original = base.current;
    if (!original) return null;
    const patch = detailPatch(original, liveDraft());
    return Object.keys(patch).length || operation.current
      ? {
          taskId: original.id,
          expectedVersion: original.version,
          baseEditHash: original.editHash,
          patch,
          inFlight: operation.current ?? retryIntent.current,
        }
      : null;
  }
  const keepLocal = () => {
    if (!slot.ready || draftInvalid || recovery) return Promise.resolve(false);
    const value = snapshot();
    if (!start) return savingRef.current ? Promise.resolve(false) : keepNew(liveDraft(), creating);
    return persist(value && { ...value, draft: liveDraft() });
  };
  // Include changes made while waiting for a receipt. Never submit a new task from a checkpoint.
  useLayoutEffect(() => {
    if (!open || !dirty || !slot.ready || recovery || frozen.current || draftInvalid || (!start && savingRef.current))
      return;
    void keepLocal();
  }, [draft, tagInput, dirty, slot.ready, open, recovery]);
  function queueSave() {
    if (!start || frozen.current || recovery || conflict || (operation.current && !savingRef.current)) return;
    if (inComposition()) {
      afterComposition.current = true;
      return;
    }
    if (!savingRef.current && !unresolved && !Object.keys(detailPatch(base.current ?? start, liveDraft())).length) {
      setDirty(false);
      setFailure(null);
      return;
    }
    void save();
  }
  const documentIdentity = start ? "task/" + start.id : "new/" + (draftScope ?? "");
  const writer = useTaskEditorWritePort(engine, documentIdentity, writeOnce);
  const commitSelection = useEffectEvent(() => {
    if (selection.current !== writer) return;
    selection.current = null;
    if (!conflict && !recovery && !operation.current && !savingRef.current) void save();
    else if (savingRef.current) queued.current = true;
  });
  useLayoutEffect(() => {
    commitSelection();
  }, [selectionTicket, writer]);
  // Keep the registration stable across renders, but sample the live bridge and pending tag.
  const revision = () => {
    const body = editorValue();
    if (lastBody.current !== body) {
      lastBody.current = body;
      contentRevision.current++;
    }
    return contentRevision.current;
  };
  const handlers: TaskDirtyActions = {
    label: start?.title ?? (draft.title || t.editor.newTitle),
    drain: async (current) => {
      await readDraft();
      if (current()) revision();
    },
    revision,
    isDirty: () => (start ? !!snapshot() : dirty),
    save: () => (start ? save() : keepLocal()),
    async saveRevision(permit) {
      const valid = () =>
        permit.current() &&
        revision() === permit.revision &&
        !frozen.current &&
        !inComposition() &&
        draftSessionActive(engine);
      if (!valid()) return false;
      if (savingTask.current && (!(await savingTask.current) || !valid())) return false;
      if (!start) return (await keepLocal()) && valid() ? "draft" : false;
      if (!snapshot()) return true;
      if (savingRef.current || !valid()) return false;
      queued.current = false;
      savingRef.current = true;
      setSaving(true);
      const writing = writer.request(permit);
      savingTask.current = writing;
      try {
        return (await writing) && valid() && !snapshot();
      } finally {
        savingTask.current = null;
        savingRef.current = false;
        if (!frozen.current) {
          setSaving(false);
          // A separate blur/selection save may have arrived while this single write ran.
          if (queued.current && !operation.current && !inComposition() && snapshot()) void save();
        }
      }
    },
    checkpoint: () => {
      if (!draftSessionActive(engine)) frozen.current = true;
      if (recovery) return !dirty;
      if (!dirty && !operation.current && !snapshot()) return true;
      if (!slot.ready || draftInvalid) return false;
      if (!start && savingRef.current) void keepNew(liveDraft(), creatingIntent.current ?? creating);
      else void keepLocal();
      return true;
    },
    keepDraft: async () => {
      if (!(await keepLocal())) throw new Error("无法暂存任务草稿");
    },
  };
  const publishDirtyChange = useTaskDirtyDocOwner(engine, documentIdentity, !!start || (open && dirty), handlers);
  // Only editor content, its original version, or a pending persistence transition can change the
  // dirty snapshot. Toolbar/layout renders must not wake every registered document in the Vault.
  useLayoutEffect(() => {
    publishDirtyChange();
  }, [
    publishDirtyChange,
    draft,
    dirty,
    tagInput,
    start,
    saving,
    recovery,
    conflict,
    creating,
    open,
    slot.ready,
    draftInvalid,
  ]);
  useTaskDetailSessionOwner(engine, start?.id, {
    async flush(current) {
      if (!current() || frozen.current || inComposition() || conflict || recovery || failure || !writeAllowed.current)
        return false;
      if (savingTask.current && (!(await savingTask.current) || !current())) return false;
      if ((snapshot() || unresolved) && (!(await save()) || !current())) return false;
      return (current() && !frozen.current && !snapshot() && base.current) || false;
    },
    leave(request, current, flush) {
      if (!current() || frozen.current || request.signal.aborted || inComposition()) return false;
      if (conflict || comparison) return false;
      if (!snapshot() && !unresolved && !savingRef.current) return true;
      return flush().then((result) => {
        if (!current() || request.signal.aborted || frozen.current || inComposition()) return false;
        if (result) return true;
        const edit = invalidAgent.current;
        if (
          request.reason !== "navigation" ||
          !edit ||
          operation.current ||
          conflict ||
          recovery ||
          failure ||
          unresolved ||
          !writeAllowed.current
        )
          return false;
        if (edit.base !== base.current || JSON.stringify(edit.draft) !== JSON.stringify(liveDraft())) return false;
        edits.set(edit.base.id, edit);
        return true;
      });
    },
    freeze() {
      frozen.current = true;
      return snapshot();
    },
  });
  useLayoutEffect(() => {
    frozen.current = false;
    return () => {
      frozen.current = true;
    };
  }, []);

  async function inspectRecovery() {
    if (!recovery || !start || frozen.current || checkingRecovery || !draftSessionActive(engine)) return;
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
      const completed = inflight ? await taskReceipt(engine, "tasks.update", inflight, start.id) : null;
      if (frozen.current || !draftSessionActive(engine)) return;
      const retry = inflight && completed === undefined ? inflight : null;
      const latest = completed ?? (await engine.call<TaskDto>("tasks.read", { id: start.id }));
      if (frozen.current || !draftSessionActive(engine)) return;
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
      if (!frozen.current)
        setFailure(
          error instanceof Error && error.name !== "ZodError" && !(error instanceof SyntaxError)
            ? error.message
            : "无法解析本机草稿，请先复制可恢复的内容。",
        );
    } finally {
      if (!frozen.current) setCheckingRecovery(false);
    }
  }

  function save(): Promise<boolean> {
    if (inComposition()) {
      afterComposition.current = true;
      return Promise.resolve(false);
    }
    if (savingTask.current) {
      if (start) queued.current = true;
      return savingTask.current;
    }
    savingRef.current = true;
    setSaving(true);
    const run = async () => {
      try {
        do {
          queued.current = false;
          if (!(await writer.request())) return false;
        } while (start && queued.current && !frozen.current);
        return !frozen.current;
      } finally {
        savingTask.current = null;
        savingRef.current = false;
        if (!frozen.current) setSaving(false);
      }
    };
    savingTask.current = run();
    return savingTask.current;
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

  async function writeOnce(scopeCurrent: () => boolean, permit?: SavePermit): Promise<boolean> {
    const closed = () => !scopeCurrent() || frozen.current;
    const allowed = () =>
      scopeCurrent() && (!permit || (permit.current() && permit.revision === revision() && !!start));
    if (!allowed()) return false;
    invalidAgent.current = null;
    if (
      !slot.ready ||
      draftInvalid ||
      recovery ||
      !open ||
      !writeAllowed.current ||
      closed() ||
      !draftSessionActive(engine) ||
      conflict ||
      inComposition()
    )
      return false;
    setFailure(null);
    try {
      const original = base.current;
      if (!original && creating) {
        const active = () => !closed() && draftSessionActive(engine) && writeAllowed.current;
        const result = creating.taskId
          ? await readReminderTask(creating.taskId)
          : await taskReceipt(engine, "tasks.create", creating);
        if (!active()) return false;
        if (creating.taskId && (!result || result.id !== creating.taskId))
          throw new Error("读取的任务与原任务不匹配。");
        if (result) {
          const current = liveDraft();
          if (current.reminderAt) {
            const intent = {
              ...creating,
              taskId: result.id,
              reminderIntentId: creating.reminderIntentId ?? createPlanIntentId(),
            };
            setReminderTask(result);
            setCreating(intent);
            if (!(await keepNew(current, intent)) || !active()) return false;
            await recoverTaskReminder(engine, result, current.reminderAt, intent.reminderIntentId, active);
          }
          if (!active() || !(await persist(null))) return false;
          if (!closed()) onSaved(result, source.current);
          return true;
        }
        if (result === null) {
          setCreating(null);
          await keepNew(liveDraft(), null);
          if (!active()) return false;
          setFailure("原创建操作已失败，请检查草稿后重新提交。");
          return false;
        }
        // A missing receipt can only be retried with this same key and locked form.
      }
      if (original && operation.current) {
        const previous = operation.current;
        const fresh = await taskReceipt(engine, "tasks.update", previous, original.id);
        if (!allowed() || closed() || !draftSessionActive(engine) || !writeAllowed.current) return false;
        if (fresh) {
          const sent = { ...original, ...previous.patch };
          const remaining = detailPatch(sent, liveDraft());
          operation.current = null;
          const merged = mergeDetail(sent, liveDraft(), fresh);
          if (merged.conflicts.length) {
            rebase(sent, liveDraft());
            setConflict(fresh);
            return false;
          }
          rebase(fresh, merged.draft);
          await keepLocal();
          if (closed()) return false;
          onSaved(fresh);
          if (permit) return !Object.keys(remaining).length;
          queued.current = !!Object.keys(remaining).length;
          return true;
        }
        const remote = await engine.call<TaskDto>("tasks.read", { id: original.id });
        if (closed() || !draftSessionActive(engine)) return false;
        retryIntent.current = fresh === undefined ? previous : null;
        operation.current = null;
        setConflict(remote);
        if (retryIntent.current) setFailure("未查到原操作。请核对最新版本，重提将沿用原操作标识。");
        await keepLocal();
        return false;
      }
      if (unresolved) {
        if (reminderUnresolved) setPlanning(true);
        setFailure("请确认日期字段中的时间。");
        return false;
      }
      const current = includeTag(await readDraft());
      if (!allowed() || closed() || !writeAllowed.current) return false;
      if (inComposition()) {
        afterComposition.current = true;
        return false;
      }
      const patch = original ? detailPatch(original, current) : undefined;
      if (current.type === "agent" && current.availableAt !== (original?.availableAt ?? null) && !timeZone.zone) {
        setFailure("请在工作台时区读取成功后再保存时间");
        return false;
      }
      const bad = validateDraft(current).filter(
        (field) => field === "title" || !patch || "execution" in patch || "type" in patch,
      );
      if (current.type === "agent" && (!patch || "execution" in patch || "type" in patch)) {
        if (directoryIssue) bad.push("space");
        if (targets.issue) bad.push(current.target && current.target.mode !== "new" ? "target" : "provider");
      }
      setProblems(bad);
      if (bad.length > 0) {
        if (original && current.type === "agent" && bad.some((field) => field !== "title"))
          invalidAgent.current = { base: original, draft: current, problems: bad };
        if (!original) {
          const fields: Record<string, string> = {
            title: titleId,
            space: spaceId,
            provider: providerId,
            target: targetId,
          };
          const first = fields[bad[0]!];
          if (first) requestAnimationFrame(() => document.getElementById(first)?.focus());
        }
        return false;
      }
      if (original && patch) {
        if (!Object.keys(patch).length) {
          setDirty(false);
          await persist(null);
          return true;
        }
        if (detail?.locked && ("type" in patch || "execution" in patch))
          throw new Error("任务正在运行，暂时无法更换执行目标。");
        const intentKey = retryIntent.current?.intentKey ?? createRequestId();
        operation.current = { capability: "tasks.update", intentKey, patch };
        if (!(await keepLocal()) || closed() || !writeAllowed.current || !draftSessionActive(engine) || !allowed()) {
          operation.current = null;
          if (permit && !closed()) await keepLocal();
          return false;
        }
        retryIntent.current = null;
        let saved: TaskDto;
        try {
          saved = await engine.call<TaskDto>(
            "tasks.update",
            { id: original.id, expectedVersion: original.version, baseEditHash: original.editHash, patch },
            { write: true, intentKey },
          );
        } catch (error) {
          // Leave the durable in-flight intent for the next owner to inspect. A
          // detached or revoked writer must not fetch the old record or adopt it.
          if (closed() || !writeAllowed.current || !draftSessionActive(engine)) return false;
          if (error instanceof CapabilityError && error.code === "VERSION_CONFLICT" && rejectedWrite(error)) {
            operation.current = null;
            await keepLocal();
            if (!allowed() || closed() || !writeAllowed.current || !draftSessionActive(engine)) return false;
            const fresh = await engine.call<TaskDto>("tasks.read", { id: original.id });
            if (!allowed() || closed() || !writeAllowed.current || !draftSessionActive(engine)) return false;
            const merged = mergeDetail(original, liveDraft(), fresh);
            if (merged.conflicts.length || fresh.version === original.version) {
              setConflict(fresh);
              return false;
            }
            rebase(fresh, merged.draft);
            if (permit) return false;
            queued.current = true;
            return true;
          }
          if (rejectedWrite(error)) operation.current = null;
          else if (error instanceof CapabilityError && typeof error.details?.["operationId"] === "string")
            operation.current = {
              capability: "tasks.update",
              intentKey,
              patch,
              operationId: error.details["operationId"],
            };
          if (!closed()) await keepLocal();
          throw error;
        }
        operation.current = null;
        if (closed()) return false;
        const value = liveDraft();
        const next = draftFromTask(saved);
        for (const key of Object.keys(next) as (keyof TaskDraft)[]) {
          if (JSON.stringify(value[key]) !== JSON.stringify(current[key])) Object.assign(next, { [key]: value[key] });
        }
        rebase(saved, next);
        await keepLocal();
        if (closed()) return false;
        onSaved(saved);
        return true;
      }

      if (!onCreate) return false;
      const { prerequisiteId, reminderAt } = current;
      if (
        prerequisiteId &&
        !candidates?.some((row) => row.id === prerequisiteId && !row.readOnly && !row.recoveryProblem)
      ) {
        setPlanning(true);
        setFailure("前置任务已不可用，请重新选择或清除。");
        return false;
      }
      if (reminderAt && (!timeZone.zone || !canRemind || !futureReminderTime(reminderAt))) {
        setPlanning(true);
        setFailure(
          !canRemind || !timeZone.zone
            ? "当前无法创建提醒，请清除提醒或恢复权限和时区后再保存。"
            : "请选择未来的提醒时间。",
        );
        return false;
      }
      const intent = creating ?? {
        intentKey: createRequestId(),
        ...(reminderAt && { reminderIntentId: createPlanIntentId() }),
      };
      if (!(await keepNew(current, intent)) || closed() || !writeAllowed.current || !draftSessionActive(engine))
        return false;
      let saved: TaskDto;
      try {
        saved = await onCreate(
          { ...draftToWritable(current), ...(prerequisiteId && { prerequisiteIds: [prerequisiteId] }) },
          reminderAt,
          intent,
        );
      } catch (cause) {
        const next = pendingCreate(intent, cause);
        if (!closed()) {
          setCreating(next);
          await keepNew(current, next);
        }
        throw cause;
      }
      if (closed() || !draftSessionActive(engine)) return false;
      await persist(null);
      if (!closed()) onSaved(saved, source.current);
      return true;
    } catch (e) {
      if (!closed()) setFailure(e instanceof Error ? e.message : String(e));
      return false;
    }
  }
  const err = (k: string): string | null => (problems.includes(k) ? (t.editor.errors[k] ?? null) : null);

  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const exportRevision = useRef(0);
  const rescueDraft = () => rescue ?? comparison?.draft ?? liveDraft();
  const clipboardLimit = 100_000;
  useLayoutEffect(() => {
    exportRevision.current++;
    if (exportNotice === null) return;
    // Retire feedback for the previous revision, including pending save dialogs.
    const unresolvedDraft = conflict || recovery || (!writable && dirty);
    const value = rescueDraft();
    setExportNotice(
      unresolvedDraft && (value.body.length > clipboardLimit || rescueText(value, folders).length > clipboardLimit)
        ? "当前草稿可另存为文本文件。"
        : null,
    );
  }, [draft, tagInput, recovery, comparison, conflict, dirty, writable, folders]);

  const copyDraft = async () => {
    const text = rescueText(rescueDraft(), folders);
    const desktopHost = host();
    exportRevision.current++;
    // The desktop IPC resolves without writing above this UTF-16 length.
    if (desktopHost?.copyText && text.length > clipboardLimit) {
      setExportNotice("完整草稿超过桌面剪贴板的 100,000 字符上限，未复制。请另存为文本文件。");
      return false;
    }
    setExportNotice(null);
    return (await copyText(text, desktopHost?.copyText)) === "copied";
  };
  async function exportDraft() {
    const revision = ++exportRevision.current;
    const report = (message: string) => {
      if (!frozen.current && exportRevision.current === revision) setExportNotice(message);
    };
    try {
      const saved = await host()?.saveTextFile("任务草稿.txt", rescueText(rescueDraft(), folders));
      report(saved ? "完整草稿已另存为文本文件。" : "草稿未保存，请重新选择保存位置。");
    } catch {
      report("保存失败，请重试。");
    }
  }
  const storageIssue = slot.error || (draftInvalid ? "无法读取本机草稿，请检查草稿后重试。" : "");
  const storageBanner = storageIssue ? (
    <Banner
      tone="danger"
      action={
        !slot.ready ? (
          <Button onClick={slot.retry}>重新读取草稿</Button>
        ) : draftInvalid && writable ? (
          <Button
            onClick={async () => {
              if (await persist(null)) setDraftInvalid(false);
            }}
          >
            删除损坏的草稿
          </Button>
        ) : undefined
      }
    >
      {storageIssue}
    </Banner>
  ) : null;
  const titleField = (
    <Field label={t.editor.name} htmlFor={titleId} error={err("title")}>
      <input
        ref={titleInput}
        id={titleId}
        aria-required="true"
        aria-invalid={problems.includes("title")}
        aria-describedby={err("title") ? `${titleId}-error` : undefined}
        {...(start && { className: "hu-input-heading", "data-testid": "detail-title", "data-detail-focus": true })}
        value={draft.title}
        maxLength={200}
        onChange={(event) => set("title", event.target.value)}
        onCompositionStart={() => {
          composingTitle.current = true;
        }}
        onCompositionEnd={() => {
          composingTitle.current = false;
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            if (!start || composingTitle.current || confirmsComposition(event)) event.preventDefault();
            else if (start) {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }
        }}
        placeholder={t.editor.namePlaceholder}
      />
    </Field>
  );
  const folderField = (
    <Field label={t.editor.folder} htmlFor={folderFieldId} layout={start ? "inline" : undefined}>
      <Select
        id={folderFieldId}
        value={draft.folderId ?? ""}
        onChange={(event) => set("folderId", event.currentTarget.value || null)}
        data-testid="task-folder"
      >
        {draft.folderId && !folders.some(({ id }) => id === draft.folderId) ? (
          <option value={draft.folderId} disabled>
            分类不存在
          </option>
        ) : null}
        <FolderOptions folders={folders} />
      </Select>
    </Field>
  );
  const typeField = (
    <Field label={t.editor.type} htmlFor={typeId}>
      <Select
        id={typeId}
        value={draft.type}
        onChange={(event) => set("type", event.target.value === "agent" ? "agent" : "human")}
        data-testid="task-type"
      >
        <option value="human">{t.editor.human}</option>
        <option value="agent">{t.editor.agent}</option>
      </Select>
    </Field>
  );
  const tagsField = (
    <TaskEditorTagField
      id={tagId}
      editing={!!start}
      tags={draft.tags}
      input={tagInput}
      composing={composingTag}
      onTags={(tags) => set("tags", tags)}
      onInput={(value) => {
        setTagInput(value);
        setDirty(true);
      }}
      onAdd={addTag}
    />
  );
  const dates = (
    <>
      <WorkbenchTimeZoneStatus status={timeZone} />
      <CalendarDateField
        label={t.editor.due}
        showLabel
        value={draft.due}
        onChange={(value) => set("due", value)}
        data-testid="task-due"
      />
    </>
  );
  const bodyField = (
    <Field label={t.editor.body} help={t.editor.bodyHint}>
      <div className="tasks-body-editor" data-task-body-editor="" data-testid="task-body">
        <TaskMarkdownInput
          id={`task-body-${start?.id ?? "new"}`}
          value={draft.body}
          onChange={(v) => set("body", v)}
          onPort={connectBodyPort}
          {...(onOpenPath && { onOpen: onOpenPath })}
          placeholder={t.editor.bodyLabel}
        />
      </div>
    </Field>
  );
  const fields = (
    <>
      {" "}
      {!start && (
        <>
          {titleField}
          {bodyField}
          {folderField}
          {tagsField}
          {dates}
          {typeField}
        </>
      )}
      {!start && candidates ? (
        <>
          <Button
            variant="ghost"
            aria-expanded={planning}
            aria-controls={planId}
            disabled={reminderUnresolved}
            onClick={() => setPlanning(!planning)}
            data-testid="task-planning"
          >
            前置任务与提醒{draft.prerequisiteId ? " · 已选前置" : ""}
            {draft.reminderAt ? " · 已设时间" : ""}
          </Button>
          <section id={planId} hidden={!planning}>
            {planning ? (
              <div className="tasks-create-plan">
                <div className="tasks-dependency-picker">
                  <span className="hu-field-label">前置任务</span>
                  <Combobox
                    label="前置任务"
                    placeholder="按分类或标题搜索"
                    options={prerequisites}
                    value={draft.prerequisiteId ?? ""}
                    onChange={(id) => set("prerequisiteId", id)}
                  />
                  {draft.prerequisiteId ? (
                    <Button variant="ghost" onClick={() => set("prerequisiteId", "")}>
                      清除前置
                    </Button>
                  ) : null}
                </div>
                <DateTimeField
                  label="提醒时间"
                  showLabel
                  name="reminderAt"
                  data-testid="task-create-reminder"
                  field={{ kind: "instant", value: draft.reminderAt ?? null }}
                  timeZone={scheduleZone}
                  disabled={!timeZone.zone || !scheduleZone || !canRemind}
                  onUnresolvedChange={setReminderUnresolved}
                  onChange={(next) => {
                    if (next.kind === "instant") set("reminderAt", next.value);
                  }}
                />
                {draft.reminderAt && (!timeZone.zone || !canRemind) ? (
                  <Button variant="ghost" onClick={() => set("reminderAt", null)}>
                    清除提醒
                  </Button>
                ) : null}
                <p className="tasks-hint">
                  {canRemind ? "任务创建后单独保存提醒，可在任务详情管理。" : "当前会话无法创建提醒。"}
                </p>
              </div>
            ) : null}
          </section>
        </>
      ) : null}
      {draft.type === "agent" ? (
        <TaskExecutionFields
          setup={execution}
          draft={draft}
          locked={detail?.locked === true}
          err={err}
          spaceId={spaceId}
          providerId={providerId}
          targetId={targetId}
          scheduleZone={scheduleZone}
          timeZoneReady={!!timeZone.zone}
          onUnresolved={setDispatchUnresolved}
          set={set}
          setDraft={setDraft}
          setProblems={setProblems}
        />
      ) : null}
    </>
  );

  if (start && detail) {
    const blocked = !writable || !!recovery || !slot.ready;
    const latestConflict = comparison?.latest ?? conflict;
    const local = comparison?.draft ?? draft;
    const proposed = conflict ? mergeDetail(start, draft, conflict).draft : local;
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
    const blur = (event: React.FocusEvent<HTMLElement>) => {
      const next = event.relatedTarget;
      if (
        next instanceof Element &&
        (event.currentTarget.contains(next) ||
          next.closest(".hu-date-popover,.hu-combobox-list,[data-mention-list],.hu-action-menu,[role=toolbar]"))
      )
        return;
      queueSave();
    };
    return (
      <div
        className="tasks-editor tasks-inline-editor"
        data-testid="task-detail-editor"
        role="group"
        aria-label={t.editor.editTitle}
        onCompositionStartCapture={() => {
          composing.current = true;
        }}
        onCompositionEndCapture={() => {
          composing.current = false;
          if (afterComposition.current) {
            afterComposition.current = false;
            void Promise.resolve().then(queueSave);
          }
        }}
      >
        <div className="tasks-edit-bar">
          <div inert={blocked || detail.locked} aria-disabled={blocked || detail.locked}>
            <Segmented<TaskDraft["type"]>
              label="执行方式"
              testId="task-mode"
              value={draft.type}
              options={[
                { value: "human", label: "个人待办", icon: User },
                { value: "agent", label: "Agent 执行", icon: Bot },
              ]}
              onChange={(mode) => {
                if (!blocked && !detail.locked) set("type", mode);
              }}
            />
          </div>
          <span role="status" data-testid="task-save-state">
            {saving
              ? "保存中…"
              : failure || conflict || recovery || problems.length || unresolved
                ? "待处理"
                : dirty
                  ? "编辑中"
                  : "已保存"}
          </span>
          {detail.actions}
        </div>
        {detail.lockReason}
        {storageBanner}
        {exportNotice && (
          <Banner action={<Button onClick={() => void exportDraft()}>另存完整草稿</Button>}>
            <span role="status">{exportNotice}</span>
          </Banner>
        )}
        {!writable && (
          <Banner
            tone="danger"
            action={
              <>
                <CopyFeedbackButton label="复制本地修改" text="复制本地修改" onCopy={copyDraft} />
                <Button
                  disabled={saving}
                  onClick={() => {
                    operation.current = null;
                    rebase(start, draftFromTask(start));
                    setRecovery(null);
                    setComparison(null);
                    setTagInput("");
                    setFailure(null);
                    setConflict(null);
                    void persist(null);
                  }}
                >
                  放弃本地修改
                </Button>
              </>
            }
          >
            任务已删除或变为只读。请复制未保存的内容。
          </Banner>
        )}
        {recovery && writable && (
          <section aria-label="本机任务草稿">
            <Banner tone="blue">本机有尚未确认的任务草稿。请核对原操作和最新版本。</Banner>
            <Button disabled={checkingRecovery} onClick={() => void inspectRecovery()}>
              核对草稿与原操作
            </Button>
            {!comparison && rescue ? (
              <CopyFeedbackButton label="复制本地修改" text="复制本地修改" onCopy={copyDraft} />
            ) : null}
            <Button
              disabled={checkingRecovery}
              onClick={async () => {
                if (!(await persist(null))) return;
                setRecovery(null);
                setComparison(null);
                setReviewLater(false);
                setFailure(null);
              }}
            >
              删除本机草稿
            </Button>
          </section>
        )}
        {failure && (
          <Banner
            tone="danger"
            action={
              !recovery && !conflict ? (
                <Button disabled={saving || !writable} onClick={() => void save()}>
                  重试
                </Button>
              ) : undefined
            }
          >
            {failure}
          </Banner>
        )}
        {latestConflict && writable && (
          <section aria-label="版本冲突">
            {reviewLater ? (
              <Button onClick={() => setReviewLater(false)}>继续核对版本</Button>
            ) : (
              <>
                <h3>核对最新版本</h3>
                <KeyValueGrid items={[{ label: "最新版本", value: latestConflict.version, truncate: true }]} />
                <ConflictResolver
                  fields={conflictFields(proposed, draftFromTask(latestConflict), folders)}
                  loading={saving || checkingRecovery}
                  onCopy={copyDraft}
                  onCancel={cancelLeave}
                  onResubmit={() => (comparison ? restore(true) : resolveConflict(false))}
                />
                {comparison ? (
                  <Button onClick={() => restore(false)}>恢复到编辑器</Button>
                ) : (
                  <Button disabled={saving} onClick={() => resolveConflict(true)}>
                    采用新版
                  </Button>
                )}
              </>
            )}
          </section>
        )}
        <div className="tasks-detail-head">
          {detail.completion}
          <div className="tasks-detail-name" onBlur={blur}>
            <fieldset disabled={blocked}>{titleField}</fieldset>
          </div>
          {detail.status}
        </div>
        <div className="tasks-props" data-testid="detail-props">
          <fieldset disabled={blocked}>{folderField}</fieldset>
          <fieldset disabled={blocked} onBlur={blur}>
            {tagsField}
          </fieldset>
          <fieldset disabled={blocked}>{dates}</fieldset>
          {detail.reminders}
        </div>
        <fieldset disabled={blocked} onBlur={blur}>
          {bodyField}
        </fieldset>
        {detail.dependencies}
        <fieldset disabled={blocked}>{fields}</fieldset>
      </div>
    );
  }

  const form = (
    <FormDialog
      open={open}
      busy={saving || confirmDiscard}
      dismissOnBackdrop
      {...(onClosed && { onClosed })}
      compact
      layout="small-form"
      testId="task-editor"
      title={t.editor.newTitle}
      initialFocusRef={titleInput}
      error={failure ? (creating?.taskId ? failure : `${t.editor.saveFailed}：${failure}`) : null}
      onClose={requestClose}
      onSubmit={(event) => event.preventDefault()}
      actions={() => (
        <>
          <Button onClick={requestClose}>{t.editor.cancel}</Button>
          <Button
            type="button"
            onClick={() => void save()}
            variant="primary"
            disabled={!slot.ready || draftInvalid || !writable}
            loading={saving}
            data-testid="task-save"
          >
            {creating?.taskId ? "核对并续办提醒" : creating ? "核对并重试创建" : t.editor.save}
          </Button>
        </>
      )}
      main={
        <>
          {storageBanner}
          {creating?.taskId ? (
            <Banner
              action={
                reminderTask === "missing" ? (
                  <Button disabled={saving} onClick={() => setConfirmDiscard(true)}>
                    放弃续办记录
                  </Button>
                ) : (
                  reminderTask && (
                    <Button
                      disabled={saving}
                      onClick={async () => {
                        if (!savingRef.current && (await persist(null)) && !frozen.current)
                          onSaved(reminderTask, source.current);
                      }}
                    >
                      放弃续办提醒并打开任务
                    </Button>
                  )
                )
              }
            >
              {reminderTask === "missing" ? "本地仍保留续办记录。" : "任务已创建，将先核对已有提醒。"}原提醒时间为{" "}
              {scheduleZone
                ? formatVaultInstant(draft.reminderAt, scheduleZone, { includeYear: true })
                : draft.reminderAt}
              。
            </Banner>
          ) : creating ? (
            <Banner>将先核对原操作。若未查到记录，会沿用原标识重试创建。创建成功后会核对随单提醒。</Banner>
          ) : restored ? (
            <Banner tone="blue">已恢复本机草稿，确认保存后才会创建任务。</Banner>
          ) : null}
          <div
            className="tasks-editor"
            inert={!slot.ready || draftInvalid || saving || !!creating || !writable}
            onBlur={() => {
              if (open && dirty && !savingRef.current) void keepLocal();
            }}
          >
            {fields}
          </div>
        </>
      }
    />
  );
  return (
    <>
      {form}
      <ConfirmDialog
        open={open && confirmDiscard}
        testId="task-discard-reminder"
        title="放弃续办记录？"
        confirmLabel="确认放弃"
        danger
        loading={saving}
        error={slot.error ? "无法删除本地续办记录，请检查本机存储后重试。" : null}
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => void discardReminderRecord()}
      >
        <p>仅删除本机保存的「{draft.title}」提醒续办记录。任务和已有提醒不受影响，放弃后无法再从这里续办。</p>
      </ConfirmDialog>
    </>
  );
}
