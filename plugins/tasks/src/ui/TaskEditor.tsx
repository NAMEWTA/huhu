import { futureReminderTime, TaskDtoSchema, TaskPatchSchema, type TaskFolderTree } from "@huhu/contracts";
import { FolderOptions } from "./TaskFolderEditor.js";
import type { RichEditorPort } from "@huhu/editor/rich";
import { agentById } from "@huhu/plugin-homecli/shared";
import { normalizeTag, type TaskDto, type TaskHistorySelection } from "@huhu/contracts";
import { DialogPresence, Button, Combobox, CalendarDateField, DateTimeField, Field, FormDialog, IconButton, Select, type DateCalendarControl } from "@huhu/ui";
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
  useQueryClient,
  useWorkbenchTimeZone,
  WorkbenchTimeZoneStatus,
  type ExitRequest,
} from "@huhu/workbench";
import { FolderOpen, X } from "lucide-react";
import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { draftToWritable, emptyDraft, validateDraft, type TaskDraft } from "../shared/draft.js";
import { detailDraftFromTask, detailValues, type DetailDraft, detailPatch, registerTaskDetailSession, type TaskDetailSession, type TaskDetailSnapshot } from "./detail-draft.js";
import { t } from "./i18n.js";
import { confirmsComposition } from "./TaskQuickAdd.js";
import { dependencyChoices } from "./TaskDependencyPanel.js";
import { TaskMarkdownInput } from "./compact.js";

interface Space {
  id: string;
  name: string;
  root: string;
}
interface Detected {
  id: string;
  displayName: string;
  installed: boolean;
  headless: boolean;
}

type DispatchTarget = { mode: "new" | "existing" | "resume"; provider: string; sessionId?: string; nativeSessionId?: string; history?: TaskHistorySelection; historyTitle?: string; available: boolean; reason: string | null };

function historyOption(nativeId: string, selection: TaskHistorySelection | undefined): string {
  return JSON.stringify(["resume", nativeId, selection?.historyId, selection?.historyRevision, selection?.machineId, selection?.spaceId, selection?.spaceRevision]);
}

