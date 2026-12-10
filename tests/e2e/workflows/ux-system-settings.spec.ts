import { chromium, expect, test, type Page, type Route } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { HostAccessStatus, Settings } from "../../../packages/contracts/src/index.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const rail = (page: Page) => page.getByRole("navigation", { name: "功能图标栏" });
const toast = (page: Page, message: string) => page.locator("[data-sonner-toast]").filter({ hasText: message });

async function openSettings(page: Page, section: string) {
  if (!(await page.getByTestId("settings-module").isVisible())) await rail(page).getByRole("button", { name: "设置", exact: true }).click();
  await page.getByTestId(`settings-nav-${section}`).click();
}

test("UX05 Electron 外观实时预览、保存回滚和撤销，数据包一次选择即导出", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp();
  const { app, page } = desktop;
  const directory = await mkdtemp(path.join(tmpdir(), "huhu-ux05-export-"));
  const destination = path.join(directory, "settings-backup.zip");
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1280, height: 850 });
    await openSettings(page, "appearance");
    const slider = page.getByRole("slider", { name: "界面字号" });
    const html = page.locator("html");
    await expect(slider).toHaveValue("14");
    let fontWrites = 0;
    let rejectNext = false;
    const trackFontWrite = async (route: Route) => {
      const request = route.request();
      if (request.method() === "POST") {
        const body = request.postDataJSON();
        if (body?.capability === "settings.update" && body.input?.patch?.appearance?.fontSize !== undefined) {
          fontWrites += 1;
          if (rejectNext) {
            rejectNext = false;
            await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, json: { ok: false, error: { code: "VALIDATION", message: "测试字号无法保存" } } });
            return;
          }
        }
      }
      await route.continue();
    };
    await page.route("**/api/v1/call", trackFontWrite);
    try {
      await slider.scrollIntoViewIfNeeded();
      const box = (await slider.boundingBox())!;
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + box.width / 2, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.8, y, { steps: 4 });
      const preview = await slider.inputValue();
      expect(Number(preview)).toBeGreaterThan(14);
      await expect(html).toHaveCSS("--font-size", preview + "px");
      expect(fontWrites).toBe(0);
      await page.mouse.up();
      await expect.poll(() => fontWrites).toBe(1);
      await expect.poll(async () => (await call<Settings>(page, "settings.get", {})).appearance.fontSize).toBe(Number(preview));

      rejectNext = true;
      await slider.fill("12");
      await expect(toast(page, "测试字号无法保存")).toBeVisible();
      await expect(slider).toHaveValue(preview);
      await expect(html).toHaveCSS("--font-size", preview + "px");
      expect(fontWrites).toBe(2);

      await page.getByRole("button", { name: "恢复默认外观", exact: true }).click();
      await expect(slider).toHaveValue("14");
      await toast(page, "已恢复默认外观").getByRole("button", { name: "撤销" }).click();
      await expect(slider).toHaveValue(preview);
      await expect.poll(async () => (await call<Settings>(page, "settings.get", {})).appearance.fontSize).toBe(Number(preview));
    } finally {
      await page.mouse.up();
      await page.unrouteAll({ behavior: "wait" });
    }

    await openSettings(page, "data");
    await page.getByRole("tab", { name: "导出与迁移" }).click();
    await app.evaluate(({ dialog }, output) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: output });
    }, destination);
    await page.getByRole("button", { name: "导出数据包", exact: true }).click();
    await expect(page.getByTestId("export-path")).toHaveText(destination);
    await expect(page.getByTestId("export-sha")).toHaveText(
      createHash("sha256")
        .update(await readFile(destination))
        .digest("hex"),
    );
  } finally {
    try {
      await desktop.close();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
});

test("UX05 Electron 网页访问字段、插件撤销和开发者测试台", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp({}, withPluginChoices({ notes: true }));
  const { page } = desktop;
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1280, height: 850 });
    await openSettings(page, "host-access");
    const webAccess = page.getByRole("switch", { name: "允许浏览器访问" });
    const address = page.getByLabel("监听地址", { exact: true });
    const origin = page.getByLabel("外部访问域名（HTTPS，可选）", { exact: true });
    await expect(address).toBeHidden();
    await webAccess.click();
    await expect(address).toHaveValue("127.0.0.1");
    await expect(origin).toBeHidden();
    await page.getByText("高级选项", { exact: true }).click();
    await expect(origin).toBeVisible();
    await page.getByRole("button", { name: "应用设置" }).click();
    await expect(toast(page, "已更新网页访问设置")).toBeVisible();
    await expect.poll(async () => (await call<HostAccessStatus>(page, "host.status", {})).listener.state).toBe("running");
    await webAccess.click();
    await expect(address).toBeHidden();
    await page.getByRole("button", { name: "应用设置" }).click();
    await page.getByRole("dialog", { name: "停止网页访问？" }).getByRole("button", { name: "停止网页访问" }).click();
    await expect.poll(async () => (await call<HostAccessStatus>(page, "host.status", {})).listener.state).toBe("stopped");

    await rail(page).getByRole("button", { name: "插件中心", exact: true }).click();
    await page.getByTestId("plugin-row").filter({ hasText: "知识库" }).click();
    const toggle = page.getByTestId("plugin-detail").getByRole("switch", { name: "在此资料库启用" });
    await expect(toggle).toBeChecked();
    await toggle.click();
    const confirm = page.getByTestId("plugin-dependency-confirm");
    const disabled = toast(page, "已停用「知识库」");
    await expect(confirm.or(disabled).first()).toBeVisible();
    if (await confirm.isVisible()) await confirm.click();
    await expect(toggle).not.toBeChecked();
    await expect(rail(page).getByRole("button", { name: "知识库", exact: true })).toHaveCount(0);
    await disabled.getByRole("button", { name: "撤销" }).click();
    await expect(toggle).toBeChecked();
    await expect(rail(page).getByRole("button", { name: "知识库", exact: true })).toBeVisible();

    await rail(page).getByRole("button", { name: "能力网关", exact: true }).click();
    const bench = page.getByLabel("测试台", { exact: true });
    await expect(bench).toBeHidden();
    await page.getByText("开发者测试台", { exact: true }).click();
    await expect(bench).toBeVisible();
    await bench.fill("vault.info");
    await page.getByTestId("bench-invoke").click();
    await expect(page.getByTestId("bench-result")).toHaveAttribute("data-ok", "true");
  } finally {
    await desktop.close();
  }
});

test("UX05 公开 Web 在 macOS 浏览器显示实际快捷键", async () => {
  const desktop = await openApp();
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "设置快捷键验收");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "userAgentData", { value: { platform: "macOS" } });
      });
      await connectWebWorkbench(page, access.link);
      await openSettings(page, "shortcuts");
      await expect(page.getByTestId("shortcut-row").filter({ hasText: "命令面板" }).first()).toContainText("⌘+K");
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
