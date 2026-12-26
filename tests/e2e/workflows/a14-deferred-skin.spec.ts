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
  const desktop = await openApp({}, withPluginChoices({ tasks: true }));
  try {
    await engineReady(desktop.page);
    const { link } = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "按需样式");
    const browser = await chromium.launch();
    const notification = hold(),
      tasks = hold();
    try {
      const web = await browser.newPage({
        hasTouch: true,
        viewport: { width: 1280, height: 900 },
        reducedMotion: "reduce",
      });
      await connectWebWorkbench(web, link);
      await expect(web.getByTestId("home-dashboard")).toBeVisible({ timeout: 30_000 });
      const slot = (rank: number) => web.locator('link[data-huhu-style-slot="' + rank + '"]');
      for (const rank of [33, 34, 41, 61, 81, 82, 101]) await expect(slot(rank)).toHaveCount(0);
      let panels = 0,
        selections = 0;
      await web.route(/\.css(?:\?.*)?$/, async (route) => {
        const rank = await web.evaluate(
          (url) =>
            [...document.querySelectorAll<HTMLLinkElement>("link[data-huhu-style-slot]")].find(
              (node) => node.href === url,
            )?.dataset.huhuStyleSlot,
          route.request().url(),
        );
        if (rank === "61" && ++panels === 1) {
          await notification.ready;
          await route.abort("failed");
          return;
        }
        if (rank === "34") {
          selections++;
          await tasks.ready;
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
      await expect(slot(61)).toHaveCount(0);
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
      await web.keyboard.press("Escape");
      await expect(panel).toBeHidden();

      await web.getByTestId("rail-module-tasks").tap();
      await expect.poll(() => selections).toBe(1);
      await expect(web.getByTestId("tasks-module")).toHaveCount(0);
      tasks.release();
      await expect(web.getByTestId("tasks-module")).toBeVisible();
      await expect(web.locator(".hu-quick-entry > .hu-entry-form")).toHaveCSS("border-radius", "11px");
      for (const rank of [34, 41, 61, 81, 82]) {
        await expect(slot(rank)).toHaveCount(1);
        expect(await slot(rank).evaluate((node: HTMLLinkElement) => Boolean(node.sheet && !node.sheet.disabled))).toBe(
          true,
        );
      }
      for (const rank of [33, 101]) await expect(slot(rank)).toHaveCount(0);
    } finally {
      notification.release();
      tasks.release();
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
