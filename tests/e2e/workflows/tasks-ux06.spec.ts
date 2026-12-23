import { calendarTrigger } from "../helpers/date-fields.js";
import { openApp } from "../helpers/launch.js";
import { expect, test } from "@playwright/test";
import type { TaskDto, TaskFolderWriteResult } from "../../../packages/contracts/src/index.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { openUxMotionApp, readUxMotionCounts, uxMotionRecordCount } from "../helpers/ux-motion-vault.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test("UX06 任务分类悬停、归属与日期就地操作、千条任务内查找依赖", async () => {
  test.setTimeout(120_000);
  const { app, page, close } = await openUxMotionApp();
  try {
    const window = await app.browserWindow(page);
    await window.evaluate((native) => native.setContentSize(1280, 800));
    await engineReady(page);
    expect((await readUxMotionCounts(page)).tasks).toBe(uxMotionRecordCount);
    const { folder } = await call<TaskFolderWriteResult>(page, "tasks.folders.create", {
      parentId: null,
      name: "UX06 核对",
    });
    await enterMotionModule(page, "任务");

    const folderLine = page.getByTestId("task-nav").locator(`[data-folder-id="${folder.id}"]`);
    const folderLink = folderLine.getByTestId("task-folder-link");
    const count = folderLink.locator(".tasks-count");
    const menu = folderLine.locator(".tasks-folder-actions");
    await expect(folderLink).toBeVisible();
    await page.getByTestId("task-quick-title").hover();
    await expect(menu).toHaveCSS("opacity", "0");
    const before = [await folderLink.boundingBox(), await count.boundingBox()];
    expect(before.every(Boolean)).toBe(true);
    await folderLink.hover();
    await expect(menu).toHaveCSS("opacity", "1");
    expect([await folderLink.boundingBox(), await count.boundingBox()]).toEqual(before);

    const draft = page.getByTestId("task-quick-title");
    await draft.fill("UX06 就地编辑");
    const target = page.getByTestId("task-quick-target");
    await target.click();
    const targets = page.getByTestId("task-target-popover");
    await expect(targets).toBeVisible();
    await targets.getByRole("combobox").selectOption(folder.id);
    await expect(targets).toBeHidden();
    await expect(target).toBeFocused();
    await expect(draft).toHaveValue("UX06 就地编辑");
    await page.getByTestId("task-quick-send").click();
    const open = page.getByRole("button", { name: "打开任务 UX06 就地编辑", exact: true });
    await open.click();
    const detail = page.getByTestId("task-detail");
    const id = await detail.getAttribute("data-detail-task-id");
    expect(id).toBeTruthy();
    const due = calendarTrigger(detail.getByTestId("task-due"));
    await due.click();
    await expect(due).toHaveAttribute("aria-expanded", "true");
    const calendar = page.locator(".hu-date-popover").getByRole("grid");
    await expect(calendar).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(calendar).toBeHidden();
    await expect(due).toBeFocused();

    await detail.getByRole("button", { name: "添加前置", exact: true }).click();
    const picker = page.getByTestId("detail-dependency-add");
    const combo = picker.getByRole("combobox", { name: "选择任务" });
    await combo.fill("任务 998");
    await expect(picker.getByRole("option")).toHaveCount(1);
    await combo.press("Enter");
    await picker.getByRole("button", { name: "添加", exact: true }).click();
    await expect(picker).toBeHidden();
    const current = await call<TaskDto>(page, "tasks.read", { id });
    expect(current.folderId).toBe(folder.id);
    expect(current.prerequisiteIds).toHaveLength(1);
    expect((await call<TaskDto>(page, "tasks.read", { id: current.prerequisiteIds[0] })).title).toBe("任务 998");
  } finally {
    await close();
  }
});

test("中文输入与依赖变更保留草稿", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const before = await call<TaskDto>(page, "tasks.create", { title: "核对资料" });
    const task = await call<TaskDto>(page, "tasks.create", { title: "中文草稿" });
    const read = () => call<TaskDto>(page, "tasks.read", { id: task.id });
    await enterMotionModule(page, "任务");
    await page.getByRole("button", { name: "打开任务 中文草稿", exact: true }).click();
    const title = page.getByTestId("detail-title");
    await title.focus();
    await title.dispatchEvent("compositionstart", { data: "" });
    await title.selectText();
    await page.keyboard.insertText("核对后的中文草稿");
    await title.blur();
    expect((await read()).version).toBe(task.version);
    await title.dispatchEvent("compositionend", { data: "核对后的中文草稿" });
    await expect.poll(read).toMatchObject({ title: "核对后的中文草稿" });
    await page.getByTestId("task-dependencies").getByRole("button", { name: "添加前置" }).click();
    const dialog = page.getByTestId("detail-dependency-add");
    await dialog.getByRole("combobox").fill(before.title);
    await dialog.getByRole("option").filter({ hasText: before.title }).click();
    await dialog.getByRole("button", { name: "添加", exact: true }).click();
    await expect
      .poll(read)
      .toMatchObject({ title: "核对后的中文草稿", prerequisiteIds: [before.id], readiness: "waiting" });
  } finally {
    await close();
  }
});
