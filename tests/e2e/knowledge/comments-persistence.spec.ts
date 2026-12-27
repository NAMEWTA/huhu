import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp } from "../helpers/launch.js";
import { openNoteProperties, treeFolder, treeMenu } from "../helpers/tree.js";

async function openComments(page: Page): Promise<void> {
  const toggle = page.getByTestId("note-toolbar").getByRole("button", { name: "文档详情", exact: true });
  await expect(toggle).toBeVisible();
  // 详情栏随文档挂载。按钮就绪后，在同一次 DOM 调用中读取状态并按需打开。
  await toggle.evaluate((button) => {
    if (!(button instanceof HTMLElement)) throw new Error("实际文档详情按钮身份无效");
    if (button.getAttribute("aria-expanded") === "false") button.click();
  });
  await page.getByTestId("note-inspector").getByRole("tab", { name: "批注" }).click();
}

test("D01 / D06 属性评论取消不落盘，创建后重开与移动均保留", async () => {
  const { page, vault, close } = await openApp();
  try {
    mkdirSync(path.join(vault, "目标"));
    writeFileSync(path.join(vault, "目标", "占位.md"), "目标文件夹\n");
    const originalPath = path.join(vault, "带批注.md");
    const movedPath = path.join(vault, "目标", "带批注.md");
    writeFileSync(originalPath, "---\ntitle: 可批注\n---\n\n正文\n");
    const storage = path.join(vault, ".huhu/notes/comments");
    const files = () => (existsSync(storage) ? readdirSync(storage) : []);
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const row = page.locator('[data-testid="notes-resource-tree"] [data-item-path="带批注.md"]');
    const movedRow = page.locator('[data-testid="notes-resource-tree"] [data-item-path="目标/带批注.md"]');
    await row.click();

    const properties = await openNoteProperties(page);
    const trigger = properties.getByTestId("property-comment-button").and(page.locator('[data-key="title"]'));
    const input = page.getByPlaceholder("添加评论", { exact: true });
    await trigger.click();
    await input.fill("应当取消");
    await page.getByRole("button", { name: "取消", exact: true }).click();
    await expect(input).toHaveCount(0);
    expect(files()).toHaveLength(0);
    await trigger.click();
    await input.fill("保留属性批注");
    await input.press("Enter");
    await expect.poll(files).toHaveLength(1);
    const [id] = files();
    const stored = () => readFileSync(path.join(storage, id!), "utf8");
    expect(stored()).toContain("target: property");
    expect(stored()).toContain("保留属性批注");
    expect(stored()).not.toContain("应当取消");

    await openComments(page);
    await page.getByRole("button", { name: "关闭 带批注", exact: true }).click();
    await row.click();
    await openComments(page);
    await expect(page.getByTestId("comment-thread")).toContainText("保留属性批注");

    await treeMenu(page, row, "移动到…");
    await page.getByLabel("文件夹", { exact: true }).selectOption("目标");
    await page.getByRole("button", { name: "移动", exact: true }).click();
    await expect.poll(() => existsSync(movedPath)).toBe(true);
    expect(existsSync(originalPath)).toBe(false);
    await expect.poll(stored).toContain("documentPath: 目标/带批注.md");
    // 等活动标签切到新路径再定位，避免与文件树刷新交错，误把目标目录收起。
    const movedTab = page.getByTestId("document-tabs").getByRole("tab", { name: "带批注", exact: true });
    await expect(movedTab).toHaveAttribute("title", "目标/带批注.md");
    await expect(movedTab).toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: "定位当前文件", exact: true }).click();
    const parent = treeFolder(page, "目标");
    await expect(parent).toBeVisible();
    await expect(parent).toHaveAttribute("aria-expanded", "true");
    await expect(movedRow).toBeVisible();
    await expect(movedRow).toHaveAttribute("aria-selected", "true");
    await movedRow.click();
    await openComments(page);
    await expect(page.getByTestId("comment-thread")).toContainText("保留属性批注");

    expect(files()).toEqual([id]);
    expect(stored()).toContain("documentPath: 目标/带批注.md");
  } finally {
    await close();
  }
});
