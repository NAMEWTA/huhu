import {
  createLocalSpace,
  expectHomecliCoreConnected,
  openAgentHistory,
  openWorkspaceTool,
} from "./helpers/homecli-tools.js";
import { expectTime, fillDate, fillTime } from "./helpers/date-fields.js";
import {
  _electron as electron,
  chromium,
  expect,
  test,
  type Browser,
  type ElectronApplication,
  type Page,
} from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { nextPlanSlot } from "../../plugins/automations/src/engine/clock.js";
import { exportPackage, Vault } from "../../packages/vault/src/index.js";
import { AUTOMATION_DATABASE_PATH } from "../../packages/vault/src/paths.js";
import {
  DOMAIN_AUTOMATION_ACTIONS,
  TASK_AUTOMATION_ACTIONS,
  PlanSchema,
  PlanListPageSchema,
  PlanMutationResultSchema,
  pluginUninstallTarget,
  type Occurrence,
} from "../../packages/contracts/src/index.js";
import type { CapabilityResult, PluginStatus, TaskDto } from "../../packages/contracts/src/index.js";
import { seedPluginPreferences } from "../../apps/engine/test/fixtures/plugin-preferences.js";
import { startCodexResponsesFixture } from "../../plugins/homecli/test/fixtures/codex-responses.js";
import type { RecentTaskRun } from "../../plugins/tasks/src/engine/dispatch-store.js";
import { pauseDefaultTaskScan } from "./helpers/task-codex.js";
import { candidateEnvironment, candidateHostHc } from "./helpers/candidate-package.js";
import { clearProfileZoom, rmTree, stopVaultCore, stubSystemTrash, testEnv, USER_DATA_ARG } from "./helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost, stopLocalHost } from "./helpers/public-workbench.js";
import { exerciseTaskReminderLifecycle } from "./helpers/task-reminder-lifecycle.js";
import { treeFolder, treeItem, treeMenu, treeRename } from "./helpers/tree.js";
import { call, engineReady, waitForVaultSwitch } from "./knowledge/session-slow-bridge.js";

const root = path.resolve(import.meta.dirname, "../../apps/desktop");

const HERDR = process.env["HUHU_HOMECLI_HC_BIN"] ?? "";

async function startShellProof(page: Page, marker: string) {
  const windows = process.platform === "win32";
  if (windows) await expect(page.locator(".xterm-rows")).toContainText(/PS .*?>/u, { timeout: 20_000 });
  const assignment = windows ? "$HUHU_REATTACH_PROOF = 6 * 7" : "export HUHU_REATTACH_PROOF=$((6*7))";
  await page.locator(".xterm-helper-textarea").focus();
  await page.keyboard.type(`${assignment}; echo "${marker}-$HUHU_REATTACH_PROOF"`);
  await page.keyboard.press("Enter");
  await expect(page.locator(".xterm-rows")).toContainText(`${marker}-42`, { timeout: 10_000 });
}

async function launch(
  vault: string,
  extraEnv: Record<string, string> = {},
  appRoot = root,
): Promise<ElectronApplication> {
  clearProfileZoom();
  return electron.launch({
    args: [appRoot, "--no-sandbox", USER_DATA_ARG],
    env: { ...testEnv(), HUHU_VAULT: vault, ...(existsSync(HERDR) ? { HUHU_HOMECLI_HC_BIN: HERDR } : {}), ...extraEnv },
  });
}

async function closeHomecliFixture(
  vault: string,
  app: ElectronApplication | undefined,
  fixture = vault,
): Promise<void> {
  try {
    if (app) {
      try {
        await Promise.all(app.windows().map((window) => window.unrouteAll({ behavior: "ignoreErrors" })));
      } finally {
        await app.close();
      }
    }
  } finally {
    await stopVaultCore(vault);
    rmTree(fixture);
  }
}

/** 不指定 HUHU_VAULT 启动：显示启动页。目录选择框用主进程里的桩替换（原生对话框无法被 Playwright 驱动）。 */
/** 应用版本号：单一来源是 apps/desktop/package.json（由 sync-version 同步，预发布时带 -rc.N 后缀）。 */
const APP_VERSION = (JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as { version: string }).version;

async function launchBare(profile = USER_DATA_ARG): Promise<ElectronApplication> {
  clearProfileZoom();
  const env = { ...testEnv(), ...(existsSync(HERDR) ? { HUHU_HOMECLI_HC_BIN: HERDR } : {}) } as Record<string, string>;
  delete env["HUHU_VAULT"];
  return electron.launch({ args: [root, "--no-sandbox", profile], env });
}
async function stubPick(app: ElectronApplication, ...paths: string[]): Promise<void> {
  await app.evaluate(({ dialog }, queue) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [queue.shift() ?? ""],
    })) as typeof dialog.showOpenDialog;
  }, paths);
}

test("A14 启动页按需加载导入，坏包失败后可以重试并恢复到独立资料库", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "huhu-launch-import-"));
  const source = path.join(base, "源库");
  const destination = path.join(base, "目标");
  let app: ElectronApplication | undefined;
  try {
    mkdirSync(source);
    const vault = await Vault.open(source, { create: true });
    const sourceId = vault.id;
    await vault.close();
    const body = "# 迁移核对\r\n\r\n原始字节\r\n";
    writeFileSync(path.join(source, "迁移核对.md"), body);
    const archive = path.join(base, "资料库.zip");
    await exportPackage(source, archive);
    const broken = path.join(base, "损坏.zip");
    writeFileSync(broken, "bad zip");
    mkdirSync(destination);
    writeFileSync(path.join(destination, "保留.txt"), "keep");

    app = await launchBare("--user-data-dir=" + path.join(base, "profile"));
    const page = await app.firstWindow();
    const button = page.getByTestId("vault-import");
    await expect(button).toBeVisible({ timeout: 20000 });
    await stubPick(app, broken, destination);
    await button.click();
    await expect(page.getByTestId("vault-error")).toBeVisible();
    expect(readdirSync(destination)).toEqual(["保留.txt"]);

    await stubPick(app, archive, destination);
    await button.click();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30000 });
    const dirs = readdirSync(destination, { withFileTypes: true }).filter((item) => item.isDirectory());
    expect(dirs).toHaveLength(1);
    const restored = path.join(destination, dirs[0]!.name);
    const { id } = JSON.parse(readFileSync(path.join(restored, ".huhu/vault.json"), "utf8"));
    expect(id).toBeTruthy();
    expect(id).not.toBe(sourceId);
    expect(readFileSync(path.join(destination, "保留.txt"), "utf8")).toBe("keep");
    for (const folder of [source, restored]) expect(readFileSync(path.join(folder, "迁移核对.md"), "utf8")).toBe(body);
    await page.getByRole("button", { name: "知识库" }).first().click();
    await expect(treeItem(page, "迁移核对")).toBeVisible();
  } finally {
    const folder =
      existsSync(destination) && readdirSync(destination, { withFileTypes: true }).find((item) => item.isDirectory());
    await closeHomecliFixture(folder ? path.join(destination, folder.name) : source, app, base);
  }
});

test("启动页：重启自动恢复最后一次选择和只读状态，主动关闭后回到启动页，目录被替换时不初始化", async () => {
  test.setTimeout(120_000);
  const base = mkdtempSync(path.join(tmpdir(), "huhu-reopen-"));
  const vault = path.join(base, "湖畔");
  const profile = "--user-data-dir=" + path.join(base, "profile");
  mkdirSync(vault);
  let app: ElectronApplication | undefined;
  const launchAgain = async () => {
    await app?.close();
    app = await launchBare(profile);
    return app.firstWindow();
  };
  try {
    let page = await launchAgain();
    await expect(page.getByTestId("window-titlebar").getByTestId("vault-preview")).toBeVisible();
    await expect(page.getByTestId("vault-launch").getByTestId("vault-demo")).toBeVisible();
    await stubPick(app!, vault);
    await page.getByTestId("vault-open").click();
    await expect(page.getByTestId("vault-name")).toContainText("湖畔", { timeout: 30_000 });
    page = await launchAgain();
    await expect(page.getByTestId("vault-name")).toContainText("湖畔", { timeout: 30_000 });
    await page.getByTestId("vault-name").click();
    await page.getByTestId("vault-close").click();
    await expect(page.getByTestId("vault-launch")).toBeVisible();
    page = await launchAgain();
    await expect(page.getByTestId("vault-open")).toBeVisible();
    const note = path.join(vault, "手册.md");
    writeFileSync(note, "# 只读内容\n");
    expect(
      await page.evaluate(
        (directory) => window.huhuHost.vault.open(directory, { kind: "open", readOnly: true }),
        vault,
      ),
    ).toEqual({ ok: true });
    page = await launchAgain();
    await expect(page.getByTestId("vault-name")).toContainText("湖畔", { timeout: 30_000 });
    await page.getByTestId("rail-module-notes").click();
    await treeItem(page, "手册.md").click();
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await expect(editor).toContainText("只读内容");
    await expect(editor).toHaveAttribute("contenteditable", "false");
    await expect(page.getByRole("button", { name: /^记住/ })).toHaveCount(0);
    await app!.close();
    app = undefined;
    expect(readFileSync(note, "utf8")).toBe("# 只读内容\n");
    renameSync(vault, path.join(base, "original"));
    mkdirSync(vault);
    page = await launchAgain();
    await expect(page.getByTestId("vault-error")).toContainText("重新选择");
    expect(readdirSync(vault)).toEqual([]);
  } finally {
    await app?.close();
    rmTree(base);
  }
});

test("启动页：在非空目录中新建资料库，直接返回并打开空白资料库和示例", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "huhu-launch-"));
  const empty = path.join(base, "空白");
  const busy = path.join(base, "已有内容");
  const demo = path.join(base, "示例");
  mkdirSync(busy);
  writeFileSync(path.join(busy, "a.txt"), "已有");
  const app = await launchBare();
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });

    await stubPick(app, busy);
    await page.getByTestId("vault-new").click();
    await engineReady(page);
    const subdirectories = readdirSync(busy, { withFileTypes: true }).filter((item) => item.isDirectory());
    expect(subdirectories).toHaveLength(1);
    const created = path.join(busy, subdirectories[0]!.name);
    expect(existsSync(path.join(created, ".huhu/vault.json"))).toBe(true);
    expect(readFileSync(path.join(busy, "a.txt"), "utf8")).toBe("已有");
    await expect.poll(() => page.evaluate(async () => (await window.huhuHost.vault.state()).path)).toBe(created);
    await page.getByTestId("vault-name").click();
    await page.getByTestId("vault-close").click();
    await expect(page.getByTestId("vault-launch")).toBeVisible();

    await stubPick(app, empty);
    mkdirSync(empty);
    await page.getByTestId("vault-new").click();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    expect(existsSync(path.join(empty, ".huhu/vault.json"))).toBe(true);

    // 切换 Vault：回到启动页，且最近列表里有刚才的目录；打开示例 Vault
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-vault").click();
    await page.getByTestId("svault-switch").click();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("vault-recent").filter({ hasText: "空白" })).toBeVisible();
    await stubPick(app, demo);
    await page.getByTestId("vault-demo-more").click();
    await page.getByTestId("vault-demo-folder").click();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    expect(existsSync(path.join(demo, "欢迎使用 HUHU.md"))).toBe(true);
    await page.getByRole("button", { name: "知识库" }).first().click();
    await expect(treeItem(page, "欢迎使用 HUHU")).toBeVisible();
  } finally {
    await app.close();
    rmTree(base);
  }
});

const tourDialog = (page: Page) => page.getByTestId("workbench-tour");
const tourDots = (page: Page) => tourDialog(page).locator(".shell-tour-dot");
/** 模拟用户横滑：滚动到整页位置，由浏览器吸附并触发 scrollend。 */
const swipeTourTo = (page: Page, index: number) =>
  tourDialog(page)
    .getByTestId("tour-pager")
    .evaluate((pager, page) => pager.scrollTo({ left: pager.clientWidth * page, behavior: "smooth" }), index);

test("MO06 启动页导览：打开、翻页、方向键、圆点、跳过与完成都走通，焦点回到导览按钮，打开/新建路径仍可用", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "huhu-tour-"));
  const empty = path.join(base, "空白");
  mkdirSync(empty);
  const app = await launchBare();
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });
    for (const id of ["vault-open", "vault-demo", "vault-new", "vault-import"])
      await expect(page.getByTestId(id)).toBeEnabled();

    const trigger = page.getByTestId("vault-tour");
    await trigger.click();
    await expect(tourDialog(page)).toBeVisible();
    const pager = page.getByTestId("tour-pager");
    await expect(pager).toBeFocused();
    await pager.press("Home"); // A real keyboard interaction, still on the first page.
    const focusRing = () =>
      pager.evaluate((node) => {
        const style = getComputedStyle(node);
        const probe = document.createElement("span");
        probe.style.cssText =
          "position:absolute;visibility:hidden;pointer-events:none;forced-color-adjust:none;outline-color:" +
          (matchMedia("(forced-colors: active)").matches ? "Highlight" : "var(--focus)");
        node.parentElement!.append(probe);
        const expected = getComputedStyle(probe).outlineColor;
        probe.remove();
        return {
          keyboard: node.matches(":focus-visible"),
          style: style.outlineStyle,
          width: style.outlineWidth,
          offset: style.outlineOffset,
          color: style.outlineColor === expected,
        };
      });
    const ring = { keyboard: true, style: "solid", width: "2px", offset: "2px", color: true };
    await expect.poll(focusRing).toEqual(ring);
    try {
      await page.emulateMedia({ forcedColors: "active" });
      await expect.poll(focusRing).toEqual(ring);
    } finally {
      await page.emulateMedia({ forcedColors: "none" });
    }
    await expect(tourDots(page)).toHaveCount(3);
    await expect(tourDots(page).nth(0)).toHaveAttribute("aria-current", "step");

    // 下一页：落位后才更新语义当前页；页面在用户操作前不会自己翻动
    await page.waitForTimeout(1200);
    await expect(tourDots(page).nth(0)).toHaveAttribute("aria-current", "step");
    await tourDialog(page).getByTestId("tour-next").click();
    await expect(tourDots(page).nth(1)).toHaveAttribute("aria-current", "step");
    await expect(tourDialog(page).locator(".shell-tour-live")).toContainText("第 2 页，共 3 页");

    // 方向键、Home / End 与圆点
    await page.keyboard.press("End");
    await expect(tourDots(page).nth(2)).toHaveAttribute("aria-current", "step");
    await expect(tourDialog(page).getByTestId("tour-next")).toHaveText("完成");
    await page.keyboard.press("ArrowLeft");
    await expect(tourDots(page).nth(1)).toHaveAttribute("aria-current", "step");
    await page.keyboard.press("Home");
    await expect(tourDots(page).nth(0)).toHaveAttribute("aria-current", "step");
    await tourDots(page).nth(2).click();
    await expect(tourDots(page).nth(2)).toHaveAttribute("aria-current", "step");

    // 横滑整页：只有落位后才更新语义当前页
    await swipeTourTo(page, 1);
    await expect(tourDots(page).nth(1)).toHaveAttribute("aria-current", "step");

    // 窗口宽度改变保持当前页
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(420, 700));
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 800));
    await expect(tourDots(page).nth(1)).toHaveAttribute("aria-current", "step");
    await expect
      .poll(() => page.getByTestId("tour-pager").evaluate((pager) => Math.round(pager.scrollLeft / pager.clientWidth)))
      .toBe(1);

    // 跳过：回到触发按钮，不影响原路径
    await tourDialog(page).getByTestId("tour-skip").click();
    await expect(tourDialog(page)).toBeHidden();
    await expect(trigger).toBeFocused();

    // 再开一次走到末页并完成；减少动效下直接切页
    await page.emulateMedia({ reducedMotion: "reduce" });
    await trigger.click();
    await tourDialog(page).getByTestId("tour-next").click();
    await expect(tourDots(page).nth(1)).toHaveAttribute("aria-current", "step");
    await tourDialog(page).getByTestId("tour-next").click();
    await expect(tourDialog(page).getByTestId("tour-next")).toHaveText("完成");
    await tourDialog(page).getByTestId("tour-next").click();
    await expect(tourDialog(page)).toBeHidden();
    await expect(trigger).toBeFocused();

    // 打开/新建路径仍然可达
    await stubPick(app, empty);
    await page.getByTestId("vault-new").click();
    await waitForVaultSwitch(page, empty);
    // 引擎就绪时按需加载的首页可能还未挂载。核对实际落点后再发出关窗请求。
    await expect(page.getByTestId("home-module")).toBeVisible({ timeout: 20_000 });
    expect(existsSync(path.join(empty, ".huhu/vault.json"))).toBe(true);
  } finally {
    await app.close();
    rmTree(base);
  }
});

test("新库退出检查期间首页刚挂载时保留窗口并释放交互，用户可以再次退出", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "huhu-first-home-exit-"));
  const empty = path.join(base, "空白");
  mkdirSync(empty);
  const app = await launchBare("--user-data-dir=" + path.join(base, "profile"));
  const flush = Promise.withResolvers<void>();
  let closed = false;
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });
    // Delay only Home's stylesheet completion signal. The real CSS is already on disk and applied.
    await page.evaluate(() => {
      const hold = (event: Event) => {
        const link = event.target;
        if (!(link instanceof HTMLLinkElement) || link.dataset.huhuStyleSlot !== "78") return;
        document.removeEventListener("load", hold, true);
        event.stopImmediatePropagation();
        link.dataset.holdHome = "ready";
      };
      document.addEventListener("load", hold, true);
    });
    await stubPick(app, empty);
    await page.getByTestId("vault-new").click();
    await waitForVaultSwitch(page, empty);
    const sheet = page.locator('link[data-hold-home="ready"]');
    await expect(sheet).toHaveCount(1);
    await expect(page.getByTestId("home-module")).toHaveCount(0);

    const entered = Promise.withResolvers<void>();
    let waiting = false;
    await page.route("**/api/v1/call", async (route) => {
      const req = route.request();
      if (!waiting && req.method() === "POST" && req.postDataJSON()?.capability === "home.focus.get") {
        waiting = true;
        entered.resolve();
        await flush.promise;
      }
      await route.continue();
    });
    const decision = app.evaluate(async ({ app, BrowserWindow, ipcMain }) => {
      const { once } = process.getBuiltinModule("node:events") as typeof import("node:events");
      const win = BrowserWindow.getAllWindows()[0]!;
      const sender = win.webContents;
      const send = sender.send;
      const reply = once(ipcMain, "huhu:flushed", { signal: AbortSignal.timeout(5000) });
      let released: unknown;
      sender.send = (channel, ...args) => {
        if (channel === "huhu:exit-release") released = args[0];
        send.call(sender, channel, ...args);
      };
      try {
        app.quit();
        const [, id, outcome] = await reply;
        await new Promise<void>((resolve) => setImmediate(resolve));
        return { outcome, released: typeof id === "number" && released === id, open: !win.isDestroyed() };
      } finally {
        if (!win.isDestroyed()) sender.send = send;
      }
    });
    await Promise.all([
      expect(decision).resolves.toEqual({ outcome: "stay", released: true, open: true }),
      (async () => {
        try {
          await Promise.race([entered.promise, decision]);
          expect(waiting).toBe(true);
          expect(await page.evaluate(() => document.body.inert)).toBe(true);
          await sheet.evaluate((link) => link.dispatchEvent(new Event("load")));
          await expect(page.getByTestId("home-dashboard")).toBeAttached({ timeout: 2400 });
        } finally {
          flush.resolve();
        }
      })(),
    ]);
    await expect.poll(() => page.evaluate(() => document.body.inert)).toBe(false);
    await waitForVaultSwitch(page, empty);
    expect(await call(page, "vault.info", {})).toMatchObject({ name: path.basename(empty) });
    await expect(page.getByTestId("home-module")).toBeVisible();
    await Promise.all([app.waitForEvent("close"), app.evaluate(({ app }) => app.quit())]);
    closed = true;
  } finally {
    flush.resolve();
    if (!closed) await app.close();
    rmTree(base);
  }
});

test("MO06 工作台抽屉导览：从左上角导航抽屉打开同一份导览，Esc 退出后回到原模块并把焦点还给导航按钮", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    const nav = page.getByTestId("workbench-nav-button");
    await nav.click();
    await page.getByTestId("rail-tour").click();
    await expect(page.getByTestId("workbench-drawer")).toHaveCount(0);
    await expect(tourDialog(page)).toBeVisible();
    await expect(tourDots(page)).toHaveCount(3);
    await tourDialog(page).getByTestId("tour-next").click();
    await expect(tourDots(page).nth(1)).toHaveAttribute("aria-current", "step");
    await page.keyboard.press("Escape");
    await expect(tourDialog(page)).toBeHidden();
    await expect(nav).toBeFocused();
    // 原任务没有被打断：仍在任务
    await expect(page.getByTestId("task-list")).toBeVisible();
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("窗口启动、appInfo 可用、window.open 被拒绝", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    expect(await page.title()).toBe("HUHU");
    const info = await page.evaluate(() => window.huhuHost.appInfo());
    expect(info).toMatchObject({ name: "HUHU", version: APP_VERSION });
    const before = app.windows().length;
    await page.evaluate(() => window.open("file:///etc/passwd"));
    await page.waitForTimeout(500);
    expect(app.windows().length).toBe(before);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("任务：新建、改状态为已完成并写入 Vault 文件；杀死 Engine 后显示未连接，可重启", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("home-module")).toBeVisible({ timeout: 20_000 }); // 默认打开工作台首页
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    await expect(page.getByTestId("tasks-module")).toBeVisible();

    await page.getByTestId("task-new").click();
    await page.getByTestId("task-editor").getByLabel("任务名称").fill("写发布说明");
    await page.getByTestId("task-save").click();
    const detail = page.getByTestId("task-detail");
    await expect(detail.getByTestId("detail-title")).toHaveValue("写发布说明");
    await detail.getByTestId("detail-close").click();
    await expect(detail).toHaveCount(0);
    const rows = page.locator('.tasks-views > [data-layer="active"]').getByTestId("task-row");
    await expect(rows).toHaveCount(1);
    const status = rows.getByTestId("task-status");
    await expect(status).toHaveAccessibleName("完成 写发布说明");
    const files = readdirSync(path.join(vault, ".huhu/tasks/items"));
    expect(files).toHaveLength(1);
    const file = () =>
      readFileSync(
        path.join(vault, ".huhu/tasks/items", readdirSync(path.join(vault, ".huhu/tasks/items"))[0] as string),
        "utf8",
      );
    expect(file()).toContain("status: open");
    expect(file()).toContain("type: human");

    await status.click();
    await expect(status).toHaveAccessibleName("撤销完成 写发布说明");
    await expect(rows).toHaveCount(0, { timeout: 10_000 });
    await expect.poll(file).toContain("status: completed");
    await page.getByTestId("task-nav-completed").click();
    await expect(status).toHaveAttribute("data-status", "completed");

    // 杀死 Engine 进程 → 界面提示 → 重启恢复
    const pid = Number(
      readFileSync(
        path.join(vault, ".huhu/runtime", readdirSync(path.join(vault, ".huhu/runtime"))[0] as string, "engine.json"),
        "utf8",
      ).match(/"pid":(\d+)/)?.[1],
    );
    process.kill(pid, "SIGKILL");
    await expect(page.getByText("工作台引擎未连接")).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "重启引擎" }).click();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByTestId("task-nav-completed").click();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("写发布说明");
    await expect(status).toHaveAttribute("data-status", "completed");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

/** 知识库：新建一篇笔记（对话框流程）。 */
async function newNote(page: import("@playwright/test").Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "从模板新建", exact: true }).first().click();
  await page.getByTestId("new-note-dialog").getByLabel("文件名").fill(name);
  await page.getByTestId("new-note-submit").click();
  await expect(treeItem(page, name)).toBeVisible(); // 树经事件合并后重新列举，等行出现再继续
}

/** 知识库：用笔记操作菜单重命名当前笔记。 */
async function renameCurrentNote(page: import("@playwright/test").Page, newName: string): Promise<void> {
  await page.getByRole("button", { name: "笔记操作" }).click();
  await page.getByRole("menuitem", { name: "重命名" }).click();
  await page.getByRole("textbox", { name: "重命名" }).fill(newName);
  await page.getByTestId("name-dialog-submit").click();
}

/** 知识库：把当前笔记移到回收站（带确认）。 */
async function trashCurrentNote(page: import("@playwright/test").Page): Promise<void> {
  await page.getByRole("button", { name: "笔记操作" }).click();
  await page.getByRole("menuitem", { name: "移到系统回收站" }).click();
  await page.getByTestId("notes-delete-confirm").click();
}

