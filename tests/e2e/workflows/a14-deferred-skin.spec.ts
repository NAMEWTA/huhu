import { chromium, expect, test } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess, startLocalHost, connectWebWorkbench } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

function hold() {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { ready, release };
}

test("A14 通知和任务仅在首次操作加载，键盘取消、触控重试和样式到达先于挂载", async () => {
  test.setTimeout(120_000);
  const desktop = await openApp({}, withPluginChoices({ tasks: true, notes: true, ledger: true, safe: true }));
  try {
    await engineReady(desktop.page);
    const { link } = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "按需样式");
    const browser = await chromium.launch();
    const notification = hold(),
      tasks = hold(),
      notes = hold(),
      ledger = hold();
    try {
      const web = await browser.newPage({
        hasTouch: true,
        viewport: { width: 1280, height: 900 },
        reducedMotion: "reduce",
      });
      await connectWebWorkbench(web, link);
      await expect(web.getByTestId("home-dashboard")).toBeVisible({ timeout: 30_000 });
      const slot = (rank: number) => web.locator('link[data-huhu-style-slot="' + rank + '"]');
      await expect(slot(76)).toHaveCount(1);
      await expect(slot(77)).toHaveCount(1);
      await expect(web.locator(".hu-drop-actions")).toHaveCSS("flex-shrink", "0");
      await expect(slot(78)).toHaveCount(1);
      for (const rank of [
        20, 22, 24, 27, 28, 29, 30, 33, 34, 37, 38, 41, 56, 57, 59, 61, 62, 63, 71, 79, 81, 82, 83, 101, 102,
      ])
        await expect(slot(rank)).toHaveCount(0);
      const palette = () =>
        web.evaluate(() => {
          const theme = getComputedStyle(document.documentElement);
          return ["--tag-4-text", "--tag-3-bg", "--term-ansi-13", "--syntax-type", "--diff-add-bg"].map((name) =>
            theme.getPropertyValue(name).trim(),
          );
        });
      const [badge, ...pendingColors] = await palette();
      expect(badge).toBeTruthy();
      expect(pendingColors).toEqual(["", "", "", ""]);
      let panels = 0,
        collapsibleRows = 0,
        selections = 0,
        noteTabs = 0,
        pageBodies = 0,
        details = 0;
      await web.route(/\.css(?:\?.*)?$/, async (route) => {
        const rank = await web.evaluate(
          (url) =>
            [...document.querySelectorAll<HTMLLinkElement>("link[data-huhu-style-slot]")].find(
              (node) => node.href === url,
            )?.dataset.huhuStyleSlot,
          route.request().url(),
        );
        if (rank === "20" && ++pageBodies === 1) {
          await ledger.ready;
          await route.abort("failed");
          return;
        }
        if (rank === "83" && ++details === 1) {
          await route.abort("failed");
          return;
        }
        if (rank === "61") collapsibleRows++;
        if (rank === "62" && ++panels === 1) {
          await notification.ready;
          await route.abort("failed");
          return;
        }
        if (rank === "34") {
          selections++;
          await tasks.ready;
        }
        if (rank === "79") {
          noteTabs++;
          await notes.ready;
        }
        await route.continue();
      });

      const bell = web.getByTestId("bell"),
        panel = web.getByTestId("notification-panel");
      await bell.press("Space");
      await expect.poll(() => panels).toBe(1);
      await expect(bell).toHaveAttribute("aria-busy", "true");
      await expect(panel).toHaveCount(0);
      await web.keyboard.press("Escape");
      await expect(bell).not.toHaveAttribute("aria-busy", "true");
      notification.release();
      await expect(slot(62)).toHaveCount(0);
      await expect(slot(61)).toHaveCount(1);
      await expect.poll(() => slot(61).evaluate((node: HTMLLinkElement) => Boolean(node.sheet))).toBe(true);
      await expect(panel).toHaveCount(0);
      await bell.tap();
      await expect(panel).toBeVisible();
      await expect(panel.locator(".hu-island-grip")).toHaveCSS("touch-action", "none");
      expect(panels).toBe(2);
      await web.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(bell).toBeFocused();
      await bell.press("Enter");
      await expect(panel).toBeVisible();
      expect(panels).toBe(2);
      await expect(slot(62)).toHaveCount(1);
      await web.keyboard.press("Escape");
      await expect(panel).toBeHidden();

      await web.getByTestId("rail-module-tasks").tap();
      await expect.poll(() => selections).toBe(1);
      await expect(web.getByTestId("tasks-module")).toHaveCount(0);
      tasks.release();
      await expect(web.getByTestId("tasks-module")).toBeVisible();
      await expect(web.locator(".hu-quick-entry > .hu-entry-form")).toHaveCSS("border-radius", "11px");
      const activeColors = await palette();
      expect(activeColors[0]).toBe(badge);
      expect(activeColors.every(Boolean)).toBe(true);
      for (const rank of [22, 27, 28, 29, 30, 34, 41, 57, 59, 61, 71, 81, 82, 102]) {
        await expect(slot(rank)).toHaveCount(1);
        expect(await slot(rank).evaluate((node: HTMLLinkElement) => Boolean(node.sheet && !node.sheet.disabled))).toBe(
          true,
        );
      }
      expect(collapsibleRows).toBe(1);
      for (const rank of [24, 33, 37, 38, 56, 63, 79, 83, 101]) await expect(slot(rank)).toHaveCount(0);

      await web.getByTestId("rail-module-notes").tap();
      await expect.poll(() => noteTabs).toBe(1);
      await expect(web.getByTestId("notes-module")).toHaveCount(0);
      notes.release();
      const tablist = web.getByRole("tablist", { name: "文件分类" });
      await expect(tablist).toBeVisible();
      await expect(tablist).toHaveCSS("display", "grid");
      const tabs = tablist.getByRole("tab");
      await tabs.first().press("ArrowRight");
      await expect(tabs.nth(1)).toBeFocused();
      expect(await palette()).toEqual(activeColors);
      for (const rank of [22, 24, 27, 28, 29, 30, 57, 71, 76, 77, 78, 79, 102]) {
        await expect(slot(rank)).toHaveCount(1);
        expect(await slot(rank).evaluate((node: HTMLLinkElement) => Boolean(node.sheet && !node.sheet.disabled))).toBe(
          true,
        );
      }
      for (const rank of [20, 38, 56, 101]) await expect(slot(rank)).toHaveCount(0);

      await web.getByTestId("rail-module-ledger").tap();
      await expect.poll(() => pageBodies).toBe(1);
      const book = web.getByTestId("ledger-module");
      await expect(book).toHaveCount(0);
      ledger.release();
      const failure = web.getByRole("status").filter({ hasText: "账本加载失败" });
      await expect(failure).toBeVisible();
      await expect(slot(20)).toHaveCount(0);
      await expect(book).toHaveCount(0);
      await failure.getByRole("button", { name: "重试" }).press("Enter");
      await expect(book.locator(".hu-page-body[data-empty]")).toHaveCSS("display", "flex");
      await expect(book.locator(".hu-page")).toHaveCSS("flex-direction", "column");
      await expect(slot(20)).toHaveCount(1);
      expect(pageBodies).toBe(2);
      await book.getByRole("button", { name: "创建第一个账本" }).press("Enter");
      await expect(web.getByRole("dialog", { name: "新建账本" }).getByLabel("账本名称")).toBeFocused();
      await web.keyboard.press("Escape");
      await expect(web.getByRole("dialog", { name: "新建账本" })).toBeHidden();

      await expect(slot(83)).toHaveCount(0);
      await web.getByTestId("rail-module-safe").tap();
      const retrySafe = web.getByRole("status").filter({ hasText: "保险箱加载失败" });
      await expect(retrySafe).toBeVisible();
      expect(details).toBe(1);
      await expect(slot(83)).toHaveCount(0);
      await expect(web.getByTestId("safe-module")).toHaveCount(0);
      await retrySafe.getByRole("button", { name: "重试" }).press("Enter");
      await expect(web.getByTestId("safe-module")).toBeVisible();
      expect(details).toBe(2);
      await expect(slot(83)).toHaveCount(1);
      expect(await slot(83).evaluate((node: HTMLLinkElement) => Boolean(node.sheet && !node.sheet.disabled))).toBe(
        true,
      );
    } finally {
      ledger.release();
      notes.release();
      notification.release();
      tasks.release();
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});

test("A14 首页网格首帧可读，自定义样式失败可重试，取消后不挂载迟到的手柄", async () => {
  const desktop = await openApp({}, withPluginChoices({ tasks: true, notes: true }));
  try {
    await engineReady(desktop.page);
    const { link } = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "看板操作样式");
    const browser = await chromium.launch();
    const retry = hold();
    try {
      const web = await browser.newPage({
        viewport: { width: 1440, height: 930 },
        hasTouch: true,
        reducedMotion: "reduce",
      });
      await connectWebWorkbench(web, link);
      const board = web.getByTestId("home-dashboard");
      const grid = board.locator(".hu-dashboard-grid");
      const card = board.locator('[data-instance-id="default-focus"]');
      const controls = card.locator(".hu-dashboard-card-controls");
      const resize = card.locator(".react-resizable-handle-se");
      const edit = web.getByTestId("home-customize");
      await expect(card).toBeVisible({ timeout: 30_000 });
      const imageBehavior = () =>
        card.locator(".hu-dashboard-widget").evaluate((widget) => {
          const image = document.createElement("img");
          widget.append(image);
          try {
            const style = getComputedStyle(image);
            return [style.pointerEvents, style.userSelect];
          } finally {
            image.remove();
          }
        });
      expect(await imageBehavior()).toEqual(["auto", "auto"]);
      await expect(grid).toHaveCSS("position", "relative");
      await expect(grid).toHaveCSS("transition-duration", "0s");
      await web.emulateMedia({ reducedMotion: "no-preference" });
      await expect(grid).toHaveCSS("transition-property", "height");
      await expect(grid).toHaveCSS("transition-duration", "0.2s");
      await web.emulateMedia({ reducedMotion: "reduce" });
      await expect(grid).toHaveCSS("transition-duration", "0s");
      await expect(resize).toBeHidden();
      await expect(controls).toHaveCount(0);
      const original = await grid.elementHandle();
      let attempts = 0;
      let href = "";
      await web.route(/\.css(?:\?.*)?$/, async (route) => {
        const response = await route.fetch();
        if ((await response.text()).includes(".hu-dashboard-card-controls")) {
          href = route.request().url();
          if (++attempts === 1) {
            await route.abort("failed");
            return;
          }
          await retry.ready;
        }
        await route.fulfill({ response });
      });
      await edit.press("Enter");
      const failure = board.getByRole("status").filter({ hasText: "看板调整控件加载失败" });
      await expect(failure).toBeVisible();
      expect(attempts).toBe(1);
      await expect(controls).toHaveCount(0);
      await expect(resize).toBeHidden();
      await failure.getByRole("button", { name: "重试" }).tap();
      await expect.poll(() => attempts).toBe(2);
      await expect(controls).toHaveCount(0);
      await expect(resize).toBeHidden();
      await board.getByTestId("home-dashboard-cancel").press("Enter");
      await expect(edit).toBeFocused();
      retry.release();
      await expect
        .poll(() => web.evaluate((url) => [...document.styleSheets].some((s) => s.href === url && !s.disabled), href))
        .toBe(true);
      await expect(controls).toHaveCount(0);
      await expect(resize).toBeHidden();
      await edit.press("Enter");
      await expect(controls).toHaveCSS("display", "flex");
      await expect(resize).toBeVisible();
      await expect(resize).toHaveCSS("touch-action", "none");
      await expect(resize).toHaveCSS("width", "24px");
      await expect(grid).toHaveCSS("transition-duration", "0s");
      await expect(card.locator("[data-dashboard-drag]")).toHaveAccessibleDescription(/聚焦手柄后可按方向键移动/);
      await web.setViewportSize({ width: 550, height: 930 });
      await expect(card.locator("[data-dashboard-drag]")).toHaveAccessibleDescription(/触屏长按手柄/);
      await expect(resize).toBeHidden();
      await expect(card.getByRole("button", { name: "下移 专注" })).toBeVisible();
      await board.getByTestId("home-dashboard-cancel").press("Enter");
      await expect(edit).toBeFocused();
      expect(await imageBehavior()).toEqual(["auto", "auto"]);
      expect(await original.evaluate((node) => node.isConnected)).toBe(true);
      expect(attempts).toBe(2);
    } finally {
      retry.release();
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
