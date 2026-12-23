import type { z } from "zod";
import type { AutomationPlanSummarySchema, PlanMutationResultSchema } from "./automation-plan-model.js";
import { TASK_AUTOMATION_ACTIONS } from "./task-automation.js";
type PlanSummary = z.infer<typeof AutomationPlanSummarySchema>;

export function uncertainPlanWriteOutcome(code: string, outcome: unknown): boolean {
  if (outcome === "not-accepted") return false;
  return outcome === "unknown" || ["INTERNAL", "UNAUTHENTICATED", "WRITE_PARTIAL"].includes(code);
}

export const futureReminderTime = (scheduledFor: string | null) =>
  scheduledFor !== null && Date.parse(scheduledFor) > Date.now();

type TaskReminderDraft = { taskId: string; scheduledFor: string; startPaused?: true };
type TaskReminderIntent = TaskReminderDraft & { intentId: string };
type ReminderWriteState = { pending: TaskReminderIntent | null; error: string; busy: boolean };
type Call = <T>(capability: string, input: unknown, options?: { write: true; idempotencyKey: string }) => Promise<T>;
type CapabilityFailure = Error & { code: string; details?: Record<string, unknown> | undefined };

/** One reminder creation intent, shared by the task detail and the automation center. */
export function createTaskReminderWrite(
  newIntent: () => string,
  CapabilityError: abstract new (...args: never[]) => CapabilityFailure,
) {
  let state: ReminderWriteState = { pending: null, error: "", busy: false };
  const listeners = new Set<() => void>();
  const update = (patch: Partial<ReminderWriteState>) => {
    state = { ...state, ...patch };
    for (const notify of listeners) notify();
  };

  return {
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    snapshot: () => state,
    clearError: () => update({ error: "" }),
    async save(call: Call, draft: TaskReminderDraft | null): Promise<PlanSummary | null> {
      if (state.busy) return null;
      const original = state.pending;
      if (!original && draft && !futureReminderTime(draft.scheduledFor)) {
        update({ error: "请选择未来时刻。" });
        return null;
      }
      const input = original ?? (draft && { ...draft, intentId: newIntent() });
      if (!input) return null;
      update({ pending: input, busy: true, error: "" });
      try {
        const result = await call<z.infer<typeof PlanMutationResultSchema>>(
          "automations.plans.createUser",
          {
            actionId: TASK_AUTOMATION_ACTIONS.reminder,
            target: { kind: "task", id: input.taskId },
            trigger: { kind: "once", at: input.scheduledFor },
            params: {},
            intent: input.startPaused ? "paused" : "enabled",
            intentId: input.intentId,
          },
          { write: true, idempotencyKey: input.intentId },
        );
        if (result.outcome !== "completed") {
          const error = result.outcome === "not-accepted" ? result.error : null;
          update({
            pending: null,
            error:
              error?.kind === "field-validation"
                ? error.fields.map((f) => f.message).join("；")
                : "原提醒未创建，请检查任务、时间和权限。",
          });
          return null;
        }
        update({ pending: null });
        return result.plan;
      } catch (failure) {
        if (
          failure instanceof CapabilityError &&
          !uncertainPlanWriteOutcome(failure.code, failure.details?.["outcome"])
        )
          update({ pending: null });
        update({ error: failure instanceof Error ? failure.message : "暂时无法确认提醒是否已保存。" });
        return null;
      } finally {
        update({ busy: false });
      }
    },
  };
}
