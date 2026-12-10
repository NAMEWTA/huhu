import { chromium, expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { DOMAIN_AUTOMATION_ACTIONS, PlanMutationResultSchema, type Occurrence, type OwnedAutomationPlan, type PlanDraft } from "../../../packages/contracts/src/index.js";
import { openApp } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

type Plan = OwnedAutomationPlan["detail"];
const plans = (page: Page) => page.getByTestId("plan-directory");
const row = (page: Page, id: string) => plans(page).locator(`[data-plan-id="${id}"]`);
const toast = (page: Page, text: string) => page.locator("[data-sonner-toast]").filter({ hasText: text });
const persisted = (page: Page, planId: string) => call<Plan>(page, "automations.plans.read", { planId });

async function vaultTarget(page: Page) {
  return { kind: "vault", id: (await call<{ id: string }>(page, "vault.info", {})).id };
}
async function reminder(page: Page, text: string) {
  const draft: PlanDraft = {
    actionId: DOMAIN_AUTOMATION_ACTIONS.reminder,
    target: await vaultTarget(page),
    intent: "enabled",
    trigger: { kind: "cron", expression: "0 9 1 * *" },
    params: { text, mode: "notification" },
  };
  const result = PlanMutationResultSchema.parse(await call(page, "automations.plans.createUser", { ...draft, intentId: randomUUID() }));
  if (result.outcome !== "completed") throw new Error("验收提醒创建未完成");
  return result.plan;
}

test("UX09 Electron 创建校验、锚定行菜单、版本化撤销与原运行回执", async () => {
  test.setTimeout(100_000);
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    const window = await app.browserWindow(page);
    await window.evaluate((native) => native.setContentSize(1280, 800));
    await enterMotionModule(page, "自动化");
    await plans(page).getByRole("button", { name: "新建计划", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "新建计划", exact: true });
    await editor.getByText("从模板填入", { exact: true }).click();
    await editor.getByRole("button", { name: "收件箱整理提醒", exact: true }).click();
    const body = editor.getByLabel("提醒文本", { exact: true });
    await body.clear();
    await editor.getByRole("button", { name: "预览计划", exact: true }).click();
    await expect(body).toBeFocused();
    await expect(body).toHaveAttribute("aria-invalid", "true");
    await expect(editor.getByText("请填写提醒文本", { exact: true })).toBeVisible();
    const text = "UX09 运行核对";
    await body.fill(text);
    await editor.getByRole("combobox", { name: "保存后", exact: true }).selectOption("enabled");
    await editor.getByRole("button", { name: "预览计划", exact: true }).click();
    await expect(editor.getByRole("button", { name: "保存计划", exact: true })).toBeEnabled();
    const criteria = { actionId: DOMAIN_AUTOMATION_ACTIONS.reminder, managementKind: "user", limit: 20 };
    const created = () => call<{ plans: Plan[] }>(page, "automations.plans.list", criteria);
    expect((await created()).plans).toHaveLength(0);
    await editor.getByRole("button", { name: "保存计划", exact: true }).click();
    await expect(editor).toBeHidden();
    await expect(toast(page, "计划已创建")).toBeVisible();
    const [plan] = (await created()).plans;
    expect(plan?.intent).toBe("enabled");

    const menuTrigger = row(page, plan!.planId).getByRole("button", { name: `更多操作 ${plan!.title}`, exact: true });
    await menuTrigger.focus();
    await menuTrigger.press("Enter");
    const menu = page.getByRole("menu", { name: `更多操作 ${plan!.title}`, exact: true });
    await expect(menu).toBeVisible();
    await expect(page.getByRole("dialog", { name: "计划操作", exact: true })).toHaveCount(0);
    const triggerBox = (await menuTrigger.boundingBox())!;
    const menuBox = (await menu.boundingBox())!;
    expect(Math.min(Math.abs(menuBox.y - triggerBox.y - triggerBox.height), Math.abs(triggerBox.y - menuBox.y - menuBox.height))).toBeLessThan(30);
    await menu.getByRole("menuitem", { name: "暂停", exact: true }).click();
    const pause = page.getByRole("dialog", { name: "暂停", exact: true });
    await expect(pause.getByRole("button", { name: "取消", exact: true })).toBeFocused();
    await pause.getByRole("button", { name: "确认暂停", exact: true }).click();
    const paused = await persisted(page, plan!.planId);
    expect(paused.intent).toBe("paused");
    expect(paused.revision).not.toBe(plan!.revision);
    await toast(page, "计划已暂停").getByRole("button", { name: "撤销", exact: true }).click();
    await expect.poll(() => persisted(page, plan!.planId)).toMatchObject({ planId: plan!.planId, intent: "enabled" });

    const inspector = plans(page).getByTestId("rule-detail");
    // Sonner pauses its dismissal timer while the pointer remains over Undo.
    await inspector.getByRole("heading", { level: 2 }).hover();
    await expect(toast(page, "已撤销，计划已启用")).toBeHidden({ timeout: 10_000 });
    await inspector.getByRole("button", { name: "立即运行", exact: true }).click();
    const confirmRun = page.getByRole("dialog", { name: "立即运行", exact: true });
    await confirmRun.getByRole("button", { name: "确认立即运行", exact: true }).click();
    await expect(confirmRun).toBeHidden();
    await expect(toast(page, "已受理运行请求")).toBeVisible();
    const { occurrences } = await call<{ occurrences: Occurrence[] }>(page, "automations.plans.history", { planId: plan!.planId, limit: 20 });
    expect(occurrences).toHaveLength(1);
    const [first] = occurrences;
    expect(first?.timing.trigger).toBe("manual");
    await inspector.getByRole("button", { name: "查看触发记录", exact: true }).click();
    const occurrenceRow = page.locator(`tr[data-occurrence-id="${first!.occurrenceId}"]`);
    await occurrenceRow.hover();
    const trigger = occurrenceRow.getByRole("button", { name: /^查看触发记录/ });
    await trigger.click();
    const detail = page.getByTestId("occurrence-detail");
    await expect(detail).toHaveAttribute("data-operation-ref", first!.operationRef);
    await expect(detail.locator("[data-effect-id]")).toContainText("已完成");
    await detail.getByRole("button", { name: "重新读取触发记录" }).click();
    await expect(detail).toHaveAttribute("data-occurrence-id", first!.occurrenceId);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    expect((await call<{ title: string }[]>(page, "notifications.list", {})).filter(({ title }) => title === text)).toHaveLength(1);
  } finally {
    // A failed assertion can leave the isolated fixture's real form dirty.
    const editor = page.getByRole("dialog", { name: "新建计划", exact: true });
    if (!page.isClosed() && (await editor.isVisible())) {
      await page.keyboard.press("Escape");
      const discard = page.getByRole("button", { name: "放弃更改", exact: true });
      if (await discard.isVisible()) await discard.click({ timeout: 2500 });
    }
    await close();
  }
});

