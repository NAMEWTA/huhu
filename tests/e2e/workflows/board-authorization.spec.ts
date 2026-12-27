import type { DashboardUpdate, DashboardView } from "@huhu/contracts";
import type { WebBootstrap } from "../../../packages/contracts/src/public-host.js";
import { chromium, expect, test, type Browser } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

test("B15 受邀 Web 编辑卡片和保存途中撤权，同页换主体只回读已提交的整板", async () => {
  test.setTimeout(120_000);
  const desktop = await openOwnedApp({}, withPluginChoices({ tasks: true, notes: true }));
  const beforeAdmission = Promise.withResolvers<void>();
  const beforeReply = Promise.withResolvers<void>();
  let browser: Browser | undefined;
  try {
    await engineReady(desktop.page);
    const host = await startLocalHost(desktop.page);
    const invite = (name: string) => createWebAccess(desktop.page, host, name);
    const owner = await invite("卡片编辑中撤权");
    browser = await chromium.launch({ headless: true });
    const web = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
    await connectWebWorkbench(web, owner.link);
    const bootstrap = owner.origin + "/api/v1/bootstrap";
    const board = web.getByTestId("home-dashboard");
    const save = board.getByTestId("home-dashboard-save");
    const customize = web.getByTestId("home-customize");
    const dialog = web.getByTestId("home-dashboard-card-settings");
    const title = dialog.getByRole("textbox", { name: "卡片标题" });
    const filter = dialog.getByLabel("显示任务");
    const key = web.getByLabel("网页访问密钥", { exact: true });
    const instanceId = "default-tasks";
    const tile = board.locator('.hu-dashboard-tile[data-instance-id="default-tasks"]');
    const read = () => call<DashboardView>(desktop.page, "home.dashboard.get", {});
    const disk = () => readFileSync(join(desktop.vault, ".huhu/home/widgets.json"), "utf8");
    const identity = async () => {
      const result = await web.request.get(bootstrap);
      expect(result.status()).toBe(200);
      return (await result.json()) as WebBootstrap;
    };
    const first = await identity();
    const subjects = new Set([first.draftScopeId]);
    const revoke = async (id: string) => {
      expect(await call(desktop.page, "access.keys.revoke", { id })).toEqual({ revoked: true });
      await expect(web.getByRole("alert").filter({ hasText: "浏览器会话已失效" })).toBeVisible({ timeout: 12_000 });
      await expect(key).toBeVisible();
      await expect(dialog).toHaveCount(0);
      await expect(board).toHaveCount(0);
      expect((await web.request.get(bootstrap)).status()).toBe(401);
    };
    const login = async (name: string) => {
      const access = await invite(name);
      const token = new URLSearchParams(new URL(access.link).hash.slice(1)).get("key");
      if (!token) throw new Error("缺少测试邀请");
      await key.fill(token);
      await key.press("Enter");
      await engineReady(web);
      const next = await identity();
      expect(next.vaultInstance === first.vaultInstance && next.generation === first.generation).toBe(true);
      expect(subjects.has(next.draftScopeId)).toBe(false);
      subjects.add(next.draftScopeId);
      await expect(customize).toBeVisible();
      await expect(save).toHaveCount(0);
      await expect(dialog).toHaveCount(0);
      return access.id;
    };
    const edit = async (savedTitle: string, savedFilter: string) => {
      await customize.click();
      await expect(save).toBeDisabled();
      await tile.locator("[data-dashboard-settings-trigger]").click();
      await expect(title).toBeFocused();
      await expect(title).toHaveValue(savedTitle);
      await expect(filter).toHaveValue(savedFilter);
    };
    const finish = async () => {
      await dialog.getByRole("button", { name: "完成", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(save).toBeEnabled();
    };
    const baseline = "已保存的任务卡";
    await edit("", "all");
    await title.fill(baseline);
    await finish();
    await save.click();
    await expect(customize).toBeVisible();
    const initial = await read();
    expect(initial.source).toBe("stored");
    const bytes = disk();
    expect(JSON.parse(bytes)).toEqual(initial.board);
    const unchanged = async () => {
      expect(await read()).toEqual(initial);
      expect(disk()).toBe(bytes);
    };

    const submissions: DashboardUpdate[] = [];
    const statuses: number[] = [];
    const answered: number[] = [];
    await web.route("**/api/v1/call", async (route) => {
      const data = route.request().postDataJSON() as { capability: string; input: DashboardUpdate };
      if (data.capability !== "home.dashboard.update") return route.continue();
      const index = submissions.push(data.input);
      // Delay only transport. Both permission decisions and both responses belong to the real host.
      if (index === 1) await beforeAdmission.promise;
      const response = await route.fetch();
      if (index === 1) expect(await response.json()).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
      if (index === 2) expect(await response.json()).toMatchObject({ ok: true, data: { source: "stored" } });
      statuses.push(response.status());
      if (index === 2) await beforeReply.promise;
      await route.fulfill({ response });
      answered.push(index);
    });
    await edit(baseline, "all");
    await title.fill("甲未提交的私有标题");
    await filter.selectOption("today");
    await expect(title).toHaveValue("甲未提交的私有标题");
    await revoke(owner.id);
    await unchanged();
    expect(submissions).toEqual([]);

    const second = await login("整板发送中撤权");
    await edit(baseline, "all");
    const blocked = "乙请求尚未抵达";
    await title.fill(blocked);
    await filter.selectOption("today");
    await finish();
    await save.click();
    await expect.poll(() => submissions.length).toBe(1);
    expect(submissions[0]!.baseRevision).toBe(initial.board.revision);
    expect(submissions[0]!.instances.find((item) => item.instanceId === instanceId)).toMatchObject({
      title: blocked,
      config: { filter: "today" },
    });
    await revoke(second);
    beforeAdmission.resolve();
    await expect.poll(() => answered).toEqual([1]);
    await expect.poll(() => statuses).toEqual([401]);
    await unchanged();

    const third = await login("整板已保存但回执未到");
    await edit(baseline, "all");
    const committed = "丙已提交的任务卡";
    await title.fill(committed);
    await filter.selectOption("today");
    await finish();
    await save.click();
    await expect.poll(() => statuses).toEqual([401, 200]);
    const saved = await read();
    expect(saved.board.revision).not.toBe(initial.board.revision);
    expect(saved.board.layout).toEqual(initial.board.layout);
    expect(saved.board.instances).toEqual(
      initial.board.instances.map((item) =>
        item.instanceId === instanceId ? { ...item, title: committed, config: { filter: "today" } } : item,
      ),
    );
    const savedBytes = disk();
    expect(JSON.parse(savedBytes)).toEqual(saved.board);
    await revoke(third);
    await login("同页恢复后的新编辑者");
    await edit(committed, "today");
    const fresh = "丁正在编辑的标题";
    await title.fill(fresh);
    beforeReply.resolve();
    await expect.poll(() => answered).toEqual([1, 2]);
    await expect(title).toHaveValue(fresh);
    await finish();
    await board.getByRole("button", { name: "取消编辑", exact: true }).click();
    await edit(committed, "today");
    await dialog.getByRole("button", { name: "完成", exact: true }).click();
    await expect(save).toBeDisabled();
    await board.getByRole("button", { name: "取消编辑", exact: true }).click();
    await expect(customize).toBeVisible();
    expect(await read()).toEqual(saved);
    expect(disk()).toBe(savedBytes);
    expect(submissions).toHaveLength(2);
    expect(statuses).toEqual([401, 200]);
  } finally {
    beforeAdmission.resolve();
    beforeReply.resolve();
    await browser?.close();
    await desktop.close();
  }
});
