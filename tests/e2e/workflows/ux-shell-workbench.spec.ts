import { chromium, expect, test, type Page, type Route } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function checkViewport(page: Page) {
  const width = page.viewportSize()!.width;
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  for (const selector of [".shell-web-access-card", ".shell-window-titlebar-content", ".shell-status-bar", ".hu-breadcrumb-bar", '[data-testid="notification-panel"]']) {
    const element = page.locator(selector);
    if (!(await element.isVisible())) continue;
    const box = (await element.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  }
}

test("UX04 Electron 窗口下限、快速收集与干净资料库无重载切换", async () => {
  const desktop = await openApp({}, withPluginChoices({ inbox: true }));
  const next = await mkdtemp(path.join(tmpdir(), "huhu-shell-switch-"));
  const { app, page } = desktop;
  try {
    await engineReady(page);
    const minWidth = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.getMinimumSize()[0]);
    expect(minWidth).toBe(820);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(819, 720));
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(820);
    const rail = page.getByRole("navigation", { name: "功能图标栏" });
    await expect(rail).toHaveCount(0);
    await page.getByTestId("workbench-nav-button").click();
    await expect(page.getByTestId("workbench-drawer")).toBeVisible();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(821, 720));
    await expect(page.getByTestId("workbench-nav-button")).toBeFocused();
    await expect(rail).toHaveCSS("width", "37px");
    await expect(page.getByTestId("section-nav-button")).toHaveCount(0);

    const modal = page.getByTestId("quick-capture");
    const text = modal.getByRole("textbox", { name: "快速捕获内容" });
    await page.getByTestId("capture-trigger").click();
    await expect(modal.getByTestId("quick-capture-save")).toBeDisabled();
    await text.fill("UX04 桌面收集内容");
    await text.press("Shift+Enter");
    await expect(text).toHaveValue("UX04 桌面收集内容\n");
    await text.press("Backspace");
    await page.keyboard.press("Escape");
    await expect(modal).toHaveCount(0);
    await expect(page.getByTestId("capture-trigger")).toBeFocused();
    await page.keyboard.press("Control+Shift+n");
    await expect(text).toHaveValue("UX04 桌面收集内容");

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let writes = 0;
    const holdCapture = async (route: Route) => {
      if (route.request().method() === "POST" && route.request().postDataJSON()?.capability === "inbox.capture") {
        writes += 1;
        await gate;
      }
      await route.continue();
    };
    await page.route("**/api/v1/call", holdCapture);
    try {
      const save = modal.getByTestId("quick-capture-save");
      await save.click();
      await expect.poll(() => writes).toBe(1);
      await expect(save).toHaveAttribute("aria-busy", "true");
      await page.keyboard.press("Escape");
      await expect(modal).toBeVisible();
      release();
      await expect(modal).toHaveCount(0);
      const toast = page.locator("[data-sonner-toast]").filter({ hasText: "已收集到收件箱" });
      await expect(toast).toHaveCount(1);
      await toast.getByRole("button", { name: "查看", exact: true }).click();
      await expect(page.getByTestId("inbox-pane")).toBeVisible();
      await expect(page.getByText("UX04 桌面收集内容", { exact: true }).first()).toBeVisible();
      expect(writes).toBe(1);
    } finally {
      release();
      await page.unrouteAll({ behavior: "wait" });
    }

    await page.evaluate(() => {
      document.documentElement.dataset.ux04Document = "same-document";
    });
    await app.evaluate(({ dialog }, target) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] });
    }, next);
    await page.getByRole("button", { name: "切换资料库", exact: true }).click();
    await page.getByTestId("vault-open-other").click();
    await expect.poll(() => page.evaluate(async () => (await window.huhuHost.vault.state()).path)).toBe(next);
    await expect(page.getByTestId("vault-name")).toContainText(path.basename(next));
    await engineReady(page);
    await expect(page.getByTestId("svault-switch-dialog")).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-ux04-document", "same-document");

    await page.getByRole("button", { name: "切换资料库", exact: true }).click();
    await page
      .getByTestId("vault-recent-item")
      .filter({ hasText: path.basename(desktop.vault) })
      .click();
    try {
      await expect.poll(() => page.evaluate(async () => (await window.huhuHost.vault.state()).path)).toBe(desktop.vault);
    } catch (cause) {
      const observation = await page.evaluate(async () => ({
        vaultPath: (await window.huhuHost.vault.state()).path,
        menu: document.querySelector('[data-testid="vault-menu"]')?.closest(".hu-anchored-popover")?.getAttribute("data-closing"),
        dialog: document.querySelector('[data-testid="svault-switch-dialog"]')?.textContent,
        alerts: [...document.querySelectorAll('[role="alert"]')].map(({ textContent }) => textContent),
      }));
      await test.info().attach("recent-vault-switch-state", { contentType: "application/json", body: JSON.stringify(observation) });
      throw cause;
    }
    await expect(page.getByTestId("vault-name")).toHaveText(path.basename(desktop.vault));
    await engineReady(page);
    await expect(page.locator("html")).toHaveAttribute("data-ux04-document", "same-document");
  } finally {
    await desktop.close();
    await rm(next, { recursive: true, force: true });
  }
});

