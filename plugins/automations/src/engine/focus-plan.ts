import {
  AUTOMATIONS_HOST_SERVICE,
  DOMAIN_AUTOMATION_ACTIONS,
  errors,
  type ActionDefinition,
  type AutomationPlanHost,
  type Plan,
  type PlanOperation,
  type PlanWrite,
} from "@huhu/contracts";
import type { FocusDeadline, FocusDeadlinePort, HuhuApi } from "@huhu/kernel";
import { describeAction } from "./policy.js";
import { getPlan, insertPlan, replacePlan, type PlanRecord } from "./plan-records.js";
import type { PlanService } from "./plan-service.js";
import type { ReminderDeliveries } from "./reminder-deliveries.js";

// A single deadline settles even if the workbench was offline beyond its end.
const overdue = { kind: "latest-within-grace", graceMinutes: Math.ceil(8.64e15 / 60000) } as const;
const definition: ActionDefinition = {
  actionId: DOMAIN_AUTOMATION_ACTIONS.focus,
  version: "1",
  title: "专注计时",
  description: "结算当前专注时段并发送完成通知",
  triggers: ["once"],
  targetSelectorId: "focus-session",
  selectors: [{ selectorId: "focus-session", kind: "focus-session", label: "专注时段" }],
  fields: [],
  missed: { allowed: [overdue], default: overdue },
  overlap: "skip",
  redeliver: "idempotent",
  userCreation: false,
  externalUse: "none",
  operations: ["pause", "resume", "update", "delete"],
};

export function isFocusPlan(plan: Plan): boolean {
  return (
    plan.managementKind === "user" &&
    plan.createdVia === "source" &&
    plan.actionId === definition.actionId &&
    plan.source.plugin === "kernel" &&
    plan.source.object.kind === "focus-session" &&
    plan.source.object.id === plan.planId &&
    plan.target.kind === "focus-session" &&
    plan.target.id === plan.planId
  );
}

function record(deadline: FocusDeadline, instance: string, vaultId: string): PlanRecord {
  const { planId, revision, createdAt, updatedAt, scheduledFor, state } = deadline;
  const target = { kind: "focus-session", id: planId };
  const nextAt = state === "enabled" ? scheduledFor : null;
  return {
    state:
      state === "deleted" ? "retired" : state === "paused" ? "paused" : state === "enabled" ? "scheduled" : "finished",
    nextAt,
    slotKey: nextAt,
    suspended: false,
    scheduleZone: null,
    plan: {
      managementKind: "user",
      actionId: definition.actionId,
      planId,
      revision,
      createdAt,
      updatedAt,
      retiredAt: state === "deleted" ? updatedAt : null,
      createdVia: "source",
      createdBy: [instance, "desktop", "desktop"],
      source: { plugin: "kernel", object: target },
      owner: { scope: "vault", vaultId },
      target,
      trigger: { kind: "once", at: scheduledFor },
      params: {},
      intent: state === "paused" ? "paused" : "enabled",
      actionSnapshot: describeAction(definition, "automations"),
    },
  };
}

export function changeFocus(
  home: FocusDeadlinePort,
  plan: Plan,
  operation: PlanOperation,
  intentId: string,
): PlanRecord {
  const base = { planId: plan.planId, expectedRevision: plan.revision, intentId };
  let write: PlanWrite;
  if (operation === "delete") write = { ...base, change: "delete" };
  else if (operation === "pause" || operation === "resume")
    write = { ...base, change: "set-intent", intent: operation === "pause" ? "paused" : "enabled" };
  else if (operation === "update" && plan.managementKind === "user" && plan.trigger.kind === "once")
    write = { ...base, change: "reschedule", trigger: { kind: "once", scheduledFor: plan.trigger.at } };
  else throw errors.invalidInput("不支持的专注操作");
  return record(home.change(write), plan.createdBy[0], plan.owner.vaultId);
}

export function registerFocus(
  api: HuhuApi,
  home: FocusDeadlinePort,
  plans: PlanService,
  deliveries: ReminderDeliveries,
  onError: (error: unknown) => void,
) {
  const sync = (current = home.current()) => {
    if (!current || plans.database.readOnly) return;
    const next = record(current, plans.executionScope().instance, api.vault.vaultId);
    plans.database.write((db) => {
      const prior = getPlan(db, current.planId);
      if (!prior) insertPlan(db, next);
      else if (prior.plan.revision !== current.revision || (next.state === "finished" && prior.state !== "finished"))
        replacePlan(db, prior.plan.revision, next);
    });
  };
  api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, (host) => {
    host.registerAction(definition, {
      verifyObject: (_selector, target) => (home.current()?.planId === target.id ? "allowed" : "not-owned"),
      preflight: async () => ({ kind: "ready", safeSummary: "结算专注时段" }),
      async execute(_input, { occurrence, assertAdmissible }) {
        return deliveries.deliverReminder(occurrence, "专注完成", "notification", assertAdmissible, {
          source: "focus-deadline",
        });
      },
      inspect: async (ref) => deliveries.reconcileReminder(ref),
    });
    sync();
  });
  api.events.subscribe((event) => {
    if (event.type !== "entity.changed" || !("kind" in event.payload) || event.payload.kind !== "home-focus") return;
    const current = home.current();
    // The HomeStore also publishes synchronously inside a centre mutation's SQL transaction.
    if (current)
      queueMicrotask(() => {
        try {
          sync(current);
        } catch (error) {
          onError(error);
        }
      });
  });
}
