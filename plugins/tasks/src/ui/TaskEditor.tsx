import { futureReminderTime, TaskDtoSchema, TaskPatchSchema, type TaskFolderTree } from "@huhu/contracts";
import { FolderOptions } from "./TaskFolderEditor.js";
import type { RichEditorPort } from "@huhu/editor/rich";
import { agentById, dispatchTargetReason } from "@huhu/plugin-homecli/shared";
import { normalizeTag, type TaskDto, type TaskHistorySelection } from "@huhu/contracts";
import { Button } from "@huhu/ui/controls";
import { useExecutionTargets, waitingTarget } from "./execution-targets.js";
import { Segmented, Combobox, CalendarDateField, DateTimeField, Field, FormDialog, IconButton, Select } from "@huhu/ui";
import {
  browserDraftStorage,
  browserSessionLifetime,
  registerDirtyDoc,
  CapabilityError,
  createRequestId,
  host,
  useCapability,
  useDiscoveredCapabilities,
  useEngine,
  useWorkbenchTimeZone,
  WorkbenchTimeZoneStatus,
  type ExitRequest,
} from "@huhu/workbench";
import { Bot, User, FolderOpen, X } from "lucide-react";
import { type ReactNode, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { draftFromTask, draftToWritable, emptyDraft, validateDraft, type TaskDraft } from "../shared/draft.js";
import { taskDetailDrafts, type PendingAgentEdit, mergeDetail, detailValues, detailPatch, registerTaskDetailSession, type TaskDetailSession, type TaskDetailSnapshot } from "./detail-draft.js";
import { t } from "./i18n.js";
import { confirmsComposition } from "./TaskQuickAdd.js";
import { dependencyChoices } from "./TaskDependencyPanel.js";
import { TaskMarkdownInput } from "./compact.js";

interface Space {
  id: string;
  name: string;
  root: string;
  machineId: string;
  binding?: { status: string };
}
function historyOption(nativeId: string, selection: TaskHistorySelection | undefined): string {
  return JSON.stringify(["resume", nativeId, selection?.historyId, selection?.historyRevision, selection?.machineId, selection?.spaceId, selection?.spaceRevision]);
}

function DispatchTargetSelect({
  field,
  query,
  target,
  error,
  onChange,
}: {
  field: string;
  query: ReturnType<typeof useExecutionTargets>;
  target: TaskDraft["target"];
  error: string | null;
  onChange(target: TaskDraft["target"], provider?: string): void;
}) {
  const entries = (query.data ?? []).flatMap((entry) => {
    if (entry.mode === "existing" && entry.sessionId) return [{ ...entry, value: `session:${entry.sessionId}`, label: entry.sessionId }];
    if (entry.mode === "resume" && entry.nativeSessionId && entry.history)
      return [{ ...entry, value: historyOption(entry.nativeSessionId, entry.history), label: `${entry.historyTitle ?? "原生历史"} · ${entry.nativeSessionId.slice(0, 8)}` }];
    return [];
  });
  const picked = target?.mode === "existing" ? target.sessionId : null;
  const savedHistory = target?.mode === "resume";
  const value = picked ? `session:${picked}` : savedHistory ? historyOption(target.nativeSessionId, target.history) : "new";
  const missing = value !== "new" && !entries.some((entry) => entry.value === value);
  const message = error ?? query.issue;
  const renderOption = ({ value, label, provider, available, reason }: (typeof entries)[number]) => {
    const waiting = waitingTarget(reason);
    return (
      <option key={value} value={value} disabled={!available && !waiting}>
        {agentById(provider)?.displayName ?? provider} · {label} · {available ? "可用" : dispatchTargetReason(reason)}
      </option>
    );
  };
  const live = entries.filter((entry) => entry.mode === "existing");
  const history = entries.filter((entry) => entry.mode === "resume");
  const unsupported = (query.data ?? []).filter((entry) => entry.mode === "resume" && !entry.history);
  return (
    <div className="hu-field">
      <label className="hu-field-label" htmlFor={field}>
        会话目标
      </label>
      <Select
        id={field}
        name="executionTarget"
        value={value}
        aria-invalid={message ? true : undefined}
        aria-describedby={[query.error && `${field}-hint`, message && `${field}-error`].filter(Boolean).join(" ") || undefined}
        onChange={(e) => {
          const next = e.target.value;
          if (next === "new") return onChange({ mode: "new" });
          const selected = entries.find((entry) => entry.value === next);
          if (selected?.mode === "existing" && selected.sessionId) onChange({ mode: "existing", sessionId: selected.sessionId }, selected.provider);
          if (selected?.mode === "resume" && selected.nativeSessionId && selected.history) onChange({ mode: "resume", nativeSessionId: selected.nativeSessionId, history: selected.history }, selected.provider);
        }}
      >
        <option value="new" disabled={!query.newTargets.some((row) => row.available)}>
          新建会话{query.selected?.mode === "new" ? (query.selected.available ? " · 可用" : " · " + dispatchTargetReason(query.selected.reason)) : ""}
        </option>
        {missing ? (
          <option value={value} disabled>
            {savedHistory ? `原生历史 · ${target.nativeSessionId.slice(0, 8)}` : "原会话"} · 当前不可用
          </option>
        ) : null}
        <optgroup label="现有会话">
          {live.length ? (
            live.map(renderOption)
          ) : (
            <option value="no-session" disabled>
              没有可用的现有会话
            </option>
          )}
        </optgroup>
        {history.length > 0 || unsupported.length > 0 ? (
          <optgroup label="原生历史">
            {history.map(renderOption)}
            {unsupported.map(({ provider, reason }) => (
              <option key={provider} value={`history-unavailable:${provider}`} disabled>
                {agentById(provider)?.displayName ?? provider} · {dispatchTargetReason(reason)}
              </option>
            ))}
          </optgroup>
        ) : (
          <option value="no-history" disabled>
            暂无可恢复的原生历史
          </option>
        )}
      </Select>
      {message ? (
        <p id={`${field}-error`} className="hu-field-error">
          {message}
        </p>
      ) : null}
      {query.error ? (
        <p id={`${field}-hint`} role="status" className="tasks-hint">
          暂时无法读取工作区会话，重连后可再选择。
        </p>
      ) : null}
    </div>
  );
}

export type EditorDraft = TaskDraft & { prerequisiteId?: string; reminderAt?: string | null };

/** 新建与编辑共用表单，Agent 执行配置排在通用字段之后。 */
export function TaskEditor({
  open,
  task,
  initial,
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
  candidates?: readonly TaskDto[];
  folders: TaskFolderTree["folders"];
  onClose(draft?: EditorDraft): void;
  onClosed?(): void;
  onOpenPath?(path: string): void;
  retainEditingTask?(task: TaskDto | null): void;
  detail?: { locked: boolean; lockReason: ReactNode; actions: ReactNode; status: ReactNode; completion: ReactNode; reminders: ReactNode; dependencies: ReactNode };
  writable?: boolean;
  onCreate?(input: ReturnType<typeof draftToWritable> & { prerequisiteIds?: string[] }, reminderAt?: string | null): Promise<TaskDto>;
  onSaved(saved: TaskDto): void;
}) {
  const engine = useEngine();
  const { edits } = taskDetailDrafts(engine);
  const [pending] = useState(() => task && edits.get(task.id));
  const [start, setStart] = useState(pending?.base ?? task);
  const invalidAgent = useRef<PendingAgentEdit | null>(null);
  const storage = useMemo(() => (task && engine.endpoint?.host?.kind === "browser" ? browserDraftStorage(engine.endpoint, "tasks/" + task.id) : undefined), [engine, task?.id]);
  const [recovery, setRecovery] = useState(() => storage?.read() ?? null);
  const [checkingRecovery, setCheckingRecovery] = useState(false);
  const [comparison, setComparison] = useState<{ latest: TaskDto; draft: TaskDraft } | null>(null);
  const [draft, renderDraft] = useState<EditorDraft>(() => pending?.draft ?? (start ? draftFromTask(start) : emptyDraft(initial)));
  const currentDraft = useRef(draft);
  const base = useRef(start);
  const composing = useRef(false);
  const afterComposition = useRef(false);
  const selection = useRef(false);
  const savingTask = useRef<Promise<boolean> | null>(null);
  const latest = useRef<() => Promise<boolean>>(async () => false);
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
  function replaceDraft(next: EditorDraft) {
    currentDraft.current = next;
    renderDraft(next);
  }
  function setDraft(update: (d: EditorDraft) => EditorDraft, immediate = true) {
    replaceDraft(update(currentDraft.current));
    if (start) {
      setDirty(true);
      if (immediate) selection.current = true;
    }
  }
  const [planning, setPlanning] = useState(Boolean(initial?.prerequisiteId || initial?.reminderAt));
  const [reminderUnresolved, setReminderUnresolved] = useState(false);
  const planId = useId();
  const canRemind = useDiscoveredCapabilities().data?.some(({ name }) => name === "automations.plans.createUser");
  const prerequisites = useMemo(() => (planning && candidates ? dependencyChoices(candidates, new Set()) : []), [planning, candidates]);
  const agentFields = draft.type === "agent";
  const spaces = useCapability<Space[]>("homecli.workspaces.local.list", {}, { enabled: agentFields });
  const desktop = !!host()?.pickOpenPath;
  const remoteSpaces = useCapability<Space[]>("homecli.workspaces.list", {}, { enabled: agentFields && desktop });
  const machines = useCapability<{ machines: { id: string; name?: string }[] }>("homecli.machines.list", {}, { enabled: agentFields && desktop });
  const registered = (spaces.data ?? []).filter((space) => space.binding?.status !== "needs-binding");
  const remote = (remoteSpaces.data ?? []).filter((space) => space.binding?.status !== "needs-binding" && machines.data?.machines.some(({ id }) => id === space.machineId));
  const isTemporary = draft.spaceId?.startsWith("space-task") === true;
  const temporary = useCapability<Space>("tasks.dispatch.directory", { spaceId: draft.spaceId, taskId: task?.id }, { enabled: agentFields && desktop && isTemporary });
  const [choosing, setChoosing] = useState(false);
  const [pickerError, setPickerError] = useState("");
  const pickerGeneration = useRef(0);
  useLayoutEffect(
    () => () => {
      pickerGeneration.current++;
    },
    [engine, open, task?.id],
  );
  const [tagInput, setTagInput] = useState("");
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
  const initialDraft = useRef(draft);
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
    if (k === "title" || k === "type") setProblems((previous) => previous.filter((problem) => (k === "title" ? problem !== "title" : problem === "title")));
  };
  const remoteSpace = remote.find(({ id }) => id === draft.spaceId);
  const isRegistered = registered.some(({ id }) => id === draft.spaceId);
  const missingSpace = draft.spaceId && !isTemporary && !isRegistered && !remoteSpace;
  const directoryIssue = isTemporary
    ? !desktop
      ? "临时目录仅可在原机器的桌面端使用。"
      : temporary.error
        ? "临时目录被替换、撤销或属于其他机器，请重新选择。"
        : null
    : missingSpace && spaces.data && (!desktop || (!remoteSpaces.isLoading && !machines.isLoading))
      ? "工作目录不可用或远端机器已删除，请重新选择。"
      : null;
  const targets = useExecutionTargets(task?.id, draft, agentFields && !directoryIssue && !missingSpace);
  const usable = targets.newTargets;
  const models = agentById(draft.provider ?? "")?.options.models ?? [];
  const model = models.find((m) => m.id === draft.model);
  const canFast = model?.fast === true;
  // 合并远端正文后，下一次队列写入可能早于富文本端口接收新值。
  const awaitingBody = useRef(false);
  useLayoutEffect(() => {
    awaitingBody.current = false;
  }, [draft]);
  const editorValue = () => (awaitingBody.current ? currentDraft.current.body : (bodyPort.current?.getDraft() ?? currentDraft.current.body));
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
      const original = start ? draftFromTask(start) : initialDraft.current;
      onClose(JSON.stringify(next) === JSON.stringify(original) ? undefined : next);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : String(e));
    }
  };

  const addTag = (raw: string) => {
    const tag = normalizeTag(raw);
    if (tag && !draft.tags.includes(tag) && draft.tags.length < 20) set("tags", [...draft.tags, tag]);
    setTagInput("");
  };
  async function chooseLocalDir() {
    const generation = ++pickerGeneration.current;
    const active = () => generation === pickerGeneration.current && !frozen.current && writeAllowed.current && currentDraft.current.type === "agent";
    setChoosing(true);
    setPickerError("");
    try {
      const root = await host()?.pickOpenPath("directory");
      if (!root || !active()) return;
      const space = await engine.call<Space>("tasks.dispatch.directory", { root, taskId: task?.id });
      if (!active()) return;
      if (!space.id.startsWith("space-task")) void spaces.refetch();
      chooseSpace(space.id);
    } catch (e) {
      if (active()) setPickerError(e instanceof Error ? e.message : String(e));
    } finally {
      if (generation === pickerGeneration.current) setChoosing(false);
    }
  }

  function chooseSpace(spaceId: string | null) {
    setPickerError("");
    setProblems((previous) => previous.filter((problem) => problem !== "space" && problem !== "target"));
    setDraft((current) =>
      current.spaceId === spaceId
        ? current
        : {
            ...current,
            spaceId,
            target: { mode: "new" },
            profile: undefined,
            provider: (current.target && current.target.mode !== "new") || remote.some((item) => item.id === spaceId || item.id === current.spaceId) ? null : current.provider,
            model: null,
            effort: null,
            fast: false,
          },
    );
  }

  function includeTag(current: EditorDraft) {
    const tag = normalizeTag(tagInput);
    return tag && !current.tags.includes(tag) && current.tags.length < 20 ? { ...current, tags: [...current.tags, tag] } : current;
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
  useLayoutEffect(() => {
    if (!task || observedVersion.current === task.version) return;
    observedVersion.current = task.version;
    if (!base.current || base.current.id !== task.id || base.current.version === task.version || frozen.current || savingRef.current || operation.current || recovery || conflict || unresolved || inComposition() || tagInput) return;
    if (!Object.keys(detailPatch(base.current, liveDraft())).length) rebase(task, draftFromTask(task));
  });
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
  useLayoutEffect(() => {
    latest.current = writeOnce;
    if (selection.current) {
      selection.current = false;
      if (!conflict && !recovery && !operation.current && !savingRef.current) void save();
      else if (savingRef.current) queued.current = true;
    }
  });
  useLayoutEffect(() => {
    if (!start) return;
    function snapshot(): TaskDetailSnapshot | null {
      const original = base.current;
      if (!original) return null;
      const patch = detailPatch(original, liveDraft());
      return Object.keys(patch).length || operation.current ? { taskId: original.id, expectedVersion: original.version, baseEditHash: original.editHash, patch, inFlight: operation.current } : null;
    }
    const session: TaskDetailSession = {
      taskId: start.id,
      async flush() {
        if (frozen.current || inComposition() || conflict || recovery || failure || !writeAllowed.current) return false;
        if (savingTask.current && !(await savingTask.current)) return false;
        if ((snapshot() || unresolved) && !(await save())) return false;
        return (!frozen.current && !snapshot() && base.current) || false;
      },
      leave(request: ExitRequest) {
        if (frozen.current || request.signal.aborted || inComposition()) return false;
        if (!snapshot() && !unresolved && !savingRef.current) return true;
        return session.flush().then((result) => {
          if (request.signal.aborted || frozen.current || inComposition()) return false;
          if (result) return true;
          const edit = invalidAgent.current;
          if (request.reason !== "navigation" || !edit || operation.current || conflict || recovery || failure || unresolved || !writeAllowed.current) return false;
          if (edit.base !== base.current || JSON.stringify(edit.draft) !== JSON.stringify(liveDraft())) return false;
          edits.set(edit.base.id, edit);
          return true;
        });
      },
      freeze() {
        frozen.current = true;
        return snapshot();
      },
    };
    const unregister = registerTaskDetailSession(engine, session);
    if (!storage) return unregister;
    const checkpoint = () => {
      const value = browserSessionLifetime(engine.endpoint)?.signal.aborted ? session.freeze() : snapshot();
      if (recovery) return;
      if (value) storage.write(JSON.stringify(value));
      else storage.remove();
    };
    const remove = registerDirtyDoc({ label: start.title, drain: async () => {}, isDirty: () => !!snapshot(), save, checkpoint, keepDraft: async () => checkpoint() });
    return () => {
      unregister();
      remove();
    };
  });
  useLayoutEffect(() => {
    frozen.current = false;
    return () => {
      frozen.current = true;
    };
  }, []);

  async function inspectRecovery() {
    if (!recovery || !start || !storage || frozen.current || checkingRecovery) return;
    setCheckingRecovery(true);
    try {
      const saved = JSON.parse(recovery) as TaskDetailSnapshot;
      if (saved.taskId !== start.id || typeof saved.expectedVersion !== "string") throw new Error("草稿与当前任务不匹配");
      const patch = TaskPatchSchema.parse(saved.patch);
      if (saved.inFlight) {
        if (saved.inFlight.capability !== "tasks.update" || !saved.inFlight.intentKey) throw new Error("草稿缺少原操作标识");
        const receipt = await engine.readOperation<{ state: string; operationId: string }>({ capability: "tasks.update", intentKey: saved.inFlight.intentKey });
        if (saved.inFlight.operationId && saved.inFlight.operationId !== receipt.operationId) throw new Error("操作标识不匹配");
        if (receipt.state === "completed") {
          const sent = saved.inFlight.patch;
          if (sent && JSON.stringify(sent) === JSON.stringify(patch)) {
            const latest = await engine.call<TaskDto>("tasks.read", { id: start.id });
            if (frozen.current) return;
            storage.remove();
            setRecovery(null);
            rebase(latest, draftFromTask(latest));
            setFailure(null);
            onSaved(latest);
            return;
          }
        } else if (receipt.state !== "failed") throw new Error("原操作结果尚未确认，请稍后重新核对。");
      }
      const latest = await engine.call<TaskDto>("tasks.read", { id: start.id });
      if (frozen.current) return;
      const recovered = draftFromTask(TaskDtoSchema.parse({ ...latest, ...patch }));
      setComparison({ latest, draft: recovered });
      setFailure(latest.version !== saved.expectedVersion || latest.editHash !== saved.baseEditHash ? "任务版本已变化，请对照最新内容后决定是否恢复。" : null);
    } catch (error) {
      if (!frozen.current) setFailure(error instanceof Error ? error.message : String(error));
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
      queued.current = true;
      return savingTask.current;
    }
    savingRef.current = true;
    setSaving(true);
    const run = async () => {
      try {
        do {
          queued.current = false;
          if (!(await latest.current())) return false;
        } while (queued.current && !frozen.current);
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
  async function writeOnce(): Promise<boolean> {
    invalidAgent.current = null;
    if (recovery || !open || !writeAllowed.current || frozen.current || conflict || inComposition()) return false;
    setFailure(null);
    try {
      const original = base.current;
      if (original && operation.current) {
        const pending = operation.current;
        const receipt = await engine.readOperation<{ state: string; operationId: string }>({ capability: pending.capability, intentKey: pending.intentKey });
        if (pending.operationId && receipt.operationId !== pending.operationId) throw new Error("原操作标识不匹配");
        if (receipt.state === "completed") {
          const fresh = await engine.call<TaskDto>("tasks.read", { id: original.id });
          if (frozen.current) return false;
          const sent = { ...original, ...pending.patch };
          const remaining = detailPatch(sent, liveDraft());
          operation.current = null;
          const merged = mergeDetail(sent, liveDraft(), fresh);
          if (merged.conflicts.length) {
            rebase(sent, liveDraft());
            setConflict(fresh);
            return false;
          }
          rebase(fresh, merged.draft);
          onSaved(fresh);
          queued.current = !!Object.keys(remaining).length;
          return true;
        }
        if (receipt.state !== "failed") throw new Error("原操作结果尚未确认，请稍后重试核对。");
        operation.current = null;
      }
      if (unresolved) {
        if (reminderUnresolved) setPlanning(true);
        setFailure("请确认日期字段中的时间。");
        return false;
      }
      const current = includeTag(await readDraft());
      if (frozen.current || !writeAllowed.current) return false;
      if (inComposition()) {
        afterComposition.current = true;
        return false;
      }
      const patch = original ? detailPatch(original, current) : undefined;
      if (current.type === "agent" && current.availableAt !== (original?.availableAt ?? null) && !timeZone.zone) {
        setFailure("请在工作台时区读取成功后再保存时间");
        return false;
      }
      const bad = validateDraft(current).filter((field) => field === "title" || !patch || "execution" in patch || "type" in patch);
      if (current.type === "agent" && (!patch || "execution" in patch || "type" in patch)) {
        if (directoryIssue) bad.push("space");
        if (targets.issue) bad.push(current.target && current.target.mode !== "new" ? "target" : "provider");
      }
      setProblems(bad);
      if (bad.length > 0) {
        if (original && current.type === "agent" && bad.some((field) => field !== "title")) invalidAgent.current = { base: original, draft: current, problems: bad };
        if (!original) {
          const fields: Record<string, string> = { title: titleId, space: spaceId, provider: providerId, target: targetId };
          const first = fields[bad[0]!];
          if (first) requestAnimationFrame(() => document.getElementById(first)?.focus());
        }
        return false;
      }
      if (original && patch) {
        if (!Object.keys(patch).length) {
          setDirty(false);
          return true;
        }
        if (detail?.locked && ("type" in patch || "execution" in patch)) throw new Error("任务正在运行，暂时无法更换执行目标。");
        const intentKey = createRequestId();
        operation.current = { capability: "tasks.update", intentKey, patch };
        let saved: TaskDto;
        try {
          saved = await engine.call<TaskDto>("tasks.update", { id: original.id, expectedVersion: original.version, baseEditHash: original.editHash, patch }, { write: true, intentKey });
        } catch (error) {
          if (error instanceof CapabilityError && error.code === "VERSION_CONFLICT") {
            operation.current = null;
            const fresh = await engine.call<TaskDto>("tasks.read", { id: original.id });
            if (frozen.current) return false;
            const merged = mergeDetail(original, liveDraft(), fresh);
            if (merged.conflicts.length || fresh.version === original.version) {
              setConflict(fresh);
              return false;
            }
            rebase(fresh, merged.draft);
            queued.current = true;
            return true;
          }
          if (error instanceof CapabilityError) {
            if (error.details?.["outcome"] === "not-accepted" || (["INVALID_INPUT", "PERMISSION_DENIED", "READ_ONLY_VAULT", "NOT_FOUND", "CAPABILITY_NOT_EXPOSED"].includes(error.code) && error.details?.["outcome"] !== "unknown"))
              operation.current = null;
            else if (typeof error.details?.["operationId"] === "string") operation.current = { capability: "tasks.update", intentKey, patch, operationId: error.details["operationId"] };
          }
          throw error;
        }
        operation.current = null;
        if (frozen.current) return false;
        const value = liveDraft();
        const next = draftFromTask(saved);
        for (const key of Object.keys(next) as (keyof TaskDraft)[]) {
          if (JSON.stringify(value[key]) !== JSON.stringify(current[key])) Object.assign(next, { [key]: value[key] });
        }
        rebase(saved, next);
        storage?.remove();
        onSaved(saved);
        return true;
      }

      if (!onCreate) return false;
      const { prerequisiteId, reminderAt } = current;
      if (prerequisiteId && !candidates?.some((row) => row.id === prerequisiteId && !row.readOnly && !row.recoveryProblem)) {
        setPlanning(true);
        setFailure("前置任务已不可用，请重新选择或清除。");
        return false;
      }
      if (reminderAt && (!timeZone.zone || !canRemind || !futureReminderTime(reminderAt))) {
        setPlanning(true);
        setFailure(!canRemind || !timeZone.zone ? "当前无法创建提醒，请清除提醒或恢复权限和时区后再保存。" : "请选择未来的提醒时间。");
        return false;
      }
      const saved = await onCreate({ ...draftToWritable(current), ...(prerequisiteId && { prerequisiteIds: [prerequisiteId] }) }, reminderAt);
      if (frozen.current) return false;
      storage?.remove();
      onSaved(saved);
      return true;
    } catch (e) {
      setFailure(e instanceof Error ? e.message : String(e));
      return false;
    }
  }
  const err = (k: string): string | null => (problems.includes(k) ? (t.editor.errors[k] ?? null) : null);

  const fieldNames = {
    title: t.editor.name,
    body: t.editor.body,
    folderId: t.editor.folder,
    type: t.editor.type,
    tags: t.editor.tags,
    due: t.editor.due,
    availableAt: "最早派遣时间",
    execution: "Agent 执行目标",
  };
  const newSession = !draft.target || draft.target.mode === "new";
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
            if (composingTitle.current || confirmsComposition(event)) event.preventDefault();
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
      <Select id={folderFieldId} value={draft.folderId ?? ""} onChange={(event) => set("folderId", event.currentTarget.value || null)} data-testid="task-folder">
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
      <Select id={typeId} value={draft.type} onChange={(event) => set("type", event.target.value === "agent" ? "agent" : "human")} data-testid="task-type">
        <option value="human">{t.editor.human}</option>
        <option value="agent">{t.editor.agent}</option>
      </Select>
    </Field>
  );
  const tagsField = (
    <Field label={t.editor.tags} htmlFor={tagId} layout={start ? "inline" : undefined}>
      <div className="tasks-tag-field" data-testid="task-tags">
        {draft.tags.map((tag) => (
          <span key={tag} className="tasks-tag">
            {tag}
            <IconButton
              icon={X}
              controlSize="micro"
              label={t.editor.removeTag(tag)}
              onClick={() =>
                set(
                  "tags",
                  draft.tags.filter((x) => x !== tag),
                )
              }
            />
          </span>
        ))}
        <input
          id={tagId}
          data-control-size="compact"
          value={tagInput}
          placeholder={t.editor.tagPlaceholder}
          onCompositionStart={() => {
            composingTag.current = true;
          }}
          onCompositionEnd={() => {
            composingTag.current = false;
          }}
          onChange={(e) => {
            const next = e.target.value;
            if (!composingTag.current && /[,，]$/.test(next)) addTag(next.slice(0, -1));
            else {
              setTagInput(next);
              if (start) setDirty(true);
            }
          }}
          onKeyDown={(e) => {
            if (composingTag.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
            if (e.key === "Enter" && tagInput.trim()) {
              e.preventDefault();
              addTag(tagInput);
            } else if (e.key === "Backspace" && tagInput === "" && draft.tags.length > 0) set("tags", draft.tags.slice(0, -1));
          }}
          onBlur={() => {
            if (!composingTag.current && tagInput.trim()) addTag(tagInput);
          }}
        />
      </div>
    </Field>
  );
  const dates = (
    <>
      <WorkbenchTimeZoneStatus status={timeZone} />
      <CalendarDateField label={t.editor.due} showLabel value={draft.due} onChange={(value) => set("due", value)} data-testid="task-due" />
    </>
  );
  const bodyField = (
    <Field label={t.editor.body}>
      <div className="tasks-body-editor" data-task-body-editor="" data-testid="task-body">
        <TaskMarkdownInput id={`task-body-${start?.id ?? "new"}`} value={draft.body} onChange={(v) => set("body", v)} onPort={connectBodyPort} {...(onOpenPath && { onOpen: onOpenPath })} placeholder={t.editor.bodyLabel} />
      </div>
      <p className="tasks-hint">{t.editor.bodyHint}</p>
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
          <Button variant="ghost" aria-expanded={planning} aria-controls={planId} disabled={reminderUnresolved} onClick={() => setPlanning(!planning)} data-testid="task-planning">
            前置任务与提醒{draft.prerequisiteId ? " · 已选前置" : ""}
            {draft.reminderAt ? " · 已设时间" : ""}
          </Button>
          <section id={planId} hidden={!planning}>
            {planning ? (
              <div className="tasks-create-plan">
                <div className="tasks-dependency-picker">
                  <span className="hu-field-label">前置任务</span>
                  <Combobox label="前置任务" placeholder="按分类或标题搜索" options={prerequisites} value={draft.prerequisiteId ?? ""} onChange={(id) => set("prerequisiteId", id)} />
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
                <p className="tasks-hint">{canRemind ? "任务创建后单独保存提醒，可在任务详情管理。" : "当前会话无法创建提醒。"}</p>
              </div>
            ) : null}
          </section>
        </>
      ) : null}
      {draft.type === "agent" ? (
        <fieldset disabled={detail?.locked} className="tasks-execution-fields" data-testid="task-agent-fields">
          <legend className="hu-field-label">Agent 执行目标</legend>
          {newSession ? (
            <div className="tasks-execution-pair">
              <Field label={t.editor.cli} htmlFor={providerId} error={err("provider")}>
                <Select
                  id={providerId}
                  aria-label={t.editor.cliLabel}
                  disabled={!draft.spaceId || targets.isFetching || !!targets.error || !!directoryIssue || !!missingSpace}
                  value={draft.provider ?? ""}
                  aria-required="true"
                  aria-invalid={Boolean(err("provider"))}
                  aria-describedby={err("provider") ? `${providerId}-error` : undefined}
                  onChange={(event) => {
                    const provider = event.target.value || null;
                    setProblems((previous) => previous.filter((problem) => problem !== "provider"));
                    setDraft((current) => ({ ...current, provider, profile: undefined, target: { mode: "new" }, model: null, effort: null, fast: false }));
                  }}
                >
                  <option value="">{!draft.spaceId ? "先选择工作目录" : targets.isFetching ? "正在核对受理能力…" : usable.length ? t.editor.cliNone : t.editor.cliEmpty}</option>
                  {draft.provider && !usable.some(({ provider }) => provider === draft.provider) ? (
                    <option value={draft.provider} disabled>
                      {draft.provider} · 不可用
                    </option>
                  ) : null}
                  {usable.map(({ provider, available, reason }) => (
                    <option key={provider} value={provider} disabled={!available}>
                      {agentById(provider)?.displayName ?? provider}
                      {available ? "" : " · " + dispatchTargetReason(reason)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t.editor.model}>
                <Select
                  aria-label={t.editor.model}
                  value={draft.model ?? ""}
                  disabled={!models.length && !draft.model}
                  onChange={(event) => setDraft((current) => ({ ...current, model: event.target.value || null, effort: null, fast: false }))}
                >
                  <option value="">{t.editor.modelDefault}</option>
                  {draft.model && !model ? (
                    <option value={draft.model} disabled>
                      {draft.model} · 已失效
                    </option>
                  ) : null}
                  {models.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          ) : null}
          <div className="hu-field tasks-directory">
            <label className="hu-field-label" htmlFor={spaceId}>
              {t.editor.space}
            </label>
            <div className="tasks-directory-row">
              <Select
                id={spaceId}
                aria-required="true"
                aria-invalid={Boolean(err("space") || directoryIssue)}
                aria-describedby={spaceId + "-hint"}
                value={draft.spaceId ?? ""}
                disabled={choosing}
                onChange={(event) => chooseSpace(event.target.value || null)}
              >
                <option value="">{!registered.length && !remote.length ? t.editor.spaceEmpty : t.editor.spaceNone}</option>
                {isTemporary ? (
                  <option value={draft.spaceId!} disabled={!!directoryIssue}>
                    临时目录 · 本机 · {temporary.data?.root ?? (directoryIssue ? "授权不可用" : "核对中…")}
                  </option>
                ) : missingSpace ? (
                  <option value={draft.spaceId!} disabled>
                    原工作目录 · 不可用
                  </option>
                ) : null}
                {registered.length ? (
                  <optgroup label="已登记 Space · 本机">
                    {registered.map((space) => (
                      <option key={space.id} value={space.id}>
                        {space.name} · 本机 · {space.root}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {remote.length ? (
                  <optgroup label="已登记 Space · 远端">
                    {remote.map((space) => (
                      <option key={space.id} value={space.id}>
                        {space.name} · {space.machineId} · {space.root}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </Select>
              {desktop ? (
                <Button icon={FolderOpen} controlSize="compact" loading={choosing} data-testid="task-pick-dir" onClick={() => void chooseLocalDir()}>
                  {t.editor.pickDir}
                </Button>
              ) : null}
            </div>
            <div id={spaceId + "-hint"}>
              <p className="tasks-hint">
                {isTemporary ? "临时目录仅本任务在本机只读使用，不加入常用空间。" : "已登记 Space 可在 Home CLI 复用。其他本机目录仅供本任务临时使用，不加入常用空间。"}
                {!desktop && "浏览器无法选择本机目录，请使用桌面端。"}
              </p>
              {pickerError || directoryIssue || err("space") ? (
                <p className="hu-field-error" role="alert">
                  {pickerError || directoryIssue || err("space")}
                </p>
              ) : null}
            </div>
          </div>
          <div className="tasks-execution-pair">
            {draft.spaceId && !directoryIssue ? (
              <DispatchTargetSelect
                field={targetId}
                query={targets}
                target={draft.target}
                error={targets.issue ?? err("target")}
                onChange={(target, provider) => {
                  setProblems((current) => current.filter((problem) => problem !== "target" && problem !== "provider"));
                  setDraft((current) => ({ ...current, target, provider: provider ?? current.provider, profile: undefined, model: null, effort: null, fast: false }));
                }}
              />
            ) : null}
            <DateTimeField
              label="最早派遣时间"
              name="availableAt"
              onUnresolvedChange={setDispatchUnresolved}
              showLabel
              field={{ kind: "instant", value: draft.availableAt }}
              timeZone={scheduleZone}
              disabled={!timeZone.zone || !scheduleZone}
              data-testid="task-available-at"
              onChange={(next) => {
                if (next.kind === "instant") set("availableAt", next.value);
              }}
            />
          </div>
          {newSession && model && model.efforts.length > 0 ? (
            <Field label={t.editor.effort}>
              <Select aria-label={t.editor.effort} value={draft.effort ?? ""} onChange={(event) => set("effort", event.target.value || null)}>
                <option value="">{t.editor.effortDefault}</option>
                {model.efforts.map((effort) => (
                  <option key={effort} value={effort}>
                    {effort}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {newSession && canFast ? (
            <label className="row">
              <input type="checkbox" checked={draft.fast} onChange={(event) => set("fast", event.target.checked)} />
              {t.editor.fast}
            </label>
          ) : null}
        </fieldset>
      ) : null}
    </>
  );

  if (start && detail) {
    const blocked = !writable || !!recovery;
    const conflicts = conflict ? mergeDetail(start, draft, conflict).conflicts : [];
    const resolveConflict = (acceptRemote: boolean) => {
      if (!conflict) return;
      rebase(conflict, mergeDetail(start, liveDraft(), conflict, acceptRemote).draft);
      setTagInput("");
      setConflict(null);
      setFailure(null);
      selection.current = true;
    };
    const blur = (event: React.FocusEvent<HTMLElement>) => {
      const next = event.relatedTarget;
      if (next instanceof Element && (event.currentTarget.contains(next) || next.closest(".hu-date-popover,.hu-combobox-list,[data-mention-list],.hu-action-menu,[role=toolbar]"))) return;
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
            {saving ? "保存中…" : failure || conflict || recovery || problems.length || unresolved ? "待处理" : dirty ? "编辑中" : "已保存"}
          </span>
          {detail.actions}
        </div>
        {detail.lockReason}
        {!writable && (
          <div role="alert">
            任务已删除或变为只读。请复制未保存的内容。
            <textarea readOnly aria-label="未保存的任务内容" value={[draft.title, draft.body, ...draft.tags].join("\n")} />
            <Button
              disabled={saving}
              onClick={() => {
                operation.current = null;
                rebase(start, draftFromTask(start));
                setRecovery(null);
                setTagInput("");
                setFailure(null);
                setConflict(null);
              }}
            >
              放弃本地修改
            </Button>
          </div>
        )}
        {recovery && (
          <section aria-label="本机任务草稿">
            <Button disabled={checkingRecovery} onClick={() => void inspectRecovery()}>
              核对草稿与原操作
            </Button>
            {comparison && (
              <>
                {Object.entries(detailPatch(comparison.latest, comparison.draft)).map(([name, mine]) => {
                  const key = name as keyof typeof fieldNames;
                  return (
                    <div key={key}>
                      <strong>{fieldNames[key]}</strong>
                      <p>最新值 {JSON.stringify(detailValues(comparison.latest)[key])}</p>
                      <p>我的改动 {JSON.stringify(mine)}</p>
                    </div>
                  );
                })}
                <Button
                  onClick={() => {
                    rebase(comparison.latest, comparison.draft);
                    setRecovery(null);
                    setComparison(null);
                    setFailure(null);
                  }}
                >
                  恢复到编辑器
                </Button>
              </>
            )}
            <Button
              disabled={checkingRecovery}
              onClick={() => {
                storage?.remove();
                setRecovery(null);
                setComparison(null);
                setFailure(null);
              }}
            >
              删除本机草稿
            </Button>
          </section>
        )}
        {failure && (
          <div role="alert">
            {failure}
            {!recovery && (
              <Button disabled={saving || !writable} onClick={() => void save()}>
                重试
              </Button>
            )}
          </div>
        )}
        {conflict && (
          <section aria-label="版本冲突">
            <h3>核对最新版本</h3>
            {conflicts.map((key) => (
              <div key={key}>
                <strong>{fieldNames[key]}</strong>
                <p>最新值 {JSON.stringify(detailValues(conflict)[key])}</p>
                <p>我的改动 {JSON.stringify(detailPatch(start, draft)[key])}</p>
              </div>
            ))}
            <Button onClick={() => resolveConflict(true)}>采用新版</Button>
            <Button onClick={() => resolveConflict(false)}>保留我的修改</Button>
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

  return (
    <FormDialog
      open={open}
      busy={saving}
      dismissOnBackdrop
      {...(onClosed && { onClosed })}
      compact
      layout="small-form"
      testId="task-editor"
      title={t.editor.newTitle}
      initialFocusRef={titleInput}
      error={failure ? `${t.editor.saveFailed}：${failure}` : null}
      onClose={requestClose}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      actions={(id) => (
        <>
          <Button onClick={requestClose}>{t.editor.cancel}</Button>
          <Button type="submit" form={id} variant="primary" loading={saving} data-testid="task-save">
            {t.editor.save}
          </Button>
        </>
      )}
      main={<div className="tasks-editor">{fields}</div>}
    />
  );
}
