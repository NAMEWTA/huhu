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
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror:visible");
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
    await expect(editor).toHaveCount(1);
    await expect(editor).toContainText(readFileSync(path.join(vault, selected!), "utf8").trim());
    await search.fill("");
    await treeSettled(page);
    await treeItem(page, filename).click();
    await expect(editor).toHaveCount(1);
    await expect(editor).toContainText("保留正文");
    await openNoteProperties(page);
    await expect(tags.getByTestId("list-chip").filter({ hasText: "归档" })).toHaveCount(1);
  } finally {
    await close();
  }
});

test("A19 自动保存不重列目录，关闭关联栏后不再读取反链，打开时重新校准", async () => {
  const filename = "校准笔记.md";
  const { page, vault, close } = await openApp({}, (root) =>
    writeFileSync(path.join(root, filename), "# 校准笔记\n\n测试正文。\n"),
  );
  try {
    await engineReady(page);
    const reads: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
      const { capability, input } = request.postDataJSON() as {
        capability: string;
        input?: { purpose?: string; path?: string };
      };
      if (
        (capability === "vault.list" && input?.purpose === "workbench-files") ||
        (capability === "notes.backlinks" && input?.path === filename)
      )
        reads.push(capability);
    });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    expect(reads).toContain("vault.list");
    await treeItem(page, filename).click();
    const inspector = page.getByTestId("note-inspector");
    const toggle = page.getByTestId("note-toolbar").getByRole("button", { name: "文档详情", exact: true });
    if (!(await inspector.isVisible())) await toggle.click();
    const links = inspector.getByRole("tab", { name: "关联", exact: true });
    await links.click();
    await expect.poll(() => reads.includes("notes.backlinks")).toBe(true);
    await inspector.getByTestId("note-inspector-close").click();
    await expect(inspector).toBeHidden();
    await treeSettled(page);
    reads.length = 0;
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror").first();
    await editor.getByText("测试正文。", { exact: true }).click();
    await page.keyboard.press("End");
    await page.keyboard.insertText("新段落");
    await expect.poll(() => readFileSync(path.join(vault, filename), "utf8"), { timeout: 15_000 }).toContain("新段落");
    await treeSettled(page);
    expect(reads).toEqual([]);
    await toggle.click();
    await expect(links).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => reads.includes("notes.backlinks")).toBe(true);
  } finally {
    await close();
  }
});
