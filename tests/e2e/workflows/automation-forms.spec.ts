import { expect, test, type Locator, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import {
  DOMAIN_AUTOMATION_ACTIONS,
  PlanDetailSchema,
  PlanMutationResultSchema,
  TASK_AUTOMATION_ACTIONS,
  type Occurrence,
  type PlanRef,
} from "../../../packages/contracts/src/index.js";
import { expectDate, fillDate } from "../helpers/date-fields.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function setTaipeiTimeZone(page: Page) {
  await call(page, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
  await page.reload();
  await engineReady(page);
  expect(await call(page, "settings.get", {})).toMatchObject({ dateTime: { zone: "Asia/Taipei" } });
}

async function closePlanTest(page: Page, close: () => Promise<void>) {
  try {
    const editor = page.getByRole("dialog", { name: "新建计划" });
    if (await editor.isVisible()) {
      await page.keyboard.press("Escape");
      const discard = page.getByRole("button", { name: "放弃更改" });
      await expect.poll(async () => (await discard.isVisible()) || !(await editor.isVisible())).toBe(true);
      if (await discard.isVisible()) {
        await discard.click();
        await expect(discard).toBeHidden();
      }
      await expect(editor).toBeHidden();
    }
  } finally {
    await close();
  }
}

async function expectOneScreen(dialog: Locator, kind: string) {
  await expect(dialog.getByRole("button", { name: "保存计划" })).toBeInViewport();
  await expect(dialog.getByRole("button", { name: "更多动作选项", expanded: true })).toHaveCount(0);
  await expect
    .poll(
      () =>
        dialog.locator(".hu-form-grid").evaluate((grid) => {
          const main = grid.querySelector(".hu-form-primary")!.getBoundingClientRect();
          const aside = grid.querySelector(".hu-form-aside")!.getBoundingClientRect();
          const body = grid.closest(".hu-modal-body")!;
          return {
            twoColumns: aside.left >= main.right && Math.abs(aside.top - main.top) < 2,
            overflow: Math.max(0, body.scrollHeight - body.clientHeight - 1),
          };
        }),
      { message: `${kind} 表单应在同一屏显示双栏，正文无垂直滚动` },
    )
    .toEqual({ twoColumns: true, overflow: 0 });
}

test("U07 四种动作在 1280×800、125% 下可一屏创建，排期摘要与保存计划一致", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ automations: true, tasks: true, homecli: true }));
  try {
    await engineReady(page);
    const codex = process.env["HUHU_CODEX_DISPATCH_BIN"];
    if (codex)
      await call(page, "homecli.runtime.settings.update", {
        expectedRevision: 0,
        defaultAgent: null,
        agents: { codex: { command: codex } },
      });
    await setTaipeiTimeZone(page);
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setContentSize(1280, 800);
      win.webContents.setZoomFactor(1.25);
    });
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    const editor = page.getByRole("dialog", { name: "新建计划" });
    const actions = DOMAIN_AUTOMATION_ACTIONS;
    const cron = "30 9 * * 1-5";
    const summary = "每个工作日 09:30";
    for (const actionId of [actions.reminder, TASK_AUTOMATION_ACTIONS.scan, actions.prompt, actions.terminal]) {
      await page.getByRole("button", { name: "新建计划", exact: true }).click();
      const action = editor.getByRole("combobox", { name: "动作", exact: true });
      await expect(action).toBeFocused();
      await action.selectOption(actionId);
      if (actionId === actions.reminder) await editor.getByLabel("提醒文本").fill("手动核对提醒");
      if (actionId === actions.prompt) {
        await editor.getByRole("combobox", { name: "工作区", exact: true }).selectOption({ index: 1 });
        await editor.getByRole("combobox", { name: "Agent", exact: true }).selectOption({ label: "codex" });
        await editor.getByLabel("提示词", { exact: true }).fill("列出本周完成的事项。");
      }
      if (actionId === actions.terminal) {
        await editor.getByRole("combobox", { name: "本机工作区" }).selectOption({ index: 1 });
        await editor.getByLabel("Shell", { exact: true }).selectOption({ label: "sh" });
        await editor.getByLabel("命令", { exact: true }).fill("echo U07");
      }
      await editor.getByRole("combobox", { name: "触发方式" }).selectOption({ label: "高级 Cron" });
      const expression = editor.getByLabel("Cron 表达式");
      await expression.fill("30 9 * * *");
      await expect(editor.getByText("每天 09:30", { exact: true })).toBeVisible();
      await expression.fill(cron);
      await expect(editor.getByText(summary, { exact: true })).toBeVisible();
      await editor.getByRole("button", { name: "预览计划" }).click();
      const times = editor.locator("ol time");
      await expect(times).toHaveCount(3);
      for (let index = 0; index < 3; index++) {
        const time = times.nth(index);
        await expect(time).toHaveText(/ 09:30$/);
        const instant = await time.getAttribute("datetime");
        expect(instant).toMatch(/T01:30:00\.000Z$/);
        expect([1, 2, 3, 4, 5]).toContain(new Date(instant!).getUTCDay());
      }
      await expectOneScreen(editor, actionId);
      await editor.getByRole("button", { name: "保存计划" }).click();
      await expect(editor).toBeHidden();
      const { plans } = await call<{ plans: PlanRef[] }>(page, "automations.plans.list", {
        actionId,
        managementKind: "user",
        limit: 10,
      });
      expect(plans).toHaveLength(1);
      const saved = PlanDetailSchema.parse(await call(page, "automations.plans.read", { planId: plans[0]!.planId }));
      expect(saved).toMatchObject({
        actionId,
        intent: "paused",
        scheduleSummary: summary,
        policy: { fieldValues: { "trigger.expression": { safeValue: cron } } },
      });
      if (actionId === actions.reminder)
        expect(saved.policy.fieldValues["params.text"]?.safeValue).toBe("手动核对提醒");
      const detail = page.getByRole("dialog", { name: "计划详情", exact: true });
      await detail.getByRole("button", { name: "关闭详情" }).click();
      await expect(detail).toBeHidden();
    }
  } finally {
    await closePlanTest(page, close);
  }
});

