import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { boot } from "../../../apps/engine/src/boot.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import type { DashboardView } from "@huhu/contracts";
import {
  webKeyLink,
  type AccessKeyCreateResult,
  type PublicHostStatus,
} from "../../../packages/contracts/src/public-host.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { rmTree } from "../helpers/launch.js";
import { connectWebWorkbench, engineCall } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

async function openCardDialog(
  page: Page,
  trigger: Locator,
  dialog: Locator,
  field: Locator,
  selector: string,
  display: string,
  activation: "keyboard" | "touch",
) {
  const release = Promise.withResolvers<void>();
  const attempts: string[] = [];
  const styles = /\.css(?:\?.*)?$/;
  const panel = dialog.locator(selector).first();
  await page.route(styles, async (route) => {
    const href = route.request().url();
    if (new URL(href).origin !== new URL(page.url()).origin) return route.continue();
    const response = await route.fetch({ maxRedirects: 0 });
    if (!response.ok() || !(await response.text()).includes(selector)) return route.fulfill({ response });
    attempts.push(href);
    if (attempts.length === 1) return route.abort("failed");
    await release.promise;
    return route.fulfill({ response });
  });
  try {
    await trigger.press("Enter");
    await expect(field).toBeFocused();
    const failure = dialog.getByRole("status").filter({ hasText: "加载失败" });
    const retry = failure.getByRole("button", { name: "重试", exact: true });
    await expect(retry).toBeVisible();
    expect(attempts).toHaveLength(1);
    await expect(panel).toHaveCount(0);
    await field.fill("暂存输入");
    if (activation === "keyboard") await retry.press("Enter");
    else await retry.tap();
    await expect.poll(() => attempts.length).toBe(2);
    await expect(panel).toHaveCount(0);
    await expect(field).toHaveValue("暂存输入");
    if (activation === "keyboard") await expect(field).toBeFocused();
    else await field.fill("");
    release.resolve();
    await expect(panel).toHaveCSS("display", display);
    if (activation === "keyboard") {
      await expect(field).toBeFocused();
      await expect(field).toHaveValue("暂存输入");
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.tap();
    await expect(field).toBeFocused();
    await expect(panel).toHaveCSS("display", display);
    expect(attempts).toEqual([attempts[0], attempts[0]]);
    expect(
      await page.evaluate(
        (url) => [...document.styleSheets].filter((sheet) => sheet.href === url && !sheet.disabled).length,
        attempts[0],
      ),
    ).toBe(1);
  } finally {
    release.resolve();
    await page.unroute(styles);
  }
}

test("A17 首页工作室窄屏读回整板，排序取消、标题、习惯、修订冲突、停用占位及零卡恢复", async ({ browser }) => {
  test.setTimeout(120000);
  const root = mkdtempSync(path.join(tmpdir(), "huhu-studio-"));
  const vaultPath = path.join(root, "studio");
  const device = path.join(root, "device");
  mkdirSync(device);
  seedPluginPreferences(vaultPath, { notes: true, tasks: true, automations: true });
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
    const key = await engineCall<AccessKeyCreateResult>(engine, "access.keys.create", {
      name: "首页回读",
      purpose: "web",
    });
    const link = webKeyLink(status, key.token);
    if (!link) throw new Error("缺少本机 Web 测试入口");
    const name = "山海资料库".repeat(9);
    await engineCall(engine, "vault.update", { name });
    const read = async () => (await engineCall<DashboardView>(engine, "home.dashboard.get", {})).board;
    const original = await read();
    const page = await browser.newPage({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 375, height: 740 },
      reducedMotion: "reduce",
    });
    try {
      await connectWebWorkbench(page, link);
      const home = page.getByTestId("home-module");
      const board = home.getByTestId("home-dashboard");
      const customize = home.getByTestId("home-customize");
      const save = board.getByTestId("home-dashboard-save");
      const cancel = board.getByTestId("home-dashboard-cancel");
      const card = (id: string) => board.locator('[data-instance-id="' + id + '"]');
      const order = () =>
        board
          .locator(".hu-dashboard-tile")
          .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-instance-id")));
      const header = home.locator(".hu-page-head");
      await expect(header.getByRole("heading", { name: "首页工作室" })).toBeVisible();
      const vault = header.locator(".shell-studio-name");
      await expect(vault).toHaveText(name);
      await expect(vault).toHaveAttribute("title", name);
      await expect(vault).toHaveCSS("text-overflow", "ellipsis");
      expect(await vault.evaluate((n) => n.scrollWidth > n.clientWidth && n.clientWidth > 0)).toBe(true);
      await expect(header.getByRole("button", { name: "关闭欢迎卡片" })).toBeVisible();
      expect(await home.evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(true);
      const kpi = board.getByTestId("card-open").locator("strong");
      await expect(kpi).toHaveCSS("font-size", "24px");
      await expect(kpi).toHaveCSS("font-variant-numeric", "tabular-nums");
      await expect(kpi).toHaveText(/^0/);
      await engineCall(engine, "tasks.create", { title: "核对首页联动" });
      await expect(kpi).toHaveText(/^1/);
      const clock = board.getByTestId("focus-time");
      await expect(clock).toHaveText("25:00");
      await expect(clock.locator("circle[stroke-dasharray]")).toHaveAttribute("stroke-dashoffset", "100");
      await expect(board.locator(".hu-dashboard-canvas")).toHaveAttribute("data-dashboard-narrow", "true");
      const initial = await order();
      const move = card("default-focus").locator("[data-dashboard-drag]");
      await customize.tap();
      await move.press("ArrowUp");
      await expect.poll(order).not.toEqual(initial);
      await expect(move).toBeFocused();
      await cancel.tap();
      await expect.poll(order).toEqual(initial);
      expect(await read()).toEqual(original);

      await customize.tap();
      await move.press("ArrowUp");
      const settings = page.getByTestId("home-dashboard-card-settings");
      const title = settings.getByRole("textbox", { name: "卡片标题" });
      await openCardDialog(
        page,
        card("default-focus").locator("[data-dashboard-settings-trigger]"),
        settings,
        title,
        ".hu-dashboard-card-settings-row",
        "flex",
        "keyboard",
      );
      await title.fill("午间阅读");
      await settings.getByRole("button", { name: "完成", exact: true }).tap();
      // The native modal keeps the board inert until the exit animation finishes.
      await expect(settings).toHaveCount(0);
      await expect(card("default-focus").locator("[data-dashboard-settings-trigger]")).toBeFocused();
      const catalog = page.getByRole("dialog", { name: "添加卡片" });
      await openCardDialog(
        page,
        board.getByTestId("home-dashboard-add"),
        catalog,
        catalog.getByRole("searchbox", { name: "搜索卡片" }),
        ".hu-dashboard-catalog-card",
        "flex",
        "touch",
      );
      await page.getByRole("button", { name: "添加 习惯", exact: true }).tap();
      await expect(board.getByTestId("card-habits")).toBeVisible();
      const arranged = await order();
      expect(await read()).toEqual(original);
      await save.tap();
      await expect(customize).toBeEnabled();
      const saved = await read();
      expect(saved.revision).not.toEqual(original.revision);
      expect(saved.instances).toContainEqual(
        expect.objectContaining({ instanceId: "default-focus", title: "午间阅读" }),
      );
      await page.reload();
      await engineReady(page);
      await expect.poll(order).toEqual(arranged);
      await expect(board.getByTestId("card-focus").getByRole("heading")).toHaveText("午间阅读");
      await expect(board.getByTestId("card-habits")).toBeVisible();

      await customize.tap();
      const hidden = card("default-focus").getByRole("checkbox", { name: "隐藏" });
      await hidden.check();
      const changed = await engineCall<DashboardView>(engine, "home.dashboard.update", {
        baseRevision: saved.revision,
        layout: saved.layout,
        instances: saved.instances.map((instance) =>
          instance.instanceId === "default-focus" ? { ...instance, title: "另一终端" } : instance,
        ),
      });
      await save.tap();
      await expect(board.getByText(/其他会话已保存新版本/)).toBeVisible();
      await expect(hidden).toBeChecked();
      expect(await read()).toEqual(changed.board);
      await board.getByRole("button", { name: "对照最新版本" }).tap();
      const comparison = page.getByRole("dialog", { name: "对照最新布局" });
      await expect(comparison).toBeVisible();
      await comparison.getByRole("button", { name: "采用最新布局", exact: true }).tap();
      await expect(board.getByTestId("card-focus").getByRole("heading")).toHaveText("另一终端");
      expect(await read()).toEqual(changed.board);

      await engineCall(engine, "plugins.setEnabled", { id: "tasks", enabled: false });
      await expect(card("default-tasks")).toContainText("卡片所需的插件已停用");
      await expect(board.getByTestId("card-open")).toHaveCount(0);
      await engineCall(engine, "plugins.setEnabled", { id: "tasks", enabled: true });
      await expect(card("default-tasks")).toContainText("核对首页联动");
      await expect(kpi).toHaveText(/^1/);
      expect(await read()).toEqual(changed.board);
      await customize.tap();
      for (const instance of changed.board.instances)
        await card(instance.instanceId).getByRole("checkbox", { name: "隐藏" }).check();
      await save.tap();
      await expect(home.getByText("首页尚未显示任何卡片。")).toBeVisible();
      expect((await read()).instances.every((instance) => instance.hidden)).toBe(true);
      await home.getByRole("button", { name: "添加首个小组件" }).tap();
      await page.getByRole("button", { name: "恢复隐藏卡片 另一终端", exact: true }).tap();
      await save.tap();
      await expect(customize).toBeEnabled();
      await page.reload();
      await engineReady(page);
      await expect(board.getByRole("heading", { name: "另一终端" })).toBeVisible();
      expect(
        (await read()).instances.filter((instance) => !instance.hidden).map((instance) => instance.instanceId),
      ).toEqual(["default-focus"]);
    } finally {
      await page.close();
    }
  } finally {
    await engine.shutdown();
    rmTree(root);
  }
});