test("知识库：新建笔记、编辑自动保存到文件、预览双链、改名改写链接", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await expect(page.getByTestId("notes-module")).toBeVisible();

    for (const n of ["目标", "来源"]) {
      await newNote(page, n);
      await expect(treeItem(page, `${n}.md`)).toBeVisible();
    }
    // 正在编辑「来源」（最后创建的）：写入指向「目标」的双链
    await page.getByTestId("markdown-editor").locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type("链接到 [[目标]]");
    await expect(page.getByText("已保存")).toBeVisible({ timeout: 5000 });
    expect(readFileSync(path.join(vault, "来源.md"), "utf8")).toContain("链接到 [[目标]]");

    // 预览里双链可点击
    await page.getByRole("tab", { name: "阅读" }).click();
    const link = page.getByTestId("notes-reading-pane").getByRole("button", { name: "Wiki link: 目标", exact: true });
    await expect(link).toHaveText("目标");
    await expect(link).toHaveAttribute("data-resolution-state", "resolved");
    await link.click();
    await expect(page.getByTestId("document-tab").filter({ hasText: "目标" })).toHaveAttribute("aria-selected", "true");

    // 改名「目标」→「新目标」，来源里的双链被改写
    await treeItem(page, "目标.md").click();
    await renameCurrentNote(page, "新目标");
    await expect.poll(() => readFileSync(path.join(vault, "来源.md"), "utf8")).toContain("[[新目标]]");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("知识库：文件夹重命名、移动、删除（整体进回收站）", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await page.getByRole("button", { name: "新建文件夹" }).first().click();
    await page.getByRole("textbox").last().fill("资料");
    await page.getByTestId("name-dialog-submit").click();
    await page.getByRole("button", { name: "新建文件夹" }).first().click();
    await page.getByRole("textbox").last().fill("归档");
    await page.getByTestId("name-dialog-submit").click();
    await expect.poll(() => existsSync(path.join(vault, "资料"))).toBe(true);

    await treeRename(page, treeFolder(page, "资料"), "资料库");
    await expect.poll(() => existsSync(path.join(vault, "资料库"))).toBe(true);
    expect(existsSync(path.join(vault, "资料"))).toBe(false);

    await treeMenu(page, treeFolder(page, "资料库"), "移动到…");
    await page.getByLabel("文件夹", { exact: true }).selectOption("归档");
    await page.getByRole("button", { name: "移动", exact: true }).click();
    await expect.poll(() => existsSync(path.join(vault, "归档/资料库"))).toBe(true);

    await treeMenu(page, treeFolder(page, "归档"), /^删除/);
    await page.getByTestId("notes-delete-confirm").click();
    await expect.poll(() => existsSync(path.join(vault, "归档"))).toBe(false);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("外部扩展（ACC-PL-03/04）：发现页安装快速剪藏，权限确认后运行命令写入笔记；卸载保留数据", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "插件中心" }).first().click();
    await page.getByRole("tab", { name: "发现插件" }).click();
    await expect(page.getByTestId("plugin-example")).toHaveCount(3);
    const card = page.locator('[data-testid="plugin-example"][data-plugin="quick-clip"]');
    await expect(card.getByRole("heading", { name: "快速剪藏" })).toBeVisible();
    await expect(card.getByRole("group", { name: "权限" }).locator("code")).toContainText("notes.write");
    await expect(card.getByRole("group", { name: "分类" })).toBeVisible();
    expect(
      await card.getByRole("article").evaluate((node) => Number.parseFloat(getComputedStyle(node).paddingInlineStart)),
    ).toBeGreaterThan(0);
    await card.getByTestId("plugin-example-install").click();
    const dialog = page.getByTestId("plugin-permission-dialog");
    await expect(dialog).toContainText("notes.write");
    await expect(dialog).toContainText("notes.create");
    await expect(dialog).toContainText("只安装你信任的扩展");
    await dialog.getByTestId("plugin-install-enable").check();
    await page.getByTestId("plugin-install-confirm").click();
    await expect(page.getByTestId("plugin-detail")).toContainText("快速剪藏", { timeout: 15_000 });
    await page.getByTestId("plugin-command-run").click();
    await expect(page.getByTestId("plugin-command-result")).toContainText("已运行");
    const notePath = path.join(vault, "来自快速剪藏的想法.md");
    await expect.poll(() => existsSync(notePath)).toBe(true);
    expect(readFileSync(notePath, "utf8")).toContain("来自快速剪藏的想法");

    // 命令面板里也能运行扩展命令
    await page.keyboard.press("ControlOrMeta+K");
    await page.getByLabel("搜索模块、命令和内容").fill("快速剪藏");
    await expect(
      page.getByRole("option", { name: "快速剪藏：收集一条想法 扩展 · quick-clip", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");

    writeFileSync(path.join(vault, ".huhu/plugins/data/quick-clip/keep.txt"), "保留");
    await page.getByTestId("plugin-uninstall").click();
    await page.getByTestId("plugin-uninstall-confirm").click();
    await expect.poll(() => existsSync(path.join(vault, ".huhu/plugins/external/quick-clip"))).toBe(false);
    expect(existsSync(path.join(vault, ".huhu/plugins/data/quick-clip/keep.txt"))).toBe(true);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("插件中心勾选擦除后另一端同版本换包，原确认关闭并保留新包数据", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const source = test.info().outputPath("replacement");
  const id = "replace-example";
  mkdirSync(source, { recursive: true });
  writeFileSync(
    path.join(source, "huhu-plugin.json"),
    JSON.stringify({ id, title: "换包示例", description: "", version: "1.0.0", origin: "external" }),
  );
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await engineReady(page);
    writeFileSync(path.join(source, "main.mjs"), "export function activate() {}");
    const install = () => call<PluginStatus>(page, "plugins.install", { source, grants: [], enable: true });
    const first = await install();
    await page.getByRole("button", { name: "插件中心" }).first().click();
    await page.getByRole("tab", { name: "外部 1" }).click();
    const uninstall = page.getByTestId("plugin-uninstall");
    const dialog = page.getByTestId("plugin-uninstall-dialog");
    await uninstall.click();
    await dialog.getByRole("checkbox").check();
    await call(page, "plugins.uninstall", pluginUninstallTarget(first));
    const next = await install();
    expect(next.contentDigest).toBe(first.contentDigest);
    expect(next.installationId).not.toBe(first.installationId);
    const keep = path.join(vault, ".huhu/plugins/data", id, "kept");
    writeFileSync(keep, "新数据");
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId("plugin-change-error")).toContainText("重新确认卸载");
    await uninstall.click();
    await expect(dialog.getByRole("checkbox")).not.toBeChecked();
    await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(uninstall).toBeFocused();
    expect(await call<PluginStatus[]>(page, "plugins.list", {})).toContainEqual(expect.objectContaining(next));
    expect(readFileSync(keep, "utf8")).toBe("新数据");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("手动保存：外部改动出现合并 Banner、合并后两边改动都在（ACC-KN-05）；离开后留下草稿并可恢复（ACC-KN-04）", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-editor").click();
    await page.getByRole("switch", { name: "自动保存" }).click(); // 关闭自动保存
    await page.getByRole("button", { name: "知识库" }).first().click();
    await newNote(page, "合并笔记");
    const file = path.join(vault, "合并笔记.md");
    const editor = page.getByTestId("markdown-editor");
    await editor.locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    for (const line of ["外部修改的位置", "保持不变的中间段", "我的修改位置"]) {
      await page.keyboard.press("Enter");
      await page.keyboard.insertText(line);
    }
    await page.getByTestId("note-save").click();
    await expect.poll(() => readFileSync(file, "utf8")).toContain("我的修改位置");
    const baseline = readFileSync(file, "utf8");
    expect(baseline).toContain("外部修改的位置");
    await editor.locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("我的新行");
    await expect(page.getByTestId("save-state")).toHaveText("未保存修改");
    // 两处修改之间隔着未改动的段落，可以三方合并。
    writeFileSync(file, baseline.replace("外部修改的位置", "外部的新行"));
    await expect(page.getByTestId("note-merge")).toBeVisible({ timeout: 10_000 });
    await page.getByTestId("note-merge").click();
    await expect(editor).toContainText("我的新行");
    await expect(editor).toContainText("外部的新行");
    await page.getByTestId("note-save").click();
    await expect.poll(() => readFileSync(file, "utf8")).toContain("我的新行");
    expect(readFileSync(file, "utf8")).toContain("外部的新行");

    // 再改一处，不保存就离开：文件不变，回来时提示草稿
    await editor.locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type("草稿里的字");
    const onDisk = readFileSync(file, "utf8");
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByRole("button", { name: "知识库" }).first().click();
    await treeItem(page, "合并笔记").click();
    await expect(page.getByTestId("note-draft-restore")).toBeVisible({ timeout: 10_000 });
    expect(readFileSync(file, "utf8")).toBe(onDisk);
    await page.getByTestId("note-draft-restore").click();
    await expect(editor).toContainText("草稿里的字");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("大文件（ACC-KN-10）：50 MiB 日志在文件树中只显示元信息卡片，不当作文本加载", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  writeFileSync(path.join(vault, "服务器.log"), Buffer.alloc(50 * 1024 * 1024, 0x41));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await treeItem(page, "服务器.log").click();
    await expect(page.getByTestId("file-card")).toBeVisible();
    await expect(page.getByTestId("file-size")).toHaveText("50.0 MiB");
    await expect(page.getByTestId("markdown-editor")).toHaveCount(0);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("homecli：新建 Space 指向 Vault 外目录，只写 .huhu/homecli/spaces/，不启动任何进程（ACC-AG-01）", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const outside = mkdtempSync(path.join(tmpdir(), "huhu-space-"));
  let app: ElectronApplication | undefined;
  try {
    seedPluginPreferences(vault, { homecli: true });
    app = await launch(vault);
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    const space = await createLocalSpace(page, "外部项目", outside);
    await expect(space).toHaveAttribute("title", realpathSync(outside));
    const dir = path.join(vault, ".huhu/homecli/spaces");
    await expect.poll(() => readdirSync(dir).length).toBeGreaterThanOrEqual(2); // 默认 Space + 新建的
    expect(readdirSync(outside)).toEqual([]); // 不在目录里写任何东西
  } finally {
    try {
      await closeHomecliFixture(vault, app);
    } finally {
      rmTree(outside);
    }
  }
});

test("点窗口 X 立即退出：防抖窗口里的编辑先落盘，不丢字", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await newNote(page, "退出落盘");
    const editor = page.getByTestId("markdown-editor");
    await editor.locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type("立刻关闭窗口前输入的内容");
    // 不等 800ms 自动保存：直接关窗口（与用户点 X 一致）
    const closed = app.waitForEvent("close");
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) w.close();
    });
    // macOS 上关掉最后一个窗口应用不会退出（系统惯例），但窗口 close 时的落盘照样发生：此时直接检查文件，再退出应用
    if (process.platform === "darwin") {
      await expect
        .poll(() => readFileSync(path.join(vault, "退出落盘.md"), "utf8"))
        .toContain("立刻关闭窗口前输入的内容");
      await app.close(); // 应用还在运行：必须退出，否则下一个用例的单实例锁会让新实例直接退出
    } else await closed;
    expect(readFileSync(path.join(vault, "退出落盘.md"), "utf8")).toContain("立刻关闭窗口前输入的内容");
  } finally {
    rmTree(vault);
  }
});

test("ACC-KN-01：含 BOM、CRLF、GFM 表格与未知 HTML 块的笔记，打开并切换三种视图、不编辑、关闭后，文件字节与 mtime 不变", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const file = path.join(vault, "原样.md");
  const raw = Buffer.from(
    '\uFEFF# 原样\r\n\r\n| a | b |\r\n| - | - |\r\n| 1 | 2 |\r\n\r\n<custom-block data-x="1">未知块</custom-block>\r\n\r\n正文\r\n',
    "utf8",
  );
  writeFileSync(file, raw);
  const before = statSync(file).mtimeMs;
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await treeItem(page, "原样").click();
    await expect(page.getByTestId("markdown-editor")).toBeVisible();
    for (const mode of ["源码", "阅读", "实时预览"]) {
      await page.getByRole("tab", { name: mode }).click();
      await page.waitForTimeout(300);
    }
    await page.getByRole("button", { name: "任务", exact: true }).first().click(); // 离开 = 关闭文档
    await page.waitForTimeout(1500);
    expect(readFileSync(file).equals(raw)).toBe(true);
    expect(statSync(file).mtimeMs).toBe(before);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("ACC-SY-05：切换主题为 Vercel 深色，所有模块同时切换；重开 Vault 后保持", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { homecli: true });
  let app = await launch(vault);
  try {
    let page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-appearance").click();
    await page
      .getByRole("button", { name: /Vercel/ })
      .first()
      .click();
    await page.getByRole("tab", { name: "深色" }).click();
    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-theme", "vercel");
    await expect(root).toHaveAttribute("data-mode", "dark");
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    for (const name of ["知识库", "任务", "HomeCLI", "插件中心"]) {
      await page.getByRole("button", { name, exact: true }).first().click();
      await expect(root).toHaveAttribute("data-theme", "vercel");
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(bg); // 各模块同一套令牌
    }
    await expect
      .poll(() => JSON.parse(readFileSync(path.join(vault, ".huhu/settings.json"), "utf8")).appearance)
      .toMatchObject({ theme: "vercel", mode: "dark" });
    await app.close();
    app = await launch(vault);
    page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "vercel");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("ACC-AG-08：有运行中的会话，退出 HUHU 再打开同一 Vault，会话仍在运行并可重新连接", async () => {
  test.skip(!existsSync(HERDR), "需要编译好的 Herdr Core");
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { homecli: true });
  let app = await launch(vault);
  try {
    let page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    await expect(page.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 15_000 });
    await expectHomecliCoreConnected(page);
    await startShellProof(page, "BEFORE-QUIT");
    await app.close();
    app = await launch(vault);
    page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await expect(page.getByTestId("workspace-tab")).toHaveCount(1, { timeout: 20_000 });
    await page.getByTestId("workspace-tab").click();
    await expect(page.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 15_000 });
    await page.locator(".xterm-helper-textarea").focus();
    await page.keyboard.type("echo AFTER-RESTART-$HUHU_REATTACH_PROOF");
    await page.keyboard.press("Enter");
    await expect(page.locator(".xterm-rows")).toContainText("AFTER-RESTART-42", { timeout: 10_000 });
  } finally {
    await app.close();
    await stopVaultCore(vault);
    rmTree(vault);
  }
});

test("文档标签条：打开多篇笔记各有一个标签，点标签切换，关闭标签后切到相邻的一篇", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  writeFileSync(path.join(vault, "甲.md"), "# 甲\n");
  writeFileSync(path.join(vault, "乙.md"), "# 乙\n");
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await treeItem(page, "甲").click();
    await treeItem(page, "乙").click();
    const tabs = page.getByRole("tab").and(page.getByTestId("document-tab"));
    await expect(tabs).toHaveCount(2);
    await expect(tabs.filter({ hasText: "乙" })).toHaveAttribute("aria-selected", "true");
    await tabs.filter({ hasText: "甲" }).click();
    await expect(tabs.filter({ hasText: "甲" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: "关闭 甲" }).click();
    await expect(tabs).toHaveCount(1);
    await expect(tabs.first()).toContainText("乙");
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("批注选区后编辑评论，移除原文后仍可删除失去锚点的批注（ACC-KN-08）", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await newNote(page, "批注笔记");
    const editor = page.getByTestId("markdown-editor");
    await editor.locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type("需要批注的一句话。");
    // 选中刚输入的这一行 → 工具栏“添加批注”触发 OK 的选区入口（浮动输入框，引用文字 + 上下文）
    await page.keyboard.press("Shift+Home");
    await page.getByRole("button", { name: "添加批注" }).first().click();
    const composer = page.getByTestId("comment-composer");
    await expect(composer).toBeVisible();
    await composer.getByRole("textbox").click();
    await page.keyboard.type("这里要展开");
    await page.keyboard.press("Enter");
    // 发表后详情栏自动打开批注页，线程进入同一份真实存储（.huhu/notes/comments/ 下的 Markdown 文件）
    await expect(page.getByTestId("comment-thread")).toHaveCount(1);
    const dir = path.join(vault, ".huhu/notes/comments");
    await expect.poll(() => readdirSync(dir).length).toBe(1);
    expect(readFileSync(path.join(dir, readdirSync(dir)[0] as string), "utf8")).toMatch(/exact: 需要批注的一句话。/);
    // 正文里有 OK 锚点层提供的高亮装饰
    await expect(editor.locator(".ProseMirror [data-comment-thread]").first()).toBeVisible();

    const comment = page.getByTestId("comment-thread");
    await comment.hover();
    await comment.getByTestId("comment-edit").click();
    await comment.getByRole("textbox", { name: "编辑这条评论" }).fill("收到");
    await comment.getByTestId("comment-edit-save").click();
    await expect(comment.getByTestId("thread-comment-body")).toContainText("收到");

    // 删除锚定处的文字并保存 → orphaned
    await editor.locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("全换成别的内容");
    await expect
      .poll(() => readFileSync(path.join(dir, readdirSync(dir)[0] as string), "utf8"), { timeout: 10_000 })
      .toMatch(/state: orphaned/);
    await expect(page.getByTestId("comment-orphaned")).toBeVisible();

    await comment.hover();
    await comment.getByTestId("thread-delete").click();
    await expect.poll(() => readdirSync(dir).length).toBe(0);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("任务与档案：直接创建任务；创建类型与档案并建立关系", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { ledger: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });

    await call(page, "tasks.create", { title: "整理发布清单" });
    expect(readdirSync(path.join(vault, ".huhu/tasks/items"))).toHaveLength(1);
    // 档案并入笔记模块：.huhu/notes/archives/<类型>/<名称>/ 下的文件夹笔记
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await page.getByTestId("notes-open-archives").click();
    await expect(page.getByTestId("archives-home")).toBeVisible();
    await page.getByRole("button", { name: "新建第一个类型" }).first().click();
    const typeDialog = page.getByTestId("archive-category-dialog");
    await typeDialog.getByLabel("类型名称").fill("项目");
    await page.getByTestId("archive-field-add").click();
    await typeDialog.getByLabel("字段名").fill("负责人");
    await page.getByTestId("archive-category-save").click();
    await expect(page.getByTestId("archive-category-view")).toBeVisible();
    expect(readFileSync(path.join(vault, ".huhu/notes/archives/项目/index.md"), "utf8")).toContain("name: 负责人");
    for (const n of ["甲", "乙"]) {
      await page.getByTestId("archive-new").click();
      await page.getByTestId("archive-dialog").getByLabel("档案名称").fill(n);
      await page.getByTestId("archive-save").click();
      await expect(page.getByTestId("archive-dialog")).toBeHidden();
      await expect(page.getByTestId("archive-view").getByRole("heading", { name: n, exact: true })).toBeVisible();
      await expect.poll(() => existsSync(path.join(vault, ".huhu/notes/archives/项目", n, "index.md"))).toBe(true);
      if (n === "甲") await page.getByTestId("archive-category-link").click();
    }
    // 乙的档案视图：显式编辑字段，保存到 index.md 的 frontmatter
    await page.getByTestId("archive-record-fields").click();
    const owner = page.getByTestId("archive-values-dialog").getByLabel("负责人");
    await owner.fill("小王");
    await expect(owner).toBeFocused();
    await expect(owner).toHaveValue("小王");
    await page.getByTestId("archive-values-save").click();
    await expect
      .poll(() => readFileSync(path.join(vault, ".huhu/notes/archives/项目/乙/index.md"), "utf8"))
      .toContain('负责人: "小王"');
    // 在档案里新建笔记（面包屑可回到档案视图）
    await page.getByTestId("archive-new-note").click();
    await page.getByLabel("笔记名称").fill("跟进记录");
    await page.getByTestId("archive-note-save").click();
    await expect(page.getByTestId("archive-breadcrumb")).toBeVisible();
    expect(existsSync(path.join(vault, ".huhu/notes/archives/项目/乙/跟进记录.md"))).toBe(true);
    await page.getByTestId("archive-breadcrumb").click();
    await expect(page.getByTestId("archive-view")).toBeVisible();
  } finally {
    await app.close();
    rmTree(vault);
  }
});

const safeMaster = "safe playwright fixture";

async function setupPersonalSafe(page: Page) {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  const rail = page.getByRole("navigation", { name: "功能图标栏" });
  if (await rail.isVisible()) {
    await rail.getByRole("button", { name: "保险箱", exact: true }).click();
  } else {
    await page.getByTestId("workbench-nav-button").click();
    await page.getByTestId("workbench-drawer").getByRole("button", { name: "保险箱", exact: true }).click();
  }
  await expect(page.getByTestId("safe-setup")).toBeVisible();
  const submit = page.getByRole("button", { name: "创建保险箱" });
  await page.getByLabel("主密码", { exact: true }).fill(safeMaster);
  await page.getByLabel("确认主密码").fill(safeMaster);
  await expect(submit).toBeDisabled();
  await page.getByLabel("我已了解").check();
  await submit.click();
  await expect(page.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
}

async function revealAfter(page: Page, beforeRelease: () => Promise<void>) {
  const fetched = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const match = "**/api/v1/call";
  await page.route(match, async (route) => {
    if (route.request().postDataJSON()?.capability !== "safe.accounts.reveal") return route.continue();
    const response = await route.fetch();
    fetched.resolve();
    await release.promise;
    try {
      await route.fulfill({ response });
    } catch {
      // Leaving an account or session can abort the renderer's request.
    } finally {
      await response.dispose();
    }
  });
  try {
    await page.getByRole("button", { name: "显示密码" }).press("Enter");
    await fetched.promise;
    await beforeRelease();
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: "wait" });
  }
}

test("保险箱：多账号创建、编辑、显隐与锁定清除", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { safe: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await setupPersonalSafe(page);
    const entryName = "合成条目" + "长名称".repeat(22);
    const longUrl = "https://example.test/" + "a".repeat(120);
    const longNote = "备注长文本".repeat(40);
    const firstPassword = "  e2e-secret-first  ";
    const secondPassword = "e2e-secret-second";
    const dialog = page.getByTestId("safe-item-dialog");
    const row = page.getByTestId("safe-item");
    const secret = page.getByTestId("secret-value");
    const newEntry = page.getByTestId("safe-new");
    const addAccount = dialog.getByRole("button", { name: "再添加一个账号" });
    const save = dialog.getByTestId("safe-save");
    const accounts = page.getByTestId("safe-accounts").getByTestId("safe-account-row");
    let reveals = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/v1/call") && request.postDataJSON()?.capability === "safe.accounts.reveal")
        reveals++;
    });
    await newEntry.press("Enter");
    const name = dialog.getByLabel("名称（必填）");
    await expect(name).toBeFocused();
    await save.press("Enter");
    await expect(name).toBeFocused();
    await name.fill(entryName);
    await dialog.getByLabel("网址").fill(longUrl);
    await dialog.getByLabel("账号（必填）").fill("同名账号");
    await dialog.getByLabel("手机号").fill("0012345");
    await dialog.getByLabel("密码", { exact: true }).fill(firstPassword);
    await addAccount.press("Enter");
    await expect(dialog.getByLabel("账号（必填）").last()).toBeFocused();
    await dialog.getByLabel("账号（必填）").last().fill("同名账号");
    await dialog.getByLabel("密码", { exact: true }).last().fill(secondPassword);
    await dialog.getByLabel("备注").last().fill(longNote);
    await addAccount.press("Enter");
    await dialog.getByLabel("账号（必填）").last().fill("空密码账号");
    await save.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(row).toContainText("3 个账号");
    await expect(secret).toHaveText("••••••••");
    expect(reveals).toBe(0);
    await expect(page.getByText("0012345", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "显示密码" }).press("Enter");
    await expect(secret).toHaveJSProperty("textContent", firstPassword);
    await page.getByRole("button", { name: "隐藏密码" }).press("Enter");
    await expect(secret).toHaveText("••••••••");

    await revealAfter(page, async () => {
      await accounts.nth(1).press("Enter");
      await expect(secret).toHaveText("••••••••");
    });
    await expect(secret).toHaveText("••••••••");
    await page.getByRole("button", { name: "显示密码" }).press("Enter");
    await expect(secret).toHaveText(secondPassword);
    await accounts.nth(2).press("Enter");
    await expect(secret).toHaveText("未设置");
    await expect(page.getByRole("button", { name: "显示密码" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "复制密码" })).toHaveCount(0);
    await expect(page.getByText(secondPassword, { exact: true })).toHaveCount(0);

    await page.getByRole("button", { name: "编辑条目" }).press("Enter");
    const changedUrl = longUrl + "/updated";
    await dialog.getByLabel("网址").fill(changedUrl);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveAccessibleName("放弃本次编辑？");
    const continueEditing = dialog.getByRole("button", { name: "继续编辑" });
    await expect(continueEditing).toBeFocused();
    await continueEditing.press("Enter");
    await expect(dialog.getByLabel("网址")).toHaveValue(changedUrl);
    await save.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(row).toContainText(changedUrl);
    await expect(row).toContainText("3 个账号");

    await accounts.nth(1).press("Enter");
    await page.getByRole("button", { name: "编辑账号" }).press("Enter");
    await expect(dialog.getByLabel("备注")).toHaveValue(longNote);
    await expect(dialog.getByLabel("新密码")).toHaveValue("");
    await expect(dialog.getByRole("switch", { name: "清空密码" })).not.toBeChecked();
    await expect(dialog.getByLabel("新密码")).toBeEnabled();
    await dialog.getByLabel("备注").fill("只更新第二个账号");
    await save.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("只更新第二个账号", { exact: true })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("safe-desktop-masked.png") });
    await page.getByRole("button", { name: "显示密码" }).press("Enter");
    await expect(secret).toHaveText(secondPassword);
    await accounts.nth(2).press("Enter");
    await page.getByRole("button", { name: "编辑账号" }).press("Enter");
    await dialog.getByLabel("新密码").fill("e2e-added-then-cleared");
    await save.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(secret).toHaveText("••••••••");
    await page.getByRole("button", { name: "显示密码" }).press("Enter");
    await expect(secret).toHaveText("e2e-added-then-cleared");
    await page.getByRole("button", { name: "编辑账号" }).press("Enter");
    await dialog.getByRole("switch", { name: "清空密码" }).check();
    await expect(dialog.getByLabel("新密码")).toBeDisabled();
    await save.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(secret).toHaveText("未设置");
    await expect(page.getByRole("button", { name: "显示密码" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "复制密码" })).toHaveCount(0);

    await accounts.nth(0).press("Enter");
    await expect(accounts.nth(0)).toHaveAttribute("aria-pressed", "true");
    await expect(secret).toHaveText("••••••••");
    await expect(page.getByText("0012345", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "显示密码" }).press("Enter");
    await expect(secret).toHaveJSProperty("textContent", firstPassword);
    await page.getByRole("button", { name: "工作台", exact: true }).first().click();
    await expect(page.getByTestId("safe-unlocked")).toHaveCount(0);
    await page.getByRole("button", { name: "保险箱", exact: true }).first().click();
    await row.press("Enter");
    await expect(secret).toHaveText("••••••••");
    await page.getByRole("button", { name: "编辑账号" }).click();
    await dialog.getByLabel("新密码").fill("draft-secret-not-saved");
    await expect(dialog.getByRole("button", { name: "锁定保险箱" })).toHaveCount(0);
    expect(await call(page, "safe.lock", {})).toMatchObject({ locked: true, generation: expect.any(Number) });
    await expect(page.getByTestId("safe-locked")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(row).toHaveCount(0);
    await page.getByLabel("主密码", { exact: true }).fill("wrong password!");
    await page.getByRole("button", { name: "解锁保险箱" }).click();
    await expect(page.getByText("主密码不正确")).toBeVisible();
    await page.getByLabel("主密码", { exact: true }).fill(safeMaster);
    await page.getByRole("button", { name: "解锁保险箱" }).click();
    await expect(page.getByTestId("safe-unlocked")).toBeVisible({ timeout: 15_000 });

    await row.press("Enter");
    await expect(secret).toHaveText("••••••••");
    await revealAfter(page, async () => {
      const endpoint = await page.evaluate(() => window.huhuHost.engine());
      const response = await page.request.post(`${endpoint.baseUrl}/api/v1/call`, {
        headers: { authorization: `Bearer ${endpoint.host.token}` },
        data: { capability: "safe.lock", input: {}, requestId: "external-safe-lock" },
      });
      expect(await response.json()).toMatchObject({ ok: true });
      await expect(page.getByTestId("safe-locked")).toBeVisible({ timeout: 2500 });
    });
    await expect(secret).toHaveCount(0);

    const markers = [
      firstPassword.trim(),
      secondPassword,
      "e2e-added-then-cleared",
      "draft-secret-not-saved",
      entryName,
      changedUrl,
      longNote,
    ];
    const all: string[] = [];
    const walk = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = path.join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (markers.some((marker) => readFileSync(p).includes(marker))) all.push(p);
      }
    };
    walk(vault);
    expect(all).toEqual([]);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("保险箱：按指定账号删除，最后一个账号单独确认并可取消", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { safe: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await setupPersonalSafe(page);
    const endpoint = await page.evaluate(() => window.huhuHost.engine());
    async function call<T>(capability: string, input: object): Promise<T> {
      const result = await page.request.post(`${endpoint.baseUrl}/api/v1/call`, {
        headers: { authorization: `Bearer ${endpoint.host.token}` },
        data: { capability, input, requestId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() },
      });
      const reply = (await result.json()) as { ok: boolean; data: T };
      expect(reply.ok).toBe(true);
      return reply.data;
    }
    const session = await call<{ instanceId: string; generation: number }>("safe.status", {});
    const accounts = [
      { account: "同名账号", note: "甲一" },
      { account: "同名账号", note: "甲二" },
    ];
    await call("safe.entries.create", { session, expectedRevision: 0, name: "站点甲", accounts });
    await call("safe.entries.create", { session, expectedRevision: 1, name: "站点乙", accounts });
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "保险箱", exact: true }).first().click();
    const sites = page.getByTestId("safe-item");
    const alpha = sites.filter({ hasText: "站点甲" });
    const beta = sites.filter({ hasText: "站点乙" });
    await alpha.click();
    const choices = page.getByTestId("safe-accounts").getByTestId("safe-account-row");
    await choices.nth(1).click();
    await expect(page.getByText("甲二", { exact: true })).toBeVisible();
    const dialog = page.getByTestId("safe-remove-confirmation");
    await page.getByRole("button", { name: "删除账号", exact: true }).click();
    await expect(dialog).toContainText("站点甲");
    await dialog.getByRole("button", { name: "确认删除账号" }).click();
    await expect(choices).toHaveCount(1);
    await expect(page.getByText("甲一", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "删除账号", exact: true }).click();
    await expect(dialog).toContainText("仅剩的账号");
    await dialog.getByRole("button", { name: "删除整个条目…" }).click();
    await expect(dialog).toContainText("1 个账号");
    await dialog.getByRole("button", { name: "取消", exact: true }).click();
    await expect(alpha).toBeVisible();
    await page.getByRole("button", { name: "删除条目", exact: true }).click();
    await dialog.getByRole("button", { name: "确认删除条目" }).click();
    await expect(alpha).toHaveCount(0);
    await expect(beta).toContainText("2 个账号");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("保险箱：本机 Web 邀请加入后可初始化、锁定并解锁", async () => {
  const chrome =
    process.platform === "win32"
      ? path.join(process.env["ProgramFiles"] ?? "C:/Program Files", "Google/Chrome/Application/chrome.exe")
      : "";
  const executablePath = [chrome, chromium.executablePath()].find((file) => file && existsSync(file));
  test.skip(!executablePath, "需要本机 Chrome 或 Playwright Chromium");
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { safe: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const { link } = await createWebAccess(page, await startLocalHost(page), "保险箱浏览器");
    expect(new URL(link).hostname).toBe("127.0.0.1");

    const browser = await chromium.launch({ executablePath: executablePath!, headless: true });
    try {
      const tab = await browser.newPage();
      await connectWebWorkbench(tab, link);
      await expect(tab.getByTestId("home-dashboard")).toBeVisible();
      await tab.getByRole("button", { name: "保险箱", exact: true }).first().click();
      await expect(tab.getByTestId("safe-setup")).toBeVisible();
      await tab.getByLabel("主密码", { exact: true }).fill(safeMaster);
      await tab.getByLabel("确认主密码").fill(safeMaster);
      await tab.getByLabel("我已了解").check();
      await tab.getByRole("button", { name: "创建保险箱" }).click();
      await expect(tab.getByTestId("safe-unlocked")).toBeVisible();
      await tab.getByRole("button", { name: "手动锁定" }).click();
      await expect(tab.getByTestId("safe-locked")).toBeVisible();
      await tab.getByLabel("主密码", { exact: true }).fill(safeMaster);
      await tab.getByRole("button", { name: "解锁保险箱" }).click();
      await expect(tab.getByTestId("safe-unlocked")).toBeVisible();
      await tab.getByRole("button", { name: "工作台", exact: true }).first().click();
      await expect(tab.getByTestId("home-dashboard")).toBeVisible();
    } finally {
      await browser.close();
    }
    await stopLocalHost(page);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("保险箱：窄窗创建三账号，保存回执丢失与编辑冲突", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { safe: true });
  const app = await launch(vault);
  let cleanupPage: Page | undefined;
  let failed = false;
  const cleanupErrors: unknown[] = [];
  try {
    const page = await app.firstWindow();
    cleanupPage = page;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await expect.poll(() => page.evaluate(() => [window.innerWidth, window.innerHeight])).toEqual([390, 844]);
    await setupPersonalSafe(page);
    const dialog = page.getByTestId("safe-item-dialog");
    const name = dialog.getByLabel("名称（必填）");
    const save = dialog.getByTestId("safe-save");
    const row = page.getByTestId("safe-item");
    const match = "**/api/v1/call";
    const entryName = "窄窗长名称".repeat(15);
    let dropReceipt = true;
    await page.route(match, async (route) => {
      if (!dropReceipt || route.request().postDataJSON()?.capability !== "safe.entries.create") return route.continue();
      dropReceipt = false;
      const response = await route.fetch();
      try {
        expect(await response.json()).toMatchObject({ ok: true });
        await route.abort();
      } finally {
        await response.dispose();
      }
    });
    await page.getByTestId("safe-new").press("Enter");
    await name.fill(entryName);
    await dialog.getByLabel("网址").fill("https://example.test/" + "x".repeat(180));
    for (let index = 0; index < 3; index++) {
      if (index) await dialog.getByRole("button", { name: "再添加一个账号" }).press("Enter");
      await dialog
        .getByLabel("账号（必填）")
        .last()
        .fill(`窄窗账号 ${index + 1}`);
    }
    await save.press("Enter");
    await expect(dialog.getByRole("alert")).toContainText("未收到保存确认");
    await expect(name).toHaveValue(entryName);
    await save.press("Enter");
    await expect(dialog.getByRole("alert")).toContainText("版本已变化");
    await dialog.getByRole("button", { name: "核对当前条目" }).press("Enter");
    await expect(dialog.getByRole("status")).toContainText("已刷新条目列表");
    await expect(save).toBeDisabled();
    await expect(name).toHaveValue(entryName);
    await dialog.getByRole("button", { name: "取消编辑" }).press("Enter");
    await dialog.getByRole("button", { name: "放弃更改" }).press("Enter");
    await expect(dialog).toBeHidden();
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("3 个账号");
    await row.press("Enter");
    await expect(page.getByRole("heading", { name: entryName })).toBeFocused();
    const pane = page.getByTestId("safe-pane");
    const master = pane.locator(":scope > .hu-master-detail-master").filter({ has: page.getByTestId("safe-item") });
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await expect(pane).toHaveAttribute("data-detail", "open");
    await expect(master).toHaveAttribute("inert", "");
    await expect(master).toHaveAttribute("aria-hidden", "true");
    await page.getByRole("button", { name: "返回条目" }).press("Enter");
    await expect(pane).toHaveAttribute("data-detail", "closed");
    await expect(row).toBeFocused();
    await row.press("Enter");
    await expect(page.getByTestId("safe-unlocked")).toBeVisible();
    await expect
      .poll(() => page.getByTestId("safe-unlocked").evaluate((grid) => grid.scrollWidth - grid.clientWidth))
      .toBeLessThanOrEqual(1);
    await page.screenshot({ path: test.info().outputPath("safe-narrow-detail.png") });

    const endpoint = await page.evaluate(() => window.huhuHost.engine());
    let commitCompetingEdit = true;
    await page.route(match, async (route) => {
      const body = route.request().postDataJSON();
      if (!commitCompetingEdit || body?.capability !== "safe.entries.update") return route.fallback();
      commitCompetingEdit = false;
      const response = await page.request.post(`${endpoint.baseUrl}/api/v1/call`, {
        headers: { authorization: `Bearer ${endpoint.host.token}` },
        data: { ...body, requestId: "safe-test-competing-edit", input: { ...body.input, name: "另一窗口已保存" } },
      });
      expect(await response.json()).toMatchObject({ ok: true });
      await route.continue();
    });
    await page.getByRole("button", { name: "编辑条目" }).press("Enter");
    await name.fill("冲突时保留本次编辑");
    await save.press("Enter");
    await expect(dialog.getByRole("alert")).toContainText("版本已变化");
    await expect(name).toHaveValue("冲突时保留本次编辑");
    await dialog.getByRole("button", { name: "重读当前版本" }).press("Enter");
    await dialog.getByRole("button", { name: "重读并替换表单" }).press("Enter");
    await expect(name).toHaveValue("另一窗口已保存");
    await name.fill("重新核对后保存");
    await save.press("Enter");
    await expect(page.getByRole("heading", { name: "重新核对后保存" })).toBeVisible();
    await page.unrouteAll({ behavior: "wait" });
    await page.getByRole("button", { name: "手动锁定" }).click();
    await expect(page.getByTestId("safe-locked")).toBeVisible();
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    try {
      await cleanupPage?.unrouteAll({ behavior: "ignoreErrors" });
    } catch (error) {
      cleanupErrors.push(error);
    }
    try {
      await app.close();
      rmTree(vault);
    } catch (error) {
      cleanupErrors.push(error);
    }
    if (failed && cleanupErrors.length) {
      await test
        .info()
        .attach("safe-narrow-cleanup", { body: cleanupErrors.map(String).join("\n"), contentType: "text/plain" })
        .catch(() => {});
    }
  }
  if (cleanupErrors.length) throw new AggregateError(cleanupErrors, "窄窗验收清理失败");
});

test("设置与通知：切换主题立即生效并持久化，重启后仍保持；通知入口显示未读", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  let app = await launch(vault);
  try {
    let page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("theme-vercel").click();
    await page.getByRole("tab", { name: "深色" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "vercel");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await expect
      .poll(() => JSON.parse(readFileSync(path.join(vault, ".huhu/settings.json"), "utf8")).appearance)
      .toMatchObject({ theme: "vercel", mode: "dark" });
    await app.close();
    app = await launch(vault);
    page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "vercel", { timeout: 10_000 });
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");

    // 打开顶部通知灵动岛查看空态。
    await page.getByRole("button", { name: "任务" }).first().click();
    await page.getByTestId("bell").click();
    await expect(page.getByTestId("notification-panel")).toBeVisible();
    await expect(page.getByText("没有通知")).toBeVisible();
  } finally {
    await app.close().catch(() => undefined);
    rmTree(vault);
  }
});

