import { chromium, expect, test, type Browser, type ElectronApplication, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type {
  AccessKeyCreateResult,
  CapabilityResult,
  HostAccessStatus,
  PluginStatus,
  WorkbenchAccessKey,
} from "../../../packages/contracts/src/index.js";
import { openCandidateDesktop, withFixtureCleanup } from "../helpers/candidate-desktop.js";
import { candidatePackage, disposeCandidate } from "../helpers/candidate-package.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const edge =
  process.platform === "win32"
    ? path.join(
        process.env["ProgramFiles(x86)"] ?? "C:/Program Files (x86)",
        "Microsoft",
        "Edge",
        "Application",
        "msedge.exe",
      )
    : "";
const browserBinary = [chromium.executablePath(), edge].find((file) => file && existsSync(file));
const noteName = "桌面与 Web 联验.md";
const otherNoteName = "旁路文档.md";
const original = "# 桌面与 Web 联验\n\n桌面初始正文\n";
const otherOriginal = "# 旁路文档\n\n其他文件的原始正文\n";
const menuEdit = "经应用菜单保存的联验正文";
const browserEdit = "浏览器刷新后写入的正文";
const desktopEdit = "桌面收到后继续写入的正文";
const prose = (page: Page) => page.getByTestId("markdown-editor").locator(".ProseMirror");

const packaged = process.env["HUHU_WEB_SHARE_ACCEPTANCE"] === "1";
test.use({ trace: "off", screenshot: "off", video: "off" });
test.afterAll(disposeCandidate);

async function openSharedApp(options: Parameters<typeof openCandidateDesktop>[0]) {
  if (packaged) return openCandidateDesktop(options);
  return {
    ...(await openApp(options.vault ? { HUHU_VAULT: options.vault } : {}, options.prepareVault)),
    confirmEngine: undefined,
    confirmRestartedEngine: undefined,
  };
}

async function visitWebKey(page: Page, link: string, origin: string) {
  try {
    const target = new URL(link);
    if (target.origin === "null" || target.origin !== origin) throw new Error("Web Key 链接的访问来源不符");
    await page.goto(link);
  } catch {
    throw new Error("无法打开测试 Web Key 链接");
  }
}

async function openNote(page: Page) {
  if (!(await page.getByTestId("notes-module").isVisible()))
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  await page.getByTestId("notes-section-all").click();
  await treeItem(page, noteName).click();
}

async function openSettings(page: Page) {
  const button = page
    .getByRole("navigation", { name: "功能图标栏" })
    .getByRole("button", { name: "设置", exact: true });
  if ((await button.getAttribute("aria-current")) !== "page") await button.click();
  await expect(button).toHaveAttribute("aria-current", "page");
}

async function openAutosaveSettings(page: Page) {
  await openSettings(page);
  await page.getByTestId("settings-nav-editor").click();
  const autosave = page.getByRole("switch", { name: "自动保存" });
  await expect(autosave).toBeVisible();
  return autosave;
}

async function saveFromAppMenu(app: ElectronApplication, page: Page) {
  if (process.platform !== "darwin") {
    // Capture the real Electron menu so Playwright can activate its native item.
    await app.evaluate(({ Menu }) => {
      const popup = Menu.prototype.popup;
      Menu.prototype.popup = function (options) {
        Menu.prototype.popup = popup;
        if (options?.window) Reflect.set(options.window, "__huhuTestMenu", this);
        options?.callback?.();
      };
    });
    await page.getByTestId("app-menu-button").click();
  }
  const activate = (click: boolean) =>
    app.evaluate(({ BrowserWindow, Menu }, shouldClick) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      const menu =
        process.platform === "darwin"
          ? Menu.getApplicationMenu()
          : (Reflect.get(win, "__huhuTestMenu") as ReturnType<typeof Menu.getApplicationMenu>);
      const item = menu?.items.find(({ label }) => label === "文件")?.submenu?.getMenuItemById("huhu-document-save");
      if (!item || item.label !== "保存当前文档" || !item.enabled) return false;
      if (shouldClick) item.click({}, win, win.webContents);
      return true;
    }, click);
  await expect.poll(() => activate(false)).toBe(true);
  expect(await activate(true)).toBe(true);
}

