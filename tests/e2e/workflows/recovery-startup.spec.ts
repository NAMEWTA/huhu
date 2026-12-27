import { expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { openApp, rmTree, root } from "../helpers/launch.js";
import { randomUUID } from "node:crypto";
import type { PlanRef, TaskDto } from "../../../packages/contracts/src/index.js";
import { call, engineReady, waitForVaultSwitch } from "../knowledge/session-slow-bridge.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";

function listen(server: Server, port = 0): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.removeListener("error", reject);
      resolve((server.address() as { port: number }).port);
    });
  });
}

async function closeServer(server: Server) {
  if (!server.listening) return;
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
}

// Serve the already built desktop renderer, not a fixture HTML pretending to
// be a recovered workbench. The original trusted development URL never changes.
function desktopRenderer(directory: string, address: string) {
  const types: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript",
    ".mjs": "application/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".wasm": "application/wasm",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".ttf": "font/ttf",
    ".png": "image/png",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
  };
  return createServer((request, response) => {
    void (async () => {
      try {
        const route = decodeURIComponent(new URL(request.url ?? "/", address).pathname);
        const target = path.resolve(directory, route === "/" ? "desktop.html" : "." + route);
        const relative = path.relative(directory, target);
        if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
          response.writeHead(404).end();
          return;
        }
        const bytes = await readFile(target);
        response
          .writeHead(200, {
            "content-type": types[path.extname(target)] ?? "application/octet-stream",
            "cache-control": "no-store",
          })
          .end(bytes);
      } catch {
        response.writeHead(404).end();
      }
    })();
  });
}

type RecoveryChoice = {
  buttons: string[];
  defaultId: number | undefined;
  cancelId: number | undefined;
  unknownSave: boolean;
  failedRetry: boolean;
};
const choices = ["保留窗口", "重新加载工作台", "未确认保存，仍关闭"];
const expectedChoice = (failedRetry = false) => ({
  buttons: choices,
  defaultId: 0,
  cancelId: 0,
  unknownSave: true,
  failedRetry,
});

// The native OS dialog is not a Playwright DOM element. Intercept only its final
// answer at the Electron boundary; use the actual BrowserWindow.close()/app.quit(),
// and observe the exact native options and real renderer navigation/failure.
async function chooseClose(
  app: ElectronApplication,
  choice: 0 | 1 | 2,
  address: string,
  action: "close" | "quit" = "close",
) {
  return app.evaluate(
    ({ BrowserWindow, dialog, app }, { choice, address, action }) =>
      new Promise<RecoveryChoice>((resolve, reject) => {
        const win = BrowserWindow.getAllWindows()[0]!;
        const original = dialog.showMessageBox;
        let receipt: Omit<RecoveryChoice, "failedRetry"> | undefined;
        const restore = () => {
          clearTimeout(timeout);
          if (!win.isDestroyed()) win.webContents.removeListener("did-fail-load", failed);
          dialog.showMessageBox = original;
        };
        const finish = (failedRetry: boolean) => {
          restore();
          if (receipt) resolve({ ...receipt, failedRetry });
          else reject(new Error("未观察到实际恢复页关窗选项"));
        };
        const failed = (_e: Electron.Event, code: number, _desc: string, url: string, main: boolean) => {
          if (choice === 1 && receipt && main && code !== -3 && url === address) setImmediate(() => finish(true));
        };
        const timeout = setTimeout(() => {
          restore();
          reject(new Error("未观察到真实恢复页关闭选择或重载失败"));
        }, 15_000);
        win.webContents.on("did-fail-load", failed);
        dialog.showMessageBox = (async (_win: Electron.BrowserWindow, options: Electron.MessageBoxOptions) => {
          receipt = {
            buttons: options.buttons ?? [],
            defaultId: options.defaultId,
            cancelId: options.cancelId,
            unknownSave: /无法确认保存结果/.test(options.detail ?? ""),
          };
          if (choice === 0) setImmediate(() => finish(false));
          if (choice === 2) finish(false);
          return { response: choice, checkboxChecked: false };
        }) as typeof dialog.showMessageBox;
        if (action === "close") win.close();
        else app.quit();
      }),
    { choice, address, action },
  );
}

async function expectNativeClose(app: ElectronApplication, closed: Promise<unknown>) {
  // macOS normally keeps an application alive after its final native window closes.
  if (process.platform === "darwin")
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(0);
  else await closed;
}

