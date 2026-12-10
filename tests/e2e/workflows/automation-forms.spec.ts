import { expect, test, type Locator } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { DOMAIN_AUTOMATION_ACTIONS, PlanMutationResultSchema, TASK_AUTOMATION_ACTIONS, type Occurrence, type PlanRef } from "../../../packages/contracts/src/index.js";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fillDate, fillTime } from "../helpers/date-fields.js";
import { openApp, rmTree, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function expectOneScreen(dialog: Locator, kind: string) {
  await expect(dialog.getByTestId("rule-save")).toBeInViewport();
  await expect(dialog.locator("details.hu-form-advanced")).not.toHaveAttribute("open", "");
  await expect
    .poll(
      () =>
        dialog.locator(".hu-form-grid").evaluate((grid) => {
          const main = grid.querySelector(".hu-form-primary")!.getBoundingClientRect();
          const aside = grid.querySelector(".hu-form-aside")!.getBoundingClientRect();
          const body = grid.closest(".hu-modal-body")!;
          return { twoColumns: aside.left >= main.right && Math.abs(aside.top - main.top) < 2, overflow: Math.max(0, body.scrollHeight - body.clientHeight - 1) };
        }),
      { message: `${kind} 表单应在同一屏显示双栏，正文无垂直滚动` },
    )
    .toEqual({ twoColumns: true, overflow: 0 });
}

test("U07 四种规则动作在 1280×800、125% 下可一屏创建，预设摘要与保存计划一致", async () => {
  const bin = mkdtempSync(path.join(tmpdir(), "huhu-automation-form-"));
  const claude = path.join(bin, "claude");
  writeFileSync(claude, "#!/bin/sh\necho '2.0.0 (Claude Code)'\n");
  chmodSync(claude, 0o755);
  try {
    const { app, page, close } = await openApp({ PATH: `${bin}${path.delimiter}${process.env["PATH"] ?? ""}` });
    try {
      await engineReady(page);
      await call(page, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
      await page.reload();
      await engineReady(page);
      await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0]!;
        win.setContentSize(1280, 800);
        win.webContents.setZoomFactor(1.25);
      });
      await page.getByRole("button", { name: "自动化", exact: true }).first().click();
      const editor = page.getByTestId("rule-dialog");
      const cases = [
        { kind: "reminder", title: "一屏周期提醒" },
        { kind: "agent_tasks", title: "一屏任务扫描" },
        { kind: "agent_prompt", title: "一屏固定提示" },
        { kind: "terminal", title: "一屏终端规则" },
      ];
      for (const { kind, title } of cases) {
        await page.getByTestId("rule-new").click();
        await expect(editor.getByLabel("规则名称")).toBeFocused();
        await editor.getByLabel("规则名称").fill(title);
        await editor.getByTestId("rule-kind").selectOption(kind);
        if (kind === "reminder") await editor.getByLabel("通知内容").fill("手动核对提醒");
        if (kind === "agent_prompt") {
          await expect(editor.getByTestId("rule-provider")).toContainText("Claude Code", { timeout: 15_000 });
          await editor.getByTestId("rule-space").selectOption({ index: 1 });
          await editor.getByTestId("rule-provider").selectOption("claude");
          await editor.getByTestId("rule-prompt").fill("列出本周完成的事项。");
        }
        if (kind === "terminal") await editor.getByTestId("rule-command").fill("echo U07");
        await expectOneScreen(editor, kind);
        if (kind === "reminder") {
          const preset = editor.getByTestId("rule-preset");
          const summary = editor.getByTestId("schedule-summary");
          await expect(summary).toContainText("每 5 分钟（Asia/Taipei）");
          await preset.selectOption("daily");
          await fillTime(editor.getByRole("group", { name: "时刻", exact: true }), "09:30");
          await expect(summary).toHaveText("每天 09:30（Asia/Taipei）");
          await expect(editor.getByTestId("rule-cron")).toHaveCount(0);
          await preset.selectOption("custom");
          await expect(editor.getByTestId("rule-cron")).toHaveValue("30 9 * * *");
          await editor.getByTestId("rule-cron").fill("30 9 * * 1-5");
          await expect(summary).toHaveText("每个工作日 09:30（Asia/Taipei）");
          await expect(editor.getByTestId("rule-upcoming").locator("time")).toHaveCount(3);
        }
        await editor.getByTestId("rule-save").click();
        await expect(editor).toBeHidden();
      }
      const rules = await call<{ data: { title: string }; id: string }[]>(page, "automations.list", {});
      expect(rules.map(({ data }) => data.title)).toEqual(expect.arrayContaining(cases.map(({ title }) => title)));
      const reminder = rules.find(({ data }) => data.title === "一屏周期提醒")!;
      expect(await call(page, "automations.read", { id: reminder.id })).toMatchObject({
        data: { enabled: false, trigger: { cron: "30 9 * * 1-5" }, action: { kind: "reminder", text: "手动核对提醒" } },
      });
    } finally {
      await close();
    }
  } finally {
    rmTree(bin);
  }
});