test("#19 10 桌面、获邀 Web、CLI 和 MCP SDK 发现同一 homecli 工作区并按入口撤权", async () => {
  test.skip(!browserBinary, "当前环境未安装 Playwright Chromium 或 Microsoft Edge");
  test.setTimeout(75_000);
  const desktop = await openSharedApp({
    identityAttachment: "homecli-cutover-identity",
    prepareVault: withPluginChoices({ homecli: true, mcp: true }),
  });
  let browser: Browser | undefined;
  let sdk: { close(): Promise<void> } | undefined;
  await withFixtureCleanup(async () => {
    await engineReady(desktop.page);
    const root = mkdtempSync(path.join(desktop.vault, "homecli-shared-"));
    const { id } = await call<{ id: string }>(desktop.page, "homecli.workspaces.local.save", {
      name: "共用工作区",
      root,
    });
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "工作区联验");
    browser = await chromium.launch({ executablePath: browserBinary!, headless: true });
    const web = await browser.newPage();
    await connectWebWorkbench(web, access.link);
    for (const page of [desktop.page, web]) {
      await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
      await expect(page.getByTestId("homecli-space-item").filter({ hasText: "共用工作区" })).toHaveAttribute(
        "data-space-id",
        id,
      );
      await expect(page.getByRole("button", { name: "Agent CLI", exact: true })).toHaveCount(0);
    }
    const capability = "homecli.workspaces.local.list";
    const mcpName = capability.replaceAll(".", "_");
    await call(desktop.page, "gateway.update", { capability, exposed: true });
    const { token } = await call<{ token: string }>(desktop.page, "access.keys.create", {
      purpose: "tool",
      name: "homecli cutover",
    });
    await call(desktop.page, "gateway.mcp.update", { enabled: true });
    const cli = packaged
      ? path.join((await candidatePackage()).resources, "cli", "cli.mjs")
      : path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
    const invokeCli = async (...args: string[]) => {
      const { stdout } = await promisify(execFile)(process.execPath, [
        cli,
        ...args,
        "--vault",
        desktop.vault,
        "--json",
      ]);
      return JSON.parse(stdout);
    };
    expect(await invokeCli("capabilities", "list")).toMatchObject({
      ok: true,
      data: expect.arrayContaining([expect.objectContaining({ name: capability })]),
    });
    const spaces = expect.arrayContaining([expect.objectContaining({ id, name: "共用工作区" })]);
    expect(await invokeCli("call", capability, "--input-json", "{}")).toMatchObject({ ok: true, data: spaces });
    const resolve = createRequire(new URL("../../../packages/kernel/package.json", import.meta.url)).resolve;
    const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/sdk/client/index.js")).href);
    const { StreamableHTTPClientTransport } = await import(
      pathToFileURL(resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")).href
    );
    const client = new Client({ name: "homecli-cutover", version: "1" });
    sdk = client;
    await client.connect(
      new StreamableHTTPClientTransport(new URL("/mcp", access.origin), {
        requestInit: { headers: { authorization: `Bearer ${token}` } },
      }),
    );
    const tools = (await client.listTools()).tools;
    expect(tools).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: mcpName, inputSchema: expect.objectContaining({ type: "object" }) }),
      ]),
    );
    expect(tools).not.toEqual(expect.arrayContaining([expect.objectContaining({ name: "agent_spaces_list" })]));
    expect(await client.callTool({ name: mcpName, arguments: {} })).toMatchObject({
      structuredContent: { data: spaces },
    });
    await call(desktop.page, "gateway.update", { capability, exposed: false });
    expect((await client.listTools()).tools).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ name: mcpName })]),
    );
    await call(desktop.page, "plugins.setEnabled", { id: "homecli", enabled: false });
    for (const page of [desktop.page, web])
      await expect(page.getByRole("button", { name: "HomeCLI", exact: true })).toHaveCount(0);
  }, [
    ["关闭 MCP SDK", () => sdk?.close()],
    ["关闭获邀浏览器", () => browser?.close()],
    ["关闭桌面候选", () => desktop.close()],
  ]);
});

