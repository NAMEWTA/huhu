import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import {
  TASK_AUTOMATION_ACTIONS,
  type Occurrence,
  type PlanRef,
  type TaskDto,
} from "../../../packages/contracts/src/index.js";
import type { PlanDetailSchema, PlanMutationResultSchema } from "../../../packages/contracts/src/automation-plan.js";
import type { z } from "zod";
import { call } from "../knowledge/session-slow-bridge.js";

export async function exerciseTaskReminderLifecycle(
  page: Page,
  toggle: (enabled: boolean) => Promise<void>,
  beforeDisable?: () => Promise<void>,
) {
  type Mutation = z.infer<typeof PlanMutationResultSchema>;
  type Notification = {
    id: string;
    module: string;
    title: string;
    occurrence?: { planId: string; occurrenceId: string };
  };
  const task = await call<TaskDto>(page, "tasks.create", { title: "启停计数任务", type: "human" });
  const target = { kind: "task", id: task.id };
  const saved = (result: Mutation) => {
    if (result.outcome !== "completed") throw new Error(JSON.stringify(result));
    return result.plan;
  };
  const create = async (at: string, intent: "enabled" | "paused") =>
    saved(
      await call<Mutation>(page, "automations.plans.createUser", {
        actionId: TASK_AUTOMATION_ACTIONS.reminder,
        target,
        trigger: { kind: "once", at },
        params: {},
        intent,
        intentId: randomUUID(),
      }),
    );
  const reschedule = async (plan: PlanRef, at: string) =>
    saved(
      await call<Mutation>(page, "automations.plans.update", {
        planId: plan.planId,
        expectedRevision: plan.revision,
        patch: { "trigger.at": at },
        intentId: randomUUID(),
      }),
    );
  const read = (plan: PlanRef) =>
    call<z.infer<typeof PlanDetailSchema>>(page, "automations.plans.read", { planId: plan.planId });
  const history = async (plan: PlanRef) =>
    (await call<{ occurrences: Occurrence[] }>(page, "automations.plans.history", { planId: plan.planId, limit: 10 }))
      .occurrences;
  const deliveries = async (plan: PlanRef) =>
    (await call<Notification[]>(page, "notifications.list", { module: "tasks" })).filter(
      (notice) => notice.occurrence?.planId === plan.planId,
    );
  const due = (after = 4_000) => new Date(Date.now() + after).toISOString();
  const scanPlans = async () =>
    (
      await call<{ plans: PlanRef[] }>(page, "automations.plans.list", {
        sourcePlugin: "tasks",
        managementKind: "builtin",
        actionId: TASK_AUTOMATION_ACTIONS.scan,
        limit: 10,
      })
    ).plans.map(({ planId }) => planId);
  const initialScanPlans = await scanPlans();
  expect(initialScanPlans).toHaveLength(1);

  const firstAt = due();
  const plan = await create(firstAt, "enabled");
  async function expectDeliveries(plan: PlanRef, times: string[]) {
    await expect
      .poll(() => history(plan), { timeout: 20_000 })
      .toMatchObject(
        times.map((scheduledFor) => ({
          timing: { trigger: "scheduled", scheduledFor },
          state: "completed",
          operationRef: expect.any(String),
        })),
      );
    const occurrences = await history(plan);
    expect(new Set(occurrences.map(({ operationRef }) => operationRef)).size).toBe(times.length);
    await expect
      .poll(async () => (await deliveries(plan)).map((item) => item.occurrence?.occurrenceId).sort())
      .toEqual(occurrences.map(({ occurrenceId }) => occurrenceId).sort());
    expect((await deliveries(plan)).every(({ title }) => title === "任务提醒：启停计数任务")).toBe(true);
  }
  await expectDeliveries(plan, [firstAt]);
  await beforeDisable?.();

  const elapsedAt = due(12_000);
  const upcoming = await reschedule(plan, elapsedAt);
  const paused = await create(elapsedAt, "paused");
  const before = await read(upcoming);
  const historyBefore = await history(plan);
  const deliveriesBefore = await deliveries(plan);
  await toggle(false);
  expect(await read(upcoming)).toMatchObject({
    planId: plan.planId,
    revision: upcoming.revision,
    state: "blocked",
    intent: "enabled",
    availability: { state: "blocked", reason: "plugin-disabled" },
    nextAt: null,
    target,
    policy: {
      fixedFields: expect.arrayContaining([expect.objectContaining({ path: "trigger.at", safeValue: elapsedAt })]),
    },
  });
  expect(Date.now()).toBeLessThan(Date.parse(elapsedAt));
  await expect.poll(Date.now, { timeout: 22_000 }).toBeGreaterThan(Date.parse(elapsedAt) + 1_100);
  expect(await history(plan)).toEqual(historyBefore);
  expect(await deliveries(plan)).toEqual(deliveriesBefore);
  expect(await history(paused)).toEqual([]);
  expect(await deliveries(paused)).toEqual([]);

  await toggle(true);
  await expect
    .poll(() => read(upcoming))
    .toMatchObject({
      planId: plan.planId,
      revision: upcoming.revision,
      state: "finished",
      availability: { state: "ready" },
      target,
      policy: before.policy,
    });
  expect(await history(plan)).toEqual(historyBefore);
  expect(await deliveries(plan)).toEqual(deliveriesBefore);
  expect(await read(paused)).toMatchObject({
    planId: paused.planId,
    revision: paused.revision,
    intent: "paused",
    nextAt: null,
    target,
  });
  const nextAt = due(15_000);
  const next = await reschedule(upcoming, nextAt);
  expect(next.planId).toBe(plan.planId);
  await toggle(false);
  expect(await read(next)).toMatchObject({ state: "blocked", nextAt: null });
  await toggle(true);
  await expect
    .poll(() => read(next))
    .toMatchObject({
      planId: next.planId,
      revision: next.revision,
      intent: "enabled",
      state: "scheduled",
      nextAt,
    });
  await expectDeliveries(next, [nextAt, firstAt]);
  expect(await scanPlans()).toEqual(initialScanPlans);
  expect(await read(paused)).toMatchObject({
    planId: paused.planId,
    revision: paused.revision,
    intent: "paused",
    nextAt: null,
  });
  expect(await history(paused)).toEqual([]);
  expect(await deliveries(paused)).toEqual([]);
  const { plans } = await call<{ plans: PlanRef[] }>(page, "automations.plans.list", {
    sourcePlugin: "tasks",
    sourceObject: target,
    managementKind: "user",
    actionId: TASK_AUTOMATION_ACTIONS.reminder,
    limit: 10,
  });
  expect(plans.map(({ planId }) => planId).sort()).toEqual([plan.planId, paused.planId].sort());
  expect(await call<TaskDto>(page, "tasks.read", { id: task.id })).toMatchObject({ id: task.id, status: "open" });
}
