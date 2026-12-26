import {
  DOMAIN_AUTOMATION_ACTIONS,
  TASK_AUTOMATION_ACTIONS,
  PlanDraftSchema,
  type HcObservationOption,
  type ActionDescriptor,
  type PlanDraft,
  type PlanFieldError,
  type PlanFieldView,
} from "@huhu/contracts";
import { AnchoredPopover, Button, Dialog, Disclosure, Select, controlMotion } from "@huhu/ui";
import {
  useCapability,
  useEngine,
  useWorkbenchTimeZone,
  WorkbenchTimeZoneStatus,
  type ModuleProps,
} from "@huhu/workbench";
import {
  focusPlanField,
  planFieldApplies,
  PlanFieldInput,
  PlanPreviewSave,
} from "@huhu/workbench/automation-plan-fields";
import { useDraftDismissal } from "@huhu/workbench";
import { TaskPickerField, useSelectedTask } from "./TaskPickerField.js";
import { TaskReminderFields, useReminderSchedule } from "./TaskReminderEditor.js";
import { t } from "./i18n.js";
import { describeCron } from "../shared/schedule-summary.js";
import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";

const templates = [
  { title: "一次性任务提醒", action: TASK_AUTOMATION_ACTIONS.reminder, values: { "trigger.kind": "once" } },
  {
    title: "发布检查派遣",
    action: TASK_AUTOMATION_ACTIONS.template,
    values: { "trigger.kind": "cron", "trigger.expression": "0 9 * * 1-5" },
  },
];

export function NewPlanDialog({
  actions,
  close,
  saved,
  open = true,
  onClosed,
  registerLeaveGuard,
}: {
  actions: ActionDescriptor[];
  close(): void;
  saved(id: string): void;
  open?: boolean;
  onClosed?(): void;
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
}) {
  const actionLabel = useId();
  const { vaultId: draftVault } = useEngine();
  const vault = useCapability<{ readOnly: boolean }>("vault.info");
  const [id, setId] = useState(actions.find((action) => action.userCreationAllowed)?.actionId ?? "");
  const [template, setTemplate] = useState<number>();
  const [draftState, setDraftState] = useState({ dirty: false, saving: false, pending: false });
  // The owner advances this snapshot synchronously at the original form events.
  // React renders the same snapshots; the exit check never reads a delayed render.
  const currentDraft = useRef(draftState);
  const markChanged = useCallback(() => {
    if (currentDraft.current.dirty) return;
    const next = { ...currentDraft.current, dirty: true };
    currentDraft.current = next;
    setDraftState(next);
  }, []);
  const setSaving = useCallback((saving: boolean) => {
    if (currentDraft.current.saving === saving) return;
    const next = { ...currentDraft.current, saving };
    currentDraft.current = next;
    setDraftState(next);
  }, []);
  const setPending = useCallback((pending: boolean) => {
    if (currentDraft.current.pending === pending) return;
    const next = { ...currentDraft.current, pending };
    currentDraft.current = next;
    setDraftState(next);
  }, []);
  const captureCleanApproval = useCallback(() => {
    const approved = currentDraft.current;
    if (approved.dirty || approved.saving || approved.pending) return null;
    return () => currentDraft.current === approved;
  }, []);
  const { dirty, saving, pending } = draftState;
  const { dismiss, confirmation } = useDraftDismissal({
    dirty,
    enabled: open,
    locked: pending || saving,
    saving,
    close,
    registerLeaveGuard,
    captureCleanApproval,
  });
  const action = actions.find((item) => item.actionId === id && item.userCreationAllowed);
  const actionRef = useRef<HTMLSelectElement>(null);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const actionPicker = (
    <>
      <Button
        ref={setAnchor}
        aria-haspopup="dialog"
        aria-expanded={templatesOpen}
        disabled={pending || saving}
        onClick={() => setTemplatesOpen(!templatesOpen)}
      >
        从模板填入
      </Button>
      <AnchoredPopover
        anchor={anchor}
        open={open && templatesOpen}
        onOpenChange={setTemplatesOpen}
        align="start"
        autoFocus
        role="dialog"
        aria-label="选择计划模板"
        variant="panel"
      >
        <div className="automations-template-options">
          {templates.map((item, index) => (
            <Button
              key={item.action}
              variant="ghost"
              layout="item"
              disabled={pending || saving || !actions.some((a) => a.actionId === item.action && a.userCreationAllowed)}
              onClick={() => {
                setTemplatesOpen(false);
                setId(item.action);
                setTemplate(index);
                markChanged();
              }}
            >
              {item.title}
            </Button>
          ))}
        </div>
      </AnchoredPopover>
      <label>
        <span id={actionLabel}>动作</span>
        <Select
          ref={actionRef}
          aria-labelledby={actionLabel}
          value={id}
          disabled={pending || saving}
          onChange={(e) => {
            setId(e.currentTarget.value);
            setTemplate(undefined);
            markChanged();
          }}
        >
          {actions
            .filter((item) => item.userCreationAllowed)
            .map((item) => (
              <option key={item.actionId} value={item.actionId}>
                {item.title}
              </option>
            ))}
        </Select>
      </label>{" "}
    </>
  );
  return (
    <>
      <Dialog
        open={open}
        title="新建计划"
        wide
        initialFocusRef={actionRef}
        onClose={dismiss}
        busy={saving}
        {...(onClosed && { onClosed })}
      >
        {actionPicker}
        {action ? (
          <DraftFields
            key={draftVault + ":" + action.actionId + ":" + template}
            writable={!vault.error && vault.data?.readOnly === false}
            locked={pending || saving}
            action={action}
            saved={saved}
            initial={template === undefined ? {} : (templates[template]?.values ?? {})}
            changed={markChanged}
            onPending={setPending}
            onBusy={setSaving}
          />
        ) : (
          <p>当前没有可创建计划的动作。</p>
        )}
      </Dialog>
      {confirmation}
    </>
  );
}