test("startup failure without an opened vault offers all recovery choices and retries the original real renderer", async () => {
  test.setTimeout(120_000);
  const directory = mkdtempSync(path.join(tmpdir(), "huhu-recovery-empty-"));
  const missing = path.join(directory, "not-a-vault");
  const rendererRoot = path.resolve(root, "out", "renderer");
  expect(existsSync(path.join(rendererRoot, "desktop.html"))).toBe(true);
  const reservation = createServer();
  const port = await listen(reservation);
  await closeServer(reservation);
  const origin = `http://127.0.0.1:${port}/`;
  const address = new URL("/desktop.html", origin).href;
  const renderer = desktopRenderer(rendererRoot, origin);
  const desktop = await openApp({ ELECTRON_RENDERER_URL: origin, HUHU_VAULT: missing });
  const { app, page } = desktop;
  const recovery = page.getByRole("heading", { name: "HUHU 无法加载界面" });
  const retry = page.getByRole("link", { name: "重新加载工作台" });
  try {
    await expect(recovery).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("window-titlebar")).toHaveCount(1);
    expect(existsSync(missing)).toBe(false);
    await expect(retry).toHaveAttribute("href", address);

    // The first witness is the real missing-Vault native X. The old code
    // bypasses the dialog entirely in this state and closes the window.
    expect(await chooseClose(app, 0, address)).toEqual(expectedChoice());
    await expect(recovery).toBeVisible();
    expect(await page.evaluate(() => typeof window.huhuHost)).toBe("undefined");
    expect(await chooseClose(app, 1, address)).toEqual(expectedChoice(true));
    await expect(recovery).toBeVisible();
    await expect(retry).toHaveAttribute("href", address);
    expect(await chooseClose(app, 0, address, "quit")).toEqual(expectedChoice());
    await expect(recovery).toBeVisible();
    // A failed explicit reload during an app-level quit must cancel the old
    // confirmation and show the same usable independent recovery document again.
    expect(await chooseClose(app, 1, address, "quit")).toEqual(expectedChoice(true));
    await expect(recovery).toBeVisible();
    await expect(retry).toHaveAttribute("href", address);
    expect(await page.evaluate(() => typeof window.huhuHost)).toBe("undefined");
    expect(existsSync(missing)).toBe(false);

    await listen(renderer, port);
    await retry.click();
    await expect(page.getByTestId("vault-open")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("vault-error")).toContainText("指定的资料库目录不可用");
    expect(page.url()).toBe(address);
    expect(await page.evaluate(() => !!window.huhuHost?.windowChrome)).toBe(true);
    expect(existsSync(missing)).toBe(false);

    await closeServer(renderer);
    await page.reload().catch(() => undefined);
    await expect(recovery).toBeVisible({ timeout: 20_000 });
    await expect(retry).toHaveAttribute("href", address);
    const closed = app.waitForEvent("close", { timeout: 10_000 });
    void closed.catch(() => undefined);
    expect(await chooseClose(app, 2, address, "quit")).toEqual(expectedChoice());
    await closed;
    expect(existsSync(missing)).toBe(false);
  } finally {
    await closeServer(renderer);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.destroy()).catch(() => undefined);
    await desktop.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

const openPlanPane = (page: Page) => page.locator('dialog[data-testid="plan-pane"][open]');
const automationTab = (page: Page) => page.getByTestId("workbench-tabs").locator('[data-strip-tab="automations"]');

async function expectNoPlan(page: Page) {
  await expect(openPlanPane(page)).toHaveCount(0);
  await expect(page).toHaveURL(
    (url) => !url.searchParams.has("automation-plan") && !url.searchParams.has("automation-vault"),
  );
}

async function expectHome(page: Page) {
  await expect(page.getByTestId("home-dashboard")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("rail-module-home")).toHaveAttribute("aria-current", "page");
  await expectNoPlan(page);
}

async function openReminderPlan(page: Page, parked = false) {
  await engineReady(page);
  const task = await call<TaskDto>(page, "tasks.create", { title: "A17 恢复深链夹具" });
  const { plan } = await call<{ plan: PlanRef }>(page, "automations.plans.createUser", {
    actionId: "tasks.todo.remind",
    target: { kind: "task", id: task.id },
    trigger: { kind: "once", at: "2099-04-25T11:03:00.000Z" },
    params: {},
    intent: "enabled",
    intentId: randomUUID(),
  });
  if (parked) {
    await openModuleFromDrawer(page, "自动化");
    await expect(page.getByTestId("plan-directory")).toBeVisible();
    await expectNoPlan(page);
  }
  await openModuleFromDrawer(page, "任务");
  await page.getByRole("button", { name: "打开任务 " + task.title, exact: true }).click();
  await page.getByTestId("task-reminders").click();
  const reminders = page.getByTestId("detail-reminders");
  await expect(reminders.locator(`[data-plan-id="${plan.planId}"]`)).toBeVisible();
  if (parked) {
    await expect(automationTab(page)).toHaveAttribute("aria-selected", "false");
    await expect(page.getByTestId("plan-directory")).toBeAttached();
  }
  await reminders.getByRole("button", { name: "在自动化中查看", exact: true }).click();
  const detail = openPlanPane(page).getByTestId("rule-detail");
  await expect(detail).toBeVisible({ timeout: 20_000 });
  await expect(detail).toContainText(task.title);
  // This URL comes from the real product navigation, never history injection.
  const target = page.url();
  expect(new URL(target).searchParams.get("automation-plan")).toBe(plan.planId);
  expect(new URL(target).searchParams.get("automation-vault")).toBeTruthy();
  return { task, target, detail };
}

test("已开 Vault 的真实提醒深链崩溃后，无桥接页保留原目标，原生关闭只接受明确放弃", async () => {
  test.setTimeout(150_000);
  const desktop = await openApp();
  const { app, page } = desktop;
  try {
    const { task, target } = await openReminderPlan(page);
    const observe = (phase: "recovery" | "workbench") =>
      app.evaluate(
        ({ BrowserWindow }, { phase, target }) => {
          const contents = BrowserWindow.getAllWindows()[0]?.webContents;
          if (!contents || contents.isDestroyed()) return { missing: true };
          // forcefullyCrashRenderer() can return before isCrashed() changes.
          // Never send executeJavaScript to the outgoing frame: its reply may never arrive.
          const url = contents.getURL();
          const recoveryPage = url.startsWith("data:text/html");
          const originalTarget = url === target;
          const crashed = contents.isCrashed();
          const loading = contents.isLoading();
          if (crashed || loading || !(phase === "recovery" ? recoveryPage : originalTarget))
            return { recoveryPage, originalTarget, crashed, loading };
          return contents.mainFrame.executeJavaScript(`({
            recovery: document.querySelector("h1")?.textContent === "HUHU 无法加载界面",
            exited: document.querySelector("main p")?.textContent?.includes("工作台进程已退出"),
            bridge: typeof window.huhuHost,
            retry: document.querySelector("main a")?.href ?? null,
            engine: document.querySelector('[data-testid="engine-state"]')?.textContent,
            detail: Array.from(document.querySelectorAll('dialog[data-testid="plan-pane"][open] [data-testid="rule-detail"]'))
              .find(node => !node.closest('[hidden], [inert], [aria-hidden="true"]') &&
                node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
                node.offsetWidth > 0 && node.offsetHeight > 0)?.innerText,
            titlebars: document.querySelectorAll('[data-testid="window-titlebar"]').length,
            address: location.href,
          })`);
        },
        { phase, target },
      );
    const expectRecovery = () =>
      expect
        .poll(() => observe("recovery"), { timeout: 20_000 })
        .toMatchObject({ recovery: true, exited: true, bridge: "undefined", retry: target, titlebars: 1 });
    const crash = () =>
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.forcefullyCrashRenderer());
    await crash();
    await expectRecovery();
    expect(await chooseClose(app, 0, target)).toEqual(expectedChoice());
    await expectRecovery();
    // Playwright keeps the original Page crashed. Read only the real link geometry
    // and click through Electron's native input, not a DOM .click() or a fake bridge.
    await app.evaluate(async ({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      const target: unknown = await win.webContents.mainFrame.executeJavaScript(`(() => {
        const r = document.querySelector("main a").getBoundingClientRect();
        return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
      })()`);
      if (
        !target ||
        typeof target !== "object" ||
        !("x" in target) ||
        !("y" in target) ||
        typeof target.x !== "number" ||
        typeof target.y !== "number" ||
        !Number.isFinite(target.x) ||
        !Number.isFinite(target.y)
      )
        throw new Error("恢复链接未返回真实坐标");
      const { x, y } = target;
      win.focus();
      win.webContents.sendInputEvent({ type: "mouseDown", x, y, button: "left", clickCount: 1 });
      win.webContents.sendInputEvent({ type: "mouseUp", x, y, button: "left", clickCount: 1 });
    });
    await expect
      .poll(() => observe("workbench"), { timeout: 20_000 })
      .toMatchObject({
        recovery: false,
        bridge: "object",
        engine: "引擎就绪",
        address: target,
        detail: expect.stringContaining(task.title),
      });
    await crash();
    await expectRecovery();
    const closed = app.waitForEvent("close", { timeout: 10_000 });
    void closed.catch(() => undefined);
    expect(await chooseClose(app, 2, target)).toEqual(expectedChoice());
    await expectNativeClose(app, closed);
  } finally {
    await app
      .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((win) => win.destroy()))
      .catch(() => undefined);
    await desktop.close();
  }
});

