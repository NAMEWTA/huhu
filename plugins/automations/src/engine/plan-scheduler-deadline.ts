import { DOMAIN_AUTOMATION_ACTIONS, type AutomationObjectRef } from "@huhu/contracts";
import type { RegisteredAutomationAction } from "./action-registry.js";

export function notesWriter(action: RegisteredAutomationAction | undefined, target?: AutomationObjectRef) {
  if (action?.origin !== "builtin" || action.pluginId !== "notes") return;
  const { actionId } = action.definition;
  if (
    actionId === DOMAIN_AUTOMATION_ACTIONS.wiki ||
    (actionId === DOMAIN_AUTOMATION_ACTIONS.knowledge &&
      target?.kind === "knowledge-stage" &&
      target.id === "consolidate")
  )
    return action.signal;
}

// Timing out stops waiting for a receipt, but Notes may still be finishing a
// durable write. Count actual commands per registration, never unknown journal
// rows. A new Notes lifetime has its own writer and signal.
export class NotesExecutions {
  private readonly pending = new WeakMap<AbortSignal, number>();
  // Only the oldest stage can hold the next turn. Replacing its registration
  // or cancelling the occurrence must not transfer priority to another job.
  readonly yielded = new WeakMap<AbortSignal, string>();

  has(signal: AbortSignal) {
    return this.pending.has(signal);
  }

  track(action: RegisteredAutomationAction, command: Promise<unknown>, target: AutomationObjectRef) {
    const signal = notesWriter(action, target);
    if (!signal) return;
    this.pending.set(signal, (this.pending.get(signal) ?? 0) + 1);
    const release = () => {
      const count = this.pending.get(signal);
      if (count && count > 1) this.pending.set(signal, count - 1);
      else this.pending.delete(signal);
    };
    void command.then(release, release);
  }
}

// Wiki has a 50 s model budget. Consolidation can renew its 45 s work lease
// after staging a batch. Keep both model and lease limits independent from
// the time to deliver the final receipt. No long preflight or inspection.
export function schedulerDeadline(
  overrideMs: number | undefined,
  executing?: RegisteredAutomationAction,
  target?: AutomationObjectRef,
) {
  return AbortSignal.timeout(overrideMs ?? (notesWriter(executing, target) ? 120_000 : 30_000));
}

export function untilAbort<T>(signal: AbortSignal, work: () => T | Promise<T>): Promise<T> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
    void Promise.resolve()
      .then(() => {
        signal.throwIfAborted();
        return work();
      })
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", stop));
  });
}
