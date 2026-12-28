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
  const desktop = await openApp({}, withPluginChoices({ tasks: true, notes: true, ledger: true }));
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
      for (const rank of [20, 22, 24, 27, 33, 34, 38, 41, 56, 59, 61, 62, 79, 81, 82, 101])
        await expect(slot(rank)).toHaveCount(0);
      let panels = 0,
        collapsibleRows = 0,
        selections = 0,
        noteTabs = 0,
        pageBodies = 0;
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
      for (const rank of [22, 27, 34, 41, 59, 61, 81, 82]) {
        await expect(slot(rank)).toHaveCount(1);
        expect(await slot(rank).evaluate((node: HTMLLinkElement) => Boolean(node.sheet && !node.sheet.disabled))).toBe(
          true,
        );
      }
      expect(collapsibleRows).toBe(1);
      for (const rank of [24, 33, 38, 56, 79, 101]) await expect(slot(rank)).toHaveCount(0);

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
      for (const rank of [22, 24, 27, 76, 77, 78, 79]) {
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
