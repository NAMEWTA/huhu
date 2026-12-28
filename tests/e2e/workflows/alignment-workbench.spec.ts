import { expect, test as base, type Locator, type Page, type Request, type WebSocketRoute } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { TaskDto, TaskFolderWriteResult } from "../../../packages/contracts/src/index.js";
import type { VaultListOutput, VaultReadRangeOutput } from "../../../packages/contracts/src/resources.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const test = base.extend<{ desktop: Awaited<ReturnType<typeof openApp>> }>({
  desktop: async ({ browserName: _browserName }, use) => {
    const desktop = await openApp({}, withPluginChoices({ tasks: true, notes: true }));
    try {
      await engineReady(desktop.page);
      await use(desktop);
    } finally {
      await desktop.close();
    }
  },
});

test.describe.configure({ timeout: 120_000 });
test.use({
  isMobile: true,
  hasTouch: true,
  viewport: { width: 390, height: 844 },
  trace: "off",
  video: "off",
  screenshot: "off",
});

const button = (root: Locator, name: string) => root.getByRole("button", { name, exact: true });
async function openContact(host: Page) {
  await host.getByTestId("notes-open-archives").click();
  await host.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
  await host.getByTestId("archive-row").filter({ hasText: "周宁" }).click();
}
async function revokeAndExpectDenied(page: Page, web: Page, access: { id: string; origin: string }, request: object) {
  await call(page, "access.keys.revoke", { id: access.id });
  await expect(web.getByRole("alert")).toContainText("浏览器会话已失效", { timeout: 12_000 });
  const denied = await web.request.post(access.origin + "/api/v1/call", {
    headers: { origin: access.origin },
    data: request,
  });
  try {
    expect(denied.status()).toBe(401);
  } finally {
    await denied.dispose();
  }
}

const taskWrite = (request: Request) =>
  request.method() === "POST" &&
  request.url().endsWith("/api/v1/call") &&
  request.postDataJSON()?.capability === "tasks.update";

async function expectTouchTarget(control: Locator) {
  await control.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      control.evaluate((node) => {
        const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
        const hits = [left + 2, left + width / 2, right - 2].flatMap((x) =>
          [top + 2, top + height / 2, bottom - 2].map((y) => {
            const target = document.elementFromPoint(x, y);
            return node.contains(target) ? "hit" : (target?.className ?? "outside");
          }),
        );
        return {
          width,
          height,
          radius: getComputedStyle(node).borderRadius,
          largeEnough: width >= 44 && height >= 44,
          hits,
        };
      }),
    )
    .toMatchObject({ largeEnough: true, hits: Array(9).fill("hit") });
}

async function observeEvents(web: Page) {
  let current: { client: WebSocketRoute; server: WebSocketRoute } | undefined;
  let interrupted = false;
  const created: string[] = [];
  await web.routeWebSocket(/\/ws\/events(?:\?|$)/, (socket) => {
    if (interrupted) return socket.close();
    const server = socket.connectToServer();
    current = { client: socket, server };
    server.onMessage((message) => {
      const event = JSON.parse(String(message));
      if (event.type === "entity.changed" && event.payload?.kind === "task" && event.payload.op === "created")
        created.push(event.payload.id);
      socket.send(message);
    });
  });
  return {
    created,
    async interrupt() {
      if (!current) throw new Error("Web 尚未接入工作台事件流");
      interrupted = true;
      await web.context().setOffline(true);
      // Playwright 分开管理代理两端，避免旧订阅继续收到断线期间的事件。
      await current.server.close();
      await current.client.close();
    },
    async restore() {
      const previous = current;
      await web.context().setOffline(false);
      interrupted = false;
      await expect
        .poll(() => current !== previous && new URL(current!.client.url()).searchParams.has("lastSeq"))
        .toBe(true);
    },
  };
}