test("mo10 设置换页保留草稿，工作台导航和通知灵动岛互斥", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "设置", exact: true }).first().click();
    await page.getByTestId("settings-nav-data").click();
    const settings = page.getByTestId("settings-module");
    await settings.getByRole("tab", { name: "导出与迁移" }).click();
    const pathDraft = settings.getByTestId("storage-import-zip");
    await pathDraft.fill(path.join(vault, "待导入.zip"));
    await page.getByTestId("settings-nav-appearance").click();
    await expect(page.getByTestId("theme-vercel")).toBeVisible();
    await page.getByTestId("settings-nav-data").click();
    await expect(pathDraft).toHaveValue(path.join(vault, "待导入.zip"));

    const navigation = page.getByTestId("workbench-nav-button");
    await navigation.click();
    await expect(navigation).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("workbench-drawer")).toHaveCount(0);
    await page.getByTestId("bell").click();
    await expect(page.getByTestId("notification-panel")).toBeVisible();
    await expect(navigation).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("notification-panel")).toBeHidden();
    await expect(navigation).toHaveAttribute("aria-expanded", "false");
    await navigation.click();
    await expect(navigation).toHaveAttribute("aria-expanded", "true");
    await navigation.click();
    await expect(navigation).toHaveAttribute("aria-expanded", "false");
    await expect(pathDraft).toHaveValue(path.join(vault, "待导入.zip"));
  } finally {
    await app.close().catch(() => undefined);
    rmTree(vault);
  }
});

test("插件中心：停用知识库后 rail 项消失，依赖提示；重启后保持；再启用恢复", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  let app = await launch(vault);
  try {
    let page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await expect(railButton(page, "知识库")).toBeVisible();
    await railButton(page, "插件中心").click();
    await page.locator('[data-plugin="notes"]').click();
    const notesPane = page.getByTestId("plugin-center").locator('[data-pane="plugin:notes"][data-layer="active"]');
    await expect(notesPane.getByTestId("plugin-capabilities")).toContainText("notes.create");
    await expect(notesPane.getByTestId("plugin-open")).toBeVisible();
    await page.getByRole("switch", { name: "在此资料库启用" }).click();
    await expect(railButton(page, "知识库")).toHaveCount(0, { timeout: 5000 });
    await expect
      .poll(() => JSON.parse(readFileSync(path.join(vault, ".huhu/plugins.json"), "utf8")).overrides?.notes?.enabled)
      .toBe(false);
    await app.close();
    app = await launch(vault);
    page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await expect(railButton(page, "插件中心")).toBeVisible();
    await expect(railButton(page, "知识库")).toHaveCount(0);
    await railButton(page, "插件中心").click();
    await page.locator('[data-plugin="notes"]').click();
    await page.getByRole("switch", { name: "在此资料库启用" }).click();
    await expect(railButton(page, "知识库")).toBeVisible({ timeout: 5000 });
  } finally {
    await app.close().catch(() => undefined);
    rmTree(vault);
  }
});

test("首页与健康中心：卡片反映真实数据；坏文件出现在健康检查里", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  mkdirSync(path.join(vault, ".huhu/tasks/items"), { recursive: true });
  writeFileSync(path.join(vault, ".huhu/tasks/items", "broken.md"), "---\na: [1\n---\n"); // 无法解析的任务文件
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("home-module")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("card-open").locator("strong")).toContainText("0");
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    await page.getByTestId("task-new").click();
    await page.getByTestId("task-editor").getByLabel("任务名称").fill("首页测试任务");
    await page.getByTestId("task-save").click();
    await expect(page.getByTestId("task-row")).toHaveCount(1);
    await page.getByRole("button", { name: "工作台", exact: true }).first().click();
    await expect(page.getByTestId("card-open").locator("strong")).toContainText("1");
    await page.getByRole("button", { name: "健康中心" }).first().click();
    // 未运行诊断前是“尚未检查”，所有项为“未检查”，不显示“正常”（ACC-SY-01）
    await expect(page.getByTestId("health-overall")).toHaveText("尚未检查");
    await expect(page.getByTestId("health-check").first()).toHaveAttribute("data-status", "unchecked");
    await page.getByTestId("health-run").click();
    // 总体状态取最差的一项：坏文件是 warning；本机 Herdr Core 偶尔没来得及拉起时还会有 error，这里只断言不是“正常”
    await expect(page.getByTestId("health-overall")).toHaveText(/有需要(留意的项目|处理的问题)/);
    await expect(page.getByTestId("health-check").filter({ hasText: "broken.md" })).toHaveAttribute(
      "data-status",
      "warning",
    );
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("ACC-AG-04 homecli：在 Space 里启动 shell，经 xterm 输入并看到输出；切换模块后可接回原进程", async () => {
  test.skip(!existsSync(HERDR), "需要编译好的 Herdr Core");
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { homecli: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    await expect(page.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 15_000 });
    await expectHomecliCoreConnected(page);
    await startShellProof(page, "E2E-TERM");
    // 切走再回到工作区后，从原 shell 读出第一次输入写入的值。
    await page.getByRole("button", { name: "工作台", exact: true }).first().click();
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await expect(page.getByTestId("workspace-tab")).toHaveCount(1);
    await page.getByTestId("workspace-tab").click();
    await expect(page.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 15_000 });
    await page.locator(".xterm-helper-textarea").focus();
    await page.keyboard.type("echo STILL-HERE-$HUHU_REATTACH_PROOF");
    await page.keyboard.press("Enter");
    await expect(page.locator(".xterm-rows")).toContainText("STILL-HERE-42", { timeout: 10_000 });
  } finally {
    await app.close();
    await stopVaultCore(vault);
    rmTree(vault);
  }
});

test("远程连接：使用模块密码完成指纹确认、Exec、交互终端和 SFTP", async () => {
  const { startFakeSsh } = await import("../../plugins/ssh/test/fake-server.js");
  const srv = await startFakeSsh({ password: "e2e-ssh-pw" });
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { ssh: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "远程连接" }).first().click();
    const ssh = page.getByTestId("ssh-module");
    await ssh.getByRole("button", { name: "新建主机" }).first().click();
    const hostDialog = page.getByTestId("ssh-host-dialog");
    await hostDialog.getByLabel("显示名称").fill("测试机");
    await hostDialog.getByLabel("主机名或 IP").fill("127.0.0.1");
    await hostDialog.getByLabel("端口", { exact: true }).fill(String(srv.port));
    await hostDialog.getByLabel("用户名").fill("u");
    await hostDialog.getByLabel("密码", { exact: true }).fill("e2e-ssh-pw");
    await hostDialog.getByLabel("独立加密口令").fill("ssh-fixture-wrap");
    await hostDialog.getByLabel("再次输入口令").fill("ssh-fixture-wrap");
    await hostDialog.getByRole("button", { name: "保存", exact: true }).click();
    await expect(ssh.getByRole("button", { name: /^测试机 / })).toBeVisible();

    await ssh.getByRole("button", { name: "连接", exact: true }).click();
    await expect(page.getByTestId("hostkey-dialog")).toContainText("SHA256:");
    await page.getByRole("button", { name: "信任并连接" }).click();
    await expect(ssh.getByRole("button", { name: "断开连接", exact: true })).toBeVisible({ timeout: 10_000 });
    expect(existsSync(path.join(vault, ".huhu/ssh/known_hosts"))).toBe(false);
    const { desktopCall } = await import("./ssh/workbench.js");
    expect(await desktopCall(page, "ssh.knownHosts.list", {})).toMatchObject([
      { fingerprint: srv.fingerprint, port: srv.port },
    ]);

    await ssh.getByRole("button", { name: "会话操作", exact: true }).click();
    await page.getByRole("menuitem", { name: "执行远程命令…", exact: true }).click();
    await ssh.getByRole("textbox", { name: "命令", exact: true }).fill("echo 来自远端");
    await ssh.getByRole("button", { name: "运行", exact: true }).click();
    await expect(ssh.getByTestId("exec-output")).toContainText("来自远端");
    await expect(ssh.getByRole("status").filter({ hasText: /退出码 0/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "执行远程命令" })).toBeHidden();

    await expect(ssh.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 10_000 });
    const terminalInput = ssh.getByTestId("terminal-view").locator(".xterm-helper-textarea");
    await terminalInput.focus();
    await expect(terminalInput).toBeFocused();
    await page.keyboard.type("Z"); // 假服务器按收到的每个按键回显 ECHO:<按键>
    await expect(page.locator(".xterm-rows")).toContainText("ECHO:Z", { timeout: 10_000 });

    // SFTP 接续当前连接。传输冲突和文件变更由 ssh-workspaces.spec.ts 覆盖。
    const workspace = ssh.locator(".ssh-connection-workspace:visible");
    const panelBtn = workspace.getByRole("button", { name: "切换文件面板", exact: true });
    if ((await panelBtn.getAttribute("aria-expanded")) === "false") await panelBtn.click();
    await workspace.getByRole("tab", { name: "文件", exact: true }).click();
    srv.fs.files.set("/home/test/说明.txt", Buffer.from("远端说明文件"));
    const files = page.getByTestId("files-panel");
    await files.getByRole("button", { name: "刷新" }).click();
    await expect(files.getByTestId("files-path")).toHaveText("/home/test");
    await expect(files.getByTestId("files-row").filter({ hasText: "说明.txt" })).toBeVisible();
    await files.getByTestId("files-open").filter({ hasText: "说明.txt" }).click();
    const filePreview = files.getByRole("dialog", { name: /预览/ });
    await expect(filePreview).toBeVisible();
    await expect(filePreview.getByTestId("files-preview")).toHaveText("远端说明文件");
    expect(
      await filePreview.evaluate(
        (node) => node instanceof HTMLDialogElement && node.matches(":modal") && !node.closest(".ssh-file-list"),
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(filePreview).not.toBeVisible();
    await expect(files.getByTestId("files-open").filter({ hasText: "说明.txt" })).toBeFocused();

    const local = path.join(vault, "上传.txt");
    writeFileSync(local, "来自本机");
    await files.getByRole("button", { name: "上传", exact: true }).click();
    const upload = page.getByRole("dialog", { name: "上传文件", exact: true });
    await upload.getByTestId("files-upload-from").fill(local);
    await upload.getByTestId("files-upload-go").click();
    await expect(files.getByTestId("files-note")).toHaveText("已加入传输中心");
    await expect.poll(() => srv.fs.files.get("/home/test/上传.txt")?.toString(), { timeout: 10_000 }).toBe("来自本机");
    await files.getByRole("button", { name: "刷新" }).click();
    await expect(files.getByTestId("files-row").filter({ hasText: "上传.txt" })).toBeVisible();
  } finally {
    await app.close();
    await srv.close();
    rmTree(vault);
  }
});

test("homecli 历史：列出 Space 目录下 Claude 与 Codex 的原生历史会话（只读扫描），其他目录的会话不出现", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const cfg = mkdtempSync(path.join(tmpdir(), "huhu-e2e-claude-"));
  const cx = mkdtempSync(path.join(tmpdir(), "huhu-e2e-codex-"));
  const cwd = realpathSync(vault);
  const bucket = path.join(cfg, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));
  mkdirSync(bucket, { recursive: true });
  writeFileSync(
    path.join(bucket, "claude-sess-1.jsonl"),
    `${JSON.stringify({ type: "user", cwd, sessionId: "claude-sess-1", message: { role: "user", content: "梳理发布清单" } })}\n`,
  );
  mkdirSync(path.join(cx, "sessions", "2026", "11", "09"), { recursive: true });
  const row = (r: unknown) => `${JSON.stringify(r)}\n`;
  writeFileSync(
    path.join(cx, "sessions", "2026", "11", "09", "rollout-2026-11-09T10-00-00-codex-1.jsonl"),
    row({ type: "session_meta", payload: { id: "codex-1", cwd } }) +
      row({
        type: "response_item",
        payload: { type: "message", role: "user", content: [{ type: "input_text", text: "修复登录页" }] },
      }),
  );
  writeFileSync(
    path.join(cx, "sessions", "2026", "11", "09", "rollout-2026-11-09T11-00-00-codex-2.jsonl"),
    row({ type: "session_meta", payload: { id: "codex-2", cwd: tmpdir() } }),
  ); // 不在这个 Space
  let app: ElectronApplication | undefined;
  try {
    seedPluginPreferences(vault, { homecli: true });
    app = await launch(vault, { CLAUDE_CONFIG_DIR: cfg, CODEX_HOME: cx });
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await expect(page.getByTestId("homecli-module")).toBeVisible();
    await openAgentHistory(page);
    await expect(page.getByTestId("history-item")).toHaveCount(2, { timeout: 10_000 });
    await expect(page.getByTestId("history-title").filter({ hasText: "梳理发布清单" })).toBeVisible();
    await expect(page.getByTestId("history-title").filter({ hasText: "修复登录页" })).toBeVisible();
    for (const title of ["梳理发布清单", "修复登录页"]) {
      const view = page.getByRole("button", { name: `查看记录 ${title}`, exact: true });
      await view.click();
      const preview = page.getByTestId("history-transcript");
      const resume = preview.getByTestId("history-resume");
      await expect(resume).toBeDisabled();
      await expect(resume).toHaveAccessibleDescription(/没有有效的原生会话 UUID，仅可预览/);
      await expect(preview.getByTestId("transcript-message")).toContainText(title);
      await preview.getByRole("button", { name: "返回历史" }).click();
      await expect(view).toBeFocused();
    }
    // 恢复入口只对白名单里的会话开放：未知 id 被后端拒绝
    const err = await page.evaluate(async () => {
      const ep = await window.huhuHost.engine();
      const spaces = (
        await (
          await fetch(`${ep.baseUrl}/api/v1/call`, {
            method: "POST",
            headers: { authorization: `Bearer ${ep.host.token}`, "content-type": "application/json" },
            body: JSON.stringify({
              capability: "homecli.workspaces.local.list",
              input: {},
              requestId: crypto.randomUUID(),
              idempotencyKey: crypto.randomUUID(),
            }),
          })
        ).json()
      ).data as { id: string; revision: number }[];
      const sp = spaces[0] as { id: string; revision: number };
      const r = await fetch(`${ep.baseUrl}/api/v1/call`, {
        method: "POST",
        headers: { authorization: `Bearer ${ep.host.token}`, "content-type": "application/json" },
        body: JSON.stringify({
          capability: "homecli.history.resume",
          input: {
            spaceId: sp.id,
            spaceRevision: sp.revision,
            provider: "claude",
            nativeSessionId: "不存在的会话",
            requestId: crypto.randomUUID(),
          },
          requestId: crypto.randomUUID(),
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      return ((await r.json()) as { error?: { code: string } }).error?.code;
    });
    expect(err).toBe("INVALID_INPUT");
  } finally {
    try {
      await closeHomecliFixture(vault, app);
    } finally {
      for (const directory of [cfg, cx]) rmTree(directory);
    }
  }
});

test("homecli 历史：Codex 和 Pi 在大量其他 Space 记录中分页并预览旧会话", async () => {
  test.setTimeout(60_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const fixture = mkdtempSync(path.join(tmpdir(), "huhu-e2e-history-"));
  const profile = path.join(fixture, "codex");
  const codex = path.join(profile, "sessions", "2026", "09", "01");
  const pi = path.join(fixture, "pi");
  const cwd = realpathSync(vault);
  const outside = realpathSync(fixture);
  const jsonl = (...rows: unknown[]) => rows.map((row) => JSON.stringify(row) + "\n").join("");
  let app: ElectronApplication | undefined;
  let browser: Browser | undefined;
  async function checkHistory(page: Page) {
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await openAgentHistory(page);
    const history = page.getByTestId("homecli-history");
    const more = history.getByRole("button", { name: "加载更多" });
    const rows = history.getByTestId("history-title");
    for (const count of [12, 24, 36, 48]) {
      await expect(rows).toHaveCount(count, { timeout: 20_000 });
      await expect(history.getByRole("status").filter({ hasText: `已显示 ${count} 条，可继续加载` })).toBeVisible();
      await expect(rows.filter({ hasText: "原有记录" })).toHaveCount(0);
      await more.click();
    }
    await expect(rows).toHaveCount(52);
    await expect(more).toHaveCount(0);
    await expect(history.getByRole("status").filter({ hasText: /^已显示 52 条$/ })).toBeVisible();
    expect(new Set((await rows.allTextContents()).slice(0, 50))).toEqual(
      new Set(Array.from({ length: 50 }, (_, i) => `较新记录 ${i}`)),
    );
    for (const title of ["Codex 原有记录", "Pi 原有记录"]) {
      const toggle = page.getByRole("button", { name: `查看记录 ${title}`, exact: true });
      await toggle.click();
      const dialog = page.getByTestId("history-transcript");
      await expect(dialog.getByTestId("transcript-message")).toContainText(title);
      await dialog.getByRole("button", { name: "返回历史" }).click();
      await expect(dialog).toBeHidden();
      await expect(toggle).toBeFocused();
      await expect(rows).toHaveCount(52);
    }
  }
  try {
    mkdirSync(codex, { recursive: true });
    mkdirSync(pi);
    const old = new Date("2026-09-01T00:00:00Z");
    const original = path.join(codex, "rollout-2026-09-01T00-00-00-f09-codex.jsonl");
    writeFileSync(
      original,
      jsonl(
        { type: "session_meta", payload: { id: "f09-codex", cwd } },
        {
          type: "response_item",
          payload: { type: "message", role: "user", content: [{ type: "input_text", text: "Codex 原有记录" }] },
        },
      ),
    );
    const originalPi = path.join(pi, "original.jsonl");
    const writePi = (file: string, id: string, dir: string, title: string) =>
      writeFileSync(
        file,
        jsonl(
          { type: "session", version: 3, id, cwd: dir },
          { type: "message", message: { role: "user", content: title } },
        ),
      );
    writePi(originalPi, "f09-pi", cwd, "Pi 原有记录");
    utimesSync(original, old, old);
    utimesSync(originalPi, old, old);
    for (let i = 0; i < 2001; i++) {
      writeFileSync(
        path.join(codex, `rollout-outside-${i}.jsonl`),
        jsonl({ type: "session_meta", payload: { id: `outside-${i}`, cwd: outside } }),
      );
      writePi(path.join(pi, `outside-${i}.jsonl`), `outside-${i}`, outside, "不相关记录");
    }
    for (let i = 0; i < 50; i++) writePi(path.join(pi, `inside-${i}.jsonl`), `inside-${i}`, cwd, `较新记录 ${i}`);

    seedPluginPreferences(vault, { homecli: true });
    app = await launch(vault, {
      CODEX_HOME: profile,
      PI_CODING_AGENT_SESSION_DIR: pi,
      CLAUDE_CONFIG_DIR: path.join(fixture, "empty"),
    });
    const page = await app.firstWindow();
    await engineReady(page);
    await checkHistory(page);
    const access = await createWebAccess(page, await startLocalHost(page), "跨端原生历史");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1280, height: 950 } });
    await connectWebWorkbench(web, access.link);
    await checkHistory(web);
  } finally {
    try {
      await browser?.close();
    } finally {
      try {
        await closeHomecliFixture(vault, app);
      } finally {
        rmTree(fixture);
      }
    }
  }
});

