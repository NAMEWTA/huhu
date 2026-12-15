import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { openApp, rmTree, withPluginChoices } from "../helpers/launch.js";
import { treeFolder, treeItem, treeMenu, treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("U03 Linux 笔记和文件夹进入系统回收站，系统外部还原后重新出现在文件树", async () => {
  test.skip(process.platform !== "linux", "此用例核对 Linux 的 XDG Trash 目录");
  const dataHome = mkdtempSync(path.join(tmpdir(), "huhu-e2e-xdg-"));
  const file = "U03 系统删除笔记.md";
  const folder = "U03 系统删除文件夹";
  const original = "原始正文\n";
  try {
    const { page, vault, close } = await openApp({ XDG_DATA_HOME: dataHome }, (root) => {
      writeFileSync(path.join(root, file), original);
      mkdirSync(path.join(root, folder, "空目录"), { recursive: true });
      writeFileSync(path.join(root, folder, "正文.md"), original);
    });
    try {
      await engineReady(page);
      await page.getByRole("button", { name: "知识库", exact: true }).first().click();
      await treeSettled(page);
      await expect(page.getByTestId("notes-module").getByRole("tab", { name: "回收站" })).toHaveCount(0);
      const trashFiles = path.join(dataHome, "Trash", "files");
      for (const item of [file, folder]) {
        const row = item === file ? treeItem(page, item) : treeFolder(page, item);
        await treeMenu(page, row, /删除|移到/);
        const dialog = page.getByTestId("notes-delete-dialog");
        await expect(dialog).toContainText(item);
        await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
        await dialog.getByTestId("notes-delete-confirm").click();
        await expect(dialog).toBeHidden();
        await expect(row).toHaveCount(0);
        expect(existsSync(path.join(vault, item))).toBe(false);
        expect(existsSync(path.join(dataHome, "Trash", "info", `${item}.trashinfo`))).toBe(true);
      }
      expect(readFileSync(path.join(trashFiles, file), "utf8")).toBe(original);
      expect(readFileSync(path.join(trashFiles, folder, "正文.md"), "utf8")).toBe(original);
      expect(existsSync(path.join(trashFiles, folder, "空目录"))).toBe(true);
      renameSync(path.join(trashFiles, file), path.join(vault, file));
      renameSync(path.join(trashFiles, folder), path.join(vault, folder));
      await expect(treeItem(page, file)).toBeVisible();
      await expect(treeFolder(page, folder)).toBeVisible();
    } finally {
      await close();
    }
  } finally {
    rmTree(dataHome);
  }
});

const captureRow = (page: Page, title: string) => page.getByTestId("capture-item").filter({ has: page.getByText(title, { exact: true }) });
const openRowDelete = async (page: Page, title: string) => {
  await page.getByRole("button", { name: `${title}的操作`, exact: true }).click();
  await page.getByRole("button", { name: `删除 ${title}`, exact: true }).click();
  return page.getByTestId("inbox-delete-dialog");
};
const pendingTab = (page: Page) => page.getByRole("tablist", { name: "收集状态" }).getByRole("tab", { name: "待处理", exact: true });

test("MO03 收件箱行删除：初始焦点在取消，遮罩与 Esc 保留记录，回执后只有该行折叠，计数与列表一致", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await engineReady(page);
    for (const title of ["删除甲", "删除乙", "删除丙"]) await call(page, "inbox.capture", { title, body: `${title}的正文` });
    await page.getByRole("button", { name: "收件箱", exact: true }).first().click();
    await expect(pendingTab(page)).toContainText("3");

    const dialog = await openRowDelete(page, "删除乙");
    await expect(dialog).toContainText("删除乙");
    await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
    // 居中：弹窗中心落在窗口中心附近
    const box = (await dialog.boundingBox())!;
    const view = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
    expect(Math.abs(box.x + box.width / 2 - view.width / 2)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - view.height / 2)).toBeLessThan(view.height / 4);

    // 遮罩不关闭，Esc 关闭且记录仍在
    await page.mouse.click(4, 4);
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(captureRow(page, "删除乙")).toHaveCount(1);
    await expect(pendingTab(page)).toContainText("3");
    await expect(page.getByRole("button", { name: "删除乙的操作" })).toBeFocused();

    // 确认：回执后计数立即减一，只有被删除的行折叠，折叠结束后从列表移除
    await openRowDelete(page, "删除乙");
    await dialog.getByRole("button", { name: "移到系统回收站" }).click();
    await expect(dialog).toBeHidden();
    await expect(pendingTab(page)).toContainText("2");
    await expect(captureRow(page, "删除乙")).toHaveCount(0);
    await expect(captureRow(page, "删除甲")).toBeVisible();
    await expect(captureRow(page, "删除丙")).toBeVisible();
    await expect(page.locator(".hu-swipe-row[data-collapsing]")).toHaveCount(0);
    expect((await call<{ title: string }[]>(page, "inbox.list", { status: "pending" })).map(({ title }) => title).sort()).toEqual(["删除丙", "删除甲"]);

    // 减少动效：行立即消失
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openRowDelete(page, "删除丙");
    await dialog.getByRole("button", { name: "移到系统回收站" }).click();
    await expect(captureRow(page, "删除丙")).toHaveCount(0);
    await expect(pendingTab(page)).toContainText("1");
  } finally {
    await close();
  }
});

