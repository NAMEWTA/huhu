import { agentById, dispatchTargetReason } from "@huhu/plugin-homecli/shared";
import { Field, Select } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { DateTimeField } from "@huhu/ui/date-controls";
import { host, useCapability, type EngineClient } from "@huhu/workbench";
import { FolderOpen } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { TaskDraft } from "../shared/draft.js";
import { useExecutionTargets } from "./execution-targets.js";
import { t } from "./i18n.js";
import { TaskExecutionTargetField } from "./TaskExecutionTargetField.js";

interface Space {
  id: string;
  name: string;
  root: string;
  machineId: string;
  binding?: { status: string };
}
type SetDraft = (update: (current: TaskDraft) => TaskDraft) => void;
type SetProblems = (update: (current: string[]) => string[]) => void;

/** The form owns writes. Workspace discovery and native picker lifetime stay together;
 * after any await, re-check the original picker generation and the live form permission. */
export function useTaskExecutionSetup({
  engine,
  taskId,
  open,
  draft,
  setDraft,
  setProblems,
  canPick,
}: {
  engine: EngineClient;
  taskId: string | undefined;
  open: boolean;
  draft: TaskDraft;
  setDraft: SetDraft;
  setProblems: SetProblems;
  canPick(): boolean;
}) {
  const agentFields = draft.type === "agent";
  const spaces = useCapability<Space[]>("homecli.workspaces.local.list", {}, { enabled: agentFields });
  const desktop = !!host()?.pickOpenPath;
  const remoteSpaces = useCapability<Space[]>("homecli.workspaces.list", {}, { enabled: agentFields && desktop });
  const machines = useCapability<{ machines: { id: string; name?: string }[] }>(
    "homecli.machines.list",
    {},
    { enabled: agentFields && desktop },
  );
  const registered = (spaces.data ?? []).filter((space) => space.binding?.status !== "needs-binding");
  const remote = (remoteSpaces.data ?? []).filter(
    (space) =>
      space.binding?.status !== "needs-binding" && machines.data?.machines.some(({ id }) => id === space.machineId),
  );
  const isTemporary = draft.spaceId?.startsWith("space-task") === true;
  const temporary = useCapability<Space>(
    "tasks.dispatch.directory",
    { spaceId: draft.spaceId, taskId: taskId },
    { enabled: agentFields && desktop && isTemporary },
  );
  const [choosing, setChoosing] = useState(false);
  const [timeSegmentFocused, setTimeSegmentFocused] = useState(false);
  const [pickerError, setPickerError] = useState("");
  const pickerGeneration = useRef(0);
  useLayoutEffect(
    () => () => {
      pickerGeneration.current++;
    },
    [engine, open, taskId],
  );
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
  const targets = useExecutionTargets(taskId, draft, agentFields && !directoryIssue && !missingSpace);
  const usable = targets.newTargets;
  const models = agentById(draft.provider ?? "")?.options.models ?? [];
  const model = models.find((m) => m.id === draft.model);
  const canFast = model?.fast === true;
  async function chooseLocalDir() {
    const generation = ++pickerGeneration.current;
    const active = () => generation === pickerGeneration.current && canPick();
    setChoosing(true);
    setPickerError("");
    try {
      const root = await host()?.pickOpenPath("directory");
      if (!root || !active()) return;
      const space = await engine.call<Space>("tasks.dispatch.directory", { root, taskId });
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
            provider:
              (current.target && current.target.mode !== "new") ||
              remote.some((item) => item.id === spaceId || item.id === current.spaceId)
                ? null
                : current.provider,
            model: null,
            effort: null,
            fast: false,
          },
    );
  }

  return {
    registered,
    remote,
    isTemporary,
    temporary,
    choosing,
    // React Aria emits every valid prefix of a replacement year. Keep the live draft for
    // explicit saves, but defer autosave across segments. Clear refocuses the first segment.
    editingTime: agentFields && timeSegmentFocused && draft.availableAt !== null,
    setTimeSegmentFocused,
    pickerError,
    directoryIssue,
    missingSpace,
    desktop,
    targets,
    usable,
    models,
    model,
    canFast,
    chooseLocalDir,
    chooseSpace,
  };
}