test("U07 保存 90 分钟间隔，预览、目录与重开详情保持一致", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ automations: true }));
  try {
    await engineReady(page);
    await page.getByTestId("rail-module-automations").click();
    await page.getByRole("button", { name: "新建计划", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "新建计划" });
    await editor.getByRole("combobox", { name: "动作", exact: true }).selectOption(DOMAIN_AUTOMATION_ACTIONS.reminder);
    await editor.getByLabel("提醒文本").fill("核对分钟间隔");
    await editor.getByRole("combobox", { name: "触发方式", exact: true }).selectOption({ label: "固定间隔" });
    await editor.getByLabel("运行频率").fill("90");
    await editor.getByLabel("频率单位").selectOption({ label: "分钟" });
    await editor.getByRole("button", { name: "预览计划" }).click();
    await expect
      .poll(() =>
        editor.locator("ol time").evaluateAll((times) => {
          const values = times.map((node) => Date.parse(node.getAttribute("datetime")!));
          return values.slice(1).map((at, index) => (at - values[index]!) / 60_000);
        }),
      )
      .toEqual([90, 90]);
    await editor.getByRole("button", { name: "保存计划" }).click();
    await expect(editor).toBeHidden();
    const { plans } = await call<{ plans: Array<PlanRef & { intent: string; scheduleSummary: string }> }>(
      page,
      "automations.plans.list",
      { actionId: DOMAIN_AUTOMATION_ACTIONS.reminder, limit: 10 },
    );
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ intent: "paused", scheduleSummary: "每 90 分钟" });
    const planId = plans[0]!.planId;
    await expect(page).toHaveURL((url) => url.searchParams.get("automation-plan") === planId);
    await page.reload();
    await engineReady(page);
    const drawer = page.getByRole("dialog", { name: "计划详情", exact: true });
    await expect(drawer.getByLabel("运行频率")).toHaveValue("90");
    await drawer.getByRole("button", { name: "关闭详情" }).click();
    await expect(drawer).toBeHidden();
    const table = page.getByRole("table", { name: "计划列表" });
    const row = table.locator(`[data-plan-id="${planId}"]`);
    await expect(row.getByRole("cell", { name: "每 90 分钟", exact: true })).toBeVisible();
    await expect(row).toContainText("已暂停");
    await row.getByTestId("rule-row").press("Enter");
    const detail = page.getByTestId("rule-detail");
    await expect(detail.getByLabel("运行频率")).toHaveValue("90");
    await expect(detail.getByLabel("频率单位").locator("option:checked")).toHaveText("分钟");
    await expect(detail.getByRole("button", { name: "恢复", exact: true })).toBeVisible();
  } finally {
    await close();
  }
});

