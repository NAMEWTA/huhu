import { expect, test } from "@playwright/test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { openApp, rmTree } from "../helpers/launch.js";
import { treeFolder, treeItem, treeMenu, treeSettled } from "../helpers/tree.js";
import { engineReady } from "./session-slow-bridge.js";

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
