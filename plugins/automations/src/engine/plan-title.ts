import { DOMAIN_AUTOMATION_ACTIONS, type Plan } from "@huhu/contracts";
import { knowledgePlanTitle } from "../shared/plan-directory.js";

/** Use exactly the same safe display title for live rows and newly journaled
 * occurrences. A former occurrence without a snapshot remains unknown. */
export const planDisplayTitle = (plan: Plan): string =>
  plan.actionId === DOMAIN_AUTOMATION_ACTIONS.knowledge && plan.target.kind === "knowledge-stage"
    ? knowledgePlanTitle(plan.target.id, plan.actionSnapshot.title)
    : plan.actionSnapshot.title;

export const isConsolidationPlan = (plan: Plan): boolean =>
  plan.actionId === DOMAIN_AUTOMATION_ACTIONS.knowledge &&
  plan.target.kind === "knowledge-stage" &&
  plan.target.id === "consolidate";
