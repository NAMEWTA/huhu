import { calendarTrigger, expectDate, fillDate, fillTime } from "../helpers/date-fields.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  OccurrenceDetailSchema,
  PlanMutationResultSchema,
  TASK_AUTOMATION_ACTIONS,
  type Occurrence,
  type OwnedAutomationPlan,
  type PlanDraft,
  type PlanRef,
  type TaskDto,
} from "../../../packages/contracts/src/index.js";
import type { Notification } from "../../../packages/kernel/src/notifications.js";
import type { TaskAutomationReceiptView } from "../../../plugins/tasks/src/engine/automation-runs.js";
import type { z } from "zod";
import { openApp, openOwnedApp } from "../helpers/launch.js";
import { caller, withTaskCodex, type Call } from "../helpers/task-codex.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

type Mutation = z.infer<typeof PlanMutationResultSchema>;
type TaskReceipt = z.infer<typeof TaskAutomationReceiptView>;
const actions = TASK_AUTOMATION_ACTIONS;
const future = () => new Date(Date.now() + 4_000).toISOString();
const once = (at: string) => ({ kind: "once", at }) as const;
const taskTarget = (task: TaskDto) => ({ kind: "task", id: task.id });
const draft = (
  actionId: string,
  target: PlanDraft["target"],
  at: string,
  params: PlanDraft["params"] = {},
): PlanDraft => ({
  actionId,
  target,
  trigger: once(at),
  params,
  intent: "enabled",
});
const createPlan = (call: Call, plan: PlanDraft, intentId = randomUUID()) =>
  call<Mutation>("automations.plans.createUser", { ...plan, intentId });
function saved(result: Mutation) {
  expect(result.outcome).toBe("completed");
  if (result.outcome !== "completed") throw new Error(JSON.stringify(result));
  return result.plan;
}
const history = async (call: Call, plan: PlanRef) =>
  (await call<{ occurrences: Occurrence[] }>("automations.plans.history", { planId: plan.planId, limit: 10 }))
    .occurrences;
const receipt = (call: Call, operationRef: string) =>
  call<TaskReceipt | null>("tasks.automation.receipt", { operationRef });

async function agent(call: Call, title: string) {
  const [workspace] = await call<{ id: string }[]>("homecli.workspaces.local.list");
  return call<TaskDto>("tasks.create", {
    title,
    type: "agent",
    body: "用工作区内的原生会话执行夹具",
    execution: { spaceId: workspace!.id, provider: "codex", target: { mode: "new" } },
  });
}

test("完成的 To Do 不提醒", async () => {
  const desktop = await openApp();
  try {
    await engineReady(desktop.page);
    const call = caller(desktop.page);
    const task = await call<TaskDto>("tasks.create", { title: "先完成再触发提醒", type: "human" });
    const due = future();
    const plan = saved(await createPlan(call, draft(actions.reminder, taskTarget(task), due)));
    await call("tasks.setStatus", { id: task.id, expectedVersion: task.version, status: "completed" });
    await expect
      .poll(() => history(call, plan), { timeout: 12_000 })
      .toMatchObject([
        { timing: { trigger: "scheduled", scheduledFor: due }, state: "skipped", reason: "task-completed" },
      ]);
    expect(await call("notifications.list")).toEqual([]);
  } finally {
    await desktop.close();
  }
});

