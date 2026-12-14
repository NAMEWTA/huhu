import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { capture as collect } from "../helpers/p7-capture.js";
import { WEB_MODULE_ROUTES, type TaskDto } from "../../../packages/contracts/src/index.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.skip(process.env["HUHU_P7_CAPTURE"] !== "1", "P7 产品逐页取证");
test.use({ trace: "off", screenshot: "off", video: "off", locale: "zh-CN", hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: "light" });

const capture = (page: Page, id: string) => collect(page, id, id.startsWith("phone-") ? "Chromium touch emulation" : "Chromium Web");

let desktop: Awaited<ReturnType<typeof openApp>>;
let link: string;
test.beforeAll(async () => {
  test.setTimeout(90000);
  const plugins = Object.fromEntries(["notes", "tasks", "inbox", "ledger", "mail", "safe", "homecli", "ssh", "automations", "versioning"].map((id) => [id, true]));
  const codex = test.info().outputPath("isolated-history");
  const records = path.join(codex, "sessions", "2026", "12", "14");
  mkdirSync(records, { recursive: true });
  desktop = await openApp({ CODEX_HOME: codex }, withPluginChoices(plugins, (vault) => {
    const id = "019a7c31-2b9e-7c12-85fd-98abc0123500";
    const rows = [
      { type: "session_meta", payload: { id, cwd: realpathSync(vault) } },
      { type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: "北入口无障碍路线" }] } },
    ];
    writeFileSync(path.join(records, "rollout-" + id + ".jsonl"), rows.map((row) => JSON.stringify(row) + "\n").join(""));
  }));
  await engineReady(desktop.page);
  link = (await createWebAccess(desktop.page, await startLocalHost(desktop.page), "逐页核对")).link;
});
test.afterAll(async () => desktop?.close());

test.describe("P7 独立网页", () => {
  test.use({ hasTouch: false, isMobile: false, viewport: { width: 1440, height: 900 } });
  test("任务与返回", async ({ page }) => {
    await connectWebWorkbench(page, link);
    await expect(page.getByTestId("home-dashboard")).toBeVisible();
    await capture(page, "web");
    await page.locator('[data-region="rail"] [data-module-id="tasks"]').click();
    await expect(page.getByTestId("task-quick-title")).toBeVisible();
    await capture(page, "web-tasks");
    await page.goBack();
    await expect(page.getByTestId("home-dashboard")).toBeVisible();
  });
});

test("P7 触屏工作台与导览", async ({ page }) => {
  await connectWebWorkbench(page, link);
  const nav = page.getByTestId("workbench-nav-button");
  for (const [width, height] of [[320, 640], [768, 1024], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByTestId("home-dashboard")).toBeVisible();
    await expect(nav).toBeVisible();
    await capture(page, "phone-" + width);
  }
  await nav.tap();
  await expect(page.getByTestId("workbench-drawer")).toBeVisible();
  await capture(page, "phone-drawer");
  await page.getByTestId("drawer-tour").tap();
  const skip = page.getByTestId("tour-skip");
  await expect(skip).toBeVisible();
  await capture(page, "phone-tour");
  await skip.tap();
  await expect(skip).toBeHidden();
  await expect(nav).toBeFocused();
});

test("P7 触屏快捷操作、通知与卡片参数", async ({ page }) => {
  await connectWebWorkbench(page, link);
  await page.getByTestId("home-quick").tap();
  const menu = page.getByRole("menu", { name: "快捷操作" });
  await expect(menu).toBeVisible();
  await capture(page, "phone-quick");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await page.getByTestId("bell").tap();
  const notice = page.getByTestId("notification-panel");
  await expect(notice).toBeVisible();
  await capture(page, "phone-notifications");
  await page.keyboard.press("Escape");
  await expect(notice).toBeHidden();
  await page.getByTestId("home-customize").tap();
  const add = page.getByRole("button", { name: "添加卡片", exact: true });
  await expect(add).toBeVisible();
  await capture(page, "phone-edit");
  await add.tap();
  const params = page.getByRole("button", { name: "查看 专注 的参数", exact: true });
  await expect(params).toBeVisible();
  await capture(page, "phone-catalog");
  await params.tap();
  await expect(page.getByText("专注 · 参数", { exact: true })).toBeVisible();
  await capture(page, "phone-params");
  await page.keyboard.press("Escape");
  await expect(params).toBeHidden();
  await page.getByRole("button", { name: "取消编辑", exact: true }).tap();
  await expect(page.getByTestId("home-customize")).toBeVisible();
});

