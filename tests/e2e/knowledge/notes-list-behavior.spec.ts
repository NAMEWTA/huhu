import { expect, test } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp } from "../helpers/launch.js";
import { openNoteProperties, treeFolder, treeItem, treeSettled } from "../helpers/tree.js";
import { engineReady } from "./session-slow-bridge.js";

test("A19 选中行菜单留在树内，标签胶囊与输入同排，长结果滚动后能打开并读回原文档", async () => {
  test.setTimeout(120_000);
  const filename = "属性测试.md";
  const { page, vault, close } = await openApp({}, (root) => {
    writeFileSync(path.join(root, filename), "---\ntags: [计划, 冬季]\n---\n\n保留正文。\n");
    mkdirSync(path.join(root, "项目清单"));
    for (let i = 0; i < 240; i++)
      writeFileSync(
        path.join(root, "项目清单", "清单记录-" + String(i).padStart(3, "0") + ".md"),
        "平铺正文 " + i + "\n",
      );
  });
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1440, height: 920 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    await expect(treeFolder(page, "项目清单").locator("[data-ok-ext-badge]")).toHaveText("240");
    const row = treeItem(page, filename);
    await row.click();
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror").first();
    await expect(editor).toContainText("保留正文");
    await row.hover();
    const trigger = page.getByTestId("notes-resource-tree").locator('[data-type="context-menu-trigger"]:visible');
    await expect(trigger).toBeVisible();
    const bounds = await page.getByTestId("notes-explorer-tree").boundingBox();
    const action = await trigger.boundingBox();
    if (!bounds || !action) throw Error("菜单按钮没有可测量的边界");
    expect(action.x + action.width).toBeLessThan(bounds.x + bounds.width);
    await trigger.click();
    await expect(page.getByRole("menuitem").first()).toBeVisible();
    await page.keyboard.press("Escape");
    const properties = await openNoteProperties(page);
    const tags = properties.locator('[data-testid="list-widget"][data-key="tags"]');
    const input = tags.getByTestId("list-chip-input");
    await expect(tags.getByTestId("list-chip")).toHaveCount(2);
    await expect(input).toBeEditable();
    const inline = await tags.evaluate((node) => {
      const parts = Array.from(node.querySelectorAll('[data-testid="list-chip"],input'), (item) =>
        item.getBoundingClientRect(),
      );
      return Math.max(...parts.map((box) => box.top)) < Math.min(...parts.map((box) => box.bottom));
    });
    expect(inline).toBe(true);
    await input.fill("#归档");
    await input.press("Enter");
    await expect(tags.getByTestId("list-chip")).toHaveCount(3);
    const disk = () => readFileSync(path.join(vault, filename), "utf8");
    await expect.poll(disk, { timeout: 15_000 }).toContain("归档");
    expect(disk()).toContain("保留正文");
    const search = page.getByLabel("筛选资料", { exact: true });
    await search.fill("清单记录");
    const list = page.getByTestId("notes-explorer-tree");
    const results = list.getByTestId("note-item");
    await expect(results.first()).toBeVisible();
    expect(await results.count()).toBeLessThan(200);
    const first = await results.first().getAttribute("title");
    await list.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await expect(results.last()).toBeInViewport();
    const target = results.last();
    const selected = await target.getAttribute("title");
    expect(selected).toMatch(/^项目清单\/清单记录-\d{3}\.md$/u);
    expect(selected).not.toBe(first);
    await target.click();
    await expect(editor).toContainText("平铺正文");
    await search.fill("");
    await treeItem(page, filename).click();
    await expect(editor).toContainText("保留正文");
    await openNoteProperties(page);
    await expect(tags.getByTestId("list-chip").filter({ hasText: "归档" })).toHaveCount(1);
  } finally {
    await close();
  }
});
