import { futureReminderTime } from "@huhu/contracts";
import { useTaskExecutionSetup } from "./TaskExecutionFields.js";
import type { RichEditorPort } from "@huhu/editor/rich";
import { normalizeTag, type TaskDto } from "@huhu/contracts";
import {
  type SavePermit,
  CapabilityError,
  createRequestId,
  createPlanIntentId,
  useDiscoveredCapabilities,
  useEngine,
  useWorkbenchTimeZone,
} from "@huhu/workbench";
import { useCallback, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import { draftFromTask, draftToWritable, emptyDraft, validateDraft, type TaskDraft } from "../shared/draft.js";
import {
  taskDetailDrafts,
  type PendingAgentEdit,
  mergeDetail,
  detailPatch,
  type TaskDetailSnapshot,
} from "./detail-draft.js";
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
} from "./task-drafts.js";
import { t } from "./i18n.js";
import { dependencyChoices } from "./TaskDependencyPanel.js";
import { recoverTaskReminder } from "./task-reminder-operations.js";
import { taskEditorFields } from "./TaskEditorFields.js";
import { renderTaskEditorInline } from "./TaskEditorInline.js";
import { renderTaskEditorCreate } from "./TaskEditorCreate.js";
import { taskEditorStorageBanner } from "./TaskEditorStorageBanner.js";
import { useTaskDraftExport } from "./useTaskDraftExport.js";
import { taskEditorRecoveryActions, taskEditorInlineRecoveryActions } from "./task-editor-recovery-actions.js";
import type { EditorDraft, TaskEditorComparison, TaskEditorProps } from "./task-editor-types.js";

export type { EditorDraft } from "./task-editor-types.js";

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
}: TaskEditorProps) {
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
  const [comparison, setComparison] = useState<TaskEditorComparison | null>(null);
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
  const reminderAllowed = useRef(canRemind === true);
  useLayoutEffect(() => {
    writeAllowed.current = writable;
    reminderAllowed.current = canRemind === true;
  }, [writable, canRemind]);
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

  const { inspectRecovery, readReminderTask, discardReminderRecord } = taskEditorRecoveryActions({
    engine,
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
    savingRef,
    setReminderTask,
    setSaving,
    setDirty,
    setConfirmDiscard,
    onClose,
  });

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
  async function writeOnce(scopeCurrent: () => boolean, permit?: SavePermit): Promise<boolean> {
    const closed = () => !scopeCurrent() || frozen.current;
    const mayStartReminder = () =>
      !closed() && draftSessionActive(engine) && writeAllowed.current && reminderAllowed.current;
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
            await recoverTaskReminder(engine, result, current.reminderAt, intent.reminderIntentId, active, mayStartReminder);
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
      let created: Awaited<ReturnType<NonNullable<TaskEditorProps["onCreate"]>>>;
      try {
        created = await onCreate(
          { ...draftToWritable(current), ...(prerequisiteId && { prerequisiteIds: [prerequisiteId] }) },
          reminderAt,
          intent,
          mayStartReminder,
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
      const saved = created.task;
      if (created.reminderDeferred) {
        const pending = { ...intent, taskId: saved.id };
        setCreating(pending);
        setReminderTask(saved);
        await keepNew(current, pending);
        if (!closed()) setFailure("任务已创建。提醒尚未提交，恢复权限后可核对并继续。");
        return false;
      }
      await persist(null);
      if (!closed()) onSaved(saved, source.current);
      return true;
    } catch (e) {
      if (!closed()) setFailure(e instanceof Error ? e.message : String(e));
      return false;
    }
  }
  const err = (k: string): string | null => (problems.includes(k) ? (t.editor.errors[k] ?? null) : null);

  const { exportNotice, copyDraft, exportDraft } = useTaskDraftExport({
    draft,
    tagInput,
    recovery,
    comparison,
    conflict,
    dirty,
    writable,
    folders,
    frozen,
    rescueDraft: () => rescue ?? comparison?.draft ?? liveDraft(),
  });
  const storageBanner = taskEditorStorageBanner({
    slot,
    draftInvalid,
    writable,
    deleteCorruptDraft: async () => {
      if (await persist(null)) setDraftInvalid(false);
    },
  });
  const fieldsView = taskEditorFields({
    start,
    draft,
    folders,
    problems,
    err,
    titleInput,
    composingTitle,
    titleId,
    folderFieldId,
    typeId,
    tagId,
    tagInput,
    composingTag,
    setTagInput,
    setDirty,
    addTag,
    connectBodyPort,
    onOpenPath,
    timeZone,
    candidates,
    planning,
    planId,
    reminderUnresolved,
    setPlanning,
    prerequisites,
    scheduleZone,
    canRemind,
    setReminderUnresolved,
    execution,
    detail,
    spaceId,
    providerId,
    targetId,
    setDispatchUnresolved,
    set,
    setDraft,
    setProblems,
  });

  if (start && detail) {
    const recoveryActions = taskEditorInlineRecoveryActions({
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
    });
    const blur = (event: FocusEvent<HTMLElement>) => {
      const next = event.relatedTarget;
      if (
        next instanceof Element &&
        (event.currentTarget.contains(next) ||
          next.closest(".hu-date-popover,.hu-combobox-list,[data-mention-list],.hu-action-menu,[role=toolbar]"))
      )
        return;
      queueSave();
    };
    return renderTaskEditorInline({
      start,
      detail,
      draft,
      writable,
      recovery,
      slotReady: slot.ready,
      comparison,
      conflict,
      saving,
      failure,
      problems,
      unresolved,
      dirty,
      storageBanner,
      exportNotice,
      rescue,
      checkingRecovery,
      reviewLater,
      fieldsView,
      set,
      exportDraft,
      copyDraft,
      inspectRecovery,
      save,
      setReviewLater,
      blur,
      folders,
      ...recoveryActions,
      onCompositionStart: () => {
        composing.current = true;
      },
      onCompositionEnd: () => {
        composing.current = false;
        if (afterComposition.current) {
          afterComposition.current = false;
          void Promise.resolve().then(queueSave);
        }
      },
    });
  }

  return renderTaskEditorCreate({
    open,
    saving,
    confirmDiscard,
    onClosed,
    titleInput,
    failure,
    creating,
    requestClose,
    save,
    slotReady: slot.ready,
    draftInvalid,
    writable,
    storageBanner,
    reminderTask,
    setConfirmDiscard,
    scheduleZone,
    draft,
    restored,
    fields: fieldsView.fields,
    slotError: slot.error,
    discardReminderRecord,
    abandonContinuation: async () => {
      if (reminderTask && reminderTask !== "missing" && !savingRef.current && (await persist(null)) && !frozen.current)
        onSaved(reminderTask, source.current);
    },
    checkpointOnBlur: () => {
      if (open && dirty && !savingRef.current) void keepLocal();
    },
  });
}