test("U07 保存 90 分钟间隔，预览与重开规则一致", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    await page.getByTestId("rule-new").click();
    const editor = page.getByTestId("rule-dialog");
    await editor.getByLabel("规则名称").fill("每 90 分钟提醒");
    await editor.getByTestId("rule-kind").selectOption("reminder");
    await editor.getByLabel("通知内容").fill("核对分钟间隔");
    const interval = editor.getByRole("spinbutton", { name: "间隔（分钟）" });
    await interval.fill("90");
    const summary = editor.getByTestId("schedule-summary");
    await expect(summary).toContainText("每 90 分钟");
    const times = editor.getByTestId("rule-upcoming").locator("time");
    await expect
      .poll(async () => {
        const [first, second, third] = await times.evaluateAll((nodes) => nodes.map((node) => Date.parse(node.getAttribute("datetime") ?? "")));
        return first && second && third ? [(second - first) / 60_000, (third - second) / 60_000] : [];
      })
      .toEqual([90, 90]);
    await editor.getByTestId("rule-save").click();
    await expect(editor).toBeHidden();
    const rules = await call<{ data: { title: string }; id: string }[]>(page, "automations.list", {});
    const saved = rules.find(({ data }) => data.title === "每 90 分钟提醒")!;
    expect(await call(page, "automations.read", { id: saved.id })).toMatchObject({ data: { trigger: { cron: "@every 90m" } } });
    const rowButton = page.getByTestId("rule-row").filter({ hasText: "每 90 分钟提醒" });
    await rowButton.click();
    await expect(page.getByTestId("rule-detail")).toBeVisible();
    const table = page.getByRole("table", { name: "计划列表" });
    const row = table.getByRole("row").filter({ has: rowButton });
    await expect(row.locator("td.automations-plan-schedule")).toHaveCSS("white-space", "nowrap");
    const header = table.getByRole("columnheader", { name: /^启用/ }).getByText("启用", { exact: true });
    const toggle = row.getByRole("switch", { name: "启用 每 90 分钟提醒" });
    await expect
      .poll(async () => {
        const heading = await header.boundingBox();
        const control = await toggle.boundingBox();
        return heading && control ? Math.abs(heading.x + heading.width / 2 - control.x - control.width / 2) : Infinity;
      })
      .toBeLessThan(2);
    await page.getByTestId("rule-edit").click();
    await expect(interval).toHaveValue("90");
    await expect(summary).toContainText("每 90 分钟");
  } finally {
    await close();
  }
});

test("U07 收件箱整理提醒和任务一次性提醒共用表单，保存实际计划", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await engineReady(page);
    await call(page, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
    await page.reload();
    await engineReady(page);
    const task = await call<{ id: string }>(page, "tasks.create", { title: "一次性提醒关联任务" });

    await page.getByRole("button", { name: "收件箱", exact: true }).first().click();
    const invoker = page.getByRole("button", { name: "安排整理提醒" });
    await invoker.click();
    const editor = page.getByTestId("rule-dialog");
    await expect(editor.getByLabel("规则名称")).toHaveValue("收件箱整理提醒");
    await expect(editor.getByTestId("schedule-summary")).toHaveText("每天 09:00（Asia/Taipei）");
    await editor.getByTestId("rule-save").click();
    await expect(invoker).toBeFocused();
    const plans = await call<{ plans: { title: string }[] }>(page, "automations.plans.list", {});
    expect(plans.plans).toContainEqual(
      expect.objectContaining({
        title: "收件箱整理提醒",
        intent: "paused",
        trigger: { kind: "cron", expression: "0 9 * * *" },
      }),
    );

    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    await page.getByRole("button", { name: "从模板新建" }).click();
    await page.getByRole("button", { name: "使用模板 · 一次性任务提醒" }).click();
    const reminder = page.getByRole("dialog", { name: "一次性任务提醒" });
    await reminder.getByLabel("关联任务").selectOption(task.id);
    await fillDate(reminder.getByRole("group", { name: "提醒时间", exact: true }), "2099-04-10T09:00");
    await expect(reminder.getByTestId("schedule-summary")).toContainText("Asia/Taipei");
    await reminder.getByRole("button", { name: "保存提醒" }).click();
    await expect(reminder).toBeHidden();
    const taskPlans = await call<{ plans: unknown[] }>(page, "automations.plans.list", { source: { plugin: "tasks", object: { kind: "task", id: task.id } } });
    expect(taskPlans.plans).toContainEqual(expect.objectContaining({ intent: "paused", trigger: expect.objectContaining({ kind: "once", scheduledFor: "2099-04-10T01:00:00.000Z" }) }));
  } finally {
    await close();
  }
});