test("两把 Key 与三个会话：按 Key 撤销与看板保存重开", async () => {
  const testInfo = test.info();
  test.skip(!browserBinary, "当前环境未安装 Playwright Chromium 或 Microsoft Edge");
  test.setTimeout(packaged ? 180_000 : 120_000);
  const desktop = await openSharedApp({
    identityAttachment: "web-candidate-identity",
    prepareVault(directory) {
      writeFileSync(path.join(directory, noteName), original);
      writeFileSync(path.join(directory, otherNoteName), otherOriginal);
    },
  });
  const { app, page, vault, close } = desktop;
  const noteFile = path.join(vault, noteName);
  const otherNoteFile = path.join(vault, otherNoteName);
  const layoutFile = path.join(vault, ".huhu/home/widgets.json");
  let browser: Browser | undefined;
  await withFixtureCleanup(async () => {
    await engineReady(page);
    const firstEngine = await desktop.confirmEngine?.();
    let savedNote = await test.step("应用菜单只保存当前选定文档", async () => {
      const autosave = await openAutosaveSettings(page);
      const wasEnabled = await autosave.isChecked();
      if (wasEnabled) await autosave.click();
      await expect(autosave).not.toBeChecked();
      await openNote(page);
      await expect(prose(page)).toContainText("桌面初始正文");
      const beforeEdit = readFileSync(noteFile, "utf8");
      await prose(page).click();
      await page.keyboard.press("ControlOrMeta+End");
      await page.keyboard.insertText(menuEdit);
      await expect(prose(page)).toContainText(menuEdit);
      await expect(page.getByTestId("save-state")).toHaveText("未保存修改");
      expect(readFileSync(noteFile, "utf8")).toBe(beforeEdit);
      await saveFromAppMenu(app, page);
      await expect.poll(() => readFileSync(noteFile, "utf8")).toContain(menuEdit);
      await expect(page.getByTestId("save-state")).toHaveText("已保存");
      expect(readFileSync(otherNoteFile, "utf8")).toBe(otherOriginal);
      if (wasEnabled) {
        const restore = await openAutosaveSettings(page);
        if (!(await restore.isChecked())) await restore.click();
        await expect(restore).toBeChecked();
      }
      return readFileSync(noteFile, "utf8");
    });
    expect(await call<HostAccessStatus>(page, "host.status", {})).toMatchObject({ listener: { state: "stopped" } });
    const listener = await startLocalHost(page);
    const url = listener.addresses[0]!.url;
    const webOrigin = new URL(url).origin;
    await test.step("分享服务从独立 Web 制品提供入口、深链和脚本", async () => {
      const output = await app.evaluate(({ app }) => {
        const fs = process.getBuiltinModule("node:fs") as typeof import("node:fs");
        const path = process.getBuiltinModule("node:path") as typeof import("node:path");
        const web = app.isPackaged
          ? path.join(process.resourcesPath, "web")
          : path.resolve(app.getAppPath(), "../web/dist");
        return {
          web: fs.readFileSync(path.join(web, "web.html"), "utf8"),
          desktop: fs.readFileSync(path.join(app.getAppPath(), "out", "renderer", "desktop.html"), "utf8"),
        };
      });
      expect(output.web).not.toBe(output.desktop);
      expect(output.web).toContain("frame-src 'self'");
      expect(output.desktop).toContain("frame-src huhu-preview:");
      for (const route of ["/", "/notes/" + encodeURIComponent(noteName)]) {
        const response = await fetch(new URL(route, webOrigin), { signal: AbortSignal.timeout(10_000) });
        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toMatch(/^text\/html\b/u);
        expect(await response.text()).toBe(output.web);
      }
      expect(output.web).toMatch(/<script\b[^>]*\bsrc="\/appearance-init\.js"/u);
      const firstPaint = await fetch(new URL("/appearance-init.js", webOrigin), {
        signal: AbortSignal.timeout(10_000),
      });
      expect(firstPaint.status).toBe(200);
      expect(firstPaint.headers.get("content-type")).toMatch(/javascript/u);
      expect((await firstPaint.arrayBuffer()).byteLength).toBeGreaterThan(0);
      const entry = output.web.match(/<script\b(?=[^>]*\btype="module")[^>]*\bsrc="([^"]+)"/u)?.[1];
      expect(entry).toMatch(/^\/assets\/.+\.js$/u);
      const script = await fetch(new URL(entry!, webOrigin), { signal: AbortSignal.timeout(10_000) });
      expect(script.status).toBe(200);
      expect(script.headers.get("content-type")).toMatch(/javascript/u);
      expect((await script.arrayBuffer()).byteLength).toBeGreaterThan(0);
    });
    if (desktop.confirmEngine !== undefined) {
      const engine = await desktop.confirmEngine();
      const { listener: status } = await call<HostAccessStatus>(page, "host.status", {});
      expect(status).toMatchObject({ state: "running", addresses: [{ url }] });
      // The share listener has its own port, published by this same Engine.
      await testInfo.attach("web-candidate-listener", {
        body: JSON.stringify({ engine, webEndpoint: webOrigin }),
        contentType: "application/json",
      });
    }
    await openSettings(page);
    await page.getByTestId("settings-nav-host-access").click();
    await page.getByRole("button", { name: "复制访问地址" }).click();
    await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe(url);
    const accessA = await createWebAccess(page, listener, "共享 A");
    const accessB = await createWebAccess(page, listener, "共享 B");
    const a = accessA.link;
    const b = accessB.link;
    expect(a).not.toBe(b);
    const keys = () =>
      call<WorkbenchAccessKey[]>(page, "access.keys.list", {}).then((entries) =>
        entries.filter(({ purpose }) => purpose === "web"),
      );
    const key = async (id: string) => (await keys()).find((entry) => entry.id === id);
    expect(await keys()).toHaveLength(2);
    expect(await key(accessA.id)).not.toHaveProperty("token");

    browser = await chromium.launch({ executablePath: browserBinary!, headless: true });
    const browsers = await Promise.all(
      [a, a, b].map(async (link) => {
        const context = await browser!.newContext();
        const tab = await context.newPage();
        await visitWebKey(tab, link, webOrigin);
        await expect(tab.getByTestId("home-dashboard")).toBeVisible();
        expect(await tab.evaluate(() => "huhuHost" in window)).toBe(false);
        const current = new URL(tab.url());
        expect(current.hash === "", "浏览器应移除 Web Key 片段").toBe(true);
        expect(current.origin).toBe(webOrigin);
        return tab;
      }),
    );
    const [first, second, other] = browsers;
    await test.step("F18 HTTP 凭据从工作台事件流隔离，撤销一枚后另一枚仍可使用", async () => {
      const control = await page.evaluate(async () => (await window.huhuHost.engine()).baseUrl);
      const makeToken = (name: string) =>
        call<{ id: string; token: string }>(page, "access.keys.create", { purpose: "tool", name });
      const firstCredential = await makeToken("F18 first");
      const secondCredential = await makeToken("F18 second");
      const probe = (token: string) =>
        new Promise<number>((resolve, reject) => {
          const upgrade = request(
            new URL("/ws/events?lastSeq=0", control),
            {
              headers: {
                Connection: "Upgrade",
                Upgrade: "websocket",
                "Sec-WebSocket-Version": "13",
                "Sec-WebSocket-Key": randomBytes(16).toString("base64"),
                "Sec-WebSocket-Protocol": `bearer.${token}`,
              },
            },
            (response) => {
              response.resume();
              resolve(response.statusCode ?? 0);
            },
          );
          upgrade.on("upgrade", (response, socket) => {
            socket.destroy();
            resolve(response.statusCode ?? 0);
          });
          upgrade.on("error", () => reject(new Error("工作台事件探测失败")));
          upgrade.setTimeout(5_000, () => upgrade.destroy(new Error("工作台事件探测超时")));
          upgrade.end();
        });
      const capabilities = async (token: string) => {
        const response = await fetch(new URL("/api/v1/capabilities", control), {
          headers: { authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(5000),
        });
        await response.text();
        return response.status;
      };
      expect(await probe(firstCredential.token)).toBe(403);
      expect(await probe(secondCredential.token)).toBe(403);
      expect(await capabilities(firstCredential.token)).toBe(200);
      await call(page, "access.keys.revoke", { id: firstCredential.id });
      expect(await probe(firstCredential.token)).toBe(401);
      expect(await capabilities(secondCredential.token)).toBe(200);
      await call(page, "access.keys.revoke", { id: secondCredential.id });
    });

    await expect.poll(() => key(accessA.id)).toMatchObject({ sessions: 2 });
    await expect.poll(() => key(accessB.id)).toMatchObject({ sessions: 1 });
    const browserTitlebar = other!.getByTestId("window-titlebar");
    await expect(browserTitlebar.getByTestId("app-menu-button")).toHaveCount(0);
    const searchToggle = browserTitlebar.getByRole("button", { name: "搜索与命令", exact: true });
    const palette = other!.getByTestId("command-palette");
    await searchToggle.click();
    await expect(palette).toBeVisible();
    await expect(palette.getByRole("combobox")).toBeFocused();
    await other!.keyboard.press("Escape");
    await expect(palette).toHaveCount(0);
    await expect(searchToggle).toBeFocused();
    await other!.keyboard.press("ControlOrMeta+k");
    await expect(palette).toBeVisible();
    await other!.keyboard.press("ControlOrMeta+k");
    await expect(palette).toHaveCount(0);

    const navButton = browserTitlebar.getByTestId("workbench-nav-button");
    const navigation = other!.getByRole("navigation", { name: "功能图标栏" });
    await navButton.click();
    await expect(navigation).toHaveAttribute("data-expanded", "true");
    await expect(navigation.locator('[aria-current="page"]')).toHaveCount(1);
    await other!.keyboard.press("Escape");
    await expect(navButton).toHaveAttribute("aria-expanded", "false");
    await expect(navButton).toBeFocused();

    // MO06：获邀 Web 同样从抽屉打开同一份导览，完成后焦点回到导航按钮，原页面与 Web 会话不受影响
    await navButton.click();
    await navigation.getByTestId("rail-tour").click();
    const tour = other!.getByTestId("workbench-tour");
    await expect(tour).toBeVisible();
    await expect(tour.locator(".shell-tour-dot")).toHaveCount(3);
    await other!.keyboard.press("End");
    await expect(tour.locator(".shell-tour-dot").nth(2)).toHaveAttribute("aria-current", "step");
    await expect(tour.getByTestId("tour-next")).toHaveText("完成");
    await tour.getByTestId("tour-next").click();
    await expect(tour).toBeHidden();
    await expect(navButton).toBeFocused();
    await expect(other!.getByTestId("workbench-tabs")).toBeVisible();

    await navButton.click();
    await navigation.getByTestId("rail-module-notes").click();
    await expect(navigation).toHaveAttribute("data-expanded", "true");
    await expect(other!.getByTestId("workbench-tabs").getByRole("tab", { name: /知识库/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await navButton.click();

    await test.step("Web 深链接刷新与桌面双向编辑使用同一文档", async () => {
      const link = new URL("/notes/" + encodeURIComponent(noteName), url).href;
      await other!.goto(link);
      await expect(prose(other!)).toContainText(menuEdit);
      await other!.reload();
      await expect(prose(other!)).toContainText(menuEdit);
      expect(new URL(other!.url()).pathname).toBe(new URL(link).pathname);
      await prose(other!).click();
      await other!.keyboard.press("ControlOrMeta+End");
      await other!.keyboard.insertText(browserEdit);
      await expect.poll(() => readFileSync(noteFile, "utf8")).toContain(browserEdit);
      await openNote(page);
      await expect(prose(page)).toContainText(browserEdit);
      await prose(page).click();
      await page.keyboard.press("ControlOrMeta+End");
      await page.keyboard.insertText(desktopEdit);
      await expect.poll(() => readFileSync(noteFile, "utf8")).toContain(desktopEdit);
      await expect(prose(other!)).toContainText(desktopEdit);
      await other!.reload();
      await expect(prose(other!)).toContainText(desktopEdit);
      for (const fragment of [menuEdit, browserEdit, desktopEdit]) {
        await expect(prose(other!)).toContainText(fragment);
        await expect(prose(page)).toContainText(fragment);
        expect(readFileSync(noteFile, "utf8")).toContain(fragment);
      }
      savedNote = readFileSync(noteFile, "utf8");
      await page.getByRole("button", { name: "能力网关", exact: true }).first().click();
      await page.getByRole("tab", { name: "服务端" }).click();
      await expect.poll(() => key(accessA.id)).toMatchObject({ sessions: 2 });
      await other!.goto(url);
      await expect(other!.getByTestId("home-dashboard")).toBeVisible();
    });

    const otherBoard = other!.getByTestId("home-dashboard");
    const focus = otherBoard.locator('[data-instance-id="default-focus"]');
    await expect(focus).toBeVisible();
    const task = otherBoard.getByTestId("card-tasks");
    await expect(task.getByRole("tab", { name: "全部" })).toBeVisible();
    await task.getByRole("tab", { name: "今天" }).click();
    await expect(task.getByText("今天没有待办任务")).toBeVisible();
    await expect(otherBoard.getByTestId("card-recent").getByRole("button", { name: "全部笔记" })).toBeVisible();
    await other!.getByTestId("home-customize").click();
    await focus.getByRole("checkbox", { name: "隐藏" }).check();
    await otherBoard.getByTestId("home-dashboard-save").click();
    await expect(otherBoard.getByRole("status")).toContainText("布局已保存");
    await expect(first!.getByTestId("home-dashboard").locator('[data-instance-id="default-focus"]')).toHaveCount(0);
    const saved = readFileSync(layoutFile, "utf8");

    await openSettings(page);
    await page.getByTestId("settings-nav-host-access").click();
    await page.getByRole("button", { name: "撤销 共享 A" }).click();
    const confirmation = page.getByRole("dialog", { name: "撤销「共享 A」？" });
    await expect(confirmation).toContainText("2 个浏览器会话");
    await confirmation.getByRole("button", { name: "确认撤销" }).click();
    await expect.poll(keys).toMatchObject([{ id: accessB.id, sessions: 1 }]);
    await Promise.all(
      [first!, second!].map((tab) =>
        expect(tab.getByRole("alert").filter({ hasText: "浏览器会话已失效" })).toBeVisible({ timeout: 12_000 }),
      ),
    );
    await visitWebKey(first!, a, webOrigin);
    await expect(first!.getByRole("alert")).toContainText("网页访问密钥无效或已撤销");
    await other!.reload();
    await expect(otherBoard).toBeVisible();
    await expect(focus).toHaveCount(0);
    expect(readFileSync(layoutFile, "utf8")).toBe(saved);

    await stopLocalHost(page);
    await expect
      .poll(() => call<HostAccessStatus>(page, "host.status", {}))
      .toMatchObject({ listener: { state: "stopped" } });
    await expect.poll(keys).toMatchObject([{ id: accessB.id, sessions: 0 }]);
    await call(page, "access.keys.revoke", { id: accessB.id });
    await browser.close();
    browser = undefined;

    const savedLayout = await test.step("关窗时先继续编辑，再保存布局并关闭", async () => {
      await page.getByRole("button", { name: "huhu workbench 首页" }).click();
      const dashboard = page.getByTestId("home-dashboard");
      await expect(dashboard.getByTestId("card-recent")).toBeVisible();
      await expect(dashboard.locator('[data-instance-id="default-focus"]')).toHaveCount(0);
      await page.getByTestId("home-customize").click();
      const hideRecent = dashboard
        .locator('[data-instance-id="default-notes"]')
        .getByRole("checkbox", { name: "隐藏" });
      await hideRecent.check();
      const decision = page.getByRole("dialog", { name: "关闭窗口前处理看板草稿" });
      const requestClose = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
      await requestClose();
      await expect(decision).toBeVisible();
      expect(readFileSync(layoutFile, "utf8")).toBe(saved);
      await decision.getByRole("button", { name: "继续编辑", exact: true }).click();
      await expect(decision).toHaveCount(0);
      await expect(hideRecent).toBeChecked();
      await expect(dashboard.getByTestId("home-dashboard-save")).toBeEnabled();
      expect(readFileSync(layoutFile, "utf8")).toBe(saved);
      expect(readFileSync(noteFile, "utf8")).toBe(savedNote);

      await requestClose();
      await expect(decision).toBeVisible();
      await Promise.all([
        app.waitForEvent("close"),
        (async () => {
          await Promise.all([page.waitForEvent("close"), decision.getByTestId("home-dashboard-save-leave").click()]);
          // Closing the last macOS window leaves the native app running.
          if (process.platform === "darwin") await app.evaluate(({ app }) => app.quit());
        })(),
      ]);
      const bytes = readFileSync(layoutFile, "utf8");
      expect(bytes).not.toBe(saved);
      expect(JSON.parse(bytes).instances).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ instanceId: "default-focus", hidden: true }),
          expect.objectContaining({ instanceId: "default-notes", hidden: true }),
        ]),
      );
      return bytes;
    });

    await test.step("重新启动桌面并打开同一 Vault，回读文档与两次布局修改", async () => {
      const reopened = await openSharedApp({ vault, identityAttachment: "web-reopen-candidate-identity" });
      await withFixtureCleanup(async () => {
        await engineReady(reopened.page);
        expect(await reopened.page.evaluate(async () => (await window.huhuHost.vault?.state())?.path)).toBe(vault);
        if (firstEngine && reopened.confirmEngine !== undefined) {
          const engine = await reopened.confirmEngine();
          expect(engine.vaultId).toBe(firstEngine.vaultId);
          expect(engine.startHash).not.toBe(firstEngine.startHash);
        }
        const dashboard = reopened.page.getByTestId("home-dashboard");
        await expect(dashboard.getByTestId("card-tasks")).toBeVisible();
        await expect(dashboard.locator('[data-instance-id="default-focus"]')).toHaveCount(0);
        await expect(dashboard.locator('[data-instance-id="default-notes"]')).toHaveCount(0);
        await openNote(reopened.page);
        for (const fragment of [menuEdit, browserEdit, desktopEdit])
          await expect(prose(reopened.page)).toContainText(fragment);
        expect(readFileSync(noteFile, "utf8")).toBe(savedNote);
        expect(readFileSync(otherNoteFile, "utf8")).toBe(otherOriginal);
        expect(readFileSync(layoutFile, "utf8")).toBe(savedLayout);
      }, [["关闭重开的桌面夹具", reopened.close]]);
    });
  }, [
    ["关闭分享浏览器", () => browser?.close()],
    ...(["继续编辑", "取消编辑"] as const).map(
      (name) =>
        [
          `退出桌面编辑提示「${name}」`,
          async () => {
            if (page.isClosed()) return;
            const button = page.getByRole("button", { name, exact: true });
            if (await button.isVisible()) await button.click({ timeout: 500 });
          },
        ] as const,
    ),
    ["关闭最初的桌面夹具", close],
  ]);
});

