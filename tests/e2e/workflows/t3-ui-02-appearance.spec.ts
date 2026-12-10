import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { chromium, expect, test, type Page } from "@playwright/test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { openApp, rmTree, stopVaultCore, withPluginChoices } from "../helpers/launch.js";

async function openAppearance(page: Page) {
  const settings = page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true });
  if ((await settings.getAttribute("aria-current")) !== "page") await settings.click();
  await page.getByTestId("settings-nav-appearance").click();
  return page.getByTestId("settings-appearance");
}

function readDensity(vault: string): string | undefined {
  try {
    return (JSON.parse(readFileSync(path.join(vault, ".huhu", "settings.json"), "utf8")) as { appearance: { density: string } }).appearance.density;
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
    await page.getByTestId("vault-name").click();
    await page.getByTestId("vault-open-other").click();
    await expect.poll(() => page.evaluate(async () => (await window.huhuHost.vault.state()).path)).toBe(target);
    await engineReady(page);
    await expect(page.getByTestId("vault-name")).toContainText(path.basename(target));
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
        if (!intercepted && input === `${baseUrl}/api/v1/call` && init?.method === "POST" && typeof init.body === "string") {
          const request = JSON.parse(init.body) as { capability?: string; input?: { patch?: { appearance?: { density?: string } } } };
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
            const previousGroup = element.parentElement!.previousElementSibling!.querySelector(".hu-settings-group")!;
            return {
              radii: [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius],
              rowRadius: rowStyle.borderTopLeftRadius,
              rowPad: [rowStyle.paddingBlockStart, rowStyle.paddingBlockEnd, rowStyle.paddingInlineStart, rowStyle.paddingInlineEnd],
              gap: rowStyle.columnGap,
              descriptionGap: description.getBoundingClientRect().top - primary.firstElementChild!.getBoundingClientRect().bottom,
              headingGap: element.getBoundingClientRect().top - heading.getBoundingClientRect().bottom,
              groupGap: heading.getBoundingClientRect().top - previousGroup.getBoundingClientRect().bottom,
              singleColumn: rowStyle.gridTemplateColumns.split(" ").length === 1,
              aligned: new Set(rows.map((settingsRow) => Math.round(settingsRow.lastElementChild!.getBoundingClientRect().left))).size === 1,
            };
          });

        for (const theme of ["claude", "apple", "notion", "vercel"]) {
          await appearance.getByTestId(`theme-${theme}`).click();
          await expect(html).toHaveAttribute("data-theme", theme);
          for (const [label, mode] of [
            ["浅色", "light"],
            ["深色", "dark"],
          ] as const) {
            await appearance.getByRole("tab", { name: label, exact: true }).click();
            await expect(html).toHaveAttribute("data-mode", mode);
            await expect.poll(metrics).toMatchObject({
              radii: ["12px", "12px", "12px", "12px"],
              rowRadius: "0px",
              rowPad: ["12px", "12px", "16px", "16px"],
              gap: "32px",
              descriptionGap: 4,
              headingGap: 10,
              groupGap: 32,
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
          await expect.poll(metrics).toMatchObject({ singleColumn, rowPad: ["12px", "12px", singleColumn ? "12px" : "16px", singleColumn ? "12px" : "16px"] });
        }
        await group.evaluate((element) => element.style.removeProperty("inline-size"));
        await font.press("End");
        await expect(html).toHaveCSS("--font-size", "18px");
        await page.setViewportSize({ width: 390, height: 844 });
        await expect.poll(() => appearance.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
        const touch = appearance.getByRole("tab", { name: "触摸", exact: true });
        await touch.click();
        await expect(html).toHaveAttribute("data-density", "touch");
        await expect.poll(() => touch.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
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
