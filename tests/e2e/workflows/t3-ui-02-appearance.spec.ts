import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { chromium, expect, test, type Page } from "@playwright/test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { engineReady, waitForVaultSwitch } from "../knowledge/session-slow-bridge.js";
import { openApp, rmTree, stopVaultCore, withPluginChoices } from "../helpers/launch.js";
import { withNativeFocusTabs } from "../helpers/native-focus-tabs.js";

async function openAppearance(page: Page) {
  const settings = page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true });
  if ((await settings.getAttribute("aria-current")) !== "page") await settings.click();
  await page.getByTestId("settings-nav-appearance").click();
  return page.getByTestId("settings-appearance");
}

function readDensity(vault: string): string | undefined {
  try {
    return (
      JSON.parse(readFileSync(path.join(vault, ".huhu", "settings.json"), "utf8")) as {
        appearance: { density: string };
      }
    ).appearance.density;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

test("T3 外观三档密度重开、换 Vault 与失败回退", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp();
  const { app, page, vault } = desktop;
  const other = mkdtempSync(path.join(tmpdir(), "huhu-t3-density-"));
  const html = page.locator("html");
  const appearance = page.getByTestId("settings-appearance");
  const defaultDensity = appearance.getByRole("tab", { name: "默认", exact: true });
  const compact = appearance.getByRole("tab", { name: "紧凑", exact: true });
  const touch = appearance.getByRole("tab", { name: "触摸", exact: true });

  async function switchVault(target: string) {
    await app.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selected] });
    }, target);
    const trigger = page.getByRole("button", { name: "切换资料库", exact: true });
    // 切库按钮与标签栏共用顶栏。收起按钮反复增删会让切库目标在相邻帧间跳动。
    await expect(async () => {
      const frames = await trigger.evaluate(async (button) => {
        const strip = document.querySelector('[data-testid="workbench-tabs"]')!;
        const list = strip.querySelector(".hu-tabstrip-list")!;
        const samples = [];
        for (let frame = 0; frame < 4; frame++) {
          await new Promise(requestAnimationFrame);
          const { x, y, width, height } = button.getBoundingClientRect();
          samples.push({
            x,
            y,
            width,
            height,
            list: list.clientWidth,
            content: list.scrollWidth,
            more: Boolean(strip.querySelector(".hu-tabstrip-more")),
          });
        }
        return samples;
      });
      expect(frames.slice(1)).toEqual(frames.slice(0, -1));
    }).toPass({ timeout: 5_000 });
    await trigger.click();
    await page.getByRole("menu", { name: "资料库菜单" }).getByTestId("vault-open-other").click();
    await waitForVaultSwitch(page, target);
    await openAppearance(page);
  }

  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1440, height: 930 });
    await openAppearance(page);
    await expect(html).toHaveAttribute("data-density", "default");
    await expect(defaultDensity).toHaveAttribute("aria-selected", "true");
    await appearance.getByTestId("theme-vercel").focus();
    await page.keyboard.press("Tab");
    await expect(defaultDensity).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(compact).toBeFocused();
    await page.keyboard.press("Space");
    await expect(html).toHaveAttribute("data-density", "compact");
    await expect.poll(() => readDensity(vault)).toBe("compact");

    const failureMessage = "测试 Vault 暂时无法写入";
    const failure = await page.evaluateHandle(async (message) => {
      const { baseUrl } = await window.huhuHost.engine();
      const fetch = window.fetch;
      const rejected = Promise.withResolvers<void>();
      let intercepted = false;
      window.fetch = async (input, init) => {
        if (
          !intercepted &&
          input === `${baseUrl}/api/v1/call` &&
          init?.method === "POST" &&
          typeof init.body === "string"
        ) {
          const request = JSON.parse(init.body) as {
            capability?: string;
            input?: { patch?: { appearance?: { density?: string } } };
          };
          if (request.capability === "settings.update" && request.input?.patch?.appearance?.density === "touch") {
            intercepted = true;
            await rejected.promise;
            return Response.json({ ok: false, error: { code: "VALIDATION", message } });
          }
        }
        return fetch.call(window, input, init);
      };
      return {
        intercepted: () => intercepted,
        release: rejected.resolve,
        restore: () => {
          window.fetch = fetch;
        },
      };
    }, failureMessage);
    try {
      await expect(compact).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(touch).toBeFocused();
      await page.keyboard.press("Space");
      await expect.poll(() => failure.evaluate((probe) => probe.intercepted())).toBe(true);
      await failure.evaluate((probe) => probe.release());
      await expect(appearance.getByRole("status")).toContainText(failureMessage);
      await expect(touch).toBeFocused();
      await expect(compact).toHaveAttribute("aria-selected", "true");
      await expect(html).toHaveAttribute("data-density", "compact");
      expect(readDensity(vault)).toBe("compact");
    } finally {
      await failure.evaluate((probe) => {
        probe.release();
        probe.restore();
      });
      await failure.dispose();
    }

    await touch.click();
    await expect(html).toHaveAttribute("data-density", "touch");
    await expect(touch).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => readDensity(vault)).toBe("touch");

    await page.reload();
    await engineReady(page);
    await openAppearance(page);
    await expect(html).toHaveAttribute("data-density", "touch");
    await expect(touch).toHaveAttribute("aria-selected", "true");

    await switchVault(other);
    await expect(html).toHaveAttribute("data-density", "default");
    await expect(defaultDensity).toHaveAttribute("aria-selected", "true");
    await compact.click();
    await expect(html).toHaveAttribute("data-density", "compact");
    await expect.poll(() => readDensity(other)).toBe("compact");

    await switchVault(vault);
    await expect(touch).toHaveAttribute("aria-selected", "true");
    await appearance.getByRole("button", { name: "恢复默认外观" }).click();
    await expect(html).toHaveAttribute("data-density", "default");
    await expect(defaultDensity).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => readDensity(vault)).toBe("default");
    expect(readDensity(other)).toBe("compact");
  } finally {
    try {
      await desktop.close();
    } finally {
      await stopVaultCore(other);
      rmTree(other);
    }
  }
});