test("A17 桌面停放的自动化标签接收任务提醒，离开清空链接，返回恢复计划，关闭后重载停在首页", async () => {
  const desktop = await openApp();
  const { page } = desktop;
  try {
    const { task, target, detail } = await openReminderPlan(page, true);
    const tab = automationTab(page);
    const returnHome = async () => {
      await detail.getByRole("button", { name: "打开来源任务", exact: true }).click();
      const source = page.getByTestId("task-detail");
      await expect(source).toBeVisible();
      await expect(source).toHaveAttribute("data-detail-task-id", task.id);
      await expectNoPlan(page);
      await page.getByTestId("rail-module-home").click();
      await expectHome(page);
      await expect(tab).toHaveAttribute("aria-selected", "false");
    };
    await returnHome();
    await tab.click();
    await expect(detail).toBeVisible();
    await expect(detail).toContainText(task.title);
    await expect(page).toHaveURL(target);
    await returnHome();
    await tab.hover();
    await page.getByRole("button", { name: "关闭自动化标签", exact: true }).click();
    await expect(tab).toHaveCount(0);
    await expectHome(page);
    await page.reload();
    await engineReady(page);
    await expectHome(page);
    await expect(tab).toHaveCount(0);
  } finally {
    await desktop.close();
  }
});

test("A17 桌面计划进入触发记录后清空普通计划链接，返回同一详情恢复链接", async () => {
  const desktop = await openApp();
  const { page } = desktop;
  try {
    const { task, target, detail } = await openReminderPlan(page);
    await detail.getByRole("button", { name: "查看触发记录", exact: true }).click();
    await expect(page.getByRole("heading", { name: "触发记录", exact: true })).toBeVisible();
    await expectNoPlan(page);
    await page.getByRole("button", { name: "返回计划详情", exact: true }).click();
    await expect(detail).toBeVisible();
    await expect(detail).toContainText(task.title);
    await expect(page).toHaveURL(target);
  } finally {
    await desktop.close();
  }
});

