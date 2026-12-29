import { chromium, expect, test, type Page } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test("U03 快捷新建归焦、取消速记不落盘与看板编辑", async () => {
  const desktop = await openApp({}, withPluginChoices({ tasks: true }));
  const { page } = desktop;
  try {
    await engineReady(page);
    const trigger = page.getByTestId("global-create");
    const menu = page.getByRole("group", { name: "快捷新建" });
    await trigger.click();
    await expect(menu.getByRole("button", { name: "新建任务" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("button", { name: "新建笔记" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    const before = await call(page, "notes.list", {});
    await trigger.click();
    await menu.getByRole("button", { name: "新建笔记" }).click();
    const form = page.getByTestId("quick-new-note");
    const field = form.getByLabel("笔记名称");
    await expect(field).toHaveValue(/^\d{4}-\d{2}-\d{2} $/);
    await field.fill("U03 未提交");
    await field.press("Escape");
    await expect(trigger).toBeFocused();
    expect(await call(page, "notes.list", {})).toEqual(before);
    await page.keyboard.press("ControlOrMeta+Shift+n");
    await expect(form.getByLabel("笔记模板")).toHaveValue("quick-note");
    await expect(field).toHaveValue(/^\d{4}-\d{2}-\d{2} $/);
    await field.press("Escape");
    expect(await call(page, "notes.list", {})).toEqual(before);
    await page.getByTestId("home-customize").click();
    await expect(page.getByTestId("home-dashboard-save")).toBeDisabled();
    await page.getByRole("button", { name: "取消编辑", exact: true }).click();
    await expect(trigger).toBeVisible();
    await expect(page.getByTestId("home-customize")).toBeFocused();
  } finally {
    await desktop.close();
  }
});

test("U03 新库经快捷新建打开任务表单，取消归焦、保存一次并进入详情", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const trigger = page.getByTestId("global-create");
    await trigger.press("Home");
    const menu = page.getByRole("group", { name: "快捷新建" });
    const command = menu.getByRole("button", { name: "新建任务" });
    await expect(command).toBeFocused();
    await expect(menu.getByRole("button")).toHaveText(["新建任务", "新建笔记"]);
    await command.press("Enter");
    const editor = page.getByTestId("task-editor");
    await expect(editor.getByLabel("任务名称")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    const list = () => call<{ title: string }[]>(page, "tasks.list", { category: "all" });
    expect(await list()).toEqual([]);
    await trigger.click();
    await command.click();
    await editor.getByLabel("任务名称").fill("从首页创建一次");
    await editor.getByTestId("task-save").click();
    await expect(page.getByTestId("task-detail").getByTestId("detail-title")).toHaveValue("从首页创建一次");
    expect(await list()).toEqual([expect.objectContaining({ title: "从首页创建一次" })]);
    await expect(trigger).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } finally {
    await close();
  }
});

test("U03 快捷新建逐项展开、中途关闭和记账取消", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ tasks: true, ledger: true, notes: false }));
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await engineReady(page);
    const book = await call<{ id: string }>(page, "ledger.books.create", {
      name: "工作台",
      defaultCurrency: "CNY",
      firstAccount: { name: "现金" },
    });
    const trigger = page.getByTestId("global-create");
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
      const offsets = animations.filter((_, i) => i % 2 === 0).map((a) => a.effect!.getTiming().delay);
      await toggle();
      const stopped = animations.every((a) => a.playState === "idle");
      await toggle();
      return { layers: layers.length, offsets, stopped };
    });
    expect(transitions).toEqual({ layers: 4, offsets: [0, 55], stopped: true });
    const menu = page.getByRole("group", { name: "快捷新建" });
    await expect(menu.getByRole("button")).toHaveText(["新建任务", "记一笔"]);
    await page.keyboard.press("End");
    const ledger = menu.getByRole("button", { name: "记一笔" });
    await expect(ledger).toBeFocused();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect
      .poll(() => ledger.locator(".hu-floating-action-shape").evaluate((node) => node.getAnimations().length))
      .toBe(0);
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
    await expect(form).toBeHidden();
    expect(await call(page, "ledger.records.list", { bookId: book.id })).toMatchObject({ total: 1 });
    await trigger.press("End");
    await page.keyboard.press("Tab");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(ledger).toHaveCount(0);
    await page.getByRole("button", { name: "huhu workbench 首页", exact: true }).click();
    const heading = page.getByTestId("home-module").getByRole("heading", { name: "首页工作室", exact: true });
    await expect(heading).toBeVisible();
    await trigger.click();
    await expect(ledger).toBeVisible();
    await heading.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    for (const [id, label] of [
      ["ledger", "记一笔"],
      ["tasks", "新建任务"],
    ] as const) {
      await trigger.click();
      await expect(menu.getByRole("button", { name: label })).toBeVisible();
      await call(page, "plugins.setEnabled", { id, enabled: false });
      await expect(page.locator(`.hu-drop-actions [data-quick-action^="${id}."]`)).toHaveCount(0);
    }
    await expect(trigger).toHaveCount(0);
    await call(page, "plugins.setEnabled", { id: "tasks", enabled: true });
    await expect(trigger).toHaveCount(1);
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  } finally {
    await close();
  }
});