for (const { module: id, segment } of WEB_MODULE_ROUTES) {
  if (id === "home") continue;
  test("P7 触屏入口 " + id, async ({ page }) => {
    await connectWebWorkbench(page, link);
    const nav = page.getByTestId("workbench-nav-button");
    await nav.tap();
    await page.getByTestId("drawer-module-" + id).tap();
    await expect(page.getByTestId("workbench-drawer")).toBeHidden();
    const surface = page.getByTestId(id === "plugins" ? "plugin-center" : id === "mail" ? "mail-workspace" : id + "-module").filter({ visible: true });
    await expect(surface).toBeVisible();
    expect(new URL(page.url()).pathname.split("/")[1]).toBe(segment);
    const notes = page.getByRole("dialog", { name: "笔记列表" });
    if (id === "notes") {
      await expect(notes.getByTestId("notes-resource-body")).toBeVisible();
      await expect(notes.getByText("加载文件树…", { exact: true })).toBeHidden();
    }
    await capture(page, "phone-" + id);
    if (id === "notes") {
      await notes.getByRole("button", { name: "关闭", exact: true }).tap();
      await expect(notes).toBeHidden();
    } else if (id === "settings") {
      await page.getByTestId("section-nav-button").tap();
      const drawer = page.getByTestId("section-nav-drawer");
      await expect(drawer.getByTestId("settings-nav-shortcuts")).toBeVisible();
      await capture(page, "phone-settings-nav");
      await drawer.getByTestId("settings-nav-shortcuts").tap();
      await expect(drawer).toBeHidden();
    } else if (id === "safe") {
      const master = "p7-isolated-browser-vault";
      await surface.getByLabel("主密码", { exact: true }).fill(master);
      await surface.getByLabel("确认主密码").fill(master);
      await surface.getByLabel("我已了解").check();
      await surface.getByRole("button", { name: "创建保险箱" }).tap();
      await surface.getByTestId("safe-new").tap({ timeout: 15000 });
      const editor = page.getByTestId("safe-item-dialog");
      await editor.getByLabel("名称（必填）").fill("地图印刷");
      await editor.getByLabel("账号（必填）").fill("陈舟 · 排版");
      await editor.getByRole("button", { name: "再添加一个账号" }).tap();
      await editor.getByLabel("账号（必填）").last().fill("林可 · 校对");
      await editor.getByTestId("safe-save").tap();
      await expect(editor).toBeHidden();
      const back = (name: string) => surface.getByRole("button", { name, exact: true });
      if (await back("返回账号").isVisible()) await back("返回账号").tap();
      await back("返回条目").tap();
      await surface.getByTestId("safe-item").filter({ hasText: "地图印刷" }).tap();
      const accounts = surface.getByTestId("safe-account-row");
      await expect(accounts).toHaveCount(2);
      await capture(page, "phone-safe-accounts");
      await accounts.filter({ hasText: "林可 · 校对" }).tap();
      await expect(surface.getByTestId("safe-account-detail")).toContainText("林可 · 校对");
      await capture(page, "phone-safe-detail");
      await back("返回账号").tap();
      await back("返回条目").tap();
      await back("手动锁定").tap();
      await expect(surface.getByTestId("safe-locked")).toBeVisible();
    } else if (id === "homecli") {
      await surface.getByRole("button", { name: "会话导航", exact: true }).tap();
      const drawer = page.getByTestId("homecli-sidebar-drawer");
      await expect(drawer.getByRole("button", { name: "全部会话", exact: true })).toBeVisible();
      const agents = drawer.getByRole("button", { name: "Agents", exact: true });
      await agents.tap();
      await expect(agents).toHaveAttribute("aria-expanded", "true");
      await expect(drawer.getByText("暂无运行中的 Agent", { exact: true })).toBeVisible();
      await capture(page, "phone-homecli-agents");
      await drawer.getByRole("button", { name: "关闭会话导航" }).tap();
      await expect(drawer).toBeHidden();
      await surface.getByRole("tab", { name: "历史", exact: true }).tap();
      const history = page.getByTestId("homecli-history");
      const item = history.getByText("北入口无障碍路线", { exact: true });
      await expect(item).toBeVisible();
      await capture(page, "phone-homecli-history");
      await item.tap();
      const detail = page.getByTestId("history-transcript");
      await expect(detail).toContainText("北入口无障碍路线");
      await capture(page, "phone-homecli-detail");
      await detail.getByRole("button", { name: "返回历史" }).tap();
      await expect(item).toBeVisible();
    } else if (id === "tasks") {
      const title = "北入口无障碍路线";
      const quick = page.getByTestId("task-quick-title");
      await quick.fill(title);
      await quick.press("Enter");
      await expect(quick).toHaveValue("");
      const read = async () => (await call<TaskDto[]>(desktop.page, "tasks.list", { category: "all" })).filter((item) => item.title === title);
      await expect.poll(read).toHaveLength(1);
      const [saved] = await read();
      const row = page.locator('[data-testid="task-row"][data-task-id="' + saved!.id + '"]');
      await row.getByTestId("task-open").tap();
      await expect(page.getByTestId("task-detail-editor").getByRole("textbox", { name: "任务名称" })).toHaveValue(title);
      await capture(page, "phone-task-detail");
      await page.getByRole("button", { name: "返回接下来", exact: true }).tap();
      await expect(row).toContainText(title);
    }
    await nav.tap();
    await page.getByTestId("drawer-module-home").tap();
    await expect(page.getByTestId("home-dashboard")).toBeVisible();
  });
}