function DraftFields({
  action,
  saved,
  initial,
  changed,
  onBusy,
  onPending,
  writable,
  locked,
}: {
  action: ActionDescriptor;
  locked: boolean;
  writable: boolean;
  saved(id: string): void;
  initial: Record<string, unknown>;
  changed(): void;
  onPending(v: boolean): void;
  onBusy(v: boolean): void;
}) {
  const fieldsId = useId();
  const form = useRef<HTMLDivElement>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [optionsOpen, setOptionsOpen] = useState(false);
  const reminder = action.actionId === TASK_AUTOMATION_ACTIONS.reminder;
  const timeZone = useWorkbenchTimeZone();
  const { zone } = timeZone;
  const schedule = useReminderSchedule(zone);
  const { vaultId } = useEngine();
  const target = action.selectors.find((s) => s.selectorId === action.targetSelectorId)!;
  const [selected, setSelected] = useState(target.kind === "vault" ? vaultId : "");
  const [values, setValues] = useState<Record<string, unknown>>({ "trigger.kind": action.triggers[0], ...initial });
  const [intent, setIntent] = useState<PlanDraft["intent"]>("paused");
  const chosenTask = useSelectedTask(selected, target.kind === "task", reminder);
  const mail = useCapability<{
    drafts: { draftId: string; revision: string; subject: string; sender: string; recipientSummary: string }[];
  }>("mail.drafts.automationChoices", {}, { enabled: target.kind === "mail-draft" });
  const spaces = useCapability<{ id: string; name: string }[]>(
    "homecli.workspaces.local.list",
    {},
    { enabled: target.kind === "space" },
  );
  const observe = target.kind === "homecli-observation";
  const sessions = useCapability<{ id: string; name: string }[]>("homecli.sessions.list", {}, { enabled: observe });
  const objects = useCapability<HcObservationOption[]>("homecli.sessions.observationTargets", {}, { enabled: observe });
  const selectors = [
    ...(target.kind === "task" && selected ? [chosenTask.query] : []),
    ...(target.kind === "mail-draft" ? [mail] : []),
    ...(target.kind === "space" ? [spaces] : []),
    ...(observe ? [sessions, objects] : []),
  ];
  const selectionError = selectors.find((query) => query.error)?.error;
  const loadingTargets = selectors.some((query) => query.isFetching);
  const chosen = mail.data?.drafts.find((d) => d.draftId === selected);
  const activeFields = action.fields.filter(
    (field) =>
      !(reminder && field.path.startsWith("trigger.")) &&
      planFieldApplies(field.path, values["trigger.kind"], values["trigger.frequency"]),
  );
  const trigger = reminder ? schedule.trigger : null;
  const data: Record<string, unknown> = { trigger: trigger ?? {}, params: {} };
  for (const field of activeFields) {
    const value =
      chosen && field.path === "params.draftId"
        ? chosen.draftId
        : chosen && field.path === "params.confirmedRevision"
          ? chosen.revision
          : values[field.path];
    if (value === undefined || value === "") continue;
    let current = data;
    const path = field.path.split(".");
    for (const key of path.slice(0, -1)) {
      current[key] ??= {};
      current = current[key] as Record<string, unknown>;
    }
    current[path.at(-1)!] = value;
  }
  const draft = PlanDraftSchema.safeParse({
    ...data,
    actionId: action.actionId,
    target: { kind: target.kind, id: selected },
    intent,
  });
  const missing = activeFields.filter((field) => {
    if (!field.required) return false;
    if (chosen && (field.path === "params.draftId" || field.path === "params.confirmedRevision")) return false;
    const value = values[field.path];
    return value === undefined || value === "" || (value === null && !field.nullable);
  });
  const usesZone =
    reminder ||
    values["trigger.kind"] === "once" ||
    values["trigger.kind"] === "cron" ||
    values["trigger.kind"] === "calendar";
  const waitingForZone = usesZone && !zone;
  const choices =
    target.kind === "task"
      ? null
      : target.kind === "mail-draft"
        ? (mail.data?.drafts.map((d) => ({ id: d.draftId, label: d.subject || "未填写主题" })) ?? [])
        : target.kind === "space"
          ? (spaces.data?.map((s) => ({ id: s.id, label: s.name })) ?? [])
          : observe
            ? [
                ...(sessions.data ?? []).map((s) => ({ id: s.id, label: s.name })),
                ...(objects.data ?? []).map(({ target: t, title }) => ({
                  id: JSON.stringify([
                    t.kind,
                    t.id,
                    t.coreId,
                    t.machineId,
                    ...("processGeneration" in t ? [t.processGeneration] : []),
                  ]),
                  label: title,
                })),
              ]
            : null;
  const missingTarget =
    !selected.trim() ||
    (target.kind === "task" ? !chosenTask.task : choices !== null && !choices.some(({ id }) => selected === id));
  const valid = draft.success && missing.length === 0 && !missingTarget && !selectionError;
  function showErrors(errors: Record<string, string>) {
    if (options.some(({ path }) => errors[path])) setOptionsOpen(true);
    setFieldErrors(errors);
  }
  const setBackendErrors = (errors: readonly PlanFieldError[]) =>
    showErrors(
      Object.fromEntries(
        errors.map(({ path, message }) => [reminder && path.startsWith("trigger.") ? "trigger" : path, message]),
      ),
    );
  function validateDraft() {
    const errors: Record<string, string> = {};
    if (missingTarget || selectionError) errors["target"] = selected ? "请重新核对目标" : `请选择${target.label}`;
    if (reminder && !trigger) errors["trigger"] = "请选择有效的未来提醒时间。";
    for (const field of missing) errors[field.path] = `请填写${field.label}`;
    if (!draft.success) {
      for (const issue of draft.error.issues) {
        const path = issue.path[0] === "target" ? "target" : issue.path.join(".");
        const field = activeFields.find((candidate) => candidate.path === path);
        if (field) errors[path] ??= `请检查${field.label}`;
      }
    }
    if (Object.keys(errors).length === 0) errors["summary"] = "请检查动作、目标和排期。";
    showErrors(errors);
  }
  function markChanged() {
    changed();
    setFieldErrors({});
  }
  const change = (f: PlanFieldView, value: unknown) => {
    markChanged();
    setValues((prev) => ({ ...prev, [f.path]: value }));
  };
  function renderField(f: PlanFieldView) {
    if (target.kind === "mail-draft" && ["params.draftId", "params.confirmedRevision"].includes(f.path)) return null;
    if (f.kind === "object" && action.selectors.some((s) => s.selectorId === f.selectorId && s.kind === "task")) {
      return (
        <div className="hu-field" key={f.path} data-plan-field={f.path}>
          <span className="hu-field-label" id={fieldsId + f.path}>
            {f.label}
          </span>
          <TaskPickerField
            disabled={locked}
            labelId={fieldsId + f.path}
            label={f.label}
            {...(fieldErrors[f.path] && { errorId: fieldsId + f.path + "-error" })}
            value={(values[f.path] as { id: string } | undefined)?.id ?? ""}
            onChange={(id) => change(f, id ? { kind: "task", id } : undefined)}
          />
          {fieldErrors[f.path] && (
            <span className="hu-field-error" id={fieldsId + f.path + "-error"}>
              {fieldErrors[f.path]}
            </span>
          )}
        </div>
      );
    }
    return (
      <div key={f.path} data-plan-field={f.path}>
        <PlanFieldInput
          field={f}
          value={values[f.path]}
          disabled={locked}
          {...(fieldErrors[f.path] && { error: fieldErrors[f.path] })}
          change={(value) => change(f, value)}
        />
      </div>
    );
  }
  const scheduleFields = activeFields.filter((field) => field.path.startsWith("trigger."));
  const actionFields = activeFields.filter((field) => field.path.startsWith("params."));
  const mainFields = actionFields.filter((field) => field.required);
  const options = actionFields.filter((field) => !field.required);
  useLayoutEffect(() => {
    const first = Object.keys(fieldErrors)[0];
    if (!first || locked) return;
    if (first === "summary") form.current?.querySelector<HTMLElement>('[data-plan-field="summary"]')?.focus();
    else focusPlanField(form.current, first);
  }, [fieldErrors, locked]);
  return (
    <div ref={form} className="hu-form-columns" onChange={markChanged}>
      <div className="hu-form-grid">
        <div className="hu-form-primary">
          {target.kind === "task" ? (
            <div className="hu-field" data-plan-field="target">
              <span className="hu-field-label" id={fieldsId + "-target"}>
                {target.label}
              </span>
              <TaskPickerField
                disabled={locked}
                labelId={fieldsId + "-target"}
                label={target.label}
                reminderOnly={reminder}
                value={selected}
                onChange={setSelected}
                {...(fieldErrors["target"] && { errorId: fieldsId + "-target-error" })}
              />
              {fieldErrors["target"] && (
                <span id={fieldsId + "-target-error"} className="hu-field-error">
                  {fieldErrors["target"]}
                </span>
              )}
            </div>
          ) : (
            <label data-plan-field="target">
              <span id={fieldsId + "-target"}>{target.label}</span>
              {choices ? (
                <Select
                  disabled={locked}
                  aria-invalid={!!fieldErrors["target"]}
                  aria-describedby={fieldErrors["target"] ? fieldsId + "-target-error" : undefined}
                  aria-labelledby={fieldsId + "-target"}
                  value={selected}
                  onChange={(e) => setSelected(e.currentTarget.value)}
                >
                  <option value="">请选择</option>
                  {choices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              ) : target.kind === "vault" ? (
                <span>当前资料库</span>
              ) : (
                <input
                  disabled={locked}
                  value={selected}
                  aria-invalid={!!fieldErrors["target"]}
                  aria-describedby={fieldErrors["target"] ? fieldsId + "-target-error" : undefined}
                  onChange={(e) => setSelected(e.currentTarget.value)}
                />
              )}
              {fieldErrors["target"] && (
                <span id={fieldsId + "-target-error"} className="hu-field-error">
                  {fieldErrors["target"]}
                </span>
              )}
            </label>
          )}
          {target.kind !== "task" &&
            (selectionError || (choices && (choices.length === 0 || (selected && missingTarget)))) && (
              <div role={selectionError ? "alert" : "status"}>
                <p>
                  {selectionError?.message ??
                    (loadingTargets
                      ? "正在读取目标…"
                      : selected
                        ? "原目标不可用，请重新选择。"
                        : "暂无可选目标，请先在来源模块准备目标。")}
                </p>
                <Button
                  variant="ghost"
                  disabled={locked || loadingTargets}
                  onClick={() => selectors.forEach((query) => void query.refetch())}
                >
                  重新读取目标
                </Button>
              </div>
            )}
          {chosen && (
            <p>
              已保存的草稿 · {chosen.sender} · {chosen.recipientSummary}
            </p>
          )}
          <div className={`automations-plan-editor-transition ${controlMotion.fadeIn}`} key={action.actionId}>
            {mainFields.map(renderField)}
          </div>
          <label>
            <span id={fieldsId + "-intent"}>保存后</span>
            <Select
              disabled={locked}
              aria-labelledby={fieldsId + "-intent"}
              value={intent}
              onChange={(e) => setIntent(e.currentTarget.value === "enabled" ? "enabled" : "paused")}
            >
              <option value="paused">先暂停</option>
              <option value="enabled">
                {action.actionId === DOMAIN_AUTOMATION_ACTIONS.terminal ? "批准后启用" : "启用"}
              </option>
            </Select>
          </label>
          {options.length > 0 && (
            <Disclosure label="更多动作选项" open={optionsOpen} onOpenChange={setOptionsOpen}>
              {options.map(renderField)}
            </Disclosure>
          )}
        </div>
        <div className="hu-form-aside">
          {reminder ? (
            <TaskReminderFields
              schedule={schedule}
              disabled={locked}
              error={fieldErrors["trigger"]}
              changed={markChanged}
            />
          ) : (
            <>
              {scheduleFields
                .filter((field) => field.path === "trigger.kind" || field.path === "trigger.frequency")
                .map(renderField)}
              <div
                className={`automations-plan-editor-transition ${controlMotion.fadeIn}`}
                key={String(values["trigger.kind"]) + ":" + String(values["trigger.frequency"])}
              >
                {scheduleFields
                  .filter((field) => field.path !== "trigger.kind" && field.path !== "trigger.frequency")
                  .map(renderField)}
              </div>
            </>
          )}
          {fieldErrors["summary"] && (
            <p role="alert" tabIndex={-1} data-plan-field="summary">
              {fieldErrors["summary"]}
            </p>
          )}
          {zone &&
            values["trigger.kind"] === "cron" &&
            typeof values["trigger.expression"] === "string" &&
            values["trigger.expression"] && <p>{describeCron(values["trigger.expression"], zone)}</p>}
          {usesZone && <WorkbenchTimeZoneStatus status={timeZone} />}
          {!writable && <p role="status">当前资料库不可写，无法保存计划。</p>}
          <PlanPreviewSave
            reasonLabel={(reason) => t.reasons[reason as keyof typeof t.reasons] ?? reason}
            onPending={onPending}
            onBusy={onBusy}
            scope={"centre:" + action.actionId}
            draft={valid && !waitingForZone ? draft.data : null}
            {...(!waitingForZone && { onInvalidDraft: validateDraft })}
            onFieldErrors={setBackendErrors}
            writable={writable && action.userCreationAllowed}
            saved={saved}
          />
        </div>
      </div>
    </div>
  );
}
