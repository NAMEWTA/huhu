import { chromium, expect, test, type Page, type Request } from "@playwright/test";
import type { TaskFolderWriteResult } from "../../../packages/contracts/src/index.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

function folderLink(page: Page, id: string) {
  return page.locator(`[data-folder-id="${id}"]`).getByTestId("task-folder-link");
}

async function seedFolders(page: Page) {
  await engineReady(page);
  const { folder: parent } = await call<TaskFolderWriteResult>(page, "tasks.folders.create", {
    parentId: null,
    name: "发布计划",
  });
  const { folder } = await call<TaskFolderWriteResult>(page, "tasks.folders.create", {
    parentId: parent.id,
    name: "待编辑分类",
  });
  return { folder, parent };
}

function controls(page: Page) {
  const active = page.locator('.tasks-views > [data-layer="active"]');
  const menu = page.getByRole("menu", { name: /^文件夹操作/ });
  return {
    active,
    trigger: active.getByTestId("task-folder-menu-open"),
    menu,
    edit: menu.getByRole("menuitem", { name: "改名与外观", exact: true }),
    editor: page.getByRole("dialog", { name: "编辑分类", exact: true }),
  };
}

async function renameFolder(page: Page, name: string, submit: "press" | "tap") {
  const { active, editor, trigger } = controls(page);
  await expect(editor).toBeVisible();
  await editor.getByLabel("分类名称").fill(name);
  const save = editor.getByRole("button", { name: "保存分类", exact: true });
  const writes: Request[] = [];
  const record = (request: Request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/api/v1/call") &&
      request.postDataJSON()?.capability === "tasks.folders.update"
    )
      writes.push(request);
  };
  page.on("request", record);
  try {
    if (submit === "tap") await save.tap();
    else await save.press("Enter");
    await expect(editor).toHaveCount(0);
    await expect(active.getByTestId("task-page-title")).toHaveText(name);
    await expect(trigger).toBeFocused();
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: `已更新分类「${name}」` })).toHaveCount(1);
    expect(writes).toHaveLength(1);
  } finally {
    page.off("request", record);
  }
}

test("UI02 Electron 分类菜单键盘回焦、单次反馈与删除后回父分类", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ tasks: true }));
  try {
    await page.setViewportSize({ width: 1280, height: 820 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const { folder, parent } = await seedFolders(page);
    await page.locator('[data-region="rail"]').getByRole("button", { name: "任务", exact: true }).click();
    await folderLink(page, folder.id).click();
    const { editor, edit, menu, trigger } = controls(page);
    await trigger.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: "新建子分类" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(edit).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(menu).toHaveCount(0);

    await trigger.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(editor.getByLabel("分类名称")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await renameFolder(page, "发布验收", "press");

    await trigger.click();
    await menu.getByRole("menuitem", { name: "删除分类" }).click();
    await page.getByTestId("task-folder-delete-dialog").getByRole("button", { name: "确认", exact: true }).click();
    const receipt = page.getByTestId("task-delete-receipt");
    await expect(receipt).toBeVisible();
    await receipt.getByRole("button", { name: "关闭", exact: true }).last().click();
    await expect(folderLink(page, folder.id)).toHaveCount(0);
    await expect(folderLink(page, parent.id)).toBeFocused();
  } finally {
    await close();
  }
});

test("UI02 公开 Web 减动下触控分类菜单只保存一次并回焦", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp({}, withPluginChoices({ tasks: true }));
  try {
    const { folder } = await seedFolders(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "分类菜单验收");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 800 } });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await connectWebWorkbench(page, access.link);
      await openModuleFromDrawer(page, "任务");
      await page.locator('.tasks-views > [data-layer="active"]').getByTestId("task-nav-toggle").tap();
      await folderLink(page, folder.id).tap();
      const { trigger, edit } = controls(page);
      await trigger.tap();
      await expect(edit).toBeVisible();
      await expect.poll(async () => (await edit.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      await edit.tap();
      await renameFolder(page, "触控验收", "tap");
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
