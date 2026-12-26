import { type ModuleProps } from "@huhu/workbench";
import { SourcePlanFields } from "@huhu/workbench/automation-plan-fields";
export { createPlanIntentId as planIntentId } from "@huhu/workbench";

export function PlanScheduleControls({
  plan,
  writable,
  changed,
}: {
  plan: { planId: string };
  writable: boolean;
  changed(): Promise<unknown>;
  registerLeaveGuard?: ModuleProps["registerLeaveGuard"];
}) {
  return <SourcePlanFields planId={plan.planId} writable={writable} changed={changed} />;
}