test("homecli 历史：Claude 与 Codex 在原目录创建独立分支，恢复原会话并定位分栏", async () => {
  test.skip(process.platform !== "linux" || !existsSync(HERDR), "此隔离夹具使用 Linux CLI 和本地 Core");
  test.setTimeout(90_000);
  const base = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-native-history-")));
  const vault = path.join(base, "vault");
  const cwd = path.join(vault, "project");
  const cc = path.join(base, "Claude data");
  const cx = path.join(base, "Codex data");
  const bucket = path.join(cc, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));
  const rollouts = path.join(cx, "sessions", "2026", "11", "21");
  for (const dir of [cwd, bucket, rollouts]) mkdirSync(dir, { recursive: true });
  const claudeId = "79fc8333-8db7-463a-a6d6-02fbb2216496";
  const codexId = "01998fe4-0316-7140-97c3-74965ba41745";
  const codexChild = "01998fe4-0316-7140-97c3-74965ba41746";
  const codexPath = (id: string) => path.join(rollouts, `rollout-2026-11-21T10-00-00-${id}.jsonl`);
  const claudeSource = path.join(bucket, claudeId + ".jsonl");
  const claudeOriginal =
    JSON.stringify({ type: "user", cwd, message: { role: "user", content: "Claude 原始历史" } }) + "\n";
  const codexOriginal =
    [
      { type: "session_meta", payload: { id: codexId, cwd } },
      { type: "event_msg", payload: { type: "user_message", message: "Codex 原始历史" } },
    ]
      .map((row) => JSON.stringify(row))
      .join("\n") + "\n";
  writeFileSync(claudeSource, claudeOriginal);
  writeFileSync(codexPath(codexId), codexOriginal);
  const claude = path.join(base, "claude.cjs");
  const codex = path.join(base, "codex.cjs");
  writeFileSync(
    claude,
    `#!${process.execPath}
const fs = require("node:fs");
const path = require("node:path");
const a = process.argv.slice(2);
const output = (text) => fs.writeSync(1, text + "\\n");
if (a[0] === "--version") output("2.1.211 (Claude Code)");
else if (a[0] === "--help") output("  -r, --resume [id]\\n  --fork-session\\n  --session-id <uuid>");
else if (a[a.indexOf("--resume") + 1] === ${JSON.stringify(claudeId)} && process.cwd() === ${JSON.stringify(cwd)}) {
  if (a.includes("--fork-session")) fs.copyFileSync(${JSON.stringify(claudeSource)}, path.join(${JSON.stringify(bucket)}, a[a.indexOf("--session-id") + 1] + ".jsonl"), fs.constants.COPYFILE_EXCL);
  console.log("Claude fixture ready");
  setInterval(() => {}, 1000);
} else process.exit(1);
`,
    { mode: 0o755 },
  );
  writeFileSync(
    codex,
    `#!${process.execPath}
const fs = require("node:fs");
const a = process.argv.slice(2);
const source = { id: ${JSON.stringify(codexId)}, path: ${JSON.stringify(codexPath(codexId))}, cwd: ${JSON.stringify(cwd)} };
const child = { id: ${JSON.stringify(codexChild)}, path: ${JSON.stringify(codexPath(codexChild))}, cwd: source.cwd, forkedFromId: source.id };
const output = (text) => fs.writeSync(1, text + "\\n");
if (a[0] === "--version") output("codex-cli 0.170.0");
else if (a[1] === "--help") output(a[0] === "resume" ? "Usage: codex resume [SESSION_ID]" : "  --listen <URL>");
else if (process.env.CODEX_HOME !== ${JSON.stringify(cx)} || process.cwd() !== source.cwd) process.exit(1);
else if (a[0] === "app-server") {
const handle = (line) => {
  const { id, method, params } = JSON.parse(line);
  if (!id) return;
  let result;
  if (method === "initialize") result = {};
  if (method === "thread/read" && params.threadId === source.id) result = { thread: source };
  if (method === "thread/fork" && params.path === source.path && params.deferGoalContinuation) {
    fs.writeFileSync(child.path, JSON.stringify({ type: "session_meta", payload: { id: child.id, cwd: child.cwd } }) + "\\n", { flag: "wx" });
    result = { thread: child };
  }
  output(JSON.stringify(result ? { id, result } : { id, error: { message: "unexpected history call" } }));
};
const chunk = Buffer.alloc(4096);
let remaining = "";
for (let length; (length = fs.readSync(0, chunk));) {
  const lines = (remaining + chunk.toString("utf8", 0, length)).split("\\n");
  remaining = lines.pop();
  for (const line of lines) handle(line);
}
}
else if (a[0] === "resume" && [source.id, child.id].includes(a[1])) {
  console.log("Codex fixture ready");
  setInterval(() => {}, 1000);
} else process.exit(1);
`,
    { mode: 0o755 },
  );
  seedPluginPreferences(vault, { homecli: true });
  const app = await launch(vault, {
    CLAUDE_CONFIG_DIR: cc,
    CODEX_HOME: cx,
    PI_CODING_AGENT_SESSION_DIR: path.join(base, "no-pi-history"),
  });
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    async function call<T>(capability: string, input: object = {}): Promise<T> {
      const result = await page.evaluate(
        async ({ capability, input }) => {
          const ep = await window.huhuHost.engine();
          const id = crypto.randomUUID();
          const response = await fetch(`${ep.baseUrl}/api/v1/call`, {
            method: "POST",
            headers: { authorization: `Bearer ${ep.host.token}`, "content-type": "application/json" },
            body: JSON.stringify({ capability, input, requestId: id, idempotencyKey: id }),
          });
          return (await response.json()) as CapabilityResult<unknown>;
        },
        { capability, input },
      );
      expect(result.ok, JSON.stringify(result)).toBe(true);
      return (result as { data: T }).data;
    }
    await call("homecli.runtime.settings.update", {
      expectedRevision: 0,
      defaultAgent: null,
      agents: { claude: { command: claude }, codex: { command: codex }, pi: { enabled: false } },
    });
    const [space] = await call<{ id: string; name: string; revision: number }[]>("homecli.workspaces.local.list");
    expect(space).toBeDefined();
    await call("homecli.workspaces.local.save", {
      id: space!.id,
      name: space!.name,
      root: cwd,
      expectedRevision: space!.revision,
    });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await openAgentHistory(page);
    const confirm = page.getByTestId("history-launch");
    const historyRow = (title: string) => page.getByTestId("history-item").filter({ hasText: title });
    const search = page.getByRole("searchbox", { name: "搜索会话历史" });
    const pane = (id: string) => page.getByTestId("workspace-pane").and(page.locator(`[data-session-id="${id}"]`));
    const sessions = () =>
      call<{ id: string; nativeSessionId?: string; state: string; cwd: string }[]>("homecli.sessions.list", {
        spaceId: space!.id,
      });
    for (const original of [
      { title: "Claude 原始历史", id: claudeId },
      { title: "Codex 原始历史", id: codexId },
    ]) {
      await search.fill(original.id);
      await historyRow(original.title).getByTestId("history-view").click();
      await page.getByTestId("history-fork").click();
      await expect(confirm.getByLabel("打开位置")).toHaveValue("tab");
      await confirm.getByRole("button", { name: "创建分支" }).click();
      let childId = codexChild;
      if (original.id === claudeId) {
        const children = () =>
          readdirSync(bucket).filter((name) => name.endsWith(".jsonl") && name !== claudeId + ".jsonl");
        await expect.poll(children).toHaveLength(1);
        childId = path.basename(children()[0]!, ".jsonl");
      }
      expect(childId).not.toBe(original.id);
      await expect
        .poll(async () => (await sessions()).find(({ nativeSessionId }) => nativeSessionId === childId))
        .toMatchObject({ state: "running", cwd });
      const child = (await sessions()).find(({ nativeSessionId }) => nativeSessionId === childId)!;
      // 分支启动后，当前分栏的历史面板可能已重新挂载。
      const transcript = page.getByTestId("history-transcript");
      if (!(await transcript.isVisible())) await historyRow(original.title).getByTestId("history-view").click();
      await transcript.getByTestId("history-resume").click();
      await confirm.getByLabel("打开位置").selectOption("pane");
      await confirm.getByRole("button", { name: "恢复会话" }).click();
      await expect
        .poll(async () => (await sessions()).find(({ nativeSessionId }) => nativeSessionId === original.id))
        .toMatchObject({ state: "running", cwd });
      const restored = (await sessions()).find(({ nativeSessionId }) => nativeSessionId === original.id)!;
      expect(restored.id).not.toBe(child.id);
      const restoredPane = pane(restored.id);
      await expect(restoredPane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
      await expect(restoredPane).toHaveAttribute("data-active", "true");
      await pane(child.id).locator(".xterm-helper-textarea").focus();
      await expect(pane(child.id)).toHaveAttribute("data-active", "true");

      // 历史预览随分栏重新挂载，需要在当前分栏重选原生记录。
      await openAgentHistory(page);
      await search.fill(original.id);
      await historyRow(original.title).getByTestId("history-view").click();
      await transcript.getByRole("button", { name: "前往会话", exact: true }).click();
      await expect(search).toBeHidden();
      await expect(restoredPane).toHaveAttribute("data-active", "true");
      await openAgentHistory(page);
      await expect(search).toBeVisible();
      await search.clear();
    }
    expect(readFileSync(claudeSource, "utf8")).toBe(claudeOriginal);
    expect(readFileSync(codexPath(codexId), "utf8")).toBe(codexOriginal);
    expect(await sessions()).toHaveLength(4);
  } finally {
    await app.close();
    await stopVaultCore(vault);
    rmTree(base);
  }
});

test("homecli 历史：在 Windows 原生 Pi 上分支、恢复并跨 Space 定位原分栏", async () => {
  const piCommand = process.env["HUHU_PI_HISTORY_E2E"];
  test.skip(!piCommand || !existsSync(piCommand) || !existsSync(HERDR), "需要独立的 Pi CLI 与本地 Core");
  test.setTimeout(90_000);
  const base = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-pi-history-")));
  const vault = path.join(base, "Vault");
  const other = path.join(base, "其他 Space");
  const agentDir = path.join(base, "pi-config");
  const historyDir = path.join(base, "pi history");
  for (const dir of [vault, other, agentDir, historyDir]) mkdirSync(dir);
  writeFileSync(
    path.join(agentDir, "settings.json"),
    JSON.stringify({
      cacheWarming: "off",
      defaultProjectTrust: "never",
      enableInstallTelemetry: false,
      httpProxy: "http://127.0.0.1:9",
    }),
  );
  const source = path.join(historyDir, "origin 中文.jsonl");
  const time = "2026-11-01T10:00:00.000Z";
  const rows = [
    { type: "session", version: 3, id: "history-original-a", timestamp: time, cwd: vault },
    {
      type: "message",
      id: "p1",
      parentId: null,
      timestamp: time,
      message: { role: "user", content: "Pi 原始消息", timestamp: Date.parse(time) },
    },
  ];
  const original = rows.map((item) => JSON.stringify(item)).join("\n") + "\n";
  writeFileSync(source, original);
  seedPluginPreferences(vault, { homecli: true });
  const app = await launch(vault, {
    CLAUDE_CONFIG_DIR: agentDir,
    CODEX_HOME: agentDir,
    PI_CODING_AGENT_DIR: agentDir,
    PI_CODING_AGENT_SESSION_DIR: historyDir,
  });
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    async function call<T>(capability: string, input: object = {}) {
      return page.evaluate(
        async ({ capability, input }) => {
          const ep = await window.huhuHost.engine();
          const id = crypto.randomUUID();
          return (await (
            await fetch(`${ep.baseUrl}/api/v1/call`, {
              method: "POST",
              headers: { authorization: `Bearer ${ep.host.token}`, "content-type": "application/json" },
              body: JSON.stringify({ capability, input, requestId: id, idempotencyKey: id }),
            })
          ).json()) as { ok: boolean; data: T; error?: { code: string; message: string } };
        },
        { capability, input },
      );
    }
    const set = await call("homecli.runtime.settings.update", {
      expectedRevision: 0,
      defaultAgent: null,
      agents: { pi: { command: piCommand, args: ["--no-extensions", "--no-tools"] } },
    });
    expect(set.ok, set.error?.message).toBe(true);
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await openAgentHistory(page);
    const originSpace = page.getByTestId("homecli-space-item").and(page.locator('[aria-pressed="true"]'));
    await expect(originSpace).toHaveCount(1);
    const originalSpaceId = (await originSpace.getAttribute("data-space-id"))!;
    expect(originalSpaceId).toBeTruthy();
    const entries = page.getByTestId("history-item");
    const entry = entries.filter({ hasText: "Pi 原始消息" });
    await expect(entry).toHaveCount(1);
    await entry.getByTestId("history-view").click();
    await expect(page.getByTestId("history-transcript").getByTestId("transcript-message")).toContainText("Pi 原始消息");
    expect(readFileSync(source, "utf8")).toBe(original);
    await page.getByTestId("history-fork").click();
    const confirm = page.getByTestId("history-launch");
    await expect(confirm.getByLabel("打开位置")).toHaveValue("tab");
    await confirm.getByRole("button", { name: "创建分支" }).click();
    await expect
      .poll(() => readdirSync(historyDir).filter((name) => name.endsWith(".jsonl")).length, { timeout: 20_000 })
      .toBe(2);
    const forkFile = readdirSync(historyDir).find((name) => name.endsWith(".jsonl") && name !== path.basename(source));
    const fork = JSON.parse(readFileSync(path.join(historyDir, forkFile!), "utf8").split("\n")[0]!) as {
      id: string;
      cwd: string;
      parentSession: string;
    };
    expect(fork.id).toMatch(/^huhu-/);
    expect(path.relative(vault, fork.cwd)).toBe("");
    expect(path.relative(source, fork.parentSession)).toBe("");
    expect(readFileSync(source, "utf8")).toBe(original);

    const originalPreview = page.getByTestId("history-transcript");
    if (!(await originalPreview.isVisible())) {
      await page.getByRole("searchbox", { name: "搜索会话历史" }).fill("history-original-a");
      await expect(entry).toHaveCount(1);
      await entry.getByTestId("history-view").click();
    }
    await expect(originalPreview.getByText("history-original-a", { exact: true })).toBeVisible();
    await originalPreview.getByTestId("history-resume").and(page.locator(":enabled")).click();
    // The fork is running in the active pane. Keep it and open the original alongside it.
    await confirm.getByLabel("打开位置").selectOption("right");
    await confirm.getByRole("button", { name: "恢复会话" }).click();
    const spaces = await call<{ id: string; name: string; revision: number }[]>("homecli.workspaces.local.list");
    expect(spaces.data.some((space) => space.id === originalSpaceId)).toBe(true);
    type AgentSession = { id: string; state: string; terminalId: string; nativeSessionId?: string };
    const list = () => call<AgentSession[]>("homecli.sessions.list", { spaceId: originalSpaceId });
    await expect
      .poll(async () => (await list()).data.find((x) => x.nativeSessionId === "history-original-a")?.state)
      .toBe("running");
    const originalBinding = (await list()).data.find((x) => x.nativeSessionId === "history-original-a")!;
    const pane = page.getByTestId("workspace-pane").and(page.locator(`[data-session-id="${originalBinding.id}"]`));
    await expect(pane).toBeVisible();
    const paneId = await pane.getAttribute("data-pane-id");
    expect(paneId).toBeTruthy();
    const forkBinding = (await list()).data.find((x) => x.nativeSessionId === fork.id)!;
    const forkPane = page.getByTestId("workspace-pane").and(page.locator(`[data-session-id="${forkBinding.id}"]`));
    await forkPane.locator(".xterm-helper-textarea").focus();
    await expect(forkPane).toHaveAttribute("data-active", "true");
    await createLocalSpace(page, "验证其他空间", other);
    // Space selection keeps the active tool while its new directory is checked.
    await openAgentHistory(page);
    await expect(page.getByTestId("homecli-history")).toBeVisible();
    const panel = page.getByTestId("homecli-history");
    await expect(panel.getByRole("status").filter({ hasText: "当前范围没有匹配的会话" })).toBeVisible();
    const machine = panel.getByRole("tab", { name: "整台机器" });
    await machine.click();
    await expect(machine).toHaveAttribute("aria-selected", "true");
    await page.getByRole("searchbox", { name: "搜索会话历史" }).fill("history-original-a");
    // Pi may append to the resumed file after the first history projection.
    // Refresh through the UI only when the stale revision was explicitly refused.
    await expect
      .poll(
        async () => {
          await expect(entries).toHaveCount(1);
          await entries.getByTestId("history-view").click();
          await expect(originalPreview.getByText("history-original-a", { exact: true })).toBeVisible();
          const status = await originalPreview
            .getByRole("alert")
            .or(originalPreview.getByTestId("transcript-message").first())
            .innerText({ timeout: 5000 });
          if (status === "文件已被修改" || status === "来源已变化，请刷新历史。") {
            await originalPreview.getByRole("button", { name: "返回历史" }).click();
            await panel.getByRole("button", { name: "刷新历史" }).click();
            return false;
          }
          expect(status).toContain("Pi 原始消息");
          return true;
        },
        { timeout: 12_000 },
      )
      .toBe(true);
    await originalPreview.getByTestId("history-locate").click();
    await expect(pane).toHaveAttribute("data-pane-id", paneId!);
    await expect(originSpace).toHaveAttribute("data-space-id", originalSpaceId);
    await expect(pane).toHaveAttribute("data-active", "true");
    const relocated = (await list()).data;
    expect(relocated).toHaveLength(2);
    expect(relocated.find(({ id }) => id === originalBinding.id)?.terminalId).toBe(originalBinding.terminalId);
    expect(readFileSync(source, "utf8").startsWith(original)).toBe(true);

    const child = relocated.find(({ nativeSessionId }) => nativeSessionId === fork.id)!;
    expect(child.state).toBe("running");
    type HistoryRow = {
      historyId: string;
      revision: string;
      title: string;
      active: boolean;
      possiblyActive: boolean;
      canResume: boolean;
      canFork: boolean;
    };
    const forkSnapshot = async () =>
      (
        await call<{ entries: HistoryRow[] }>("homecli.history.local.list", {
          spaceId: originalSpaceId,
          provider: "pi",
          query: fork.id,
        })
      ).data.entries[0];
    await expect.poll(forkSnapshot).toBeDefined();
    const originalFork = (await forkSnapshot())!;
    const childPath = path.join(historyDir, forkFile!);
    renameSync(childPath, childPath + ".saved");
    writeFileSync(
      childPath,
      [fork, { ...rows[1], message: { ...rows[1]!.message, content: "Pi 替换分支样本" } }]
        .map((row) => JSON.stringify(row))
        .join("\n") + "\n",
    );
    await expect.poll(forkSnapshot, { timeout: 8_000 }).toMatchObject({
      title: "Pi 替换分支样本",
      active: false,
      possiblyActive: true,
      canResume: false,
      canFork: false,
    });
    const replacement = (await forkSnapshot())!;
    expect(replacement.historyId).not.toBe(originalFork.historyId);
    const ref = {
      spaceId: originalSpaceId,
      provider: "pi",
      nativeSessionId: fork.id,
      historyId: replacement.historyId,
      historyRevision: replacement.revision,
    };
    expect(await call("homecli.history.locate", ref)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    const launch = {
      ...ref,
      spaceRevision: spaces.data.find(({ id }) => id === originalSpaceId)!.revision,
      requestId: crypto.randomUUID(),
    };
    expect(await call("homecli.history.resume", { ...launch, action: "resume" })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(
      await call("homecli.history.resume", { ...launch, requestId: crypto.randomUUID(), action: "fork" }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
    expect((await list()).data.map(({ id, terminalId }) => ({ id, terminalId }))).toEqual(
      relocated.map(({ id, terminalId }) => ({ id, terminalId })),
    );

    const ordinaryInput = {
      spaceId: originalSpaceId,
      spaceRevision: launch.spaceRevision,
      provider: "pi",
      requestId: crypto.randomUUID(),
    };
    const ordinary = await call<AgentSession>("homecli.sessions.launch", ordinaryInput);
    expect(ordinary).toMatchObject({
      ok: true,
      data: { state: "running", nativeSessionId: expect.stringMatching(/^huhu-[a-f0-9]{64}$/) },
    });
    const ordinaryId = ordinary.data.nativeSessionId!;
    const same = await call<AgentSession>("homecli.sessions.launch", ordinaryInput);
    expect(same.data).toMatchObject({
      id: ordinary.data.id,
      terminalId: ordinary.data.terminalId,
      nativeSessionId: ordinaryId,
    });
    // Model traffic is disabled in this fixture. Simulate later native history becoming visible.
    writeFileSync(
      path.join(historyDir, "ordinary-later.jsonl"),
      [{ ...rows[0], id: ordinaryId }, { ...rows[1] }].map((row) => JSON.stringify(row)).join("\n") + "\n",
    );
    const ordinarySnapshot = async () =>
      (
        await call<{ entries: HistoryRow[] }>("homecli.history.local.list", {
          spaceId: originalSpaceId,
          provider: "pi",
          query: ordinaryId,
        })
      ).data.entries[0];
    await expect
      .poll(ordinarySnapshot, { timeout: 8_000 })
      .toMatchObject({ active: false, possiblyActive: true, canResume: false, canFork: false });
    const ordinaryHistory = (await ordinarySnapshot())!;
    expect(
      await call("homecli.history.resume", {
        ...ordinaryInput,
        requestId: crypto.randomUUID(),
        nativeSessionId: ordinaryId,
        historyId: ordinaryHistory.historyId,
        historyRevision: ordinaryHistory.revision,
      }),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect((await list()).data).toHaveLength(3);
  } finally {
    await app.close();
    await stopVaultCore(vault);
    rmTree(base);
  }
});

test("同步设置用 Versioning 凭据补配旧 HTTPS 目标，换目标后明确提示重新配置", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const first = "https://example.invalid/team/notes.git";
  const second = "https://example.invalid/team/other.git";
  const retiredReference = "safe://item-retiredfixture";
  const secret = crypto.randomUUID();
  const configDir = path.join(vault, ".huhu", "sync");
  mkdirSync(configDir, { recursive: true });
  writeFileSync(
    path.join(configDir, "config.json"),
    JSON.stringify({
      remote: first,
      branch: "main",
      mode: "off",
      credential: retiredReference,
      credentialUser: "previous-user",
    }),
  );
  let app: ElectronApplication | undefined;
  try {
    seedPluginPreferences(vault, { safe: true, versioning: true });
    app = await launch(vault, {}, process.env["HUHU_VERSIONING_E2E_APP"] ?? root);
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const calls: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/v1/call") {
        const input = request.postDataJSON() as { capability?: string };
        if (input.capability) calls.push(input.capability);
      }
    });
    await page.evaluate(async () => {
      const ep = await window.huhuHost.engine();
      const response = await fetch(`${ep.baseUrl}/api/v1/call`, {
        method: "POST",
        headers: { authorization: `Bearer ${ep.host.token}`, "content-type": "application/json" },
        body: JSON.stringify({
          capability: "plugins.setEnabled",
          input: { id: "safe", enabled: false },
          requestId: crypto.randomUUID(),
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      if (!(await response.json()).ok) throw new Error("Synthetic Vault could not disable Safe");
    });
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-versioning").click();
    const panel = page.getByTestId("sync-auth-panel");
    const remote = page.getByTestId("sync-remote");
    const state = panel.getByTestId("sync-auth-state");
    await expect(remote).toHaveValue(first);
    await expect(state).toHaveText("请在此重新配置该 Git 远端的认证");
    await expect(page.getByTestId("sync-credential")).toHaveCount(0);
    await panel.getByLabel("用户名").fill("new-fixture-user");
    const token = panel.getByLabel("密码或令牌");
    await expect(token).toHaveAttribute("type", "password");
    await token.fill(secret);
    await panel.getByRole("button", { name: "保存认证" }).click();
    await expect(state).toHaveText("认证已配置");
    await expect(token).toHaveValue("");
    await expect(panel.getByLabel("用户名")).toHaveValue("");
    await remote.fill(second);
    await expect(panel).toHaveCount(0);
    const combinedAuth = page.getByTestId("sync-auth-with-remote");
    await expect(combinedAuth).toBeVisible();
    await expect(combinedAuth.getByLabel("用户名")).toHaveValue("");
    await expect(combinedAuth.getByLabel("密码或令牌")).toHaveValue("");
    await page.getByTestId("sync-save").click();
    await expect(state).toHaveText("请在此重新配置该 Git 远端的认证");
    const cfg = readFileSync(path.join(configDir, "config.json"), "utf8");
    const stored = JSON.parse(cfg);
    expect(stored).toMatchObject({ remote: second, branch: "main" });
    expect(stored).not.toHaveProperty("mode");
    await expect(page.getByTestId("sync-mode-off")).toBeChecked();
    expect(
      [secret, retiredReference, "previous-user", "new-fixture-user"].some((material) => cfg.includes(material)),
    ).toBe(false);
    expect(calls).not.toContain("safe.items.list");
    await remote.fill(first);
    await page.getByTestId("sync-save").click();
    await expect(state).toHaveText("认证已配置");
    const clearAuth = panel.getByRole("button", { name: "清除认证", exact: true });
    await clearAuth.click();
    const confirmClear = page.getByRole("dialog", { name: "清除认证？", exact: true });
    const cancel = confirmClear.getByRole("button", { name: "取消", exact: true });
    await expect(cancel).toBeFocused();
    await cancel.click();
    await expect(confirmClear).toBeHidden();
    await expect(state).toHaveText("认证已配置");
    await clearAuth.click();
    await confirmClear.getByRole("button", { name: "清除认证", exact: true }).click();
    await expect(confirmClear).toBeHidden();
    await expect(state).toHaveText("尚未配置认证");
    await remote.fill(second);
    await combinedAuth.getByLabel("用户名").fill("second-fixture-user");
    const secondToken = crypto.randomUUID();
    await combinedAuth.getByLabel("密码或令牌").fill(secondToken);
    await page.getByTestId("sync-save").click();
    await expect(page.getByTestId("sync-message")).toHaveText("已保存，认证已保存");
    await expect(remote).toHaveValue(second);
    await expect(state).toHaveText("认证已配置");
    await expect(panel.getByLabel("密码或令牌")).toHaveValue("");
    const configured = readFileSync(path.join(configDir, "config.json"), "utf8");
    expect(JSON.parse(configured)).toMatchObject({ remote: second, branch: "main" });
    expect(configured).not.toContain(secondToken);
    expect(configured).not.toContain("second-fixture-user");
  } finally {
    await app?.close();
    rmTree(vault);
  }
});

test("设置：当前 Vault 改名与描述（写入 vault.json）、快捷键表、关于页的版本与开源声明", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "设置" }).first().click();

    await page.getByTestId("settings-nav-vault").click();
    // 显示的是打开时的路径；macOS 的临时目录 /var 是 /private/var 的符号链接，两种写法都算对
    await expect.poll(() => page.getByTestId("svault-root").inputValue()).toEqual(expect.stringMatching(/./));
    expect([realpathSync(vault), path.resolve(vault)]).toContain(await page.getByTestId("svault-root").inputValue());
    await page.getByTestId("svault-name").fill("我的第二大脑");
    await page.getByTestId("svault-description").fill("工作与学习");
    await page.getByTestId("svault-save").click();
    await expect(page.getByTestId("svault-note")).toHaveText("已保存");
    expect(JSON.parse(readFileSync(path.join(vault, ".huhu/vault.json"), "utf8"))).toMatchObject({
      name: "我的第二大脑",
      description: "工作与学习",
    });
    await expect(page.getByTestId("svault-counts")).toContainText("Markdown 笔记");
    await page.getByTestId("svault-name").fill("   ");
    await expect(page.getByTestId("svault-save")).toBeDisabled(); // 空名称不能保存
    await expect(page.getByTestId("svault-id")).toHaveText(/^vault-[0-9a-z]+$/);

    await page.getByTestId("settings-nav-shortcuts").click();
    await expect(page.getByTestId("shortcut-row")).toHaveCount(6);
    await expect(page.getByTestId("settings-shortcuts")).toContainText("命令面板");

    await page.getByTestId("settings-nav-about").click();
    await expect(page.getByTestId("about-version")).toHaveText(`HUHU ${APP_VERSION}`);
    await expect(page.getByTestId("about-electron")).toHaveText(/^\d+\.\d+\.\d+/);
    await expect(page.getByTestId("about-node")).toHaveText(/^\d+\.\d+\.\d+/);
    const notices = page.getByTestId("about-notices").getByRole("button");
    await notices.press("Enter");
    await expect(notices).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("about-notices")).toContainText("Herdr Core");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("重新打开 Vault 时覆盖自带技能，保留相同文件和自定义内容", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const skills = path.join(vault, ".agents/skills");
  const official = path.join(skills, "huhu-guide/SKILL.md");
  const example = path.join(skills, "huhu-dev/assets/meeting-notes/main.mjs");
  const custom = path.join(skills, "custom/SKILL.md");
  const extra = path.join(skills, "huhu-guide/custom.md");
  let app: ElectronApplication | undefined;
  try {
    app = await launch(vault);
    await expect.poll(() => existsSync(example) && existsSync(official)).toBe(true);
    const original = readFileSync(official);
    await app.close();
    app = undefined;
    writeFileSync(official, "本地修改");
    utimesSync(example, 1, 1);
    const unchanged = statSync(example).mtimeMs;
    mkdirSync(path.dirname(custom), { recursive: true });
    writeFileSync(custom, "自定义技能");
    writeFileSync(extra, "额外文件");
    app = await launch(vault);
    await expect((await app.firstWindow()).getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    expect(readFileSync(official)).toEqual(original);
    expect(statSync(example).mtimeMs).toBe(unchanged);
    expect(readFileSync(custom, "utf8")).toBe("自定义技能");
    expect(readFileSync(extra, "utf8")).toBe("额外文件");
  } finally {
    await app?.close();
    rmTree(vault);
  }
});

test("设置：数据与存储——重建索引、导出数据包（结果带 SHA-256）、导入到空目录；非法路径给出明确错误", async () => {
  const { createHash } = await import("node:crypto");
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const out = mkdtempSync(path.join(tmpdir(), "huhu-e2e-out-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await newNote(page, "备份内容");
    await expect(treeItem(page, "备份内容.md")).toBeVisible();
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-data").click();
    // 文件结构（默认分区）：受管文件列表与只读预览，可按领域筛选与搜索
    const entry = page.getByTestId("storage-file").filter({ hasText: "备份内容.md" });
    await expect(entry).toBeVisible();
    await expect(entry.locator("strong")).toHaveCSS("overflow-wrap", "anywhere");
    await expect(entry.locator("small")).toHaveCSS("white-space", "normal");
    const ownership = page.getByTestId("settings-storage").locator(".shell-storage-ownership");
    await expect(ownership).toHaveCSS("display", "flex");
    await expect(ownership.locator("p").first()).toHaveCSS("margin-top", "5px");
    await expect(page.getByTestId("storage-file").filter({ hasText: "vault.json" })).toBeVisible(); // .huhu 下的配置
    await page.getByTestId("storage-domain").selectOption("config");
    await expect(page.getByTestId("storage-file").filter({ hasText: "备份内容.md" })).toHaveCount(0);
    await page.getByTestId("storage-domain").selectOption("notes");
    await page.getByTestId("storage-file").filter({ hasText: "备份内容.md" }).click();
    await expect(page.getByTestId("storage-preview")).toContainText("备份内容");
    await page.getByRole("tab", { name: "存储规则" }).click();
    await expect(page.getByTestId("storage-rules")).toContainText("恢复文件");
    await page.getByRole("tab", { name: "索引与恢复" }).click();
    await expect(page.getByTestId("storage-counts")).toContainText("篇笔记已建立索引");

    await page.getByTestId("storage-reindex").click();
    await expect(page.getByTestId("storage-reindex-msg")).toHaveText("索引已重建", { timeout: 20_000 });
    const clearIndex = page.getByTestId("storage-index-clear");
    const counts = page.getByTestId("storage-counts");
    const indexed = await counts.innerText();
    await clearIndex.click();
    const confirmClear = page.getByRole("dialog", { name: "清除搜索索引？", exact: true });
    const cancelClear = confirmClear.getByRole("button", { name: "取消", exact: true });
    await expect(cancelClear).toBeFocused();
    await cancelClear.click();
    await expect(confirmClear).toBeHidden();
    await expect(counts).toHaveText(indexed);
    await clearIndex.click();
    await confirmClear.getByRole("button", { name: "确认清除", exact: true }).click();
    await expect(confirmClear).toBeHidden();
    await expect(page.getByTestId("storage-reindex-msg")).toContainText("已清除搜索索引");
    await page.getByTestId("storage-reindex").click();
    await expect(page.getByTestId("storage-reindex-msg")).toHaveText("索引已重建", { timeout: 20_000 });

    const zip = path.join(out, "备份.zip");
    await page.getByRole("tab", { name: "导出与迁移" }).click();
    await app.evaluate(({ dialog }) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: "相对路径.zip" });
    });
    await page.getByTestId("storage-export").click();
    await expect(page.getByTestId("storage-export-msg")).toContainText("绝对路径");
    await app.evaluate(({ dialog }, destination) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: destination });
    }, zip);
    await page.getByTestId("storage-export").click();
    await expect(page.getByTestId("storage-export-result")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("export-path")).toHaveText(zip);
    expect(await page.getByTestId("export-sha").textContent()).toBe(
      createHash("sha256").update(readFileSync(zip)).digest("hex"),
    );

    const target = path.join(out, "导入后");
    await page.getByTestId("storage-import-zip").fill(zip);
    await page.getByTestId("storage-import-target").fill(target);
    await page.getByTestId("storage-import").click();
    await expect(page.getByTestId("storage-import-result")).toContainText("已导入", { timeout: 20_000 });
    expect(existsSync(path.join(target, ".huhu/vault.json"))).toBe(true);
    expect(readFileSync(path.join(target, "备份内容.md"), "utf8")).toBe(
      readFileSync(path.join(vault, "备份内容.md"), "utf8"),
    );
    await page.getByTestId("storage-import").click(); // 目标不再为空
    await expect(page.getByTestId("storage-import-msg")).toBeVisible({ timeout: 10_000 });
  } finally {
    await app.close();
    rmTree(vault);
    rmTree(out);
  }
});

