import { TZDate } from "@date-fns/tz";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { ChoiceSwitch, IconButton } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import type { AutomationPlanDetail } from "@huhu/workbench/automation-plan-fields";
import { Pencil, Trash2 } from "lucide-react";
import type { Reminder } from "./task-reminder-operations.js";
export type Rule = "once" | "daily" | "weekly";
export type Draft = { original?: Reminder; at: string | null; rule: Rule; zone: string | null };
export const labels = { once: "一次性", daily: "每日", weekly: "每周" };
function ruleOf(plan: Reminder, detail: AutomationPlanDetail | null | undefined): Rule | null {
  if (detail?.revision === plan.revision) {
    const value = (path: string) =>
      detail.policy.fieldValues[path]?.safeValue ??
      detail.policy.fixedFields.find((field) => field.path === path)?.safeValue;
    if (value("trigger.kind") === "once") return "once";
    const frequency = value("trigger.frequency");
    if (frequency === "weekly" || frequency === "daily") return frequency;
  }
  // 目录摘要只用于展示。隐藏排期时禁止将未知规则当成一次性写回。
  return plan.scheduleSummary.startsWith("每周")
    ? "weekly"
    : plan.scheduleSummary.startsWith("每日")
      ? "daily"
      : plan.scheduleSummary.startsWith("一次性")
        ? "once"
        : null;
}
function scheduledAt(plan: Reminder, detail: AutomationPlanDetail | null | undefined, zone: string | null) {
  if (plan.nextAt) return plan.nextAt;
  const fields = detail?.policy.fieldValues;
  const at = fields?.["trigger.at"]?.safeValue;
  if (typeof at === "string") return at;
  const day = fields?.["trigger.startOn"]?.safeValue;
  const time = fields?.["trigger.time"]?.safeValue;
  if (typeof day !== "string" || typeof time !== "string" || !zone) return null;
  const [year, month, date] = day.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new TZDate(year!, month! - 1, date!, hour!, minute!, zone).toISOString();
}

export function ReminderRow({
  plan,
  zone,
  busy,
  can,
  edit,
  remove,
  toggle,
}: {
  plan: Reminder;
  zone: string | null;
  busy: boolean;
  can(op: string): boolean;
  edit(value: Draft): void;
  remove(): void;
  toggle(): void;
}) {
  const detail = useCapability<AutomationPlanDetail | null>(
    "automations.plans.read",
    { planId: plan.planId },
    { enabled: !plan.nextAt && can("read") },
  );
  const projected = can("read") && !detail.error && detail.data?.revision === plan.revision ? detail.data : undefined;
  const at = scheduledAt(plan, projected, zone);
  const enabled = plan.intent === "enabled";
  const state =
    plan.state === "finished" ? "已结束" : plan.state === "blocked" ? "暂不可用" : enabled ? "已启用" : "已暂停";
  const label = at ? formatVaultInstant(at, zone) : plan.scheduleSummary;
  const rule = ruleOf(plan, projected);
  return (
    <div className="tasks-reminder-read" data-plan-id={plan.planId} data-plan-revision={plan.revision}>
      <div>
        <time dateTime={at ?? undefined} title={label}>
          {label}
        </time>
        <small>
          {rule ? labels[rule] : "排期不可见"} · {state}
        </small>
      </div>
      <ChoiceSwitch
        checked={enabled}
        label={"启用提醒 " + label}
        disabled={busy || !can(enabled ? "pause" : "resume") || plan.state === "finished"}
        onChange={toggle}
      />
      <IconButton
        icon={Pencil}
        label="编辑提醒"
        disabled={busy || !can("update") || !rule || !at}
        onClick={() => {
          if (rule) edit({ original: plan, at, rule, zone });
        }}
      />
      <IconButton icon={Trash2} label="删除提醒" disabled={busy || !can("delete")} onClick={remove} />
    </div>
  );
}
