import { expect, type ElectronApplication, type Page } from "@playwright/test";
import { hex } from "../../../packages/ui/src/themes/color.js";
import { THEMES, type ThemeId } from "../../../packages/ui/src/themes/index.js";
import { call } from "../knowledge/session-slow-bridge.js";

// Keep CSS viewport size and Electron zoom independently observable, including on high-DPI displays.
export async function resizeDesktopWorkbench(
  app: ElectronApplication,
  page: Page,
  width: number,
  height: number,
  zoom: 1 | 2 = 1,
) {
  const window = await app.browserWindow(page);
  try {
    const ratio = await page.evaluate(() => devicePixelRatio);
    const previous = await window.evaluate(
      (win, size) => {
        const before = win.webContents.getZoomFactor();
        win.setMinimumSize(320, 500);
        win.setContentSize(size.width * size.zoom, size.height * size.zoom);
        win.webContents.setZoomFactor(size.zoom);
        return before;
      },
      { width, height, zoom },
    );
    await expect.poll(() => window.evaluate((win) => win.webContents.getZoomFactor())).toBeCloseTo(zoom, 2);
    await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([width, height]);
    await expect.poll(() => page.evaluate(() => devicePixelRatio)).toBeCloseTo((ratio * zoom) / previous, 2);
  } finally {
    await window.dispose();
  }
}

const densityNames = { compact: "紧凑", default: "默认", touch: "触摸" };
const modeNames = { light: "浅色", dark: "深色" };

export interface AppearanceSample {
  theme: ThemeId;
  mode: keyof typeof modeNames;
  density: keyof typeof densityNames;
  fontSize: 12 | 14 | 18;
  width: number;
  height: number;
  reduced: boolean;
}

// One representative viewport per theme/mode pair. These are not all permutations.
export const workbenchAppearanceSamples: readonly AppearanceSample[] = [
  { theme: "claude", mode: "light", density: "default", fontSize: 14, width: 320, height: 568, reduced: true },
  { theme: "claude", mode: "dark", density: "touch", fontSize: 18, width: 1440, height: 800, reduced: false },
  { theme: "apple", mode: "light", density: "compact", fontSize: 12, width: 820, height: 568, reduced: false },
  { theme: "apple", mode: "dark", density: "touch", fontSize: 18, width: 390, height: 800, reduced: true },
  { theme: "notion", mode: "light", density: "touch", fontSize: 18, width: 320, height: 568, reduced: true },
  { theme: "notion", mode: "dark", density: "compact", fontSize: 12, width: 1920, height: 800, reduced: false },
  { theme: "vercel", mode: "light", density: "default", fontSize: 14, width: 1280, height: 568, reduced: true },
  { theme: "vercel", mode: "dark", density: "default", fontSize: 14, width: 820, height: 800, reduced: false },
];

/** Use the same wide settings surface for each sample, then resize before entering the module. */
export async function setWorkbenchAppearance(page: Page, sample: AppearanceSample) {
  const { theme, mode, density, fontSize, width, height, reduced } = sample;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
  const settings = page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true });
  if ((await settings.getAttribute("aria-current")) !== "page") await settings.click();
  await page.getByTestId("settings-nav-appearance").click();
  const appearance = page.getByTestId("settings-appearance");
  const html = page.locator("html");
  await appearance.getByTestId(`theme-${theme}`).click();
  await expect(html).toHaveAttribute("data-theme", theme);
  await appearance.getByRole("tab", { name: modeNames[mode], exact: true }).click();
  await expect(html).toHaveAttribute("data-mode", mode);
  await appearance.getByRole("tab", { name: densityNames[density], exact: true }).click();
  await expect(html).toHaveAttribute("data-density", density);
  const slider = appearance.getByRole("slider", { name: "界面字号", exact: true });
  if ((await slider.inputValue()) !== String(fontSize)) {
    await slider.press(fontSize === 18 ? "End" : "Home");
    if (fontSize === 14) {
      await slider.press("ArrowRight");
      await slider.press("ArrowRight");
    }
    await slider.press("Tab");
  }
  await expect(slider).toHaveValue(String(fontSize));
  await expect
    .poll(() => call(page, "settings.get", {}))
    .toMatchObject({ appearance: { theme, mode, density, fontSize } });
  await page.setViewportSize({ width, height });
}

/** Check again on the target surface, after navigation and any settings hydration. */
export async function expectWorkbenchAppearance(page: Page, sample: AppearanceSample) {
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", sample.theme);
  await expect(html).toHaveAttribute("data-mode", sample.mode);
  await expect(html).toHaveCSS("color-scheme", sample.mode);
  const core = THEMES[sample.theme].modes[sample.mode].core;
  // Production CSS may shorten #ffffff to #fff. Compare resolved colors.
  await expect
    .poll(async () => {
      const tokens = await html.evaluate((el) => {
        const style = getComputedStyle(el);
        return ["--accent", "--panel"].map((name) => style.getPropertyValue(name).trim());
      });
      return tokens.map(hex);
    })
    .toEqual([hex(core.accent), hex(core.panel)]);
  await expect(html).toHaveAttribute("data-density", sample.density);
  await expect(html).toHaveAttribute("data-motion", sample.reduced ? "reduced" : "full");
  await expect(html).toHaveCSS("--font-size", sample.fontSize + "px");
  await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([sample.width, sample.height]);
}
