import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  AutomationHomeSummarySchema,
  PlanDetailSchema,
  PlanListPageSchema,
  PlanMutationResultSchema,
  TASK_AUTOMATION_ACTIONS,
  type Caller,
  type PlanRef,
} from "@huhu/contracts";
import { expect, test } from "vitest";
import { boot } from "../src/boot.js";

test("AW4/AW6 focus and task sources share the home projection and a Web pause survives reactivation", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-summary-"));
  const engine = await boot({ create: true, vaultPath: root });
  try {
    async function call<T>(capability: string, input: object = {}, caller: Caller = "desktop") {
      const result = await engine.dispatcher.call(
        caller,
        { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
        undefined,
        caller === "desktop" ? "desktop" : "web-key",
      );
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      return result.data as T;
    }
    const summary = async () => AutomationHomeSummarySchema.parse(await call("automations.plans.summary"));
    const read = async (planId: string) => PlanDetailSchema.parse(await call("automations.plans.read", { planId }));
    const focus = await call<{ plan: PlanRef }>("home.focus.update", { action: "start" });
    expect(await read(focus.plan.planId)).toMatchObject({ ...focus.plan, source: { plugin: "kernel" } });
    const task = await call<{ id: string }>("tasks.create", { type: "human", title: "核对摘要" });
    const reminder = PlanMutationResultSchema.parse(
      await call("automations.plans.createUser", {
        actionId: TASK_AUTOMATION_ACTIONS.reminder,
        target: { kind: "task", id: task.id },
        intent: "enabled",
        trigger: { kind: "once", at: new Date(Date.now() + 60000).toISOString() },
        params: {},
        intentId: randomUUID(),
      }),
    );
    if (reminder.outcome !== "completed") throw new Error(JSON.stringify(reminder));
    const list = PlanListPageSchema.parse(await call("automations.plans.list", { limit: 100 }));
    expect(list.nextCursor).toBeNull();
    const eligible = list.plans
      .filter((p) => p.state === "scheduled" && p.nextAt)
      .sort((a, b) => Date.parse(a.nextAt!) - Date.parse(b.nextAt!) || a.planId.localeCompare(b.planId));
    expect(await summary()).toEqual({
      enabled: list.plans.filter((p) => p.intent === "enabled").length,
      blocked: list.plans.filter((p) => p.state === "blocked").length,
      next: eligible[0],
    });
    const state = await call<{ revision: string }>("automations.plans.automationState");
    await call("automations.plans.setAutomationState", { expectedRevision: state.revision, paused: true });
    expect((await summary()).next).toBeNull();
    await call("plugins.setEnabled", { id: "tasks", enabled: false });
    const { planId, revision } = reminder.plan;
    await expect
      .poll(() => read(planId))
      .toMatchObject({
        revision,
        availability: { state: "blocked", sourceReason: "plugin-disabled" },
        policy: { allowedOperations: expect.arrayContaining(["pause"]) },
      });
    const paused = PlanMutationResultSchema.parse(
      await call(
        "automations.plans.pause",
        { planId, expectedRevision: revision, intentId: randomUUID() },
        "web:subscriber",
      ),
    );
    if (paused.outcome !== "completed") throw new Error(JSON.stringify(paused));
    await call("plugins.setEnabled", { id: "tasks", enabled: true });
    await expect
      .poll(() => read(planId))
      .toMatchObject({ revision: paused.plan.revision, intent: "paused", state: "paused", nextAt: null });
  } finally {
    await engine.shutdown();
    rmSync(root, { recursive: true, force: true });
  }
}, 30000);