test("P02 设置变更重排未来计划且发生项唯一", async () => {
  test.setTimeout(75_000);
  const { page, close } = await openApp({}, withPluginChoices({ automations: true, tasks: true }));
  try {
    await engineReady(page);
    const setZone = (zone: string) => call(page, "settings.update", { patch: { dateTime: { zone } } });
    const cronAt = (date: Date) => `${date.getUTCSeconds()} ${date.getUTCMinutes()} ${date.getUTCHours()} * * *`;
    await setZone("UTC");
    const directory = await call<{ plans: { owner: { vaultId: string } }[] }>(page, "automations.plans.list", { actionId: TASK_AUTOMATION_ACTIONS.scan, limit: 1 });
    const oldSlot = new Date(Math.ceil((Date.now() + 12_000) / 1000) * 1000);
    const draft = {
      actionId: DOMAIN_AUTOMATION_ACTIONS.reminder,
      target: { kind: "vault", id: directory.plans[0]!.owner.vaultId },
      params: { mode: "notification", text: "切区验证" },
      trigger: { kind: "cron", expression: cronAt(oldSlot) },
      intent: "enabled",
    };
    const mutation = PlanMutationResultSchema.parse(await call(page, "automations.plans.createUser", { ...draft, intentId: randomUUID() }));
    expect(mutation.outcome).toBe("completed");
    if (mutation.outcome !== "completed") throw new Error("创建切区验证计划失败");
    const plan = mutation.plan;
    const preview = () => call<{ next: string[] }>(page, "automations.plans.preview", draft);
    const read = () => call<PlanRef & { nextAt: string | null }>(page, "automations.plans.read", { planId: plan.planId });
    const history = async () => (await call<{ occurrences: Occurrence[] }>(page, "automations.plans.history", { planId: plan.planId, limit: 10 })).occurrences;
    expect((await preview()).next[0]).toBe(oldSlot.toISOString());

    await setZone("Asia/Taipei");
    const nextAt = new Date(oldSlot.getTime() + 16 * 60 * 60_000).toISOString();
    expect((await preview()).next[0]).toBe(nextAt);
    await expect.poll(read).toMatchObject({ nextAt });
    await expect.poll(Date.now, { timeout: 20_000 }).toBeGreaterThan(oldSlot.getTime() + 500);
    expect(await history()).toEqual([]);

    const slot = new Date(Math.ceil((Date.now() + 10_000) / 1000) * 1000);
    const local = new Date(slot.getTime() + 8 * 60 * 60_000);
    const updated = PlanMutationResultSchema.parse(
      await call(page, "automations.plans.update", {
        planId: plan.planId,
        expectedRevision: (await read()).revision,
        intentId: randomUUID(),
        patch: { "trigger.expression": cronAt(local) },
      }),
    );
    expect(updated.outcome).toBe("completed");
    await setZone("Asia/Taipei");
    const occurrence = { plan: { planId: plan.planId }, effectiveZone: "Asia/Taipei", phase: "acknowledged", state: "completed", timing: { trigger: "scheduled", scheduledFor: slot.toISOString() } };
    await expect.poll(history, { timeout: 20_000 }).toMatchObject([occurrence]);
    const [original] = await history();
    await setZone("UTC");
    expect(await history()).toMatchObject([{ ...occurrence, occurrenceId: original!.occurrenceId, operationRef: original!.operationRef }]);
  } finally {
    await close();
  }
});