test("MO03 收件箱行删除：系统拒收后焦点回到取消，取消保留记录，二次确认永久删除后才折叠", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await app.evaluate(({ shell }) => {
      shell.trashItem = async () => {
        throw new Error("fixture refuses trash");
      };
    });
    await engineReady(page);
    for (const title of ["拒收甲", "拒收乙"]) await call(page, "inbox.capture", { title, body: `${title}的正文` });
    await page.getByRole("button", { name: "收件箱", exact: true }).first().click();

    const dialog = await openRowDelete(page, "拒收甲");
    await dialog.getByRole("button", { name: "移到系统回收站" }).click();
    await expect(dialog).toContainText("此操作无法撤销");
    await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
    await expect(captureRow(page, "拒收甲")).toHaveCount(1);
    await expect(pendingTab(page)).toContainText("2");

    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(dialog).toBeHidden();
    await expect(captureRow(page, "拒收甲")).toHaveCount(1);
    expect(await call<unknown[]>(page, "inbox.list", { status: "pending" })).toHaveLength(2);

    await openRowDelete(page, "拒收甲");
    await dialog.getByRole("button", { name: "移到系统回收站" }).click();
    await expect(dialog).toContainText("此操作无法撤销");
    await expect(pendingTab(page)).toContainText("2");
    await dialog.getByRole("button", { name: "永久删除", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(pendingTab(page)).toContainText("1");
    await expect(captureRow(page, "拒收甲")).toHaveCount(0);
    await expect(captureRow(page, "拒收乙")).toBeVisible();
  } finally {
    await close();
  }
});

test("MO03 收件箱行删除：对象版本已变化时保留对象与记录，显示可读错误", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await engineReady(page);
    const { id } = await call<{ id: string }>(page, "inbox.capture", { title: "版本冲突", body: "正文" });
    await page.getByRole("button", { name: "收件箱", exact: true }).first().click();
    const dialog = await openRowDelete(page, "版本冲突");
    // 对话框打开后记录在别处被改动：按实际版本拒绝，不删除
    await call(page, "inbox.dismiss", { id });
    await dialog.getByRole("button", { name: "移到系统回收站" }).click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(dialog).toContainText("版本冲突");
    await expect(dialog.getByRole("button", { name: "移到系统回收站" })).toBeEnabled();
    expect(await call<{ id: string }[]>(page, "inbox.list", { status: "dismissed" })).toEqual([expect.objectContaining({ id })]);
    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(dialog).toBeHidden();
  } finally {
    await close();
  }
});

const archiveRow = (page: Page, name: string) => page.getByTestId("archive-row").filter({ hasText: name });
const openArchiveRowDelete = async (page: Page, name: string) => {
  await page.getByRole("button", { name: `${name}的操作`, exact: true }).click();
  await page.getByRole("button", { name: `删除 ${name}`, exact: true }).click();
  return page.locator("dialog[open]");
};
async function seedContacts(page: Page, names: string[]) {
  await engineReady(page);
  await call(page, "archives.types.save", { name: "通讯录", fields: [{ name: "电话", type: "text" }] });
  for (const name of names) await call(page, "archives.create", { type: "通讯录", name, fields: { 电话: "123" } });
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  await page.getByTestId("notes-open-archives").click();
  await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
  await expect(archiveRow(page, names[0]!)).toBeVisible();
}

