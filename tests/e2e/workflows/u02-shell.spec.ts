import { chromium, expect, test, type Page } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function withWorkbench(run: (page: Page, owner: Page) => Promise<void>) {
  const desktop = await openApp(
    {},
    withPluginChoices({ notes: true, tasks: true, ledger: true, mail: true, mcp: true }),
  );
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

test("U02 功能栏与合并顶栏占满视口、单行页签与状态区分配空间，菜单与提示归焦", async () => {
  await withWorkbench(async (page) => {
    const rail = page.locator('[data-region="rail"]');
    const home = rail.locator('[data-module-id="home"]');
    await expect(home).toHaveAttribute("aria-current", "page");
    await expect(rail).toHaveCSS("width", "45px");
    await expect(rail).toHaveCSS("height", "860px");
    await expect(page.getByTestId("window-titlebar")).toHaveCSS("height", "40px");
    await expect(home).toHaveCSS("border-radius", "8px");
    await expect(home.locator("svg")).toHaveCSS("width", "15px");
    const label = home.locator(".shell-nav-label");
    await expect(label).toHaveText("工作台");
    await expect(label).toHaveCSS("opacity", "1");
    await expect(rail.locator('[data-module-id="tasks"] .shell-nav-label')).toHaveCSS("opacity", "0");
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
    expect(geometry.y).toBe(46);
    expect(geometry.bottom).toBe(8);
    expect(geometry.size[0]).toBe(41);
    expect(geometry.size[1]).toBeGreaterThan(28);
    expect(geometry.pitch).toBe(geometry.size[1]! + 2);
    await expect
      .poll(() =>
        home.evaluate((el) => {
          const mark = el.parentElement!.querySelector(".shell-rail-mark")!;
          return Math.abs(mark.getBoundingClientRect().height - el.getBoundingClientRect().height);
        }),
      )
      .toBeLessThan(1);
    const tabs = page.getByTestId("workbench-tabs");
    await expect(tabs).toHaveCSS("height", "40px");
    await expect(tabs.locator(".hu-tabstrip-item[data-selected]")).toHaveCSS("height", "30px");
    await expect(page.locator(".shell-status-bar")).toHaveCSS("height", "28px");
    await expect(page.locator(".shell-module-row")).toHaveCSS("height", "832px");
    const status = page.getByTestId("window-titlebar");
    await expect(page.locator(".hu-breadcrumb-bar")).toHaveCount(0);
    await expect(status.locator(".hu-breadcrumb")).toBeHidden();
    await expect(page.getByTestId("window-titlebar").getByTestId("bell")).toBeVisible();
    const last = await tabs.locator(".hu-tabstrip-tools").boundingBox();
    const controls = await status.locator(".shell-title-tools").boundingBox();
    expect(controls!.width).toBeGreaterThanOrEqual(80);
    expect(last!.x + last!.width).toBeLessThanOrEqual(controls!.x);

    const brand = status.getByTestId("workbench-menu");
    await expect(page.getByRole("button", { name: "Huhu 应用菜单" })).toHaveCount(1);
    await brand.focus();
    await brand.press("Enter");
    await expect(page.getByRole("menuitem", { name: "搜索与命令" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(brand).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(status.getByRole("button", { name: "huhu workbench 首页" })).toBeFocused();
    await page.keyboard.press("F6");
    await expect(home).toBeFocused();
    await expect(page.getByRole("tooltip")).toHaveText("工作台");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(home).toBeFocused();

    await rail.locator('[data-module-id="settings"]').click();
    await expect(label).toHaveCSS("opacity", "0");
    await expect(home).toHaveCSS("height", "28px");
    const settings = rail.locator('[data-module-id="settings"] .shell-nav-label');
    await expect(settings).toHaveText("设置");
    await expect(settings).toHaveCSS("opacity", "1");
    await page.getByTestId("settings-nav-appearance").click();
    await page.getByTestId("theme-vercel").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "vercel");
    await page
      .getByRole("tablist", { name: "明暗模式", exact: true })
      .getByRole("tab", { name: "跟随系统", exact: true })
      .click();
    await home.click();
    await expect(home).toHaveAttribute("aria-current", "page");
    await home.focus();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
    const surface = rail.locator(":scope > .shell-rail-track");
    await expect(surface).toBeVisible();
    const before = await surface.evaluate((node) => getComputedStyle(node).backgroundColor);
    expect(before).not.toBe("rgba(0, 0, 0, 0)");
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await expect(surface).not.toHaveCSS("background-color", before);
    await expect(surface).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(home).toBeFocused();
    await expect(home).toHaveAttribute("aria-current", "page");
    await expect(rail.locator(".shell-rail-mark:visible")).toHaveCount(1);
    await expect
      .poll(() =>
        rail.evaluate(
          (node) =>
            node
              .getAnimations({ subtree: true })
              .filter((a) => (a.effect as KeyframeEffect).target?.matches(".shell-rail-mark")).length,
        ),
      )
      .toBe(0);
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
        const current = page.getByTestId("rail-module-home");
        await expect(current).toBeFocused();
        await expect(current).toHaveAttribute("aria-current", "page");
        await page.keyboard.press("Escape");
        await expect(nav).toBeFocused();
      }
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });
});

test("U02 工作台侧栏悬浮展开，文档与知识工具共用一行，通知和调用记录对齐", async () => {
  await withWorkbench(async (page) => {
    const trigger = page.getByTestId("workbench-nav-button");
    const rail = page.getByRole("navigation", { name: "功能图标栏" });
    const home = page.getByTestId("rail-module-home");
    await home.evaluate((button) => button.setAttribute("data-original", ""));
    const center = () =>
      page.getByTestId("bell").evaluate((node) => node.getBoundingClientRect().left + node.clientWidth / 2);
    const middle = await center();
    const content = page.locator(".shell-module-row");
    const original = await content.boundingBox();
    await trigger.press("Enter");
    await expect(rail).toHaveCSS("width", "192px");
    await expect(page.getByTestId("workbench-drawer")).toHaveCount(0);
    await expect(home).toHaveAttribute("data-original", "");
    expect(await content.boundingBox()).toEqual(original);
    expect(Math.abs((await center()) - middle)).toBeLessThanOrEqual(1);
    await page.getByTestId("rail-module-notes").click();
    await expect(page.getByTestId("document-tabs")).toBeVisible();
    const notes = page.getByTestId("notes-module");
    const tools = notes.getByRole("tablist", { name: "知识库视图" });
    await expect(tools).toBeVisible();
    expect(
      Math.abs((await page.getByTestId("document-tabs").boundingBox())!.y - (await notes.boundingBox())!.y),
    ).toBeLessThan(4);
    await tools.getByRole("tab", { name: /Wiki/ }).click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(notes).toHaveAttribute("data-knowledge-view", "wiki");
    await tools.getByRole("tab", { name: /记忆/ }).click();
    await expect(notes).toHaveAttribute("data-knowledge-view", "memory");
    await notes.getByRole("button", { name: "返回文档" }).click();
    await expect(notes).toHaveAttribute("data-knowledge-view", "files");
    await expect(rail).toHaveCSS("width", "45px");
    await page.getByTestId("rail-module-health").click();
    await page.getByTestId("health-nav-notifications").click();
    const inbox = page.locator(".shell-diagnostic-inbox");
    await expect(inbox.locator("select")).toBeVisible();
    const gaps = await inbox.evaluate((panel) =>
      ["h2", ".hu-search-box", "select"].map(
        (selector) => panel.querySelector(selector)!.getBoundingClientRect().left - panel.getBoundingClientRect().left,
      ),
    );
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(12);
    expect(Math.abs(gaps[0]! - gaps[1]!)).toBeLessThanOrEqual(1);
    const search = inbox.locator("input");
    await search.fill("无匹配的测试通知");
    await inbox.getByRole("button", { name: "清除筛选", exact: true }).click();
    await expect(search).toBeFocused();
    await page.getByTestId("rail-module-gateway").click();
    await page.getByRole("tab", { name: "服务端", exact: true }).click();
    const audit = page.getByTestId("gateway-audit");
    await expect(audit).toBeVisible();
    const offsets = await audit.evaluate((panel) =>
      ["h2", ".hu-hint-text"].map(
        (selector) => panel.querySelector(selector)!.getBoundingClientRect().left - panel.getBoundingClientRect().left,
      ),
    );
    expect(offsets[0]).toBeGreaterThanOrEqual(12);
    expect(offsets[0]).toBe(offsets[1]);
    await page.getByTestId("rail-module-mcp").click();
    await expect(page).toHaveURL(/\/mcp-management$/);
    await page.reload();
    await page.getByRole("tab", { name: "工具目录", exact: true }).click();
    await expect(page.getByTestId("mcp-tools")).toBeVisible();
    await expect(page.getByTestId("gateway-module")).toHaveCount(0);
    await page.goBack();
    await expect(page.getByTestId("gateway-audit")).toBeVisible();
  });
});

test("U02 明暗按钮原位变换日月，跟随系统、键盘操作与减少动效均保持一致", async () => {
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
    await expect(icon).toHaveAttribute("stroke-width", "1.5");
    await expect(icon).toHaveAttribute("fill", "none");
    const path = icon.locator("path");
    const shape = () => path.getAttribute("d");
    await expect(button).toHaveAttribute("data-theme-toggle", "animated");
    await expect.poll(mode).toBe("system");

    const bounds = await button.boundingBox();
    await button.click({ position: { x: 2, y: 2 } });
    await expect(button).toHaveAttribute("title", "切换到深色");
    await expect.poll(mode).toBe("light");
    const settled = () =>
      path.evaluate(async (node) => {
        let value = node.getAttribute("d");
        for (let i = 0; i < 6; i++) {
          await new Promise(requestAnimationFrame);
          if (node.getAttribute("d") !== value) return false;
        }
        return true;
      });
    await expect.poll(settled).toBe(true);
    const sun = await shape();
    await button.press("Enter");
    await expect.poll(shape).not.toBe(sun);
    await expect.poll(settled).toBe(true);
    const moon = await shape();
    await expect(button).toBeFocused();
    expect(await button.boundingBox()).toEqual(bounds);
    await expect.poll(mode).toBe("dark");

    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await expect.poll(() => icon.evaluate((svg) => svg.getAnimations({ subtree: true }).length)).toBe(0);
    await expect.poll(shape).toBe(sun);
    await expect(button).toHaveAttribute("data-theme-toggle", "still");
    await button.press("Space");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    expect(await shape()).toBe(moon);
    await button.press("Space");
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect.poll(shape).toBe(sun);
    expect(await icon.evaluate((svg) => svg.getAnimations({ subtree: true }).length)).toBe(0);
    await expect.poll(mode).toBe("light");
    await page.reload();
    await engineReady(page);
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect.poll(shape).toBe(sun);
  });
});
