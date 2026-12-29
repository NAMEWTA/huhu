import {
  _electron as electron,
  chromium,
  expect,
  test,
  type Browser,
  type ElectronApplication,
  type Page,
} from "@playwright/test";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { electronEnvironment, rmTree, root, stopVaultCore, testEnv } from "../helpers/launch.js";
import { createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { observeRendererNetwork, type RendererNetwork } from "../helpers/renderer-network-ledger.js";
import { assertSkinTransfer, observeAccessSkin } from "../helpers/access-skin-receipt.js";
import { entryReceipt, installAssetTiming, webEntryAssets } from "../helpers/renderer-entry-receipt.js";
import { call } from "../knowledge/session-slow-bridge.js";
import { openNoteProperties, treeItem } from "../helpers/tree.js";
import { withFixtureCleanup } from "../helpers/candidate-desktop.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

type PluginState = { id: string; desiredEnabled: boolean; runtimeState: string };
type Receipt = Awaited<ReturnType<typeof entryReceipt>>;

function checkPlugins(receipt: Receipt, active: ReadonlySet<string>) {
  const unexpected = receipt.assets.filter(
    (asset) =>
      asset.name === receipt.sshStartup ||
      receipt.sshPreferences.includes(asset.name) ||
      (asset.exclusivePlugin && !active.has(asset.exclusivePlugin)),
  );
  expect(
    unexpected.map(({ name }) => name),
    receipt.scenario + " inactive plugin assets",
  ).toEqual([]);
}

const taskTitle = "首屏组件归属任务";
async function visibleHome(page: Page, seeded = false) {
  const home = page.getByTestId("home-dashboard");
  await expect(home).toBeVisible({ timeout: 30_000 });
  await expect(home).toHaveCSS("container-type", "inline-size");
  const surface = page.getByTestId("home-module");
  await expect(surface).toBeVisible();
  await expect(surface).toHaveCSS("display", "flex");
  await expect(surface).toHaveCSS("overflow-x", "hidden");
  await expect(surface.locator(".hu-page-head")).toHaveCSS("display", "flex");
  await expect(home.locator(".hu-metric-cell").first()).toHaveCSS("display", "grid");
  await expect(home.getByTestId("card-open").locator("strong")).toHaveText(/^\d/);
  await expect(home.locator(".hu-dashboard-grid")).toBeVisible();
  const timer = home.getByTestId("focus-time");
  await expect(timer).toBeVisible();
  await expect(timer).toHaveCSS("font-variant-numeric", "tabular-nums");
  await expect(timer).toHaveCSS("text-align", "center");
  const tasks = home.getByTestId("card-tasks");
  const recent = home.getByTestId("card-recent");
  await expect(tasks).toBeVisible();
  await expect(recent).toBeVisible();
  if (seeded) {
    const taskRow = tasks.locator(".tasks-home-widget-row").filter({ hasText: taskTitle });
    const noteRow = recent.locator(".notes-home-widget-note").filter({ hasText: "首屏样式探针" });
    await expect(taskRow).toBeVisible();
    await expect(taskRow.locator(".tasks-home-widget-task > strong")).toHaveCSS("text-overflow", "ellipsis");
    await expect(noteRow).toBeVisible();
    await expect(noteRow).toHaveCSS("user-select", "text");
  }
}

test("A14 的无库、登录、恢复 Home 与直达 Notes 分开实取样式与字体", async () => {
  test.setTimeout(145_000);
  const info = test.info();
  const base = await mkdtemp(path.join(tmpdir(), "huhu-e1-entry-"));
  const vault = path.join(base, "fixture-vault");
  const profile = "--user-data-dir=" + path.join(base, "profile");
  const env = testEnv();
  delete env.HUHU_VAULT;
  let app: ElectronApplication | undefined;
  let browser: Browser | undefined;
  const failed: unknown[] = [];
  const measure = async (run: () => Promise<void>) => {
    // A failed receipt is still a failed test, but it must not suppress the
    // other independent startup observations.
    try {
      await run();
    } catch (error) {
      failed.push(error);
    }
  };
  let desktopNetwork: RendererNetwork;
  const launch = async () => {
    app = await electron.launch({ args: [root, "--no-sandbox", profile], env: electronEnvironment(env) });
    desktopNetwork = observeRendererNetwork(app.context(), "desktop", "huhu-app://workbench");
    const page = await app.firstWindow();
    await desktopNetwork.seed(page);
    await page.evaluate(installAssetTiming);
    return page;
  };
  await withFixtureCleanup(async () => {
    await mkdir(vault);
    let page = await launch();
    await expect(page.getByTestId("vault-open")).toBeVisible({ timeout: 20_000 });
    await measure(async () => {
      const noVault = await entryReceipt(page, "desktop", "no-vault", info, desktopNetwork);
      checkPlugins(noVault, new Set());
      expect(noVault.assets.some((a) => a.dashboard)).toBe(false);
      const skin = await observeAccessSkin(page, "desktop", "gate", false);
      assertSkinTransfer(skin, noVault);
    });
    await measure(async () => {
      const open = page.getByTestId("vault-open");
      await expect(page.locator(".shell-window-titlebar")).toHaveCSS("position", "relative");
      await open.focus();
      await expect(open).toBeFocused();
      await page.getByTestId("vault-tour").click();
      await expect(page.getByTestId("tour-pager")).toBeVisible();
      await page.getByTestId("tour-skip").click();
      await expect(page.getByTestId("tour-pager")).toBeHidden();
      await observeAccessSkin(page, "desktop", "gate", true);
    });
    await app!.evaluate(({ dialog }, directory) => {
      dialog.showOpenDialog = (async () => ({
        canceled: false,
        filePaths: [directory],
      })) as typeof dialog.showOpenDialog;
    }, vault);
    await page.getByTestId("vault-open").click();
    await visibleHome(page);
    const activePlugins = async () => {
      const plugins = await call<PluginState[]>(page, "plugins.list", {});
      expect(plugins.find(({ id }) => id === "ssh")).toMatchObject({ desiredEnabled: false, runtimeState: "inactive" });
      return new Set(plugins.filter(({ runtimeState }) => runtimeState === "active").map(({ id }) => id));
    };
    await measure(async () => {
      const transition = await entryReceipt(page, "desktop", "vault-to-home", info, desktopNetwork, "transition");
      checkPlugins(transition, await activePlugins());
      expect(transition.assets.some((a) => a.dashboard)).toBe(true);
      assertSkinTransfer(await observeAccessSkin(page, "desktop", "home", true), transition);
    });
    await call(page, "tasks.create", { title: taskTitle, type: "human" });
    await app!.close();
    app = undefined;
    const note = "首屏样式探针.md";
    await writeFile(path.join(vault, note), "首屏编辑器正文\n");
    page = await launch(); // Same private profile; no HUHU_VAULT override or synthetic startup state.
    await expect(page.getByTestId("vault-name")).toContainText("fixture-vault");
    await visibleHome(page, true);
    let sshStartup: string | undefined;
    await measure(async () => {
      const restored = await entryReceipt(page, "desktop", "restored-home", info, desktopNetwork);
      sshStartup = restored.sshStartup;
      checkPlugins(restored, await activePlugins());
      expect(restored.assets.some((a) => a.dashboard)).toBe(true);
      const skin = await observeAccessSkin(page, "desktop", "home", false);
      assertSkinTransfer(skin, restored);
    });
    const { origin, link } = await createWebAccess(page, await startLocalHost(page), "入口样式探针");
    browser = await chromium.launch();
    const sessionBrowser = browser;
    const login = await sessionBrowser.newPage();
    const loginNetwork = observeRendererNetwork(login.context(), "web", origin);
    await loginNetwork.seed(login);
    await login.addInitScript(installAssetTiming);
    await login.goto(origin);
    await expect(login.getByRole("heading", { name: "访问 HUHU 工作台" })).toBeVisible();
    await expect(login.getByLabel("网页访问密钥", { exact: true })).toBeEditable();
    await measure(async () => {
      const signedOut = await entryReceipt(login, "web", "login", info, loginNetwork);
      checkPlugins(signedOut, new Set());
      expect(signedOut.assets.some((a) => a.dashboard)).toBe(false);
      const skin = await observeAccessSkin(login, "web", "gate", false);
      assertSkinTransfer(skin, signedOut);
    });
    await measure(async () => {
      const key = login.getByLabel("网页访问密钥", { exact: true });
      await login.getByRole("button", { name: "显示密钥" }).click();
      await expect(key).toHaveAttribute("type", "text");
      await login.getByRole("button", { name: "隐藏密钥" }).click();
      await expect(key).toHaveAttribute("type", "password");
      // Change the key in this same already observed document. Never attach or log the synthetic key.
      await login.evaluate((hash) => {
        location.hash = hash;
      }, new URL(link).hash);
      await visibleHome(login, true);
      const transition = await entryReceipt(login, "web", "login-to-home", info, loginNetwork, "transition");
      checkPlugins(transition, await activePlugins());
      expect(transition.assets.some((a) => a.dashboard)).toBe(true);
      assertSkinTransfer(await observeAccessSkin(login, "web", "home", true), transition);
    });
    // A new context keeps the session in memory and starts with no page cache or prior performance entries.
    const cookies = await login.context().cookies(origin);
    await login.close();
    await measure(async () => {
      const home = await sessionBrowser.newPage({ storageState: { cookies, origins: [] } });
      try {
        const network = observeRendererNetwork(home.context(), "web", origin);
        await network.seed(home);
        await home.addInitScript(installAssetTiming);
        await home.goto(origin);
        await visibleHome(home, true);
        const restored = await entryReceipt(home, "web", "web-restored-home", info, network);
        expect(restored.observedPages).toBe(1);
        expect(restored.networkDocuments).toBe(1);
        checkPlugins(restored, await activePlugins());
        expect(restored.assets.some((a) => a.dashboard)).toBe(true);
        expect(restored.assets.some((a) => a.editorScope)).toBe(false);
        assertSkinTransfer(await observeAccessSkin(home, "web", "home", false), restored);
      } finally {
        await home.close();
      }
    });
    const direct = await browser.newPage();
    const directNetwork = observeRendererNetwork(direct.context(), "web", origin);
    await directNetwork.seed(direct);
    await direct.addInitScript(installAssetTiming);
    const url = new URL(link);
    url.pathname = "/notes/" + encodeURIComponent(note);
    try {
      await direct.goto(url.href);
    } catch {
      throw new Error("无法导航到合成笔记");
    }
    const editor = direct.getByTestId("markdown-editor").locator(".ProseMirror");
    await expect(editor).toHaveText("首屏编辑器正文", { timeout: 40_000 });
    await expect(editor).toBeVisible();
    await measure(async () => {
      const notes = await entryReceipt(direct, "web", "direct-notes", info, directNetwork);
      checkPlugins(notes, await activePlugins());
      expect(notes.assets.some((a) => a.dashboard)).toBe(false);
      expect(
        notes.assets.some((a) => a.editorScope),
        "real Notes editor must keep its vendor CSS",
      ).toBe(true);
      const skin = await observeAccessSkin(direct, "web", "notes", false);
      assertSkinTransfer(skin, notes);
    });
    await direct.getByTestId("rail-module-home").click();
    await visibleHome(direct, true);
    await measure(async () => {
      const switched = await entryReceipt(direct, "web", "notes-to-home", info, directNetwork);
      checkPlugins(switched, await activePlugins());
      expect(switched.assets.some((a) => a.dashboard)).toBe(true);
      const skin = await observeAccessSkin(direct, "web", "notes-to-home", true);
      assertSkinTransfer(skin, switched);
    });
    await measure(async () => {
      // Keep the measured routes unchanged. Only an actual property operation
      // should need the codec or its parser for this body-only document.
      const assets = webEntryAssets([
        "packages/vault/src/semantic/frontmatter-codec.ts",
        /\/node_modules\/yaml\/(?:browser\/)?dist\/parse\/parser\.js$/u,
      ]);
      const fetched = async () => {
        const { responses } = await directNetwork.snapshot();
        return assets.map((name) => responses.get(name) ?? 0);
      };
      await direct.getByTestId("rail-module-notes").click();
      await treeItem(direct, note).click();
      await expect(editor).toHaveText("首屏编辑器正文");
      const panel = await openNoteProperties(direct);
      const add = panel.getByTestId("add-property-trigger");
      await expect(add).toBeVisible();
      const before = await fetched();
      expect.soft(before, "plain note fetched YAML").toEqual(assets.map(() => 0));
      await add.press("Enter");
      const name = panel.getByTestId("add-property-name-input");
      await expect(name).toBeFocused();
      await name.fill("category");
      const value = panel.getByTestId("text-widget");
      await value.fill("fieldvalue");
      await value.press("Enter");
      await expect
        .poll(() => readFile(path.join(vault, note), "utf8"))
        .toMatch(/category: fieldvalue[\s\S]*首屏编辑器正文/u);
      const after = await fetched();
      expect(after).toEqual(assets.map(() => 1));
      await info.attach("a14-yaml-activation", {
        contentType: "application/json",
        body: JSON.stringify({ assets, before, after }),
      });
      await page.getByTestId("rail-module-notes").click();
      await treeItem(page, note).click();
      const reopened = await openNoteProperties(page);
      await expect(reopened.getByTestId("text-widget")).toHaveValue("fieldvalue");
      await expect(page.getByTestId("markdown-editor").locator(".ProseMirror")).toHaveText("首屏编辑器正文");
    });
    await measure(async () => {
      if (!sshStartup) throw new Error("未能识别 SSH 恢复入口");
      const asset = sshStartup;
      const fetched = async () => (await desktopNetwork.snapshot()).responses.get(asset) ?? 0;
      expect(await fetched()).toBe(0);
      await call(page, "plugins.setEnabled", { id: "ssh", enabled: true });
      await expect
        .poll(
          async () =>
            (await call<PluginState[]>(page, "plugins.list", {})).find(({ id }) => id === "ssh")?.runtimeState,
        )
        .toBe("active");
      await expect.poll(fetched).toBe(1);
      await info.attach("a14-ssh-activation", {
        contentType: "application/json",
        body: JSON.stringify({ asset, before: 0, after: 1 }),
      });
    });
    if (failed.length) throw failed[0];
  }, [
    ["关闭独立浏览器", () => browser?.close()],
    ["关闭桌面", () => app?.close()],
    ["停止隔离 Vault 进程", () => stopVaultCore(vault, env)],
    ["清理合成资料库与配置", () => rmTree(base)],
  ]);
});