test("UX04 公开 Web 300／320／390 安全布局、导览命中和 819／820／821 断点", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp();
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "小屏工作台验收");
    const key = new URLSearchParams(new URL(access.link).hash.slice(1)).get("key")!;
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 720 } });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(access.origin);
      const field = page.getByLabel("网页访问密钥", { exact: true });
      await expect(field).toBeFocused();
      await checkViewport(page);
      await page.setViewportSize({ width: 320, height: 210 });
      const login = page.locator(".shell-web-access");
      await expect.poll(() => login.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
      await page.route("**/api/v1/session", (route) => route.fulfill({ status: 401 }), { times: 1 });
      await field.fill("invalid-fixture");
      await field.press("Enter");
      await expect(login.getByRole("alert")).toContainText("无效或已撤销");
      await expect(field).toHaveValue("");
      await expect(field).toBeFocused();
      await expect(field).toBeInViewport({ ratio: 1 });
      await checkViewport(page);
      await field.fill(key);
      await page.getByRole("button", { name: "显示密钥", exact: true }).tap();
      await expect(field).toHaveAttribute("type", "text");
      await page.getByRole("button", { name: "隐藏密钥", exact: true }).tap();
      await page.getByRole("button", { name: "登录", exact: true }).tap();
      await engineReady(page);
      const nav = page.getByTestId("workbench-nav-button");
      const drawer = page.getByTestId("workbench-drawer");
      const rail = page.getByRole("navigation", { name: "功能图标栏" });
      for (const width of [300, 320, 390]) {
        await page.setViewportSize({ width, height: 720 });
        await checkViewport(page);
        await expect(page.getByTestId("home-dashboard")).toBeVisible();
        await expect(page.getByRole("button", { name: "切换资料库" })).toHaveCount(0);
        await nav.tap();
        await drawer.getByRole("button", { name: "工作台导览" }).tap();
        const tip = page.getByTestId("workbench-tour").getByRole("button", { name: "转到第1页" });
        await expect.poll(async () => (await tip.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(44);
        await expect.poll(async () => (await tip.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
        await page.getByTestId("tour-skip").tap();
        await page.getByTestId("bell").tap();
        await expect(page.getByTestId("notification-panel")).toBeVisible();
        await checkViewport(page);
        await page.getByRole("button", { name: "关闭通知", exact: true }).tap();
      }
      for (const width of [819, 820, 821, 820, 819]) {
        await page.setViewportSize({ width, height: 720 });
        await checkViewport(page);
        if (width === 821) {
          await expect(rail).toHaveCSS("width", "53px");
          await rail.locator('[aria-current="page"]').focus();
        } else {
          await expect(rail).toHaveCount(0);
          await expect(nav).toBeEnabled();
        }
      }
      await expect(nav).toBeFocused();
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});

test("U16 触屏底行加号保持命中，短窗菜单末项可滚动选择并归焦", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp({}, withPluginChoices({ tasks: true, inbox: true, ledger: true }));
  try {
    await engineReady(desktop.page);
    await call(desktop.page, "ledger.books.create", { name: "短窗", defaultCurrency: "CNY", firstAccount: { name: "现金" } });
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "短窗快捷操作");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 680 } });
      await page.goto(access.link);
      await engineReady(page);
      const bar = page.locator(".hu-breadcrumb-bar");
      const trigger = bar.getByTestId("home-quick");
      const menu = bar.getByRole("menu", { name: "快捷操作" });
      for (const width of [320, 390, 768, 820]) {
        await page.setViewportSize({ width, height: 680 });
        await checkViewport(page);
        for (const id of ["capture-trigger", "theme-toggle", "bell", "home-quick"]) {
          const control = bar.getByTestId(id);
          await expect(control).toBeInViewport({ ratio: 1 });
          await expect
            .poll(() =>
              control.evaluate((button) => {
                const { left, right, top, bottom, width, height } = button.getBoundingClientRect();
                return width >= 44 && height >= 44 && [left + 2, (left + right) / 2, right - 2].every((x) => [top + 2, (top + bottom) / 2, bottom - 2].every((y) => button.contains(document.elementFromPoint(x, y))));
              }),
            )
            .toBe(true);
        }
        await trigger.tap();
        await expect(menu.getByRole("menuitem", { name: "快速捕获" })).toBeFocused();
        await expect(menu.getByRole("menuitem", { name: "记一笔" })).toBeVisible();
        expect(await menu.getByRole("menuitem").evaluateAll((items) => items.every((item) => item.getBoundingClientRect().height >= 44))).toBe(true);
        await page.keyboard.press("Escape");
        await expect(trigger).toBeFocused();
        await expect(menu).toHaveCount(0);
        await expect(trigger).toHaveCSS("height", "44px");
      }
      await page.setViewportSize({ width: 320, height: 210 });
      await trigger.tap();
      await expect.poll(() => menu.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
      await page.keyboard.press("End");
      const last = menu.getByRole("menuitem").last();
      await expect(last).toHaveText("记一笔");
      await expect(last).toBeFocused();
      await expect(last).toBeInViewport({ ratio: 1 });
      await expect.poll(() => menu.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
      await last.tap();
      await page.setViewportSize({ width: 390, height: 720 });
      await expect(page.getByTestId("ledger-record-form").getByLabel("事项")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});

test("UI07 Electron 看板卡片两面点击与键盘共用同一个参数按钮", async () => {
  const desktop = await openApp({});
  const { page } = desktop;
  try {
    await engineReady(page);
    await page.getByTestId("home-customize").click();
    await page.getByRole("button", { name: "添加卡片", exact: true }).click();
    const catalog = page.getByRole("dialog", { name: "添加卡片" });
    const card = catalog.getByRole("article", { name: "专注", exact: true });
    const flip = card.getByRole("button", { name: "查看 专注 的参数" });
    const front = card.getByRole("heading", { name: "专注", exact: true });
    const back = card.getByText("专注 · 参数", { exact: true });
    await front.click();
    await expect(flip).toHaveAttribute("aria-pressed", "true");
    await expect(flip).toBeFocused();
    await back.click();
    await expect(flip).toHaveAttribute("aria-pressed", "false");
    await expect(flip).toBeFocused();
    await page.keyboard.press("Space");
    await expect(flip).toHaveAttribute("aria-pressed", "true");
    await expect(card.getByRole("button", { name: "已添加 专注", exact: true })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(catalog).not.toBeVisible();
    await page.getByRole("button", { name: "取消编辑", exact: true }).click();
  } finally {
    await desktop.close();
  }
});
