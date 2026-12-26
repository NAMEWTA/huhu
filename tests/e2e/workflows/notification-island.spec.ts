import { expect, test, type Locator } from "@playwright/test";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { boot } from "../../../apps/engine/src/boot.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import {
  webKeyLink,
  type AccessKeyCreateResult,
  type PublicHostStatus,
} from "../../../packages/contracts/src/public-host.js";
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

async function checkIslandTheme(panel: Locator, mode: "light" | "dark") {
  const readings = await panel.evaluate(async (node) => {
    const root = document.documentElement;
    const original = root.getAttribute("data-theme");
    const bell = document.querySelector('[data-testid="bell"]')!;
    const probe = document.createElement("span");
    node.append(probe);
    const color = (name: string) => {
      probe.style.color = `var(--${name})`;
      return getComputedStyle(probe).color;
    };
    try {
      await document.fonts.ready;
      const results = [];
      for (const theme of ["claude", "apple", "notion", "vercel"]) {
        root.dataset.theme = theme;
        await Promise.allSettled(bell.getAnimations().map((animation) => animation.finished));
        const style = getComputedStyle(node);
        const elements = [bell, node, ...node.querySelectorAll("h2, button, strong, small, time, p")];
        results.push({
          theme,
          scheme: style.colorScheme,
          surface: style.backgroundColor === color("panel"),
          count: getComputedStyle(bell).color === color("accent-text"),
          badge: getComputedStyle(node.querySelector(".shell-notice-icon")!).backgroundColor === color("accent-soft"),
          typography: elements.every(
            (element) => getComputedStyle(element).fontFamily === getComputedStyle(document.body).fontFamily,
          ),
          font: style.fontFamily,
        });
      }
      return results;
    } finally {
      probe.remove();
      if (original === null) root.removeAttribute("data-theme");
      else root.dataset.theme = original;
    }
  });
  for (const reading of readings) {
    expect(reading, `${reading.theme} / ${mode}`).toMatchObject({
      scheme: mode,
      surface: true,
      count: true,
      badge: true,
      typography: true,
    });
    expect(reading.font).toContain("Noto Sans SC Variable");
  }
}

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
    const status = await engineCall<PublicHostStatus>(engine, "host.configure", {
      enabled: true,
      bind: "127.0.0.1",
      port: 0,
    });
    const read = () => engineCall<Notification[]>(engine, "notifications.list", {});
    for (const touch of [true, false]) {
      const page = await browser.newPage({
        viewport: touch ? { width: 320, height: 600 } : { width: 1280, height: 800 },
        hasTouch: touch,
        isMobile: touch,
        locale: "zh-CN",
      });
      try {
        const key = await engineCall<AccessKeyCreateResult>(engine, "access.keys.create", {
          name: "灵动岛测试",
          purpose: "web",
        });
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
        await expect(vault).toBeVisible();
        const [bar, name, bell] = await Promise.all([
          titlebar.boundingBox(),
          vault.boundingBox(),
          trigger.boundingBox(),
        ]);
        if (!bar || !name || !bell) throw new Error("标题栏、资料库名或通知未显示");
        await info.attach(touch ? "touch-title-geometry" : "wide-title-geometry", {
          body: JSON.stringify({ bar, name, bell }),
          contentType: "application/json",
        });
        expect(name.x).toBeGreaterThanOrEqual(bar.x);
        expect(name.x + name.width).toBeLessThanOrEqual(bar.x + bar.width);
        expect(name.y + name.height).toBeLessThanOrEqual(bar.y + bar.height);
        if (touch) {
          // The 320px workbench puts the document strip below the centered island.
          expect(name.y).toBeGreaterThanOrEqual(bell.y + bell.height);
          expect(Math.min(bell.width, bell.height)).toBeGreaterThanOrEqual(44);
          const label = vault.locator("span").last();
          await expect(label).toHaveCSS("text-overflow", "ellipsis");
          expect(await label.evaluate((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth)).toBe(true);
        } else {
          expect(name.x + name.width).toBeLessThan(bell.x);
          expect(Math.max(name.y, bell.y)).toBeLessThan(Math.min(name.y + name.height, bell.y + bell.height));
        }
        await titlebar.getByTestId("workbench-nav-button").click({ trial: true });
        await titlebar.getByTestId("search-toggle").click({ trial: true });
        await page.evaluate(() => document.fonts.ready);
        await expect(trigger).toHaveAttribute("data-notification-trigger", "unread");
        expect(
          await trigger.evaluate((button) => {
            const swatch = document.createElement("span");
            swatch.style.backgroundColor = "var(--accent-soft)";
            button.append(swatch);
            const matches =
              getComputedStyle(button, "::before").backgroundColor === getComputedStyle(swatch).backgroundColor;
            swatch.remove();
            return matches;
          }),
        ).toBe(true);
        await titlebar.screenshot({
          path: info.outputPath(touch ? "touch-bar.png" : "wide-bar.png"),
          animations: "disabled",
        });
        // The cold mark and first native opening are observed, not sampled after an artificial delay.
        const coldPanelOwners = await page.evaluate(() => {
          const hasIcon = (rules: CSSRuleList): boolean =>
            Array.from(rules).some(
              (rule) =>
                (rule instanceof CSSStyleRule && rule.selectorText === ".shell-notice-icon") ||
                ("cssRules" in rule && hasIcon((rule as CSSGroupingRule).cssRules)),
            );
          const ownSheets = () => Array.from(document.styleSheets).filter((sheet) => hasIcon(sheet.cssRules)).length;
          const root = document.documentElement;
          const transitions: { owners: number; realIcon: boolean; display: string | null; width: string | null }[] = [];
          let previous: HTMLDialogElement | null = null;
          const observe = new MutationObserver(() => {
            const panel = document.querySelector<HTMLDialogElement>('dialog[open][data-testid="notification-panel"]');
            if (panel === previous) return;
            previous = panel;
            if (!panel) return;
            const icon = panel.querySelector<HTMLElement>(".shell-notice-icon");
            transitions.push({
              owners: ownSheets(),
              realIcon: Boolean(icon),
              display: icon && getComputedStyle(icon).display,
              width: icon && getComputedStyle(icon).inlineSize,
            });
            root.dataset.testNoticeFirstStyle = JSON.stringify(transitions);
            if (transitions.length === 3) observe.disconnect();
          });
          observe.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ["open"],
          });
          return ownSheets();
        });
        expect(coldPanelOwners).toBe(0);
        const bounds = (await trigger.boundingBox())!;
        let expectedOpenings = 0;
        for (const x of [4, bounds.width / 2, bounds.width - 4]) {
          const position = { x, y: bounds.height / 2 };
          if (touch) await trigger.tap({ position });
          else await trigger.click({ position });
          await expect(panel).toBeVisible();
          const firstStyle = await page.locator("html").getAttribute("data-test-notice-first-style");
          ++expectedOpenings;
          expect(JSON.parse(firstStyle ?? "null")).toEqual(
            Array.from({ length: expectedOpenings }, () => ({
              owners: 1,
              realIcon: true,
              display: "grid",
              width: "34px",
            })),
          );
          await page.keyboard.press("Escape");
          await expect(panel).toBeHidden();
          await expect(trigger).toHaveAccessibleName("通知，2 条未读");
        }
        if (touch) {
          expect(bounds.height).toBeGreaterThanOrEqual(44);
          await trigger.tap();
        } else await trigger.press("Enter");
        await expect(panel).toHaveAttribute("data-side", "top");
        await expect(panel.getByTestId("notice-item")).toHaveCount(3);
        for (const name of ["全部标为已读", "清除已读"]) {
          const action = panel.getByRole("button", { name, exact: true });
          await expect(action).toHaveAttribute("data-button-layout", "footer-action");
          const icon = action.locator(".hu-control-icon");
          if (touch) await expect(icon).toHaveCSS("display", "none");
          else await expect(icon).toBeVisible();
        }
        await expect(panel.getByTestId("notice-open-health")).toHaveAttribute("data-button-layout", "footer-link");
        const noticeStates = await panel.getByTestId("notice-item").evaluateAll((rows) =>
          rows.map((row) => ({
            variant: row.getAttribute("data-content-variant"),
            state: row.getAttribute("data-content-read"),
            read: row.getAttribute("data-read"),
          })),
        );
        expect(noticeStates).toHaveLength(3);
        expect(
          noticeStates.every(
            ({ variant, state, read }) => variant === "navigation" && state === (read === "true" ? "read" : "unread"),
          ),
        ).toBe(true);
        await centered(panel);
        await panel.evaluate((node) =>
          Promise.allSettled(node.getAnimations({ subtree: true }).map((a) => a.finished)),
        );
        expect(
          await panel.evaluate(
            (node) => node.scrollWidth <= node.clientWidth && node.getBoundingClientRect().bottom <= innerHeight,
          ),
        ).toBe(true);
        await checkIslandTheme(panel, "light");
        const session = await page.context().newCDPSession(page);
        await session.send("DOM.enable");
        await session.send("CSS.enable");
        const { root: doc } = await session.send("DOM.getDocument");
        for (const selector of [
          '[data-testid="unread-count"]',
          ".shell-notice-copy strong",
          ".shell-notice-copy small",
          ".shell-notice-meta time",
        ]) {
          const { nodeId } = await session.send("DOM.querySelector", { nodeId: doc.nodeId, selector });
          const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
          expect(fonts, selector).not.toHaveLength(0);
          for (const font of fonts) {
            expect(font.isCustomFont, selector).toBe(true);
            expect(font.familyName, selector).toMatch(/^Noto Sans SC/);
          }
        }
        await session.detach();
        await page.screenshot({ path: info.outputPath(touch ? "touch.png" : "wide.png") });
        if (!touch) await panel.screenshot({ path: info.outputPath("notification-island.png") });
        if (touch) {
          await page.locator("html").evaluate((root) => root.style.setProperty("--font-size", "18px"));
          await expect(panel.locator("strong").first()).toHaveCSS("font-size", "18px");
          expect(
            await panel.evaluate((node) =>
              [node, ...node.querySelectorAll("button, .shell-notice-actions")].every(
                (item) => item.scrollWidth <= item.clientWidth + 1,
              ),
            ),
          ).toBe(true);
          await panel.screenshot({ path: info.outputPath("large-type.png") });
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
        await checkIslandTheme(panel, "dark");
        await panel.screenshot({ path: info.outputPath("notification-island-dark.png"), animations: "disabled" });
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
        await expect(trigger).toHaveAttribute("data-notification-trigger", "idle");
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
