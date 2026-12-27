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
  if (!(await page.getByTestId("settings-module").isVisible()))
    await rail(page).getByRole("button", { name: "设置", exact: true }).click();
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
            await route.fulfill({
              status: 200,
              headers: { "access-control-allow-origin": "*" },
              json: { ok: false, error: { code: "VALIDATION", message: "测试字号无法保存" } },
            });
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
      await expect
        .poll(async () => (await call<Settings>(page, "settings.get", {})).appearance.fontSize)
        .toBe(Number(preview));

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
      await expect
        .poll(async () => (await call<Settings>(page, "settings.get", {})).appearance.fontSize)
        .toBe(Number(preview));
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
    await expect
      .poll(async () => (await call<HostAccessStatus>(page, "host.status", {})).listener.state)
      .toBe("running");
    await webAccess.click();
    await expect(address).toBeHidden();
    await page.getByRole("button", { name: "应用设置" }).click();
    await page.getByRole("dialog", { name: "停止网页访问？" }).getByRole("button", { name: "停止网页访问" }).click();
    await expect
      .poll(async () => (await call<HostAccessStatus>(page, "host.status", {})).listener.state)
      .toBe("stopped");

    await rail(page).getByRole("button", { name: "插件中心", exact: true }).click();
    await page.getByTestId("plugin-row").filter({ hasText: "知识库" }).click();
    const detail = page.locator('[data-pane="plugin:notes"][data-layer="active"]').getByTestId("plugin-detail");
    const toggle = detail.getByRole("switch", { name: "在此资料库启用" });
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
    await page.getByRole("tab", { name: "服务端" }).click();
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

test("J16 新资料库按真实检查结果定位存储，重新运行可立即取消，失败可重试", async () => {
  const desktop = await openApp({}, withPluginChoices({ safe: true, homecli: true }));
  const { page } = desktop;
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await rail(page).getByRole("button", { name: "健康中心", exact: true }).click();
    const run = page.getByTestId("health-run");
    const save = page.getByTestId("health-export");
    const overall = page.getByTestId("health-overall");
    await expect(overall).toHaveText("尚未检查");
    await expect(save).toBeDisabled();
    await expect(page.getByTestId("health-check")).toHaveCount(6);
    await run.press("Enter");
    await expect(save).toBeEnabled();
    const index = page.getByRole("button", { name: "索引 · 前往数据与存储" });
    await expect(index).toBeVisible();
    await expect(page.locator('[data-check="safe"]')).toHaveAttribute("data-result", "info");
    const checks = page.getByTestId("health-check");
    await expect(checks).toHaveCount(6);
    const symbol = checks.nth(1).locator(":scope > svg");
    await expect(symbol).toHaveCSS("animation-delay", "0.025s");
    const wait = checks.first().locator(".hu-status-wait");
    let repeat = 0;
    let waiting = false;
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      if (request.method() !== "POST" || request.postDataJSON()?.capability !== "health.run") return route.continue();
      repeat++;
      if (repeat === 1) {
        const response = await route.fetch();
        waiting = true;
        await hold;
        // 取消后 Chromium 可能已销毁请求。
        await route.fulfill({ response }).catch(() => undefined);
        return;
      }
      if (repeat === 2) {
        return route.fulfill({
          headers: { "access-control-allow-origin": "*" },
          json: { ok: false, error: { code: "INTERNAL", message: "检查暂时不可用" } },
        });
      }
      return route.continue();
    });
    await run.press("Enter");
    await expect(page.locator('[data-result="running"][data-testid="health-check"]')).toHaveCount(6);
    await expect(symbol).toHaveCSS("animation-name", "hu-spin");
    await expect(wait).toHaveCSS("opacity", "1");
    await expect(wait).toBeVisible();
    await expect(index).toHaveCount(0);
    await expect(save).toBeDisabled();
    await expect.poll(() => waiting).toBe(true);
    await run.press("Enter");
    release();
    await expect(overall).toHaveText("已取消");
    await expect(wait).toHaveCSS("opacity", "0");
    await expect(save).toBeDisabled();
    await run.press("Enter");
    await expect(overall).toHaveText("诊断没有运行成功");
    await expect(save).toBeDisabled();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await run.press("Enter");
    await expect(save).toBeEnabled();
    await expect(symbol).toHaveCSS("animation-name", "none");
    await expect(index).toBeVisible();
    await index.press("Enter");
    await expect(page.getByTestId("settings-storage")).toBeVisible();
    await page.getByRole("tab", { name: "索引与恢复" }).click();
    await expect(page.getByTestId("storage-reindex")).toBeVisible();
    await expect(page.getByTestId("settings-storage")).not.toContainText(/向量|嵌入模型/);
  } finally {
    release();
    await desktop.close();
  }
});

test("J16 日志与通知的来源、空结果和清除筛选，窄窗查找系统与插件设置", async () => {
  const desktop = await openApp({}, withPluginChoices({ versioning: true }));
  const { page } = desktop;
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1280, height: 850 });
    await call(page, "notes.create", { name: "核对通知", body: "事件来源筛选" });
    await expect
      .poll(async () => (await call<{ modules: string[] }>(page, "health.events", { limit: 10 })).modules)
      .toContain("笔记");
    await rail(page).getByRole("button", { name: "健康中心", exact: true }).click();
    await page.getByTestId("health-nav-logs").click();
    const events = page.getByRole("textbox", { name: "搜索事件内容或来源…" });
    const source = page.getByRole("combobox", { name: "事件来源" });
    await source.selectOption({ label: "笔记" });
    await expect(source).toHaveValue("笔记");
    await events.fill("不存在的事件-j16");
    await expect(page.getByText("没有匹配的事件", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "清除筛选", exact: true }).click();
    await expect(events).toBeFocused();
    await expect(source).toHaveValue("");
    await page.getByTestId("health-nav-notifications").click();
    const notices = page.getByRole("textbox", { name: "搜索通知内容或来源…" });
    await page.getByRole("combobox", { name: "通知状态" }).selectOption("unread");
    await notices.fill("不存在的通知-j16");
    await expect(page.getByText("没有匹配的通知", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "清除筛选", exact: true }).click();
    await expect(notices).toBeFocused();
    await expect(page.getByRole("combobox", { name: "通知状态" })).toHaveValue("");

    await openSettings(page, "vault");
    await page.setViewportSize({ width: 640, height: 800 });
    const lookup = page.getByRole("combobox", { name: "查找设置" });
    await lookup.fill("快捷键");
    await lookup.press("Enter");
    const search = page.getByRole("textbox", { name: "搜索操作、按键或范围…" });
    await search.fill("F6");
    await expect(page.getByTestId("shortcut-row")).toHaveCount(1);
    await lookup.fill("网页与远程");
    await lookup.press("Enter");
    const toggle = page.getByRole("switch", { name: "允许浏览器访问" });
    await toggle.click();
    await page.getByLabel("监听地址", { exact: true }).fill("127.0.0.2");
    await page.getByRole("button", { name: "取消更改" }).click();
    await expect(toggle).not.toBeChecked();
    await expect(page.getByTestId("host-network-fields")).toBeHidden();
    await lookup.fill("版本与同步");
    await expect(page.getByRole("option", { name: /版本与同步.*插件/ })).toBeVisible();
    await lookup.press("Enter");
    await expect(
      page.getByTestId("settings-module").getByRole("heading", { name: "版本与同步", exact: true }).first(),
    ).toBeVisible();
    await lookup.fill("快捷键");
    await lookup.press("Enter");
    await expect(search).toHaveValue("F6");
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
