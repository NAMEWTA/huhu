import { expect, test, type Locator } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { TaskDto, TaskFolderTree, TaskFolderWriteResult } from "../../../packages/contracts/src/index.js";
import { convertCaptureToFolder, type PendingCapture } from "../helpers/inbox-task.js";
import { openApp, stubSystemTrash, withPluginChoices } from "../helpers/launch.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function expectCentered(dialog: Locator) {
  await expect(dialog).toBeVisible();
  await expect
    .poll(() =>
      dialog.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return element.matches(":modal") && Math.abs(box.x + box.width / 2 - innerWidth / 2) <= 2 && Math.abs(box.y + box.height / 2 - innerHeight / 2) <= 2;
      }),
    )
    .toBe(true);
}

test("阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列", async ({ browserName: _browserName }, testInfo) => {
  test.setTimeout(120_000);
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ homecli: true, inbox: true }));
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await engineReady(page);
    await call(page, "settings.update", { patch: { appearance: { motion: "system" } } });
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setMinimumSize(640, 720);
      win.setContentSize(640, 720);
    });
    const trash = path.join(vault, ".huhu", "stage1-trash-fixture");
    await stubSystemTrash(app, trash);
    const folder = async (name: string) => (await call<TaskFolderWriteResult>(page, "tasks.folders.create", { name, parentId: null })).folder;
    const remove = await folder("临时准备");
    const keep = await folder("正式交付");
    const create = (title: string, folderId: string, prerequisiteIds: string[] = []) => call<TaskDto>(page, "tasks.create", { title, folderId, prerequisiteIds });
    const doomed = await create("临时准备原行", remove.id);
    const dependent = await create("待解锁的交付", keep.id, [doomed.id]);
    const retained = await create("保留的交付", keep.id);
    const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
    const agent = await call<TaskDto>(page, "tasks.agent.create", {
      title: "完成人工验收的 Agent 待办",
      body: "用于窄屏详情往返的历史项",
      folderId: keep.id,
      execution: { provider: "codex", spaceId: space!.id, target: { mode: "new" } },
    });
    const complete = (task: TaskDto) => call(page, "tasks.setStatus", { id: task.id, expectedVersion: task.version, status: "completed" });
    await complete(agent);
    // 完成时间精确到秒，同秒按 ID 排序；跨过一秒，Agent 项稳定排在已完成列表底部。
    await page.waitForTimeout(1_100);
    for (let index = 1; index <= 14; index++) await complete(await create(`完成历史 ${index}`, keep.id));

    const enter = (name: string) => openModuleFromDrawer(page, name);
    await enter("任务");
    const workspace = page.getByTestId("task-workspace");
    await expect(workspace).toHaveAttribute("data-tier", "narrow");
    expect(await workspace.evaluate((element) => element.clientWidth)).toBeLessThan(680);
    const active = workspace.locator('.tasks-views > [data-layer="active"]');
    const list = active.getByTestId("task-list");
    const row = (id: string) => list.getByTestId("task-row").and(page.locator(`[data-task-id="${id}"]`));
    const nav = () => workspace.getByTestId("task-nav-toggle").click();
    const go = async (view: "next" | "completed") => {
      await nav();
      await workspace.getByTestId(`task-nav-${view}`).click();
    };

    await expect(active.getByTestId("task-page-title")).toHaveText("接下来");
    const [fade] = await Promise.all([
      page.waitForFunction(() => {
        const root = document.querySelector('.tasks-views[data-transition="peer"]');
        const incoming = root?.querySelector('[data-layer="active"][data-pane="completed"]');
        const outgoing = root?.querySelector('[data-layer="leaving"][data-pane="next"][inert]');
        if (!incoming || !outgoing) return;
        const duration = (layer: Element) => layer.getAnimations()[0]?.effect?.getTiming().duration;
        return { incoming: duration(incoming), outgoing: duration(outgoing) };
      }),
      go("completed"),
    ]);
    try {
      expect(await fade.jsonValue()).toEqual({ incoming: 200, outgoing: 200 });
    } finally {
      await fade.dispose();
    }
    await expect(workspace.locator('.tasks-views > [data-layer="leaving"]')).toHaveCount(0);
    await expect(active.getByTestId("task-page-title")).toHaveText("已完成");
    const trigger = row(agent.id).getByTestId("task-open");
    await trigger.scrollIntoViewIfNeeded();
    await expect(trigger).toBeInViewport();
    const scrollPosition = () => list.evaluate((element) => element.scrollTop);
    const originalScroll = await scrollPosition();
    expect(originalScroll).toBeGreaterThan(0);
    const pane = workspace.getByTestId("task-pane");
    await trigger.click();
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await expect(pane).toHaveAttribute("data-detail", "open");
    await expect(pane.locator(".hu-master-detail-master")).toHaveAttribute("inert", "");
    await expect(pane.getByTestId("detail-title")).toHaveText(agent.title);
    await expect(pane.getByTestId("detail-agent")).toBeVisible();
    await pane.getByTestId("task-pane-back").click();
    await expect(pane).toHaveAttribute("data-detail", "closed");
    await expect(trigger).toBeFocused();
    await expect.poll(scrollPosition).toBe(originalScroll);

    // The filter belongs to Next. The completed-history round trip stays on its own page.
    await go("next");
    await expect(row(doomed.id)).toBeVisible();
    await expect(row(retained.id)).toBeVisible();
    await expect(row(dependent.id)).toHaveCount(0);
    const filter = page.getByTestId("task-filter-dialog");
    const openFilter = () => active.getByTestId("task-filter-open").click();
    await openFilter();
    await expectCentered(filter);
    await filter.getByRole("checkbox", { name: keep.name, exact: true }).check();
    await filter.getByRole("button", { name: "取消", exact: true }).click();
    await expect(filter).toBeHidden();
    await expect(row(doomed.id)).toBeVisible();
    await openFilter();
    await expect(filter.getByRole("checkbox", { name: keep.name, exact: true })).not.toBeChecked();
    await filter.getByRole("checkbox", { name: keep.name, exact: true }).check();
    await filter.getByTestId("task-filter-apply").click();
    await expect(filter).toBeHidden();
    await expect(row(doomed.id)).toHaveCount(0);
    await expect(row(retained.id)).toBeVisible();

    const folderLink = workspace.getByTestId("task-folder-link").filter({ hasText: remove.name });
    await nav();
    await folderLink.click();
    await expect(row(doomed.id)).toBeVisible();
    const deletion = page.getByTestId("task-folder-delete-dialog");
    const openDelete = async () => {
      await active.getByTestId("task-folder-menu-open").click();
      await page.getByTestId("task-folder-menu").getByRole("menuitem", { name: "删除分类", exact: true }).click();
      await expectCentered(deletion);
      await expect(deletion).toContainText("1 个分类、1 项待办、1 条跨界关系");
    };
    const read = (id: string) => call<TaskDto>(page, "tasks.read", { id });
    const graph = () => call<{ graphVersion: string; edges: [string, string][] }>(page, "tasks.dependencies.graph", {});
    const before = await graph();
    expect(before.edges).toEqual([[doomed.id, dependent.id]]);
    const doomedFile = await readFile(path.join(vault, doomed.path), "utf8");
    const dependentFile = await readFile(path.join(vault, dependent.path), "utf8");
    await openDelete();
    await deletion.getByRole("button", { name: "取消", exact: true }).click();
    await expect(deletion).toBeHidden();
    await expect(row(doomed.id)).toBeVisible();
    expect(await call(page, "tasks.deletions.list", {})).toEqual([]);
    expect(await graph()).toEqual(before);
    expect(await readFile(path.join(vault, doomed.path), "utf8")).toBe(doomedFile);
    expect(await readFile(path.join(vault, dependent.path), "utf8")).toBe(dependentFile);

    await openDelete();
    await deletion.getByRole("button", { name: "确认", exact: true }).click();
    const receipt = page.getByTestId("task-delete-receipt");
    await expect(receipt.locator('[data-deletion-status="removed"]')).toContainText("已移入回收站");
    const operationId = await receipt.locator("[data-operation-id]").getAttribute("data-operation-id");
    expect(operationId).toBeTruthy();
    expect(await call(page, "tasks.deletions.list", {})).toMatchObject([{ operationId, state: "complete", foldersRemoved: [remove.id], items: [{ id: doomed.id, result: { status: "removed", disposition: "trash" } }] }]);
    await expect(row(doomed.id)).toHaveCount(0);
    expect(await readFile(path.join(trash, path.basename(doomed.path)), "utf8")).toBe(doomedFile);
    await expect(readFile(path.join(vault, doomed.path), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
    expect((await graph()).edges).toEqual([]);
    expect(await read(dependent.id)).toMatchObject({ id: dependent.id, folderId: keep.id, prerequisiteIds: [], readiness: "ready" });
    expect((await call<TaskFolderTree>(page, "tasks.folders.list", {})).folders.map(({ id }) => id)).toEqual([keep.id]);
    await receipt.locator(".hu-modal-footer").getByRole("button", { name: "关闭", exact: true }).click();
    await go("next");
    await expect(row(dependent.id)).toBeVisible();

    const capture = await call<PendingCapture>(page, "inbox.capture", { title: "收件转为交付待办", body: "保留分类、正文与原收件身份。" });
    await enter("收件箱");
    await expect(page.getByTestId("capture-item").filter({ hasText: capture.title })).toBeVisible();
    await enter("任务");
    await expect(active.getByTestId("task-page-title")).toHaveText("接下来");
    await expect(list.getByText(capture.title, { exact: true })).toHaveCount(0);
    const taskId = await convertCaptureToFolder(page, capture, keep.id);
    await expect(row(taskId)).toContainText(capture.title);
    await expect(row(taskId).getByTestId("task-path")).toHaveText(keep.name);
    expect(await read(taskId)).toMatchObject({ id: taskId, folderId: keep.id, body: capture.body, origin: { kind: "inbox", captureId: capture.id } });
    await testInfo.attach("stage1-combo-identities", { body: JSON.stringify({ operationId, removedTaskId: doomed.id, dependentTaskId: dependent.id, captureId: capture.id, taskId }), contentType: "application/json" });
  } finally {
    await close();
  }
});