test("UX09 公开 Web 小屏计划目录与结果筛选保持，详情返焦和单层滚动", async () => {
  test.setTimeout(90_000);
  const { page: desktop, close } = await openApp();
  try {
    await engineReady(desktop);
    await call(desktop, "settings.update", { patch: { appearance: { mode: "system" } } });
    const plan = await reminder(desktop, "UX09 小屏资料");
    const access = await createWebAccess(desktop, await startLocalHost(desktop), "自动化 UX09");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true, locale: "zh-CN" });
      await page.emulateMedia({ colorScheme: "light" });
      await connectWebWorkbench(page, access.link);
      await enterMotionModule(page, "自动化");
      const directory = plans(page);
      const search = directory.getByRole("textbox", { name: "搜索计划", exact: true });
      const filters = directory.getByRole("button", { name: "筛选计划", exact: true });
      await filters.tap();
      const popup = page.getByRole("dialog", { name: "筛选计划", exact: true });
      await expect(popup).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
      await page.emulateMedia({ colorScheme: "dark" });
      await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
      await expect(popup).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(filters).toBeFocused();
      await search.fill(plan.title);
      const target = row(page, plan.planId).getByTestId("rule-row");
      for (const width of [320, 390, 800, 1280]) {
        await page.setViewportSize({ width, height: 650 });
        await expect(target).toBeVisible();
        const geometry = await directory.evaluate((shell) => ({
          outerScroll: shell.scrollHeight - shell.clientHeight,
          pageScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }));
        expect(geometry.outerScroll).toBeLessThanOrEqual(1);
        expect(geometry.pageScroll).toBeLessThanOrEqual(1);
      }
      await page.setViewportSize({ width: 390, height: 760 });
      const inspector = directory.getByTestId("plan-pane");
      await expect(inspector).toHaveAttribute("data-layout", "stack");
      await target.focus();
      await target.press("Enter");
      await expect(directory.getByRole("heading", { name: plan.title, exact: true })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(target).toBeFocused();

      async function withinCenter(label: string) {
        await page.getByRole("button", { name: /^自动化导航 ·/ }).tap();
        const drawer = page.getByRole("dialog", { name: "自动化导航", exact: true });
        await drawer.getByRole("button", { name: label, exact: true }).tap();
        await expect(drawer).toBeHidden();
      }
      await withinCenter("触发记录");
      const historySearch = page.getByRole("textbox", { name: "筛选本页触发记录", exact: true });
      await historySearch.fill("已完成");
      await expect(historySearch).toHaveValue("已完成");
      await withinCenter("计划");
      await expect(search).toHaveValue(plan.title);
      await withinCenter("触发记录");
      await expect(historySearch).toHaveValue("已完成");
    } finally {
      await browser.close();
    }
  } finally {
    await close();
  }
});
