import { randomUUID } from "node:crypto";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { capture as collect } from "../helpers/p7-capture.js";
import { WEB_MODULE_ROUTES, type TaskDto } from "../../../packages/contracts/src/index.js";
import type { Space } from "../../../plugins/homecli/src/shared/space.js";
import type { WorkbenchAgent } from "../../../plugins/homecli/src/shared/workbench-agents.js";
import type { WorkspaceLaunchView, WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";
import { startHcMachineCore } from "../../../plugins/homecli/test/fixtures/hc-machine-core.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.skip(process.env["HUHU_P7_CAPTURE"] !== "1", "P7 产品逐页取证");
test.use({
  trace: "off",
  screenshot: "off",
  video: "off",
  locale: "zh-CN",
  hasTouch: true,
  isMobile: true,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  colorScheme: "light",
});

const capture = (page: Page, id: string) =>
  collect(page, id, id.startsWith("phone-") ? "Chromium touch emulation" : "Chromium Web");

let desktop: Awaited<ReturnType<typeof openApp>>;
let core: Awaited<ReturnType<typeof startHcMachineCore>>;
let link: string;
test.beforeAll(async () => {
  test.setTimeout(90000);
  const plugins = Object.fromEntries(
    ["notes", "tasks", "ledger", "mail", "safe", "homecli", "ssh", "automations", "versioning"].map((id) => [id, true]),
  );
  const codex = test.info().outputPath("isolated-history");
  const records = path.join(codex, "sessions", "2026", "12", "14");
  mkdirSync(records, { recursive: true });
  core = await startHcMachineCore();
  desktop = await openApp(
    {
      CODEX_HOME: codex,
      HC_TERMINAL_ID: undefined,
      HC_ENDPOINT: undefined,
      HC_SESSION: undefined,
      HUHU_HOMECLI_CORE_ENDPOINT: core.endpoint,
      HUHU_HOMECLI_CORE_SESSION: "p7-web",
    },
    withPluginChoices(plugins, (vault) => {
      const id = "019a7c31-2b9e-7c12-85fd-98abc0123500";
      const rows = [
        { type: "session_meta", payload: { id, cwd: realpathSync(vault) } },
        {
          type: "response_item",
          payload: { type: "message", role: "user", content: [{ type: "input_text", text: "北入口无障碍路线" }] },
        },
      ];
      writeFileSync(
        path.join(records, "rollout-" + id + ".jsonl"),
        rows.map((row) => JSON.stringify(row) + "\n").join(""),
      );
    }),
  );
  await engineReady(desktop.page);
  link = (await createWebAccess(desktop.page, await startLocalHost(desktop.page), "逐页核对")).link;
});
test.afterAll(async () => {
  try {
    await desktop?.close();
  } finally {
    await core?.close();
  }
});

async function prepareHomecli(page: Page) {
  test.setTimeout(90_000);
  const [space] = await call<Space[]>(page, "homecli.workspaces.local.list", {});
  if (!space || space.root !== realpathSync(desktop.vault)) throw new Error("未找到隔离资料库工作区");
  const scope = { spaceId: space.id, spaceRevision: space.revision };
  const layout = () => call<WorkspaceView>(page, "homecli.layout.local.get", { spaceId: space.id });
  // Pair and launch through the Web host so both bindings belong to this browser generation.
  // Only the isolated Core supplies process state. No provider CLI or external terminal is started.
  const launch = async (name: string, app: string, state: string) => {
    const result = await call<WorkspaceLaunchView>(page, "homecli.sessions.launchInWorkspace", {
      ...scope,
      provider: "shell",
      name,
      target: { kind: "tab" },
      requestId: randomUUID(),
      baseVersion: (await layout()).version,
    });
    const terminal = core.terminals.get(result.receipt.address);
    if (!terminal || terminal.labels["huhu.session"] !== result.sessionId || !result.placement)
      throw new Error("未取得原会话绑定");
    terminal.status = { app, state };
    return { ...result, placement: result.placement };
  };
  const guide = await launch("整理步道导览", "codex", "working");
  const review = await launch("审阅地图校样", "pi", "blocked");
  const read = () => call<WorkbenchAgent[]>(page, "homecli.sessions.agents", scope);
  const rows = await read();
  expect(rows).toHaveLength(2);
  expect(rows).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        spaceId: space.id,
        sessionId: guide.sessionId,
        address: guide.receipt.address,
        provider: "codex",
        activity: "running",
      }),
      expect.objectContaining({
        spaceId: space.id,
        sessionId: review.sessionId,
        address: review.receipt.address,
        provider: "pi",
        activity: "action",
      }),
    ]),
  );
  return { guide, review, rows, layout, read, space };
}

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
  for (const [width, height] of [
    [320, 640],
    [768, 1024],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByTestId("home-dashboard")).toBeVisible();
    await expect(nav).toBeVisible();
    await capture(page, "phone-" + width);
  }
  await nav.tap();
  await expect(page.getByTestId("workbench-drawer")).toBeVisible();
  await capture(page, "phone-drawer");
  await page.getByTestId("rail-tour").tap();
  const skip = page.getByTestId("tour-skip");
  await expect(skip).toBeVisible();
  await capture(page, "phone-tour");
  await skip.tap();
  await expect(skip).toBeHidden();
  await expect(nav).toBeFocused();
});