test("MO08 档案记录行删除（13 → 07）：行内「…」进入确认，初始焦点在取消，取消保留，回执后只有该行收起，打开着的记录标签随之关闭", async () => {
  test.skip(process.platform !== "linux", "此用例核对 Linux 的 XDG Trash 目录");
  const dataHome = mkdtempSync(path.join(tmpdir(), "huhu-e2e-xdg-"));
  try {
    const { page, vault, close } = await openApp({ XDG_DATA_HOME: dataHome }, withPluginChoices({ ledger: true }));
    try {
      await seedContacts(page, ["张三", "李四", "王五"]);
      // 打开李四：宽屏下记录页在列表右侧，同时存在一个记录标签
      await archiveRow(page, "李四").click();
      await expect(page.locator('[data-tab-kind="archive-record"]')).toHaveCount(1);
      await expect(page.getByTestId("archive-view")).toContainText("李四");

      const dialog = await openArchiveRowDelete(page, "张三");
      await expect(dialog).toContainText("张三");
      await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
      await dialog.getByRole("button", { name: "取消" }).click();
      await expect(dialog).toBeHidden();
      await expect(archiveRow(page, "张三")).toHaveCount(1);
      expect(existsSync(path.join(vault, ".huhu/notes/archives", "通讯录", "张三", "index.md"))).toBe(true);

      await openArchiveRowDelete(page, "张三");
      await page.getByTestId("archive-row-delete-confirm").click();
      await expect(dialog).toBeHidden();
      await expect(archiveRow(page, "张三")).toHaveCount(0);
      await expect(archiveRow(page, "李四")).toBeVisible();
      await expect(archiveRow(page, "王五")).toBeVisible();
      await expect(page.locator(".hu-swipe-row[data-collapsing]")).toHaveCount(0);
      expect(existsSync(path.join(vault, ".huhu/notes/archives", "通讯录", "张三"))).toBe(false);
      expect(existsSync(path.join(dataHome, "Trash", "info", "张三.trashinfo"))).toBe(true);
      // 其余行与已打开的记录页不受影响
      await expect(page.getByTestId("archive-view")).toContainText("李四");

      // 删除正在打开的那条：行收起后记录标签关闭，右侧回到空状态
      await openArchiveRowDelete(page, "李四");
      await page.getByTestId("archive-row-delete-confirm").click();
      await expect(archiveRow(page, "李四")).toHaveCount(0);
      await expect(page.locator('[data-tab-kind="archive-record"]')).toHaveCount(0);
      await expect(page.getByTestId("archive-browser")).toContainText("选择一条档案查看");

      // 减少动效：行立即消失
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openArchiveRowDelete(page, "王五");
      await page.getByTestId("archive-row-delete-confirm").click();
      await expect(archiveRow(page, "王五")).toHaveCount(0);
    } finally {
      await close();
    }
  } finally {
    rmTree(dataHome);
  }
});

test("MO08 档案记录行删除：系统拒收后仍在确认框内，取消保留记录，二次确认永久删除后才收起", async () => {
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    await app.evaluate(({ shell }) => {
      shell.trashItem = async () => {
        throw new Error("fixture refuses trash");
      };
    });
    await seedContacts(page, ["拒收甲", "拒收乙"]);
    const dialog = await openArchiveRowDelete(page, "拒收甲");
    await page.getByTestId("archive-row-delete-confirm").click();
    await expect(dialog).toContainText("此操作无法撤销");
    await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
    await expect(archiveRow(page, "拒收甲")).toHaveCount(1);
    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(dialog).toBeHidden();
    await expect(archiveRow(page, "拒收甲")).toHaveCount(1);
    expect(existsSync(path.join(vault, ".huhu/notes/archives", "通讯录", "拒收甲", "index.md"))).toBe(true);

    await openArchiveRowDelete(page, "拒收甲");
    await page.getByTestId("archive-row-delete-confirm").click();
    await expect(dialog).toContainText("此操作无法撤销");
    await dialog.getByRole("button", { name: "永久删除", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(archiveRow(page, "拒收甲")).toHaveCount(0);
    await expect(archiveRow(page, "拒收乙")).toBeVisible();
    expect(existsSync(path.join(vault, ".huhu/notes/archives", "通讯录", "拒收甲"))).toBe(false);
  } finally {
    await close();
  }
});