test("F06 浏览器刷新前询问，重登查询原意图并恢复草稿", async () => {
  test.skip(!browserBinary, "当前环境未安装 Playwright Chromium 或 Microsoft Edge");
  const desktop = await openSharedApp({
    identityAttachment: "web-draft-candidate-identity",
    prepareVault(directory) {
      writeFileSync(path.join(directory, noteName), original);
    },
  });
  let browser: Browser | undefined;
  await withFixtureCleanup(async () => {
    await engineReady(desktop.page);
    const autosave = await openAutosaveSettings(desktop.page);
    if (await autosave.isChecked()) await autosave.click();
    await expect(autosave).not.toBeChecked();

    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "浏览器草稿");
    browser = await chromium.launch({ executablePath: browserBinary!, headless: true });
    const page = await browser.newPage();
    const link = new URL(access.link);
    link.pathname = "/notes/" + encodeURIComponent(noteName);
    await visitWebKey(page, link.href, access.origin);
    const editor = prose(page);
    await expect(editor).toContainText("桌面初始正文");
    const latest = "离场前的最后输入";
    await editor.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText(latest);

    const prompts: string[] = [];
    page.on("dialog", async (dialog) => {
      prompts.push(dialog.type());
      await dialog.accept();
    });
    await page.reload();
    expect(prompts).toEqual(["beforeunload"]);
    expect(readFileSync(path.join(desktop.vault, noteName), "utf8")).toBe(original);
    await page.getByTestId("note-draft-restore").click();
    await expect(editor).toContainText(latest);
    await page.getByTestId("note-save").click();
    await expect(page.getByTestId("save-state")).toHaveText("已保存");
    await expect.poll(() => readFileSync(path.join(desktop.vault, noteName), "utf8")).toContain(latest);

    await editor.click();
    await page.reload();
    expect(prompts).toEqual(["beforeunload"]);
    await expect(editor).toContainText(latest);
    await expect(page.getByTestId("note-draft-restore")).toHaveCount(0);

    await editor.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText("仅在撤销前的会话出现");
    const localDrafts = () =>
      page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("huhu:web-draft:")));
    await expect.poll(localDrafts).toHaveLength(1);
    const capability = "tasks.create";
    const intentKey = crypto.randomUUID();
    const title = "重登后核对原意图";
    const submitted = await page.request.post(new URL("/api/v1/call", access.origin).href, {
      headers: { origin: access.origin },
      data: { capability, input: { title, type: "human" }, requestId: crypto.randomUUID(), intentKey },
    });
    expect(submitted.status()).toBe(200);
    await submitted.dispose();
    const lookup = async () => {
      const response = await page.request.get(new URL("/api/v1/operations", access.origin).href, {
        params: { capability, intentKey },
      });
      try {
        return await response.json();
      } finally {
        await response.dispose();
      }
    };
    const ended = await page.request.delete(new URL("/api/v1/session", access.origin).href, {
      headers: { origin: access.origin },
    });
    expect(ended.status()).toBe(204);
    await ended.dispose();
    await expect(page.getByLabel("网页访问密钥", { exact: true })).toBeVisible();
    await page.getByLabel("网页访问密钥", { exact: true }).fill(new URLSearchParams(link.hash.slice(1)).get("key")!);
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await expect(page.getByTestId("note-draft-restore")).toBeVisible();
    await expect(editor).not.toContainText("仅在撤销前的会话出现");
    expect(await lookup()).toMatchObject({
      ok: true,
      data: { state: "completed", result: { ok: true, data: { title } } },
    });
    await page.getByTestId("note-draft-restore").click();
    await expect(editor).toContainText("仅在撤销前的会话出现");
    const { listener } = await call<HostAccessStatus>(desktop.page, "host.status", {});
    const other = await createWebAccess(desktop.page, listener, "另一枚草稿 Key");
    const otherLink = new URL(other.link);
    otherLink.pathname = link.pathname;
    // Switch the live session through a same-document Key link, then return to the original draft.
    await connectWebWorkbench(page, otherLink.href);
    await page.getByRole("button", { name: "保留草稿并继续" }).click();
    expect(await lookup()).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    await expect(page.getByTestId("note-draft-restore")).toHaveCount(0);
    await expect(editor).not.toContainText("仅在撤销前的会话出现");
    await connectWebWorkbench(page, link.href);
    await page.getByTestId("note-draft-restore").click();
    await expect(editor).toContainText("仅在撤销前的会话出现");
    await call(desktop.page, "access.keys.revoke", { id: access.id });
    await expect(page.getByRole("alert")).toContainText("浏览器会话已失效");
    expect(await localDrafts()).toHaveLength(1);
    expect(readFileSync(path.join(desktop.vault, noteName), "utf8")).not.toContain("仅在撤销前的会话出现");
    await connectWebWorkbench(page, otherLink.href);
    await page.getByRole("button", { name: "保留草稿并继续" }).click();
    expect(await lookup()).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    await expect(editor).toContainText(latest);
    await expect(page.getByTestId("note-draft-restore")).toHaveCount(0);
    await expect(editor).not.toContainText("仅在撤销前的会话出现");
  }, [
    ["关闭草稿验证浏览器", () => browser?.close()],
    ["关闭草稿验证桌面夹具", desktop.close],
  ]);
});

