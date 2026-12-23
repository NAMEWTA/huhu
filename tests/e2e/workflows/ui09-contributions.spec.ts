import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import type { PluginStatus } from "../../../packages/contracts/src/index.js";
import { openApp, root } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off" });

const defaults = ["automations", "notes", "tasks"];
const optional = ["ledger", "mail", "safe", "versioning", "ssh", "homecli"];
const settings = {
  automations: "automatic-run-control",
  safe: "safe-settings",
  versioning: "sync-settings",
  ssh: "ssh-settings",
  homecli: "homecli-settings",
};
const cards = [
  ["tasks", "tasks", "我的任务"],
  ["notes", "recent", "最近笔记"],
  ["automations", "summary", "自动化摘要"],
  ["versioning", "git", "版本与同步"],
  ["ssh", "hosts", "SSH 主机"],
  ["homecli", "entry", "HomeCLI"],
] as const;
const wide = { width: 1280, height: 800 };

async function navigate(page: Page, id: string) {
  const rail = page.locator('[data-region="rail"]');
  if (await rail.isVisible()) {
    await rail.locator(`[data-module-id="${id}"]`).click();
    return;
  }
  await page.getByTestId("workbench-nav-button").click();
  const drawer = page.getByTestId("workbench-drawer");
  await drawer.getByTestId(`rail-module-${id}`).click();
  await expect(drawer).toBeHidden();
}

async function settingsNavigation(page: Page) {
  const trigger = page.getByTestId("section-nav-button");
  if ((await trigger.getAttribute("aria-haspopup")) === "dialog") {
    await trigger.click();
    return page.getByTestId("section-nav-drawer");
  }
  const sidebar = page.locator('[data-region="sidebar"]');
  if (!(await sidebar.isVisible())) await trigger.click();
  return sidebar;
}

async function saveCards(page: Page) {
  await page.getByTestId("home-customize").click();
  try {
    // Tasks and Notes already have instances on the fresh default board.
    for (const [, , title] of cards.slice(2)) {
      await page.getByTestId("home-dashboard").getByRole("button", { name: "添加卡片", exact: true }).click();
      const catalog = page.getByRole("dialog", { name: "添加卡片" });
      await catalog.getByRole("button", { name: `添加 ${title}`, exact: true }).click();
      await expect(catalog).toBeHidden();
    }
    await page.getByTestId("home-dashboard-save").click();
    await expect(page.getByTestId("home-customize")).toBeEnabled();
  } finally {
    const catalog = page.getByRole("dialog", { name: "添加卡片" });
    if (await catalog.isVisible()) await catalog.getByRole("button", { name: "关闭", exact: true }).click();
    const cancel = page.getByRole("button", { name: "取消编辑", exact: true });
    if (await cancel.isVisible()) await cancel.click();
  }
}

