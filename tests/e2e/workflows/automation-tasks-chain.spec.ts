import { calendarTrigger, expectDate, fillDate, fillTime } from "../helpers/date-fields.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  TASK_AUTOMATION_ACTIONS,
  type Occurrence,
  type OwnedAutomationPlan,
  type PlanDraft,
  type PlanMutationResultSchema,
  type PlanRef,
  type TaskDto,
} from "../../../packages/contracts/src/index.js";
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
