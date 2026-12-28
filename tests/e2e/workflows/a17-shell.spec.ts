import { type Page, chromium, expect, test } from "@playwright/test";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test("A17 合并顶栏、悬浮侧栏与窄屏状态：真实桌面和独立 Web", async () => {
  test.setTimeout(180_000);
  const desktop = await test.step("A17-01-desktop-open", () =>
    openOwnedApp({}, withPluginChoices({ tasks: true, notes: true, mcp: false })));
  try {
    const resize = async (width: number, height: number) => {
      await desktop.app.evaluate(
        ({ BrowserWindow }, [width, height]) => {
          const win = BrowserWindow.getAllWindows()[0]!;
          win.setMinimumSize(320, 500);
          win.setContentSize(width, height);
        },
        [width, height] as const,
      );
      await expect.poll(() => desktop.page.evaluate(() => innerWidth)).toBe(width);
    };
    await test.step("A17-02-desktop-journey", async () => {
      await engineReady(desktop.page);
      await shellJourney(desktop.page, resize);
    });
    const link = await test.step("A17-03-web-host-access", async () =>
      createWebAccess(desktop.page, await startLocalHost(desktop.page), "A17 工作台夹具"));
    const browser = await test.step("A17-04-web-browser-open", () => chromium.launch());
    try {
      const web = await test.step("A17-05-web-connect", async () => {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
        await connectWebWorkbench(page, link.link);
        return page;
      });
      await test.step("A17-06-web-journey", () =>
        shellJourney(web, (width, height) => web.setViewportSize({ width, height })));
    } finally {
      await test.step("A17-07-web-browser-close", () => browser.close());
    }
  } finally {
    await test.step("A17-08-desktop-close", () => desktop.close());
  }
});

async function shellJourney(page: Page, resize: (width: number, height: number) => Promise<void>) {
  await resize(1280, 840);
  const title = page.getByTestId("window-titlebar");
  const trigger = title.getByTestId("workbench-nav-button");
  await expect(title.getByTestId("workbench-tabs")).toBeVisible();
  await expect(page.getByRole("button", { name: "Huhu 应用菜单" })).toHaveCount(1);
  await expect(title.getByTestId("theme-toggle")).toBeVisible();
  await expect(page.locator("footer").getByTestId("engine-state")).toHaveText("引擎就绪");
  const area = page.locator(".shell-module-row");
  const before = await area.boundingBox();
  await trigger.click();
  const pin = page.getByRole("button", { name: "固定侧栏", exact: true });
  await expect(pin).toBeVisible();
  expect(await area.boundingBox()).toEqual(before);
  await pin.click();
  await expect.poll(async () => (await area.boundingBox())!.x).toBeGreaterThan(before!.x);
  await page.getByRole("button", { name: "取消固定侧栏" }).click();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(await area.boundingBox()).toEqual(before);
  await resize(390, 800);
  await trigger.click();
  const drawer = page.getByTestId("workbench-drawer");
  const mcp = drawer.getByRole("button", { name: /^MCP .*管理插件未运行/ });
  await expect(mcp).toBeVisible();
  await expect(drawer.getByRole("button", { name: "快捷键", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await mcp.click();
  await expect(drawer).toHaveCount(0);
  await expect(page.locator('.shell-page-surface > [data-layer="active"]')).toHaveAttribute("data-pane", "plugins");
  await resize(1280, 840);
  await title.getByRole("button", { name: "huhu workbench 首页" }).click();
  await expect(page.getByTestId("home-dashboard")).toBeVisible();
}