test("UI09 AC5 同一 Vault 的十插件模块、设置、首页卡片及启停恢复", async ({ browserName: _browserName }, info) => {
  test.skip(process.platform !== "linux", "在 Linux Electron 与独立 Chromium 上串行取证");
  test.setTimeout(300_000);
  const desktop = await openApp();
  const evidence: object[] = [];
  let browser: Browser | undefined;
  try {
    const owner = desktop.page;
    await engineReady(owner);
    const native = await desktop.app.browserWindow(owner);
    await native.evaluate((window, size) => window.setContentSize(size.width, size.height), wide);
    const initial = await call<PluginStatus[]>(owner, "plugins.list", {});
    expect(
      initial
        .filter((plugin) => plugin.desiredEnabled)
        .map(({ id }) => id)
        .sort(),
    ).toEqual(defaults);
    for (const id of [...defaults, ...optional]) {
      expect(initial.find((plugin) => plugin.id === id)).toMatchObject({
        selectionSource: "default",
        runtimeState: defaults.includes(id) ? "active" : "inactive",
      });
    }
    evidence.push({
      initial: initial.map(({ id, selectionSource, runtimeState }) => ({ id, selectionSource, runtimeState })),
    });
    const setPlugin = async (id: string, enabled: boolean) => {
      const result = await call<PluginStatus>(owner, "plugins.setEnabled", { id, enabled });
      expect(result).toMatchObject({
        id,
        desiredEnabled: enabled,
        selectionSource: "user",
        runtimeState: enabled ? "active" : "inactive",
      });
      evidence.push({ change: id, enabled, runtimeState: result.runtimeState });
    };
    for (const id of optional) await setPlugin(id, true);
    const sharedTitle = "UI09 共享资料库任务";
    const task = await call<{ id: string }>(owner, "tasks.create", { title: sharedTitle });
    evidence.push({ taskId: task.id, title: sharedTitle });
    await saveCards(owner);
    const access = await createWebAccess(owner, await startLocalHost(owner), "UI09 贡献矩阵");
    browser = await chromium.launch();
    const hosts = [{ name: "electron", page: owner, width: wide.width, touch: false }];
    for (const width of [1280, 390, 320]) {
      const touch = width <= 820;
      const page = await browser.newPage({
        locale: "zh-CN",
        viewport: { width, height: 800 },
        hasTouch: touch,
        isMobile: touch,
      });
      await connectWebWorkbench(page, access.link);
      hosts.push({ name: `web-${width}`, page, width, touch });
    }

    const versionCards = new Map<string, string>();
    for (const { name, page, width, touch } of hosts) {
      await page.bringToFront();
      const geometry = await page.evaluate(() => ({
        width: innerWidth,
        height: innerHeight,
        touch: navigator.maxTouchPoints > 0,
        theme: document.documentElement.dataset.theme,
        mode: document.documentElement.dataset.mode,
        density: document.documentElement.dataset.density,
      }));
      expect(geometry.width).toBe(width);
      if (name !== "electron") expect(geometry.touch).toBe(touch);
      evidence.push({ name, geometry });
      const capture = async (kind: string, id: string) => {
        const filename = `${name}-${kind}-${id}.png`;
        const image = info.outputPath(filename);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        await page.screenshot({ path: image, animations: "disabled" });
        evidence.push({ name, kind, id, filename });
      };
      for (const id of [...defaults, ...optional]) {
        await test.step(`${name} · 模块 ${id}`, async () => {
          await navigate(page, id);
          const surface = page.getByTestId(id === "mail" ? "mail-workspace" : `${id}-module`).filter({ visible: true });
          await expect(surface).toBeVisible();
          await expect(surface).toContainText(/\S/);
          const notesList = page.getByRole("dialog", { name: "笔记列表" });
          if (touch && id === "notes") {
            await expect(notesList).toBeVisible();
            const explorer = notesList.getByRole("complementary", { name: "知识库" });
            await expect
              .poll(() =>
                explorer.evaluate((node) => {
                  const body = node.parentElement!;
                  const styles = getComputedStyle(body);
                  const contentWidth =
                    body.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
                  return Math.abs(contentWidth - node.getBoundingClientRect().width);
                }),
              )
              .toBeLessThanOrEqual(1);
            await capture("module", id);
            await notesList.getByRole("button", { name: "关闭", exact: true }).click();
            await expect(notesList).toBeHidden();
          } else {
            await capture("module", id);
          }
        });
      }
      await navigate(page, "settings");
      for (const [id, control] of Object.entries(settings)) {
        await (await settingsNavigation(page)).getByTestId(`settings-nav-${id}`).click();
        const content = page.getByTestId("settings-module").getByTestId(control).filter({ visible: true });
        await expect(content).toBeVisible();
        await expect(content).toContainText(/\S/);
        await capture("settings", id);
      }
      await navigate(page, "home");
      const board = page.getByTestId("home-dashboard");
      for (const [id, widget, title] of cards) {
        const card = board.getByTestId(`card-${id}-${widget}`);
        await expect(card.getByRole("heading", { name: title, exact: true })).toBeVisible();
        if (id === "tasks") await expect(card.getByText(sharedTitle, { exact: true })).toBeVisible();
        await card.scrollIntoViewIfNeeded();
        await capture("card", id);
        if (id === "versioning") {
          const instance = await board
            .locator("[data-instance-id]")
            .filter({ has: page.getByTestId("card-versioning-git") })
            .getAttribute("data-instance-id");
          expect(instance).toBeTruthy();
          versionCards.set(name, instance!);
        }
      }
    }

    expect(new Set(versionCards.values()).size).toBe(1);
    for (const enabled of [false, true]) {
      await setPlugin("versioning", enabled);
      for (const { name, page, touch } of hosts) {
        await page.bringToFront();
        const board = page.getByTestId("home-dashboard");
        const tile = board.locator(`[data-instance-id="${versionCards.get(name)}"]`);
        const body = tile.getByTestId("home-git-status");
        if (enabled) await expect(body).toBeVisible();
        else {
          await expect(tile).toContainText("卡片所需的插件已停用");
          await expect(body).toHaveCount(0);
        }
        if (touch) await page.getByTestId("workbench-nav-button").click();
        const module = touch
          ? page.getByTestId("rail-module-versioning")
          : page.locator('[data-shell-rail-item][data-module-id="versioning"]');
        await expect(module).toHaveCount(enabled ? 1 : 0);
        if (touch) {
          await page.keyboard.press("Escape");
          await expect(page.getByTestId("workbench-nav-button")).toBeFocused();
        }
        await navigate(page, "settings");
        const nav = await settingsNavigation(page);
        const entry = nav.getByTestId("settings-nav-versioning");
        if (enabled) {
          await entry.click();
          await expect(page.getByTestId("sync-settings").filter({ visible: true })).toBeVisible();
        } else {
          await expect(entry).toHaveCount(0);
          if (touch) {
            await page.keyboard.press("Escape");
            await expect(page.getByTestId("section-nav-button")).toBeFocused();
          }
        }
        await navigate(page, "home");
        evidence.push({ name, versioningEnabled: enabled, instance: versionCards.get(name) });
      }
    }
  } finally {
    try {
      const record = info.outputPath("ui09-contributions.json");
      const build = JSON.parse(await readFile(path.join(root, "out/build-info.json"), "utf8"));
      await writeFile(record, JSON.stringify({ build, observations: evidence }, null, 2));
      await info.attach("贡献矩阵", { path: record, contentType: "application/json" });
    } finally {
      try {
        await browser?.close();
      } finally {
        await desktop.close();
      }
    }
  }
});