test("网关·命令行：开发运行时说明没有打包好的启动脚本，不提供安装；速查表可见", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "网关" }).first().click();
    await page.getByRole("tab", { name: "CLI" }).click();
    const cli = page.getByTestId("cli-section");
    await expect(cli).toBeVisible();
    await expect(cli.getByTestId("cli-state")).toHaveText(/未安装/);
    await expect(cli.getByTestId("cli-unsupported")).toContainText("开发运行");
    await expect(cli.getByTestId("cli-install")).toHaveCount(0);
    await expect(cli).toContainText("huhu call vault.info");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("设置：编辑器页的开关真正生效（关闭自动保存 → 只在点“保存”时写入；行号、字号、宽度）；外观的导航宽度与紧凑密度", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByLabel("导航栏宽度", { exact: true }).fill("280");
    await expect(page.locator("html")).toHaveCSS("--sidebar-w", "280px");
    const compact = page.getByRole("tab", { name: "紧凑", exact: true });
    await compact.click();
    await expect(compact).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("html")).toHaveAttribute("data-density", "compact");

    await page.getByTestId("settings-nav-editor").click();
    await page.getByRole("switch", { name: "自动保存" }).click();
    await expect(page.getByRole("switch", { name: "自动保存" })).not.toBeChecked();
    await expect(page.getByRole("switch", { name: "显示行号" })).toBeChecked(); // 默认显示行号（US-KN-03）
    await page.getByLabel("正文字号").fill("20");
    await page.getByLabel("正文宽度").selectOption("680");
    await expect
      .poll(() => JSON.parse(readFileSync(path.join(vault, ".huhu/settings.json"), "utf8")).editor)
      .toMatchObject({ autosave: false, lineNumbers: true, fontSize: 20, readableWidth: "680" });

    await page.getByRole("button", { name: "知识库" }).first().click();
    await newNote(page, "手动保存");
    await expect(treeItem(page, "手动保存.md")).toBeVisible();
    const editor = page.getByTestId("markdown-editor");
    // 编辑设置：字号与可读宽度落到 OK 编辑器的容器上（行号只属于源码视图，见 S3 的设置对等清单）
    await expect(editor.locator(".tiptap-editor")).toHaveCSS("--content-max-width", "680px");
    await expect(editor.locator(".ProseMirror")).toHaveCSS("font-size", "20px");
    await editor.locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type("手动保存的正文");
    await page.waitForTimeout(2500); // 远超 800ms 的自动保存间隔
    expect(readFileSync(path.join(vault, "手动保存.md"), "utf8")).not.toContain("手动保存的正文");
    await page.getByTestId("note-save").click();
    await expect.poll(() => readFileSync(path.join(vault, "手动保存.md"), "utf8")).toContain("手动保存的正文");
    const state = page.getByTestId("save-state");
    await expect(state).toHaveText("已保存");
    // Mod+S 立即保存（快捷键登记表里的“立即保存当前笔记”）：手动保存模式下按键后落盘
    await editor.locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type("，快捷键保存");
    await page.waitForTimeout(1500);
    expect(readFileSync(path.join(vault, "手动保存.md"), "utf8")).not.toContain("快捷键保存");
    await page.keyboard.press("ControlOrMeta+s");
    await expect.poll(() => readFileSync(path.join(vault, "手动保存.md"), "utf8")).toContain("快捷键保存");
    await expect(state).toHaveText("已保存");

    // 没点保存就离开：手动保存模式不改动文件，编辑留作草稿，回来时可恢复
    await page.keyboard.type("，离开前的补充");
    await page.waitForTimeout(1500);
    expect(readFileSync(path.join(vault, "手动保存.md"), "utf8")).not.toContain("离开前的补充");
    await newNote(page, "另一篇");
    await expect(treeItem(page, "另一篇.md")).toBeVisible();
    await treeItem(page, "手动保存.md").click();
    await expect(page.getByTestId("note-draft-restore")).toBeVisible({ timeout: 10_000 });
    expect(readFileSync(path.join(vault, "手动保存.md"), "utf8")).not.toContain("离开前的补充");
    await page.getByTestId("note-draft-restore").click();
    await expect(page.getByTestId("markdown-editor")).toContainText("离开前的补充");

    // 重新打开自动保存后恢复原行为
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-editor").click();
    await page.getByRole("switch", { name: "自动保存" }).click();
    await expect(page.getByRole("switch", { name: "自动保存" })).toBeChecked();
    await page.getByRole("button", { name: "知识库" }).first().click();
    await expect(page.getByTestId("note-save")).toHaveCount(0);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("知识库：关闭自动保存后，未保存的编辑在“重命名”和“移到回收站”之前先落盘，不丢内容", async () => {
  const EDIT = "未保存的编辑XYZ";
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  const systemTrash = path.join(vault, ".huhu", "system-trash-fixture");
  const trashed = (name: string) => {
    const file = path.join(systemTrash, name);
    return existsSync(file) ? readFileSync(file, "utf8") : "";
  };
  try {
    await stubSystemTrash(app, systemTrash);
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-editor").click();
    await page.getByRole("switch", { name: "自动保存" }).click();
    await expect(page.getByRole("switch", { name: "自动保存" })).not.toBeChecked();
    await page.getByRole("button", { name: "知识库" }).first().click();
    const edit = async (title: string) => {
      await newNote(page, title);
      await treeItem(page, `${title}.md`).click();
      await page.getByTestId("markdown-editor").locator(".ProseMirror").click();
      await page.keyboard.press("ControlOrMeta+End");
      await page.keyboard.type(EDIT);
      await expect(page.getByTestId("note-save")).toBeEnabled();
      await page.waitForTimeout(1500);
      expect(readFileSync(path.join(vault, `${title}.md`), "utf8")).not.toContain(EDIT);
    };
    await edit("改名前");
    await renameCurrentNote(page, "改名后");
    await expect.poll(() => existsSync(path.join(vault, "改名后.md"))).toBe(true);
    await expect.poll(() => readFileSync(path.join(vault, "改名后.md"), "utf8")).toContain(EDIT);
    expect(existsSync(path.join(vault, "改名前.md"))).toBe(false);

    await edit("回收站前");
    await trashCurrentNote(page);
    await expect(page.getByTestId("notes-delete-dialog")).toBeHidden();
    await expect.poll(() => trashed("回收站前.md")).toContain(EDIT);
    expect(existsSync(path.join(vault, "回收站前.md"))).toBe(false);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("知识库：输入后立刻切换到另一篇，磁盘内容包含最后一个字符（会话销毁时落盘，不等 800 ms 自动保存）", async () => {
  const LAST = "最后一个字Ω";
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await newNote(page, "甲");
    await newNote(page, "乙");
    await treeItem(page, "甲.md").click();
    await page.getByTestId("markdown-editor").locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type(LAST);
    await treeItem(page, "乙.md").click(); // 立刻离开：远小于自动保存间隔
    await expect.poll(() => readFileSync(path.join(vault, "甲.md"), "utf8")).toContain(LAST);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("首页：专注计时到点（ACC-WB-06）、习惯勾选持久化、自定义隐藏卡片；停用任务插件后任务卡片隐藏", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  let app = await launch(vault);
  try {
    let page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const { plan } = await call<{ plan: { planId: string; revision: string } }>(page, "home.focus.update", {
      action: "start",
    });
    const intentId = crypto.randomUUID();
    const scheduledFor = new Date(Date.now() + 3_000).toISOString();
    expect(
      await call(page, "automations.plans.update", {
        planId: plan.planId,
        expectedRevision: plan.revision,
        intentId,
        patch: { "trigger.at": scheduledFor },
      }),
    ).toMatchObject({ outcome: "completed", plan: { planId: plan.planId, nextAt: scheduledFor } });
    // 正常退出会暂停运行中的专注，先验证 Engine 到点结算。
    await expect(page.getByTestId("focus-completed")).toHaveText("今日完成 1 次", { timeout: 15_000 });
    await expect(page.getByTestId("focus-time")).toHaveText("25:00");
    await expect(page.getByTestId("focus-start")).toBeVisible();
    // 到点提醒会常驻右下角。确认这条提醒后，通知中心仍应保留记录。
    const focusToast = page
      .locator('[data-sonner-toast][data-type="info"]')
      .filter({ has: page.getByText("专注完成", { exact: true }) });
    await expect(focusToast).toBeVisible();
    await focusToast.getByRole("button", { name: "知道了", exact: true }).click();
    await expect(focusToast).toHaveCount(0);
    await page.getByTestId("bell").click();
    await expect(page.getByTestId("notification-panel")).toContainText("专注完成");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("notification-panel")).toBeHidden();

    // 开始后暂停：显示不再走，状态持久化
    await page.getByTestId("focus-start").click();
    await expect(page.getByTestId("focus-pause")).toBeVisible();
    await page.getByTestId("focus-pause").click();
    await expect(page.getByTestId("focus-start")).toBeVisible();
    await expect
      .poll(() => JSON.parse(readFileSync(path.join(vault, ".huhu/home/focus.json"), "utf8")).running)
      .toBe(false);

    // 习惯：添加、勾选，重启后保持
    await page.getByTestId("home-customize").click();
    await page.getByRole("button", { name: "添加卡片", exact: true }).click();
    await page.getByRole("button", { name: "添加 习惯", exact: true }).click();
    await page.getByTestId("home-dashboard-save").click();
    await page.getByLabel("新习惯").fill("喝水");
    await page.getByRole("button", { name: "添加", exact: true }).click();
    await expect(page.getByTestId("habit-row")).toHaveCount(1);
    const card = page.getByTestId("card-habits");
    await expect(card.locator(".shell-habit-row")).toHaveCSS("display", "flex");
    const heading = card.locator(".shell-card-head");
    await expect(heading).toHaveCSS("flex-wrap", "wrap");
    await expect(heading.locator("h2")).toHaveCSS("overflow-wrap", "anywhere");
    await expect(heading.locator(".hu-badge-success")).toBeVisible();
    await page.getByLabel("喝水", { exact: true }).click();
    await expect(page.getByLabel("喝水", { exact: true })).toBeChecked();
    await app.close();
    app = await launch(vault);
    page = await app.firstWindow();
    await expect(page.getByTestId("habit-row")).toHaveCount(1, { timeout: 20_000 });
    await expect(page.getByLabel("喝水", { exact: true })).toBeChecked();
    await expect(page.getByTestId("focus-completed")).toHaveText("今日完成 1 次");

    // 自定义：隐藏专注卡片，重启后仍隐藏
    await page.getByTestId("home-customize").click();
    await page.locator('[data-instance-id="default-focus"]').getByRole("checkbox", { name: "隐藏" }).click();
    await expect(page.getByTestId("card-focus")).toHaveCount(0);
    await page.getByTestId("home-dashboard-save").click();
    await expect(page.getByTestId("home-dashboard").getByRole("status")).toContainText("布局已保存");
    expect(JSON.parse(readFileSync(path.join(vault, ".huhu/home/widgets.json"), "utf8")).instances).toContainEqual(
      expect.objectContaining({ instanceId: "default-focus", hidden: true }),
    );

    // ACC-WB-08：停用任务插件，任务卡片隐藏
    await expect(page.getByTestId("card-open")).toBeVisible();
    const taskCard = page.getByTestId("card-tasks");
    await expect(taskCard).toBeVisible();
    await page.getByRole("button", { name: "插件中心" }).first().click();
    await page.locator('[data-plugin="tasks"]').click();
    await page.getByRole("switch", { name: "在此资料库启用" }).click();
    await page.getByRole("button", { name: "工作台" }).first().click();
    await expect(page.getByTestId("card-open")).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByTestId("card-today")).toHaveCount(0);
    await expect(page.getByTestId("card-open-status").filter({ hasText: "已停用" })).toBeVisible();
    await expect(taskCard).toHaveCount(0);
  } finally {
    await app.close().catch(() => undefined);
    rmTree(vault);
  }
});

test("设置：时区改变后页面显示该时区的当前日期，非法时区被拒绝且不写入", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-date-time").click();
    await expect(call(page, "settings.update", { patch: { dateTime: { zone: "Nowhere/Land" } } })).rejects.toThrow(
      "IANA",
    );
    await page.getByTestId("settings-zone").selectOption("Pacific/Kiritimati");
    await expect
      .poll(
        () => {
          try {
            return JSON.parse(readFileSync(path.join(vault, ".huhu/settings.json"), "utf8")).dateTime.zone;
          } catch {
            return null;
          }
        },
        { timeout: 20_000 },
      )
      .toBe("Pacific/Kiritimati"); // 文件尚未写出时读取会 ENOENT：视为“还没有”，继续等
    const expected = new Intl.DateTimeFormat("zh-CN", { timeZone: "Pacific/Kiritimati", dateStyle: "full" }).format(
      new Date(),
    );
    await expect(page.getByTestId("settings-zone-now")).toContainText(expected);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("文件历史：保存后立即切出 Vault 或关闭，重开只记录一次末次修订", async () => {
  test.setTimeout(90_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-history-lifecycle-"));
  let app: ElectronApplication | undefined;
  try {
    seedPluginPreferences(vault, { versioning: true });
    app = await launch(vault);
    let page = await app.firstWindow();
    await engineReady(page);
    const { path: note } = await call<{ path: string }>(page, "notes.create", { name: "末次修订" });
    const save = async (text: string) => {
      const { version } = await call<{ version: string }>(page, "notes.read", { path: note });
      await call(page, "notes.save", { path: note, text, expectedVersion: version });
    };
    const history = async () => {
      const entries = await call<{ id: string }[]>(page, "history.timeline", { path: note });
      return Promise.all(
        entries.map(({ id: entryId }) => call<{ text: string }>(page, "history.read", { path: note, entryId })),
      );
    };

    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-vault").click();
    await save("切出 Vault 前的正文");
    await page.getByTestId("svault-switch").click();
    await expect(page.getByTestId("vault-launch")).toBeVisible();
    await app.close();
    app = undefined;

    app = await launch(vault);
    page = await app.firstWindow();
    await engineReady(page);
    expect(await history()).toEqual([{ text: "切出 Vault 前的正文" }]);
    await save("关闭窗口前的正文");
    await app.close();
    app = undefined;

    app = await launch(vault);
    page = await app.firstWindow();
    await engineReady(page);
    expect(await history()).toEqual([{ text: "关闭窗口前的正文" }, { text: "切出 Vault 前的正文" }]);
  } finally {
    await app?.close();
    rmTree(vault);
  }
});

test("版本与同步：文件历史查看/恢复；Git 页初始化、暂存、提交", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { versioning: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    // 用 Engine 能力准备数据（界面之外的前置步骤）
    await page.evaluate(async () => {
      const ep = await window.huhuHost.engine();
      const call = async (capability: string, input: unknown) => {
        const r = await fetch(`${ep.baseUrl}/api/v1/call`, {
          method: "POST",
          headers: { authorization: `Bearer ${ep.host.token}`, "content-type": "application/json" },
          body: JSON.stringify({
            capability,
            input,
            requestId: crypto.randomUUID(),
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const j = (await r.json()) as { ok: boolean; data: any; error?: unknown }; // eslint-disable-line
        if (!j.ok) throw new Error(JSON.stringify(j.error));
        return j.data;
      };
      const n = await call("notes.create", { name: "历史笔记" });
      let v = (await call("notes.read", { path: n.path })).version;
      v = (await call("notes.save", { path: n.path, text: "# 历史笔记\n\n第一版\n", expectedVersion: v })).version;
      await call("history.checkpoint", { path: n.path, title: "第一版" });
      await call("notes.save", { path: n.path, text: "# 历史笔记\n\n第二版\n", expectedVersion: v });
      await call("history.checkpoint", { path: n.path, title: "第二版" });
    });
    await page.getByRole("button", { name: "版本历史" }).first().click();
    const entries = page.getByTestId("history-entry");
    await expect(entries.filter({ has: page.getByText("编辑", { exact: true }) })).toHaveCount(2, { timeout: 10_000 });
    await expect(entries.filter({ hasText: /· 命名版本$/ })).toHaveCount(2);
    await expect(page.getByTestId("history-content")).toContainText("第二版");
    await page.getByTestId("history-entry").filter({ hasText: "第一版" }).click();
    await expect(page.getByTestId("history-content")).toContainText("第一版");
    await page.getByRole("button", { name: "恢复到此版本" }).click();
    const restore = page.getByRole("dialog", { name: "恢复到此版本", exact: true });
    await expect(restore.getByRole("button", { name: "取消", exact: true })).toBeFocused();
    const notePath = path.join(vault, "历史笔记.md");
    expect(readFileSync(notePath, "utf8")).toContain("第二版");
    await restore.getByRole("button", { name: "确认恢复", exact: true }).click();
    await expect(restore).toBeHidden();
    await expect(page.getByText("已恢复，恢复前的内容已保存为一个版本")).toBeVisible({ timeout: 10_000 });
    await expect.poll(() => readFileSync(notePath, "utf8")).toContain("第一版");
    await expect(page.getByTestId("history-entry").filter({ hasText: "恢复前" })).toHaveCount(1);

    await page.getByRole("button", { name: "Git", exact: true }).click();
    await expect(page.getByTestId("git-not-repo")).toBeVisible();
    await page.getByRole("button", { name: "初始化 Git 仓库" }).click();
    await expect(page.getByTestId("git-page")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("git-change").filter({ hasText: "历史笔记.md" })).toBeVisible();
    await page
      .getByTestId("git-change")
      .filter({ hasText: "历史笔记.md" })
      .getByRole("button", { name: "暂存" })
      .click();
    await page.getByRole("button", { name: "暂存区", exact: true }).click();
    await expect(page.getByTestId("git-staged")).toHaveCount(1);
    await page.getByLabel("提交说明").fill("第一次提交");
    await page.getByRole("button", { name: "提交", exact: true }).click();
    const commit = page.getByRole("dialog", { name: "确认提交", exact: true });
    await expect(commit).toContainText("第一次提交");
    await expect(commit.getByRole("listitem")).toHaveText(["历史笔记.md"]);
    const [receipt] = await Promise.all([
      page.waitForResponse((response) => {
        const request = response.request();
        return (
          request.method() === "POST" &&
          new URL(request.url()).pathname === "/api/v1/call" &&
          request.postDataJSON()?.capability === "git.commit.approved"
        );
      }),
      commit.getByRole("button", { name: "确认提交", exact: true }).click(),
    ]);
    expect(await receipt.json()).toMatchObject({ ok: true });
    await expect(commit).toBeHidden();
    await expect(page.getByText("已创建提交", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "提交历史", exact: true }).click();
    await expect(
      page.getByRole("table", { name: "Git 提交历史" }).getByRole("button", { name: "第一次提交", exact: true }),
    ).toBeVisible({ timeout: 10_000 });
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("Agent 文件面板按两个 Space 开文件，并从授权仓库建立和打开 worktree", async () => {
  test.skip(!existsSync(HERDR), "需要本机 Herdr Core");
  test.setTimeout(65_000);
  const base = mkdtempSync(path.join(tmpdir(), "huhu-agent-files-"));
  const vault = path.join(base, "vault");
  const first = path.join(base, "first");
  const second = path.join(base, "second");
  const checkout = path.join(base, "checkout");
  for (const directory of [vault, first, second, checkout]) mkdirSync(directory);
  writeFileSync(path.join(first, "same.txt"), "第一 Space 的实际内容");
  writeFileSync(path.join(second, "same.txt"), "第二 Space 的实际内容");
  execFileSync("git", ["-C", first, "init", "--initial-branch=main", "-q"]);
  execFileSync("git", ["-C", first, "add", "--", "same.txt"]);
  execFileSync("git", [
    "-C",
    first,
    "-c",
    "user.name=HUHU Fixture",
    "-c",
    "user.email=huhu@example.test",
    "commit",
    "-qm",
    "file fixture",
  ]);
  let app: ElectronApplication | undefined;
  try {
    seedPluginPreferences(vault, { homecli: true });
    app = await launch(vault);
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20000 });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    const trigger = page.getByRole("button", { name: "工作区工具", exact: true });
    const files = page.getByRole("complementary", { name: "工作区文件", exact: true });
    const verify = async (directory: string, contents: string) => {
      await expect(files.getByText(realpathSync(directory), { exact: true })).toBeVisible();
      const file = files.getByRole("treeitem", { name: "same.txt", exact: true });
      await file.click();
      const selected = files.getByRole("region", { name: "所选文件" });
      await expect(selected.getByRole("heading", { name: "same.txt", exact: true })).toBeVisible();
      await expect(selected.locator("pre")).toHaveText(contents);
      await page.keyboard.press("Escape");
      await expect(selected).toBeHidden();
      await expect(files).toBeVisible();
      await expect(file).toHaveAttribute("aria-selected", "true");
      await expect(file).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(files).toBeHidden();
      await expect(trigger).toBeFocused();
    };
    const primarySpace = await createLocalSpace(page, "第一仓库", first);
    await openWorkspaceTool(page, "文件");
    await verify(first, "第一 Space 的实际内容");
    await createLocalSpace(page, "第二目录", second);
    await openWorkspaceTool(page, "文件");
    await verify(second, "第二 Space 的实际内容");

    const newWorktree = files.getByRole("button", { name: "新建 Git 工作树", exact: true });
    await primarySpace.click();
    await openWorkspaceTool(page, "文件");
    await newWorktree.click();
    const worktrees = files.getByRole("region", { name: "Git 工作树", exact: true });
    await expect(worktrees).toContainText(realpathSync(first));
    await stubPick(app, checkout);
    await worktrees.getByRole("button", { name: "选择空目录" }).click();
    await worktrees.getByLabel("新分支").fill("review-fixture");
    await worktrees.getByRole("button", { name: "建立 worktree" }).click();
    await expect(worktrees).toBeHidden();
    expect(execFileSync("git", ["-C", first, "worktree", "list", "--porcelain"], { encoding: "utf8" })).toContain(
      "branch refs/heads/review-fixture",
    );
    await expect(primarySpace).toHaveAttribute("aria-pressed", "true");
    await verify(checkout, "第一 Space 的实际内容");

    await primarySpace.click();
    await openWorkspaceTool(page, "文件");
    await newWorktree.click();
    const linked = worktrees
      .locator(".homecli-tools-worktree")
      .filter({ has: page.getByText(realpathSync(checkout), { exact: true }) });
    await linked.getByRole("button", { name: "打开工作树", exact: true }).click();
    await expect(primarySpace).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("homecli-space-item").filter({ hasText: "review-fixture" })).toHaveCount(0);
    await verify(checkout, "第一 Space 的实际内容");
  } finally {
    await closeHomecliFixture(vault, app, base);
  }
});

test("homecli 递归分栏在两个 Space 隔离，关闭分栏后重开保留剩余终端和比例", async () => {
  test.skip(!existsSync(HERDR), "需要 Herdr Core：请设置 HUHU_HOMECLI_HC_BIN 指向宿主 HC");
  test.setTimeout(120_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const outside = mkdtempSync(path.join(tmpdir(), "huhu-space-"));
  seedPluginPreferences(vault, { homecli: true });
  let app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.setViewportSize({ width: 1600, height: 1050 });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    const spaces = page.getByTestId("homecli-space-item");
    const panes = page.getByTestId("workspace-pane");
    const start = async (button: ReturnType<Page["getByTestId"]>, count: number) => {
      await button.click();
      await page.getByTestId("launch-shell").click();
      await expect(page.getByTestId("terminal-view")).toHaveCount(count, { timeout: 20_000 });
      await expect(page.getByRole("dialog", { name: "新建会话", exact: true })).toHaveCount(0);
    };
    // 向上、向左分栏收在该分栏的「分栏更多操作」菜单里（菜单经 Portal 渲染在页面层）。
    const startFromMenu = async (pane: ReturnType<Page["getByTestId"]>, direction: "up" | "left", count: number) => {
      await pane.getByRole("button", { name: "分栏更多操作" }).click();
      await start(page.getByTestId(`workspace-split-${direction}`), count);
    };
    // 空 Space 不预建空分栏：第一个终端从页头的「新建会话」创建。
    const newTerminal = page.getByRole("button", { name: "新建会话", exact: true });
    await start(newTerminal, 1);
    const firstId = (await panes.first().getAttribute("data-pane-id"))!;
    const first = page.locator(`[data-pane-id="${firstId}"]`);
    await expect(first.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 15_000 });
    const attached = await first.getByTestId("terminal-view").elementHandle();
    await start(page.getByTestId("homecli-workspace-tabstrip").getByTestId("workspace-split-right"), 2);
    const secondId = (await panes.nth(1).getAttribute("data-pane-id"))!;
    const second = page.locator(`[data-pane-id="${secondId}"]`);
    const primaryDivider = page.getByRole("separator", { name: "左右分栏宽度" }).first();
    await expect(primaryDivider).toHaveAttribute("aria-valuenow", "50");
    await primaryDivider.focus();
    await expect(primaryDivider).toBeFocused();
    await page.keyboard.press("Shift+ArrowRight");
    await expect(primaryDivider).toHaveAttribute("aria-valuenow", "60");
    await expect(primaryDivider).toHaveAttribute("data-saved-ratio", "60");
    await expect(primaryDivider).toHaveAttribute("aria-disabled", "false");
    await primaryDivider.hover();
    const handle = await primaryDivider.boundingBox();
    expect(handle).toBeTruthy();
    await page.mouse.down();
    await page.mouse.move(handle!.x + handle!.width / 2 - 45, handle!.y + handle!.height / 2);
    await expect(primaryDivider).not.toHaveAttribute("aria-valuenow", "60");
    await expect(primaryDivider).toHaveAttribute("data-saved-ratio", "60");
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(primaryDivider).toHaveAttribute("aria-valuenow", "60");

    const output = async (pane: ReturnType<Page["locator"]>, expression: string, expected: string) => {
      await expect(pane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 15_000 });
      if (process.platform === "win32")
        await expect(pane.locator(".xterm-rows")).toContainText(/PS .*?>/u, { timeout: 20_000 });
      await pane.locator(".xterm-helper-textarea").focus();
      await page.keyboard.type(expression);
      await page.keyboard.press("Enter");
      await expect(pane.locator(".xterm-rows")).toContainText(expected, { timeout: 15_000 });
    };
    await output(first, 'echo "LEFT-$((1+1))"', "LEFT-2");
    await second.getByRole("button", { name: "放大分栏" }).click();
    await expect(first).toBeHidden();
    await output(second, 'echo "RIGHT-$((2+2))"', "RIGHT-4");
    await second.getByRole("button", { name: "还原分栏" }).click();
    await expect(first).toBeVisible();
    await expect(first.locator(".xterm-rows")).not.toContainText("RIGHT-4");

    await startFromMenu(first, "up", 3);
    await start(second.getByTestId("workspace-split-down"), 4);
    await startFromMenu(panes.last(), "left", 5);
    await start(panes.first().getByTestId("workspace-split-down"), 6);
    expect(await attached?.evaluate((element) => element.isConnected)).toBe(true);
    const idsBefore = await panes.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-pane-id")),
    );
    await expect(panes).toHaveCount(6);
    expect(new Set(idsBefore).size).toBe(6);

    await createLocalSpace(page, "分栏的另一工作区", outside);
    await expect(page.getByTestId("terminal-view")).toHaveCount(0);
    await start(newTerminal, 1);
    await spaces.filter({ hasNotText: "分栏的另一工作区" }).click();
    await expect(panes).toHaveCount(6);
    expect(
      await panes.evaluateAll((elements) => elements.map((element) => element.getAttribute("data-pane-id"))),
    ).toEqual(idsBefore);

    await expect(first.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 15_000 });
    await first.locator(".xterm-helper-textarea").focus();
    await expect(first).toHaveAttribute("data-active", "true");
    const closePane = first.getByTestId("workspace-pane-close");
    await expect(closePane).toBeEnabled();
    const [closeReceipt] = await Promise.all([
      page.waitForResponse((response) => {
        const request = response.request();
        if (new URL(response.url()).pathname !== "/api/v1/call" || request.method() !== "POST") return false;
        const body = request.postDataJSON();
        return body?.capability === "homecli.layout.local.close" && body.input?.selection?.leaf === firstId;
      }),
      closePane.click(),
    ]);
    expect(await closeReceipt.json()).toMatchObject({ ok: true, data: { results: [{ state: "ended" }] } });
    await expect(panes).toHaveCount(5);
    await expect(page.getByTestId("workspace-tab")).toHaveCount(1);

    await app.close();
    app = await launch(vault);
    const reopened = await app.firstWindow();
    await expect(reopened.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await reopened.setViewportSize({ width: 1600, height: 1050 });
    await reopened.getByRole("button", { name: "HomeCLI" }).first().click();
    await reopened.getByTestId("homecli-space-item").filter({ hasNotText: "分栏的另一工作区" }).click();
    await expect(reopened.getByTestId("workspace-pane")).toHaveCount(5);
    expect(
      await reopened
        .getByTestId("workspace-pane")
        .evaluateAll((elements) => elements.map((element) => element.getAttribute("data-pane-id"))),
    ).toEqual(idsBefore.filter((id) => id !== firstId));
    const restoredDivider = reopened.getByRole("separator", { name: "左右分栏宽度" }).first();
    await expect(restoredDivider).toHaveAttribute("data-saved-ratio", "60");
    const max = Number(await restoredDivider.getAttribute("aria-valuemax"));
    await expect(restoredDivider).toHaveAttribute("aria-valuenow", String(Math.min(60, max)));
    await reopened.getByTestId("homecli-space-item").filter({ hasText: "分栏的另一工作区" }).click();
    await expect(reopened.getByTestId("workspace-pane")).toHaveCount(1);
  } finally {
    await app.close();
    await stopVaultCore(vault);
    rmTree(vault);
    rmTree(outside);
  }
});

test("homecli 跨标签移动分栏与重排标签保留实际终端", async () => {
  test.skip(!existsSync(HERDR), "需要 Herdr Core：请设置 HUHU_HOMECLI_HC_BIN 指向宿主 HC");
  test.setTimeout(120_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { homecli: true });
  let app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.setViewportSize({ width: 1560, height: 900 });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    const panes = page.getByTestId("workspace-pane");
    const workspaceTabs = (target: Page) => target.getByTestId("homecli-workspace-tabstrip").getByRole("tab");
    const tabs = workspaceTabs(page);
    const shell = async (trigger: ReturnType<Page["getByTestId"]>) => {
      await trigger.click();
      const launchDialog = page.getByRole("dialog", { name: "新建会话", exact: true });
      await launchDialog.getByRole("radio", { name: "Shell", exact: true }).check();
      await launchDialog.getByTestId("launch-shell").click();
    };
    await shell(page.getByRole("button", { name: "新建会话", exact: true })); // 空 Space 没有预建分栏
    await expect(panes.first().getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 20_000 });
    const sourceId = (await panes.first().getAttribute("data-pane-id"))!;
    const source = page.locator(`[data-pane-id="${sourceId}"]`);
    await shell(page.getByTestId("homecli-workspace-tabstrip").getByTestId("workspace-split-right"));
    await expect(panes).toHaveCount(2);
    await shell(page.getByRole("button", { name: "新建会话", exact: true }));
    await expect(tabs).toHaveCount(2);
    const order = await tabs.evaluateAll((items) => items.map((item) => item.getAttribute("data-strip-tab")));
    const other = page.locator(`[data-strip-tab="${order[1]}"]`);
    await tabs.first().click();
    await expect(source.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 20_000 });
    const terminal = await source.getByTestId("terminal-view").elementHandle();
    const sessionId = await source.getAttribute("data-session-id");
    await source.getByRole("button", { name: "分栏更多操作" }).click();
    await page.getByTestId("workspace-pane-move").click();
    await other.click();
    await expect(source).toBeHidden();
    const targetId = await panes.first().getAttribute("data-pane-id");
    await page.getByTestId("homecli-workspace-tabstrip").getByRole("button", { name: "分栏更多操作" }).click();
    const moveLeft = page
      .getByRole("menu", { name: "分栏更多操作" })
      .getByRole("menuitem", { name: "向左移动", exact: true });
    await moveLeft.focus();
    await page.keyboard.press("Enter");
    await expect(source).toBeVisible();
    expect(await terminal?.evaluate((element) => element.isConnected)).toBe(true);
    await expect(source).toHaveAttribute("data-session-id", sessionId!);
    expect(await panes.evaluateAll((items) => items.map((item) => item.getAttribute("data-pane-id")))).toEqual([
      sourceId,
      targetId,
    ]);
    await expect(page.getByTestId("workspace-tab")).toHaveCount(2);
    await other.click({ button: "right" });
    await page.getByRole("menuitem", { name: "左移标签" }).click();
    await expect(tabs.first()).toHaveAttribute("data-strip-tab", order[1]!);
    await app.close();

    app = await launch(vault);
    const reopened = await app.firstWindow();
    await expect(reopened.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await reopened.getByRole("button", { name: "HomeCLI" }).first().click();
    await expect(workspaceTabs(reopened).first()).toHaveAttribute("data-strip-tab", order[1]!);
    await expect(reopened.locator(`[data-pane-id="${sourceId}"]`)).toHaveAttribute("data-session-id", sessionId!);
  } finally {
    await app.close();
    await stopVaultCore(vault);
    rmTree(vault);
  }
});

test("homecli 关窗等待终止并关闭的回执，重开后保持空布局", async () => {
  test.skip(!existsSync(HERDR), "需要 Herdr Core：请设置 HUHU_HOMECLI_HC_BIN 指向宿主 HC");
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  let app: ElectronApplication | undefined;
  const kept = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  try {
    seedPluginPreferences(vault, { homecli: true });
    app = await launch(vault);
    let page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.route("**/api/v1/call", async (route) => {
      const body = route.request().postDataJSON() as { capability?: string; input?: unknown } | null;
      if (body?.capability !== "homecli.layout.local.close") return route.continue();
      expect(body.input).toMatchObject({
        selection: { kind: "tabs", ids: [expect.any(String)] },
        confirmation: expect.any(String),
      });
      const result = await route.fetch();
      expect(await result.json()).toMatchObject({
        ok: true,
        data: { layout: { tabs: [] }, results: [{ state: "ended" }] },
      });
      kept.resolve();
      await release.promise;
      return route.fulfill({ response: result });
    });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    await expect(page.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 20_000 });
    await page
      .getByTestId("homecli-workspace-tabstrip")
      .getByRole("button", { name: /^终止并关闭/ })
      .click();
    await kept.promise;
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
    await expect(page.waitForEvent("close", { timeout: 500 })).rejects.toThrow(/Timeout/);
    const closed = page.waitForEvent("close");
    release.resolve();
    await closed;
    await app.close();
    app = undefined;

    app = await launch(vault);
    page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await expect(page.locator(".homecli-workspace-empty")).toContainText("新建会话");
    await expect(page.getByTestId("workspace-tab")).toHaveCount(0);
    await expect(page.getByTestId("workspace-pane")).toHaveCount(0);
  } finally {
    release.resolve();
    await closeHomecliFixture(vault, app);
  }
});

test("homecli 的启动响应丢失后，用原请求找回原终端及目标分栏", async () => {
  test.skip(!existsSync(HERDR), "需要 Herdr Core：请设置 HUHU_HOMECLI_HC_BIN 指向宿主 HC");
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  let app: ElectronApplication | undefined;
  try {
    seedPluginPreferences(vault, { homecli: true });
    app = await launch(vault);
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const requests: string[] = [];
    let placedLeaf: string | undefined;
    await page.route("**/api/v1/call", async (route) => {
      const body = route.request().postDataJSON() as { capability?: string; input?: { requestId?: string } } | null;
      if (body?.capability !== "homecli.sessions.launchInWorkspace" || !body.input?.requestId) return route.continue();
      requests.push(body.input.requestId);
      if (requests.length > 1) return route.continue();
      const original = await route.fetch();
      const reply = (await original.json()) as {
        ok: boolean;
        data: { sessionId: string; placement: { leaf: string } };
      };
      expect(reply).toMatchObject({
        ok: true,
        data: { sessionId: expect.any(String), placement: { leaf: expect.any(String) } },
      });
      placedLeaf = reply.data.placement.leaf;
      await route.abort("connectionreset");
    });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    const pane = page.getByTestId("workspace-pane");
    // 空 Space 没有预建分栏：从标签栏发起启动，之后用原请求找回的终端必须落在丢失响应里的那个目标分栏。
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    await expect(page.getByTestId("workspace-launch-recovery")).toContainText(
      "启动结果待核对。可使用原请求找回终端。",
      { timeout: 20_000 },
    );
    await expect(page.getByTestId("workspace-tab")).toHaveCount(1);
    await page.getByRole("button", { name: "核对原启动" }).click();
    await expect(pane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 20_000 });
    await expect(pane).toHaveAttribute("data-pane-id", placedLeaf!);
    await expect(page.getByTestId("workspace-tab")).toHaveCount(1);
    await expect(page.getByTestId("workspace-launch-recovery")).toHaveCount(0);
    expect(requests).toHaveLength(2);
    expect(new Set(requests).size).toBe(1);
  } finally {
    await closeHomecliFixture(vault, app);
  }
});

