import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp, stubSystemTrash, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function openNotes(page: Page) {
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  await expect(page.getByTestId("notes-explorer-tree")).toBeVisible();
}

test("U04 快捷操作打开笔记表单，取消归焦、保存一次，保存后进入编辑器", async () => {
  const { page, vault, close } = await openApp({}, withPluginChoices({ notes: true }));
  try {
    await engineReady(page);
    const trigger = page.getByTestId("global-create");
    const command = page.getByRole("button", { name: "新建笔记" });
    const dialog = page.getByTestId("quick-new-note");
    const file = path.join(vault, "旅行书单.md");
    await trigger.click();
    await command.click();
    await expect(dialog.getByLabel("笔记名称")).toBeFocused();
    await expect(dialog.getByLabel("笔记名称")).toHaveValue(/^\d{4}-\d{2}-\d{2} /);
    await expect(dialog.locator("textarea")).toHaveCount(0);
    await dialog.getByLabel("笔记名称").fill("旅行书单");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    expect(existsSync(file)).toBe(false);
    await trigger.click();
    await command.click();
    await dialog.getByLabel("笔记名称").fill("旅行书单");
    await dialog.getByRole("button", { name: "创建笔记", exact: true }).click();
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await editor.click();
    await editor.press("ControlOrMeta+End");
    await editor.press("Enter");
    await page.keyboard.insertText("沿海步道和旧码头");
    await expect.poll(() => readFileSync(file, "utf8")).toContain("沿海步道和旧码头");
    expect(readdirSync(vault).filter((name) => name.startsWith("旅行书单"))).toEqual(["旅行书单.md"]);
    await expect(page.locator('[data-pane="notes"][data-layer="active"]')).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId("markdown-editor")).toContainText("沿海步道和旧码头");
  } finally {
    await close();
  }
});