test("U03 触屏跨断点保留选项，短屏滚动和取消归焦", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp({}, withPluginChoices({ tasks: true, ledger: true }));
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "首页菜单");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 1280, height: 720 } });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await connectWebWorkbench(page, access.link);
      expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
      await expectTaskCardLights(page, 0);
      const trigger = page.getByTestId("global-create");
      const menu = page.getByRole("group", { name: "快捷新建" });
      const task = menu.getByRole("button", { name: "新建任务" });
      await trigger.tap();
      for (const width of [390, 820, 821, 768, 300, 320]) {
        await page.setViewportSize({ width, height: 720 });
        await expect(trigger).toHaveCount(1);
        await expect(task).toBeFocused();
        const box = (await trigger.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      await page.setViewportSize({ width: 320, height: 154 });
      await expect.poll(() => menu.evaluate((panel) => panel.scrollHeight > panel.clientHeight)).toBe(true);
      await page.keyboard.press("End");
      await expect(menu.getByRole("button").last()).toBeFocused();
      await expect.poll(() => menu.evaluate((panel) => panel.scrollTop)).toBeGreaterThan(0);
      await page.keyboard.press("Home");
      await page.setViewportSize({ width: 390, height: 720 });
      await menu.getByRole("button", { name: "新建笔记" }).tap();
      await expect(page.getByTestId("quick-new-note").getByLabel("笔记名称")).toBeFocused();
      await page.setViewportSize({ width: 821, height: 720 });
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await page.setViewportSize({ width: 390, height: 720 });
      await trigger.tap();
      await task.tap();
      await expect(page.getByTestId("task-editor")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      expect(errors).toEqual([]);
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});

async function expectTaskCardLights(page: Page, count: 0 | 1) {
  const tile = page.locator('.hu-dashboard-tile[data-instance-id="default-tasks"]');
  // Hover's implicit scroll can be delivered after pointermove. A real scroll must clear the light.
  await tile.scrollIntoViewIfNeeded();
  const point = await tile.evaluate(async (card) => {
    card.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    await new Promise(requestAnimationFrame);
    const box = card.getBoundingClientRect();
    const x = box.left + 8;
    const y = box.top + 32;
    return { x, y, hit: document.elementFromPoint(x, y)?.closest("[data-edge-light]") === card };
  });
  expect(point.hit).toBe(true);
  await page.mouse.move(point.x, point.y);
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect(page.locator("[data-edge-light][data-lit]")).toHaveCount(count);
}

async function checkCardEdges(page: Page, selector: string) {
  const cards = page.locator(selector);
  await cards.first().scrollIntoViewIfNeeded();
  const { left, right, y } = await cards.evaluateAll((elements) => {
    const boxes = elements.map((element) => element.getBoundingClientRect());
    for (const a of boxes)
      for (const b of boxes) {
        const top = Math.max(a.top, b.top, 0);
        const bottom = Math.min(a.bottom, b.bottom, innerHeight);
        if (b.left > a.right && b.left - a.right < 32 && bottom - top > 40)
          return { left: a.right, right: b.left, y: (top + bottom) / 2 };
      }
    throw new Error("没有可见的相邻卡片");
  });
  const lit = page.locator("[data-edge-light][data-lit]");
  await page.mouse.move(left - 8, y);
  await expect(lit).toHaveCount(1);
  await page.mouse.move((left + right) / 2, y);
  await expect(lit).toHaveCount(0);
  for (const x of [right + 8, right + 40, left - 8]) {
    await page.mouse.move(x, y);
    await expect(lit).toHaveCount(1);
    await expect
      .poll(() =>
        lit.evaluate(
          (card, point) => document.elementFromPoint(point.x, point.y)?.closest("[data-edge-light]") === card,
          { x, y },
        ),
      )
      .toBe(true);
    const edge = lit.locator(".hu-edge-light");
    await expect(edge).toHaveCSS("pointer-events", "none");
    await expect(edge).toHaveCSS("mask-composite", /exclude/);
    await expect.poll(() => edge.evaluate((node) => Number(getComputedStyle(node).opacity))).toBeGreaterThan(0);
    const light = edge.locator("span");
    await expect(light).toHaveCSS("background-image", /radial-gradient/);
    await expect(light).toHaveCSS("transform", /matrix/);
    await expect
      .poll(async () => {
        const box = (await light.boundingBox())!;
        return Math.hypot(box.x + box.width / 2 - x, box.y + box.height / 2 - y);
      })
      .toBeLessThan(2);
  }
  return { lit, x: left - 8, y };
}

test("U03 看板与目录仅命中单卡边光，间隙、触摸、滚动、编辑和减少动效时熄灭", async () => {
  const { app, page, close } = await openApp();
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 720));
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await engineReady(page);
    await expect(page.getByTestId("card-tasks")).toBeVisible();
    const { lit, x, y } = await checkCardEdges(page, ".hu-dashboard-grid > .hu-dashboard-tile");
    await lit.dispatchEvent("pointermove", { pointerType: "touch", clientX: x, clientY: y });
    await expect(lit).toHaveCount(0);
    await page.mouse.move(x, y + 8);
    await expect(lit).toHaveCount(1);
    const scroll = page.locator(".shell-home-scroll");
    await scroll.evaluate((node) => node.scrollBy(0, 16));
    await expect.poll(() => scroll.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    await expect(lit).toHaveCount(0);
    await page.mouse.move(x, y);
    await expect(lit).toHaveCount(1);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1420, 720));
    await expect(lit).toHaveCount(0);
    await expectTaskCardLights(page, 1);
    await page.mouse.move(1, 1);
    await expect(lit).toHaveCount(0);
    await page.getByTestId("home-customize").click();
    await expectTaskCardLights(page, 0);
    const add = page.getByRole("button", { name: "添加卡片", exact: true });
    await add.click();
    const catalog = await checkCardEdges(page, ".hu-dashboard-catalog-card");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(lit).toHaveCount(0);
    await page.mouse.move(catalog.x, catalog.y + 8);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    await expect(lit).toHaveCount(0);
    const flip = page.getByRole("button", { name: "查看 专注 的参数", exact: true });
    await flip.press("Space");
    await expect(flip).toHaveAttribute("aria-pressed", "true");
    await expect(flip).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(add).toBeFocused();
    await page.getByRole("button", { name: "取消编辑" }).click();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
    await expectTaskCardLights(page, 1);
    await call(page, "settings.update", { patch: { appearance: { motion: "reduced" } } });
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await expect(lit).toHaveCount(0);
    await page.mouse.move(1, 1);
    await expectTaskCardLights(page, 0);
  } finally {
    await close();
  }
});
