import { chromium, expect, test, type Page } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady, waitForVaultSwitch } from "../knowledge/session-slow-bridge.js";

async function checkViewport(page: Page) {
  const width = page.viewportSize()!.width;
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  for (const selector of [
    ".shell-web-access-card",
    ".shell-window-titlebar-content",
    ".shell-status-bar",
    ".shell-title-docs",
    ".shell-title-tools",
    '[data-testid="notification-panel"]',
  ]) {
    const element = page.locator(selector);
    if (!(await element.isVisible())) continue;
    const box = (await element.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  }
}

test("UX04 Electron 窗口下限、快速收集与干净资料库无重载切换", async () => {
  const desktop = await openApp({}, withPluginChoices({}));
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
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    await expect(rail).toHaveCSS("width", coarse ? "53px" : "45px");
    await expect(page.getByTestId("section-nav-button")).toHaveCount(0);

    await page.keyboard.press("ControlOrMeta+Shift+n");
    const modal = page.getByTestId("quick-new-note");
    const field = modal.getByLabel("笔记名称");
    await expect(field).toBeFocused();
    await expect(modal.getByLabel("笔记模板")).toHaveValue("quick-note");
    await field.fill("桌面速记");
    const save = modal.getByRole("button", { name: "创建笔记" });
    let writes = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        request.url().endsWith("/api/v1/call") &&
        request.postDataJSON()?.capability === "notes.create"
      )
        writes++;
    });
    await save.dblclick();
    await expect(page.getByTestId("markdown-editor").first()).toContainText("下一步");
    expect(writes).toBe(1);

    await page.evaluate(() => {
      document.documentElement.dataset.ux04Document = "same-document";
    });
    await app.evaluate(({ dialog }, target) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] });
    }, next);
    await page.getByRole("button", { name: "切换资料库", exact: true }).click();
    await page.getByTestId("vault-open-other").click();
    await waitForVaultSwitch(page, next);
    await expect(page.getByTestId("svault-switch-dialog")).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-ux04-document", "same-document");

    await page.getByRole("button", { name: "切换资料库", exact: true }).click();
    await page
      .getByTestId("vault-recent-item")
      .filter({ hasText: path.basename(desktop.vault) })
      .click();
    await waitForVaultSwitch(page, desktop.vault);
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

test("U16 触屏全局新建加号保持命中，短窗菜单末项可滚动选择并归焦", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp({}, withPluginChoices({ tasks: true, ledger: true }));
  try {
    await engineReady(desktop.page);
    await call(desktop.page, "ledger.books.create", {
      name: "短窗",
      defaultCurrency: "CNY",
      firstAccount: { name: "现金" },
    });
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "短窗快捷操作");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 680 } });
      await page.goto(access.link);
      await engineReady(page);

      const trigger = page.getByTestId("global-create");
      const menu = page.getByRole("group", { name: "快捷新建" });
      for (const width of [320, 390, 768, 820]) {
        await page.setViewportSize({ width, height: 680 });
        await checkViewport(page);
        for (const id of ["theme-toggle", "bell", "global-create"]) {
          const control = page.getByTestId(id);
          await expect(control).toBeInViewport({ ratio: 1 });
          await expect
            .poll(() =>
              control.evaluate((button) => {
                const { left, right, top, bottom, width, height } = button.getBoundingClientRect();
                return (
                  width >= 44 &&
                  height >= 44 &&
                  [left + 2, (left + right) / 2, right - 2].every((x) =>
                    [top + 2, (top + bottom) / 2, bottom - 2].every((y) =>
                      button.contains(document.elementFromPoint(x, y)),
                    ),
                  )
                );
              }),
            )
            .toBe(true);
        }
        await trigger.tap();
        await expect(menu.getByRole("button", { name: "新建任务" })).toBeFocused();
        await expect(menu.getByRole("button", { name: "记一笔" })).toBeVisible();
        expect(
          await menu
            .getByRole("button")
            .evaluateAll((items) => items.every((item) => item.getBoundingClientRect().height >= 44)),
        ).toBe(true);
        await page.keyboard.press("Escape");
        await expect(trigger).toBeFocused();
        await expect(menu).toBeHidden();
        await expect(trigger).toHaveCSS("height", "44px");
      }
      await page.setViewportSize({ width: 320, height: 154 });
      await trigger.tap();
      await expect.poll(() => menu.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
      await page.keyboard.press("End");
      const last = menu.getByRole("button").last();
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
