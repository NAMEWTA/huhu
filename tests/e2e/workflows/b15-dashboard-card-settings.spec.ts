import { chromium, expect, test } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { cardSettingsJourney } from "../helpers/dashboard-card-settings.js";

test("B15 卡片设置分区与整板撤销：真实桌面和独立 Web", async () => {
  test.setTimeout(180_000);
  const desktop = await openApp({}, withPluginChoices({ tasks: true, notes: true }));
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
    await cardSettingsJourney(desktop.page, resize, "桌面");
    const link = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "B15 资料库卡片夹具");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
      await connectWebWorkbench(web, link.link);
      await cardSettingsJourney(web, (width, height) => web.setViewportSize({ width, height }), "网页");
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