test("U07 任务一次性提醒表单，保存实际计划", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ tasks: true, automations: true }));
  try {
    await engineReady(page);
    await setTaipeiTimeZone(page);
    const task = await call<{ id: string }>(page, "tasks.create", { title: "一次性提醒关联任务" });

    const editor = page.getByRole("dialog", { name: "新建计划" });
    const readPlan = async (ref: PlanRef) =>
      PlanDetailSchema.parse(await call(page, "automations.plans.read", { planId: ref.planId }));
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    await page.getByRole("button", { name: "新建计划", exact: true }).click();
    await editor.getByText("从模板填入", { exact: true }).click();
    await editor.getByRole("button", { name: "一次性任务提醒" }).click();
    await editor.getByRole("combobox", { name: "任务", exact: true }).selectOption(task.id);
    await expect(editor.getByRole("combobox", { name: "重复规则" })).toHaveValue("once");
    const reminder = editor.getByRole("group", { name: "提醒时间", exact: true });
    await expect(reminder).toBeVisible();
    await fillDate(reminder, "2099-04-10T09:00");
    await expectDate(reminder, "2099-04-10T09:00");
    await editor.getByRole("button", { name: "预览计划" }).click();
    await expect(editor.locator("ol time")).toHaveText("2099年4月10日 09:00");
    await expect(editor.locator("ol time")).toHaveAttribute("datetime", "2099-04-10T01:00:00.000Z");
    await editor.getByRole("button", { name: "保存计划" }).click();
    await expect(editor).toBeHidden();
    const target = { kind: "task", id: task.id };
    const reminders = await call<{ plans: PlanRef[] }>(page, "automations.plans.list", {
      actionId: TASK_AUTOMATION_ACTIONS.reminder,
      sourcePlugin: "tasks",
      sourceObject: target,
      limit: 10,
    });
    expect(reminders.plans).toHaveLength(1);
    expect(await readPlan(reminders.plans[0]!)).toMatchObject({
      actionId: TASK_AUTOMATION_ACTIONS.reminder,
      intent: "paused",
      target,
      source: { plugin: "tasks", object: target },
      policy: { fieldValues: { "trigger.at": { safeValue: "2099-04-10T01:00:00.000Z" } } },
    });
  } finally {
    await closePlanTest(page, close);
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
    const directory = await call<{ plans: { owner: { vaultId: string } }[] }>(page, "automations.plans.list", {
      actionId: TASK_AUTOMATION_ACTIONS.scan,
      limit: 1,
    });
    const oldSlot = new Date(Math.ceil((Date.now() + 12_000) / 1000) * 1000);
    const draft = {
      actionId: DOMAIN_AUTOMATION_ACTIONS.reminder,
      target: { kind: "vault", id: directory.plans[0]!.owner.vaultId },
      params: { mode: "notification", text: "切区验证" },
      trigger: { kind: "cron", expression: cronAt(oldSlot) },
      intent: "enabled",
    };
    const mutation = PlanMutationResultSchema.parse(
      await call(page, "automations.plans.createUser", { ...draft, intentId: randomUUID() }),
    );
    expect(mutation.outcome).toBe("completed");
    if (mutation.outcome !== "completed") throw new Error("创建切区验证计划失败");
    const plan = mutation.plan;
    const preview = () => call<{ next: string[] }>(page, "automations.plans.preview", draft);
    const read = () =>
      call<PlanRef & { nextAt: string | null }>(page, "automations.plans.read", { planId: plan.planId });
    const history = async () =>
      (await call<{ occurrences: Occurrence[] }>(page, "automations.plans.history", { planId: plan.planId, limit: 10 }))
        .occurrences;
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
    const occurrence = {
      plan: { planId: plan.planId },
      effectiveZone: "Asia/Taipei",
      phase: "acknowledged",
      state: "completed",
      timing: { trigger: "scheduled", scheduledFor: slot.toISOString() },
    };
    await expect.poll(history, { timeout: 20_000 }).toMatchObject([occurrence]);
    const [original] = await history();
    await setZone("UTC");
    expect(await history()).toMatchObject([
      { ...occurrence, occurrenceId: original!.occurrenceId, operationRef: original!.operationRef },
    ]);
  } finally {
    await close();
  }
});
