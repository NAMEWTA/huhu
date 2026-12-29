import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { DashboardView, TaskDto } from "@huhu/contracts";
import { chromium, expect, test } from "@playwright/test";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { cardSettingsJourney } from "../helpers/dashboard-card-settings.js";

test("B15 卡片设置分区与整板撤销：真实桌面和独立 Web", async () => {
  test.setTimeout(180_000);
  const desktop = await test.step("B15-01-desktop-open", () =>
    openOwnedApp({}, withPluginChoices({ tasks: true, notes: true })));
  try {
    await test.step("B15-02-desktop-journey", () => cardSettingsJourney(desktop.page, "桌面", desktop.app));
    const link = await test.step("B15-03-web-host-access", async () =>
      createWebAccess(desktop.page, await startLocalHost(desktop.page), "B15 资料库卡片夹具"));
    const browser = await test.step("B15-04-web-browser-open", () => chromium.launch());
    try {
      const web = await test.step("B15-05-web-connect", async () => {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
        await connectWebWorkbench(page, link.link);
        return page;
      });
      await test.step("B15-06-web-journey", () => cardSettingsJourney(web, "网页"));
    } finally {
      await test.step("B15-07-web-browser-close", () => browser.close());
    }
  } finally {
    await test.step("B15-08-desktop-close", () => desktop.close());
  }
});

test("B15 保存移除同名卡片、清空后重开和重新添加都保留原任务", async () => {
  const { page, vault, close } = await openOwnedApp({}, withPluginChoices({ tasks: true }));
  try {
    await engineReady(page);
    const title = "B15 保留已有任务";
    const { id } = await call<TaskDto>(page, "tasks.create", { title });
    const task = () => call<TaskDto>(page, "tasks.read", { id });
    const before = await task();
    const taskFile = join(vault, before.path);
    const original = readFileSync(taskFile);
    const boardFile = join(vault, ".huhu", "home", "widgets.json");
    const read = async () => (await call<DashboardView>(page, "home.dashboard.get", {})).board;
    const board = page.getByTestId("home-dashboard");
    const customize = page.getByTestId("home-customize");
    const tile = (key: string) => board.locator(`.hu-dashboard-tile[data-instance-id="${key}"]`);
    const reopen = async () => {
      await page.reload();
      await engineReady(page);
      await expect(board).toBeVisible();
      const result = await read();
      expect(JSON.parse(readFileSync(boardFile, "utf8"))).toEqual(result);
      expect(await task()).toEqual(before);
      expect(readFileSync(taskFile)).toEqual(original);
      return result;
    };
    const save = async () => {
      await board.getByTestId("home-dashboard-save").click();
      await expect(board.getByRole("status")).toContainText("布局已保存");
      return reopen();
    };
    const initial = await read();
    const first = initial.instances.find((instance) => instance.instanceId === "default-tasks")!;
    const named = { ...first, title: "同名任务卡" };
    const keep = { ...named, instanceId: "keep-tasks", config: { filter: "all" } };
    await call(page, "home.dashboard.update", {
      baseRevision: initial.revision,
      instances: [{ ...named, config: { filter: "today" } }, keep],
      layout: [named, keep].map(({ instanceId }, index) => ({ instanceId, x: index * 3, y: 0, w: 3, h: 3 })),
    });
    const pair = await reopen();
    expect(pair.instances.map((item) => item.title)).toEqual([named.title, named.title]);
    await expect(tile(keep.instanceId)).toContainText(title);
    const remove = async (key: string) => {
      await customize.click();
      await tile(key).locator("[data-dashboard-settings-trigger]").click();
      const dialog = page.getByTestId("home-dashboard-card-settings");
      await expect(dialog.getByRole("textbox", { name: "卡片标题" })).toHaveValue(named.title);
      await dialog.getByRole("button", { name: "移除卡片", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(tile(key)).toHaveCount(0);
    };
    await remove(named.instanceId);
    expect(await read()).toEqual(pair);
    const single = await save();
    expect(single.revision).not.toBe(pair.revision);
    expect(single.instances).toEqual([keep]);
    expect(single.layout.map((item) => item.instanceId)).toEqual([keep.instanceId]);
    await expect(tile(keep.instanceId)).toContainText(title);
    await remove(keep.instanceId);
    expect(await read()).toEqual(single);
    const empty = await save();
    expect(empty.revision).not.toBe(single.revision);
    expect(empty).toMatchObject({ instances: [], layout: [] });
    await expect(board).toContainText("首页尚未显示任何卡片");
    await board.getByRole("button", { name: "添加首个小组件" }).click();
    await page.getByRole("button", { name: "添加 我的任务", exact: true }).click();
    const restored = await save();
    expect(restored.instances).toHaveLength(1);
    const instance = restored.instances[0]!;
    expect(instance.widgetType).toBe(keep.widgetType);
    expect([named.instanceId, keep.instanceId]).not.toContain(instance.instanceId);
    await expect(tile(instance.instanceId)).toContainText(title);
  } finally {
    await close();
  }
});
