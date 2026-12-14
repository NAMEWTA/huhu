import { expect, test, type Page } from "@playwright/test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function openNotes(page: Page) {
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  await expect(page.getByTestId("notes-explorer-tree")).toBeVisible();
}

test("U04 快捷操作打开笔记表单，取消归焦、保存一次，标题新建只导航", async () => {
  const { page, vault, close } = await openApp({}, withPluginChoices({ notes: true }));
  try {
    await engineReady(page);
    const trigger = page.getByTestId("home-quick");
    const command = page.getByRole("menuitem", { name: "新建笔记" });
    const dialog = page.getByTestId("new-note-dialog");
    const file = path.join(vault, "旅行书单.md");
    await trigger.click();
    await command.click();
    await expect(dialog.getByLabel("文件名")).toBeFocused();
    await dialog.getByLabel("文件名").fill("旅行书单");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    expect(existsSync(file)).toBe(false);
    await trigger.click();
    await command.click();
    await dialog.getByLabel("文件名").fill("旅行书单");
    await dialog.getByLabel("正文").fill("沿海步道和旧码头");
    await dialog.getByTestId("new-note-submit").click();
    await expect(trigger).toBeFocused();
    expect(readFileSync(file, "utf8")).toContain("沿海步道和旧码头");
    expect(readdirSync(vault).filter((name) => name.startsWith("旅行书单"))).toEqual(["旅行书单.md"]);
    await page.getByTestId("home-module").getByRole("button", { name: "新建", exact: true }).click();
    await expect(page.locator('[data-pane="notes"][data-layer="active"]')).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId("markdown-editor")).toContainText("沿海步道和旧码头");
  } finally {
    await close();
  }
});

test("U04 五项分类键盘漫游，同名路径筛选、文内查找和全文回读", async () => {
  const { app, page, vault, close } = await openApp();
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 920));
    for (const folder of ["项目", "参考资料"]) {
      await call(page, "folders.create", { path: folder });
      await call(page, "notes.create", { folder, name: "旅行书单", body: folder === "项目" ? "另一个版本" : "海边\n\ncoastmarkerunique" });
    }
    await openNotes(page);
    const tabs = page.getByRole("tablist", { name: "文件分类" });
    await expect(tabs.getByRole("tab")).toHaveText(["文件", "星标", "日记", "标签", "档案"]);
    expect(await tabs.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
    await tabs.getByRole("tab", { name: "文件" }).press("End");
    await expect(tabs.getByRole("tab", { name: "档案" })).toBeFocused();
    await page.keyboard.press("Home");
    await expect(tabs.getByRole("tab", { name: "文件" })).toBeFocused();
    const filter = page.getByLabel("筛选资料", { exact: true });
    await filter.fill("旅行书单");
    const rows = page.getByTestId("note-item");
    await expect(rows).toHaveCount(2);
    await filter.fill("参考资料/旅行");
    await expect(rows).toHaveCount(1);
    await rows.click();
    const editor = page.getByTestId("markdown-editor");
    const prose = editor.locator(".ProseMirror").first();
    await expect(prose).toContainText("coastmarkerunique");
    await prose.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("校订稿");
    const toolbar = page.getByTestId("note-toolbar");
    await toolbar.getByRole("tab", { name: "阅读" }).click();
    await expect(page.getByTestId("notes-reading-pane")).toContainText("校订稿");
    await toolbar.getByRole("button", { name: "查找文字" }).click();
    const find = page.getByRole("dialog", { name: "查找文字" });
    await find.getByLabel("文内查找").fill("校订稿");
    await find.getByRole("button", { name: /校订稿/ }).click();
    await expect(editor.locator(".cm-content")).toContainText("校订稿");
    expect(readFileSync(path.join(vault, "参考资料/旅行书单.md"), "utf8")).toContain("校订稿");
    await filter.fill("coastmarkerunique");
    await expect(rows).toHaveCount(0);
    await page.getByRole("button", { name: "在当前分类中查找全文" }).click();
    await expect(rows).toHaveAttribute("title", "参考资料/旅行书单.md");
    await page.getByRole("button", { name: "从模板新建", exact: true }).click();
    await page.getByTestId("new-note-dialog").getByLabel("文件名").fill("取消创建");
    await page.keyboard.press("Escape");
    await expect(editor.locator(".cm-content")).toContainText("校订稿");
    expect(existsSync(path.join(vault, "参考资料/取消创建.md"))).toBe(false);
  } finally {
    await close();
  }
});

