import { DOMAIN_AUTOMATION_ACTIONS, TASK_AUTOMATION_ACTIONS, PlanDraftSchema, type HcObservationOption, type ActionDescriptor, type PlanDraft, type PlanFieldView } from "@huhu/contracts";
import { Button, Dialog, Select } from "@huhu/ui";
import { planFieldApplies, PlanFieldInput, PlanPreviewSave, useCapability, useEngine, useWorkbenchTimeZone, type ModuleProps } from "@huhu/workbench";
import { useDraftDismissal } from "@huhu/workbench";
import { t } from "./i18n.js";
import { describeCron } from "../shared/schedule-summary.js";
import { useId, useRef, useState } from "react";

const templates = [
  { title: "收件箱整理提醒", action: DOMAIN_AUTOMATION_ACTIONS.reminder, values: { "params.text": "整理收件箱里的待处理记录。", "params.mode": "notification", "trigger.kind": "cron", "trigger.expression": "0 9 * * *" } },
  { title: "一次性任务提醒", action: TASK_AUTOMATION_ACTIONS.reminder, values: { "trigger.kind": "once" } },
  { title: "发布检查派遣", action: TASK_AUTOMATION_ACTIONS.template, values: { "trigger.kind": "cron", "trigger.expression": "0 9 * * 1-5" } },
];

