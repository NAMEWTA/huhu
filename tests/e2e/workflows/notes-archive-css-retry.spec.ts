import { chromium, expect, test } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

test("A14 Web 档案首开样式失败，原页重试必须重新获取全部失败样式并在首次挂载前生效", async () => {
  test.setTimeout(120_000);
  const desktop = await openApp({}, withPluginChoices({ notes: true }));
  try {
    await engineReady(desktop.page);
    const { link, origin } = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "档案样式重试");
    const browser = await chromium.launch();
    const hold = Promise.withResolvers<void>();
    try {
      const web = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
      await connectWebWorkbench(web, link);
      await web.getByTestId("rail-module-notes").click();
      const open = web.getByTestId("notes-open-archives");
      await expect(open).toBeVisible();
      const home = web.getByTestId("archives-home");
      const probe = await web.evaluateHandle(() => {
        const mounts: { padding: string; styles: string[] }[] = [];
        const observer = new MutationObserver((changes) => {
          for (const change of changes) {
            for (const node of change.addedNodes) {
              if (!(node instanceof Element)) continue;
              const selector = '[data-testid="archives-home"]';
              const root = node.matches(selector) ? node : node.querySelector(selector);
              if (root) {
                mounts.push({
                  padding: getComputedStyle(root).scrollPaddingTop,
                  styles: [...document.styleSheets].flatMap((s) => (s.href && !s.disabled ? [s.href] : [])),
                });
              }
            }
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
        return { mounts, observer };
      });

      // Classify the real bytes, independent of Vite's chunk names. Shared sheets may already be warm.
      const failed = new Map<string, number>();
      let archive = "";
      await web.route(/\.css(?:\?.*)?$/, async (route) => {
        const url = route.request().url();
        if (new URL(url).origin !== origin) return route.continue();
        const attempts = failed.get(url);
        if (attempts) {
          failed.set(url, attempts + 1);
          await hold.promise;
          return route.continue();
        }
        const response = await route.fetch({ maxRedirects: 0 });
        const css = await response.text();
        const own = css.includes(".notes-archive-view");
        const shared =
          css.includes(".hu-swipe-row-scroller") ||
          (css.includes(".hu-master-detail{") && css.includes(".hu-master-detail-master{"));
        if (!response.ok() || (!own && !shared)) return route.fulfill({ response });
        if (own) archive = url;
        failed.set(url, 1);
        return route.abort("failed");
      });
      await open.click();
      const failure = web.getByRole("alert").filter({ hasText: "无法加载档案视图" });
      await expect(failure).toBeVisible();
      expect(failed.get(archive)).toBe(1);
      await expect(home).toHaveCount(0);
      await failure.getByRole("button", { name: "重试" }).click();
      await expect.poll(() => [...failed.values()]).toEqual([...failed.keys()].map(() => 2));
      await expect(home).toHaveCount(0);
      expect(await probe.evaluate(({ mounts }) => mounts.length)).toBe(0);
      hold.resolve();
      await expect(home).toBeVisible();
      await expect(home).toHaveCSS("scroll-padding-top", "12px");
      await expect(failure).toHaveCount(0);
      const mounts = await probe.evaluate(({ mounts, observer }) => {
        observer.disconnect();
        return mounts;
      });
      expect(mounts).toHaveLength(1);
      expect(mounts[0]?.padding).toBe("12px");
      for (const [url, attempts] of failed) {
        expect(attempts).toBe(2);
        expect(mounts[0]?.styles.filter((href) => href === url)).toHaveLength(1);
      }
    } finally {
      hold.resolve();
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