test("homecli：shell 里 exit 之后，会话标记为已结束（带退出码），不再提供终端；其他会话不受影响", async () => {
  test.skip(!existsSync(HERDR), "需要 Herdr Core：请设置 HUHU_HOMECLI_HC_BIN 指向宿主 HC");
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { homecli: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    for (let i = 0; i < 2; i++) {
      await page.getByRole("button", { name: "新建会话", exact: true }).click();
      await page.getByTestId("launch-shell").click();
      await expect(page.getByTestId("workspace-tab")).toHaveCount(i + 1, { timeout: 15_000 });
      await expectHomecliCoreConnected(page);
    }
    const tabs = page.getByTestId("workspace-tab");
    const pane = page.getByTestId("workspace-pane");
    const terminal = pane.getByTestId("terminal-view");
    await tabs.first().click();
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await expect(terminal).toHaveAttribute("data-state", "open", { timeout: 15_000 });
    const original = await pane.getAttribute("data-session-id");
    expect(original).toBeTruthy();
    if (process.platform === "win32") await expect(terminal.locator(".xterm-rows")).toContainText(/PS .*?>/u);
    await pane.locator(".xterm-helper-textarea").focus();
    await page.keyboard.type("exit 7");
    await page.keyboard.press("Enter");
    // 切走再回来核对原会话。标签用带名称的状态图标，退出码在分栏正文中。
    await railButton(page, "工作台").click();
    await expect(page.getByTestId("home-module")).toBeVisible();
    await railButton(page, "HomeCLI").click();
    const ended = tabs.filter({ has: page.getByRole("img", { name: "已结束", exact: true }) });
    await expect(ended).toHaveCount(1, { timeout: 20_000 });
    const endedStatus = ended.getByRole("img", { name: "已结束", exact: true });
    await expect(endedStatus).toBeVisible();
    await expect(endedStatus).toHaveCSS("white-space", "nowrap");
    await ended.click();
    await expect(pane).toHaveAttribute("data-session-id", original!);
    await expect(pane.getByText("这个会话已经结束（退出码 7）")).toBeVisible();
    await expect(terminal).toHaveCount(0);
    const remaining = tabs.filter({ has: page.getByRole("img", { name: "运行中", exact: true }) });
    await expect(remaining).toHaveCount(1);
    await expect(remaining.getByRole("img", { name: "运行中", exact: true })).toBeVisible();
    await remaining.click();
    await expect(terminal).toHaveAttribute("data-state", "open");
    await expect(pane).not.toHaveAttribute("data-session-id", original!);
  } finally {
    await app.close();
    await stopVaultCore(vault);
    rmTree(vault);
  }
});

test("homecli 变更审查（ACC-AG-10）：显示工作树差异，在行上加意见，发送后会话终端收到文本并标记已发送；非 Git 目录给出说明", async () => {
  test.skip(process.platform === "win32", "Windows 的终端是 PowerShell，回显与报错格式不同，E2EREVIEW 的断言不适用");
  test.skip(!existsSync(HERDR), "需要 Herdr Core：请设置 HUHU_HOMECLI_HC_BIN 指向宿主 HC");
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { homecli: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    await expect(page.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 15_000 });
    await expectHomecliCoreConnected(page);

    // 审查入口在分栏的「更多操作」菜单里，每次点击后菜单自动关闭。
    const toggleReview = async () => {
      await page.getByRole("button", { name: "分栏更多操作" }).click();
      await page.getByTestId("homecli-review-toggle").click();
    };
    await toggleReview();
    await expect(page.getByTestId("review-panel")).toContainText("不是 Git 仓库"); // Vault 目录还不是仓库

    execFileSync("git", ["-C", vault, "init", "-q", "-b", "main"]);
    writeFileSync(path.join(vault, "审查.md"), "第一行\n第二行\n第三行\n");
    await toggleReview(); // 关闭再打开：重新读取差异
    await toggleReview();
    const review = page.getByTestId("review-panel");
    await review.getByRole("tab", { name: "列表", exact: true }).click({ timeout: 10_000 });
    const file = review.getByRole("button", { name: /^审查\.md(?:\s|$)/ });
    await expect(file).toBeVisible({ timeout: 10_000 });
    await file.click();
    await expect(review.getByRole("heading", { name: "审查.md", exact: true })).toBeVisible();
    await expect(page.getByTestId("diff-line")).toHaveCount(3);
    await page.getByRole("button", { name: "在 审查.md 的新第 2 行添加意见" }).click();
    await page.getByTestId("review-comment-input").fill("E2EREVIEW 第二行请补充来源");
    await page.getByTestId("review-comment-save").click();
    await expect(page.getByTestId("review-comment")).toContainText("待发送");
    await expect(page.getByTestId("review-send")).toBeEnabled(); // 由当前终端视图的控制握手授权
    await page.getByTestId("review-send").click();
    await expect(page.getByTestId("review-confirm")).toBeVisible(); // 先预览，确认后才发送
    await expect(page.getByTestId("review-shell-warning")).toBeVisible(); // shell 会话会把文字当命令执行
    await expect(page.getByTestId("review-preview")).toContainText("审查.md:新2 — E2EREVIEW");
    await page.getByTestId("review-confirm-yes").click();
    await expect(page.getByTestId("review-comment")).toContainText("已发送", { timeout: 10_000 });
    await expect(page.locator(".xterm-rows")).toContainText("E2EREVIEW", { timeout: 10_000 }); // 终端收到了意见文本
    await expect(page.getByTestId("review-send")).toBeDisabled(); // 没有待发送的了
  } finally {
    await app.close();
    await stopVaultCore(vault);
    rmTree(vault);
  }
});

test("同步：配置本地远端 → 预览 → 同步；远端副本制造冲突 → 界面逐块解决并推送", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const remote = mkdtempSync(path.join(tmpdir(), "huhu-e2e-remote-"));
  const clone = path.join(mkdtempSync(path.join(tmpdir(), "huhu-e2e-clone-")), "c");
  const git = (cwd: string, ...args: string[]) =>
    execFileSync(
      "git",
      ["-C", cwd, "-c", "core.autocrlf=false", "-c", "user.name=远端", "-c", "user.email=r@r", ...args],
      { encoding: "utf8" },
    );
  execFileSync("git", ["init", "--bare", "-q", "--initial-branch=main", remote]);
  seedPluginPreferences(vault, { versioning: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    // Exercise full manual sync without letting a minute-boundary automatic run consume its preview.
    const gate = await call<{ revision: string }>(page, "automations.plans.automationState", {});
    await call(page, "automations.plans.setAutomationState", { paused: true, expectedRevision: gate.revision });
    const lines = (edit: Record<number, string> = {}) =>
      Array.from({ length: 12 }, (_, i) => `${edit[i] ?? `第${i}行`}\n`).join("");
    // 界面之外的前置步骤：初始化仓库并写一篇 12 行的笔记
    await page.evaluate(async (text) => {
      const ep = await window.huhuHost.engine();
      const call = async (capability: string, input: unknown) => {
        const r = await fetch(`${ep.baseUrl}/api/v1/call`, {
          method: "POST",
          headers: { authorization: `Bearer ${ep.host.token}`, "content-type": "application/json" },
          body: JSON.stringify({
            capability,
            input,
            requestId: crypto.randomUUID(),
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const j = (await r.json()) as { ok: boolean; data: any; error?: unknown }; // eslint-disable-line
        if (!j.ok) throw new Error(JSON.stringify(j.error));
        return j.data;
      };
      await call("git.init", {});
      const n = await call("notes.create", { name: "共享" });
      const v = (await call("notes.read", { path: n.path })).version;
      await call("notes.save", { path: n.path, text, expectedVersion: v });
    }, lines());
    await page.getByRole("button", { name: "版本历史" }).first().click();
    await page.getByTestId("versioning-nav-sync").click();
    await expect(page.getByTestId("sync-page")).toBeVisible();
    await expect(page.getByRole("heading", { name: "配置同步远端", exact: true })).toBeVisible();
    await expect(page.getByTestId("sync-open-settings")).toBeFocused();
    await expect(page.getByTestId("sync-run")).toHaveCount(0);

    await page.getByTestId("sync-open-settings").click(); // 同步配置在设置页的“版本与同步”里
    await page.getByTestId("sync-remote").fill(remote);
    await page.getByTestId("sync-branch").fill("main");
    await page.getByTestId("sync-mode-full").click();
    await page.getByTestId("sync-save").click();
    await expect(page.getByTestId("sync-settings").getByTestId("sync-message")).toHaveText("已保存");
    expect(await call(page, "automations.plans.automationState", {})).toMatchObject({ paused: true });
    expect(await call(page, "sync.get", {})).toMatchObject({
      mode: "full",
      periodics: { pull: { intent: "enabled" }, sync: { intent: "enabled" } },
    });
    await page.getByRole("button", { name: "版本历史" }).first().click();
    await page.getByTestId("versioning-nav-sync").click();
    await page.getByTestId("sync-preview").click();
    await expect(page.getByTestId("sync-preview-result")).toBeVisible({ timeout: 20_000 });
    const preview = page.getByTestId("sync-preview-result");
    const pendingPush = preview.getByRole("tree", { name: "待推送", exact: true });
    const shared = pendingPush.getByRole("treeitem", { name: "共享.md", exact: true });
    await pendingPush.getByRole("treeitem", { selected: true }).press("End");
    await expect(shared).toBeFocused();
    await expect(shared).toBeInViewport({ ratio: 0.9 });
    // Pierre 在虚拟树滚动期间暂时关闭指针命中。
    await expect(shared).toHaveCSS("pointer-events", "auto");
    await shared.click();
    await expect(shared).toHaveAttribute("aria-selected", "true");
    await expect(preview.getByRole("region", { name: "差异 共享.md", exact: true })).toContainText("第0行");
    await page.getByTestId("sync-run").click();
    await page.getByTestId("sync-confirm").click({ timeout: 30000 });
    await expect(page.getByTestId("sync-page").getByTestId("sync-message")).toContainText("同步完成", {
      timeout: 30_000,
    });

    // 另一台设备（克隆）改第 3 行并推送；本机也改第 3 行
    execFileSync("git", ["-c", "core.autocrlf=false", "clone", "-q", remote, clone]);
    writeFileSync(path.join(clone, "共享.md"), lines({ 3: "远端改的" }));
    git(clone, "commit", "-aq", "-m", "远端修改");
    git(clone, "push", "-q", "origin", "HEAD:main");
    writeFileSync(path.join(vault, "共享.md"), lines({ 3: "本地改的" }));

    await page.getByTestId("sync-run").click();
    await page.getByTestId("sync-confirm").click({ timeout: 30000 });
    await expect(page.getByTestId("sync-conflict-banner")).toContainText("1 个文件存在冲突", { timeout: 30_000 });
    await expect(page.getByTestId("sync-state")).toHaveText("有冲突");
    expect(readFileSync(path.join(vault, "共享.md"), "utf8")).toBe(lines({ 3: "本地改的" })); // 工作区没有冲突标记
    expect(existsSync(path.join(vault, ".git/MERGE_HEAD"))).toBe(false);

    await page.getByTestId("sync-resolve").click();
    await expect(page.getByTestId("conflict-view")).toBeVisible();
    await expect(page.getByTestId("conflict-block")).toHaveCount(1);
    await expect(page.getByTestId("block-ours")).toHaveText("本地改的\n");
    await expect(page.getByTestId("block-theirs")).toHaveText("远端改的\n");
    await expect(page.getByTestId("conflict-apply")).toBeDisabled(); // 没选完不能应用
    await expect(page.getByTestId("conflict-progress")).toHaveText("已选 0 / 1");
    await page.getByTestId("block-pick-both").click();
    await expect(page.getByTestId("conflict-progress")).toHaveText("已选 1 / 1");
    await page.getByTestId("conflict-apply").click();
    await expect(page.getByTestId("conflict-message")).toContainText("冲突已解决", { timeout: 30_000 });
    await expect(page.getByTestId("conflict-message")).toContainText("已推送");
    expect(readFileSync(path.join(vault, "共享.md"), "utf8")).toBe(lines({ 3: "本地改的\n远端改的" }));
    git(clone, "pull", "-q", "--no-rebase", "origin", "main");
    expect(readFileSync(path.join(clone, "共享.md"), "utf8")).toBe(lines({ 3: "本地改的\n远端改的" }));
    expect(existsSync(path.join(vault, ".huhu/sync/conflict.json"))).toBe(false);
  } finally {
    await app.close();
    rmTree(vault);
    rmTree(remote);
    rmTree(path.dirname(clone));
  }
});

async function newWorkbenchPlan(page: Page, action: string) {
  await page.getByRole("button", { name: "新建计划", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "新建计划", exact: true });
  await editor.getByRole("combobox", { name: "动作", exact: true }).selectOption(action);
  return editor;
}

test("任务扫描预览列出跳过原因且零写入，手动提醒产生原触发记录与工作台通知", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { tasks: true, automations: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await engineReady(page);
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    await page.getByTestId("task-new").click();
    await page.getByTestId("task-editor").getByLabel("任务名称").fill("手动事项");
    await page.getByTestId("task-save").click();
    await expect(page.getByTestId("task-row")).toHaveCount(1);
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    const list = (actionId: string) =>
      call(page, "automations.plans.list", { managementKind: "user", actionId, limit: 20 }).then(
        (result) => PlanListPageSchema.parse(result).plans,
      );
    expect(await list(TASK_AUTOMATION_ACTIONS.scan)).toEqual([]);
    const scan = await newWorkbenchPlan(page, TASK_AUTOMATION_ACTIONS.scan);
    await scan.getByLabel("触发方式", { exact: true }).selectOption({ label: "高级 Cron" });
    await scan.getByLabel("Cron 表达式").fill("0 0 1 1 *");
    await scan.getByRole("button", { name: "预览计划" }).click();
    const skipped = scan
      .getByRole("region", { name: "候选与跳过" })
      .getByRole("listitem")
      .filter({ hasText: "手动事项" });
    await expect(skipped).toContainText("执行方式非 Agent");
    expect(await list(TASK_AUTOMATION_ACTIONS.scan)).toEqual([]);
    expect(await call(page, "automations.plans.history", { limit: 20 })).toMatchObject({ occurrences: [] });
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "放弃更改" }).click();
    const reminder = await newWorkbenchPlan(page, DOMAIN_AUTOMATION_ACTIONS.reminder);
    await reminder.getByRole("combobox", { name: "触发方式", exact: true }).selectOption({ label: "高级 Cron" });
    await reminder.getByLabel("Cron 表达式").fill("0 9 * * *");
    await reminder.getByLabel("提醒文本", { exact: true }).fill("该喝水了");
    await reminder.getByRole("button", { name: "预览计划" }).click();
    await reminder.getByRole("button", { name: "保存计划" }).click();
    const inspector = page.getByTestId("rule-detail");
    await inspector.getByRole("button", { name: "立即运行", exact: true }).click();
    await page.getByRole("dialog", { name: "立即运行" }).getByRole("button", { name: "确认立即运行" }).click();
    const [plan] = await list(DOMAIN_AUTOMATION_ACTIONS.reminder);
    const history = () =>
      call<{ occurrences: Occurrence[] }>(page, "automations.plans.history", { planId: plan!.planId, limit: 20 });
    await expect.poll(history).toMatchObject({ occurrences: [{ state: "completed", timing: { trigger: "manual" } }] });
    const [occurrence] = (await history()).occurrences;
    await inspector.getByRole("button", { name: "查看触发记录" }).click();
    await expect(page.locator(`tr[data-occurrence-id="${occurrence!.occurrenceId}"]`)).toContainText("已完成");
    await page.getByTestId("bell").click();
    await expect(page.getByTestId("notification-panel")).toContainText("该喝水了");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("每分钟提醒离线 70 天后记录错过的计划点，重启仍是原发生", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  let app: ElectronApplication | undefined;
  try {
    seedPluginPreferences(vault, { automations: true, tasks: true });
    app = await launch(vault);
    const page = await app.firstWindow();
    await engineReady(page);
    const builtin = PlanListPageSchema.parse(
      await call(page, "automations.plans.list", {
        actionId: TASK_AUTOMATION_ACTIONS.scan,
        managementKind: "builtin",
        limit: 2,
      }),
    ).plans;
    expect(builtin).toHaveLength(1);
    const trigger = { kind: "cron", expression: "* * * * *" } as const;
    const result = PlanMutationResultSchema.parse(
      await call(page, "automations.plans.createUser", {
        actionId: DOMAIN_AUTOMATION_ACTIONS.reminder,
        target: builtin[0]!.target,
        trigger,
        params: { mode: "notification", text: "恢复定时检查" },
        intent: "enabled",
        intentId: randomUUID(),
      }),
    );
    if (result.outcome !== "completed") throw new Error("未能创建每分钟提醒");
    const { planId, revision } = result.plan;
    const settings = await call<{ dateTime: { zone: string } }>(page, "settings.get", {});
    await app.close();
    app = undefined;

    // Reopen the real database with the pending slot it would have had at shutdown.
    const last = nextPlanSlot(trigger, settings.dateTime.zone, new Date(Date.now() - 70 * 86_400_000))!;
    const db = new DatabaseSync(path.join(vault, AUTOMATION_DATABASE_PATH));
    try {
      expect(
        db
          .prepare("UPDATE plans SET next_at = ?, next_at_ms = ?, next_slot_key = ? WHERE plan_id = ? AND revision = ?")
          .run(last.scheduledFor, Date.parse(last.scheduledFor), last.slotKey, planId, revision).changes,
      ).toBe(1);
    } finally {
      db.close();
    }
    const recovered = async (window: Page) => {
      const { occurrences } = await call<{ occurrences: Occurrence[] }>(window, "automations.plans.history", {
        planId,
        limit: 20,
      });
      return occurrences.filter(({ timing }) => timing.trigger === "scheduled" && timing.slotKey === last.slotKey);
    };
    app = await launch(vault);
    const reopened = await app.firstWindow();
    await engineReady(reopened);
    await expect.poll(() => recovered(reopened)).toHaveLength(1);
    const [missed] = await recovered(reopened);
    expect(missed).toMatchObject({
      plan: { planId, revision },
      state: "missed",
      timing: { scheduledFor: last.scheduledFor },
    });
    await reopened.getByRole("button", { name: "自动化", exact: true }).first().click();
    await reopened.locator(`tr[data-plan-id="${planId}"]`).getByTestId("rule-row").click();
    await reopened.getByTestId("rule-detail").getByRole("button", { name: "查看触发记录" }).click();
    await expect(reopened.locator(`tr[data-occurrence-id="${missed!.occurrenceId}"]`)).toContainText("已错过");
    await app.close();
    app = await launch(vault);
    const restarted = await app.firstWindow();
    await engineReady(restarted);
    expect(await recovered(restarted)).toEqual([missed]);
  } finally {
    await app?.close();
    rmTree(vault);
  }
});

test("固定提示词计划从每日改为工作日，保留原工作区、Agent 和暂停状态", async () => {
  const provider = process.env["HUHU_CODEX_DISPATCH_BIN"];
  if (!provider || !path.isAbsolute(provider)) throw new Error("固定提示词计划验收需要固定 Codex 的绝对路径");
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { automations: true, homecli: true });
  const app = await launch(vault);
  let verified = false;
  try {
    const page = await app.firstWindow();
    await engineReady(page);
    // A fresh machine can edit a fixed prompt only after its selected provider is available in this Vault.
    await call(page, "homecli.runtime.settings.update", {
      expectedRevision: 0,
      defaultAgent: null,
      agents: { codex: { command: provider } },
    });
    const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    const editor = await newWorkbenchPlan(page, DOMAIN_AUTOMATION_ACTIONS.prompt);
    await expect(editor.getByRole("button", { name: "保存计划" })).toBeDisabled();
    await editor.getByRole("combobox", { name: "工作区", exact: true }).selectOption(space!.id);
    await editor.getByRole("combobox", { name: "Agent", exact: true }).selectOption({ label: "codex" });
    await editor.getByLabel("提示词", { exact: true }).fill("请整理本周的工作记录，写成周报。");
    await editor.getByRole("combobox", { name: "触发方式", exact: true }).selectOption({ label: "日历" });
    await editor.getByRole("combobox", { name: "周期", exact: true }).selectOption({ label: "每天" });
    await fillDate(editor.getByRole("group", { name: "起始日期", exact: true }), "2099-04-13");
    await fillTime(editor.getByRole("group", { name: "本地时间", exact: true }), "09:30");
    await editor.getByRole("button", { name: "预览计划" }).click();
    await expect(editor.locator("ol time")).toHaveCount(3);
    await editor.getByRole("button", { name: "保存计划" }).click();
    await expect(editor).toBeHidden();
    const plans = PlanListPageSchema.parse(
      await call(page, "automations.plans.list", { actionId: DOMAIN_AUTOMATION_ACTIONS.prompt, limit: 20 }),
    ).plans;
    expect(plans).toHaveLength(1);
    const inspector = page.getByTestId("rule-detail");
    const time = inspector.getByRole("group", { name: "本地时间", exact: true });
    await expectTime(time, "09:30");
    // The shared directory redacts prompt text. Verify authored values in this disposable Vault's actual plan row.
    const stored = () => {
      const db = new DatabaseSync(path.join(vault, AUTOMATION_DATABASE_PATH), { readOnly: true });
      try {
        // The scheduler can hold a write lock briefly while this independent reader opens the live database.
        db.exec("PRAGMA busy_timeout = 3000");
        const row = db.prepare("SELECT payload FROM plans WHERE plan_id = ?").get(plans[0]!.planId);
        return PlanSchema.parse(JSON.parse(String(row?.["payload"])));
      } finally {
        db.close();
      }
    };
    expect(stored()).toMatchObject({
      intent: "paused",
      target: { id: space!.id },
      trigger: { kind: "calendar", frequency: "daily", time: "09:30" },
      params: { provider: "codex", prompt: "请整理本周的工作记录，写成周报。" },
    });
    await inspector.getByLabel("提示词", { exact: true }).fill("改成：只列出已完成的事项。");
    await inspector.getByRole("combobox", { name: "周期", exact: true }).selectOption({ label: "每周" });
    for (const day of ["周一", "周二", "周三", "周四", "周五"])
      await inspector.getByRole("checkbox", { name: day, exact: true }).check();
    await fillTime(time, "18:00");
    await expectTime(time, "18:00");
    await inspector.getByRole("button", { name: "保存调整" }).click();
    await expect(page.getByText("计划已更新", { exact: true })).toBeVisible();
    await expect.poll(stored).toMatchObject({
      intent: "paused",
      target: { id: space!.id },
      trigger: {
        kind: "calendar",
        frequency: "weekly",
        startOn: "2099-04-13",
        weekdays: [1, 2, 3, 4, 5],
        time: "18:00",
      },
      params: { provider: "codex", prompt: "改成：只列出已完成的事项。" },
    });
    verified = true;
  } finally {
    try {
      if (verified) await app.close();
      else {
        // A failed save leaves a dirty form. Release this disposable app without masking the failed assertion.
        const closed = app.waitForEvent("close", { timeout: 8000 }).catch(() => undefined);
        await app.evaluate(({ app: main }) => main.exit(0)).catch(() => undefined);
        await closed;
      }
    } finally {
      rmTree(vault);
    }
  }
});

test("自动化运行：扫描计划经 Tasks 派遣，运行页显示结果并可定位原会话", async ({ browserName }, testInfo) => {
  void browserName;
  test.setTimeout(100_000);
  const provider = process.env["HUHU_CODEX_DISPATCH_BIN"];
  if (!provider || !path.isAbsolute(provider))
    throw new Error("HUHU_CODEX_DISPATCH_BIN 需要指向验收固定的 Codex 可执行文件");
  const sandbox = mkdtempSync(path.join(process.platform === "win32" ? tmpdir() : "/tmp", "huhu-auto-"));
  const vault = path.join(sandbox, "vault");
  const home = path.join(sandbox, "home");
  const providerHome = path.join(sandbox, "provider");
  const runtime = path.join(sandbox, "runtime");
  const userData = path.join(sandbox, "desktop");
  const title = "整理周报";
  const result = "周报已整理";
  const coreExecutable = await candidateHostHc();
  const env: Record<string, string> = {
    ...candidateEnvironment(),
    ...(coreExecutable === undefined ? {} : { HUHU_HOMECLI_HC_BIN: coreExecutable }),
    // candidateEnvironment 不继承 Playwright worker 标识。让会话和清理使用同一资料库的 Core。
    HUHU_HOMECLI_ISOLATED_CORE: "1",
    HUHU_VAULT: vault,
    HOME: home,
    USERPROFILE: home,
    XDG_RUNTIME_DIR: runtime,
    XDG_CONFIG_HOME: path.join(home, ".config"),
    XDG_STATE_HOME: path.join(home, ".state"),
    XDG_DATA_HOME: path.join(home, ".local", "share"),
    XDG_CACHE_HOME: path.join(home, ".cache"),
    CODEX_HOME: path.join(home, ".codex"),
    CLAUDE_CONFIG_DIR: path.join(home, ".claude"),
    PI_CODING_AGENT_DIR: path.join(home, ".pi"),
    PI_CODING_AGENT_SESSION_DIR: path.join(home, ".pi", "sessions"),
    HUHU_CODEX_DISPATCH_HOME: providerHome,
  };
  if (process.platform === "win32") {
    for (const key of ["SystemRoot", "WINDIR", "COMSPEC", "PATHEXT", "USERNAME", "SYSTEMDRIVE", "PROGRAMDATA"]) {
      const value = process.env[key];
      if (value !== undefined) env[key] = value;
    }
    Object.assign(env, {
      LOCALAPPDATA: path.join(home, "local"),
      APPDATA: path.join(home, "roaming"),
      TEMP: sandbox,
      TMP: sandbox,
    });
  } else {
    Object.assign(env, { SHELL: "/bin/sh", TMPDIR: sandbox });
  }
  let app: ElectronApplication | undefined;
  let responses: Awaited<ReturnType<typeof startCodexResponsesFixture>> | undefined;
  let failed = false;
  const cleanupFailures: string[] = [];
  try {
    for (const dir of [vault, home, providerHome, runtime, userData]) mkdirSync(dir, { mode: 0o700 });
    seedPluginPreferences(vault, { homecli: true, tasks: true, automations: true });
    responses = await startCodexResponsesFixture({ seedReply: result });
    writeFileSync(path.join(providerHome, "config.toml"), responses.config, { mode: 0o600 });
    app = await electron.launch({ args: [root, "--no-sandbox", `--user-data-dir=${userData}`], env });
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });

    async function call<T>(capability: string, input: unknown = {}): Promise<T> {
      const reply = (await page.evaluate(
        async ([cap, payload]) => {
          const endpoint = await window.huhuHost.engine();
          const response = await fetch(`${endpoint.baseUrl}/api/v1/call`, {
            method: "POST",
            headers: { authorization: `Bearer ${endpoint.host.token}`, "content-type": "application/json" },
            body: JSON.stringify({
              capability: cap,
              input: payload,
              requestId: crypto.randomUUID(),
              idempotencyKey: crypto.randomUUID(),
            }),
          });
          return response.json();
        },
        [capability, input] as const,
      )) as CapabilityResult<T>;
      if (!reply.ok) throw new Error(`${capability}: ${reply.error.code}`);
      return reply.data;
    }
    const { settings } = await call<{ settings: { revision: number } }>("homecli.runtime.settings.get");
    await call("homecli.runtime.settings.update", {
      expectedRevision: settings.revision,
      defaultAgent: "codex",
      agents: { codex: { command: provider }, claude: { enabled: false }, pi: { enabled: false } },
    });
    const observed: unknown[] = [];
    page.on("response", async (response) => {
      if (!response.url().endsWith("/api/v1/call") || response.request().method() !== "POST") return;
      const capability = response.request().postDataJSON()?.capability;
      if (capability !== "tasks.dispatch.recent" && capability !== "tasks.read") return;
      const at = performance.now();
      const reply = (await response.json().catch(() => undefined)) as
        | CapabilityResult<RecentTaskRun[] | TaskDto>
        | undefined;
      const data = reply?.ok ? reply.data : undefined;
      observed.push({
        at,
        capability,
        status: response.status(),
        ...(Array.isArray(data)
          ? {
              runs: data
                .filter((run) => run.title === title)
                .map(({ dispatch, run }) => ({
                  taskId: dispatch.taskId,
                  runId: dispatch.runId,
                  delivery: run?.result?.delivery,
                })),
            }
          : {
              taskId: data?.id,
              resultRuns: data?.comments.filter(({ event }) => event === "result").map(({ run }) => run),
            }),
      });
    });

    await pauseDefaultTaskScan(call);
    const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
    const sourceTask = await call<TaskDto>("tasks.create", {
      title,
      body: "请整理本周的工作记录。",
      type: "agent",
      execution: { spaceId: space!.id, provider: "codex" },
    });
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    const editor = await newWorkbenchPlan(page, TASK_AUTOMATION_ACTIONS.scan);
    await editor.getByLabel("触发方式", { exact: true }).selectOption({ label: "高级 Cron" });
    await editor.getByLabel("Cron 表达式").fill("0 0 1 1 *");
    await editor.getByRole("combobox", { name: "保存后", exact: true }).selectOption("enabled");
    await editor.getByRole("button", { name: "预览计划" }).click();
    await expect(editor.getByRole("region", { name: "候选与跳过" })).toContainText(title);
    await editor.getByRole("button", { name: "保存计划" }).click();
    await page.getByTestId("rule-detail").getByRole("button", { name: "立即运行", exact: true }).click();
    await page.getByRole("dialog", { name: "立即运行" }).getByRole("button", { name: "确认立即运行" }).click();
    const plan = page.getByTestId("plan-pane");
    await plan.getByRole("button", { name: "关闭详情", exact: true }).click();
    await expect(plan).toBeHidden();
    await page
      .getByRole("navigation", { name: "自动化导航" })
      .getByRole("button", { name: "运行结果", exact: true })
      .click();
    const row = page.getByTestId("run-row").filter({ hasText: title });
    await expect(row).toContainText("已完成", { timeout: 45_000 });
    await row.getByRole("button", { name: title, exact: true }).click();
    const detail = page.getByTestId("run-detail");
    await expect(detail.getByTestId("run-state")).toHaveText("已完成");
    const resultView = detail.getByTestId("managed-run-result");
    try {
      await expect(resultView).toContainText(result);
    } catch (error) {
      await testInfo.attach("自动化运行结果读取", {
        contentType: "application/json",
        body: JSON.stringify({
          observed,
          resultViews: await resultView.count(),
          readers: await resultView.locator(".ok-root, [data-ok-editor]").count(),
        }),
      });
      throw error;
    }

    const runs = (await call<RecentTaskRun[]>("tasks.dispatch.recent")).filter((run) => run.title === title);
    expect(runs).toHaveLength(1);
    const { dispatch } = runs[0]!;
    expect(dispatch.taskId).toBe(sourceTask.id);
    const task = await call<TaskDto>("tasks.read", { id: dispatch.taskId });
    const receipts = task.comments.filter(({ run, event }) => run === dispatch.runId && event === "result");
    expect(receipts).toMatchObject([{ session: expect.any(String), body: result }]);
    const sessionId = receipts[0]!.session;
    expect(dispatch.session?.id).toBe(sessionId);
    const originals = await call<{ id: string; name: string }[]>("homecli.sessions.list", {
      spaceId: dispatch.session!.spaceId,
    });
    const original = originals.find(({ id }) => id === sessionId);
    expect(original).toBeDefined();
    await expect(detail.locator("[data-run-id]")).toHaveAttribute("data-run-id", dispatch.runId);
    await detail.getByRole("button", { name: "定位原会话", exact: true }).click();
    const located = page.getByTestId("workspace-pane").and(page.locator('[data-session-id="' + sessionId + '"]'));
    await expect(located).toHaveCount(1);
    await expect(located).toHaveAttribute("data-active", "true");
    await expect(located.getByTestId("terminal-view")).toBeVisible();
    expect(responses.requests).toHaveLength(1);
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    const steps = [
      ["关闭 Electron", () => app?.close()],
      ["关闭独立 Core", () => stopVaultCore(vault, env)],
      ["关闭回环响应服务", () => responses?.close()],
      [
        "删除独立测试目录",
        () => {
          if (!cleanupFailures.length) rmTree(sandbox);
        },
      ],
    ] as const;

    for (const [label, cleanup] of steps) {
      try {
        await cleanup();
      } catch {
        cleanupFailures.push(label);
      }
    }
    if (cleanupFailures.length) {
      await testInfo
        .attach("automation-fixture-cleanup", { body: cleanupFailures.join("\n"), contentType: "text/plain" })
        .catch(() => {});
    }
  }
  if (!failed && cleanupFailures.length) throw new Error(`自动化夹具清理失败：${cleanupFailures.join("、")}`);
});

