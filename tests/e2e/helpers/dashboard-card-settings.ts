import type { DashboardUpdate, DashboardView } from "@huhu/contracts";
import { expect, type ElectronApplication, type Locator, type Page, type Request } from "@playwright/test";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

import { resizeDesktopWorkbench } from "./workbench-appearance-matrix.js";

export async function cardSettingsJourney(page: Page, label: string, app?: ElectronApplication) {
  const resize = (width: number, height: number) =>
    app ? resizeDesktopWorkbench(app, page, width, height) : page.setViewportSize({ width, height });
  await engineReady(page);
  const board = page.getByTestId("home-dashboard");
  const customize = page.getByTestId("home-customize");
  const fetchBoard = async () => (await call<DashboardView>(page, "home.dashboard.get", {})).board;
  const begin = async () => {
    await customize.click();
    await expect(board.getByRole("button", { name: "取消编辑", exact: true })).toBeVisible();
  };
  const initial = await fetchBoard();
  const submissions: DashboardUpdate[] = [];
  const observe = (request: Request) => {
    if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
    const { capability, input } = request.postDataJSON();
    if (capability === "home.dashboard.update") submissions.push(input);
  };
  page.on("request", observe);
  const id = "default-tasks";
  const metrics = "default-metrics";
  const tile = (key: string) => board.locator('.hu-dashboard-tile[data-instance-id="' + key + '"]');
  const ids = () =>
    board
      .locator(".hu-dashboard-tile[data-instance-id]")
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-instance-id")!));
  const trigger = (key: string) => tile(key).locator("[data-dashboard-settings-trigger]");
  const open = async (key: string) => {
    const button = trigger(key);
    await button.scrollIntoViewIfNeeded();
    await button.click();
    const dialog = page.getByTestId("home-dashboard-card-settings");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: "卡片标题" })).toBeFocused();
    return dialog;
  };
  const finish = async (dialog: Locator) => {
    await dialog.getByRole("button", { name: "完成", exact: true }).click();
    await expect(dialog).not.toBeVisible();
  };
  const byId = (value: Awaited<ReturnType<typeof fetchBoard>>, key: string) =>
    value.instances.find((p) => p.instanceId === key)!;
  const place = (value: Awaited<ReturnType<typeof fetchBoard>>, key: string) =>
    value.layout.find((p) => p.instanceId === key)!;
  const changedName = "B15 " + label + " 同名卡片";
  const overviewName = "B15 " + label + " 概览";
  await resize(1280, 900);
  // Read the resting board before editing. Editing shows hidden instances,
  // and resizing a draft can move neighbours: neither is the cancellation baseline.
  const visibleIds = (value: DashboardView["board"]) =>
    [...value.layout]
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map(({ instanceId }) => instanceId)
      .filter((key) => byId(value, key).hidden === false);
  await expect.poll(ids).toEqual(visibleIds(initial));
  const originalIds = await ids();
  await begin();
  let dialog = await open(id);
  const groups = () => dialog.locator("fieldset > legend");
  await expect(groups()).toHaveText(["标题", "插件配置", "卡片尺寸", "常用操作", "移除实例"]);
  const title = () => dialog.getByRole("textbox", { name: "卡片标题" });
  const bigger = () => dialog.getByRole("button", { name: "增大宽度", exact: true });
  const smaller = () => dialog.getByRole("button", { name: "缩小宽度", exact: true });
  const size = () => dialog.getByTestId("home-dashboard-card-size");
  const editOverview = async () => {
    dialog = await open(metrics);
    await expect(dialog.getByRole("button", { name: "复制卡片", exact: true })).toHaveCount(0);
    await expect(title()).toHaveValue(byId(initial, metrics).title ?? "");
    const { w, h } = place(initial, metrics);
    await expect(size()).toHaveText(w + " × " + h);
    await title().fill(overviewName);
    await finish(dialog);
    await expect(trigger(metrics)).toBeFocused();
  };
  await title().fill(changedName);
  await dialog.getByLabel("显示任务").selectOption("today");
  const initialWidth = place(initial, id).w;
  const initialHeight = place(initial, id).h;
  const widthAction = initialWidth < 6 ? bigger() : smaller();
  const nextWidth = initialWidth < 6 ? initialWidth + 1 : initialWidth - 1;
  await widthAction.click();
  await expect(size()).toHaveText(nextWidth + " × " + initialHeight);
  await dialog.getByRole("button", { name: "恢复推荐尺寸", exact: true }).click();
  await expect(size()).toHaveText("3 × 3");
  await expect(title()).toHaveValue(changedName);
  const geometry = async () => {
    const measured = await dialog.evaluate((root) => {
      const body = root.querySelector<HTMLElement>(".hu-modal-body")!;
      const name = root.querySelector<HTMLElement>('input[aria-label="卡片标题"]')!;
      const ordinary = root.querySelector<HTMLElement>('[data-testid="home-dashboard-card-common"]')!;
      const danger = root.querySelector<HTMLElement>('[data-testid="home-dashboard-card-danger"]')!;
      const b = body.getBoundingClientRect(),
        n = name.getBoundingClientRect(),
        o = ordinary.getBoundingClientRect(),
        d = danger.getBoundingClientRect();
      const shared = parseFloat(getComputedStyle(ordinary).getPropertyValue("--space-3"));
      return {
        horizontal: body.scrollWidth > body.clientWidth + 1 || root.scrollWidth > root.clientWidth + 1,
        valid: b.width > 0 && n.width > 0 && o.width > 0 && d.width > 0,
        gap: Math.min(o.top - n.bottom, d.top - o.bottom),
        shared,
      };
    });
    expect(measured.valid).toBe(true);
    expect(measured.horizontal).toBe(false);
    expect(measured.shared).toBeGreaterThan(0);
    expect(measured.gap + 0.5).toBeGreaterThanOrEqual(measured.shared);
  };
  await geometry();
  await finish(dialog);
  await expect(trigger(id)).toBeFocused();
  expect(await fetchBoard()).toEqual(initial);
  await editOverview();
  dialog = await open(id);
  await expect(title()).toHaveValue(changedName);
  const beforeCopyIds = await ids();
  await dialog.getByRole("button", { name: "复制卡片", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect.poll(async () => (await ids()).length).toBe(beforeCopyIds.length + 1);
  const added = (await ids()).find((key) => !beforeCopyIds.includes(key))!;
  expect(added).toBeTruthy();
  dialog = await open(added);
  await expect(title()).toHaveValue(changedName);
  await expect(dialog.getByLabel("显示任务")).toHaveValue("today");
  // Same-name controls must still be scoped to the exact instance after real navigation.
  await title().fill(changedName + " 修改副本");
  await finish(dialog);
  dialog = await open(id);
  await expect(title()).toHaveValue(changedName);
  await finish(dialog);
  await resize(390, 568);
  dialog = await open(added);
  await geometry();
  const body = dialog.locator(".hu-modal-body");
  const remove = dialog.getByRole("button", { name: "移除卡片", exact: true });
  await remove.scrollIntoViewIfNeeded();
  await expect(remove).toBeInViewport({ ratio: 1 });
  const completed = dialog.getByRole("button", { name: "完成", exact: true });
  await expect(completed).toBeInViewport({ ratio: 1 });
  await resize(320, 568);
  await geometry();
  // Scroll and keyboard focus can reach the last body action; footer stays usable.
  await remove.scrollIntoViewIfNeeded();
  await expect(remove).toBeInViewport({ ratio: 1 });
  for (let step = 0; step < 32; step++) {
    if (await remove.evaluate((node) => node === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(remove).toBeFocused();
  await expect(body).toBeVisible();
  await remove.press("Enter");
  await expect(dialog).not.toBeVisible();
  await expect(tile(added)).toHaveCount(0);
  await expect(tile(id)).toHaveCount(1);
  const focus = await page.evaluate(() => document.activeElement?.hasAttribute("data-dashboard-settings-trigger"));
  expect(focus).toBe(true);
  // The copy never belonged to the saved board. Remove an edited original as well.
  dialog = await open(metrics);
  await expect(title()).toHaveValue(overviewName);
  await dialog.getByRole("button", { name: "移除卡片", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(tile(metrics)).toHaveCount(0);
  await expect(tile(added)).toHaveCount(0);
  dialog = await open(id);
  await expect(title()).toHaveValue(changedName);
  await expect(dialog.getByLabel("显示任务")).toHaveValue("today");
  await finish(dialog);
  expect(await fetchBoard()).toEqual(initial);
  await board.getByRole("button", { name: "取消编辑", exact: true }).click();
  expect(await fetchBoard()).toEqual(initial);
  expect(submissions).toEqual([]);
  await expect.poll(ids).toEqual(originalIds);
  // The narrow and wide resting layouts must both restore the original instance order.
  await resize(1280, 900);
  await expect.poll(ids).toEqual(originalIds);
  await resize(320, 568);
  await begin();
  await expect(board.getByTestId("home-dashboard-save")).toBeDisabled();
  await editOverview();
  dialog = await open(id);
  await expect(title()).toHaveValue(byId(initial, id).title ?? "");
  await geometry();
  await expect(size()).toHaveText(initialWidth + " × " + initialHeight);
  await expect(dialog.getByLabel("显示任务")).toHaveValue(String(byId(initial, id).config["filter"] ?? "all"));
  await title().fill(changedName);
  await dialog.getByLabel("显示任务").selectOption("today");
  await (initialWidth < 6 ? bigger() : smaller()).click();
  await expect(size()).toHaveText(nextWidth + " × " + initialHeight);
  await finish(dialog);
  expect(await fetchBoard()).toEqual(initial);
  expect(submissions).toEqual([]);
  await board.getByTestId("home-dashboard-save").click();
  await expect(customize).toBeVisible();
  const saved = await fetchBoard();
  expect(saved.revision).not.toBe(initial.revision);
  expect(byId(saved, id)).toMatchObject({ title: changedName, config: { filter: "today" } });
  expect(place(saved, id)).toMatchObject({ w: nextWidth, h: initialHeight });
  expect(saved.instances).toEqual(
    initial.instances.map((p) => {
      if (p.instanceId === id) return { ...p, title: changedName, config: { ...p.config, filter: "today" } };
      if (p.instanceId === metrics) return { ...p, title: overviewName };
      return p;
    }),
  );
  expect(place(saved, metrics)).toEqual(place(initial, metrics));
  expect(submissions).toEqual([{ baseRevision: initial.revision, instances: saved.instances, layout: saved.layout }]);
  await page.reload();
  await engineReady(page);
  await expect.poll(ids).toEqual(visibleIds(saved));
  expect(await fetchBoard()).toEqual(saved);
  await begin();
  dialog = await open(metrics);
  await expect(title()).toHaveValue(overviewName);
  await finish(dialog);
  dialog = await open(id);
  await expect(title()).toHaveValue(changedName);
  await expect(size()).toHaveText(nextWidth + " × " + initialHeight);
  await expect(dialog.getByLabel("显示任务")).toHaveValue("today");
  await finish(dialog);
  await board.getByRole("button", { name: "取消编辑", exact: true }).click();
  expect(await fetchBoard()).toEqual(saved);
  if (app) {
    await resizeDesktopWorkbench(app, page, 320, 568, 2);
    await begin();
    dialog = await open(id);
    await geometry();
    await expect(title()).toHaveValue(changedName);
    await expect(size()).toHaveText(nextWidth + " × " + initialHeight);
    await expect(dialog.getByLabel("显示任务")).toHaveValue("today");
    await title().fill(changedName + " 放弃");
    await finish(dialog);
    await expect(trigger(id)).toBeFocused();
    await board.getByRole("button", { name: "取消编辑", exact: true }).click();
    await resize(1280, 900);
    await expect.poll(ids).toEqual(visibleIds(saved));
    expect(await fetchBoard()).toEqual(saved);
  }
  page.off("request", observe);
  expect(submissions).toHaveLength(1);
}
