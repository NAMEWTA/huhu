import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { chromium, expect, test, type Page } from "@playwright/test";
import { contrast } from "../../../packages/ui/src/themes/color.js";
import { openApp, root } from "../helpers/launch.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

async function withSharedWorkbench(run: (page: Page) => Promise<void>) {
  const desktop = await openApp({}, undefined, process.env["HUHU_U0_DESKTOP_APP"] ?? root);
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "工作台浮层");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 700 } });
      await connectWebWorkbench(page, access.link);
      await expect(page.getByTestId("home-dashboard")).toBeVisible();
      await run(page);
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
}

test("T3 工作台及设置左抽屉 819／820／821、归焦与减少动态", async () => {
  await withSharedWorkbench(async (page) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const rail = page.getByRole("navigation", { name: "功能图标栏" });
    const nav = page.getByTestId("workbench-nav-button");
    const workbench = page.getByTestId("workbench-drawer");
    const section = page.getByTestId("section-nav-button");
    const settings = page.getByTestId("section-nav-drawer");
    const sidebar = page.locator('[data-region="sidebar"]');
    const search = page.getByTestId("search-toggle");
    const title = page.locator(".shell-window-titlebar-content");
    for (const width of [300, 320, 390, 819, 820]) {
      await page.setViewportSize({ width, height: 700 });
      await expect(rail).toHaveCount(0);
      await expect(title).toHaveCSS("padding-left", width < 530 ? "6px" : "10px");
      await expect(title.getByTestId("bell")).toBeVisible();
      await nav.click();
      await expect(workbench.locator('[aria-current="page"]')).toBeFocused();
      const dialog = await workbench.evaluate((element) => ({
        modal: element.matches(":modal"),
        animations: element.getAnimations().length,
        left: element.getBoundingClientRect().left,
        width: element.getBoundingClientRect().width,
      }));
      expect(dialog).toMatchObject({ modal: true, animations: 0, left: 0 });
      expect(dialog.width).toBeCloseTo(Math.min(332, width - 32), 0);
      const first = workbench.getByRole("button").first();
      const last = workbench.getByRole("button").last();
      await last.focus();
      await page.keyboard.press("Tab");
      await expect(first).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(last).toBeFocused();
      await search.evaluate((element) => element.focus());
      await expect(last).toBeFocused();
      const searchBox = (await search.boundingBox())!;
      const searchCenter = searchBox.x + searchBox.width / 2;
      expect(searchCenter).toBeGreaterThan(dialog.width);
      await page.mouse.click(searchCenter, searchBox.y + searchBox.height / 2);
      await expect(workbench).toHaveCount(0);
      await expect(nav).toBeFocused();
      await expect(page.getByTestId("command-palette")).toHaveCount(0);

      await nav.click();
      await workbench.getByTestId("rail-module-settings").click();
      await expect(nav).toBeFocused();
      await expect(sidebar).toHaveCount(0);
      await section.click();
      await expect(settings.locator('[aria-current="page"]')).toBeFocused();
      await expect(settings).toHaveAttribute("data-variant", "navigation");
      await settings.getByTestId("settings-nav-shortcuts").click();
      await expect(settings).toHaveCount(0);
      await expect(section).toBeFocused();
      await expect(
        page.getByTestId("settings-module").getByRole("heading", { name: "快捷键", exact: true }).first(),
      ).toBeVisible();

      await section.click();
      await expect(settings.getByTestId("settings-nav-shortcuts")).toBeFocused();
      await settings.getByRole("button", { name: "关闭", exact: true }).click();
      await expect(section).toBeFocused();
      await section.click();
      await page.keyboard.press("Escape");
      await expect(settings).toHaveCount(0);
      await expect(section).toBeFocused();
    }

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await section.click();
    await expect(settings).toBeVisible();
    await page.setViewportSize({ width: 821, height: 700 });
    await expect(settings).toHaveCount(0);
    await expect(section).toBeFocused();
    await expect(rail).toHaveCSS("width", "45px");
    await expect(page.locator(".hu-breadcrumb-bar")).toHaveCount(0);
    await expect(title.getByTestId("workbench-tabs")).toBeVisible();
    await expect(sidebar.getByTestId("settings-nav-shortcuts")).toHaveAttribute("aria-current", "page");
    await section.click();
    await expect(sidebar).toHaveCount(0);
    await page.setViewportSize({ width: 820, height: 700 });
    await expect(rail).toHaveCount(0);
    await section.click();
    await expect(settings.getByTestId("settings-nav-shortcuts")).toBeFocused();
    await page.setViewportSize({ width: 819, height: 700 });
    await expect(settings.getByTestId("settings-nav-shortcuts")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(section).toBeFocused();
    await section.click();
    await expect(settings).toBeVisible();
    await page.setViewportSize({ width: 821, height: 700 });
    await expect(settings).toHaveCount(0);
    await expect(sidebar).toHaveCount(0);
  });
});