test("模板两次发生各建一单，重传沿原任务", async () => {
  test.setTimeout(100_000);
  await withTaskCodex(
    () => ({ result: "模板派遣夹具已执行" }),
    async ({ call }) => {
      const template = await agent(call, "重复计划模板");
      const { plans } = await call<{ plans: Array<{ target: PlanDraft["target"] }> }>("automations.plans.list", {
        sourcePlugin: "tasks",
        managementKind: "builtin",
        limit: 10,
      });
      const due = future();
      const firstDraft = draft(actions.template, plans[0]!.target, due, { template: taskTarget(template) });
      const intentId = randomUUID();
      const plan = saved(await createPlan(call, firstDraft, intentId));
      await expect
        .poll(() => history(call, plan), { timeout: 12_000 })
        .toMatchObject([{ timing: { scheduledFor: due } }]);
      const [first] = await history(call, plan);
      await expect
        .poll(() => receipt(call, first!.operationRef), { timeout: 35_000 })
        .toMatchObject({
          executions: [{ receipt: { session: { id: expect.any(String) } }, run: { finishedAt: expect.any(String) } }],
        });
      const before = (await receipt(call, first!.operationRef))!.executions[0]!.receipt;
      expect(saved(await createPlan(call, firstDraft, intentId)).planId).toBe(plan.planId);
      const next = future();
      const revised = saved(
        await call<Mutation>("automations.plans.update", {
          planId: plan.planId,
          expectedRevision: plan.revision,
          intentId: randomUUID(),
          patch: { "trigger.at": next },
        }),
      );
      await expect.poll(() => history(call, revised), { timeout: 12_000 }).toHaveLength(2);
      const [second] = await history(call, revised);
      expect(second!.timing).toMatchObject({ scheduledFor: next });
      await expect
        .poll(() => receipt(call, second!.operationRef), { timeout: 35_000 })
        .toMatchObject({
          template: { id: template.id, inputHash: template.inputHash },
          executions: [{ receipt: { session: { id: expect.any(String) } }, run: { finishedAt: expect.any(String) } }],
        });
      const after = (await receipt(call, second!.operationRef))!.executions[0]!.receipt;
      expect(after.taskId).not.toBe(before.taskId);
      expect((await receipt(call, first!.operationRef))!.executions[0]!.receipt.dispatchId).toBe(before.dispatchId);
      expect((await call<TaskDto[]>("tasks.list")).map(({ id }) => id).sort()).toEqual(
        [template.id, before.taskId, after.taskId].sort(),
      );
    },
  );
});

test("跟进从原受理回读", async () => {
  test.setTimeout(65_000);
  await withTaskCodex(
    () => ({ result: "原任务跟进已执行" }),
    async ({ call }) => {
      const task = await agent(call, "唯一跟进任务");
      const plan = saved(await createPlan(call, draft(actions.followUp, taskTarget(task), future())));
      await expect.poll(() => history(call, plan), { timeout: 12_000 }).toHaveLength(1);
      const [occurrence] = await history(call, plan);
      await expect
        .poll(() => receipt(call, occurrence!.operationRef), { timeout: 35_000 })
        .toMatchObject({
          kind: "follow-up",
          executions: [
            {
              receipt: {
                taskId: task.id,
                runId: expect.any(String),
                dispatchId: expect.any(String),
                session: { id: expect.any(String) },
              },
            },
          ],
        });
      const original = (await receipt(call, occurrence!.operationRef))!.executions[0]!.receipt;
      expect(await call("tasks.dispatch.list", { taskId: task.id })).toMatchObject([
        { dispatchId: original.dispatchId, runId: original.runId },
      ]);
      expect(await history(call, plan)).toHaveLength(1);
      expect((await call<TaskDto[]>("tasks.list")).map(({ id }) => id)).toEqual([task.id]);
    },
  );
});