test("U04 张三改字段和正文，校样目录四种写入、重名与返回不串档案", async () => {
  const { app, page, vault, close } = await openApp();
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 920));
    await call(page, "archives.types.save", { name: "通讯录", fields: [] });
    for (const name of ["张三", "李四"]) await call(page, "archives.create", { type: "通讯录", name });
    await openNotes(page);
    await page.getByTestId("notes-open-archives").click();
    await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
    const record = (name: string) => page.getByTestId("archive-row").filter({ hasText: name });
    await record("张三").click();
    const dir = path.join(vault, "Archives/通讯录/张三");
    const readIndex = () => readFileSync(path.join(dir, "index.md"), "utf8");
    const fields = page.getByTestId("archive-category-dialog");
    await page.getByTestId("archive-record-fields").click();
    await fields.getByTestId("archive-field-add").click();
    await fields.getByLabel("字段名", { exact: true }).fill("电话");
    await fields.getByTestId("archive-category-save").click();
    const field = page.getByTestId("archive-field");
    await field.fill("12345");
    await field.press("Tab");
    await expect.poll(readIndex).toContain("12345");
    await page.getByTestId("archive-record-fields").click();
    await fields.getByLabel("字段名", { exact: true }).fill("手机");
    await fields.getByTestId("archive-category-save").click();
    await expect(page.getByTestId("archive-fields").getByLabel("手机")).toHaveValue("12345");
    await page.getByTestId("archive-open-markdown").click();
    await page.getByTestId("markdown-editor").locator(".ProseMirror").first().click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText("张三校样正文");
    await page.keyboard.press("ControlOrMeta+s");
    await expect.poll(readIndex).toContain("张三校样正文");
    await page.getByTestId("archive-open-record-view").click();
    await expect(page.getByTestId("archive-body")).toContainText("张三校样正文");
    const file = (name: string) => page.getByTestId("archive-file").filter({ hasText: name });
    const add = async (kind: "folder" | "file" | "note", name: string, body?: string) => {
      await page.getByTestId("archive-new-" + kind).click();
      const modal = page.getByRole("dialog");
      await modal.getByLabel(kind === "note" ? "笔记名称" : "名称", { exact: true }).fill(name);
      if (body) await modal.getByLabel("文件内容").fill(body);
      await modal.getByTestId("archive-" + kind + "-save").click();
    };
    await add("folder", "校样");
    await file("校样").click();
    const trail = page.getByRole("navigation", { name: "当前目录" });
    await expect(trail.getByRole("button", { name: "校样" })).toHaveAttribute("aria-current", "page");
    await add("folder", "修订");
    await expect(file("修订")).toBeVisible();
    await add("file", "说明.txt", "初稿");
    await expect(file("说明.txt")).toBeVisible();
    await add("file", "说明.txt", "不得覆盖");
    await expect(page.getByRole("dialog")).toContainText("同名");
    await page.keyboard.press("Escape");
    expect(readFileSync(path.join(dir, "校样/说明.txt"), "utf8")).toBe("初稿");
    const upload = page.getByTestId("archive-file-input");
    await upload.setInputFiles({ name: "受限.exe", mimeType: "application/octet-stream", buffer: Buffer.from("invalid") });
    await expect(page.getByRole("region", { name: "档案文件" })).toContainText("不支持的附件类型");
    expect(existsSync(path.join(dir, "校样/受限.exe"))).toBe(false);
    await upload.setInputFiles({ name: "点位.json", mimeType: "application/json", buffer: Buffer.from('{"id":4}') });
    await expect(file("点位.json")).toBeVisible();
    await add("note", "跟进", "子目录笔记");
    await expect(page.getByTestId("markdown-editor")).toContainText("子目录笔记");
    await page.getByTestId("archive-breadcrumb").click();
    await expect(file("跟进.md")).toBeVisible();
    await file("点位.json").click();
    await expect(page.getByTestId("file-card")).toBeVisible();
    await page.getByTestId("archive-breadcrumb").click();
    await expect(file("修订")).toBeVisible();
    await record("李四").click();
    await expect(page.getByTestId("archive-fields").getByLabel("手机")).toHaveValue("");
    await expect(file("说明.txt")).toHaveCount(0);
    await record("张三").click();
    await expect(file("说明.txt")).toBeVisible();
    await page.getByTestId("notes-section-all").click();
    await page.getByLabel("筛选资料", { exact: true }).fill("张三/校样/跟进");
    await page.getByTestId("note-item").click();
    await expect(page.getByTestId("markdown-editor")).toContainText("子目录笔记");
    expect(readdirSync(path.join(dir, "校样")).sort()).toEqual(["修订", "点位.json", "说明.txt", "跟进.md"].sort());
  } finally {
    await close();
  }
});