test("T3 四主题设置组 12px 与 32rem 断点", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp({}, withPluginChoices({ homecli: true, ssh: true }));
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "跨端工作台");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({ viewport: { width: 1440, height: 930 } });
      await connectWebWorkbench(web, access.link);
      await expect(web.getByTestId("home-dashboard")).toBeVisible();

      for (const page of [desktop.page, web]) {
        await page.setViewportSize({ width: 1440, height: 930 });
        const appearance = await openAppearance(page);
        for (const [id, icon] of [
          ["shortcuts", "keyboard"],
          ["about", "info"],
          ["homecli", "bot"],
          ["ssh", "settings-2"],
        ] as const) {
          await expect(page.getByTestId(`settings-nav-${id}`).locator(`svg.lucide-${icon}`)).toHaveCount(1);
        }
        const sizes = appearance.getByRole("region", { name: "字体与密度" });
        const group = sizes.locator(".hu-settings-group");
        const font = appearance.getByRole("slider", { name: "界面字号", exact: true });
        const html = page.locator("html");
        await font.press("Home");
        await expect(html).toHaveCSS("--font-size", "12px");
        const metrics = () =>
          group.evaluate((element) => {
            const rows = [...element.querySelectorAll<HTMLElement>(":scope > .hu-settings-row")];
            const row = rows[0]!;
            const rowStyle = getComputedStyle(row);
            const style = getComputedStyle(element);
            const primary = row.firstElementChild!;
            const description = primary.lastElementChild!;
            const heading = element.previousElementSibling!;
            const previousGroup = element.parentElement!.previousElementSibling!;
            return {
              radii: [
                style.borderTopLeftRadius,
                style.borderTopRightRadius,
                style.borderBottomRightRadius,
                style.borderBottomLeftRadius,
              ],
              rowRadius: rowStyle.borderTopLeftRadius,
              rowPad: [
                rowStyle.paddingBlockStart,
                rowStyle.paddingBlockEnd,
                rowStyle.paddingInlineStart,
                rowStyle.paddingInlineEnd,
              ],
              gap: rowStyle.columnGap,
              descriptionGap:
                description.getBoundingClientRect().top - primary.firstElementChild!.getBoundingClientRect().bottom,
              headingGap: element.getBoundingClientRect().top - heading.getBoundingClientRect().bottom,
              groupGap: heading.getBoundingClientRect().top - previousGroup.getBoundingClientRect().bottom,
              singleColumn: rowStyle.gridTemplateColumns.split(" ").length === 1,
              aligned:
                new Set(
                  rows.map((settingsRow) => Math.round(settingsRow.lastElementChild!.getBoundingClientRect().left)),
                ).size === 1,
            };
          });

        for (const theme of ["claude", "apple", "notion", "vercel"] as const) {
          await appearance.getByTestId(`theme-${theme}`).click();
          await expect(html).toHaveAttribute("data-theme", theme);
          for (const [label, mode] of [
            ["浅色", "light"],
            ["深色", "dark"],
          ] as const) {
            await appearance.getByRole("tab", { name: label, exact: true }).click();
            await expect(html).toHaveAttribute("data-mode", mode);
            const selected = appearance.getByTestId(`theme-${theme}`);
            await expect(selected).toHaveCSS("border-width", "2px");
            await expect(appearance.locator(`.shell-theme-sample[data-mode="${mode}"]`)).toHaveCount(4);
            await expect(selected.locator(".shell-theme-sample")).toHaveCSS("height", "84px");
            await expect
              .poll(() =>
                selected.evaluate((card) => {
                  const theme = getComputedStyle(document.documentElement);
                  const color = (name: string) => {
                    // Web 构建可将 #ffffff 等令牌压缩为 #fff，按实际色值比较。
                    const token = theme.getPropertyValue(name).trim();
                    const hex = token.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3");
                    return `rgb(${[1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
                  };
                  const rail = card.querySelector(".shell-theme-sample-rail")!;
                  const active = getComputedStyle(rail.firstElementChild!);
                  const plus = getComputedStyle(card.querySelector(".shell-theme-sample-page svg")!);
                  return (
                    getComputedStyle(rail).backgroundColor === color("--rail-base") &&
                    active.backgroundColor === color("--rail-active") &&
                    active.color === color("--accent-strong") &&
                    plus.backgroundColor === color("--accent-strong") &&
                    plus.color === color("--accent-fg")
                  );
                }),
              )
              .toBe(true);
            await expect.poll(metrics).toMatchObject({
              radii: Array(4).fill({ claude: "14px", apple: "14px", notion: "10px", vercel: "9px" }[theme]),
              rowRadius: "0px",
              rowPad: ["12px", "12px", "16px", "16px"],
              gap: "32px",
              descriptionGap: 4,
              headingGap: 12,
              groupGap: 22,
              singleColumn: false,
              aligned: true,
            });
          }
        }

        for (const [offset, singleColumn] of [
          [-1, true],
          [1, false],
        ] as const) {
          await group.evaluate((element, delta) => {
            const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
            element.style.inlineSize = `${32 * rem + 2 + delta}px`;
          }, offset);
          await expect.poll(metrics).toMatchObject({
            singleColumn,
            rowPad: ["12px", "12px", singleColumn ? "12px" : "16px", singleColumn ? "12px" : "16px"],
          });
        }
        await group.evaluate((element) => element.style.removeProperty("inline-size"));
        await font.press("End");
        await expect(html).toHaveCSS("--font-size", "18px");
        await page.setViewportSize({ width: 390, height: 844 });
        await expect
          .poll(() => appearance.evaluate((element) => element.scrollWidth <= element.clientWidth + 1))
          .toBe(true);
        const touch = appearance.getByRole("tab", { name: "触摸", exact: true });
        await touch.click();
        await expect(html).toHaveAttribute("data-density", "touch");
        await expect
          .poll(() => touch.evaluate((element) => element.getBoundingClientRect().height))
          .toBeGreaterThanOrEqual(44);
        await appearance.getByRole("tab", { name: "默认", exact: true }).click();
        await expect(html).toHaveAttribute("data-density", "default");
      }
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});

test("P7 系统明暗保留菜单焦点，键盘切换明暗后底片按实宽落位，显式选择与恢复默认", async () => {
  const { page, close } = await openApp();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await engineReady(page);
    const appearance = await openAppearance(page);
    const html = page.locator("html");
    const mode = appearance.getByRole("tablist", { name: "明暗模式" });
    const marker = mode.locator(".hu-segmented-indicator");
    const layout = page.getByTestId("workbench-tabs").getByRole("button", { name: "标签排列" });
    const menu = page.getByRole("menu", { name: "标签排列" });
    await appearance.getByTestId("theme-notion").click();
    await expect(html).toHaveAttribute("data-theme", "notion");
    await layout.press("Enter");
    const last = menu.getByRole("menuitemradio").last();
    await expect(menu.getByRole("menuitemradio").first()).toBeFocused();
    await page.keyboard.press("End");
    await expect(last).toBeFocused();
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(html).toHaveAttribute("data-mode", "dark");
    await expect(last).toBeFocused();
    await expect(menu).toHaveCSS("--radius-popover", "10px");
    await expect(menu).toHaveCSS("border-radius", "10px");
    await expect(appearance.locator('.shell-theme-sample[data-mode="dark"]')).toHaveCount(4);
    await page.keyboard.press("Escape");
    await expect(layout).toBeFocused();

    await expect(marker).toHaveCSS("transition-duration", "0.24s");
    const widths = () =>
      mode.getByRole("tab").evaluateAll((tabs) => tabs.map((tab) => tab.getBoundingClientRect().width));
    const before = await widths();
    expect(new Set(before).size).toBeGreaterThan(1);
    await mode.getByRole("tab", { name: "跟随系统" }).focus();
    for (const [key, label] of [
      ["ArrowRight", "浅色"],
      ["ArrowRight", "深色"],
      ["ArrowLeft", "浅色"],
    ] as const) {
      await page.keyboard.press(key);
      const selected = mode.getByRole("tab", { name: label, exact: true });
      await expect(selected).toBeFocused();
      await page.keyboard.press("Space");
      await expect(selected).toHaveAttribute("aria-selected", "true");
      await expect(selected).toHaveCSS("outline-width", "2px");
      await expect(selected).toHaveCSS("outline-offset", "-2px");
      expect(await widths()).toEqual(before);
    }
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await expect(marker).toHaveCSS("transition-duration", "0s");
    await expect
      .poll(() =>
        marker.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const selected = element.parentElement!.querySelector('[aria-selected="true"]')!.getBoundingClientRect();
          return (
            Math.abs(rect.left - selected.left) < 1 &&
            Math.abs(rect.width - selected.width) < 1 &&
            element.getAnimations().length === 0
          );
        }),
      )
      .toBe(true);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(html).toHaveAttribute("data-mode", "light");
    await expect(appearance.locator('.shell-theme-sample[data-mode="light"]')).toHaveCount(4);
    await appearance.getByRole("button", { name: "恢复默认外观" }).click();
    await expect(html).toHaveAttribute("data-theme", "claude");
    await expect(html).toHaveAttribute("data-mode", "dark");
    await expect(mode.getByRole("tab", { name: "跟随系统" })).toHaveAttribute("aria-selected", "true");
    await appearance.getByRole("button", { name: "查看工作台" }).click();
    await expect(page.getByTestId("home-dashboard")).toBeVisible();
  } finally {
    await close();
  }
});

test("A15 真实双宿主题材料：聚焦、失焦、强制色与透明底衬", async () => {
  test.setTimeout(120_000);
  const desktop = await openApp();
  const observations: unknown[] = [];
  const openGlass = async (page: Page) => {
    await page.getByTestId("workbench-nav-button").click();
    // Keyboard activation keeps the floating rail open alongside the modal.
    await page.getByTestId("search-toggle").press("Enter");
    await expect(page.getByTestId("palette-dialog").getByRole("combobox")).toBeFocused();
    await expect(page.locator('.hu-app[data-rail="icons"] > .rail[data-expanded]')).toBeVisible();
  };
  const closeGlass = async (page: Page) => {
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("palette-dialog")).toBeHidden();
    await page.getByTestId("workbench-nav-button").click();
  };
  const inspect = async (
    page: Page,
    theme: string,
    mode: string,
    forced: boolean,
    focused: boolean,
    reduced = false,
  ) => {
    // Read the rendered titlebar and resolve tokens through the actual browser cascade.
    const title = page.getByTestId("window-titlebar");
    await expect(title).toHaveAttribute("data-window-focused", String(focused));
    const result = await title.evaluate((element, overlays) => {
      const actual = getComputedStyle(element);
      const probe = document.createElement("span");
      document.body.append(probe);
      try {
        const color = (value: string) => {
          probe.style.backgroundColor = value;
          return getComputedStyle(probe).backgroundColor;
        };
        const surface = (selector: string, token: string) => {
          const node = document.querySelector(selector);
          if (!node) throw new Error("Missing open surface " + selector);
          const style = getComputedStyle(node);
          return { selector, backdrop: style.backdropFilter, background: style.backgroundColor, opaque: color(token) };
        };
        return {
          overlays: overlays
            ? [
                surface('.hu-app[data-rail="icons"] > .rail[data-expanded] .shell-rail-track', "var(--rail-base)"),
                surface('dialog[open][data-dialog-layout="command-palette"]', "var(--elevated)"),
              ]
            : [],
          reduced: matchMedia("(prefers-reduced-transparency: reduce)").matches,
          supportsBlur: CSS.supports("backdrop-filter", "blur(1px)"),
          forced: matchMedia("(forced-colors: active)").matches,
          backdrop: actual.backdropFilter,
          background: actual.backgroundColor,
          border: actual.borderBlockEndStyle,
          opaque: color("var(--chrome)"),
          glass: color("var(--chrome-glass)"),
          canvas: color("Canvas"),
        };
      } finally {
        probe.remove();
      }
    }, theme === "apple");
    observations.push({ theme, mode, expectedForced: forced, focused, ...result });
    expect(result.forced).toBe(forced);
    expect(result.reduced).toBe(reduced);
    const glass = theme === "apple" && focused && result.supportsBlur && !forced && !reduced;
    for (const surface of result.overlays) {
      expect(surface.backdrop || "none", surface.selector).toBe(glass ? result.backdrop : "none");
      expect(surface.background, surface.selector).toBe(forced ? result.canvas : glass ? result.glass : surface.opaque);
    }
    if (forced) {
      expect(result.backdrop || "none").toBe("none");
      expect(result.background).toBe(result.canvas);
      expect(result.border).toBe("solid");
    } else if (glass) {
      expect(result.backdrop).toContain("blur(20px)");
      expect(result.background).toBe(result.glass);
      expect(result.glass).not.toBe(result.opaque);
    } else {
      // This branch checks an actual non-supporting browser if one is available;
      // otherwise the opaque modes and window focus changes exercise the fallback.
      expect(result.backdrop || "none").toBe("none");
      expect(result.background).toBe(result.opaque);
    }
  };
  const choose = async (page: Page, theme: string, mode: "light" | "dark") => {
    const appearance = await openAppearance(page);
    await appearance.getByTestId(`theme-${theme}`).click();
    await appearance.getByRole("tab", { name: mode === "light" ? "浅色" : "深色", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
  };
  try {
    await engineReady(desktop.page);
    const id = await desktop.app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.focus();
      return win.id;
    });
    const title = desktop.page.getByTestId("window-titlebar");
    await expect(title).toHaveAttribute("data-window-focused", "true");
    for (const theme of ["claude", "apple", "notion", "vercel"]) {
      for (const mode of ["light", "dark"] as const) {
        await choose(desktop.page, theme, mode);
        if (theme === "apple") await openGlass(desktop.page);
        await inspect(desktop.page, theme, mode, false, true);
        await desktop.page.emulateMedia({ forcedColors: "active" });
        await inspect(desktop.page, theme, mode, true, true);
        await desktop.page.emulateMedia({ forcedColors: "none" });
        if (theme !== "apple") continue;
        const other = await desktop.app.evaluate(({ BrowserWindow }) => {
          const win = new BrowserWindow({ width: 320, height: 220 });
          win.focus();
          return win.id;
        });
        try {
          await expect(title).toHaveAttribute("data-window-focused", "false");
          await inspect(desktop.page, theme, mode, false, false);
          await desktop.page.emulateMedia({ forcedColors: "active" });
          await inspect(desktop.page, theme, mode, true, false);
        } finally {
          await desktop.page.emulateMedia({ forcedColors: "none" });
          await desktop.app.evaluate(
            ({ BrowserWindow }, ids) => {
              BrowserWindow.fromId(ids.other)?.destroy();
              BrowserWindow.fromId(ids.id)?.focus();
            },
            { id, other },
          );
        }
        await expect(title).toHaveAttribute("data-window-focused", "true");
        await inspect(desktop.page, theme, mode, false, true);
        await closeGlass(desktop.page);
      }
    }
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "A15 主题材料");
    await withNativeFocusTabs(async (page, other) => {
      const session = await page.context().newCDPSession(page);
      await page.bringToFront();
      await connectWebWorkbench(page, access.link);
      await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true);
      await expect.poll(() => other.evaluate(() => document.hasFocus())).toBe(false);
      for (const theme of ["claude", "apple", "notion", "vercel"]) {
        for (const mode of ["light", "dark"] as const) {
          await choose(page, theme, mode);
          if (theme === "apple") await openGlass(page);
          await inspect(page, theme, mode, false, true);
          await page.emulateMedia({ forcedColors: "active" });
          await inspect(page, theme, mode, true, true);
          await page.emulateMedia({ forcedColors: "none" });
          if (theme !== "apple") continue;
          await other.bringToFront();
          await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(false);
          await expect.poll(() => other.evaluate(() => document.hasFocus())).toBe(true);
          await inspect(page, theme, mode, false, false);
          await page.bringToFront();
          await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true);
          await expect.poll(() => other.evaluate(() => document.hasFocus())).toBe(false);
          await inspect(page, theme, mode, false, true);
          await session.send("Emulation.setEmulatedMedia", {
            features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
          });
          await inspect(page, theme, mode, false, true, true);
          await session.send("Emulation.setEmulatedMedia", { features: [] });
          await inspect(page, theme, mode, false, true);
          await closeGlass(page);
        }
      }
    });
  } finally {
    try {
      await test.info().attach("a15-computed-materials", {
        body: JSON.stringify(observations, null, 2),
        contentType: "application/json",
      });
    } finally {
      await desktop.close();
    }
  }
});
