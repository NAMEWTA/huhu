import type { Context } from "@huhu/cordis";
import type { HuhuApi } from "@huhu/kernel";
import { applyPlanManagement } from "./plan-management.js";
import { PlanScheduler, type PlanSchedulerOptions } from "./plan-scheduler.js";
import type { PlanServiceOptions } from "./plan-service.js";

export interface PlanRuntimeOptions extends Omit<PlanServiceOptions, "canSchedule">, PlanSchedulerOptions {
  autostart?: boolean;
}

/** Install after declaring planManagementDescriptors and reserving the selected consumers' execution rights. */
export function applyPlanRuntime(ctx: Context, api: HuhuApi, options: PlanRuntimeOptions): PlanScheduler {
  let scheduler: PlanScheduler | undefined;
  const plans = applyPlanManagement(
    ctx,
    api,
    { ...options, scheduleState: () => options.gate.view(), canSchedule: (id) => options.actionIds().includes(id) },
    (ref) => scheduler?.wake(ref),
  );
  const runtime = new PlanScheduler(plans, {
    ...options,
    onError: options.onError ?? ((error) => ctx.logger.error(error)),
  });
  scheduler = runtime;
  ctx.effect(() => {
    if (options.autostart !== false) runtime.start();
    return () => runtime.stop();
  });
  return runtime;
}