test("任务提醒改期与中心同步", async () => {
  const desktop = await openApp();
  try {
    const { page } = desktop;
    await engineReady(page);
    const call = caller(page);
    const task = await call<TaskDto>("tasks.create", { title: "核对提醒计划", type: "human" });
    const plan = saved(await createPlan(call, draft(actions.reminder, taskTarget(task), "2099-03-20T01:30:00.000Z")));
    await enterMotionModule(page, "任务");
    await page.getByRole("button", { name: "打开任务 核对提醒计划", exact: true }).click();
    const trigger = page.getByTestId("task-reminders");
    await expect(trigger).toContainText("1 个计划");
    await trigger.click();
    const popover = page.getByTestId("detail-reminders");
    const row = popover.locator(`[data-plan-id="${plan.planId}"]`);
    await row.getByRole("button", { name: "编辑提醒" }).click();
    await fillDate(popover, "2099-03-22T14:35");
    await popover.getByRole("combobox", { name: "重复规则" }).selectOption("weekly");
    await popover.getByRole("button", { name: "应用更改" }).click();
    await expect(row).toContainText("每周");
    await expect(row).toContainText("14:35");
    await expect(row).not.toHaveAttribute("data-plan-revision", plan.revision);
    const current = await call<{ revision: string; scheduleSummary: string }>("automations.plans.read", {
      planId: plan.planId,
    });
    expect(current.scheduleSummary).toContain("每周");
    expect(current.scheduleSummary).toContain("14:35");
    await expect(row).toHaveAttribute("data-plan-revision", current.revision);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await popover.getByRole("button", { name: "在自动化中查看" }).click();
    await expect(page.getByTestId("rule-detail")).toContainText("14:35");
  } finally {
    await desktop.close();
  }
});

