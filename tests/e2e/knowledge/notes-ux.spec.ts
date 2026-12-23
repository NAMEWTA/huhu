import { chromium, expect, test } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { formatWebLocation } from "../../../packages/contracts/src/public-host.js";
import { openApp } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeFolder, treeItem, treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";

const setup = (vault: string) => {
  mkdirSync(path.join(vault, "会议"));
  writeFileSync(path.join(vault, "会议", "无标题.md"), "# 已有笔记\n");
  writeFileSync(path.join(vault, "会议", "原稿.md"), "# 原稿\n\n会议笔记\n");
};

test("文件树隐藏系统目录并保留用户项目", async () => {
  const { page, close } = await openApp({}, (root) => {
    for (const dir of ["Tasks", "Archives", "Wiki", ".custom", "普通/.internal"])
      mkdirSync(path.join(root, dir), { recursive: true });
    writeFileSync(path.join(root, "普通/.笔记.md"), "点文件");
  });
  try {
    await engineReady(page);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    for (const name of ["Tasks", "Archives", "Wiki"]) await expect(treeFolder(page, name)).toBeVisible();
    await treeFolder(page, "普通").click();
    await expect(treeItem(page, "普通/.笔记.md")).toBeVisible();
    for (const name of [".custom", ".huhu", ".agents", ".internal"])
      await expect(treeFolder(page, name)).toHaveCount(0);
  } finally {
    await close();
  }
});

test("知识库切换只替换正文，文件夹计数和文档标签保留，记忆筛选紧凑排列", async () => {
  const { page, close } = await openApp({}, setup);
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    const folder = treeFolder(page, "会议");
    const count = folder.locator("[data-ok-ext-badge]");
    await expect(count).toHaveText("2");
    await expect(folder).toHaveAccessibleDescription("2 个文件（含子目录）");
    await folder.click();
    await expect(folder).toHaveAttribute("aria-expanded", "true");
    await expect(count).toHaveText("2");
    const original = treeItem(page, "会议/原稿.md");
    await original.click();
    const notes = page.getByTestId("notes-module");
    const tabs = notes.getByRole("tablist", { name: "知识库视图" });
    const doc = notes.getByTestId("document-tab").filter({ hasText: "原稿" });
    await expect(tabs.getByRole("tab")).toHaveCount(2);
    await expect(doc).toHaveAttribute("aria-selected", "true");
    await tabs.getByRole("tab", { name: /^Wiki/ }).click();
    await expect(doc).toBeVisible();
    await expect(doc).toHaveAttribute("aria-selected", "false");
    await expect(original).toBeVisible();
    await tabs.getByRole("tab", { name: /^记忆/ }).click();
    await expect(folder).toHaveAttribute("aria-expanded", "true");
    const filters = notes.getByRole("group", { name: "筛选记忆" });
    const fields = filters.getByRole("combobox");
    await expect(fields).toHaveCount(3);
    const tops = await fields.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2);
    const toolbar = notes.locator(".notes-memory-toolbar");
    expect(await toolbar.evaluate((node) => node.getBoundingClientRect().height)).toBeLessThan(100);
    await notes.getByRole("button", { name: "返回文档", exact: true }).click();
    await expect(doc).toBeFocused();
    await expect(doc).toHaveAttribute("aria-selected", "true");
    await tabs.getByRole("tab", { name: /^记忆/ }).click();
    await doc.click();
    await expect(notes.getByTestId("markdown-editor").locator(".ProseMirror")).toContainText("会议笔记");
    await tabs.getByRole("tab", { name: /^Wiki/ }).click();
    await treeItem(page, "会议/无标题.md").click();
    await expect(notes.getByTestId("markdown-editor").locator(".ProseMirror")).toContainText("已有笔记");
  } finally {
    await close();
  }
});