test("U16 四主题浅暗下抽屉与常驻栏共享底色、选中位置和可辨的图标", async () => {
  test.setTimeout(120_000);
  await withSharedWorkbench(async (page) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const rail = page.locator('[data-region="rail"]');
    const nav = page.getByTestId("workbench-nav-button");
    const drawer = page.getByTestId("workbench-drawer");
    const current = drawer.getByTestId("rail-module-settings");
    await page.setViewportSize({ width: 1280, height: 800 });
    await rail.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("settings-nav-appearance").click();
    const appearance = page.getByTestId("settings-appearance");
    for (const theme of ["claude", "apple", "notion", "vercel"]) {
      await appearance.getByTestId("theme-" + theme).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      for (const [label, mode] of [
        ["浅色", "light"],
        ["深色", "dark"],
      ] as const) {
        await appearance.getByRole("tab", { name: label, exact: true }).click();
        await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
        await page.setViewportSize({ width: 820, height: 440 });
        await nav.press("Enter");
        await expect(current).toBeFocused();
        await expect(current).toBeInViewport();
        await expect(current).toHaveAttribute("aria-current", "page");
        const colors = await current.evaluate((button) => ({
          rail: getComputedStyle(button.closest("dialog")!).backgroundColor,
          active: getComputedStyle(button.parentElement!.querySelector(".shell-rail-mark")!).backgroundColor,
          name: getComputedStyle(button.querySelector(".shell-nav-label")!).color,
          icon: getComputedStyle(button.querySelector(".shell-nav-icon")!).color,
          dot: getComputedStyle(button.parentElement!.querySelector(".shell-rail-mark")!, "::before").backgroundColor,
        }));
        expect(contrast(colors.name, colors.active)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colors.icon, colors.active)).toBeGreaterThanOrEqual(3);
        expect(colors.dot).toBe(colors.icon);
        const other = drawer.getByTestId("rail-module-home");
        const text = await other.evaluate(
          (button) => getComputedStyle(button.querySelector(".shell-nav-label")!).color,
        );
        expect(contrast(text, colors.rail)).toBeGreaterThanOrEqual(4.5);
        await page.setViewportSize({ width: 821, height: 720 });
        await expect(drawer).toHaveCount(0);
        await expect(nav).toBeFocused();
        const surface = rail.locator(":scope > .shell-rail-track");
        await expect(surface).toHaveCSS("background-color", colors.rail);
        const coversRail = await surface.evaluate((node) => {
          const clip = node.parentElement!.getBoundingClientRect();
          const paint = node.getBoundingClientRect();
          return (
            paint.left <= clip.left && paint.top <= clip.top && paint.right >= clip.right && paint.bottom >= clip.bottom
          );
        });
        expect(coversRail).toBe(true);
        await expect(rail.locator(".hu-rail-bottom .shell-rail-mark")).toHaveCSS("background-color", colors.active);
        await expect(rail.locator('[aria-current="page"]')).toHaveAttribute("data-module-id", "settings");
        await expect(rail.locator('[aria-current="page"] .shell-nav-icon')).toHaveCSS("color", colors.icon);
        await rail.locator('[aria-current="page"]').focus();
        await page.setViewportSize({ width: 820, height: 440 });
        await expect(nav).toBeFocused();
        await nav.press("Enter");
        await expect(current).toBeFocused();
        const mark = drawer.locator(".hu-rail-bottom .shell-rail-mark");
        await expect(mark).toHaveCSS("background-color", colors.active);
        await expect(mark).toBeVisible();
        await expect.poll(async () => (await mark.boundingBox())?.y).toBe((await current.boundingBox())!.y);
        await page.keyboard.press("Escape");
        await expect(nav).toBeFocused();
        await page.setViewportSize({ width: 1280, height: 800 });
        await expect(page.getByTestId("settings-nav-appearance")).toHaveAttribute("aria-current", "page");
      }
    }
  });
});

test("T3 命令面板图槽、输入法与焦点恢复", async () => {
  await withSharedWorkbench(async (page) => {
    await page.locator("[data-phone-tabs]").click();
    const plus = page.getByRole("button", { name: "打开功能标签", exact: true });
    const palette = page.getByTestId("command-palette");
    const input = palette.getByRole("combobox");
    await plus.click();
    await expect(input).toBeFocused();
    const rows = page.getByRole("listbox", { name: "搜索结果" }).getByRole("option");
    const columns = await rows.evaluateAll((elements) =>
      elements.slice(0, 3).map((element) =>
        [".shell-command-icon", ".shell-command-name", ".shell-command-shortcut"].map((selector) => {
          const box = element.querySelector(selector)!.getBoundingClientRect();
          return { left: Math.round(box.left), right: Math.round(box.right), width: Math.round(box.width) };
        }),
      ),
    );
    expect(columns).toHaveLength(3);
    for (const row of columns) {
      expect(row[0]).toEqual(columns[0]![0]);
      expect(row[1]).toEqual(columns[0]![1]);
      expect(row[2]!.right).toBe(columns[0]![2]!.right);
    }
    await page.keyboard.press("ArrowDown");
    await expect(rows.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(rows.nth(1).locator("kbd")).toHaveText("Enter");
    await input.fill("任务");
    await input.dispatchEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true });
    await expect(input).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(plus).toBeFocused();

    await plus.click();
    await input.fill("没有匹配项的测试查询");
    await expect(page.getByText("没有找到结果", { exact: true })).toBeVisible();
    await input.fill("任务");
    await page.keyboard.press("Enter");
    await expect(palette).toHaveCount(0);
    await expect(page.getByTestId("workbench-tabs").getByRole("tab", { name: "任务", exact: true })).toBeFocused();
  });
});
