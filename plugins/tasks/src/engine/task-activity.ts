import { HuhuError } from "@huhu/contracts";
import { type HuhuApi } from "@huhu/kernel";
import { type TaskDispatch } from "./dispatch.js";
import { type TasksService } from "./service.js";

export function registerTaskActivity(api: HuhuApi, svc: TasksService, dispatch: TaskDispatch, now: () => Date) {
  api.useService<import("@huhu/contracts").ActivityObservationRegistration>(
    "automations.activityPlans",
    (registration) =>
      api.useService<import("@huhu/contracts").AutomationPlanHost>("automations.host", (host) =>
        registration.register(host, {
          kind: "task",
          owns: (id) => {
            try {
              return svc.read(id).id === id;
            } catch (error) {
              if (error instanceof HuhuError && error.code === "NOT_FOUND") return false;
              throw error;
            }
          },
          async read(id, condition, signal) {
            signal.throwIfAborted();
            const fact = await dispatch.activity(svc.read(id));
            if (condition === "change" || condition === "open" || condition === "completed") return fact.status;
            const state = fact.execution.state;
            return state === "none"
              ? "unknown"
              : state === "completed"
                ? "succeeded"
                : state === "waiting-input"
                  ? "waiting_input"
                  : state;
          },
        }),
      ),
  );
  api.provide("taskObservation", {
    comment(taskId: string, id: string, body: string) {
      return svc.addComment(taskId, { id, at: now().toISOString(), source: "system", event: "observation", body });
    },
  });
  api.provide("taskActivity", {
    async readTaskActivity(taskId: string, signal: AbortSignal) {
      signal.throwIfAborted();
      try {
        return dispatch.activity(svc.read(taskId));
      } catch (error) {
        if (error instanceof HuhuError && error.code === "NOT_FOUND") return null;
        throw error;
      }
    },
  });
  api.provide("taskRunAttention", {
    read: (refs) => dispatch.runAttention(refs),
  } satisfies import("@huhu/contracts").TaskRunAttentionQuery);
}
