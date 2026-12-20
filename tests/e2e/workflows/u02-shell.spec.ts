import { chromium, expect, test, type Page } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function withWorkbench(run: (page: Page, owner: Page) => Promise<void>) {
  const desktop = await openApp({}, withPluginChoices({ notes: true, tasks: true, ledger: true, mail: true }));
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "U02 外壳");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
      await connectWebWorkbench(page, access.link);
      await expect(page.getByTestId("home-dashboard")).toBeVisible();
      await expect(page.locator('[data-shell-rail-item][data-module-id="tasks"]')).toBeVisible();
      await run(page, desktop.page);
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
}

test("U02 全高功能栏、单行页签与状态区按 P7 分配空间，菜单与提示归焦", async () => {
  await withWorkbench(async (page) => {
    const rail = page.locator('[data-region="rail"]');
    const home = rail.locator('[data-module-id="home"]');
    await expect(home).toHaveAttribute("aria-current", "page");
    await expect(rail).toHaveCSS("width", "37px");
    await expect(rail).toHaveCSS("height", "900px");
    await expect(home).toHaveCSS("border-radius", "8px");
    await expect(home.locator("svg")).toHaveCSS("width", "15px");
    const geometry = await rail.evaluate((node) => {
      const box = (selector: string) => node.querySelector(selector)!.getBoundingClientRect();
      const button = box('[data-module-id="home"]');
      return {
        y: button.y,
        size: [button.width, button.height],
        pitch: box('[data-module-id="home"] + button').top - button.top,
        bottom: innerHeight - box(".hu-rail-bottom").bottom,
      };
    });
    expect(geometry).toEqual({ y: 40, size: [28, 28], pitch: 30, bottom: 8 });
    const tabs = page.getByTestId("workbench-tabs");
    await expect(tabs).toHaveCSS("height", "40px");
    await expect(tabs.locator(".hu-tabstrip-item[data-selected]")).toHaveCSS("height", "30px");
    await expect(page.locator(".shell-status-bar")).toHaveCSS("height", "28px");
    await expect(page.locator(".shell-module-row")).toHaveCSS("height", "792px");
    const status = page.locator(".hu-breadcrumb-bar");
    await expect(status.locator(".hu-breadcrumb")).toBeHidden();
    await expect(status.getByTestId("bell")).toBeVisible();
    const last = await tabs.locator(".hu-tabstrip-tools").boundingBox();
    const controls = await status.boundingBox();
    expect(controls!.width).toBeGreaterThanOrEqual(80);
    expect(last!.x + last!.width).toBeLessThanOrEqual(controls!.x);

    const brand = rail.getByTestId("rail-app-menu");
    await brand.focus();
    await brand.press("Enter");
    await expect(page.getByRole("menuitem", { name: "搜索与命令" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(brand).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(home).toBeFocused();
    await expect(page.getByRole("tooltip")).toHaveText("工作台");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(home).toBeFocused();

    await rail.locator('[data-module-id="settings"]').click();
    await page.getByTestId("settings-nav-appearance").click();
    await page.getByTestId("theme-vercel").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "vercel");
    await page.getByRole("tablist", { name: "明暗模式", exact: true }).getByRole("tab", { name: "跟随系统", exact: true }).click();
    await home.click();
    await expect(home).toHaveAttribute("aria-current", "page");
    await home.focus();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
    const before = await rail.evaluate((node) => getComputedStyle(node).backgroundColor);
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await expect(rail).not.toHaveCSS("background-color", before);
    await expect(home).toBeFocused();
    await expect(home).toHaveAttribute("aria-current", "page");
    await expect(rail.locator(".shell-rail-mark:visible")).toHaveCount(1);
    await expect.poll(() => rail.evaluate((node) => node.getAnimations({ subtree: true }).filter((a) => (a.effect as KeyframeEffect).target?.matches(".shell-rail-mark")).length)).toBe(0);
    await page.setViewportSize({ width: 1280, height: 185 });
    for (const group of [".hu-rail-scroll", ".hu-rail-bottom"]) {
      const list = rail.locator(group);
      await list.locator("button").last().focus();
      await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    }
  });
});

test("U02 Web 双向跨越导航断点，首页和状态控件保留，窄屏页签可收放", async () => {
  await withWorkbench(async (page) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const rail = page.locator('[data-region="rail"]');
    const nav = page.getByTestId("workbench-nav-button");
    const tabs = page.getByTestId("workbench-tabs");
    const stable = ["home-dashboard", "theme-toggle", "bell"];
    for (const id of stable) await page.getByTestId(id).evaluate((node) => node.setAttribute("data-u02", "original"));
    await rail.locator('[data-module-id="home"]').focus();
    for (const width of [390, 300, 320, 768, 819, 820, 821, 820, 819, 1440]) {
      await page.setViewportSize({ width, height: 720 });
      await expect(rail).toHaveCount(width <= 820 ? 0 : 1);
      if (width === 390) await expect(nav).toBeFocused();
      for (const id of stable) {
        await expect(page.getByTestId(id)).toHaveCount(1);
        await expect(page.getByTestId(id)).toHaveAttribute("data-u02", "original");
      }
      if (width <= 560) {
        const toggle = page.locator("[data-phone-tabs]");
        await expect(tabs).toBeHidden();
        await toggle.click();
        await expect(tabs.getByRole("tab", { selected: true })).toHaveText("工作台");
        await toggle.click();
        await expect(tabs).toBeHidden();
      } else await expect(tabs).toBeVisible();
      if (width === 820) {
        await nav.click();
        const current = page.getByTestId("drawer-module-home");
        await expect(current).toBeFocused();
        await expect(current).toHaveAttribute("aria-current", "page");
        await page.keyboard.press("Escape");
        await expect(nav).toBeFocused();
      }
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });
});

test("U02 明暗按钮原位转一圈，跟随系统、键盘操作与减少动效均保持一致", async () => {
  await withWorkbench(async (page, owner) => {
    const button = page.getByRole("button", { name: "切换明暗主题", exact: true });
    const icon = button.locator("svg");
    const mode = () => call<{ appearance: { mode: string } }>(owner, "settings.get", {}).then((s) => s.appearance.mode);
    await expect(icon).toHaveCount(1);
    await expect(icon).toHaveCSS("width", "18px");
    await expect(button).toHaveCSS("width", "32px");
    await expect(button).toHaveCSS("height", "32px");
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" });
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(icon).toHaveCSS("rotate", "0deg");
    await expect.poll(mode).toBe("system");

    const bounds = await button.boundingBox();
    await button.click({ position: { x: 2, y: 2 } });
    await expect(button).toHaveAttribute("title", "切换到深色");
    await expect(icon).toHaveCSS("transition-property", "rotate");
    await expect(icon).toHaveCSS("transition-duration", "0.42s");
    await expect(icon).toHaveCSS("rotate", "360deg");
    await expect.poll(mode).toBe("light");
    await button.press("Enter");
    await expect(icon).toHaveCSS("rotate", "720deg");
    await expect(button).toBeFocused();
    expect(await button.boundingBox()).toEqual(bounds);
    await expect.poll(mode).toBe("dark");

    await button.click();
    await icon.evaluate((svg) => {
      for (const animation of svg.getAnimations({ subtree: true })) animation.pause();
    });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await expect.poll(() => icon.evaluate((svg) => svg.getAnimations({ subtree: true }).length)).toBe(0);
    await expect(icon).toHaveCSS("rotate", "1080deg");
    await button.press("Space");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await button.press("Space");
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect(icon).toHaveCSS("rotate", "1080deg");
    expect(await icon.evaluate((svg) => svg.getAnimations({ subtree: true }).length)).toBe(0);
    await expect.poll(mode).toBe("light");
    await page.reload();
    await engineReady(page);
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect(icon).toHaveCSS("rotate", "0deg");
  });
});
