import { chromium, expect, test } from "@playwright/test";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { cardSettingsJourney } from "../helpers/dashboard-card-settings.js";

test("B15 卡片设置分区与整板撤销：真实桌面和独立 Web", async () => {
  test.setTimeout(180_000);
  const desktop = await test.step("B15-01-desktop-open", () =>
    openOwnedApp({}, withPluginChoices({ tasks: true, notes: true })));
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
    await test.step("B15-02-desktop-journey", () => cardSettingsJourney(desktop.page, resize, "桌面"));
    const link = await test.step("B15-03-web-host-access", async () =>
      createWebAccess(desktop.page, await startLocalHost(desktop.page), "B15 资料库卡片夹具"));
    const browser = await test.step("B15-04-web-browser-open", () => chromium.launch());
    try {
      const web = await test.step("B15-05-web-connect", async () => {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
        await connectWebWorkbench(page, link.link);
        return page;
      });
      await test.step("B15-06-web-journey", () =>
        cardSettingsJourney(web, (width, height) => web.setViewportSize({ width, height }), "网页"));
    } finally {
      await test.step("B15-07-web-browser-close", () => browser.close());
    }
  } finally {
    await test.step("B15-08-desktop-close", () => desktop.close());
  }
});