test("任务界面：分类计数、搜索、新建对话框（截止日 / 分类 / Agent 执行）、接下来 / 已完成 / 月历、详情面板、编辑与删除", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  const today = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await call(page, "tasks.folders.create", { parentId: null, name: "工作" });
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    const editor = page.getByTestId("task-editor");
    const detail = page.getByTestId("task-detail");
    const active = page.locator('.tasks-views > [data-layer="active"]');
    const rows = active.getByTestId("task-row");

    // 新建今天到期的分类任务。
    await page.getByTestId("task-new").click();
    await editor.getByLabel("任务名称").fill("写周报");
    await fillDate(editor.getByTestId("task-due"), todayStr);
    await editor.getByLabel("分类", { exact: true }).selectOption({ label: "工作" });
    await editor.getByTestId("task-body").locator(".ProseMirror").fill("整理本周完成的事项");
    await page.getByTestId("task-save").click();
    await expect(detail.getByTestId("detail-title")).toHaveValue("写周报");
    await expect(detail.getByTestId("task-body")).toContainText("整理本周完成的事项");
    await detail.getByTestId("detail-close").click();
    await expect(detail).toHaveCount(0);

    // 新建 2：无截止日，空标题不能保存
    await page.getByTestId("task-new").click();
    await page.getByTestId("task-save").click();
    await expect(editor.getByRole("alert").filter({ hasText: "请填写任务名称" })).toBeVisible();
    await expect(editor.getByLabel("任务名称")).toHaveAccessibleDescription("请填写任务名称");
    await expect(editor.getByLabel("任务名称")).toBeFocused();
    await editor.getByLabel("任务名称").fill("买咖啡豆");
    await page.getByTestId("task-save").click();
    await expect(detail.getByTestId("detail-title")).toHaveValue("买咖啡豆");
    await detail.getByTestId("detail-close").click();
    await expect(detail).toHaveCount(0);
    await expect(rows).toHaveCount(2);

    // 缺少 Space 和 CLI 时，Agent 表单保留输入并聚焦首个无效字段。
    await page.getByTestId("task-new").click();
    await editor.getByLabel("任务名称").fill("让 Agent 整理");
    await editor.getByTestId("task-type").selectOption("agent");
    const spaceField = editor.getByRole("combobox", { name: "工作目录（Space）" });
    const cliField = editor.getByRole("combobox", { name: "任务 CLI" });
    await expect(spaceField).toBeVisible();
    await expect(cliField).toBeVisible();
    await page.getByTestId("task-save").click();
    await expect(editor.getByRole("alert").filter({ hasText: "Agent 执行需要选择 Space" })).toBeVisible();
    await expect(spaceField).toHaveAccessibleDescription(/Agent 执行需要选择 Space$/);
    await expect(cliField).toHaveAccessibleDescription("Agent 执行需要选择 CLI");
    await expect(spaceField).toBeFocused();
    await editor.getByRole("button", { name: "取消", exact: true }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTestId("task-new").click();
    await expect(editor.getByLabel("任务名称")).toHaveValue("让 Agent 整理");
    await expect(editor.getByTestId("task-type")).toHaveValue("agent");
    await editor.getByRole("button", { name: "取消", exact: true }).click();
    await expect(editor).toHaveCount(0);
    expect(await call(page, "tasks.list", { category: "all" })).toHaveLength(2);

    // 接下来显示可行动数；今日分组只包含有截止时间的任务。
    await expect(page.getByTestId("task-nav-next").locator(".tasks-count")).toHaveText("2");
    await expect(active.locator('[data-group="today"]').getByTestId("task-row")).toHaveCount(1);

    // 搜索标题、正文和分类路径。
    const search = page.getByTestId("task-search");
    await search.fill("咖啡");
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("买咖啡豆");
    await search.fill("完成的事项");
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("写周报");
    await search.fill("工作");
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("写周报");
    await search.fill("");
    await expect(rows).toHaveCount(2);

    // 勾选后等待撤销期结束，再从已完成历史核对同一项。
    const coffee = rows.filter({ hasText: "买咖啡豆" });
    await coffee.getByTestId("task-status").click();
    await expect(coffee).toHaveCount(0, { timeout: 10_000 });
    await page.getByTestId("task-nav-completed").click();
    await expect(coffee.getByTestId("task-status")).toHaveAttribute("data-status", "completed");

    // 月历：今天的任务出现在选中日期的日列表。
    await page.getByTestId("task-nav-calendar").click();
    await active.getByTestId("calendar-day").getByRole("button", { name: "打开任务 写周报", exact: true }).click();
    await expect(detail.getByTestId("detail-title")).toHaveValue("写周报");

    const inline = detail.getByTestId("task-detail-editor");
    const taskName = inline.getByLabel("任务名称");
    await taskName.fill("待修改标题");
    await expect(inline.getByTestId("task-save-state")).toHaveText("编辑中");
    await taskName.fill("写本周周报");
    await taskName.blur();
    await expect(inline.getByTestId("task-save-state")).toHaveText("已保存");
    await expect(detail.getByTestId("detail-title")).toHaveValue("写本周周报");
    await expect
      .poll(async () => {
        const tasks = await call<{ title: string; folderPath: string[] }[]>(page, "tasks.list", { category: "all" });
        return tasks.some(({ title, folderPath }) => title === "写本周周报" && folderPath.join("/") === "工作");
      })
      .toBe(true);

    // 删除（二次确认）
    await detail.getByRole("button", { name: "更多操作", exact: true }).click();
    await page.getByTestId("detail-delete").click();
    await page.getByTestId("detail-delete-dialog").getByRole("button", { name: "取消" }).click(); // 先取消一次：任务还在
    await expect(page.getByTestId("task-detail")).toHaveCount(1);
    await detail.getByRole("button", { name: "更多操作", exact: true }).click();
    await page.getByTestId("detail-delete").click();
    await page.getByTestId("detail-delete-confirm").click();
    await expect(page.getByTestId("task-detail")).toHaveCount(0);
    await page.getByTestId("task-nav-completed").click();
    await expect(active.getByTestId("task-row")).toHaveCount(1);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("命令面板：Ctrl+K 打开，搜索并跳转模块，Esc 关闭；内容搜索命中笔记", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  writeFileSync(path.join(vault, "蜻蜓观察.md"), "# 蜻蜓观察\n独特词汇：蜻蜓点水\n");
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.keyboard.press("Control+K");
    await expect(page.getByTestId("command-palette")).toBeVisible();
    await page.getByLabel("搜索模块、命令和内容").fill("任务");
    await expect(page.getByTestId("palette-item").first()).toContainText("任务");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("command-palette")).toHaveCount(0);
    await expect(page.getByTestId("task-list")).toBeVisible();

    await page.keyboard.press("Control+K");
    await page.getByLabel("搜索模块、命令和内容").fill("蜻蜓点水");
    await expect(page.getByTestId("palette-item").filter({ hasText: "蜻蜓观察" })).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("command-palette")).toHaveCount(0);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("08 命令面板：放大镜保持原位，居中搜索框聚焦，Esc 与外部点击干净收起，输入法合成保护回车和退出，窄窗不溢出", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const titlebar = page.getByTestId("window-titlebar");
    const toggle = titlebar.getByTestId("search-toggle");
    const panel = page.getByTestId("window-titlebar").getByRole("search", { name: "搜索与命令" });
    const input = panel.getByRole("combobox");
    await expect(panel).toHaveCount(0);

    const collapsed = (await toggle.boundingBox())!;
    await toggle.click();
    await expect(panel).toBeVisible();
    await expect(input).toBeFocused();
    await expect
      .poll(async () => {
        const expanded = await toggle.boundingBox();
        if (!expanded) return Infinity;
        return Math.max(
          ...(["x", "y", "width", "height"] as const).map((key) => Math.abs(expanded[key] - collapsed[key])),
        );
      })
      .toBeLessThanOrEqual(1);
    const field = (await panel.locator(".hu-palette-search").boundingBox())!;
    const modal = page.getByTestId("palette-dialog");
    await expect(modal).toBeVisible();
    const bounds = (await modal.boundingBox())!;
    expect(bounds.width).toBeCloseTo(640, 0);
    expect(bounds.x + bounds.width / 2).toBeCloseTo(await page.evaluate(() => innerWidth / 2), 0);
    expect(field.x).toBeGreaterThan(bounds.x);
    expect(field.x + field.width).toBeLessThan(bounds.x + bounds.width);

    // 输入法合成：回车和 Esc 归输入法，面板与输入内容保持不变。
    await input.fill("任务");
    await input.evaluate((element) => {
      for (const init of [
        { key: "Enter", isComposing: true },
        { key: "Escape", isComposing: true },
        { key: "Enter", keyCode: 229 },
      ])
        element.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
    });
    await expect(panel).toBeVisible();
    await expect(input).toHaveValue("任务");
    await expect(page.getByTestId("task-list")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(toggle).toBeFocused();

    // 模态遮罩应截下点击，保持主题并把焦点还给原入口。
    const theme = page.getByRole("button", { name: "切换明暗主题", exact: true });
    const hit = (await theme.boundingBox())!;
    const before = await page.locator("html").getAttribute("data-mode");
    await page.keyboard.press("Control+K");
    await input.fill("残留");
    await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2);
    await expect(panel).toHaveCount(0);
    expect(await page.locator("html").getAttribute("data-mode")).toBe(before);
    await expect(toggle).toBeFocused();
    await expect(theme).toBeEnabled();
    await page.keyboard.press("Control+K");
    await expect(input).toHaveValue("");
    await expect(page.locator('[role="option"][aria-selected="true"]')).toHaveCount(1);

    // 窄窗：模态层适配窗口，避开原生窗控。
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setMinimumSize(480, 720);
      win.setContentSize(480, 720);
    });
    await expect
      .poll(async () => (await titlebar.locator(".shell-window-titlebar-content").boundingBox())!.width)
      .toBeLessThanOrEqual(480);
    // 按调整后的最终几何判断。
    await expect
      .poll(async () => {
        const field = (await panel.locator(".hu-palette-search").boundingBox())!;
        const bar = (await titlebar.locator(".shell-window-titlebar-content").boundingBox())!;
        const rect = (await modal.boundingBox())!;
        return (
          rect.x >= 0 &&
          rect.x + rect.width <= 480 &&
          field.y > bar.y + bar.height &&
          field.x >= rect.x &&
          field.x + field.width <= rect.x + rect.width
        );
      })
      .toBe(true);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("08 Notes 编辑态：选区内 Mod+K 编辑链接，编辑器外与源码里打开顶栏搜索，Esc 后文档与保存内容不变", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const note = path.join(vault, "search-shortcut.md");
  writeFileSync(note, "# Search shortcut\n\nSelect this phrase\n");
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeItem(page, "search-shortcut.md").click();
    const editor = page.getByTestId("markdown-editor");
    const text = editor.locator(".ProseMirror:visible").getByText("Select this phrase", { exact: true });
    const panel = page.getByTestId("window-titlebar").getByRole("search", { name: "搜索与命令" });
    const link = page.getByRole("combobox", { name: "链接 URL" });
    await text.click();
    await text.evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    await page.keyboard.press("Control+K");
    await expect(link).toBeFocused();
    await expect(panel).toHaveCount(0);
    await page.keyboard.press("Escape");

    const detail = page.getByTestId("note-toolbar").getByRole("button", { name: "文档详情" });
    await detail.focus();
    await page.keyboard.press("Control+K");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("combobox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(detail).toBeFocused();

    await page.getByTestId("note-toolbar").getByRole("tab", { name: "源码" }).click();
    const source = editor.locator(".cm-content[contenteditable]");
    await source.click();
    await source.press("Control+K");
    await expect(panel).toBeVisible();
    await expect(link).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(source).toContainText("Select this phrase");
    expect(readFileSync(note, "utf8")).toContain("Select this phrase");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

type MotionRecord = string;
const recordMotion = (page: Page) =>
  page.evaluate(() => {
    const records: MotionRecord[] = [];
    (window as unknown as { __huhuMotion: MotionRecord[] }).__huhuMotion = records;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (
      this: HTMLElement,
      keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
      options?: number | KeyframeAnimationOptions,
    ) {
      if (this.matches(":is(.shell-page-surface,.shell-sidebar-surface,.ledger-sections) > [data-pane]"))
        records.push(this.dataset.pane ?? "");
      return animate.call(this, keyframes, options);
    } as typeof animate;
  });
const motionRecords = (page: Page) =>
  page.evaluate(() => (window as unknown as { __huhuMotion: MotionRecord[] }).__huhuMotion.splice(0));

test("工作台切换整页不叠印，连续切换只留最后意图，减少动效直达终态", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { homecli: true, ledger: true });
  const app = await launch(vault, { HUHU_HOMECLI_ISOLATED_CORE: "1" });
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const surface = page.locator(".shell-page-surface");
    const activePane = surface.locator(':scope > [data-layer="active"]');
    const leavingPane = surface.locator(':scope > [data-layer="leaving"]');
    const tasksPane = surface.locator(':scope > [data-pane="tasks"]');
    const tasksTab = page.getByTestId("workbench-tabs").getByRole("tab", { name: /任务/ });
    const notesTab = page.getByTestId("workbench-tabs").getByRole("tab", { name: /知识库/ });
    await recordMotion(page);

    for (const id of ["ledger", "homecli", "ledger", "homecli"]) {
      await page.getByTestId("rail-module-" + id).click();
      await expect(activePane).toHaveAttribute("data-pane", id);
      await expect(activePane).toHaveCSS("opacity", "1");
      await expect(activePane).toHaveCSS("transform", "none");
      await expect(leavingPane).toHaveCount(0);
      expect(await motionRecords(page)).toEqual([]);
    }
    for (const name of ["任务", "知识库"]) {
      const icon = page.locator(`[data-shell-rail-item][aria-label="${name}"]`);
      await icon.click();
      expect(await motionRecords(page)).toEqual([]);
      await expect(leavingPane).toHaveCount(0);
      await expect(activePane).toHaveCount(1);
      await expect(activePane).toHaveAttribute("data-pane", name === "任务" ? "tasks" : "notes");
      if (name === "知识库") {
        await expect(tasksPane).toHaveAttribute("data-layer", "hidden");
        await expect(tasksPane).toHaveAttribute("hidden", "");
        await expect(tasksPane).toHaveAttribute("inert", "");
      }
    }
    await tasksTab.click();
    expect(await motionRecords(page)).toEqual([]);
    await expect(leavingPane).toHaveCount(0);
    await expect(activePane).toHaveAttribute("data-pane", "tasks");
    await expect(page.getByTestId("window-titlebar")).toBeVisible();

    // 连续快速切换后只有最后一次意图激活，活动 pane 可聚焦。
    await page.evaluate(() => {
      for (const name of ["知识库", "任务", "知识库", "任务"])
        document.querySelector<HTMLElement>(`[data-shell-rail-item][aria-label="${name}"]`)!.click();
    });
    await expect(leavingPane).toHaveCount(0, { timeout: 2_000 });
    await expect(activePane).toHaveAttribute("data-pane", "tasks");
    await expect(surface.locator(':scope > [data-layer="active"][inert]')).toHaveCount(0);
    await expect(page.getByTestId("task-list")).toBeVisible();
    const focusable = surface.locator('[data-layer="active"] :is(button, input, textarea, a[href]):visible').first();
    await focusable.focus();
    await expect(focusable).toBeFocused();

    expect(await motionRecords(page)).toEqual([]);
    // 系统减少动效：不创建脚本动画，直达终态。
    await page.emulateMedia({ reducedMotion: "reduce" });
    await motionRecords(page);
    await notesTab.click();
    await page.locator('[data-shell-rail-item][aria-label="任务"]').click();
    expect(await motionRecords(page)).toEqual([]);
    await expect(leavingPane).toHaveCount(0);
    await expect(activePane).toHaveAttribute("data-pane", "tasks");

    await tasksTab.click();
    await expect(tasksPane).toHaveAttribute("data-layer", "active");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("06 工作台导航：原栏拉宽，Esc 和按钮收回，切换模块后保留展开", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const trigger = page.getByTestId("workbench-nav-button");
    const rail = page.getByRole("navigation", { name: "功能图标栏" });
    const original = await rail.elementHandle();
    const before = (await rail.boundingBox())!.width;
    await trigger.click();
    await expect(page.getByTestId("workbench-drawer")).toHaveCount(0);
    await expect(rail).toHaveCSS("width", "192px");
    expect(await original.evaluate((node) => node.isConnected)).toBe(true);
    await expect(rail.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(rail.getByTestId("rail-module-home").getByText("工作台")).toHaveCSS("opacity", "1");
    await page.keyboard.press("Escape");
    await expect(rail).toHaveCSS("width", before + "px");
    await expect(trigger).toBeFocused();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await trigger.click();
    await expect(rail).toHaveCSS("width", "192px");
    await rail.getByTestId("rail-module-tasks").click();
    await expect(page.getByTestId("task-list")).toBeVisible();
    await expect(rail.getByTestId("rail-module-tasks")).toHaveAttribute("aria-current", "page");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await trigger.click();
    await expect(rail).toHaveCSS("width", before + "px");
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("能力网关：开放/关闭能力开关、不可开放的能力无开关；创建令牌只显示一次并可撤销；MCP 开关", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  seedPluginPreferences(vault, { safe: true, mcp: true });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByTestId("rail-module-mcp").click();
    const mcp = page.getByTestId("mcp-module");
    await expect(mcp).toBeVisible();
    const directory = mcp.getByRole("tab", { name: "工具目录", exact: true });
    await directory.click();
    const tools = mcp.getByTestId("mcp-tools");
    const filter = tools.getByRole("textbox", { name: "筛选能力", exact: true });
    await filter.fill("tasks.create");
    const row = tools.locator('[data-cap="tasks.create"]');
    await expect(row.getByRole("switch")).not.toBeChecked();
    const policyFile = path.join(vault, ".huhu/gateway/tool-access.json");
    expect(JSON.parse(readFileSync(policyFile, "utf8")).choices["tasks.create"]).toBe(false);
    await row.getByRole("switch").click();
    await expect.poll(() => JSON.parse(readFileSync(policyFile, "utf8")).choices["tasks.create"]).toBe(true);
    await expect(row.getByRole("switch")).toBeChecked();
    await expect(row.getByRole("switch")).toBeEnabled();
    await row.getByRole("switch").click();
    await expect.poll(() => JSON.parse(readFileSync(policyFile, "utf8")).choices["tasks.create"]).toBe(false);
    await expect(row.getByRole("switch")).not.toBeChecked();
    await filter.fill("access.keys.create");
    const internal = tools.locator('[data-cap="access.keys.create"]');
    await expect(internal).toContainText("不可开放");
    await expect(internal.getByRole("switch")).toHaveCount(0);
    await filter.fill("safe.accounts.reveal");
    const revealRow = tools.locator('[data-cap="safe.accounts.reveal"]');
    await expect(revealRow).toContainText("逐项开放");
    await expect(revealRow.getByRole("switch")).not.toBeChecked();
    await revealRow.getByRole("checkbox").check();
    await expect(page.getByRole("button", { name: "开放所选" })).toBeDisabled();
    await tools.getByRole("button", { name: "更多", exact: true }).click();
    await page
      .getByRole("menu", { name: "批量策略" })
      .getByRole("menuitem", { name: "开启插件全部 · safe", exact: true })
      .click();
    const batch = page.getByRole("dialog", { name: "开启插件全部 · safe" });
    await expect(batch).toContainText("safe.entries.list");
    await expect(batch).not.toContainText("safe.accounts.reveal");
    await batch.getByRole("button", { name: "取消" }).click();
    await revealRow.getByRole("switch").click();
    await expect(revealRow.getByRole("switch")).toBeChecked();
    await expect(revealRow.getByRole("switch")).toBeEnabled();
    await revealRow.getByRole("switch").click();
    await expect(revealRow.getByRole("switch")).not.toBeChecked();
    await expect(revealRow.getByRole("switch")).toBeEnabled();
    await page.getByTestId("rail-module-gateway").click();
    await page.getByRole("tab", { name: "服务端" }).click();
    await page.getByRole("button", { name: "网页与远程访问", exact: true }).click();
    await page.getByRole("button", { name: "创建密钥", exact: true }).click();
    const create = page.getByRole("dialog", { name: "创建访问密钥" });
    await create.getByLabel("名称").fill("自动化脚本");
    await create.getByLabel("用途").selectOption("tool");
    await create.getByRole("button", { name: "创建密钥" }).click();
    const fresh = page.getByRole("dialog", { name: "请保存访问密钥" });
    const token = await fresh.locator("code").innerText();
    expect(token.trim().length).toBeGreaterThan(0);
    await fresh.getByRole("button", { name: "完成" }).click();
    await expect(fresh).toBeHidden();
    expect(JSON.stringify(await call(page, "access.keys.list", {}))).not.toContain(token);
    const revoke = page.getByRole("button", { name: "撤销 自动化脚本", exact: true });
    await revoke.click();
    const confirmRevoke = page.getByRole("dialog", { name: "撤销「自动化脚本」？" });
    const cancelRevoke = confirmRevoke.getByRole("button", { name: "取消", exact: true });
    await cancelRevoke.click();
    await expect(confirmRevoke).toBeHidden();
    await expect(revoke).toBeVisible();
    await revoke.click();
    await confirmRevoke.getByRole("button", { name: "确认撤销", exact: true }).click();
    await expect(confirmRevoke).toBeHidden();
    await expect(revoke).toHaveCount(0);

    await page.getByRole("button", { name: "能力网关", exact: true }).first().click();
    await page.getByRole("tab", { name: "服务端" }).click();
    const tester = page.getByRole("group", { name: "开发者测试台", exact: true });
    const benchToggle = tester.getByRole("button", { name: "开发者测试台" });
    await expect(benchToggle).toHaveAttribute("aria-expanded", "false");
    await benchToggle.click();
    await expect(benchToggle).toHaveAttribute("aria-expanded", "true");
    const capabilityInput = tester.getByRole("textbox", { name: "测试台", exact: true });
    const check = tester.getByRole("button", { name: "检查", exact: true });
    await capabilityInput.fill("tasks.create");
    await check.click();
    await expect(page.getByTestId("bench-row").first()).toHaveAttribute("data-allowed", "false"); // 刚才关掉了
    await capabilityInput.fill("access.keys.create");
    await check.click();
    await expect(page.getByTestId("bench-row").first()).toContainText("永不对外");
    await capabilityInput.fill("no.such.cap");
    await check.click();
    await expect(page.getByTestId("bench-notfound")).toBeVisible();

    // 测试台：真实调用（桌面身份）；参数不是合法 JSON 时不能调用
    await expect(page.getByRole("dialog", { name: "启动 MCP 服务？" })).toHaveCount(0);
    await capabilityInput.click();
    await expect(capabilityInput).toBeFocused();
    await capabilityInput.press("ControlOrMeta+a");
    await page.keyboard.insertText("vault.info");
    await expect(capabilityInput).toHaveValue("vault.info");
    const args = tester.getByRole("textbox", { name: "调用参数 JSON" });
    await args.click();
    await expect(args).toBeFocused();
    await args.fill("{坏的");
    await expect(args).toHaveValue("{坏的");
    await expect(tester.getByText("不是合法的 JSON", { exact: true })).toBeVisible();
    await expect(page.getByTestId("bench-invoke")).toBeDisabled();
    await args.fill("{}");
    await page.getByTestId("bench-invoke").click();
    await expect(page.getByTestId("bench-result")).toHaveAttribute("data-ok", "true");
    await expect(page.getByTestId("bench-result")).toContainText("name");
    await page.getByTestId("rail-module-mcp").click();
    await mcp.getByRole("tab", { name: "服务与策略", exact: true }).click();
    const mcpToggle = mcp.getByRole("switch", { name: "启用 MCP 服务" });
    await expect(mcpToggle).not.toBeChecked();
    await mcpToggle.click();
    await page
      .getByRole("dialog", { name: "启动 MCP 服务？" })
      .getByRole("button", { name: "启动服务", exact: true })
      .click();
    await expect(mcpToggle).toBeChecked();
    await expect.poll(() => call(page, "host.status", {})).toMatchObject({ mcpEnabled: true });
    // 目录来自协议真实权限，先开放内置资源所依赖的能力。
    for (const capability of ["vault.indexEntries", "notes.list", "notes.read"]) {
      await call(page, "gateway.update", { capability, exposed: true });
    }
    await directory.click();
    await mcp.getByRole("tab", { name: "资源", exact: true }).click();
    await expect(page.getByTestId("mcp-resources")).toContainText("huhu://notes/recent");
    await mcp.getByRole("tab", { name: "资源模板", exact: true }).click();
    await expect(page.getByTestId("mcp-templates")).toContainText("huhu://notes/{id}");
    await mcp.getByRole("tab", { name: "提示词", exact: true }).click();
    await expect(page.getByTestId("mcp-prompts")).toContainText("knowledge-synthesis");
    await mcp.getByRole("tab", { name: "工具", exact: true }).click();
    await filter.fill("tasks.create");
    await expect(row).toBeVisible();
    await expect(row.getByRole("switch")).not.toBeChecked();
  } finally {
    await app.close();
    rmTree(vault);
  }
});

const pluginPreferences = (vault: string) => path.join(vault, ".huhu/plugins.json");
const pluginList = (page: Page) => call<PluginStatus[]>(page, "plugins.list", {});
const pluginRow = (page: Page, id: string) => page.getByTestId("plugin-row").and(page.locator(`[data-plugin="${id}"]`));
const railButton = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name, exact: true });
async function openPlugin(page: Page, id: string, origin = "builtin") {
  const center = railButton(page, "插件中心");
  if ((await center.getAttribute("aria-current")) !== "page") await center.click();
  await expect(center).toHaveAttribute("aria-current", "page");
  await page
    .getByRole("tablist", { name: "插件来源" })
    .getByRole("tab", { name: origin === "external" ? /^外部 / : /^内置 / })
    .click();
  await pluginRow(page, id).click();
  return page
    .getByTestId("plugin-center")
    .locator(`[data-pane="plugin:${id}"][data-layer="active"]`)
    .getByTestId("plugin-detail");
}