export function InboxScheduleDialog({
  onClose,
  onSaved,
  open = true,
  onClosed,
  registerLeaveGuard,
}: {
  onClose(): void;
  onSaved(id: string): void;
  open?: boolean;
  onClosed?(): void;
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
}) {
  const catalog = useCapability<{ actions: ActionDescriptor[] }>("automations.plans.actions");
  const [loaded, setLoaded] = useState(catalog.data);
  // Keep the same dialog mounted while closing, even if the catalog changes.
  if (open && catalog.data && catalog.data !== loaded) setLoaded(catalog.data);
  if (!loaded)
    return (
      <Dialog open={open} title="收件箱整理提醒" onClose={onClose} {...(onClosed && { onClosed })}>
        <p role="status">{catalog.error?.message ?? "正在读取动作目录…"}</p>
      </Dialog>
    );
  return (
    <NewPlanDialog open={open} {...(onClosed && { onClosed })} actions={loaded.actions} initialTemplate={0} close={onClose} saved={onSaved} registerLeaveGuard={registerLeaveGuard} />
  );
}
export function NewPlanDialog({
  actions,
  close,
  saved,
  initialTemplate,
  open = true,
  onClosed,
  registerLeaveGuard,
}: {
  actions: ActionDescriptor[];
  close(): void;
  saved(id: string): void;
  initialTemplate?: number;
  open?: boolean;
  onClosed?(): void;
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
}) {
  const actionLabel = useId();
  const [id, setId] = useState((initialTemplate === undefined ? undefined : templates[initialTemplate]?.action) ?? actions.find((action) => action.userCreationAllowed)?.actionId ?? "");
  const [template, setTemplate] = useState(initialTemplate);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState(false);
  const { dismiss, confirmation } = useDraftDismissal({ dirty, enabled: open, locked: pending || saving, saving, close, registerLeaveGuard });
  const action = actions.find((item) => item.actionId === id && item.userCreationAllowed);
  const actionRef = useRef<HTMLSelectElement>(null);
  const actionPicker = (
    <>
      <details>
        <summary>从模板填入</summary>
        {templates.map((item, index) => (
          <Button
            key={item.action}
            disabled={pending || saving || !actions.some((a) => a.actionId === item.action && a.userCreationAllowed)}
            onClick={() => {
              setId(item.action);
              setTemplate(index);
              setDirty(true);
            }}
          >
            {item.title}
          </Button>
        ))}
      </details>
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
            setDirty(true);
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
      <Dialog open={open} title="新建计划" wide initialFocusRef={actionRef} onClose={dismiss} busy={saving} {...(onClosed && { onClosed })}>
        {actionPicker}
        {action ? (
          <DraftFields
            key={action.actionId + ":" + template}
            action={action}
            saved={saved}
            initial={template === undefined ? {} : (templates[template]?.values ?? {})}
            changed={() => setDirty(true)}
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

function DraftFields({ action, saved, initial, changed, onBusy, onPending }: { action: ActionDescriptor; saved(id: string): void; initial: Record<string, unknown>; changed(): void; onPending(v: boolean): void; onBusy(v: boolean): void }) {
  const fieldsId = useId();
  const { zone } = useWorkbenchTimeZone();
  const { vaultId } = useEngine();
  const target = action.selectors.find((s) => s.selectorId === action.targetSelectorId)!;
  const [selected, setSelected] = useState(target.kind === "vault" ? vaultId : "");
  const [values, setValues] = useState<Record<string, unknown>>({ "trigger.kind": action.triggers[0], ...initial });
  const [intent, setIntent] = useState<PlanDraft["intent"]>("paused");
  const tasks = useCapability<{ id: string; title: string }[]>("tasks.list", {}, { enabled: action.selectors.some((s) => s.kind === "task") });
  const mail = useCapability<{ drafts: { draftId: string; revision: string; subject: string; sender: string; recipientSummary: string }[] }>("mail.drafts.automationChoices", {}, { enabled: target.kind === "mail-draft" });
  const spaces = useCapability<{ id: string; name: string }[]>("homecli.workspaces.local.list", {}, { enabled: target.kind === "space" });
  const observe = target.kind === "homecli-observation";
  const sessions = useCapability<{ id: string; name: string }[]>("homecli.sessions.list", {}, { enabled: observe });
  const objects = useCapability<HcObservationOption[]>("homecli.sessions.observationTargets", {}, { enabled: observe });
  const selectionError = tasks.error ?? mail.error ?? spaces.error ?? sessions.error ?? objects.error;
  const chosen = mail.data?.drafts.find((d) => d.draftId === selected);
  const activeFields = action.fields.filter((field) => planFieldApplies(field.path, values["trigger.kind"], values["trigger.frequency"]));
  const data: Record<string, unknown> = { trigger: {}, params: {} };
  for (const field of activeFields) {
    const value = chosen && field.path === "params.draftId" ? chosen.draftId : chosen && field.path === "params.confirmedRevision" ? chosen.revision : values[field.path];
    if (value === undefined || value === "") continue;
    let current = data;
    const path = field.path.split(".");
    for (const key of path.slice(0, -1)) {
      current[key] ??= {};
      current = current[key] as Record<string, unknown>;
    }
    current[path.at(-1)!] = value;
  }
  const draft = PlanDraftSchema.safeParse({ ...data, actionId: action.actionId, target: { kind: target.kind, id: selected }, intent });
  const change = (f: PlanFieldView, value: unknown) => setValues((prev) => ({ ...prev, [f.path]: value }));
  const choices =
    target.kind === "task"
      ? (tasks.data?.map((task) => ({ id: task.id, label: task.title })) ?? [])
      : target.kind === "mail-draft"
        ? (mail.data?.drafts.map((d) => ({ id: d.draftId, label: d.subject || "未填写主题" })) ?? [])
        : target.kind === "space"
          ? (spaces.data?.map((s) => ({ id: s.id, label: s.name })) ?? [])
          : observe
            ? [
                ...(sessions.data ?? []).map((s) => ({ id: s.id, label: s.name })),
                ...(objects.data ?? []).map(({ target: t, title }) => ({ id: JSON.stringify([t.kind, t.id, t.coreId, t.machineId, ...("processGeneration" in t ? [t.processGeneration] : [])]), label: title })),
              ]
            : null;
  function renderField(f: PlanFieldView) {
    if (target.kind === "mail-draft" && ["params.draftId", "params.confirmedRevision"].includes(f.path)) return null;
    if (f.kind === "object" && action.selectors.some((s) => s.selectorId === f.selectorId && s.kind === "task")) {
      return (
        <label key={f.path}>
          <span id={fieldsId + f.path}>{f.label}</span>
          <Select aria-labelledby={fieldsId + f.path} value={(values[f.path] as { id: string } | undefined)?.id ?? ""} onChange={(e) => change(f, { kind: "task", id: e.currentTarget.value })}>
            <option value="">请选择任务</option>
            {tasks.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </Select>
        </label>
      );
    }
    return <PlanFieldInput key={f.path} field={f} value={values[f.path]} disabled={false} change={(v) => change(f, v)} />;
  }
  const scheduleFields = activeFields.filter((field) => field.path.startsWith("trigger."));
  const actionFields = activeFields.filter((field) => field.path.startsWith("params."));
  const mainFields = actionFields.filter((field) => field.required);
  const options = actionFields.filter((field) => !field.required);
  return (
    <div className="hu-form-columns" onChange={changed}>
      <div className="hu-form-grid">
        <div className="hu-form-primary">
          <label>
            <span id={fieldsId + "-target"}>{target.label}</span>
            {choices ? (
              <Select aria-labelledby={fieldsId + "-target"} value={selected} onChange={(e) => setSelected(e.currentTarget.value)}>
                <option value="">请选择</option>
                {choices.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            ) : (
              <input value={selected} readOnly={target.kind === "vault"} onChange={(e) => setSelected(e.currentTarget.value)} />
            )}
          </label>
          {selectionError ? <p role="alert">{selectionError.message}</p> : null}
          {chosen && (
            <p>
              已保存版本 {chosen.revision} · {chosen.sender} · {chosen.recipientSummary}
            </p>
          )}
          {mainFields.map(renderField)}
          <label>
            <span id={fieldsId + "-intent"}>保存后</span>
            <Select aria-labelledby={fieldsId + "-intent"} value={intent} onChange={(e) => setIntent(e.currentTarget.value === "enabled" ? "enabled" : "paused")}>
              <option value="paused">先暂停</option>
              <option value="enabled">启用</option>
            </Select>
          </label>
          {options.length > 0 && (
            <details className="hu-form-advanced">
              <summary>更多动作选项</summary>
              {options.map(renderField)}
            </details>
          )}
        </div>
        <div className="hu-form-aside">
          {scheduleFields.map(renderField)}
          {zone && values["trigger.kind"] === "cron" && typeof values["trigger.expression"] === "string" && values["trigger.expression"] && <p>{describeCron(values["trigger.expression"], zone)}</p>}
          <PlanPreviewSave
            reasonLabel={(reason) => t.reasons[reason as keyof typeof t.reasons] ?? reason}
            onPending={onPending}
            onBusy={onBusy}
            scope={"centre:" + action.actionId}
            draft={draft.success ? draft.data : null}
            writable={action.userCreationAllowed}
            saved={saved}
          />
        </div>
      </div>
    </div>
  );
}
