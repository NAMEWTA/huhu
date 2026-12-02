import { uncertainPlanWriteOutcome } from "@huhu/contracts";
import { CapabilityError } from "@huhu/workbench";

export function uncertainPlanWrite(failure: unknown): boolean {
  return !(failure instanceof CapabilityError) || uncertainPlanWriteOutcome(failure.code, failure.details?.["outcome"]);
}