test("P40 保持工具授权后停用插件", async () => {
  test.skip(!browserBinary, "当前环境未安装 Playwright Chromium 或 Microsoft Edge");
  test.setTimeout(100_000);
  const desktop = await openSharedApp({
    identityAttachment: "plugin-gate-identity",
    prepareVault: withPluginChoices({ tasks: true, mcp: true }),
  });
  const page = desktop.page;
  let browser: Browser | undefined;
  let sdk: { close(): Promise<void> } | undefined;
  await withFixtureCleanup(async () => {
    await engineReady(page);
    const capability = "tasks.create";
    const toolName = "tasks_create";
    const inputs = (entry: string) => ({ title: `入口 ${entry}`, body: `回执 ${entry}` });
    const files = () => {
      const tasks = path.join(desktop.vault, ".huhu", "tasks", "items");
      return existsSync(tasks)
        ? readdirSync(tasks)
            .filter((file) => file.endsWith(".md"))
            .sort()
            .map((file) => [file, readFileSync(path.join(tasks, file), "utf8")])
        : [];
    };
    await call(page, "gateway.update", { capability, exposed: true });
    await call(page, "gateway.mcp.update", { enabled: true });
    const listener = await startLocalHost(page);
    const access = await createWebAccess(page, listener, "插件停用浏览器");
    const toolKey = await call<AccessKeyCreateResult>(page, "access.keys.create", {
      name: "长期工具授权",
      purpose: "tool",
    });
    const key = async () =>
      (await call<WorkbenchAccessKey[]>(page, "access.keys.list", {})).find(({ id }) => id === toolKey.id);
    const policy = async () => (await call<{ toolAccess: unknown }>(page, "gateway.get", {})).toolAccess;
    const accessBefore = await policy();
    const keyBefore = await key();
    expect(keyBefore).toMatchObject({ id: toolKey.id, purpose: "tool" });
    expect(accessBefore).toMatchObject({ state: "ready", choices: { [capability]: true } });

    browser = await chromium.launch({ executablePath: browserBinary!, headless: true });
    const web = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const pattern = "**/api/v1/call";
    let release = () => {};
    let entered = false;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await web.route(pattern, async (route) => {
      if (route.request().postDataJSON()?.capability === "plugins.list") {
        entered = true;
        await pending;
      }
      await route.continue();
    });
    const joining = connectWebWorkbench(web, access.link);
    try {
      await expect.poll(() => entered).toBe(true);
      const browserRail = web.getByRole("navigation", { name: "功能图标栏" });
      await expect(browserRail.getByRole("button", { name: "任务", exact: true })).toHaveCount(0);
      await browserRail.getByRole("button", { name: "插件中心", exact: true }).click();
      await expect(web.getByTestId("plugin-loading")).toBeVisible();
    } finally {
      release();
      await web.unrouteAll({ behavior: "wait" });
      await joining;
    }

    const cli = packaged
      ? path.join((await candidatePackage()).resources, "cli", "cli.mjs")
      : path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
    expect(existsSync(cli)).toBe(true);
    const invoke = async (...args: string[]) => {
      const result = await promisify(execFile)(process.execPath, [
        cli,
        ...args,
        "--vault",
        desktop.vault,
        "--json",
      ]).catch((failure: unknown) => {
        if (
          typeof failure !== "object" ||
          failure === null ||
          !("stdout" in failure) ||
          typeof failure.stdout !== "string" ||
          !failure.stdout
        )
          throw failure;
        return { stdout: failure.stdout };
      });
      return JSON.parse(result.stdout) as CapabilityResult<unknown>;
    };
    const tool = expect.objectContaining({ name: toolName });
    const discovery = expect.objectContaining({ name: capability });
    expect(await invoke("capabilities", "list")).toMatchObject({ ok: true, data: expect.arrayContaining([discovery]) });
    expect(await invoke("call", capability, "--input-json", JSON.stringify(inputs("CLI")))).toMatchObject({ ok: true });

    const resolve = createRequire(new URL("../../../packages/kernel/package.json", import.meta.url)).resolve;
    const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/sdk/client/index.js")).href);
    const { StreamableHTTPClientTransport } = await import(
      pathToFileURL(resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")).href
    );
    const client = new Client({ name: "plugin-gate", version: "1" });
    sdk = client;
    await client.connect(
      new StreamableHTTPClientTransport(new URL("/mcp", access.origin), {
        requestInit: { headers: { authorization: `Bearer ${toolKey.token}` } },
      }),
    );
    expect((await client.listTools()).tools).toEqual(expect.arrayContaining([tool]));
    expect(await client.callTool({ name: toolName, arguments: inputs("SDK") })).toMatchObject({
      structuredContent: { data: expect.any(Object) },
    });

    const rail = (workbench: Page) => workbench.getByRole("navigation", { name: "功能图标栏" });
    for (const [entry, workbench] of [
      ["Desktop", page],
      ["Web", web],
    ] as const) {
      await expect(rail(workbench).getByRole("button", { name: "任务", exact: true })).toBeVisible();
      expect(await call(workbench, capability, inputs(entry))).toEqual(expect.any(Object));
    }
    await expect.poll(files).toHaveLength(4);
    const before = files();
    for (const entry of ["CLI", "SDK", "Desktop", "Web"]) {
      expect(before.filter(([, content]) => content?.includes(`回执 ${entry}`))).toHaveLength(1);
    }

    const selection = (workbench: Page) =>
      workbench.getByTestId("plugin-detail").getByRole("switch", { name: "在此资料库启用" });
    await rail(page).getByRole("button", { name: "插件中心", exact: true }).click();
    for (const workbench of [page, web]) {
      await workbench.locator('[data-testid="plugin-row"][data-plugin="tasks"]').click();
      await expect(selection(workbench)).toBeChecked();
    }
    await selection(page).click();
    for (const workbench of [page, web]) {
      await expect(selection(workbench)).not.toBeChecked();
      await expect(workbench.getByTestId("plugin-runtime-reason")).toHaveAttribute("data-reason", "plugin-disabled");
      await expect(call(workbench, capability, inputs("停用后"))).rejects.toThrow("PLUGIN_DISABLED");
      await expect(rail(workbench).getByRole("button", { name: "任务", exact: true })).toHaveCount(0);
    }
    expect(await invoke("capabilities", "list")).toMatchObject({
      ok: true,
      data: expect.not.arrayContaining([discovery]),
    });
    expect(await invoke("call", capability, "--input-json", JSON.stringify(inputs("停用 CLI")))).toMatchObject({
      ok: false,
      error: { code: "PLUGIN_DISABLED" },
    });
    expect((await client.listTools()).tools).not.toEqual(expect.arrayContaining([tool]));
    expect(await client.callTool({ name: toolName, arguments: inputs("停用 SDK") })).toMatchObject({
      isError: true,
      content: [{ type: "text", text: expect.stringContaining('"code":"PLUGIN_DISABLED"') }],
    });
    expect(await key()).toEqual(keyBefore);
    expect(await policy()).toEqual(accessBefore);
    expect(await call(page, "host.status", {})).toMatchObject({
      listener: { state: "running", generation: listener.generation },
      mcpEnabled: true,
    });
    expect(files()).toEqual(before);

    for (const workbench of [page, web]) {
      await workbench.reload();
      await engineReady(workbench);
      await expect(call(workbench, capability, inputs("刷新后"))).rejects.toThrow("PLUGIN_DISABLED");
    }
    const writerPid = () =>
      desktop.app.evaluate(
        ({ app }) => app.getAppMetrics().find(({ type, name }) => type === "Utility" && name === "huhu-engine")?.pid,
      );
    const previous = await writerPid();
    if (!previous || previous <= 1) throw new Error("未找到测试桌面所属的写入进程");
    process.kill(previous, "SIGTERM");
    await page.getByRole("button", { name: "重启引擎" }).click();
    await engineReady(page);
    const next = await writerPid();
    expect(next).toBeGreaterThan(1);
    expect(next).not.toBe(previous);
    if (desktop.confirmRestartedEngine) expect((await desktop.confirmRestartedEngine(previous)).pid).toBe(next);
    expect(await call<PluginStatus[]>(page, "plugins.list", {})).toContainEqual(
      expect.objectContaining({
        id: "tasks",
        selectionSource: "user",
        desiredEnabled: false,
        runtimeState: "inactive",
      }),
    );
    expect(await key()).toEqual(keyBefore);
    expect(await policy()).toEqual(accessBefore);
    const restarted = await call<HostAccessStatus>(page, "host.status", {});
    expect(restarted.listener).toMatchObject({ state: "running" });
    const nextAccess = await createWebAccess(page, restarted.listener, "重启后浏览器");
    await connectWebWorkbench(web, nextAccess.link);
    await expect(call(web, capability, inputs("重启后"))).rejects.toThrow("PLUGIN_DISABLED");
    expect(files()).toEqual(before);
  }, [
    ["关闭 MCP SDK", () => sdk?.close()],
    ["关闭浏览器", () => browser?.close()],
    ["关闭桌面候选", desktop.close],
  ]);
});
