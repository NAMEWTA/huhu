import type { PlanSummary } from "./automation-plan.js";

export function uncertainPlanWriteOutcome(code: string, outcome: unknown): boolean {
  if (outcome === "not-accepted") return false;
  return outcome === "unknown" || ["INTERNAL", "UNAUTHENTICATED", "WRITE_PARTIAL"].includes(code);
}

export const futureReminderTime = (scheduledFor: string | null) => scheduledFor !== null && Date.parse(scheduledFor) > Date.now();

type TaskReminderDraft = { taskId: string; scheduledFor: string; startPaused?: true };
type TaskReminderIntent = TaskReminderDraft & { intentId: string };
type ReminderWriteState = { pending: TaskReminderIntent | null; error: string; busy: boolean };
type Call = <T>(capability: string, input: unknown, options?: { write: true; intentKey: string; idempotencyKey: string }) => Promise<T>;
type CapabilityFailure = Error & { code: string; details?: Record<string, unknown> | undefined };

/** One reminder creation intent, shared by the task detail and the automation center. */
export function createTaskReminderWrite(newIntent: () => string, CapabilityError: abstract new (...args: never[]) => CapabilityFailure) {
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
      const readOnly = Boolean(original && !input.startPaused && !futureReminderTime(input.scheduledFor));
      update({ pending: input, busy: true, error: "" });
      try {
        // An expired enabled intent may already exist. Look it up without risking a late creation.
        const plan = readOnly
          ? await call<PlanSummary | null>("automations.plans.read", { planId: `task-reminder-${input.intentId}`, taskReminderScheduledFor: input.scheduledFor })
          : await call<PlanSummary>("automations.plans.createTaskReminder", input, { write: true, intentKey: input.intentId, idempotencyKey: input.intentId });
        if (!plan) {
          update({ pending: null, error: "原提醒未创建。请选择新的提醒时间。" });
          return null;
        }
        update({ pending: null });
        return plan;
      } catch (failure) {
        if (!readOnly && failure instanceof CapabilityError && !uncertainPlanWriteOutcome(failure.code, failure.details?.["outcome"])) update({ pending: null });
        update({ error: failure instanceof Error ? failure.message : "暂时无法确认提醒是否已保存。" });
        return null;
      } finally {
        update({ busy: false });
      }
    },
  };
}
