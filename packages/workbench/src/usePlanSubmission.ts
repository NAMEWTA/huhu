import { uncertainPlanWriteOutcome, type PlanMutationResultSchema } from "@huhu/contracts";
import type { z } from "zod";
import { useMemo, useState, useSyncExternalStore } from "react";
import { CapabilityError } from "./engine-client/client.js";
import { useEngine, useQueryClient } from "./engine-client/react.js";
import { createPlanIntentId } from "./state/automation-navigation.js";

type Result = z.infer<typeof PlanMutationResultSchema>;
type Request = {
  capability: string;
  input: Record<string, unknown> & { intentId: string };
  // Local review context only. Calendar schedules use the Vault zone on first acceptance.
  calendar?: { zone: string; time: string };
};
type Engine = ReturnType<typeof useEngine>;

type Submission = { original: Request; busy: boolean };
type Slot = { current?: Submission; listeners: Set<() => void> };
const pending = new WeakMap<Engine, Map<string, Slot>>();

// Row, inspector and reminder detail can independently mount the same operation.
// Keep its lock with the intent until settlement, including while nobody is watching.
function submissionStore(engine: Engine, scope: string) {
  function slot() {
    let slots = pending.get(engine);
    if (!slots) {
      slots = new Map();
      pending.set(engine, slots);
    }
    let value = slots.get(scope);
    if (!value) {
      value = { listeners: new Set() };
      slots.set(scope, value);
    }
    return value;
  }
  function release(value: Slot) {
    if (!value.listeners.size && !value.current) pending.get(engine)?.delete(scope);
  }
  return {
    snapshot: () => pending.get(engine)?.get(scope)?.current,
    subscribe(notify: () => void) {
      const value = slot();
      value.listeners.add(notify);
      return () => {
        value.listeners.delete(notify);
        release(value);
      };
    },
    publish(next?: Submission) {
      const value = slot();
      if (next) value.current = next;
      else delete value.current;
      release(value);
      for (const notify of value.listeners) notify();
    },
  };
}

export function usePlanSubmission(scope: string) {
  const engine = useEngine();
  const cache = useQueryClient();
  const store = useMemo(() => submissionStore(engine, scope), [engine, scope]);
  const current = useSyncExternalStore(store.subscribe, store.snapshot);
  const [feedback, setFeedback] = useState<{ store: typeof store; message: string }>();
  async function submit(capability: string, input: Record<string, unknown>, calendar?: Request["calendar"]) {
    const active = store.snapshot();
    // Another mounted control may have claimed or settled this slot since render.
    if (active !== current || active?.busy) return;
    const request = active?.original ?? {
      capability,
      input: { ...input, intentId: createPlanIntentId() },
      ...(calendar && { calendar }),
    };
    store.publish({ original: request, busy: true });
    setFeedback(undefined);
    const setMessage = (message: string) => setFeedback({ store, message });
    let settled = false;
    try {
      const result = await engine.call<Result>(request.capability, request.input, {
        write: true,
        idempotencyKey: request.input.intentId,
      });
      if (result.outcome === "not-accepted") {
        const error = result.error;
        const message =
          error.kind === "field-validation"
            ? error.fields.map((field) => field.message).join("；")
            : mutationErrors[error.kind];
        if (uncertainPlanWriteOutcome(error, !!active)) {
          setMessage(message + "原请求的结果仍待核对。");
          return;
        }
        setMessage(message);
      }
      settled = true;
      if (result.outcome !== "not-accepted" || result.error.kind === "revision-conflict") {
        await cache.invalidateQueries({
          predicate: ({ queryKey }) =>
            queryKey[0] === engine.vaultId &&
            (String(queryKey[1]).startsWith("automations.plans.") || queryKey[1] === "mail.sync.settings"),
        });
      }
      return result;
    } catch (error) {
      if (error instanceof CapabilityError && !uncertainPlanWriteOutcome(error, !!active)) {
        settled = true;
        setMessage(error.message);
      } else setMessage((error instanceof Error ? error.message : "无法确认结果") + "。可核对原请求。");
    } finally {
      store.publish(settled ? undefined : { original: request, busy: false });
    }
  }
  return {
    submit,
    busy: current?.busy ?? false,
    message: feedback?.store === store ? feedback.message : "",
    original: current?.original,
  };
}
const mutationErrors = {
  "revision-conflict": "计划修订已变化，请重新读取并比较后再保存。",
  "intent-conflict": "请求与原意图不同。",
  forbidden: "当前身份没有操作权限。",
  "read-only": "当前资料库只读。",
  invalid: "请检查输入。",
  "not-found": "原计划已不存在。",
  unavailable: "计划来源暂不可用。",
};
