import { PlanDraftSchema, type ActionDescriptor, type PlanDraft, type PlanFieldView } from "@huhu/contracts";
import { Button, Dialog, Select } from "@huhu/ui";
import { PlanFieldInput, PlanPreviewSave, useCapability, useEngine } from "@huhu/workbench";
import { useState } from "react";

const triggerKeys: Record<PlanDraft["trigger"]["kind"], string[]> = { once: ["at"], interval: ["every", "unit"], calendar: ["frequency", "time", "startOn", "weekdays", "dayOfMonth"], cron: ["expression"] };

export function NewPlanDialog({ actions, close, saved }: { actions: ActionDescriptor[]; close(): void; saved(id: string): void }) {
  const [id, setId] = useState(actions.find((action) => action.userCreationAllowed)?.actionId ?? "");
  const action = actions.find((item) => item.actionId === id && item.userCreationAllowed);
  return (
    <Dialog open title="新建计划" wide onClose={close}>
      <label>
        动作
        <Select value={id} onChange={(e) => setId(e.currentTarget.value)}>
          {actions
            .filter((item) => item.userCreationAllowed)
            .map((item) => (
              <option key={item.actionId} value={item.actionId}>
                {item.title}
              </option>
            ))}
        </Select>
      </label>
      {action ? <DraftFields key={action.actionId} action={action} saved={saved} /> : <p>当前没有可创建计划的动作。</p>}
    </Dialog>
  );
}

function DraftFields({ action, saved }: { action: ActionDescriptor; saved(id: string): void }) {
  const { vaultId } = useEngine();
  const target = action.selectors.find((s) => s.selectorId === action.targetSelectorId)!;
  const [selected, setSelected] = useState(target.kind === "vault" ? vaultId : "");
  const [values, setValues] = useState<Record<string, unknown>>({ "trigger.kind": action.triggers[0] });
  const [intent, setIntent] = useState<PlanDraft["intent"]>("paused");
  const tasks = useCapability<{ id: string; title: string }[]>("tasks.list", {}, { enabled: action.selectors.some((s) => s.kind === "task") });
  const mail = useCapability<{ drafts: { draftId: string; revision: string; subject: string; sender: string; recipientSummary: string }[] }>("mail.drafts.automationChoices", {}, { enabled: target.kind === "mail-draft" });
  const chosen = mail.data?.drafts.find((d) => d.draftId === selected);
  const kind = values["trigger.kind"] as PlanDraft["trigger"]["kind"];
  const activeFields = action.fields.filter((field) => {
    if (!field.path.startsWith("trigger.") || field.path === "trigger.kind") return true;
    const key = field.path.slice(8);
    return triggerKeys[kind]?.includes(key) && (key !== "weekdays" || values["trigger.frequency"] === "weekly") && (key !== "dayOfMonth" || values["trigger.frequency"] === "monthly");
  });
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
    target.kind === "task" ? (tasks.data?.map((task) => ({ id: task.id, label: task.title })) ?? []) : target.kind === "mail-draft" ? (mail.data?.drafts.map((d) => ({ id: d.draftId, label: d.subject || "未填写主题" })) ?? []) : null;
  return (
    <div className="hu-stack">
      <p>{action.description}</p>
      <label>
        {target.label}
        {choices ? (
          <Select value={selected} onChange={(e) => setSelected(e.currentTarget.value)}>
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
      {tasks.error || mail.error ? <p role="alert">{(tasks.error ?? mail.error)?.message}</p> : null}
      {chosen && (
        <p>
          已保存版本 {chosen.revision} · {chosen.sender} · {chosen.recipientSummary}
        </p>
      )}
      {activeFields.map((f) => {
        if (target.kind === "mail-draft" && ["params.draftId", "params.confirmedRevision"].includes(f.path)) return null;
        if (f.kind === "object" && action.selectors.some((s) => s.selectorId === f.selectorId && s.kind === "task")) {
          return (
            <label key={f.path}>
              {f.label}
              <Select value={(values[f.path] as { id: string } | undefined)?.id ?? ""} onChange={(e) => change(f, { kind: "task", id: e.currentTarget.value })}>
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
      })}
      <label>
        保存后
        <Select value={intent} onChange={(e) => setIntent(e.currentTarget.value === "enabled" ? "enabled" : "paused")}>
          <option value="paused">先暂停</option>
          <option value="enabled">启用</option>
        </Select>
      </label>
      <PlanPreviewSave scope={"centre:" + action.actionId} draft={draft.success ? draft.data : null} writable={action.userCreationAllowed} saved={saved} />
    </div>
  );
}
