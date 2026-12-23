import {
  DOMAIN_AUTOMATION_ACTIONS,
  errors,
  type ActionDefinition,
  type ActivityObservationRegistration,
  type AutomationExecutionReceipt,
  type ScopedAutomationHandlers,
} from "@huhu/contracts";
import type { HuhuApi } from "@huhu/kernel";
import type { PlanDatabase } from "./plan-database.js";
import type { ReminderDeliveries } from "./reminder-deliveries.js";
import { z } from "zod";

const settings = z.strictObject({
  title: z.string().trim().min(1).max(200),
  condition: z
    .enum(["change", "open", "running", "waiting_input", "completed", "succeeded", "failed", "not_started"])
    .default("change"),
  seconds: z.int().positive().max(86400).default(1),
  stopAtTerminal: z.boolean().default(true),
  repeat: z.boolean().default(false),
  effect: z.enum(["notification", "task", "both", "comment"]).default("notification"),
});
const skip = { kind: "skip" } as const;
const field = { required: false, nullable: false };
const labels = {
  open: "待推进",
  running: "运行中",
  waiting_input: "等待输入",
  completed: "已完成",
  succeeded: "执行成功",
  failed: "执行失败",
  not_started: "未启动",
  unknown: "未知",
};
type Sample = {
  lastKnown: keyof typeof labels;
  status: keyof typeof labels;
  since: number | null;
  alerted: boolean;
  notify: boolean;
};
type Observed = { sample: Sample; target: { kind: string; id: string }; operationRef: string };
function unchanged({ sample, target, operationRef }: Observed): AutomationExecutionReceipt {
  return {
    state: "completed",
    outcome: "no-change",
    operationRef,
    domainRef: target,
    safeSummary: labels[sample.status],
  };
}