test("A17 桌面计划详情打开时显式切库 A→B→A，旧计划链接不跨库，重载不抢回页面", async () => {
  const desktop = await openApp();
  const { page, vault } = desktop;
  const other = mkdtempSync(path.join(tmpdir(), "huhu-recovery-other-"));
  try {
    const { target } = await openReminderPlan(page);
    const originalId = new URL(target).searchParams.get("automation-vault");
    const currentId = async () => (await call<{ id: string }>(page, "vault.info", { view: "metadata" })).id;
    expect(await currentId()).toBe(originalId);
    // The native plan drawer prevents interacting with the title bar. Open the other Vault
    // through the desktop bridge, then load the real renderer with the outgoing URL intact.
    expect(await page.evaluate((next) => window.huhuHost.vault.open(next, { kind: "new" }), other)).toMatchObject({
      ok: true,
    });
    await page.reload();
    await waitForVaultSwitch(page, other);
    expect(await currentId()).not.toBe(originalId);
    await expectHome(page);
    await page.getByRole("button", { name: "切换资料库", exact: true }).click();
    await page
      .getByTestId("vault-recent-item")
      .filter({ hasText: path.basename(vault) })
      .click();
    await waitForVaultSwitch(page, vault);
    expect(await currentId()).toBe(originalId);
    await expectHome(page);
    await page.reload();
    await engineReady(page);
    await expectHome(page);
    await expect(automationTab(page)).toHaveCount(0);
  } finally {
    try {
      await desktop.close();
    } finally {
      rmTree(other);
    }
  }
});

test("正常无库启动页保持原本的无稿退出，不误归为崩溃恢复", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "huhu-recovery-normal-launch-"));
  const missing = path.join(directory, "not-a-vault");
  const desktop = await openApp({ HUHU_VAULT: missing });
  const { app, page } = desktop;
  try {
    await expect(page.getByTestId("vault-open")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("vault-error")).toContainText("指定的资料库目录不可用");
    expect(await page.evaluate(() => typeof window.huhuHost)).toBe("object");
    const closed = app.waitForEvent("close", { timeout: 10_000 });
    void closed.catch(() => undefined);
    await app.evaluate(({ app, dialog }) => {
      // Any accidental recovery confirmation chooses keep; only the ordinary
      // launch's actual no-confirmation quit can satisfy the close event below.
      dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as typeof dialog.showMessageBox;
      setImmediate(() => app.quit());
    });
    await closed;
    expect(existsSync(missing)).toBe(false);
  } finally {
    await desktop.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
