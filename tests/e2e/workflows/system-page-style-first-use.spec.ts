import { expect, test } from "@playwright/test";
import { openOwnedApp } from "../helpers/launch.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test("A14 系统页面在实际首用时具备自己的布局，往返后仍可操作", async () => {
  const { page, close } = await openOwnedApp();
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1280, height: 850 });
    const slot = (n: number) => page.locator('link[data-huhu-style-slot="' + n + '"]');
    await expect(page.getByTestId("home-dashboard")).toBeVisible();
    await expect(slot(76)).toHaveCount(1);
    await expect(slot(77)).toHaveCount(1);
    for (const n of [38, 56, 79]) await expect(slot(n)).toHaveCount(0);
    const rail = page.locator('[data-region="rail"]');
    await rail.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("settings-nav-data").click();
    const storage = page.getByTestId("settings-storage").locator(".shell-storage-symbol");
    await expect(storage).toBeVisible();
    await expect(slot(22)).toHaveCount(1);
    await expect(slot(27)).toHaveCount(1);
    await expect(slot(38)).toHaveCount(1);
    for (const n of [56, 79]) await expect(slot(n)).toHaveCount(0);
    await expect(storage).toHaveCSS("display", "grid");

    await page.getByTestId("settings-nav-vault").click();
    const counts = page.getByTestId("svault-counts");
    await expect(counts).toBeVisible();
    await expect(counts).toHaveCSS("display", "grid");
    await expect(counts).toHaveCSS("gap", "12px");

    await page.getByTestId("settings-nav-about").click();
    const sources = page.getByTestId("settings-about").locator(".shell-source-link-list");
    await expect(sources.getByRole("link").first()).toBeVisible();
    await expect(sources).toHaveCSS("flex-direction", "column");

    await rail.getByRole("button", { name: "插件中心", exact: true }).click();
    const plugin = page.getByTestId("plugin-center").getByTestId("plugin-row").first();
    await expect(plugin).toBeVisible();
    await expect(slot(22)).toHaveCount(1);
    await expect(slot(27)).toHaveCount(1);
    await expect(slot(38)).toHaveCount(1);
    await expect(slot(76)).toHaveCount(1);
    await expect(slot(77)).toHaveCount(1);
    await expect(page.getByTestId("plugin-center").locator(".hu-sortable-list").first()).toHaveCSS(
      "flex-direction",
      "column",
    );
    await expect(plugin.locator(".shell-plugin-mini-icon")).toHaveCSS("display", "grid");
    await plugin.press("Enter");
    await expect(page.getByTestId("plugin-center").getByTestId("plugin-detail")).toBeVisible();

    await page.getByTestId("rail-module-gateway").click();
    const gateway = page.getByTestId("gateway-module");
    await expect(gateway.getByRole("heading", { name: "CLI 命令行" })).toBeVisible();
    await expect(gateway.locator(".hu-gateway-overview").first()).toHaveCSS("padding-top", "22px");
    await rail.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("settings-nav-data").click();
    await expect(storage).toHaveCSS("display", "grid");
  } finally {
    await close();
  }
});