test("档案双栏可对照两个分支，收窄后保留选择，字段编辑不会覆盖外部改动", async () => {
  const { app, page, vault, close } = await openApp();
  try {
    await engineReady(page);
    const resize = async (width: number) =>
      app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0]?.setContentSize(w, 900), width);
    await resize(1550);
    await call(page, "archives.types.save", { name: "合作单位", fields: [{ name: "联系人", type: "text" }] });
    await openNotes(page);
    await page.getByTestId("notes-open-archives").click();
    await page.getByTestId("archive-category-card").filter({ hasText: "合作单位" }).click();
    await page.getByTestId("archive-new").click();
    const dialog = page.getByTestId("archive-dialog");
    await dialog.getByLabel("档案名称").fill("海岬");
    await dialog.getByRole("button", { name: "编辑档案类型" }).click();
    const schema = page.getByTestId("archive-category-dialog");
    await schema.getByTestId("archive-field-add").click();
    await schema.getByLabel("字段名", { exact: true }).last().fill("项目");
    await schema.getByTestId("archive-category-save").click();
    await expect(schema).toBeHidden();
    await expect(dialog.getByLabel("档案名称")).toHaveValue("海岬");
    await dialog.getByTestId("archive-save").click();
    const root = ".huhu/notes/archives/合作单位/海岬";
    const detail = page.getByTestId("archive-view");
    const shelf = detail.getByRole("region", { name: "档案文件" });
    const edit = detail.getByTestId("archive-record-fields");
    await expect(edit).toBeVisible();
    const columns = () =>
      detail.evaluate(
        (n) => getComputedStyle(n.querySelector(".notes-record-layout")!).gridTemplateColumns.split(" ").length,
      );
    await expect.poll(columns).toBe(2);
    for (const dir of ["样稿", "报价"]) {
      await call(page, "folders.create", { path: root + "/" + dir });
      await call(page, "notes.create", { name: dir + "说明", folder: root + "/" + dir });
    }
    const row = (name: string) => shelf.getByTestId("archive-file").filter({ hasText: name });
    for (const dir of ["样稿", "报价"]) {
      await row(dir).first().press("ArrowRight");
      await expect(row(dir + "说明.md")).toBeVisible();
    }
    await expect(row("样稿说明.md")).toBeVisible();
    await expect(shelf.locator('[aria-pressed="true"]')).toHaveText("报价");
    await resize(850);
    await expect.poll(columns).toBe(1);
    await expect(row("样稿说明.md")).toBeVisible();
    await expect(shelf.getByRole("navigation").getByRole("button", { name: "报价" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(await detail.evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(1);
    await edit.click();
    const form = page.getByTestId("archive-values-dialog");
    await form.getByLabel("联系人").fill("草稿");
    await call(page, "archives.update", { path: root, fields: { 联系人: "外部" } });
    await form.getByTestId("archive-values-save").click();
    await expect(form.getByRole("alert").first()).toBeVisible();
    await expect(form.getByLabel("联系人")).toHaveValue("草稿");
    await page.keyboard.press("Escape");
    const file = readFileSync(path.join(vault, root, "index.md"), "utf8");
    expect(file).toContain("外部");
    expect(file).not.toContain("草稿");
    await expect(detail.getByTestId("archive-fields").getByLabel("联系人")).toHaveText("外部");
  } finally {
    await close();
  }
});

test("U04 档案子目录跨页同名时区分复用、另存和新增，第二页可核对原件", async () => {
  test.setTimeout(120_000);
  const dir = ".huhu/notes/archives/校对/样书/批次";
  const { page, vault, close } = await openApp(
    {},
    withPluginChoices({ notes: true }, (root) => {
      const folder = path.join(root, dir);
      mkdirSync(folder, { recursive: true });
      writeFileSync(path.join(root, ".huhu/notes/archives/校对/index.md"), "---\nfields: []\n---\n");
      writeFileSync(path.join(root, ".huhu/notes/archives/校对/样书/index.md"), "样书正文");
      for (let i = 0; i < 2000; i++) writeFileSync(path.join(folder, i + ".txt"), "占位");
      writeFileSync(path.join(folder, "example.txt"), "原件");
    }),
  );
  try {
    await engineReady(page);
    await openNotes(page);
    await page.getByTestId("notes-open-archives").click();
    await page.getByTestId("archive-category-card").filter({ hasText: "校对" }).click();
    await page.getByTestId("archive-row").filter({ hasText: "样书" }).click();
    await page.getByTestId("archive-file").filter({ hasText: "批次" }).click();
    const shelf = page.getByRole("region", { name: "档案文件" });
    const files = shelf.getByTestId("archive-file");
    const next = shelf.getByRole("button", { name: "下一页" });
    await expect(next).toBeVisible({ timeout: 30_000 });
    await expect(files.filter({ hasText: "example.txt" })).toHaveCount(0);
    await shelf.getByTestId("archive-new-file").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("名称", { exact: true }).fill("example.txt");
    await dialog.getByTestId("archive-file-save").click();
    await expect(dialog).toContainText("同名");
    await page.keyboard.press("Escape");
    const upload = shelf.getByTestId("archive-file-input");
    const save = async (text: string) =>
      upload.setInputFiles({ name: "example.txt", mimeType: "text/plain", buffer: Buffer.from(text) });
    const result = shelf.getByTestId("archive-save-result");
    const folder = path.join(vault, dir);
    await save("原件");
    await expect(result).toHaveText("同名文件内容相同，已复用 " + dir + "/example.txt");
    expect(readdirSync(folder)).toHaveLength(2001);
    await save("新稿");
    await expect(result).toHaveText("文件名已调整，已另存为 " + dir + "/example-1.txt");
    await upload.setInputFiles({ name: "example.txt", mimeType: "text/plain", buffer: Buffer.from("附件") });
    await expect(result).toContainText("另存为 " + dir + "/example-2.txt");
    await upload.setInputFiles({ name: "extra.txt", mimeType: "text/plain", buffer: Buffer.from("新增") });
    await expect(result).toHaveText("已保存到 " + dir + "/extra.txt");
    await next.click();
    await expect(files).toHaveCount(5);
    await expect(files.filter({ hasText: "example.txt" })).toBeVisible();
    expect(
      ["example.txt", "example-1.txt", "example-2.txt", "extra.txt"].map((name) =>
        readFileSync(path.join(folder, name), "utf8"),
      ),
    ).toEqual(["原件", "新稿", "附件", "新增"]);
    await shelf.getByRole("button", { name: "返回第一页" }).click();
    await expect(next).toBeVisible();
  } finally {
    await close();
  }
});

test("U04 子目录写入失败保留原稿，附件改名、取消移除和从回收站恢复不越层", async () => {
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ notes: true }));
  try {
    await engineReady(page);
    const trash = path.join(vault, ".huhu", "archive-trash-fixture");
    await stubSystemTrash(app, trash);
    await call(page, "archives.types.save", { name: "项目", fields: [] });
    await call(page, "archives.create", { type: "项目", name: "印刷", body: "保留正文" });
    const parent = ".huhu/notes/archives/项目/印刷/校样";
    const dir = parent + "/二审";
    await call(page, "folders.create", { path: parent });
    await call(page, "folders.create", { path: dir });
    await openNotes(page);
    await page.getByTestId("notes-open-archives").click();
    await page.getByTestId("archive-category-card").filter({ hasText: "项目" }).click();
    await page.getByTestId("archive-row").filter({ hasText: "印刷" }).click();
    const shelf = page.getByRole("region", { name: "档案文件" });
    const entry = (name: string) => shelf.getByTestId("archive-file").filter({ hasText: name });
    const trail = shelf.getByRole("navigation", { name: "当前目录" });
    await entry("校样").click();
    await entry("二审").click();
    await shelf.getByTestId("archive-new-folder").click();
    await page.getByRole("dialog").getByLabel("名称", { exact: true }).fill("取消目录");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(existsSync(path.join(vault, dir, "取消目录"))).toBe(false);
    await expect(trail.getByRole("button", { name: "二审" })).toHaveAttribute("title", dir);
    const attempts: string[] = [];
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      const payload = request.method() === "POST" ? request.postDataJSON() : null;
      if (payload?.capability === "archives.createFile" && payload.input?.dir === dir) {
        attempts.push(payload.input.name);
        if (attempts.length === 1)
          return route.fulfill({
            json: { ok: false, error: { code: "PERMISSION_DENIED", message: "校样目录暂不可写" } },
          });
      }
      await route.continue();
    });
    await shelf.getByTestId("archive-new-file").click();
    const form = page.getByRole("dialog");
    const name = form.getByLabel("名称", { exact: true });
    await expect(form.locator("textarea")).toHaveCount(0);
    const save = form.getByTestId("archive-file-save");
    await name.fill("../说明.custom");
    await save.click();
    await expect(form).toContainText("路径分隔符");
    expect(attempts).toEqual([]);
    expect(existsSync(path.join(vault, parent, "说明.custom"))).toBe(false);
    await name.fill("说明.custom");
    await save.click();
    await expect(form).toContainText("校样目录暂不可写");
    await expect(name).toHaveValue("说明.custom");
    expect(existsSync(path.join(vault, dir, "说明.custom"))).toBe(false);
    await save.click();
    await expect(entry("说明.custom")).toBeVisible();
    expect(attempts).toEqual(["说明.custom", "说明.custom"]);
    const upload = shelf.getByTestId("archive-file-input");
    await upload.setInputFiles({ name: "附件.txt", mimeType: "text/plain", buffer: Buffer.from("附件内容") });
    await expect(entry("附件.txt")).toBeVisible();
    await shelf.getByRole("button", { name: "更多操作 附件.txt" }).click();
    await page.getByRole("menuitem", { name: "重命名 附件.txt" }).click();
    await form.getByRole("textbox").fill("终稿.txt");
    await form.getByTestId("name-dialog-submit").click();
    await expect(entry("终稿.txt")).toBeVisible();
    const target = path.join(vault, dir, "终稿.txt");
    const remove = async () => {
      await shelf.getByRole("button", { name: "更多操作 终稿.txt" }).click();
      await page.getByRole("menuitem", { name: "移除 终稿.txt" }).click();
      await expect(page.getByTestId("notes-delete-dialog")).toContainText("系统回收站");
    };
    await remove();
    await page.getByTestId("notes-delete-dialog").getByRole("button", { name: "取消", exact: true }).click();
    expect(readFileSync(target, "utf8")).toBe("附件内容");
    await remove();
    await page.getByTestId("notes-delete-confirm").click();
    await expect(entry("终稿.txt")).toHaveCount(0);
    expect(existsSync(target)).toBe(false);
    renameSync(path.join(trash, "终稿.txt"), target);
    await expect(entry("终稿.txt")).toBeVisible({ timeout: 20_000 });
    expect(readFileSync(target, "utf8")).toBe("附件内容");
    expect(readFileSync(path.join(vault, dir, "说明.custom"), "utf8")).toBe("");
    await trail.getByRole("button", { name: "校样" }).click();
    await expect(entry("二审")).toBeVisible();
    await expect(entry("终稿.txt")).toBeVisible();
    await entry("二审").press("ArrowLeft");
    await expect(entry("终稿.txt")).toHaveCount(0);
    await trail.getByRole("button", { name: "印刷" }).click();
    await expect(entry("校样")).toBeVisible();
    await expect(page.getByTestId("archive-body")).toContainText("保留正文");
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
      await call(page, "notes.create", {
        folder,
        name: "旅行书单",
        body: folder === "项目" ? "另一个版本" : "海边\n\ncoastmarkerunique",
      });
    }
    await openNotes(page);
    const tabs = page.getByRole("tablist", { name: "文件分类" });
    await expect(tabs.getByRole("tab")).toHaveText(["文件", "星标", "日记", "档案"]);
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
    const find = page.getByTestId("find-replace-bar");
    await find.getByRole("textbox").first().fill("校订稿");
    await expect(find.getByRole("textbox").last()).toBeDisabled();
    await expect(editor.locator(".editor-find-match-active")).toHaveText("校订稿");
    await page.keyboard.press("Escape");
    await expect(editor).toHaveAttribute("data-editor-mode", "preview");
    expect(readFileSync(path.join(vault, "参考资料/旅行书单.md"), "utf8")).toContain("校订稿");
    await filter.fill("coastmarkerunique");
    await expect(rows).toHaveCount(0);
    await page.getByRole("button", { name: "在当前分类中查找全文" }).click();
    await expect(rows).toHaveAttribute("title", "参考资料/旅行书单.md");
    await page.getByRole("button", { name: "从模板新建", exact: true }).click();
    await page.getByTestId("new-note-dialog").getByLabel("文件名").fill("取消创建");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("notes-reading-pane")).toContainText("校订稿");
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
    const dir = path.join(vault, ".huhu/notes/archives/通讯录/张三");
    const readIndex = () => readFileSync(path.join(dir, "index.md"), "utf8");
    const fields = page.getByTestId("archive-category-dialog");
    await page.getByTestId("archive-record-type").click();
    await fields.getByTestId("archive-field-add").click();
    await fields.getByLabel("字段名", { exact: true }).fill("电话");
    await fields.getByTestId("archive-category-save").click();
    const field = page.getByTestId("archive-field");
    await expect(field).toHaveCount(0);
    const edit = page.getByTestId("archive-record-fields");
    await edit.click();
    await expect(page.getByTestId("archive-field-add")).toHaveCount(0);
    await field.fill("取消修改");
    await field.press("Tab");
    await page.keyboard.press("Escape");
    await expect(field).toHaveCount(0);
    expect(readIndex()).not.toContain("取消修改");
    await edit.click();
    await field.fill("12345");
    await field.press("Tab");
    expect(readIndex()).not.toContain("12345");
    await page.getByTestId("archive-values-save").click();
    await expect.poll(readIndex).toContain("12345");
    await page.getByTestId("archive-record-type").click();
    await fields.getByLabel("字段名", { exact: true }).fill("手机");
    await fields.getByTestId("archive-category-save").click();
    await expect(page.getByTestId("archive-fields").getByLabel("手机")).toHaveText("12345");
    await page.getByTestId("archive-open-markdown").click();
    await page.getByTestId("markdown-editor").locator(".ProseMirror").first().click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText("张三校样正文");
    await page.keyboard.press("ControlOrMeta+s");
    await expect.poll(readIndex).toContain("张三校样正文");
    await page.getByTestId("archive-open-record-view").click();
    await expect(page.getByTestId("archive-body")).toContainText("张三校样正文");
    const file = (name: string) => page.getByTestId("archive-file").filter({ hasText: name });
    const add = async (kind: "folder" | "file" | "note", name: string) => {
      await page.getByTestId("archive-new-" + kind).click();
      const modal = page.getByRole("dialog");
      if (kind === "note") {
        await expect(modal.getByLabel("笔记名称")).toHaveValue(/^\d{4}-\d{2}-\d{2} /);
        await modal.getByLabel("内容模板").selectOption("meeting");
      }
      await modal.getByLabel(kind === "note" ? "笔记名称" : "名称", { exact: true }).fill(name);
      await expect(modal.locator("textarea")).toHaveCount(0);
      await modal.getByTestId("archive-" + kind + "-save").click();
    };
    await add("folder", "校样");
    await file("校样").click();
    const trail = page.getByRole("navigation", { name: "当前目录" });
    await expect(trail.getByRole("button", { name: "校样" })).toHaveAttribute("aria-current", "page");
    await add("folder", "修订");
    await expect(file("修订")).toBeVisible();
    await add("file", "说明.custom");
    await expect(file("说明.custom")).toBeVisible();
    await add("file", "说明.custom");
    await expect(page.getByRole("dialog")).toContainText("同名");
    await page.keyboard.press("Escape");
    expect(readFileSync(path.join(dir, "校样/说明.custom"), "utf8")).toBe("");
    const upload = page.getByTestId("archive-file-input");
    await upload.setInputFiles({
      name: "受限.exe",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("invalid"),
    });
    await expect(page.getByRole("region", { name: "档案文件" })).toContainText("不支持的附件类型");
    expect(existsSync(path.join(dir, "校样/受限.exe"))).toBe(false);
    await upload.setInputFiles({ name: "点位.json", mimeType: "application/json", buffer: Buffer.from('{"id":4}') });
    await expect(file("点位.json")).toBeVisible();
    await add("note", "跟进");
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await expect(editor).toContainText("参会者");
    await editor.click();
    await editor.press("ControlOrMeta+End");
    await page.keyboard.insertText("子目录笔记");
    await page.keyboard.press("ControlOrMeta+s");
    await expect.poll(() => readFileSync(path.join(dir, "校样/跟进.md"), "utf8")).toContain("子目录笔记");
    await expect(page.getByTestId("markdown-editor")).toContainText("子目录笔记");
    await page.getByTestId("archive-breadcrumb").click();
    await expect(file("跟进.md")).toBeVisible();
    await file("点位.json").click();
    await expect(page.getByTestId("file-card")).toBeVisible();
    await page.getByTestId("archive-breadcrumb").click();
    await expect(file("修订")).toBeVisible();
    await record("李四").click();
    await expect(page.getByTestId("archive-fields").getByLabel("手机")).toHaveText("—");
    await expect(file("说明.custom")).toHaveCount(0);
    await record("张三").click();
    await expect(file("说明.custom")).toBeVisible();
    await page.getByTestId("notes-section-all").click();
    await page.getByLabel("筛选资料", { exact: true }).fill("张三/校样/跟进");
    await page.getByTestId("note-item").click();
    await expect(page.getByTestId("markdown-editor")).toContainText("子目录笔记");
    expect(readdirSync(path.join(dir, "校样")).sort()).toEqual(["修订", "点位.json", "说明.custom", "跟进.md"].sort());
  } finally {
    await close();
  }
});