/** The sample and the decision to notify are committed together before any domain write. */
export function provideActivityPlans(api: HuhuApi, db: PlanDatabase, deliveries: ReminderDeliveries) {
  api.provideScoped<ActivityObservationRegistration>("automations.activityPlans", (binding) => {
    const plugin = binding.consumer.pluginId;
    if (binding.consumer.origin !== "builtin" || (plugin !== "homecli" && plugin !== "tasks"))
      throw errors.permissionDenied("登记活动观察");
    return {
      register(host, source) {
        const task = plugin === "tasks";
        const actionId = task ? DOMAIN_AUTOMATION_ACTIONS.taskObserve : DOMAIN_AUTOMATION_ACTIONS.homecliObserve;
        const definition: ActionDefinition = {
          actionId,
          version: "1",
          title: task ? "观察任务活动" : "观察工作区会话或机器",
          description: "按间隔比较活动状态并递送提醒",
          triggers: ["interval"],
          selectors: [{ selectorId: source.kind, kind: source.kind, label: task ? "任务" : "会话或机器" }],
          targetSelectorId: source.kind,
          fields: [
            { ...field, path: "params.title", label: "提醒标题", required: true, kind: "text" },
            {
              ...field,
              path: "params.condition",
              label: "触发条件",
              kind: "enum",
              defaultValue: "change",
              choices: settings.shape.condition
                .unwrap()
                .options.filter((v) => (task ? v !== "not_started" : v !== "open" && v !== "succeeded"))
                .map((value) => ({ value, label: value === "change" ? "状态变化" : labels[value] })),
            },
            {
              ...field,
              path: "params.seconds",
              label: "持续秒数",
              kind: "number",
              min: 1,
              max: 86400,
              defaultValue: 1,
            },
            { ...field, path: "params.stopAtTerminal", label: "结束时停止观察", kind: "boolean", defaultValue: true },
            { ...field, path: "params.repeat", label: "重复提醒", kind: "boolean", defaultValue: false },
            {
              ...field,
              path: "params.effect",
              label: "触发效果",
              kind: "enum",
              defaultValue: "notification",
              choices: settings.shape.effect
                .unwrap()
                .options.filter((v) => task || v !== "comment")
                .map((value) => ({
                  value,
                  label: { notification: "通知", task: "创建任务", both: "通知并创建任务", comment: "追加评论" }[value],
                })),
            },
          ],
          missed: { allowed: [skip], default: skip },
          overlap: "skip",
          redeliver: "idempotent",
          externalUse: "none",
          operations: ["update", "pause", "resume", "runNow", "delete"],
        };
        const recorded = (ref: string) =>
          db.read((sql) => {
            const row = sql
              .prepare("SELECT payload FROM activity_samples WHERE operation_ref=? AND action_id=?")
              .get(ref, actionId);
            return row && (JSON.parse(String(row["payload"])) as Observed);
          });
        const handlers: ScopedAutomationHandlers = {
          preflight: async () => ({ kind: "ready", safeSummary: definition.title }),
          async execute({ target, params }, { occurrence, signal, assertAdmissible }) {
            const input = settings.parse(params);
            let record = recorded(occurrence.operationRef);
            if (!record) {
              const status = await source.read(target.id, input.condition, signal);
              assertAdmissible();
              record = db.write((sql) => {
                const previous = sql
                  .prepare(
                    "SELECT payload FROM activity_samples WHERE plan_id=? AND revision=? ORDER BY sequence DESC LIMIT 1",
                  )
                  .get(occurrence.plan.planId, occurrence.plan.revision);
                const prior: Sample | undefined = previous && JSON.parse(String(previous["payload"])).sample;
                const now = Date.parse(occurrence.actualAt!);
                const changed = prior?.lastKnown !== status;
                const since = changed || prior?.since == null ? now : prior.since;
                const notify =
                  status !== "unknown" &&
                  (input.condition === "change"
                    ? (changed && !!prior && prior.lastKnown !== "unknown") || (input.repeat && !!prior?.alerted)
                    : input.condition === status &&
                      now - since >= input.seconds * 1000 &&
                      (input.repeat || changed || !prior?.alerted));
                const result: Observed = {
                  sample: {
                    status,
                    lastKnown: status === "unknown" ? (prior?.lastKnown ?? status) : status,
                    since: status === "unknown" ? null : since,
                    alerted: status === "unknown" ? !!prior?.alerted : notify || (!changed && !!prior?.alerted),
                    notify,
                  },
                  operationRef: occurrence.operationRef,
                  target,
                };
                sql
                  .prepare(
                    "INSERT INTO activity_samples(plan_id,revision,action_id,operation_ref,payload) VALUES(?,?,?,?,?)",
                  )
                  .run(
                    occurrence.plan.planId,
                    occurrence.plan.revision,
                    actionId,
                    occurrence.operationRef,
                    JSON.stringify(result),
                  );
                if (input.stopAtTerminal && ["completed", "succeeded", "failed"].includes(status)) {
                  sql
                    .prepare(
                      "UPDATE plans SET state='finished', next_at=NULL, next_at_ms=NULL, next_slot_key=NULL WHERE plan_id=? AND revision=?",
                    )
                    .run(occurrence.plan.planId, occurrence.plan.revision);
                }
                return result;
              });
            }
            if (!record.sample.notify) return unchanged(record);
            return deliveries.deliverReminder(
              occurrence,
              input.title + "：" + labels[record.sample.status],
              input.effect,
              assertAdmissible,
              {
                taskId: task ? target.id : undefined,
                observation: {
                  state: "completed",
                  operationRef: occurrence.operationRef,
                  domainRef: target,
                  safeSummary: labels[record.sample.status],
                },
              },
            );
          },
          async inspect(ref) {
            const record = recorded(ref);
            if (!record) return { kind: "confirmed-not-accepted", reason: "activity-not-sampled" };
            if (!record.sample.notify) return { kind: "accepted", effect: unchanged(record) };
            return deliveries.reconcileReminder(ref);
          },
        };
        host.registerAction(definition, {
          ...handlers,
          verifyObject: async (_selector, target) => ((await source.owns(target.id)) ? "allowed" : "not-owned"),
          validatePlan: ({ params }) =>
            settings.safeParse(params).success
              ? []
              : [{ path: "params.title", reason: "invalid", message: "请核对状态观察条件" }],
        });
      },
    };
  });
}
