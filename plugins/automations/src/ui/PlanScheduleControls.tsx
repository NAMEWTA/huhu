import { SourcePlanFields, type ModuleProps } from "@huhu/workbench";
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
