import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { PlanRef, TaskDto } from "../../../packages/contracts/src/index.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { engineReady, call } from "../knowledge/session-slow-bridge.js";

test("窄屏键盘改期返回原行，从中心返回同一任务", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ tasks: true, automations: true }));
  try {
    await engineReady(page);
    const task = await call<TaskDto>(page, "tasks.create", { type: "human", title: "来源往返的任务" });
    const { plan } = await call<{ plan: PlanRef }>(page, "automations.plans.createUser", {
      actionId: "tasks.todo.remind",
      target: { kind: "task", id: task.id },
      params: {},
      trigger: { kind: "once", at: "2098-04-11T04:00:00.000Z" },
      intent: "enabled",
      intentId: randomUUID(),
    });
    await page.setViewportSize({ width: 819, height: 850 });
    await page.getByRole("button", { name: "工作台导航", exact: true }).press("Enter");
    await page
      .getByRole("navigation", { name: "工作台导航" })
      .getByRole("button", { name: "自动化", exact: true })
      .press("Enter");
    const directory = page.getByTestId("plan-directory");
    const filterTrigger = directory.getByRole("button", { name: "筛选计划", exact: true });
    const filters = page.getByRole("dialog", { name: "筛选计划", exact: true });
    const management = filters.getByRole("combobox", { name: "管理方式", exact: true });
    await filterTrigger.press("Enter");
    await management.selectOption("user");
    await filters.getByRole("button", { name: "应用筛选" }).press("Enter");
    await expect(filters).toBeHidden();
    const row = directory.locator(`[data-plan-id="${plan.planId}"]`).getByTestId("rule-row");
    await row.press("Enter");
    const detail = directory.getByTestId("rule-detail");
    const day = detail.locator('[data-segment="day"]').first();
    await day.focus();
    await page.keyboard.type("13");
    const save = detail.getByRole("button", { name: "保存调整" });
    await save.press("Enter");
    await expect
      .poll(async () => (await call<PlanRef>(page, "automations.plans.read", { planId: plan.planId })).revision)
      .not.toBe(plan.revision);
    // 引擎修订已改变时，抽屉可能还在等待保存回执。等表单解除写入锁、草稿清空。
    await expect(day).toBeEnabled();
    await expect(day).toHaveAttribute("aria-valuenow", "13");
    await expect(save).toBeDisabled();
    await detail.getByRole("heading", { level: 2 }).focus();
    await page.keyboard.press("Escape");
    await expect(detail).toBeHidden();
    await expect(row).toBeFocused();
    const applied = directory.getByRole("button", { name: "筛选计划，已应用 1 项", exact: true });
    await applied.press("Enter");
    await expect(management).toHaveValue("user");
    await management.press("Escape");
    await expect(filters).toBeHidden();
    await row.press("Enter");
    await detail.getByRole("button", { name: "打开来源任务" }).press("Enter");
    await page.getByTestId("task-reminders").press("Enter");
    const reminder = page.getByTestId("detail-reminders");
    await expect(reminder.locator("[data-plan-id]")).toHaveAttribute("data-plan-id", plan.planId);
    await reminder.getByRole("button", { name: "在自动化中查看" }).press("Enter");
    await expect(page).toHaveURL(new RegExp("automation-plan=" + plan.planId));
    expect((await call<TaskDto>(page, "tasks.read", { id: task.id })).version).toBe(task.version);
  } finally {
    await close();
  }
});

test("全固定与混合修改反馈保留原计划修订", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ tasks: true, automations: true }));
  try {
    await engineReady(page);
    const task = await call<TaskDto>(page, "tasks.create", { type: "human", title: "字段策略检查" });
    const at = "2098-04-11T04:00:00.000Z";
    const { plan } = await call<{ plan: PlanRef }>(page, "automations.plans.createUser", {
      actionId: "tasks.todo.remind",
      target: { kind: "task", id: task.id },
      trigger: { kind: "once", at },
      intent: "paused",
      params: {},
      intentId: randomUUID(),
    });
    await page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "自动化", exact: true })
      .click();
    const directory = page.getByTestId("plan-directory");
    await directory.locator(`[data-plan-id="${plan.planId}"]`).getByTestId("rule-row").click();
    const panel = directory.getByTestId("rule-detail");
    await expect(panel.getByRole("heading", { name: "可以调整" })).toBeVisible();
    const fixed = panel.getByRole("button", { name: "固定条件", exact: true });
    const checkFixed = async () => {
      await expect(fixed).toBeVisible();
      if ((await fixed.getAttribute("aria-expanded")) === "false") await fixed.press("Enter");
      await expect(fixed).toHaveAttribute("aria-expanded", "true");
      await expect(panel.getByText("创建计划时已绑定来源模块。", { exact: true })).toBeVisible();
      await expect(panel.getByText("创建计划时已选定目标。", { exact: true })).toBeVisible();
    };
    await expect(fixed).toHaveAttribute("aria-expanded", "false");
    await checkFixed();
    await expect(panel.locator("dd").filter({ hasText: "创建计划时已选定目标。" })).toContainText(task.title);
    expect(
      await call(page, "automations.plans.update", {
        planId: plan.planId,
        expectedRevision: plan.revision,
        intentId: randomUUID(),
        patch: { "trigger.at": "2098-05-11T04:00:00.000Z", "owner.vaultId": "different" },
      }),
    ).toMatchObject({
      outcome: "not-accepted",
      error: { kind: "field-validation", fields: [{ path: "owner.vaultId", reason: "fixed" }] },
    });
    expect(await call(page, "automations.plans.read", { planId: plan.planId })).toMatchObject({
      revision: plan.revision,
      policy: { fieldValues: { "trigger.at": { safeValue: at } } },
    });
    await call(page, "plugins.setEnabled", { id: "tasks", enabled: false });
    await expect(panel.getByRole("status")).toContainText("来源插件未启用");
    await checkFixed();
    await expect(panel.getByRole("button", { name: "保存调整" })).toHaveCount(0);
  } finally {
    await close();
  }
});