test("Notes 新建、源码撤销、换色保留选区、菜单回焦与关联任务", async () => {
  test.setTimeout(90_000);
  const { page, vault, close } = await openApp({}, setup);
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1400, height: 900 });
    const notes = page.getByRole("button", { name: "知识库", exact: true }).first();
    await notes.click();
    await treeSettled(page);
    await treeFolder(page, "会议").click();
    await treeItem(page, "会议/原稿.md").click();
    const editor = page.getByTestId("markdown-editor");
    await expect(editor.locator(".ProseMirror")).toContainText("会议笔记");
    await page.locator(".notes-note-list").getByRole("button", { name: "新建笔记", exact: true }).click();
    const form = page.getByTestId("new-note-dialog");
    await expect(form.getByLabel("文件名")).toHaveValue(/^\d{4}-\d{2}-\d{2} /);
    await expect(form.locator("textarea")).toHaveCount(0);
    await form.getByLabel("文件名").fill("会议跟进");
    await form.getByTestId("new-note-submit").click();
    const created = path.join(vault, "会议", "会议跟进.md");
    await expect(page.getByTestId("note-toolbar")).toContainText("会议跟进.md");
    await expect(page.getByRole("dialog", { name: "从模板新建", exact: true })).toBeHidden();
    await expect(editor.locator(".ProseMirror")).toBeFocused();
    expect(readFileSync(path.join(vault, "会议", "无标题.md"), "utf8")).toBe("# 已有笔记\n");
    expect(readFileSync(created, "utf8")).toContain("会议跟进");
    await expect(page.locator(".notes-editor-mode-hint")).toHaveCount(0);
    await expect(page.locator(".notes-document-status")).not.toContainText("UTF-8");

    const toolbar = page.getByTestId("note-toolbar");
    await toolbar.getByRole("tab", { name: "源码", exact: true }).click();
    const source = editor.locator(".cm-content");
    await source.focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.insertText("保留选区");
    await expect(source).toContainText("保留选区");
    await toolbar.getByRole("button", { name: "撤销", exact: true }).click();
    await expect(source).not.toContainText("保留选区");
    await toolbar.getByRole("button", { name: "重做", exact: true }).click();
    await expect(source).toContainText("保留选区");
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Shift+Home");
    const selection = () => page.evaluate(() => window.getSelection()?.toString());
    await expect.poll(selection).toBe("保留选区");

    await page.getByRole("button", { name: "设置", exact: true }).first().click();
    await page.getByTestId("settings-nav-appearance").click();
    await page.getByTestId("theme-notion").click();
    await page.getByRole("tab", { name: "深色", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await notes.click();
    await expect(toolbar).toContainText("会议跟进.md");
    await expect(source).toContainText("保留选区");
    await source.focus();
    await expect.poll(selection).toBe("保留选区");

    const actions = toolbar.getByRole("button", { name: "笔记操作", exact: true });
    await actions.press("Enter");
    const menu = page.getByRole("menu", { name: "文件操作菜单", exact: true });
    await expect(menu).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await expect(menu.locator('[role="menuitem"]:focus')).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(actions).toBeFocused();
    await actions.press("Enter");
    await menu.getByRole("menuitem", { name: "移动到文件夹", exact: true }).click();
    const move = page.getByRole("dialog", { name: "移动文件", exact: true });
    await expect(move.getByRole("combobox", { name: "文件夹", exact: true })).toHaveValue("会议");
    await page.keyboard.press("Escape");
    await expect(move).toBeHidden();
    await expect(actions).toBeFocused();

    const taskTitle = "整理这份会议笔记";
    await call(page, "tasks.create", { title: taskTitle, body: "[[会议/会议跟进.md]]" });
    await toolbar.getByRole("button", { name: "文档详情", exact: true }).click();
    const inspector = page.getByTestId("note-inspector");
    await expect(inspector.getByRole("button", { name: "版本历史", exact: true })).toBeVisible();
    await inspector.getByRole("tab", { name: "关联", exact: true }).click();
    await inspector.getByRole("button", { name: taskTitle, exact: true }).click();
    await expect(page.getByRole("region", { name: `任务详情 ${taskTitle}`, exact: true })).toBeVisible();
  } finally {
    await close();
  }
});

test("Notes 手机浏览器切换 Wiki 与记忆后保留文档及检索输入", async () => {
  test.setTimeout(90_000);
  const { page: desktop, close } = await openApp({}, setup);
  try {
    const listener = await startLocalHost(desktop);
    const { link } = await createWebAccess(desktop, listener, "Notes 手机验收");
    const url = new URL(link);
    url.pathname = formatWebLocation({ module: "notes", target: "会议/原稿.md" });
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        locale: "zh-CN",
      });
      await connectWebWorkbench(web, url.href);
      const notes = web.getByTestId("notes-module");
      const editor = notes.getByTestId("markdown-editor").locator(".ProseMirror");
      await expect(editor).toContainText("会议笔记");
      const chooseView = async (name: RegExp) => {
        await notes.getByRole("button", { name: "知识库视图", exact: true }).tap();
        await web.getByRole("menuitem", { name }).tap();
      };
      await chooseView(/^记忆/);
      const memory = notes.getByTestId("knowledge-memory");
      await expect(memory).toBeVisible();
      const browse = notes.getByRole("button", { name: "笔记列表", exact: true });
      await browse.tap();
      const drawer = web.getByRole("dialog", { name: "笔记列表" });
      await expect(drawer).toBeVisible();
      await web.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(memory).toBeVisible();
      const query = memory.getByLabel("搜索记忆", { exact: true });
      await query.fill("计划事项");
      await chooseView(/^Wiki/);
      await expect(notes.getByRole("button", { name: "总览", exact: true })).toBeVisible();
      await expect(editor).toBeHidden();
      await web.setViewportSize({ width: 320, height: 760 });
      await chooseView(/^记忆/);
      await expect(query).toHaveValue("计划事项");
      await notes.getByTestId("document-tab").filter({ hasText: "原稿" }).tap();
      await expect(editor).toContainText("会议笔记");
      await expect(notes.getByRole("button", { name: "笔记列表", exact: true })).toBeVisible();
      const dimensions = await web
        .locator("html")
        .evaluate((root) => ({ view: root.clientWidth, content: root.scrollWidth }));
      expect(dimensions.content).toBeLessThanOrEqual(dimensions.view);
    } finally {
      await browser.close();
    }
  } finally {
    await close();
  }
});
