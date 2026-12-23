import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { VaultFiles } from "@huhu/vault";
import { TasksService } from "../../tasks/src/engine/service.js";
import { expect, test, vi } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import {
  errors,
  OccurrenceDetailSchema,
  PlanMutationResultSchema,
  type PlanRef,
  type PlanDraft,
  type TaskDto,
} from "@huhu/contracts";

test("registered reminders persist both domain effects and observations compare the same task across occurrences", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-workbench-plans-"));
  let engine = await boot({ create: true, vaultPath: root });
  try {
    async function call<T>(capability: string, input: object = {}) {
      const result = await engine.dispatcher.call(
        "desktop",
        { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
        undefined,
        "fixture-desktop",
      );
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      return result.data as T;
    }
    async function create(
      actionId: string,
      target: PlanDraft["target"],
      params: PlanDraft["params"],
      intent: "enabled" | "paused" = "enabled",
    ) {
      const saved = PlanMutationResultSchema.parse(
        await call("automations.plans.createUser", {
          actionId,
          target,
          params,
          intent,
          trigger: { kind: "interval", every: 24, unit: "hours" },
          intentId: randomUUID(),
        }),
      );
      if (saved.outcome !== "completed") throw new Error(JSON.stringify(saved));
      return saved.plan;
    }
    async function run(plan: PlanRef, state: string) {
      const operation = { planId: plan.planId, expectedRevision: plan.revision, intentId: randomUUID() };
      const admitted = PlanMutationResultSchema.parse(await call("automations.plans.runNow", operation));
      if (admitted.outcome !== "admitted") throw new Error(JSON.stringify(admitted));
      expect(await call("automations.plans.runNow", operation)).toEqual(admitted);
      const detail = async () =>
        OccurrenceDetailSchema.parse(
          await call("automations.plans.readOccurrence", { occurrenceId: admitted.occurrence.occurrenceId }),
        );
      await expect.poll(async () => (await detail()).occurrence.state, { timeout: 18000 }).toBe(state);
      return detail();
    }

    const { plan: started } = await call<{ plan: PlanRef }>("home.focus.update", { action: "start" });
    expect(await call("automations.plans.read", { planId: started.planId })).toMatchObject({
      ...started,
      source: { plugin: "kernel" },
      managementKind: "user",
      actionId: "automations.focus.settle",
    });
    const paused = PlanMutationResultSchema.parse(
      await call("automations.plans.pause", {
        planId: started.planId,
        expectedRevision: started.revision,
        intentId: randomUUID(),
      }),
    );
    if (paused.outcome !== "completed") throw new Error(JSON.stringify(paused));
    expect(await call("home.focus.get")).toMatchObject({
      running: false,
      plan: { planId: started.planId, revision: paused.plan.revision },
    });
    const { plan: resumed } = await call<{ plan: PlanRef }>("home.focus.update", { action: "start" });
    let interrupted = false;
    const write = VaultFiles.prototype.write;
    const checkpoint = vi.spyOn(VaultFiles.prototype, "write").mockImplementation(function (
      this: VaultFiles,
      name,
      bytes,
      options,
    ) {
      if (
        name.startsWith("automations/reminder-deliveries/") &&
        JSON.parse(Buffer.from(bytes).toString()).focusSettled
      ) {
        interrupted = true;
        throw new Error("结算后、通知前中断");
      }
      return write.call(this, name, bytes, options);
    });
    const reschedule = PlanMutationResultSchema.parse(
      await call("automations.plans.update", {
        planId: started.planId,
        expectedRevision: resumed.revision,
        intentId: randomUUID(),
        patch: { "trigger.at": new Date(Date.now() + 2000).toISOString() },
      }),
    );
    if (reschedule.outcome !== "completed") throw new Error(JSON.stringify(reschedule));
    await expect
      .poll(() => call("home.focus.get"), { timeout: 10000 })
      .toMatchObject({ running: false, completedToday: 1 });
    await expect.poll(() => interrupted).toBe(true);
    expect(await call("notifications.list")).toHaveLength(0);
    await engine.shutdown();
    checkpoint.mockRestore();
    engine = await boot({ vaultPath: root });
    await expect.poll(() => call("notifications.list"), { timeout: 15000 }).toHaveLength(1);
    expect(await call("home.focus.get")).toMatchObject({ completedToday: 1 });
    const focusHistory = await call<{ occurrences: { occurrenceId: string }[] }>("automations.plans.history", {
      planId: started.planId,
      limit: 5,
    });
    expect(focusHistory.occurrences).toHaveLength(1);
    const focusReceipt = async () =>
      OccurrenceDetailSchema.parse(
        await call("automations.plans.readOccurrence", { occurrenceId: focusHistory.occurrences[0]!.occurrenceId }),
      );
    await expect.poll(async () => (await focusReceipt()).occurrence.state).toBe("completed");
    expect((await focusReceipt()).effects.map((entry) => entry.domainRef?.kind).sort()).toEqual([
      "focus-session",
      "notification",
    ]);
    const plan = await create(
      "automations.reminder.notify",
      { kind: "vault", id: engine.vault.id },
      { text: "交付检查", mode: "both" },
      "paused",
    );
    const createTask = vi
      .spyOn(TasksService.prototype, "createFromRule")
      .mockRejectedValueOnce(new Error("任务写入中断"));
    const delivered = await run(plan, "completed").finally(() => createTask.mockRestore());
    expect(await call("automations.plans.read", { planId: plan.planId })).toMatchObject({
      planId: plan.planId,
      revision: plan.revision,
      intent: "paused",
    });
    expect(delivered.effects.map((e) => [e.state, e.domainRef?.kind]).sort()).toEqual([
      ["completed", "notification"],
      ["completed", "task"],
    ]);
    const tasks = await call<TaskDto[]>("tasks.list");
    expect(tasks).toHaveLength(1);
    const task = tasks[0]!;
    expect(task.origin).toMatchObject({ ruleId: plan.planId, activationId: delivered.occurrence.occurrenceId });
    expect(delivered.effects).toContainEqual(expect.objectContaining({ domainRef: { kind: "task", id: task.id } }));
    const unavailable = vi
      .spyOn(TasksService.prototype, "createFromRule")
      .mockRejectedValueOnce(errors.notFound("原任务"));
    const failed = await run(plan, "completed").finally(() => unavailable.mockRestore());
    const failedTask = failed.effects.find((effect) => effect.domainRef?.kind === "task")!;
    expect(failedTask.state).toBe("failed");
    const retry = { occurrenceId: failed.occurrence.occurrenceId, planId: plan.planId, effectId: failedTask.effectId };
    const recovered = OccurrenceDetailSchema.parse(await call("automations.plans.recoverEffect", retry));
    expect(recovered.effects.map((effect) => effect.state)).toEqual(["completed", "completed"]);
    expect(await call("automations.plans.recoverEffect", retry)).toEqual(recovered);
    expect(await call("tasks.list")).toHaveLength(2);
    const observe = await create(
      "tasks.observe.activity",
      { kind: "task", id: task.id },
      { title: "活动", stopAtTerminal: false, effect: "notification" },
    );
    await run(observe, "no-change");
    await call("tasks.setStatus", { id: task.id, expectedVersion: task.version, status: "completed" });
    const change = await run(observe, "completed");
    expect(change.effects.map((effect) => effect.domainRef?.kind).sort()).toEqual(["notification", "task"]);
    await run(observe, "no-change");
    expect(await call("notifications.list")).toHaveLength(4);

    const original = await call<TaskDto>("tasks.create", { title: "本周核对" });
    const firstTaskRef = { kind: "task", id: original.id };
    const linked = await create(
      "automations.reminder.notify",
      { kind: "vault", id: engine.vault.id },
      { text: "定期核对", task: firstTaskRef },
      "paused",
    );
    const taskReminders = (id: string) =>
      call<{ plans: PlanRef[] }>("automations.plans.list", { reminderTaskId: id, limit: 10 });
    expect((await taskReminders(original.id)).plans.map(({ planId }) => planId)).toEqual([linked.planId]);
    const other = await call<TaskDto>("tasks.create", { title: "接手提醒" });
    const moved = PlanMutationResultSchema.parse(
      await call("automations.plans.update", {
        planId: linked.planId,
        expectedRevision: linked.revision,
        intentId: randomUUID(),
        patch: { "params.task": { kind: "task", id: other.id } },
      }),
    );
    if (moved.outcome !== "completed") throw new Error(JSON.stringify(moved));
    expect((await taskReminders(original.id)).plans).toEqual([]);
    expect((await taskReminders(other.id)).plans).toMatchObject([
      { planId: linked.planId, revision: moved.plan.revision },
    ]);
  } finally {
    vi.restoreAllMocks();
    await engine.shutdown();
    rmSync(root, { recursive: true, force: true });
  }
}, 45000);
