import { chromium, expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { rename, readFile } from "node:fs/promises";
import path from "node:path";
import type { OwnedAutomationPlan, PlanRef, TaskDto } from "../../../packages/contracts/src/index.js";
import { calendarTrigger, expectDate, fillDate } from "../helpers/date-fields.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test("B11 B12 独立 Web 中改名后重读任务链接，窄屏创建、调整、启停及删除同一提醒", async () => {
  test.setTimeout(180_000);
  const original = "项目/甲/会议 纪要.mdx";
  const moved = "项目/乙/会议 纪要.mdx";
  const content = "独立网页真实引用正文";
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true, tasks: true, automations: true }, (vault) => {
      for (const relative of [original, moved])
        mkdirSync(path.dirname(path.join(vault, relative)), { recursive: true });
      writeFileSync(path.join(vault, original), content);
    }),
  );
  try {
    await engineReady(desktop.page);
    await call(desktop.page, "settings.update", {
      patch: { dateTime: { zone: "Asia/Taipei" }, appearance: { motion: "reduced" } },
    });
    const body = "会议 [[会议 纪要]]";
    const task = await call<TaskDto>(desktop.page, "tasks.create", { title: "独立网页的任务与提醒", body });
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "任务链接和提醒");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({
        viewport: { width: 1360, height: 900 },
        timezoneId: "America/Los_Angeles",
        reducedMotion: "reduce",
      });
      await connectWebWorkbench(web, access.link);
      const detail = web.getByTestId("task-detail");
      const openTask = async () => {
        await openModuleFromDrawer(web, "任务");
        await web.getByRole("button", { name: "打开任务 " + task.title, exact: true }).click();
        await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
      };
      await openTask();
      const resources = detail.getByTestId("detail-references");
      const chip = detail.getByRole("button", { name: "Wiki link: 会议 纪要", exact: true });
      await expect(chip).toHaveAttribute("data-resolution-state", "resolved");
      await expect(resources).toContainText(original);
      await rename(path.join(desktop.vault, original), path.join(desktop.vault, moved));
      await expect(resources).toContainText(moved, { timeout: 30_000 });
      await expect(resources).not.toContainText(original);
      await expect(chip).toHaveAttribute("data-resolution-state", "resolved");
      await chip.press("Enter");
      await expect(web.getByText(content, { exact: true })).toBeVisible();
      await openModuleFromDrawer(web, "任务");
      await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
      await resources.getByRole("button", { name: "会议 纪要", exact: true }).click();
      await expect(web.getByText(content, { exact: true })).toBeVisible();
      await openModuleFromDrawer(web, "任务");
      await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
      await web.setViewportSize({ width: 390, height: 650 });
      await expect(web.getByTestId("workbench-nav-button")).toBeVisible();
      const trigger = detail.getByTestId("task-reminders");
      await trigger.click();
      const panel = web.getByTestId("detail-reminders");
      const button = (name: string) => panel.getByRole("button", { name, exact: true });
      const field = panel.locator(".tasks-reminder-form > .hu-date-control");
      const list = async () =>
        (
          await call<{ plans: PlanRef[] }>(desktop.page, "automations.plans.list", {
            reminderTaskId: task.id,
            limit: 10,
          })
        ).plans;
      expect(await list()).toHaveLength(0);
      await button("添加提醒").click();
      await fillDate(field, "2099-04-25T19:03");
      const picker = calendarTrigger(field);
      await picker.click();
      const calendar = web.getByRole("dialog", { name: "选择提醒时间", exact: true });
      await expect(calendar).toBeVisible();
      await web.keyboard.press("Escape");
      await expect(calendar).toBeHidden();
      await expect(picker).toBeFocused();
      expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await button("保存提醒").click();
      await expect(panel.locator("[data-plan-id]")).toHaveCount(1);
      const records = await list();
      expect(records).toHaveLength(1);
      const { planId } = records[0]!;
      const read = () => call<OwnedAutomationPlan["detail"]>(desktop.page, "automations.plans.read", { planId });
      expect(await read()).toMatchObject({
        policy: { fieldValues: { "trigger.at": { safeValue: "2099-04-25T11:03:00.000Z" } } },
      });
      await web.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(trigger).toBeFocused();
      await trigger.click();
      await button("编辑提醒").click();
      await expectDate(field, "2099-04-25T19:03");
      await fillDate(field, "2099-04-26T08:21");
      const updates: unknown[] = [];
      web.on("request", (request) => {
        if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
        const body = request.postDataJSON();
        if (body?.capability === "automations.plans.update") updates.push(body.input);
      });
      const desktopTime = "2099-04-27T03:12:00.000Z";
      const revised = await call<{ outcome: "completed"; plan: PlanRef }>(desktop.page, "automations.plans.update", {
        planId,
        intentId: randomUUID(),
        expectedRevision: records[0]!.revision,
        patch: { "trigger.at": desktopTime },
      });
      expect(revised.outcome).toBe("completed");
      await expect(button("核对后保留我的修改")).toBeVisible({ timeout: 30_000 });
      await expect(button("应用更改")).toBeDisabled();
      await expectDate(field, "2099-04-26T08:21");
      expect(await read()).toMatchObject({
        revision: revised.plan.revision,
        policy: { fieldValues: { "trigger.at": { safeValue: desktopTime } } },
      });
      await button("核对后保留我的修改").click();
      await expect(button("应用更改")).toBeEnabled();
      expect(updates).toHaveLength(0);
      await button("应用更改").click();
      await expect(panel.locator("[data-plan-id]")).toHaveAttribute("data-plan-id", planId);
      expect(updates).toMatchObject([{ planId, expectedRevision: revised.plan.revision }]);
      const saved = await read();
      const utc = "2099-04-26T00:21:00.000Z";
      expect(saved.revision).not.toBe(revised.plan.revision);
      expect(saved).toMatchObject({
        planId,
        intent: "enabled",
        nextAt: utc,
        policy: { fieldValues: { "trigger.at": { safeValue: utc } } },
      });
      await web.reload();
      await engineReady(web);
      // The URL restores the open task. The list behind the narrow detail pane is inert.
      await expect(detail).toBeVisible();
      await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
      await trigger.click();
      const row = panel.locator("[data-plan-id]");
      await expect(row).toHaveCount(1);
      await expect(row).toHaveAttribute("data-plan-id", planId);
      await expect(row).toHaveAttribute("data-plan-revision", saved.revision);
      await expect(row.locator("time")).toHaveAttribute("datetime", utc);
      await expect(row.locator("time")).toContainText("08:21");
      expect(await list()).toMatchObject([{ planId, revision: saved.revision }]);
      expect(updates).toHaveLength(1);
      const toggle = panel.getByRole("switch", { name: /^启用提醒/ });
      for (const intent of ["paused", "enabled"]) {
        await toggle.click();
        await expect.poll(async () => (await read()).intent).toBe(intent);
        await expect(toggle).toBeFocused();
      }
      await button("删除提醒").click();
      await button("确认删除").click();
      await expect(panel).toContainText("还没有提醒计划");
      expect(await list()).toHaveLength(0);
      expect((await call<TaskDto>(desktop.page, "tasks.read", { id: task.id })).body).toContain("[[会议 纪要]]");
      expect(await readFile(path.join(desktop.vault, moved), "utf8")).toBe(content);
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
