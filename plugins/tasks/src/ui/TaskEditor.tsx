import type { TaskFolderTree } from "@huhu/contracts";
import { FolderOptions } from "./TaskFolderEditor.js";
import type { RichEditorPort } from "@huhu/editor/rich";
import { agentById } from "@huhu/plugin-homecli/shared";
import { normalizeTag, type TaskDto, type TaskHistorySelection } from "@huhu/contracts";
import { Button, CalendarDateField, DateTimeField, Field, FormDialog, Select } from "@huhu/ui";
import { host, useCapability, useEngine, useQueryClient, useWorkbenchTimeZone, WorkbenchTimeZoneStatus } from "@huhu/workbench";
import { FolderOpen, X } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { draftFromTask, draftToWritable, emptyDraft, validateDraft, type TaskDraft } from "../shared/draft.js";
import { t } from "./i18n.js";
import { confirmsComposition } from "./TaskQuickAdd.js";
import { TaskMarkdownInput } from "./compact.js";
import { useReferenceIndex } from "./references.js";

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

/** 新建与编辑共用表单，Agent 执行配置排在通用字段之后。 */
export function TaskEditor({
  open,
  task,
  initial,
  folders,
  onClose,
  onClosed,
  onCreate,
  onSaved,
}: {
  open: boolean;
  task: TaskDto | null;
  initial?: Partial<TaskDraft>;
  folders: TaskFolderTree["folders"];
  onClose(draft?: TaskDraft): void;
  onClosed(): void;
  onCreate(input: ReturnType<typeof draftToWritable>): Promise<TaskDto>;
  onSaved(saved: TaskDto): void;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const spaces = useCapability<Space[]>("homecli.workspaces.local.list", {});
  const remoteSpaces = useCapability<(Space & { machineId: string; binding?: { status: string } })[]>("homecli.workspaces.list", {}, { enabled: Boolean(host()) });
  const refs = useReferenceIndex();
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
  const providers = useCapability<Detected[]>("homecli.runtime.catalog.detect", {});
  const start = useRef(task).current; // 打开时的快照：保存用它的 version 做冲突检测，不受后台刷新影响
  const [draft, setDraft] = useState<TaskDraft>(() => (start ? draftFromTask(start) : emptyDraft(initial)));
  const original = useRef(JSON.stringify(draft)).current;
  const [problems, setProblems] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [bodyPort, setBodyPort] = useState<RichEditorPort | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [discard, setDiscard] = useState(false);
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
  const set = <K extends keyof TaskDraft>(k: K, v: TaskDraft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    if (k === "title" || k === "type") setProblems((previous) => previous.filter((problem) => (k === "title" ? problem !== "title" : problem === "title")));
  };
  const remoteSpace = remoteSpaces.data?.find(({ id }) => id === draft.spaceId);
  const remoteProviders = useCapability<DispatchTarget[]>("tasks.dispatch.targets", { spaceId: draft.spaceId }, { enabled: Boolean(remoteSpace && draft.type === "agent") });
  const usable = useMemo(() => {
    if (!remoteSpace) return (providers.data ?? []).filter((provider) => provider.headless && provider.installed);
    return (remoteProviders.data ?? []).filter(({ mode, available }) => mode === "new" && available).map(({ provider }) => ({ id: provider, displayName: agentById(provider)?.displayName ?? provider, installed: true, headless: true }));
  }, [providers.data, remoteSpace, remoteProviders.data]);
  const models = agentById(draft.provider ?? "")?.options.models ?? [];
  const model = models.find((m) => m.id === draft.model);
  const canFast = model?.fast === true;
  const readDraft = async (): Promise<TaskDraft> => {
    if (!bodyPort) return draft;
    await bodyPort.flush();
    return { ...draft, body: bodyPort.getDraft() };
  };
  const requestClose = async () => {
    if (!open || savingRef.current) return;
    try {
      const current = await readDraft();
      if (!start) {
        const tag = normalizeTag(tagInput);
        const tags = tag && !current.tags.includes(tag) && current.tags.length < 20 ? [...current.tags, tag] : current.tags;
        const next = { ...current, tags };
        onClose(JSON.stringify(next) === original ? undefined : next);
      } else if (JSON.stringify(current) !== original) setDiscard(true);
      else onClose();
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
    if (!picked) return;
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

  async function save() {
    if (!open || savingRef.current || composingTag.current || composingTitle.current || bodyPort?.isComposing()) return;
    savingRef.current = true;
    setSaving(true);
    setFailure(null);
    try {
      const current = await readDraft();
      if (current.startAt !== (start?.startAt ?? null) && !timeZone.zone) {
        setFailure("请在工作台时区读取成功后再保存最早可做时间");
        return;
      }
      if (current.type === "agent" && current.availableAt && !timeZone.zone) {
        setFailure("请在工作台时区读取成功后再保存最早派遣时间");
        return;
      }
      const bad = validateDraft(current);
      setProblems(bad);
      if (bad.length > 0) {
        const fields: Record<string, string> = { title: titleId, space: spaceId, provider: providerId, target: targetId };
        const first = fields[bad[0]!];
        if (first) requestAnimationFrame(() => document.getElementById(first)?.focus());
        return;
      }
      const w = draftToWritable(current);
      const saved = start ? await engine.call<TaskDto>("tasks.update", { id: start.id, expectedVersion: start.version, baseEditHash: start.editHash, patch: w }, { write: true }) : await onCreate(w);
      onSaved(saved);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : String(e));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  const err = (k: string): string | null => (problems.includes(k) ? (t.editor.errors[k] ?? null) : null);

  const newSession = !draft.target || draft.target.mode === "new";
  return (
    <FormDialog
      open={open}
      busy={saving}
      dismissOnBackdrop
      onClosed={onClosed}
      className="tasks-form-dialog tasks-editor"
      testId="task-editor"
      title={task ? t.editor.editTitle : t.editor.newTitle}
      initialFocusRef={titleInput}
      error={failure ? `${t.editor.saveFailed}：${failure}` : null}
      onClose={requestClose}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      actions={(formId) =>
        discard ? (
          <>
            <span role="alert">{t.editor.discardTitle}</span>
            <Button onClick={() => setDiscard(false)}>{t.editor.discardKeep}</Button>
            <Button variant="danger" onClick={() => onClose()}>
              {t.editor.discardDo}
            </Button>
          </>
        ) : (
          <>
            <Button onClick={requestClose}>{t.editor.cancel}</Button>
            <Button type="submit" form={formId} variant="primary" loading={saving} data-testid="task-save">
              {t.editor.save}
            </Button>
          </>
        )
      }
      main={
        <>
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
          <Field label={t.editor.folder} htmlFor={folderFieldId}>
            <Select id={folderFieldId} value={draft.folderId ?? ""} onChange={(event) => set("folderId", event.currentTarget.value || null)} data-testid="task-folder">
              {draft.folderId && !folders.some(({ id }) => id === draft.folderId) ? <option value={draft.folderId}>分类不存在</option> : null}
              <FolderOptions folders={folders} />
            </Select>
          </Field>
          <Field label={t.editor.type} htmlFor={typeId}>
            <Select id={typeId} value={draft.type} onChange={(event) => set("type", event.target.value === "agent" ? "agent" : "human")} data-testid="task-type">
              <option value="human">{t.editor.human}</option>
              <option value="agent">{t.editor.agent}</option>
            </Select>
          </Field>
          <Field label={t.editor.tags} htmlFor={tagId}>
            <div className="hu-tw-tag-input" data-testid="task-tags">
              {draft.tags.map((tag) => (
                <span key={tag} className="tasks-tag">
                  {tag}
                  <button
                    type="button"
                    aria-label={t.editor.removeTag(tag)}
                    onClick={() =>
                      set(
                        "tags",
                        draft.tags.filter((x) => x !== tag),
                      )
                    }
                  >
                    <X size={11} aria-hidden />
                  </button>
                </span>
              ))}
              <input
                id={tagId}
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
          <WorkbenchTimeZoneStatus status={timeZone} />
          <DateTimeField
            label="最早可做时间"
            name="startAt"
            showLabel
            field={{ kind: "instant", value: draft.startAt }}
            timeZone={scheduleZone}
            disabled={!timeZone.zone || !scheduleZone}
            data-testid="task-start-at"
            data-task-start-time=""
            onChange={(next) => {
              if (next.kind === "instant") set("startAt", next.value);
            }}
          />
          <CalendarDateField label={t.editor.due} showLabel value={draft.due} onChange={(value) => set("due", value)} data-testid="task-due" />
          <Field label={t.editor.body}>
            <div className="tasks-body-editor" data-task-body-editor="" data-testid="task-body">
              <TaskMarkdownInput id={`task-body-${start?.id ?? "new"}`} value={draft.body} onChange={(v) => set("body", v)} onPort={setBodyPort} refs={refs} placeholder={t.editor.bodyLabel} />
            </div>
            <p className="tasks-hint">{t.editor.bodyHint}</p>
          </Field>
          {draft.type === "agent" ? (
            <fieldset className="tasks-execution-fields" data-testid="task-agent-fields">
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
                <Button className="tasks-pick-directory" icon={FolderOpen} data-testid="task-pick-dir" onClick={() => void chooseLocalDir()}>
                  {t.editor.pickDir}
                </Button>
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
      }
    />
  );
}