test("组合 02 新建分类任务后在窄屏编辑原任务，断线回放一次并拒绝撤权后的离线写入", async ({ desktop, page: web }) => {
  const page = desktop.page;
  const folder = async (name: string, parentId: string | null) =>
    (await call<TaskFolderWriteResult>(page, "tasks.folders.create", { name, parentId })).folder;
  const parent = await folder("展览", null);
  const child = await folder("布展", parent.id);
  const task = await call<TaskDto>(page, "tasks.create", {
    title: "布展复核",
    body: "确认展架尺寸",
    folderId: child.id,
  });
  const read = () => call<TaskDto>(page, "tasks.read", { id: task.id });
  const access = await createWebAccess(page, await startLocalHost(page), "组合任务");
  const events = await observeEvents(web);
  await connectWebWorkbench(web, access.link);
  await openModuleFromDrawer(web, "任务");
  await web.getByTestId("task-row").filter({ hasText: task.title }).first().getByTestId("task-open").click();
  const view = web.getByTestId("task-detail");
  const editor = view.getByTestId("task-detail-editor");
  const title = editor.getByRole("textbox", { name: "任务名称" });
  await expect(view).toHaveAttribute("data-detail-task-id", task.id);
  await expect(title).toHaveValue(task.title);
  await title.tap();
  await title.press("End");
  const ime = await web.context().newCDPSession(web);
  await ime.send("Input.imeSetComposition", { text: "fucha", selectionStart: 5, selectionEnd: 5 });
  await expect(title).toHaveValue(task.title + "fucha");
  await ime.send("Input.insertText", { text: "复查" });
  await ime.detach();
  const edited = task.title + "复查";
  for (const width of [819, 820, 821, 820, 390]) {
    await web.setViewportSize({ width, height: 844 });
    await expect(web.locator('[data-region="rail"]')).toHaveCount(width > 820 ? 1 : 0);
    await expect(view).toHaveAttribute("data-detail-task-id", task.id);
    await expect(title).toHaveValue(edited);
    await expect(title).toBeFocused();
  }

  await events.interrupt();
  const inserted = await call<TaskDto>(page, "tasks.create", { folderId: child.id, order: 0, title: "先核对入口" });
  expect(events.created).toEqual([]);
  await events.restore();
  await expect.poll(() => events.created).toEqual([inserted.id]);
  await expect(title).toHaveValue(edited);
  await expect(title).toBeFocused();
  expect(await read()).toMatchObject({ title: task.title, version: task.version });
  const [reply] = await Promise.all([web.waitForResponse((response) => taskWrite(response.request())), title.blur()]);
  const receipt = await reply.json();
  expect(receipt).toMatchObject({ ok: true, data: { id: task.id, title: edited } });
  expect(receipt.data.version).not.toBe(task.version);
  const saved = await read();
  expect(saved).toMatchObject({
    id: task.id,
    title: edited,
    version: receipt.data.version,
    folderId: child.id,
    origin: task.origin,
  });
  expect(readFileSync(path.join(desktop.vault, saved.path), "utf8")).toContain(edited);
  await expect(view.getByTestId("detail-title")).toHaveValue(edited);
  const back = web.getByRole("button", { name: "返回接下来", exact: true });
  await expectTouchTarget(back);
  await back.tap();
  const active = web.locator('.tasks-views > [data-layer="active"]');
  const rows = active.getByTestId("task-row");
  await expect
    .poll(() => rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-task-id"))))
    .toEqual([inserted.id, task.id]);
  const original = rows.and(web.locator('[data-task-id="' + task.id + '"]')).getByTestId("task-open");
  await expect(original).toContainText(edited);

  const after = await call<TaskDto>(page, "tasks.create", {
    folderId: child.id,
    title: "确认进场",
    prerequisiteIds: [task.id],
  });
  await active.getByTestId("task-nav-toggle").tap();
  await web
    .getByTestId("task-nav")
    .locator('[data-folder-id="' + parent.id + '"]')
    .getByTestId("task-folder-link")
    .tap();
  await expect(active.getByTestId("task-page-title")).toHaveText(parent.name);
  await expect(original).toContainText(edited);
  const tabs = active.getByTestId("task-folder-view");
  await tabs.getByRole("tab", { name: "关系图" }).tap();
  const graph = active.locator('.tasks-folder-views > [data-layer="active"]').getByTestId("task-graph");
  for (const id of [task.id, after.id]) {
    await expect(graph.locator('[data-testid="graph-node"][data-task-id="' + id + '"]')).toHaveAttribute(
      "data-scope",
      "inside",
    );
  }
  await expect(graph.getByTestId("graph-relations")).toContainText(edited + " → " + after.title);
  await tabs.getByRole("tab", { name: "列表" }).tap();
  await original.tap();
  await expect(view).toHaveAttribute("data-detail-task-id", task.id);
  await expect(title).toHaveValue(edited);
  await expect(button(view.getByTestId("task-dependencies"), after.title)).toBeVisible();

  // 保留浏览器实际生成的请求体，在原会话撤权后原样重送。
  const offline = "离线草稿不得写回";
  await title.fill(offline);
  await events.interrupt();
  const [failed] = await Promise.all([web.waitForEvent("requestfailed", taskWrite), title.blur()]);
  const pending = failed.postDataJSON();
  expect(pending).toMatchObject({ input: { id: task.id, expectedVersion: saved.version, patch: { title: offline } } });
  await events.restore();
  const marker = await call<TaskDto>(page, "tasks.create", { title: "撤权前确认已恢复订阅" });
  await expect(title).toHaveValue(offline);
  const expectedEvents = [inserted.id, after.id, marker.id];
  await expect.poll(() => events.created).toEqual(expectedEvents);
  expect(await read()).toMatchObject({ title: edited, version: saved.version });
  await revokeAndExpectDenied(page, web, access, pending);
  await expect(view).toBeHidden();
  await call(page, "tasks.create", { title: "撤权后仅桌面可见" });
  const all = await call<TaskDto[]>(page, "tasks.list", { category: "all" });
  expect(all.filter((row) => row.id === task.id)).toMatchObject([{ title: edited, version: saved.version }]);
  expect(events.created).toEqual(expectedEvents);
});

const archiveFile = (page: Page, name: string) => page.getByTestId("archive-file").filter({ hasText: name });

async function addFile(page: Page, kind: "folder" | "note" | "file", name: string, body?: string) {
  await page.getByTestId("archive-new-" + kind).click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel(kind === "note" ? "笔记名称" : "名称", { exact: true }).fill(name);
  await expect(modal.locator("textarea")).toHaveCount(0);
  await modal.getByTestId("archive-" + kind + "-save").click();
  if (body) {
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await editor.click();
    await editor.press("ControlOrMeta+End");
    await editor.press("Enter");
    await page.keyboard.insertText(body);
    await editor.press("ControlOrMeta+s");
  }
}

test("组合 02 新建自定义档案，保留同类原件，Web 从知识库读回正文、子目录和附件", async ({ desktop, page: web }) => {
  const { page, vault } = desktop;
  const type = ".huhu/notes/archives/通讯录/";
  const target = type + "周宁/";
  const dir = target + "校样";
  const disk = (file: string) => readFileSync(path.join(vault, file), "utf8");
  await call(page, "archives.types.save", { name: "资料", fields: [] });
  await call(page, "archives.types.save", { name: "通讯录", fields: [{ name: "负责事项", type: "text" }] });
  await call(page, "archives.create", { type, name: "林可", body: "保持原文", fields: { 负责事项: "布展" } });
  const existing = disk(type + "林可/index.md");
  const source = { title: "周宁", body: "周四带第二版地图。" };
  await call(page, "archives.create", { type, name: source.title, body: source.body, fields: { 负责事项: "印刷" } });
  expect(disk(type + "林可/index.md")).toBe(existing);
  expect(await call(page, "archives.list", { type })).toHaveLength(2);
  await button(page.getByRole("navigation", { name: "功能图标栏" }), "知识库").click();
  await openContact(page);
  const field = (host: Page) => host.getByTestId("archive-fields").getByLabel("负责事项");
  await expect(field(page)).toHaveText("印刷");
  const revision = "核对第二版图例";
  await page.getByTestId("archive-record-fields").click();
  await page.getByTestId("archive-values-dialog").getByLabel("负责事项").fill(revision);
  await page.getByTestId("archive-values-save").click();
  await expect.poll(() => disk(target + "index.md")).toContain(revision);
  await page.getByTestId("archive-open-markdown").click();
  await page.getByTestId("markdown-editor").locator(".ProseMirror").first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  const extra = "印前确认颜色。";
  await page.keyboard.insertText(extra);
  await page.keyboard.press("Control+s");
  await expect.poll(() => disk(target + "index.md")).toContain(extra);
  await expect(page.getByTestId("save-state")).toHaveText("已保存", { timeout: 10_000 });
  await page.getByTestId("archive-open-record-view").click();
  await expect(page.getByTestId("archive-body")).toContainText(extra);

  await addFile(page, "folder", "校样");
  await archiveFile(page, "校样").click();
  await expect(button(page.getByRole("navigation", { name: "当前目录" }), "校样")).toHaveAttribute(
    "aria-current",
    "page",
  );
  const files = { "说明.txt": "", "点位.json": JSON.stringify({ 入口: 2 }), "纪要.md": "修订入口标注。" };
  await addFile(page, "file", "说明.txt");
  await expect(archiveFile(page, "说明.txt")).toBeVisible();
  await page
    .getByTestId("archive-file-input")
    .setInputFiles({ name: "点位.json", mimeType: "application/json", buffer: Buffer.from(files["点位.json"]) });
  await expect(archiveFile(page, "点位.json")).toBeVisible();
  await addFile(page, "note", "纪要", files["纪要.md"]);
  await expect(page.getByTestId("markdown-editor")).toContainText(files["纪要.md"]);
  await expect.poll(() => disk(dir + "/纪要.md")).toContain(files["纪要.md"]);
  await expect(page.getByTestId("save-state")).toHaveText("已保存", { timeout: 10_000 });
  await page.getByTestId("archive-breadcrumb").click();
  await expect(archiveFile(page, "纪要.md")).toBeVisible();
  expect(
    readdirSync(path.join(vault, type), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort(),
  ).toEqual(["林可", "周宁"].sort());
  expect(readdirSync(path.join(vault, dir)).sort()).toEqual(Object.keys(files).sort());

  const access = await createWebAccess(page, await startLocalHost(page), "组合档案");
  await connectWebWorkbench(web, access.link);
  await openModuleFromDrawer(web, "知识库");
  await openContact(web);
  await expect(web.getByTestId("archive-view").getByRole("heading", { name: source.title, exact: true })).toBeVisible();
  await expect(field(web)).toHaveText(revision);
  await expect(web.getByTestId("archive-body")).toContainText(source.body);
  await expect(web.getByTestId("archive-body")).toContainText(extra);
  await expect(web.getByRole("dialog", { name: "笔记列表" })).toBeHidden();
  const proof = archiveFile(web, "校样");
  await expect(proof).toBeVisible();
  await proof.tap({ timeout: 10_000 });
  await expect(button(web.getByRole("navigation", { name: "当前目录" }), "校样")).toHaveAttribute(
    "aria-current",
    "page",
  );
  const listing = await call<VaultListOutput>(web, "vault.list", { dir });
  expect(listing.entries.map((entry) => entry.path).sort()).toEqual(
    Object.keys(files)
      .map((leaf) => dir + "/" + leaf)
      .sort(),
  );
  for (const [leaf, content] of Object.entries(files)) {
    await expect(archiveFile(web, leaf)).toBeVisible();
    const file = dir + "/" + leaf;
    const chunk = await call<VaultReadRangeOutput>(web, "vault.readRange", { path: file, offset: 0, length: 4096 });
    expect(chunk.eof).toBe(true);
    expect(Buffer.from(chunk.base64, "base64").toString("utf8")).toBe(disk(file));
    if (content) expect(disk(file)).toContain(content);
    else expect(disk(file)).toBe("");
  }
  await web.setViewportSize({ width: 1280, height: 900 });
  await web.getByTestId("notes-section-all").click();
  const tree = web.getByTestId("notes-resource-tree");
  await expect(tree).toBeVisible();
  await expect(tree.locator('[data-item-path^=".huhu/"]')).toHaveCount(0);
  await expect(tree.locator('[data-item-path="Archives/"]')).toHaveCount(0);
  expect(await call(page, "archives.list", { type })).toHaveLength(2);
  expect(disk(type + "林可/index.md")).toBe(existing);
  await revokeAndExpectDenied(page, web, access, {
    capability: "vault.readRange",
    input: { path: dir + "/点位.json", offset: 0, length: 4096 },
    requestId: randomUUID(),
  });
});
