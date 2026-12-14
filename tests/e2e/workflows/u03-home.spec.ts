import { chromium, expect, test, type Page } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test("U03 快捷操作归焦、捕获草稿及编辑模式互斥", async () => {
  const desktop = await openApp({}, withPluginChoices({ inbox: true, tasks: true }));
  const { page } = desktop;
  try {
    await engineReady(page);
    const trigger = page.getByTestId("home-quick");
    const menu = page.getByRole("menu", { name: "快捷操作" });
    await trigger.click();
    await expect(menu.getByRole("menuitem", { name: "快速捕获" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: "新建任务" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await menu.getByRole("menuitem", { name: "快速捕获" }).click();
    const field = page.getByRole("textbox", { name: "快速捕获内容" });
    await field.fill("U03 未提交");
    await field.press("Escape");
    await expect(trigger).toBeFocused();
    expect(await call(page, "inbox.list", { status: "pending" })).toEqual([]);
    await page.keyboard.press("Control+Shift+n");
    await expect(field).toHaveValue("U03 未提交");
    await field.press("Escape");
    await page.getByTestId("home-customize").click();
    await expect(trigger).toHaveCount(0);
    await expect(page.getByTestId("home-dashboard-save")).toBeDisabled();
    await page.getByRole("button", { name: "取消编辑", exact: true }).click();
    await expect(trigger).toBeVisible();
    await expect(page.getByTestId("home-customize")).toBeFocused();
    await trigger.click();
    await menu.getByRole("menuitem", { name: "快速捕获" }).click();
    await expect(field).toHaveValue("U03 未提交");
    await field.press("Enter");
    await expect(trigger).toBeFocused();
    expect(await call(page, "inbox.list", { status: "pending" })).toEqual([expect.objectContaining({ body: "U03 未提交" })]);
  } finally {
    await desktop.close();
  }
});

test("U03 新库经快捷操作打开任务表单，取消归焦、保存一次，标题新建仍进知识库", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const trigger = page.getByTestId("home-quick");
    await trigger.press("Home");
    const command = page.getByRole("menuitem", { name: "新建任务" });
    await expect(command).toBeFocused();
    await expect(page.getByRole("menuitem", { name: /快速捕获|记一笔/ })).toHaveCount(0);
    await command.press("Enter");
    const editor = page.getByTestId("task-editor");
    await expect(editor.getByLabel("任务名称")).toBeFocused();
    await expect(trigger).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    const list = () => call<{ title: string }[]>(page, "tasks.list", { category: "all" });
    expect(await list()).toEqual([]);
    await trigger.click();
    await command.click();
    await editor.getByLabel("任务名称").fill("从首页创建一次");
    await editor.getByTestId("task-save").click();
    await expect(trigger).toBeFocused();
    await expect(page.getByTestId("card-tasks").getByText("从首页创建一次", { exact: true })).toBeVisible();
    expect(await list()).toEqual([expect.objectContaining({ title: "从首页创建一次" })]);
    await page.getByTestId("home-module").getByRole("button", { name: "新建", exact: true }).click();
    await expect(page.locator('[data-pane="notes"][data-layer="active"]')).toBeVisible();
    await expect(trigger).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } finally {
    await close();
  }
});

test("U03 快捷操作逐项展开、中途逆放和记账取消", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ tasks: true, inbox: true, ledger: true, notes: false }));
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await engineReady(page);
    const book = await call<{ id: string }>(page, "ledger.books.create", { name: "工作台", defaultCurrency: "CNY", firstAccount: { name: "现金" } });
    const trigger = page.getByTestId("home-quick");
    await expect(trigger).toBeVisible();
    const transitions = await trigger.evaluate(async (button: HTMLButtonElement) => {
      const panel = document.getElementById(button.getAttribute("aria-controls")!)!;
      const toggle = async () => {
        button.click();
        await Promise.resolve();
      };
      await toggle();
      const layers = Array.from(panel.querySelectorAll(".hu-floating-action-shape, .hu-floating-action-label"));
      const animations = layers.map((layer) => layer.getAnimations()[0]!);
      const offsets = animations
        .filter((_, i) => i % 2 === 0)
        .map((animation) => {
          const effect = animation.effect as KeyframeEffect;
          return Math.round(Number(effect.getComputedTiming().endTime) * effect.getKeyframes()[1]!.computedOffset);
        });
      for (const animation of animations) animation.currentTime = 180;
      await toggle();
      const inert = panel.hasAttribute("inert") && getComputedStyle(panel.querySelector("button")!).pointerEvents === "none";
      const reversing = animations.every((animation) => animation.playbackRate < 0 && animation.currentTime === 180);
      await toggle();
      const resumed = animations.every((animation, i) => layers[i]!.getAnimations().includes(animation) && animation.playbackRate === 1 && animation.currentTime === 180);
      return { layers: layers.length, offsets, inert, reversing, resumed };
    });
    expect(transitions).toEqual({ layers: 6, offsets: [0, 55, 110], inert: true, reversing: true, resumed: true });
    await expect(page.getByRole("menu", { name: "快捷操作" }).getByRole("menuitem")).toHaveText(["快速捕获", "新建任务", "记一笔"]);
    await page.keyboard.press("End");
    const ledger = page.getByRole("menuitem", { name: "记一笔" });
    await expect(ledger).toBeFocused();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => ledger.locator(".hu-floating-action-shape").evaluate((node) => node.getAnimations().length)).toBe(0);
    await ledger.press("Enter");
    await expect(page.getByTestId("ledger-record-form").getByLabel("事项")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    expect(await call(page, "ledger.records.list", { bookId: book.id })).toMatchObject({ total: 0 });
    await trigger.press("End");
    await ledger.press("Enter");
    const form = page.getByTestId("ledger-record-form");
    await form.getByLabel("事项").fill("午餐");
    await form.getByLabel("金额", { exact: true }).fill("35");
    await form.getByRole("button", { name: "保存流水" }).click();
    await expect(trigger).toBeFocused();
    expect(await call(page, "ledger.records.list", { bookId: book.id })).toMatchObject({ total: 1 });
    await trigger.press("End");
    await page.keyboard.press("Tab");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(ledger).toHaveCount(0);
    await trigger.click();
    await page.getByTestId("home-module").getByRole("heading", { level: 1 }).click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    for (const [id, label] of [
      ["ledger", "记一笔"],
      ["inbox", "快速捕获"],
      ["tasks", "新建任务"],
    ] as const) {
      await trigger.click();
      await expect(page.getByRole("menuitem", { name: label })).toBeVisible();
      await call(page, "plugins.setEnabled", { id, enabled: false });
      await expect(page.locator(`.shell-home-quick [data-quick-action^="${id}."]`)).toHaveCount(0);
    }
    await expect(trigger).toHaveCount(0);
    await call(page, "plugins.setEnabled", { id: "tasks", enabled: true });
    await expect(trigger).toHaveCount(1);
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  } finally {
    await close();
  }
});

