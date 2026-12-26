import { type PlanMutationResultSchema } from "@huhu/contracts";
import type { useWorkbenchFeedback } from "@huhu/ui";
import { createPlanIntentId, useEngine, useQueryClient } from "@huhu/workbench";
import type { z } from "zod";
import { operationSuccess } from "./plan-directory-model.js";

type Completed = Extract<z.infer<typeof PlanMutationResultSchema>, { outcome: "completed" }>;
export function usePlanUndo(feedback: ReturnType<typeof useWorkbenchFeedback>) {
  const engine = useEngine();
  const cache = useQueryClient();
  return (operation: "pause" | "resume", receipt: Completed["plan"]) => {
    const next = operation === "pause" ? "resume" : "pause";
    const message = operationSuccess[operation];
    const intentId = createPlanIntentId();
    let used = false;
    feedback(message, "success", {
      duration: 5000,
      action: { label: "撤销", onClick: () => void undo() },
    });
    async function undo() {
      if (used) return;
      used = true;
      try {
        const inverse = await engine.call<z.infer<typeof PlanMutationResultSchema>>(
          "automations.plans." + next,
          {
            planId: receipt.planId,
            expectedRevision: receipt.revision,
            intentId,
          },
          { write: true, idempotencyKey: intentId },
        );
        if (
          inverse.outcome === "completed" &&
          inverse.plan.planId === receipt.planId &&
          inverse.plan.intent === (next === "pause" ? "paused" : "enabled")
        )
          feedback("已撤销，" + operationSuccess[next]);
        else feedback("撤销未完成，请重新查看计划", "error");
      } catch {
        feedback("无法确认撤销结果，请重新查看计划", "error");
      } finally {
        await cache.invalidateQueries({
          predicate: ({ queryKey }) =>
            queryKey[0] === engine.vaultId && String(queryKey[1]).startsWith("automations.plans."),
        });
      }
    }
  };
}
