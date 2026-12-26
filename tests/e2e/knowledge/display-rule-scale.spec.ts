import { expect, test, type Page, type Request, type Route } from "@playwright/test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { openRestartableOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { treeFolder } from "../helpers/tree.js";
import {
  changeRules,
  checkRows,
  directory,
  gitProjection,
  listInput,
  names,
  observePages,
  openTree,
  paths,
  readTreePages,
  rules,
  seedDirectory,
} from "./display-rule-scale-fixture.js";
import { call } from "./session-slow-bridge.js";

async function checkProjection(page: Page, expected: string[], action: () => Promise<void>, interruptAt?: string) {
  const observed = observePages(page);
  const endpoint = "**/api/v1/call";
  let aborted: Request | undefined;
  const interrupt = async (route: Route) => {
    const input = listInput(route.request());
    if (!aborted && interruptAt && input?.cursor === interruptAt) {
      aborted = route.request();
      await route.abort("failed");
    } else await route.continue();
  };
  try {
    if (interruptAt) await page.route(endpoint, interrupt);
    const start = performance.now();
    await action();
    const sizes = await readTreePages(observed.requests, interruptAt);
    const last = [...observed.requests.keys()].at(-1)!;
    if (interruptAt) expect(aborted === last).toBe(true);
    const rows = await checkRows(page, expected, start, !!interruptAt);
    expect(observed.requests.size).toBe(5);
    return { sizes, ...rows, lastCursor: observed.requests.get(last)!.input.cursor };
  } finally {
    if (interruptAt) await page.unroute(endpoint, interrupt);
    await observed.stop();
  }
}

test("B07 一万真实文件与 200 行规则，跨五页核对展开、刷新、重开和清空后的树路径与计数", async () => {
  test.setTimeout(300_000);
  expect(rules.split("\n")).toHaveLength(200);
  const visible = gitProjection();
  const app = await openRestartableOwnedApp({}, withPluginChoices({ notes: true, homecli: false }, seedDirectory));
  const disk = () =>
    readdirSync(join(app.vault, directory), { withFileTypes: true })
      .map((entry) => (entry.isFile() ? entry.name : null))
      .sort();
  try {
    expect(disk()).toEqual(names);
    const { page } = app;
    await openTree(page);
    const opened = await test.step("首次展开未设规则的目录", () =>
      checkProjection(page, paths, () => treeFolder(page, directory).click()));
    const saved = await test.step("保存规则并返回已展开目录，按 Git 对照保留 5200 项", async () =>
      checkProjection(page, visible, await changeRules(page, false)));
    await expect(page.getByTestId("notes-hidden-manage")).toHaveText("显示规则 200 条");
    expect(await call(page, "notes.hidden.get", {})).toMatchObject({ displayIgnore: rules });
    const refreshed = await test.step("已展开时手动刷新五页", () =>
      checkProjection(page, visible, () => page.getByRole("button", { name: "刷新文件目录" }).click()));
    // Change only the view. No disk mutation or watcher can deliver the new
    // projection ahead of the manual retry. Interrupt only its real last cursor.
    const toggle = page.getByTestId("notes-hidden-toggle");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    if (!refreshed.lastCursor) throw new Error("缺少已核对的第五页游标");
    const interrupted = await test.step("暂显的末页失败时提示错误并保留上一次完整树", () =>
      checkProjection(page, visible, () => toggle.click(), refreshed.lastCursor));
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    const retried = await test.step("移除故障后手动刷新，五页重新读取并实际展示全部一万项", () =>
      checkProjection(page, paths, () => page.getByRole("button", { name: "刷新文件目录" }).click()));
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await call(page, "notes.hidden.get", {})).toMatchObject({ displayIgnore: rules });
    await app.park();
    const reopened = (await app.reopen()).page;
    await openTree(reopened);
    await expect(reopened.getByTestId("notes-hidden-toggle")).toHaveAttribute("aria-pressed", "false");
    expect(await call(reopened, "notes.hidden.get", {})).toMatchObject({ displayIgnore: rules });
    const restarted = await test.step("同库重开后保留规则与跨页匹配", () =>
      checkProjection(reopened, visible, () => treeFolder(reopened, directory).click()));
    const restored = await test.step("清空并保存后已展开目录恢复全部路径", async () =>
      checkProjection(reopened, paths, await changeRules(reopened, true)));
    expect(await call(reopened, "notes.hidden.get", {})).toMatchObject({ displayIgnore: "" });
    await expect(reopened.getByTestId("notes-hidden-manage")).toHaveCount(0);
    expect(disk()).toEqual(names);
    await test.info().attach("B07 目录分页和路径核对", {
      body: JSON.stringify({ opened, saved, refreshed, interrupted, retried, restarted, restored }),
      contentType: "application/json",
    });
  } finally {
    await app.close();
  }
});