test("B12/B13 任务提醒改期断线后核对原请求，同一发生只通知一次", async () => {
  test.setTimeout(150_000);
  const { app, page, close } = await openOwnedApp();
  try {
    // Keep the real scheduler, notification store and bell, but never show a system notification.
    await app.evaluate(({ Notification }) => {
      Notification.isSupported = () => false;
    });
    await engineReady(page);
    const call = caller(page);
    const zone = (await page.evaluate(() => new Date().getTimezoneOffset())) === -480 ? "Asia/Tokyo" : "Asia/Taipei";
    await call("settings.update", { patch: { dateTime: { zone }, appearance: { motion: "reduced" } } });
    const task = await call<TaskDto>("tasks.create", { title: "改期回执与唯一通知", type: "human" });
    const initial = saved(
      await createPlan(call, draft(actions.reminder, taskTarget(task), "2099-03-20T01:30:00.000Z")),
    );
    const { planId } = initial;
    const notices = () => call<Notification[]>("notifications.list", { module: "tasks" });
    const read = () => call<OwnedAutomationPlan["detail"]>("automations.plans.read", { planId });
    await enterMotionModule(page, "任务");
    await page.getByRole("button", { name: "打开任务 " + task.title, exact: true }).click();
    const trigger = page.getByTestId("task-reminders");
    const panel = page.getByTestId("detail-reminders");
    const row = panel.locator(`[data-plan-id="${planId}"]`);
    await trigger.click();
    await expect(row).toHaveAttribute("data-plan-revision", initial.revision);
    await row.getByRole("button", { name: "编辑提醒", exact: true }).click();
    const field = panel.locator(".tasks-reminder-form > .hu-date-control");
    // The editor accepts whole minutes. Allow time to recover and reopen before the real scheduled tick.
    const due = new Date(Math.ceil((Date.now() + 30_000) / 60_000) * 60_000);
    const scheduledFor = due.toISOString();
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(due);
    const part = (name: Intl.DateTimeFormatPartTypes) => parts.find(({ type }) => type === name)!.value;
    const local = `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
    await fillDate(field, local);
    await expectDate(field, local);
    await expect(panel.getByRole("combobox", { name: "重复规则" })).toHaveValue("once");
    const attempts: { input: { intentId: string }; idempotencyKey: string }[] = [];
    const receipts: ReturnType<typeof saved>[] = [];
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON() as { capability: string } & (typeof attempts)[number];
      if (request.capability !== "automations.plans.update") return route.continue();
      const { input, idempotencyKey } = request;
      attempts.push({ input, idempotencyKey });
      const response = await route.fetch();
      const result = await response.json();
      expect(result.ok).toBe(true);
      receipts.push(saved(PlanMutationResultSchema.parse(result.data)));
      if (receipts.length === 1) return route.abort("connectionreset");
      await route.fulfill({ response });
    });
    await panel.getByRole("button", { name: "应用更改", exact: true }).click();
    const recover = panel.getByRole("button", { name: "核对原请求", exact: true });
    await expect(recover).toBeEnabled();
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({
      idempotencyKey: expect.any(String),
      input: {
        intentId: attempts[0]!.idempotencyKey,
        planId,
        expectedRevision: initial.revision,
        patch: { "trigger.kind": "once", "trigger.at": scheduledFor },
      },
    });
    const { revision } = receipts[0]!;
    expect(revision).not.toBe(initial.revision);
    const revised = { planId, revision, nextAt: scheduledFor, intent: "enabled", state: "scheduled" };
    expect(await read()).toMatchObject(revised);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(recover).toBeEnabled();
    expect(attempts).toHaveLength(1);
    await recover.click();
    await expect.poll(() => receipts.length).toBe(2);
    await expect(panel.getByRole("button", { name: "关闭提醒" })).toBeEnabled();
    await expect(row).toHaveAttribute("data-plan-revision", revision);
    expect(attempts).toEqual([attempts[0], attempts[0]]);
    expect(receipts).toMatchObject([revised, revised]);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(panel.locator("[data-plan-id]")).toHaveCount(1);
    await expect(row).toHaveAttribute("data-plan-revision", revision);
    await expect(row).toContainText("一次性 · 已启用");
    await expect(row.locator("time")).toHaveAttribute("datetime", scheduledFor);
    await expect(row.locator("time")).toContainText(local.slice(-5));
    await panel.getByRole("button", { name: "在自动化中查看", exact: true }).click();
    const selected = page.getByTestId("plan-directory").locator('tr[data-plan-id][data-selected="true"]');
    await expect(selected).toHaveAttribute("data-plan-id", planId);
    await expect(selected.locator("time")).toHaveAttribute("datetime", scheduledFor);
    const next = page.getByTestId("rule-detail").locator(".automations-facts time");
    await expect(next).toHaveAttribute("datetime", scheduledFor);
    await expect(next).toContainText(local.slice(-5));
    expect(await read()).toMatchObject(revised);
    expect(await notices()).toEqual([]);
    await expect
      .poll(() => history(call, initial), { timeout: 100_000, intervals: [1_000] })
      .toMatchObject([
        {
          plan: { planId, revision },
          state: "completed",
          phase: "acknowledged",
          timing: { trigger: "scheduled", scheduledFor },
        },
      ]);
    const [occurrence] = await history(call, initial);
    const { occurrenceId, operationRef } = occurrence!;
    const title = "任务提醒：" + task.title;
    const delivered = await notices();
    expect(delivered).toMatchObject([{ title, read: false, occurrence: { planId, occurrenceId } }]);
    const toast = page.locator("[data-sonner-toast]").filter({ hasText: title });
    await expect(toast).toHaveCount(1);
    await expect(toast.getByRole("button", { name: "查看本次触发" })).toBeVisible();
    // Delivery is independent of the modal. Until native close the toast is inert.
    await page.getByTestId("plan-pane").getByRole("button", { name: "关闭详情", exact: true }).click();
    await expect(page.getByTestId("rule-detail")).toHaveCount(0);
    const opener = page.getByTestId("plan-directory").locator(`tr[data-plan-id="${planId}"]`).getByTestId("rule-row");
    await expect(opener).toBeFocused();
    await expect(toast).toHaveCount(1);
    await toast.getByRole("button", { name: "知道了" }).click();
    await expect(toast).toHaveCount(0);
    expect(await notices()).toEqual(delivered);
    const receipt = OccurrenceDetailSchema.parse(await call("automations.plans.readOccurrence", { occurrenceId }));
    expect(receipt.occurrence).toEqual(occurrence);
    expect(receipt.effects).toMatchObject([
      { occurrenceId, state: "completed", domainRef: { kind: "notification", id: delivered[0]!.id } },
    ]);
    await page.getByTestId("bell").click();
    const notice = page.getByTestId("notification-panel").getByTestId("notice-item").filter({ hasText: title });
    await expect(notice).toHaveCount(1);
    await expect(notice).toHaveAttribute("data-read", "false");
    await notice.click();
    const detail = page.getByTestId("notification-occurrence").getByTestId("occurrence-detail");
    await expect(detail).toHaveAttribute("data-plan-id", planId);
    await expect(detail).toHaveAttribute("data-occurrence-id", occurrenceId);
    await expect(detail).toHaveAttribute("data-operation-ref", operationRef);
    await expect(detail).toContainText("通知已送达");
    await expect(detail.locator(".automations-facts time").first()).toHaveAttribute("datetime", scheduledFor);
    await expect(detail.locator("[data-effect-id]")).toHaveAttribute("data-effect-id", receipt.effects[0]!.effectId);
    await expect(detail.locator("[data-effect-id]")).toContainText("已完成");
    await expect.poll(notices).toEqual([{ ...delivered[0]!, read: true }]);
    expect(await history(call, initial)).toEqual([occurrence]);
    expect(await read()).toMatchObject({ planId, revision, state: "finished", nextAt: null });
    expect(attempts).toHaveLength(2);
  } finally {
    await close();
  }
});

test("组合 3：窄屏贴边编辑同一任务提醒，跨 19:00、午夜和 DST 后从自动化回读", async () => {
  test.setTimeout(120_000);
  const { app, page, close } = await openOwnedApp();
  try {
    await engineReady(page);
    const call = caller(page);
    await call("settings.update", {
      patch: { dateTime: { zone: "America/New_York" }, appearance: { motion: "reduced" } },
    });
    const task = await call<TaskDto>("tasks.create", { title: "远期夜班交接提醒", type: "human" });
    const plan = saved(await createPlan(call, draft(actions.reminder, taskTarget(task), "2099-10-31T22:59:00.000Z")));
    const { planId } = plan;
    const expectSinglePlan = async (expectedRevision: string, utc: string) => {
      const { plans } = await call<{ plans: PlanRef[] }>("automations.plans.list", {
        reminderTaskId: task.id,
        limit: 10,
      });
      expect(plans).toHaveLength(1);
      expect(plans[0]).toMatchObject({ planId, revision: expectedRevision });
      const detail = await call<OwnedAutomationPlan["detail"]>("automations.plans.read", { planId });
      expect(detail).toMatchObject({
        planId,
        revision: expectedRevision,
        actionId: actions.reminder,
        target: taskTarget(task),
        state: "scheduled",
        nextAt: utc,
        policy: { fieldValues: { "trigger.at": { safeValue: utc } } },
      });
    };

    const native = await app.browserWindow(page);
    await native.evaluate((win) => {
      win.setMinimumSize(320, 568);
      win.setContentSize(390, 568);
    });
    await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([390, 568]);
    await expect(page.getByTestId("workbench-nav-button")).toBeVisible();
    await openModuleFromDrawer(page, "任务");
    await page.getByRole("button", { name: "打开任务 " + task.title, exact: true }).click();
    const taskDetail = page.getByTestId("task-detail");
    await expect(taskDetail).toHaveAttribute("data-detail-task-id", task.id);
    await taskDetail.getByTestId("task-reminders").click();
    const surface = page.getByRole("dialog", { name: "提醒计划", exact: true });
    const panel = surface.getByTestId("detail-reminders");
    const row = panel.locator(`[data-plan-id="${planId}"]`);
    const field = panel.locator(".tasks-reminder-form > .hu-date-control");
    const save = panel.getByRole("button", { name: "应用更改", exact: true });
    const calendar = page.getByRole("dialog", { name: "选择提醒时间", exact: true });
    const arc = calendar.locator(".hu-time-arc");
    const slider = arc.getByRole("slider", { name: "时刻滑尺", exact: true });
    const done = calendar.getByRole("button", { name: "完成", exact: true });
    const edit = async (local: string) => {
      await row.getByRole("button", { name: "编辑提醒", exact: true }).click();
      await expectDate(field, local);
      await expect(surface).toBeInViewport({ ratio: 1 });
      for (const area of [surface, panel])
        expect(await area.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    };
    let revision = plan.revision;
    const apply = async (local: string, utc: string) => {
      await expectDate(field, local);
      await save.click();
      await expect(panel.locator("[data-plan-id]")).toHaveCount(1);
      await expect(row.locator("time")).toHaveAttribute("datetime", utc);
      await expect(row).not.toHaveAttribute("data-plan-revision", revision);
      revision = (await row.getAttribute("data-plan-revision"))!;
      await expectSinglePlan(revision, utc);
    };

    await test.step("从黄昏进入夜间，原计划更新为 19:00", async () => {
      await expect(row).toHaveAttribute("data-plan-revision", revision);
      await expectSinglePlan(revision, "2099-10-31T22:59:00.000Z");
      await edit("2099-10-31T18:59");
      await calendarTrigger(field).click();
      await expect(arc).toHaveAttribute("data-phase", "evening");
      await slider.press("ArrowRight");
      await expect(slider).toHaveAttribute("aria-valuetext", "19:00");
      await expect(arc).toHaveAttribute("data-phase", "night");
      await expect(arc.locator(".hu-arc-moon")).toHaveCount(1);
      await done.click();
      await apply("2099-10-31T19:00", "2099-10-31T23:00:00.000Z");
    });
    await test.step("末分钟不越界，显式改日到次日零点", async () => {
      await edit("2099-10-31T19:00");
      await calendarTrigger(field).click();
      await slider.press("End");
      await slider.press("ArrowRight");
      await expect(slider).toHaveAttribute("aria-valuetext", "23:59");
      await done.click();
      await apply("2099-10-31T23:59", "2099-11-01T03:59:00.000Z");
      await edit("2099-10-31T23:59");
      await fillDate(field, "2099-11-01T00:00");
      await apply("2099-11-01T00:00", "2099-11-01T04:00:00.000Z");
    });
    const later = { name: "较晚（第二次）", exact: true };
    const second = calendar.getByRole("radio", later);
    const utc = "2099-11-01T06:30:00.000Z";
    await test.step("秋季回拨未消歧不写入，选择第二次 01:30 后重开", async () => {
      await edit("2099-11-01T00:00");
      await calendarTrigger(field).click();
      await fillTime(arc, "01:30");
      const choices = calendar.getByRole("radiogroup", { name: "该时刻出现两次" });
      await expect(choices).toBeVisible();
      await expect(second).not.toBeChecked();
      await expect(save).toBeDisabled();
      await expectSinglePlan(revision, "2099-11-01T04:00:00.000Z");
      await choices
        .locator("label")
        .filter({ has: page.getByRole("radio", later) })
        .click();
      await expect(second).toBeChecked();
      await done.click();
      await apply("2099-11-01T01:30", utc);
      await edit("2099-11-01T01:30");
      await calendarTrigger(field).click();
      await expect(second).toBeChecked();
      await done.click();
      await panel.getByRole("button", { name: "返回", exact: true }).click();
    });
    await test.step("自动化中心选中同一计划且只排期一次", async () => {
      await expect(taskDetail).toHaveAttribute("data-detail-task-id", task.id);
      await panel.getByRole("button", { name: "在自动化中查看", exact: true }).click();
      const directory = page.getByTestId("plan-directory");
      const selected = directory.locator('li[data-plan-id][aria-current="true"]');
      await expect(selected).toHaveAttribute("data-plan-id", planId);
      await expect(selected.locator("time")).toHaveAttribute("datetime", utc);
      const next = page.getByTestId("rule-detail").locator(".automations-facts time");
      await expect(next).toBeVisible();
      await expect(next).toHaveAttribute("datetime", utc);
      await expect(next).toContainText("01:30");
      await expectSinglePlan(revision, utc);
      expect(await history(call, plan)).toHaveLength(0);
    });
  } finally {
    await close();
  }
});
