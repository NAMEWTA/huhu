import { type PlanMutationResultSchema } from "@huhu/contracts";
import { dismissWorkbenchFeedback, useWorkbenchFeedback } from "@huhu/ui";
import { useLayoutEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { createPlanIntentId, useEngine, useQueryClient } from "@huhu/workbench";
import type { AutomationPlanDetail } from "@huhu/workbench/automation-plan-fields";
import type { z } from "zod";
import { operationSuccess } from "./plan-directory-model.js";

type Completed = Extract<z.infer<typeof PlanMutationResultSchema>, { outcome: "completed" }>;
export type InlineUndo = { revision: string; inverse: "pause" | "resume"; run(): void };
export type PlanActions = ReturnType<typeof usePlanActions>;

// Keep pending feedback with the directory, even when a filter removes the changed row.
export function usePlanActions() {
  const engine = useEngine();
  const cache = useQueryClient();
  const show = useWorkbenchFeedback(`automations:${engine.vaultId}`);
  const session = useRef<{ engine: typeof engine; controller: AbortController } | null>(null);
  useLayoutEffect(() => {
    const controller = new AbortController();
    session.current = { engine, controller };
    return () => {
      session.current = null;
      controller.abort();
    };
  }, [engine]);
  function feedback(...args: Parameters<typeof show>) {
    if (session.current?.engine === engine) return show(...args);
  }
  async function offerUndo(
    operation: "pause" | "resume",
    receipt: Completed["plan"],
    inline?: Dispatch<SetStateAction<InlineUndo | null>>,
  ) {
    const owner = session.current;
    if (owner?.engine !== engine) return;
    const { signal } = owner.controller;
    const next = operation === "pause" ? "resume" : "pause";
    const message = operationSuccess[operation];
    // A write receipt is a summary. The permission to pause does not grant permission to resume.
    let current: AutomationPlanDetail | null;
    try {
      current = await engine.call<AutomationPlanDetail | null>(
        "automations.plans.read",
        { planId: receipt.planId },
        { signal },
      );
    } catch {
      if (!signal.aborted) feedback(message + "，无法核对撤销权限，请重新查看计划", "info");
      return;
    }
    if (signal.aborted) return;
    if (
      !current ||
      current.planId !== receipt.planId ||
      current.revision !== receipt.revision ||
      current.intent !== receipt.intent
    ) {
      feedback("计划已变化，请重新查看计划", "info");
      return;
    }
    if (!current.policy.allowedOperations.includes(next)) {
      feedback(message);
      return;
    }
    const intentId = createPlanIntentId();
    let used = false;
    // Native modal dialogs make the outer toaster inert. Both controls use its one lifetime.
    const action: InlineUndo = { revision: receipt.revision, inverse: next, run: () => void undo() };
    const id = feedback(message, "success", {
      duration: 5000,
      action: { label: "撤销", onClick: action.run },
      onDismiss: finish,
      onAutoClose: finish,
    });
    inline?.(action);
    function finish() {
      used = true;
      inline?.((current) => (current === action ? null : current));
    }
    async function undo() {
      if (used || signal.aborted) return;
      finish();
      if (id !== undefined) dismissWorkbenchFeedback(id);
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
        if (signal.aborted) return;
        if (
          inverse.outcome === "completed" &&
          inverse.plan.planId === receipt.planId &&
          inverse.plan.revision !== receipt.revision &&
          inverse.plan.intent === (next === "pause" ? "paused" : "enabled")
        )
          feedback("已撤销，" + operationSuccess[next]);
        else feedback("撤销未完成，请重新查看计划", "error");
      } catch {
        if (!signal.aborted) feedback("无法确认撤销结果，请重新查看计划", "error");
      } finally {
        if (!signal.aborted)
          await cache.invalidateQueries({
            predicate: ({ queryKey }) =>
              queryKey[0] === engine.vaultId && String(queryKey[1]).startsWith("automations.plans."),
          });
      }
    }
  }
  return { feedback, offerUndo };
}
