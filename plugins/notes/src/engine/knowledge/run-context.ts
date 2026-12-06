import type { PlanRef, PlanParams } from "@huhu/contracts";

export type KnowledgeRunContext = PlanRef & {
  occurrenceId: string;
  manualInput?: PlanParams[string];
  signal: AbortSignal;
  isCurrent(): boolean;
  wake(delayMs: number): void;
};
export type KnowledgeRunOutcome = "skipped" | "failed";
