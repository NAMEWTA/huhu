import {
  errors,
  isWorkbenchCaller,
  PlanOccurrenceLinkSchema,
  OccurrenceDetailSchema,
  PlanRefSchema,
} from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { ScheduleGateView, type ScheduleGate } from "./schedule-gate.js";
import type { PlanDatabase } from "./plan-database.js";
import type { ReminderDeliveries } from "./reminder-deliveries.js";

const identifier = PlanRefSchema.shape.planId;
const workbench = { plugin: "automations", exposable: false, defaultExposed: false } as const;
export const planDescriptors = {
  automationState: defineCapabilityDescriptor({
    ...workbench,
    name: "automations.plans.automationState",
    scope: "read",
    input: z.strictObject({}),
    output: ScheduleGateView,
    title: "查看自动运行状态",
    description: "读取当前 Vault 的自动运行开关与修订。",
    risk: "normal",
  }),
  setAutomationState: defineCapabilityDescriptor({
    ...workbench,
    name: "automations.plans.setAutomationState",
    scope: "write",
    idempotency: "durable",
    input: z.strictObject({ paused: z.boolean(), expectedRevision: identifier }),
    output: ScheduleGateView,
    title: "暂停或恢复自动运行",
    description: "更新当前 Vault 的自动触发开关。",
    risk: "high",
  }),
  recoverEffect: defineCapabilityDescriptor({
    ...workbench,
    name: "automations.plans.recoverEffect",
    scope: "write",
    input: PlanOccurrenceLinkSchema.extend({ effectId: identifier }),
    output: OccurrenceDetailSchema,
    title: "核实或重试原效果",
    description: "按原发生和效果身份处理一项可恢复的效果。",
    risk: "high",
  }),
} as const;

type CatalogueDeps = {
  reminders: ReminderDeliveries | undefined;
  database: PlanDatabase;
  canRecover(id: string): boolean;
  gate: ScheduleGate;
  scheduleChanged(): void;
};

export function registerPlanCatalogue(api: HuhuApi, deps: CatalogueDeps): void {
  api.defineCapability(
    bindCapability(planDescriptors.automationState, ({ caller, signal }) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("查看自动运行状态");
      signal.throwIfAborted();
      return deps.gate.view();
    }),
  );
  api.defineCapability(
    bindCapability(planDescriptors.setAutomationState, ({ caller, signal }, { paused, expectedRevision }) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("修改自动运行状态");
      return deps.gate.serialize(async () => {
        const before = deps.gate.view().revision;
        const state = await deps.gate.set(paused, expectedRevision, signal);
        if (before !== state.revision) deps.scheduleChanged();
        return state;
      });
    }),
  );

  api.defineCapability(
    bindCapability(planDescriptors.recoverEffect, ({ caller, signal }, { effectId, ...link }) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("处理工作台发生效果");
      if (!deps.reminders) throw errors.pluginDisabled("automations");
      return deps.reminders.recoverJournalEffect(deps.database, link, effectId, signal, deps.canRecover);
    }),
  );
}