function DispatchTargetSelect({ field, spaceId, target, error, onChange }: { field: string; spaceId: string; target: TaskDraft["target"]; error: string | null; onChange(target: TaskDraft["target"], provider?: string): void }) {
  const query = useCapability<DispatchTarget[]>("tasks.dispatch.targets", { spaceId });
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
  const message = error ?? (savedHistory && missing && query.isSuccess ? "原生历史已变化或不可用，请重新选择。" : null);
  const renderOption = ({ value, label, provider, available, reason }: (typeof entries)[number]) => {
    const waiting = reason === "input_owned" || reason === "binding_unverified" || reason === "history_writer_busy";
    return (
      <option key={value} value={value} disabled={!available && !waiting}>
        {agentById(provider)?.displayName ?? provider} · {label} · {available ? "可用" : waiting ? "等待会话可用" : "当前不可用"}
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
          if (selected?.mode === "existing" && selected.sessionId) onChange({ mode: "existing", sessionId: selected.sessionId });
          if (selected?.mode === "resume" && selected.nativeSessionId && selected.history) onChange({ mode: "resume", nativeSessionId: selected.nativeSessionId, history: selected.history }, selected.provider);
        }}
      >
        <option value="new">新建会话</option>
        {missing ? (
          <option value={value} disabled>
            {savedHistory ? `原生历史 · ${target.nativeSessionId.slice(0, 8)}` : "原会话"} · 当前不可用
          </option>
        ) : null}
        {live.length > 0 ? <optgroup label="现有会话">{live.map(renderOption)}</optgroup> : null}
        {history.length > 0 || unsupported.length > 0 ? (
          <optgroup label="原生历史">
            {history.map(renderOption)}
            {unsupported.map(({ provider }) => (
              <option key={provider} value={`history-unavailable:${provider}`} disabled>
                {agentById(provider)?.displayName ?? provider} · {provider === "codex" ? "没有符合条件的受控历史" : "暂不支持受控历史派遣"}
              </option>
            ))}
          </optgroup>
        ) : null}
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

export type EditorDraft = DetailDraft & { prerequisiteId?: string; reminderAt?: string | null };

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
  startCalendar,
  dueCalendar,
  showDates = true,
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
  showDates?: boolean;
  startCalendar?: DateCalendarControl | undefined;
  dueCalendar?: DateCalendarControl | undefined;
  writable?: boolean;
  onCreate?(input: ReturnType<typeof draftToWritable> & { prerequisiteIds?: string[] }, reminderAt?: string | null): Promise<TaskDto>;
  onSaved(saved: TaskDto): void;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const [start, setStart] = useState(task);
  const storage = useMemo(() => (task && engine.endpoint?.host?.kind === "browser" ? browserDraftStorage(engine.endpoint, "tasks/" + task.id) : undefined), [engine, task?.id]);
  const [recovery, setRecovery] = useState(() => storage?.read() ?? null);
  const [checkingRecovery, setCheckingRecovery] = useState(false);
  const [comparison, setComparison] = useState<{ latest: TaskDto; draft: DetailDraft } | null>(null);
  const [draft, setDraft] = useState<EditorDraft>(() => (start ? detailDraftFromTask(start) : emptyDraft(initial)));
  const [planning, setPlanning] = useState(Boolean(initial?.prerequisiteId || initial?.reminderAt));
  const [reminderUnresolved, setReminderUnresolved] = useState(false);
  const planId = useId();
  const canRemind = useDiscoveredCapabilities().data?.some(({ name }) => name === "automations.plans.createUser");
  const prerequisites = useMemo(() => (planning && candidates ? dependencyChoices(candidates, new Set()) : []), [planning, candidates]);
  const agentFields = draft.type === "agent";
  const spaces = useCapability<Space[]>("homecli.workspaces.local.list", {}, { enabled: agentFields });
  const remoteSpaces = useCapability<(Space & { machineId: string; binding?: { status: string } })[]>("homecli.workspaces.list", {}, { enabled: agentFields && Boolean(host()) });
  const [tagInput, setTagInput] = useState("");
  const composingTag = useRef(false);
  const composingTitle = useRef(false);
  const titleId = useId();
  const orderId = useId();
  const folderFieldId = useId();
  const typeId = useId();
  const tagId = useId();
  const spaceId = useId();
  const providerId = useId();
  const targetId = useId();
  const executionId = useId();
  const [showExecution, setShowExecution] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const providers = useCapability<Detected[]>("homecli.runtime.catalog.detect", {}, { enabled: agentFields });
  const initialDraft = useRef(draft);
  const observedVersion = useRef(task?.version);
  const [problems, setProblems] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const bodyPort = useRef<RichEditorPort | null>(null);
  const connectBodyPort = useCallback((port: RichEditorPort | null) => {
    bodyPort.current = port;
  }, []);
  const [failure, setFailure] = useState<string | null>(null);
  const [conflict, setConflict] = useState<TaskDto | null>(null);
  const [choosing, setChoosing] = useState(false);
  const decision = useRef<((allow: boolean) => void) | null>(null);
  const operation = useRef<TaskDetailSnapshot["inFlight"]>(null);
  const [checkConflict, setCheckConflict] = useState(false);
  const [startUnresolved, setStartUnresolved] = useState(false);
  const [dispatchUnresolved, setDispatchUnresolved] = useState(false);
  const unresolved = reminderUnresolved || startUnresolved || (draft.type === "agent" && dispatchUnresolved);
  const frozen = useRef(false);
  const released = useRef(false);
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
    setDraft((d) => ({ ...d, [k]: v }));
    if (k === "title" || k === "type") setProblems((previous) => previous.filter((problem) => (k === "title" ? problem !== "title" : problem === "title")));
  };
  const remoteSpace = remoteSpaces.data?.find(({ id }) => id === draft.spaceId);
  const remoteProviders = useCapability<DispatchTarget[]>("tasks.dispatch.targets", { spaceId: draft.spaceId }, { enabled: Boolean(remoteSpace && draft.type === "agent") });
  const usable = useMemo(() => {
    if (!remoteSpace) return (providers.data ?? []).filter((provider) => provider.headless && provider.installed);
    return (remoteProviders.data ?? []).filter(({ mode, available }) => mode === "new" && available).map(({ provider }) => ({ id: provider, displayName: agentById(provider)?.displayName ?? provider, installed: true, headless: true }));
  }, [providers.data, remoteSpace, remoteProviders.data]);
  const missingCli = Boolean(providers.data && !usable.length && !draft.provider && !draft.target && !remoteSpaces.data?.length);
  const executionInvalid = problems.some((problem) => problem === "space" || problem === "target" || problem === "provider");
  const executionVisible = !missingCli || showExecution || executionInvalid;
  const models = agentById(draft.provider ?? "")?.options.models ?? [];
  const model = models.find((m) => m.id === draft.model);
  const canFast = model?.fast === true;
  const readDraft = async (): Promise<EditorDraft> => {
    const port = bodyPort.current;
    if (!port) return draft;
    await port.flush();
    return { ...draft, body: port.getDraft() };
  };
  const requestClose = async () => {
    if (!open || savingRef.current) return;
    try {
      const current = await readDraft();
      const next = includeTag(current);
      const original = start ? detailDraftFromTask(start) : initialDraft.current;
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
  /** 选择一个本地目录作为工作目录：复用路径相同的 Space，没有就通过 homecli.workspaces.local.save 新建，不另外保存目录数据。 */
  async function chooseLocalDir() {
    const picked = await host()?.pickOpenPath("directory");
    if (!picked || frozen.current || !writeAllowed.current) return;
    try {
      const same = (spaces.data ?? []).find((s) => s.root === picked);
      const sp = same ?? (await engine.call<Space>("homecli.workspaces.local.save", { name: picked.split(/[\\/]/).filter(Boolean).at(-1) ?? picked, root: picked }, { write: true }));
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && String(q.queryKey[1]).startsWith("homecli.workspaces.local.") });
      chooseSpace(sp.id);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : String(e));
    }
  }

  function chooseSpace(spaceId: string | null) {
    setProblems((previous) => previous.filter((problem) => problem !== "space" && problem !== "target"));
    setDraft((current) => ({
      ...current,
      spaceId,
      target: current.spaceId === spaceId || current.target?.mode === "new" ? current.target : current.target?.mode === "resume" ? { mode: "resume", nativeSessionId: current.target.nativeSessionId } : null,
    }));
  }

  function includeTag(current: EditorDraft) {
    const tag = normalizeTag(tagInput);
    return tag && !current.tags.includes(tag) && current.tags.length < 20 ? { ...current, tags: [...current.tags, tag] } : current;
  }

  function liveDraft() {
    return includeTag({ ...draft, body: bodyPort.current?.getDraft() ?? draft.body });
  }

  useLayoutEffect(() => {
    if (!task || observedVersion.current === task.version) return;
    observedVersion.current = task.version;
    if (!start || start.id !== task.id || start.version === task.version) return;
    if (frozen.current || savingRef.current || operation.current || recovery || decision.current || conflict || unresolved) return;
    if (composingTitle.current || composingTag.current || bodyPort.current?.isComposing() || tagInput) return;
    if (Object.keys(detailPatch(start, liveDraft())).length) return;
    setStart(task);
    setDraft(detailDraftFromTask(task));
  });

  function finishLeave(allow: boolean) {
    if (allow) released.current = true;
    decision.current?.(allow);
    decision.current = null;
    setChoosing(false);
  }

  useLayoutEffect(() => {
    if (!start) return;
    function snapshot(): TaskDetailSnapshot | null {
      if (!start) return null;
      const patch = detailPatch(start, liveDraft());
      return Object.keys(patch).length || operation.current ? { taskId: start.id, expectedVersion: start.version, baseEditHash: start.editHash, patch, inFlight: operation.current } : null;
    }
    const session: TaskDetailSession = {
      leave(request: ExitRequest) {
        if (released.current) return true;
        if (savingRef.current || frozen.current || decision.current || request.signal.aborted) return false;
        if (composingTitle.current || composingTag.current || bodyPort.current?.isComposing()) return false;
        if (!unresolved && !operation.current && !Object.keys(detailPatch(start, liveDraft())).length) return true;
        const choice = new Promise<boolean>((resolve) => {
          decision.current = resolve;
        });
        const abort = () => finishLeave(false);
        request.signal.addEventListener("abort", abort, { once: true });
        setChoosing(true);
        return request.waitForUser(choice).finally(() => request.signal.removeEventListener("abort", abort));
      },
      freeze() {
        frozen.current = true;
        finishLeave(false);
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
      decision.current?.(false);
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
          const latest = await engine.call<TaskDto>("tasks.read", { id: start.id });
          if (frozen.current) return;
          storage.remove();
          setRecovery(null);
          onSaved(latest);
          return;
        }
        if (receipt.state !== "failed") throw new Error("原操作结果尚未确认，请稍后重新核对。");
      }
      const latest = await engine.call<TaskDto>("tasks.read", { id: start.id });
      if (frozen.current) return;
      const recovered = detailDraftFromTask(TaskDtoSchema.parse({ ...latest, ...patch }));
      setComparison({ latest, draft: recovered });
      setFailure(latest.version !== saved.expectedVersion || latest.editHash !== saved.baseEditHash ? "任务版本已变化，请对照最新内容后决定是否恢复。" : null);
    } catch (error) {
      if (!frozen.current) setFailure(error instanceof Error ? error.message : String(error));
    } finally {
      if (!frozen.current) setCheckingRecovery(false);
    }
  }

  async function readConflict() {
    if (!start || frozen.current) return;
    setCheckConflict(true);
    try {
      setConflict(await engine.call<TaskDto>("tasks.read", { id: start.id }));
    } catch (error) {
      setFailure(String(error));
    }
  }

  async function save() {
    if (recovery || !open || !writeAllowed.current || frozen.current || checkConflict || savingRef.current || composingTag.current || composingTitle.current || bodyPort.current?.isComposing()) return false;
    savingRef.current = true;
    setSaving(true);
    setFailure(null);
    try {
      if (unresolved) {
        if (reminderUnresolved) setPlanning(true);
        setFailure("请确认日期字段中的时间。");
        return false;
      }
      const current = includeTag(await readDraft());
      if (frozen.current || !writeAllowed.current) return false;
      if (current.order !== undefined && (!Number.isSafeInteger(current.order) || current.order < 0)) {
        setFailure("排序优先级须为非负整数。");
        return false;
      }
      const patch = start ? detailPatch(start, current) : undefined;
      if ((current.startAt !== (start?.startAt ?? null) || current.availableAt !== (start?.availableAt ?? null)) && !timeZone.zone) {
        setFailure("请在工作台时区读取成功后再保存时间");
        return false;
      }
      const bad = validateDraft(current).filter((field) => field === "title" || !patch || "execution" in patch || "type" in patch);
      setProblems(bad);
      if (bad.length > 0) {
        const fields: Record<string, string> = { title: titleId, space: spaceId, provider: providerId, target: targetId };
        const first = fields[bad[0]!];
        if (first) requestAnimationFrame(() => document.getElementById(first)?.focus());
        return false;
      }
      let saved: TaskDto;
      if (start && patch) {
        if (!Object.keys(patch).length) {
          finishLeave(true);
          onClose();
          return true;
        }
        operation.current ??= { capability: "tasks.update", intentKey: createRequestId() };
        saved = await engine.call<TaskDto>("tasks.update", { id: start.id, expectedVersion: start.version, baseEditHash: start.editHash, patch }, { write: true, intentKey: operation.current.intentKey });
        operation.current = null;
      } else {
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
        saved = await onCreate({ ...draftToWritable(current), ...(prerequisiteId && { prerequisiteIds: [prerequisiteId] }) }, reminderAt);
      }
      if (frozen.current) return false;
      storage?.remove();
      finishLeave(true);
      onSaved(saved);
      return true;
    } catch (e) {
      setFailure(e instanceof Error ? e.message : String(e));
      if (e instanceof CapabilityError) {
        if (operation.current && e.details?.["outcome"] !== "not-accepted" && (e.details?.["outcome"] === "unknown" || e.code === "UNAUTHENTICATED")) {
          const operationId = e.details?.["operationId"];
          if (typeof operationId === "string") operation.current = { ...operation.current, operationId };
        } else operation.current = null;
        if (e.code === "VERSION_CONFLICT") await readConflict();
      }
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  const err = (k: string): string | null => (problems.includes(k) ? (t.editor.errors[k] ?? null) : null);

  const fieldNames = {
    order: "排序优先级",
    title: t.editor.name,
    body: t.editor.body,
    folderId: t.editor.folder,
    type: t.editor.type,
    tags: t.editor.tags,
    due: t.editor.due,
    availableAt: "最早派遣时间",
    startAt: "最早可做时间",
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
          if (event.key === "Enter" && (composingTitle.current || confirmsComposition(event))) event.preventDefault();
        }}
        placeholder={t.editor.namePlaceholder}
      />
    </Field>
  );
  const folderField = (
    <Field label={t.editor.folder} htmlFor={folderFieldId}>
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
    <Field label={t.editor.tags} htmlFor={tagId}>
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
            else setTagInput(next);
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
      <DateTimeField
        label="最早可做时间"
        name="startAt"
        onUnresolvedChange={setStartUnresolved}
        showLabel
        field={{ kind: "instant", value: draft.startAt }}
        timeZone={scheduleZone}
        disabled={!timeZone.zone || !scheduleZone}
        data-testid="task-start-at"
        data-task-start-time=""
        calendar={startCalendar}
        onChange={(next) => {
          if (next.kind === "instant") set("startAt", next.value);
        }}
      />
      <CalendarDateField label={t.editor.due} showLabel value={draft.due} onChange={(value) => set("due", value)} data-testid="task-due" calendar={dueCalendar} />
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
      {titleField}
      {bodyField}
      {folderField}
      {tagsField}
      {showDates && dates}
      {start && showDates ? (
        <Field label={fieldNames.order} htmlFor={orderId}>
          <input
            id={orderId}
            type="number"
            min={0}
            max={Number.MAX_SAFE_INTEGER}
            step={1}
            inputMode="numeric"
            data-testid="task-order"
            aria-describedby={`${orderId}-hint`}
            placeholder={String(start.order)}
            value={draft.order ?? ""}
            onChange={({ currentTarget }) => {
              const order = currentTarget.valueAsNumber;
              setDraft(({ order: _previous, ...rest }) => (Number.isNaN(order) ? rest : { ...rest, order }));
            }}
          />
          <p className="tasks-hint" id={`${orderId}-hint`}>
            同一分类、有效截止日期相同时，数值越小越靠前。留空保留原顺序。
          </p>
        </Field>
      ) : null}
      {typeField}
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
      {agentFields && missingCli && !executionInvalid ? (
        <Button variant="ghost" aria-expanded={executionVisible} aria-controls={executionId} onClick={() => setShowExecution(!executionVisible)}>
          {executionVisible ? "收起 Agent 执行目标" : "展开 Agent 执行目标"} · {t.editor.cliEmpty}
        </Button>
      ) : null}
      {draft.type === "agent" ? (
        <fieldset id={executionId} hidden={!executionVisible} className="tasks-execution-fields" data-testid="task-agent-fields">
          <legend className="hu-field-label">Agent 执行目标</legend>
          <Field label={t.editor.space} htmlFor={spaceId} error={err("space")}>
            <Select
              id={spaceId}
              aria-required="true"
              aria-invalid={Boolean(err("space"))}
              aria-describedby={err("space") ? `${spaceId}-error` : undefined}
              value={draft.spaceId ?? ""}
              onChange={(event) => chooseSpace(event.target.value || null)}
            >
              <option value="">{spaces.data?.length === 0 && !remoteSpaces.data?.length ? t.editor.spaceEmpty : t.editor.spaceNone}</option>
              {(spaces.data ?? []).map((space) => (
                <option key={space.id} value={space.id}>
                  {space.name} · {space.root}
                </option>
              ))}
              {remoteSpaces.data
                ?.filter((space) => space.binding?.status !== "needs-binding")
                .map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.name} · {space.machineId} · {space.root}
                  </option>
                ))}
            </Select>
          </Field>
          {draft.spaceId ? (
            <DispatchTargetSelect
              field={targetId}
              spaceId={draft.spaceId}
              target={draft.target}
              error={err("target")}
              onChange={(target, provider) => {
                setProblems((current) => current.filter((problem) => problem !== "target" && problem !== "provider"));
                setDraft((current) => (provider ? { ...current, target, provider, model: null, effort: null, fast: false } : { ...current, target }));
              }}
            />
          ) : null}
          {newSession ? (
            <>
              <Field label={t.editor.cli} htmlFor={providerId} error={err("provider")}>
                <Select
                  id={providerId}
                  aria-label={t.editor.cliLabel}
                  value={draft.provider ?? ""}
                  aria-required="true"
                  aria-invalid={Boolean(err("provider"))}
                  aria-describedby={err("provider") ? `${providerId}-error` : undefined}
                  onChange={(event) => {
                    const provider = event.target.value || null;
                    setProblems((previous) => previous.filter((problem) => problem !== "provider"));
                    setDraft((current) => ({ ...current, provider, model: null, effort: null, fast: false }));
                  }}
                >
                  <option value="">{providers.data && !usable.length ? t.editor.cliEmpty : t.editor.cliNone}</option>
                  {usable.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.displayName}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t.editor.model}>
                <Select aria-label={t.editor.model} value={draft.model ?? ""} disabled={!models.length} onChange={(event) => setDraft((current) => ({ ...current, model: event.target.value || null, effort: null, fast: false }))}>
                  <option value="">{t.editor.modelDefault}</option>
                  {models.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </>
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
          {host()?.pickOpenPath ? (
            <span className="tasks-pick-directory">
              <Button icon={FolderOpen} data-testid="task-pick-dir" onClick={() => void chooseLocalDir()}>
                {t.editor.pickDir}
              </Button>
            </span>
          ) : null}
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
  if (start) {
    return (
      <>
        <form
          className="tasks-editor tasks-inline-editor"
          data-testid="task-detail-editor"
          aria-label={t.editor.editTitle}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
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
                      setStart(comparison.latest);
                      setDraft(comparison.draft);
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
          <fieldset disabled={saving || !writable || !!recovery || frozen.current || !!operation.current} inert={saving || !writable || !!recovery || frozen.current || !!operation.current}>
            {fields}
          </fieldset>
          {failure && <p role="alert">{failure}</p>}
          {checkConflict && !conflict && <Button onClick={() => void readConflict()}>重新读取最新版本</Button>}
          {conflict && (
            <section aria-label="版本冲突">
              <h3>核对最新版本</h3>
              {Object.entries(detailPatch(start, liveDraft())).map(([name, mine]) => {
                const key = name as keyof typeof fieldNames;
                const latest = detailValues(conflict)[key];
                return (
                  <div key={key}>
                    <strong>{fieldNames[key]}</strong>
                    <p>最新值 {JSON.stringify(latest)}</p>
                    <p>我的改动 {JSON.stringify(mine)}</p>
                  </div>
                );
              })}
              <Button
                onClick={() => {
                  setDraft(detailDraftFromTask({ ...conflict, ...detailPatch(start, liveDraft()) }));
                  setTagInput("");
                  setStart(conflict);
                  setConflict(null);
                  setCheckConflict(false);
                  setFailure(null);
                }}
              >
                基于最新版继续编辑
              </Button>
            </section>
          )}
          <div className="row">
            <Button
              disabled={saving || checkingRecovery}
              onClick={() => {
                if (!recovery) storage?.remove();
                onClose();
              }}
            >
              取消
            </Button>
            <Button type="submit" variant="primary" data-testid="detail-save" disabled={saving || !writable || !!recovery || checkConflict}>
              {failure && !conflict ? "重试保存" : t.editor.save}
            </Button>
          </div>
        </form>
        <DialogPresence>
          {(presentation) =>
            choosing && (
              <FormDialog
                {...presentation}
                title="保留任务草稿？"
                onClose={() => finishLeave(false)}
                main={<p>当前任务有未保存的改动。</p>}
                onSubmit={(event) => {
                  event.preventDefault();
                  void save().then(finishLeave);
                }}
                actions={(id) => (
                  <>
                    <Button onClick={() => finishLeave(false)}>继续编辑</Button>
                    <Button
                      disabled={saving}
                      onClick={() => {
                        storage?.remove();
                        finishLeave(true);
                        onClose();
                      }}
                    >
                      放弃改动
                    </Button>
                    <Button type="submit" form={id} disabled={saving || !writable || checkConflict}>
                      保存并离开
                    </Button>
                  </>
                )}
              />
            )
          }
        </DialogPresence>
      </>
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