test("U03 触屏跨断点保留选项，短屏滚动与底栏挂载销毁", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp({}, withPluginChoices({ tasks: true, inbox: true, ledger: true }));
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "首页菜单");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 1280, height: 720 } });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await connectWebWorkbench(page, access.link);
      const trigger = page.getByTestId("home-quick");
      const slot = page.locator("[data-quick-dock]");
      const task = page.getByRole("menuitem", { name: "新建任务" });
      await trigger.tap();
      await page.keyboard.press("ArrowDown");
      for (const width of [390, 820, 821, 768, 300, 320]) {
        await page.setViewportSize({ width, height: 720 });
        await expect(slot.getByTestId("home-quick")).toHaveCount(width <= 820 ? 1 : 0);
        await expect(trigger).toHaveCount(1);
        await expect(task).toBeFocused();
        const box = (await trigger.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      await page.setViewportSize({ width: 320, height: 210 });
      const menu = page.getByRole("menu", { name: "快捷操作" });
      await expect.poll(() => menu.evaluate((panel) => panel.scrollHeight > panel.clientHeight)).toBe(true);
      await page.keyboard.press("End");
      await expect(menu.getByRole("menuitem").last()).toBeFocused();
      await expect.poll(() => menu.evaluate((panel) => panel.scrollTop)).toBeGreaterThan(0);
      await page.keyboard.press("Home");
      await page.setViewportSize({ width: 390, height: 720 });
      await menu.getByRole("menuitem", { name: "快速捕获" }).tap();
      await expect(page.getByRole("textbox", { name: "快速捕获内容" })).toBeFocused();
      await page.setViewportSize({ width: 821, height: 720 });
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await page.setViewportSize({ width: 390, height: 720 });
      await slot.getByTestId("home-quick").tap();
      await task.tap();
      await expect(page.getByTestId("task-editor")).toBeVisible();
      await expect(slot).toBeEmpty();
      await page.keyboard.press("Escape");
      await expect(slot.getByTestId("home-quick")).toBeFocused();
      await page.getByTestId("home-customize").tap();
      await expect(slot).toBeEmpty();
      await page.getByRole("button", { name: "取消编辑" }).tap();
      await expect(slot.getByTestId("home-quick")).toHaveCount(1);
      expect(errors).toEqual([]);
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});

async function pointBetweenCards(page: Page, selector: string) {
  const cards = page.locator(selector);
  await expect(cards.first()).toBeVisible();
  const point = await cards.evaluateAll((elements) => {
    const boxes = elements.map((element) => element.getBoundingClientRect());
    for (const a of boxes)
      for (const b of boxes) {
        const top = Math.max(a.top, b.top, 0);
        const bottom = Math.min(a.bottom, b.bottom, innerHeight);
        if (b.left >= a.right && b.left - a.right < 32 && bottom - top > 40) return { x: (a.right + b.left) / 2, y: (top + bottom) / 2 };
      }
    throw new Error("没有可见的相邻卡片");
  });
  await page.mouse.move(point.x, point.y);
  const lit = page.locator(selector + "[data-lit]");
  await expect.poll(() => lit.count()).toBeGreaterThanOrEqual(2);
  await expect
    .poll(() =>
      lit.evaluateAll(
        (cards) =>
          cards.filter((card) => {
            const edge = getComputedStyle(card, "::after");
            return Number(edge.opacity) > 0 && edge.backgroundImage.includes("radial-gradient") && edge.pointerEvents === "none";
          }).length,
      ),
    )
    .toBeGreaterThanOrEqual(2);
  return lit;
}

test("U03 看板与目录的相邻边光响应离开、编辑和减少动效", async () => {
  const { app, page, close } = await openApp();
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await engineReady(page);
    await expect(page.getByTestId("card-tasks")).toBeVisible();
    const board = await pointBetweenCards(page, ".hu-dashboard-grid > .hu-dashboard-tile");
    await page.mouse.move(1, 1);
    await expect(board).toHaveCount(0);
    await page.getByTestId("home-customize").click();
    await expect(board).toHaveCount(0);
    const add = page.getByRole("button", { name: "添加卡片", exact: true });
    await add.click();
    const catalog = await pointBetweenCards(page, ".hu-dashboard-catalog-card");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(catalog).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(add).toBeFocused();
    await page.getByRole("button", { name: "取消编辑" }).click();
  } finally {
    await close();
  }
});