function samplePackage(
  folder: string,
  id: string,
  options: { defaultEnabled?: boolean; dependsOn?: string[]; permissions?: string[] } = {},
  marker?: string,
) {
  const version = "1.0.0";
  const manifest = JSON.stringify({
    id,
    title: id,
    description: "测试扩展",
    version,
    origin: "external",
    main: "main.mjs",
    ...options,
  });
  const script = marker
    ? `import { appendFileSync } from "node:fs";\nexport function activate() { appendFileSync(${JSON.stringify(marker)}, ${JSON.stringify(id + "\n")}); }\n`
    : "export function activate() {}\n";
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "huhu-plugin.json"), manifest);
  writeFileSync(path.join(folder, "main.mjs"), script);
  // Seed an already trusted two-file package before the first desktop launch.
  const digest = createHash("sha256")
    .update("huhu-plugin.json\0")
    .update(manifest)
    .update("\0main.mjs\0")
    .update(script)
    .update("\0")
    .digest("hex");
  return { version, digest: `${version}:${digest}` };
}

test("P04 三个清单的首次扫描与自然默认", async () => {
  test.setTimeout(55_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-plugin-scan-"));
  const marker = path.join(vault, "activation-counter.txt");
  const samples = [
    ["sample-default-on", true],
    ["sample-default-off", false],
    ["sample-default-omitted", undefined],
  ] as const;
  const records: Record<string, { version: string; installationId: string; grants: string[] }> = {};
  const trust: Record<string, string> = {};
  for (const [id, defaultEnabled] of samples) {
    const { version, digest } = samplePackage(
      path.join(vault, ".huhu/plugins/external", id, "1.0.0"),
      id,
      defaultEnabled === undefined ? {} : { defaultEnabled },
      marker,
    );
    records[id] = { version, installationId: randomUUID(), grants: [] };
    trust[id] = digest;
  }
  mkdirSync(path.join(vault, ".huhu/local"), { recursive: true });
  writeFileSync(path.join(vault, ".huhu/plugins/external.json"), JSON.stringify(records));
  writeFileSync(path.join(vault, ".huhu/local/external-trust.json"), JSON.stringify(trust));
  const activationLog = () => readFileSync(marker, "utf8").trim().split("\n");
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await engineReady(page);
    for (const [id, declared] of samples) {
      const enabled = declared === true;
      const details = await openPlugin(page, id, "external");
      await expect(details.getByRole("switch", { name: "在此资料库启用" })).toHaveAttribute(
        "aria-checked",
        String(enabled),
      );
      const state = {
        id,
        defaultEnabled: enabled,
        desiredEnabled: enabled,
        selectionSource: "default",
        runtimeState: enabled ? "active" : "inactive",
      };
      expect((await pluginList(page)).find((entry) => entry.id === id)).toMatchObject(state);
      const source = path.join(vault, ".huhu/plugins/external", id, "1.0.0");
      for (let scan = 0; scan < 2; scan += 1) {
        expect(await call(page, "plugins.inspect", { source })).toMatchObject({
          manifest: { id },
          contentDigest: trust[id],
        });
      }
    }
    await page.getByRole("button", { name: "huhu workbench 首页" }).click();
    await railButton(page, "插件中心").click();
    await page.getByRole("tab", { name: "发现插件" }).click();
    await expect(page.getByTestId("plugin-example")).toHaveCount(3);
    await expect.poll(activationLog).toEqual(["sample-default-on"]);
    expect(existsSync(pluginPreferences(vault))).toBe(false);
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("P38 全关后重新开启，P30 首屏等待权威列表，P08 两库选择隔离", async () => {
  test.setTimeout(75_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-plugin-off-"));
  const second = mkdtempSync(path.join(tmpdir(), "huhu-e2e-plugin-default-"));
  const ids = ["automations", "homecli", "ledger", "mail", "mcp", "notes", "safe", "ssh", "tasks", "versioning"];
  seedPluginPreferences(vault, Object.fromEntries(ids.map((id) => [id, false])));
  let app: ElectronApplication | undefined;
  try {
    app = await launch(vault);
    const page = await app.firstWindow();
    await engineReady(page);
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    await page.exposeFunction("holdPluginList", () => {
      entered.resolve();
      return release.promise;
    });
    await page.addInitScript(() => {
      const fetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        if (
          typeof input === "string" &&
          input.endsWith("/api/v1/call") &&
          typeof init?.body === "string" &&
          JSON.parse(init.body).capability === "plugins.list"
        ) {
          if (!("holdPluginList" in window) || typeof window.holdPluginList !== "function")
            throw new Error("插件列表暂停探针未安装");
          await window.holdPluginList();
        }
        return fetch(input, init);
      };
    });
    try {
      await page.reload();
      await entered.promise;
      await expect(railButton(page, "任务")).toHaveCount(0);
      await expect(page.locator('[data-instance-id="default-tasks"]')).toContainText("正在读取卡片目录");
      await railButton(page, "插件中心").click();
      await expect(page.getByTestId("plugin-loading")).toBeVisible();
      await expect(railButton(page, "设置")).toBeVisible();
    } finally {
      release.resolve();
    }
    expect(
      (await pluginList(page))
        .filter(({ origin }) => origin === "builtin")
        .map(({ id }) => id)
        .sort(),
    ).toEqual(ids);
    expect(
      (await pluginList(page)).every(
        ({ desiredEnabled, runtimeState }) => !desiredEnabled && runtimeState === "inactive",
      ),
    ).toBe(true);
    await expect(railButton(page, "知识库")).toHaveCount(0);
    await page.getByTestId("plugin-discover-open").click();
    await expect(page.getByTestId("plugin-example")).toHaveCount(3);
    await page.getByRole("button", { name: "返回插件中心" }).click();
    const notes = await openPlugin(page, "notes");
    await notes.getByRole("switch", { name: "在此资料库启用" }).click();
    await expect(railButton(page, "知识库")).toBeVisible();
    expect((await pluginList(page)).filter(({ desiredEnabled }) => desiredEnabled).map(({ id }) => id)).toEqual([
      "notes",
    ]);
    await app.close();
    app = await launch(second);
    const fresh = await app.firstWindow();
    await engineReady(fresh);
    const defaults = (await pluginList(fresh)).filter(({ origin }) => origin === "builtin");
    expect(defaults.map(({ id }) => id).sort()).toEqual(ids);
    for (const plugin of defaults) {
      const enabled = ["tasks", "automations", "notes", "mcp"].includes(plugin.id);
      expect(plugin).toMatchObject({
        defaultEnabled: enabled,
        desiredEnabled: enabled,
        selectionSource: "default",
        runtimeState: enabled ? "active" : "inactive",
      });
    }
    expect(existsSync(pluginPreferences(second))).toBe(false);
  } finally {
    await app?.close().catch(() => undefined);
    rmTree(vault);
    rmTree(second);
  }
});

test("P39 插件开关与后台计数", async () => {
  test.setTimeout(95_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-plugin-callback-"));
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await engineReady(page);
    const pinnedTasks = page.locator('[data-instance-id="default-tasks"]');
    const checkSurface = async (active: boolean) => {
      const results = page.getByRole("listbox", { name: "搜索结果" });
      const command = results
        .getByRole("option", { name: "新建任务", exact: true })
        .and(page.locator('[data-group="command"]'));
      const tasks = railButton(page, "任务");
      await expect(tasks).toHaveCount(active ? 1 : 0);
      await page.keyboard.press("ControlOrMeta+K");
      await page.getByLabel("搜索模块、命令和内容").fill("新建任务");
      await expect(results).toBeVisible();
      await expect(command).toHaveCount(active ? 1 : 0);
      if (active) {
        await command.click();
        const editor = page.getByRole("dialog", { name: "新建任务" });
        await expect(editor.getByLabel("任务名称")).toBeFocused();
        await editor.getByRole("button", { name: "取消", exact: true }).click();
        await expect(editor).toBeHidden();
      } else {
        await page.keyboard.press("Escape");
      }
      await page.getByRole("button", { name: "huhu workbench 首页" }).click();
      await expect(pinnedTasks).toBeVisible();
      const card = pinnedTasks.getByTestId("card-tasks");
      if (active) {
        await expect(card).toBeVisible();
        await tasks.click();
        await expect(page.getByTestId("tasks-module")).toBeVisible();
        expect(await call(page, "tasks.list", {})).toEqual(
          expect.arrayContaining([expect.objectContaining({ title: "启停计数任务" })]),
        );
      } else {
        await expect(card).toHaveCount(0);
        await expect(pinnedTasks).toContainText("卡片所需的插件已停用");
        await expect(call(page, "tasks.list", {})).rejects.toThrow("PLUGIN_DISABLED");
      }
    };
    await exerciseTaskReminderLifecycle(
      page,
      async (enabled) => {
        const detail = await openPlugin(page, "tasks");
        await detail.getByRole("switch", { name: "在此资料库启用" }).click();
        await expect
          .poll(async () => (await pluginList(page)).find(({ id }) => id === "tasks"))
          .toMatchObject({ desiredEnabled: enabled, runtimeState: enabled ? "active" : "inactive" });
        await checkSurface(enabled);
      },
      () => checkSurface(true),
    );
  } finally {
    await app.close();
    rmTree(vault);
  }
});

test("P42 旧 Vault 重开与恢复默认", async () => {
  test.setTimeout(80_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-plugin-old-"));
  const fixtures = [
    ["old-default-on", true, false],
    ["old-default-off", false, true],
  ] as const;
  const records: Record<string, { version: string; installationId: string; grants: string[]; enabled: boolean }> = {};
  const trust: Record<string, string> = {};
  const protectedPaths: string[] = [];
  for (const [id, defaultEnabled, enabled] of fixtures) {
    const dir = path.join(vault, ".huhu/plugins/external", id, "1.0.0");
    const { version, digest } = samplePackage(dir, id, { defaultEnabled, permissions: ["notes.write"] });
    records[id] = { version, installationId: randomUUID(), grants: ["notes.write"], enabled };
    trust[id] = digest;
    const data = path.join(vault, ".huhu/plugins/data", id);
    mkdirSync(data, { recursive: true });
    writeFileSync(path.join(data, "business.txt"), id);
    protectedPaths.push(
      path.join(dir, "main.mjs"),
      path.join(dir, "huhu-plugin.json"),
      path.join(data, "business.txt"),
    );
  }
  const external = path.join(vault, ".huhu/plugins/external.json");
  const device = path.join(vault, ".huhu/local/external-trust.json");
  mkdirSync(path.dirname(device), { recursive: true });
  writeFileSync(external, JSON.stringify(records, null, 2));
  writeFileSync(device, JSON.stringify(trust, null, 2));
  const preferences = pluginPreferences(vault);
  const old = Buffer.from(
    JSON.stringify({ builtin: { notes: { enabled: false }, ledger: { enabled: true } } }, null, 2) + "\n",
  );
  writeFileSync(preferences, old);
  const noteFile = path.join(vault, "旧 Vault 笔记.md");
  writeFileSync(noteFile, "# 旧 Vault 数据\n\n原始正文。\n");
  protectedPaths.push(external, device, noteFile);
  const snapshot = new Map(protectedPaths.map((file) => [file, readFileSync(file)]));
  const verifyBytes = () => {
    for (const [file, bytes] of snapshot) expect(readFileSync(file), path.relative(vault, file)).toEqual(bytes);
  };
  const verifyDefault = async (page: Page, readOnly = false) => {
    await engineReady(page);
    expect(await call(page, "vault.info", {})).toMatchObject({ readOnly });
    const list = await pluginList(page);
    expect(list).toContainEqual(
      expect.objectContaining({ id: "notes", selectionSource: "default", desiredEnabled: true }),
    );
    expect(list).toContainEqual(
      expect.objectContaining({ id: "ledger", selectionSource: "default", desiredEnabled: false }),
    );
    expect(list).toContainEqual(
      expect.objectContaining({
        id: "old-default-on",
        selectionSource: "default",
        desiredEnabled: true,
        runtimeState: readOnly ? "inactive" : "active",
        ...(readOnly && { reasonCode: "read-only" }),
      }),
    );
    expect(list).toContainEqual(
      expect.objectContaining({
        id: "old-default-off",
        selectionSource: "default",
        desiredEnabled: false,
        runtimeState: "inactive",
      }),
    );
    expect(await call(page, "plugins.preferences.status", {})).toEqual({ state: "unrecognized", revision: 0 });
    expect(readFileSync(preferences)).toEqual(old);
    verifyBytes();
  };
  let app: ElectronApplication | undefined;
  try {
    for (const readOnly of [false, true, false]) {
      app = readOnly ? await launchBare() : await launch(vault);
      const page = await app.firstWindow();
      if (readOnly) {
        expect(
          await page.evaluate(
            (directory) => window.huhuHost.vault.open(directory, { kind: "open", readOnly: true }),
            vault,
          ),
        ).toEqual({ ok: true });
        await page.reload();
      }
      await verifyDefault(page, readOnly);
      await app.close();
      app = undefined;
      verifyBytes();
      expect(readFileSync(preferences)).toEqual(old);
    }
    app = await launch(vault);
    const page = await app.firstWindow();
    await engineReady(page);
    const notes = await openPlugin(page, "notes");
    await notes.getByRole("switch", { name: "在此资料库启用" }).click();
    await expect.poll(() => JSON.parse(readFileSync(preferences, "utf8")).overrides?.notes?.enabled).toBe(false);
    expect(JSON.parse(readFileSync(preferences, "utf8"))).not.toHaveProperty("builtin");
    await notes.getByTestId("plugin-restore").click();
    await page.getByTestId("plugin-restore-confirm").click();
    await expect
      .poll(() => pluginList(page).then((list) => list.find(({ id }) => id === "notes")))
      .toMatchObject({ selectionSource: "default", desiredEnabled: true });
    expect(JSON.parse(readFileSync(preferences, "utf8")).overrides).toEqual({});
    verifyBytes();
  } finally {
    await app?.close().catch(() => undefined);
    rmTree(vault);
  }
});

test("P29 确认依赖与外部内容，过期摘要必须重新核对", async () => {
  test.setTimeout(65_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-plugin-confirm-"));
  const source = mkdtempSync(path.join(tmpdir(), "huhu-e2e-plugin-source-"));
  const id = "review-extension";
  samplePackage(source, id, { dependsOn: ["ledger"] });
  const app = await launch(vault);
  try {
    const page = await app.firstWindow();
    await engineReady(page);
    await stubPick(app, source);
    await railButton(page, "插件中心").click();
    await page.getByRole("tab", { name: "发现插件" }).click();
    await page.getByTestId("plugin-install-folder").click();
    const preview = page.getByTestId("plugin-permission-dialog");
    const digest = preview.getByTestId("plugin-install-digest");
    await expect(digest).toBeVisible();
    const stale = await digest.textContent();
    writeFileSync(path.join(source, "main.mjs"), "export function activate() {}\n// current\n");
    await preview.getByTestId("plugin-install-confirm").click();
    await expect(preview.getByTestId("plugin-install-preview-updated")).toBeVisible();
    await expect(digest).not.toHaveText(stale ?? "");
    expect((await pluginList(page)).some((status) => status.id === id)).toBe(false);
    expect(existsSync(pluginPreferences(vault))).toBe(false);
    await preview.getByTestId("plugin-install-confirm").click();
    const detail = page.getByTestId("plugin-detail");
    await expect(detail).toContainText(id);
    const toggle = detail.getByRole("switch", { name: "在此资料库启用" });
    const review = page.getByTestId("plugin-confirm");
    await toggle.click();
    await expect(review.getByTestId("plugin-also-enable")).toContainText("账本");
    await review.getByRole("button", { name: "取消" }).click();
    await expect(toggle).toBeFocused();
    expect(existsSync(pluginPreferences(vault))).toBe(false);
    await toggle.click();
    await review.getByTestId("plugin-dependency-confirm").click();
    await expect
      .poll(async () => (await pluginList(page)).filter(({ id: key }) => key === "ledger" || key === id))
      .toEqual(
        expect.arrayContaining(
          ["ledger", id].map((key) =>
            expect.objectContaining({ id: key, desiredEnabled: true, runtimeState: "active" }),
          ),
        ),
      );

    const ledger = await openPlugin(page, "ledger");
    const ledgerToggle = ledger.getByRole("switch", { name: "在此资料库启用" });
    await ledgerToggle.click();
    await expect(review.getByTestId("plugin-also-disable")).toContainText(id);
    await review.getByRole("button", { name: "取消" }).click();
    await expect(ledgerToggle).toHaveAttribute("aria-checked", "true");
    await ledgerToggle.click();
    await review.getByTestId("plugin-dependency-confirm").click();
    await expect
      .poll(async () => (await pluginList(page)).find((entry) => entry.id === id))
      .toMatchObject({ desiredEnabled: true, runtimeState: "inactive", reasonCode: "dependency-disabled" });

    const installed = path.join(vault, ".huhu/plugins/external", id, "1.0.0", "main.mjs");
    await ledgerToggle.click();
    await expect
      .poll(async () => (await pluginList(page)).find((entry) => entry.id === id))
      .toMatchObject({ runtimeState: "active" });
    const extension = await openPlugin(page, id, "external");
    await extension.getByRole("switch", { name: "在此资料库启用" }).click();
    await expect
      .poll(async () => (await pluginList(page)).find((entry) => entry.id === id))
      .toMatchObject({ runtimeState: "inactive", desiredEnabled: false });
    writeFileSync(installed, "export function activate() {}\n// changed after install\n");
    await extension.getByRole("switch", { name: "在此资料库启用" }).click();
    const trust = page.getByTestId("plugin-trust-dialog");
    await expect(trust.getByTestId("plugin-trust-digest")).toBeVisible();
    const firstDigest = await trust.getByTestId("plugin-trust-digest").textContent();
    writeFileSync(installed, "export function activate() {}\n// changed again\n");
    await trust.getByTestId("plugin-trust-confirm").click();
    await expect(trust.getByTestId("plugin-trust-updated")).toBeVisible();
    await expect(trust.getByTestId("plugin-trust-digest")).not.toHaveText(firstDigest ?? "");
    await trust.getByTestId("plugin-trust-confirm").click();
    await expect
      .poll(async () => (await pluginList(page)).find((entry) => entry.id === id))
      .toMatchObject({ desiredEnabled: true, runtimeState: "active" });
  } finally {
    await app.close();
    rmTree(vault);
    rmTree(source);
  }
});