test("P7 触屏快捷操作、通知与卡片参数", async ({ page }) => {
  await connectWebWorkbench(page, link);
  await page.getByTestId("global-create").tap();
  const menu = page.getByRole("group", { name: "快捷新建" });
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
    const homecli = id === "homecli" ? await prepareHomecli(page) : undefined;
    const nav = page.getByTestId("workbench-nav-button");
    await nav.tap();
    await page.getByTestId("rail-module-" + id).tap();
    await expect(page.getByTestId("workbench-drawer")).toBeHidden();
    const surface = page
      .getByTestId(id === "plugins" ? "plugin-center" : id === "mail" ? "mail-workspace" : id + "-module")
      .filter({ visible: true });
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
    } else if (homecli) {
      const { guide, review, rows, layout, read, space } = homecli;
      const navigation = surface.getByRole("button", { name: "会话导航", exact: true });
      await navigation.tap();
      const drawer = page.getByTestId("homecli-sidebar-drawer");
      const entry = (name: string) => drawer.getByRole("button", { name, exact: true });
      await expect(entry("机器管理")).toBeVisible();
      await expect(entry("新建会话")).toBeEnabled();
      await expect(entry("全部会话")).toContainText("2");
      await expect(entry("会话历史")).toContainText("1", { timeout: 20_000 });
      await expect(entry("需要处理")).toContainText("1");
      await expect(drawer.getByTestId("homecli-space-item")).toHaveAttribute("data-space-id", space.id);
      const agents = entry("Agents");
      await agents.tap();
      await expect(agents).toHaveAttribute("aria-expanded", "true");
      const tree = drawer.getByTestId("homecli-agent");
      await expect(tree).toHaveCount(2);
      const running = tree.filter({ hasText: "整理步道导览" });
      const waiting = tree.filter({ hasText: "审阅地图校样" });
      await expect(running).toContainText("运行中");
      await expect(running).toHaveAttribute("data-session-id", guide.sessionId);
      await expect(waiting).toContainText("等待输入");
      await expect(waiting).toHaveAttribute(
        "data-agent-id",
        rows.find((row) => row.sessionId === review.sessionId)!.id,
      );
      await expect(waiting).toBeInViewport();
      const controls = [
        entry("全部会话"),
        entry("会话历史"),
        entry("需要处理"),
        drawer.getByTestId("homecli-space-item"),
        agents,
      ];
      let previousBottom = 0;
      for (const control of controls) {
        const bounds = await control.boundingBox();
        expect(bounds!.height).toBeGreaterThanOrEqual(44);
        expect(bounds!.y).toBeGreaterThanOrEqual(previousBottom);
        previousBottom = bounds!.y + bounds!.height;
      }
      await capture(page, "phone-homecli-agents");
      await entry("仅看需要处理的 Agent").tap();
      await expect(tree).toHaveCount(1);
      await expect(waiting).toBeVisible();
      await entry("显示全部 Agent").tap();
      await entry("需要处理").tap();
      const pending = surface.getByRole("region", { name: "需要处理", exact: true });
      await expect(pending.getByTestId("space-session")).toHaveCount(1);
      await expect(pending.getByTestId("space-session")).toHaveAttribute("data-session-id", review.sessionId);
      await navigation.tap();
      await entry("全部会话").tap();
      await expect(surface.getByTestId("space-session")).toHaveCount(2);
      await navigation.tap();
      await waiting.tap();
      await expect(drawer).toBeHidden();
      const pane = surface.getByTestId("workspace-pane").and(page.locator(`[data-session-id="${review.sessionId}"]`));
      await expect(pane).toHaveAttribute("data-pane-id", review.placement.leaf);
      await expect(pane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 20_000 });
      const panePath =
        "/homecli/" +
        [space.id, "pane", review.placement.tab, review.placement.leaf, review.sessionId]
          .map(encodeURIComponent)
          .join("/");
      await expect.poll(() => new URL(page.url()).pathname).toBe(panePath);
      const after = await read();
      expect(after).toHaveLength(rows.length);
      expect(after).toEqual(expect.arrayContaining(rows));
      expect(core.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(2);
      expect((await layout()).layout).toEqual(review.workspace.layout);
      await navigation.tap();
      await entry("会话历史").tap();
      await expect(drawer).toBeHidden();
      await expect(surface.getByRole("tab", { name: "历史", exact: true })).toHaveAttribute("aria-selected", "true");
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
      const read = async () =>
        (await call<TaskDto[]>(desktop.page, "tasks.list", { category: "all" })).filter((item) => item.title === title);
      await expect.poll(read).toHaveLength(1);
      const [saved] = await read();
      const row = page.locator('[data-testid="task-row"][data-task-id="' + saved!.id + '"]');
      await row.getByTestId("task-open").tap();
      await expect(page.getByTestId("task-detail-editor").getByRole("textbox", { name: "任务名称" })).toHaveValue(
        title,
      );
      await capture(page, "phone-task-detail");
      await page.getByRole("button", { name: "返回接下来", exact: true }).tap();
      await expect(row).toContainText(title);
    }
    await nav.tap();
    await page.getByTestId("rail-module-home").tap();
    await expect(page.getByTestId("home-dashboard")).toBeVisible();
  });
}