export function TaskExecutionFields({
  setup,
  draft,
  locked,
  err,
  spaceId,
  providerId,
  targetId,
  scheduleZone,
  timeZoneReady,
  onUnresolved,
  set,
  setDraft,
  setProblems,
}: {
  setup: ReturnType<typeof useTaskExecutionSetup>;
  draft: TaskDraft;
  locked: boolean;
  err(key: string): string | null;
  spaceId: string;
  providerId: string;
  targetId: string;
  scheduleZone: string | null;
  timeZoneReady: boolean;
  onUnresolved(value: boolean): void;
  set<K extends keyof TaskDraft>(key: K, value: TaskDraft[K]): void;
  setDraft: SetDraft;
  setProblems: SetProblems;
}) {
  const {
    registered,
    remote,
    isTemporary,
    temporary,
    choosing,
    pickerError,
    directoryIssue,
    missingSpace,
    desktop,
    targets,
    usable,
    models,
    model,
    canFast,
    chooseLocalDir,
    chooseSpace,
  } = setup;
  const newSession = !draft.target || draft.target.mode === "new";
  return (
    <fieldset disabled={locked} className="tasks-execution-fields" data-testid="task-agent-fields">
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
                setDraft((current) => ({
                  ...current,
                  provider,
                  profile: undefined,
                  target: { mode: "new" },
                  model: null,
                  effort: null,
                  fast: false,
                }));
              }}
            >
              <option value="">
                {!draft.spaceId
                  ? "先选择工作目录"
                  : targets.isFetching
                    ? "正在核对受理能力…"
                    : usable.length
                      ? t.editor.cliNone
                      : t.editor.cliEmpty}
              </option>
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
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  model: event.target.value || null,
                  effort: null,
                  fast: false,
                }))
              }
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
            <Button
              icon={FolderOpen}
              controlSize="compact"
              loading={choosing}
              data-testid="task-pick-dir"
              onClick={() => void chooseLocalDir()}
            >
              {t.editor.pickDir}
            </Button>
          ) : null}
        </div>
        <div id={spaceId + "-hint"}>
          <p className="tasks-hint">
            {isTemporary
              ? "临时目录仅本任务在本机只读使用，不加入常用空间。"
              : "已登记 Space 可在 Home CLI 复用。其他本机目录仅供本任务临时使用，不加入常用空间。"}
            {!desktop && "浏览器无法选择本机目录，请使用桌面端。"}
          </p>
          {pickerError || directoryIssue || err("space") ? (
            <p className="hu-field-error" role="alert">
              {pickerError || directoryIssue || err("space")}
            </p>
          ) : null}
        </div>
      </div>
      <div
        className="tasks-execution-pair"
        onFocus={({ currentTarget, target }) =>
          setup.setTimeSegmentFocused(currentTarget.contains(target) && target.hasAttribute("data-segment"))
        }
        onBlur={({ currentTarget, relatedTarget }) => {
          if (!(relatedTarget instanceof Element && currentTarget.contains(relatedTarget)))
            setup.setTimeSegmentFocused(false);
        }}
      >
        {draft.spaceId && !directoryIssue ? (
          <TaskExecutionTargetField
            field={targetId}
            query={targets}
            target={draft.target}
            error={targets.issue ?? err("target")}
            onChange={(target, provider) => {
              setProblems((current) => current.filter((problem) => problem !== "target" && problem !== "provider"));
              setDraft((current) => ({
                ...current,
                target,
                provider: provider ?? current.provider,
                profile: undefined,
                model: null,
                effort: null,
                fast: false,
              }));
            }}
          />
        ) : null}
        <DateTimeField
          label="最早派遣时间"
          name="availableAt"
          onUnresolvedChange={onUnresolved}
          showLabel
          field={{ kind: "instant", value: draft.availableAt }}
          timeZone={scheduleZone}
          disabled={!timeZoneReady || !scheduleZone}
          data-testid="task-available-at"
          onChange={(next) => {
            if (next.kind === "instant") set("availableAt", next.value);
          }}
        />
      </div>
      {newSession && model && model.efforts.length > 0 ? (
        <Field label={t.editor.effort}>
          <Select
            aria-label={t.editor.effort}
            value={draft.effort ?? ""}
            onChange={(event) => set("effort", event.target.value || null)}
          >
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
  );
}
