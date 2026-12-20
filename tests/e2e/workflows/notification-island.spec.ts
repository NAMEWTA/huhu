import { expect, test, type Locator } from "@playwright/test";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { boot } from "../../../apps/engine/src/boot.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { webKeyLink, type AccessKeyCreateResult, type PublicHostStatus } from "../../../packages/contracts/src/public-host.js";
import type { Notification } from "../../../packages/kernel/src/notifications.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { rmTree } from "../helpers/launch.js";
import { seedIslandNotices } from "../helpers/notification-island.js";
import { connectWebWorkbench, engineCall } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

const centered = async (target: Locator) => {
  await expect
    .poll(() =>
      target.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return Math.abs(rect.left + rect.width / 2 - window.innerWidth / 2);
      }),
    )
    .toBeLessThan(1);
};

test("顶部通知灵动岛在桌面和触屏居中，开合不写，操作后重开与刷新可回读", async ({ browser }, info) => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-island-"));
  const vaultPath = path.join(root, "山海笔记-长名称的资料库仍然可以使用搜索和导航");
  const device = path.join(root, "device");
  mkdirSync(device);
  seedPluginPreferences(vaultPath, { tasks: true });
  const first = seedIslandNotices(vaultPath);
  const engine = await boot({
    vaultPath,
    desktopUserData: device,
    create: true,
    moduleCredentialProtection: new TestProtection(device),
    webAssetsDir: path.resolve(import.meta.dirname, "../../../apps/web/dist"),
  });
  try {
    const status = await engineCall<PublicHostStatus>(engine, "host.configure", { enabled: true, bind: "127.0.0.1", port: 0 });
    const read = () => engineCall<Notification[]>(engine, "notifications.list", {});
    for (const touch of [true, false]) {
      const page = await browser.newPage({ viewport: touch ? { width: 320, height: 600 } : { width: 1280, height: 800 }, hasTouch: touch, isMobile: touch, locale: "zh-CN" });
      try {
        const key = await engineCall<AccessKeyCreateResult>(engine, "access.keys.create", { name: "灵动岛测试", purpose: "web" });
        const link = webKeyLink(status, key.token);
        if (!link) throw new Error("缺少测试 Web 入口");
        await connectWebWorkbench(page, link);
        const trigger = page.getByTestId("window-titlebar").getByTestId("bell");
        const panel = page.getByTestId("notification-panel");
        await expect(trigger).toHaveAccessibleName("通知，2 条未读");
        await centered(trigger);
        await expect(page.getByTestId("bell")).toHaveCount(1);
        const titlebar = page.getByTestId("window-titlebar");
        const vault = titlebar.getByTestId("vault-name");
        await expect(vault).toHaveAttribute("title", path.basename(vaultPath));
        expect(await vault.evaluate((node) => node.getBoundingClientRect().right)).toBeLessThan((await trigger.boundingBox())!.x);
        await titlebar.getByTestId("workbench-nav-button").click({ trial: true });
        await titlebar.getByTestId("search-toggle").click({ trial: true });
        await titlebar.screenshot({ path: info.outputPath(touch ? "touch-bar.png" : "wide-bar.png"), animations: "disabled" });
        if (touch) {
          expect((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(44);
          await trigger.tap();
        } else await trigger.press("Enter");
        await expect(panel).toHaveAttribute("data-side", "top");
        await expect(panel.getByTestId("notice-item")).toHaveCount(3);
        await centered(panel);
        await panel.evaluate((node) => Promise.allSettled(node.getAnimations({ subtree: true }).map((a) => a.finished)));
        expect(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth && node.getBoundingClientRect().bottom <= innerHeight)).toBe(true);
        await page.screenshot({ path: info.outputPath(touch ? "touch.png" : "wide.png") });
        if (!touch) await panel.screenshot({ path: info.outputPath("notification-island.png") });
        if (touch) {
          await page.setViewportSize({ width: 320, height: 240 });
          await panel.getByTestId("notice-item").last().scrollIntoViewIfNeeded();
          await expect(panel.getByTestId("notice-item").last()).toBeInViewport();
          await panel.getByRole("button", { name: "关闭通知" }).tap();
        } else await page.keyboard.press("Escape");
        await expect(panel).toBeHidden();
        await expect(trigger).toBeFocused();
        expect((await read()).filter((n) => !n.read)).toHaveLength(2);
        if (touch) continue;

        await page.getByRole("button", { name: "切换明暗主题" }).click();
        await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
        await centered(trigger);
        await trigger.press("Space");
        await centered(panel);
        await page.screenshot({ path: info.outputPath("dark.png"), animations: "disabled" });
        await panel.getByTestId("notice-item").filter({ hasText: first.title }).click();
        await expect(panel).toBeHidden();
        await expect.poll(async () => (await read()).find((n) => n.id === first.id)?.read).toBe(true);
        await expect(trigger).toHaveAccessibleName("通知，1 条未读");
        await trigger.click();
        await panel.getByRole("button", { name: "清除已读" }).click();
        await expect(panel.getByTestId("notice-item")).toHaveCount(1);
        await expect(panel.getByTestId("notice-item")).toHaveAttribute("data-read", "false");
        await panel.getByRole("button", { name: "全部标为已读" }).click();
        await expect(panel.getByTestId("notice-item")).toHaveAttribute("data-read", "true");
        await panel.getByTestId("notice-open-health").click();
        await expect(page.getByRole("combobox", { name: "通知状态" })).toBeVisible();
        await expect(panel).toBeHidden();
        await page.reload();
        await engineReady(page);
        await expect(trigger).toHaveAccessibleName("通知，0 条未读");
        await trigger.click();
        await expect(panel.getByTestId("notice-item")).toHaveCount(1);
        await panel.getByRole("button", { name: "清除已读" }).click();
        await expect(panel.getByText("没有通知")).toBeVisible();
        await page.mouse.click(12, 450);
        await expect(panel).toBeHidden();
        expect(await read()).toEqual([]);
      } finally {
        await page.close();
      }
    }
  } finally {
    await engine.shutdown();
    rmTree(root);
  }
});
