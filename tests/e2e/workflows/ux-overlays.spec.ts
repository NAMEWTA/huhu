import { chromium, expect, test, type CDPSession, type Locator } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function viewportBounds(surface: Locator) {
  return surface.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return {
      within: box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1,
      origin: getComputedStyle(element).transformOrigin,
    };
  });
}

test("UX03 Electron 标签菜单翻转和键盘归焦，日历 Esc 只关闭内层", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ tasks: true }));
  try {
    await page.setViewportSize({ width: 1280, height: 820 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await engineReady(page);
    const trigger = page.getByRole("button", { name: "标签排列", exact: true });
    await trigger.evaluate((button) => {
      Object.assign((button as HTMLButtonElement).style, { position: "fixed", right: "8px", bottom: "8px" });
    });
    const menu = page.getByRole("menu", { name: "标签排列" });
    for (let cycle = 0; cycle < 5; cycle++) {
      await trigger.press("Enter");
      await expect(menu).toBeVisible();
      await expect(menu.locator('[role="menuitemradio"]').first()).toBeFocused();
      if (cycle === 0) {
        await expect.poll(async () => (await viewportBounds(menu)).within).toBe(true);
        const above = await menu.evaluate((element) => element.getBoundingClientRect().bottom < innerHeight - 24);
        expect(above).toBe(true);
        await expect(menu).toHaveCSS("transition-duration", "0.18s, 0.18s");
        await expect(menu).toHaveCSS("scale", "1");
        const anchor = (await trigger.boundingBox())!;
        const box = (await menu.boundingBox())!;
        const [x, y] = (await viewportBounds(menu)).origin.split(" ").map((value) => Number.parseFloat(value));
        expect(x).toBeCloseTo(anchor.x + anchor.width / 2 - box.x, 0);
        expect(y).toBeCloseTo(box.height, 0);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(menu).toHaveCSS("transition-property", "opacity");
        await page.emulateMedia({ reducedMotion: "no-preference" });
      }
      await page.keyboard.press("End");
      await expect(menu.locator('[role="menuitemradio"]').last()).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    }
    await expect(menu).toHaveCount(0);
    await trigger.evaluate((button) => {
      (button as HTMLButtonElement).removeAttribute("style");
    });

    await page.locator('[data-region="rail"]').getByRole("button", { name: "任务", exact: true }).click();
    const create = page.getByTestId("task-new");
    await create.click();
    const editor = page.getByTestId("task-editor");
    const date = editor.getByTestId("task-due").locator("[data-date-trigger]");
    await date.press("Enter");
    const calendar = editor.getByRole("dialog", { name: "选择截止日期" });
    await expect(calendar.getByRole("grid")).toBeVisible();
    await expect.poll(async () => (await viewportBounds(calendar)).within).toBe(true);
    await page.locator("html").evaluate((root) => root.setAttribute("data-density", "touch"));
    const day = calendar.locator(".hu-date-day:not([data-outside-month])").first();
    await expect
      .poll(() => day.evaluate((element) => Math.min(element.clientWidth, element.clientHeight)))
      .toBeGreaterThanOrEqual(44);
    await expect.poll(async () => (await viewportBounds(calendar)).within).toBe(true);
    await page.keyboard.press("Escape");
    await expect(date).toBeFocused();
    await expect(editor).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(editor).toHaveCount(0);
    await expect(create).toBeFocused();
  } finally {
    await close();
  }
});

function touch(cdp: CDPSession, type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", x = 0, y = 0) {
  return cdp.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: type === "touchStart" || type === "touchMove" ? [{ x, y }] : [],
  });
}

test("UX03 公开 Web H5 抽屉拖动取消和左缘返回", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp({}, withPluginChoices({}));
  try {
    await engineReady(desktop.page);
    const task = await call<{ id: string; title: string }>(desktop.page, "tasks.create", {
      title: "手势验收条目",
      body: "从左缘返回任务",
    });
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "H5 浮层手势");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 800 } });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await connectWebWorkbench(page, access.link);
      const cdp = await page.context().newCDPSession(page);
      try {
        const nav = page.getByTestId("workbench-nav-button");
        const drawer = page.getByTestId("workbench-drawer");
        const swipeDrawer = async (cancelFirst: boolean) => {
          await nav.click();
          await expect(drawer).toBeVisible();
          await expect.poll(async () => (await drawer.boundingBox())?.x ?? -1).toBeCloseTo(0, 0);
          const box = (await drawer.boundingBox())!;
          const y = box.y + Math.min(box.height / 2, 200);
          if (cancelFirst) {
            await touch(cdp, "touchStart", box.x + 205, y);
            await touch(cdp, "touchMove", box.x + 145, y);
            await expect(drawer).toHaveAttribute("data-dragging", "");
            expect((await drawer.boundingBox())!.x).toBeLessThan(-50);
            await touch(cdp, "touchCancel");
            await expect.poll(async () => (await drawer.boundingBox())?.x ?? -1).toBeCloseTo(0, 0);
          }
          await touch(cdp, "touchStart", box.x + 205, y);
          await touch(cdp, "touchMove", box.x + 58, y);
          await touch(cdp, "touchEnd");
          await expect(drawer).toHaveCount(0);
          await expect(nav).toBeFocused();
        };
        await swipeDrawer(false);

        await openModuleFromDrawer(page, "任务");
        const pane = page.getByTestId("task-pane");
        const opener = pane.getByRole("button", { name: `打开任务 ${task.title}`, exact: true });
        await expect(pane).toHaveAttribute("data-layout", "stack");
        await expect(pane).toHaveAttribute("data-detail", "closed");
        await expect(opener).toBeEnabled();
        await opener.tap();
        const detail = pane.locator(".hu-master-detail-detail");
        await expect(pane).toHaveCSS("display", "flex");
        await expect(detail).toHaveCSS("position", "absolute");
        await expect(pane).toHaveAttribute("data-layout", "stack");
        await expect(pane).toHaveAttribute("data-detail", "open");
        await expect(detail.getByTestId("task-detail")).toHaveAttribute("data-detail-task-id", task.id);
        await expect.poll(async () => (await detail.boundingBox())?.x ?? -1).toBeCloseTo(0, 0);
        const view = (await detail.boundingBox())!;
        await touch(cdp, "touchStart", view.x + 10, view.y + 180);
        await touch(cdp, "touchMove", view.x + 155, view.y + 181);
        await expect(pane).toHaveAttribute("data-dragging", "");
        expect((await detail.boundingBox())!.x - view.x).toBeGreaterThan(100);
        await touch(cdp, "touchEnd");
        await expect(pane).toHaveAttribute("data-detail", "closed");
        await expect(opener).toBeVisible();
        await expect(opener).toBeFocused();
        // Chromium stops synthesizing clicks from later taps after CDP touchCancel.
        // Exercise the actual tap and edge return first, then cancellation and a full second drag.
        await swipeDrawer(true);
      } finally {
        await cdp.detach();
      }
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
