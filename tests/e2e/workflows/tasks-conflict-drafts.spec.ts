import { expect, test as base, type Page } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const test = base.extend<{ desktop: Awaited<ReturnType<typeof openApp>> }>({
  desktop: async ({ browserName: _browserName }, use) => {
    const desktop = await openApp({}, withPluginChoices({ tasks: true }));
    try {
      await engineReady(desktop.page);
      await use(desktop);
    } finally {
      await desktop.close();
    }
  },
});
test.describe.configure({ timeout: 120_000 });
test.use({ trace: "off", video: "off", screenshot: "off" });

test("桌面新建失焦和关闭只留本机草稿，重新打开确认后只创建一次", async ({ desktop }) => {
  const { page, vault } = desktop;
  await openModuleFromDrawer(page, "任务");
  const plus = page.locator('.tasks-views > [data-layer="active"]').getByTestId("task-new");
  const editor = page.getByTestId("task-editor");
  const name = editor.getByRole("textbox", { name: "任务名称" });
  const title = "核对桌面离线草稿";
  const saved = async () =>
    (await call<TaskDto[]>(page, "tasks.list", { category: "all" })).filter((task) => task.title === title);
  const directory = path.join(vault, ".huhu", "local", "task-drafts");
  await plus.click();
  await name.fill(title);
  await name.blur();
  await editor.getByRole("button", { name: "取消", exact: true }).click();
  await expect(editor).toBeHidden();
  expect(await saved()).toHaveLength(0);
  const files = () =>
    readdirSync(directory).filter((file) => readFileSync(path.join(directory, file), "utf8").includes(title));
  expect(files()).toHaveLength(1);
  await plus.click();
  await expect(name).toHaveValue(title);
  const tag = editor.getByPlaceholder("输入标签，回车添加");
  await tag.press("Enter");
  await expect(editor).toBeVisible();
  expect(await saved()).toHaveLength(0);
  await tag.fill("归档");
  await tag.press("Enter");
  await expect(tag).toHaveValue("");
  await tag.press("Enter");
  await expect(editor).toBeVisible();
  expect(await saved()).toHaveLength(0);
  await editor.getByTestId("task-save").press("Enter");
  await expect(editor).toBeHidden();
  expect(await saved()).toMatchObject([{ title, tags: ["归档"] }]);
  expect(files()).toHaveLength(0);
});

async function connectTask(web: Page, link: string, id: string) {
  const url = new URL(link);
  url.pathname = "/tasks/" + id;
  await connectWebWorkbench(web, url.href);
  const keep = web.getByRole("button", { name: "保留草稿并继续" });
  if (await keep.isVisible()) await keep.click();
  await expect(web.getByTestId("task-detail")).toHaveAttribute("data-detail-task-id", id);
}

test("任务并发编辑逐字段对比，可复制完整草稿、取消离开并基于最新版重提", async ({ desktop, page: web }) => {
  const page = desktop.page;
  const first = await call<TaskDto>(page, "tasks.create", {
    title: "原任务",
    body: "原任务的完整正文",
    tags: ["材料"],
  });
  const access = await createWebAccess(page, await startLocalHost(page), "任务对照");
  await web.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: access.origin });
  await connectTask(web, access.link, first.id);
  const editor = web.getByTestId("task-detail-editor");
  const title = editor.getByTestId("detail-title");
  await title.fill("本地修改的任务");
  const latest = await call<TaskDto>(page, "tasks.update", {
    id: first.id,
    expectedVersion: first.version,
    patch: { title: "另一端标题", body: "另一端正文" },
  });
  await title.blur();
  const table = editor.getByRole("table", { name: "字段冲突对比" });
  await expect(table.getByRole("cell")).toHaveText(["本地修改的任务", "另一端标题"]);
  const copy = editor.getByRole("button", { name: "复制本地修改" });
  await copy.click();
  await expect(copy).toHaveAttribute("title", "已复制");
  const rescued = await web.evaluate(() => navigator.clipboard.readText());
  for (const text of ["本地修改的任务", "原任务的完整正文", "材料"]) expect(rescued).toContain(text);
  await editor.getByRole("button", { name: "取消离开" }).click();
  await expect(title).toHaveValue("本地修改的任务");
  expect(await call(page, "tasks.read", { id: first.id })).toMatchObject({ version: latest.version });
  await editor.getByRole("button", { name: "继续核对版本" }).click();
  await editor.getByRole("button", { name: "基于最新版本重提" }).click();
  await expect(editor.getByTestId("task-save-state")).toHaveText("已保存");
  expect(await call(page, "tasks.read", { id: first.id })).toMatchObject({
    title: "本地修改的任务",
    body: "另一端正文",
  });
});

test("Web 断线留稿切换身份不可见，原身份重连先按原意图查回执再核对新版本", async ({ desktop, page: web }) => {
  const page = desktop.page;
  const task = await call<TaskDto>(page, "tasks.create", { title: "离线前任务" });
  const listener = await startLocalHost(page);
  const original = await createWebAccess(page, listener, "本人的任务");
  const other = await createWebAccess(page, listener, "另一位使用者");
  await connectTask(web, original.link, task.id);
  const title = web.getByTestId("detail-title");
  await title.fill("断线时的本地修改");
  await web.context().setOffline(true);
  const failed = web.waitForEvent(
    "requestfailed",
    (request) => request.url().endsWith("/api/v1/call") && request.postDataJSON()?.capability === "tasks.update",
  );
  await title.blur();
  const { intentKey } = (await failed).postDataJSON();
  expect(intentKey).toBeTruthy();
  await expect(web.getByTestId("task-save-state")).toHaveText("待处理");
  await web.context().setOffline(false);
  const latest = await call<TaskDto>(page, "tasks.update", {
    id: task.id,
    expectedVersion: task.version,
    patch: { title: "重连前另端修改" },
  });
  const signOut = await web.request.delete(original.origin + "/api/v1/session", {
    headers: { origin: original.origin },
  });
  expect(signOut.status()).toBe(204);
  await signOut.dispose();
  await expect(web.getByLabel("网页访问密钥", { exact: true })).toBeVisible({ timeout: 12000 });
  await connectTask(web, other.link, task.id);
  const inspect = web.getByRole("button", { name: "核对草稿与原操作" });
  await expect(inspect).toHaveCount(0);
  await expect(title).toHaveValue(latest.title);
  await connectTask(web, original.link, task.id);
  await expect(inspect).toBeVisible();
  const requests: string[] = [];
  web.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/v1/operations")
      requests.push(url.searchParams.get("capability") + "/" + url.searchParams.get("intentKey"));
    if (url.pathname === "/api/v1/call" && request.method() === "POST") {
      const body = request.postDataJSON();
      if (body.capability === "tasks.read" && body.input.id === task.id) requests.push("read");
      if (body.capability === "tasks.update") requests.push("write/" + body.intentKey);
    }
  });
  await inspect.click();
  const table = web.getByRole("table", { name: "字段冲突对比" });
  await expect(table.getByRole("cell")).toHaveText(["断线时的本地修改", latest.title]);
  expect(requests.slice(0, 2)).toEqual(["tasks.update/" + intentKey, "read"]);
  expect(requests.some((entry) => entry.startsWith("write/"))).toBe(false);
  await web.getByRole("button", { name: "基于最新版本重提" }).click();
  await expect(web.getByTestId("task-save-state")).toHaveText("已保存");
  expect(requests.filter((entry) => entry.startsWith("write/"))).toEqual(["write/" + intentKey]);
  expect(await call(page, "tasks.read", { id: task.id })).toMatchObject({ title: "断线时的本地修改" });
});
