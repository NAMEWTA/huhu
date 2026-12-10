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
    await page.getByRole("navigation", { name: "工作台导航" }).getByRole("button", { name: "自动化", exact: true }).press("Enter");
    const directory = page.getByTestId("plan-directory");
    await directory.getByLabel("管理方式").selectOption("user");
    const row = directory.locator(`[data-plan-id="${plan.planId}"]`).getByTestId("rule-row");
    await row.press("Enter");
    const detail = directory.getByTestId("rule-detail");
    const day = detail.locator('[data-segment="day"]').first();
    await day.focus();
    await page.keyboard.type("13");
    await detail.getByRole("button", { name: "保存调整" }).press("Enter");
    await expect.poll(async () => (await call<PlanRef>(page, "automations.plans.read", { planId: plan.planId })).revision).not.toBe(plan.revision);
    await detail.getByRole("heading", { level: 2 }).focus();
    await page.keyboard.press("Escape");
    await expect(row).toBeFocused();
    await expect(directory.getByLabel("管理方式")).toHaveValue("user");
    await row.press("Enter");
    await detail.getByRole("button", { name: "打开来源任务" }).press("Enter");
    const reminder = page.getByTestId("detail-reminders").locator(`[data-plan-id="${plan.planId}"]`);
    await expect(reminder).toBeVisible();
    await reminder.getByRole("button", { name: /在中心管理/ }).press("Enter");
    await expect(page).toHaveURL(new RegExp("automation-plan=" + plan.planId));
    expect((await call<TaskDto>(page, "tasks.read", { id: task.id })).version).toBe(task.version);
  } finally {
    await close();
  }
});
