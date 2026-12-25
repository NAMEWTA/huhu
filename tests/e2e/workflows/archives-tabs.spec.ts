/* oxlint-disable typescript/no-explicit-any */
import { expect, test, type Page } from "@playwright/test";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openNoteProperties, treeFolder, treeItem } from "../helpers/tree.js";
import { openApp } from "../helpers/launch.js";

/** S6（知识库 OK 对等）：档案首页 / 类型 / 记录是真实标签，侧栏上下文切换，普通目录只浏览，同一 index.md 同一会话（E01–E05）。 */
type Call = (capability: string, input?: unknown) => Promise<{ ok: boolean; data?: any; error?: { code: string } }>;

async function caller(page: Page): Promise<Call> {
  const ep = await page.evaluate(() => window.huhuHost.engine());
  return (capability, input = {}) =>
    page.evaluate(
      async ([e, cap, inp]) => {
        const r = await fetch(`${e.baseUrl}/api/v1/call`, {
          method: "POST",
          headers: { authorization: `Bearer ${e.host.token}`, "content-type": "application/json" },
          body: JSON.stringify({
            capability: cap,
            input: inp,
            requestId: crypto.randomUUID(),
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        return r.json();
      },
      [ep, capability, input] as const,
    );
}

async function seed(page: Page): Promise<Call> {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  const call = await caller(page);
  await call("archives.types.save", { name: "通讯录", fields: [{ name: "电话", type: "text" }] });
  await call("archives.create", { type: "通讯录", name: "张三", fields: { 电话: "123" } });
  await call("archives.create", { type: "通讯录", name: "李四", fields: { 电话: "456" } });
  await call("folders.create", { path: "资料" });
  await call("notes.create", { name: "说明", folder: "资料" });
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  return call;
}

test("E01 分区顺序为 文件/星标/日记/档案；点“档案”打开唯一的档案首页标签，再点只聚焦；类型页 / 记录页同样是标签", async () => {
  const { page, close } = await openApp();
  try {
    await seed(page);
    const sections = page.getByRole("tablist", { name: "文件分类" }).getByRole("tab");
    await expect(sections).toHaveText(["文件", "星标", "日记", "档案"]);
    await sections.first().press("ArrowLeft");
    await expect(sections.last()).toBeFocused();
    await expect(sections.first()).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("archives-home")).toHaveCount(0);

    await page.getByTestId("notes-open-archives").click();
    await expect(page.getByTestId("archives-home")).toBeVisible();
    await expect(page.locator('[data-tab-kind="archives-home"]')).toHaveCount(1);
    await page.getByTestId("notes-open-archives").click();
    await page.getByTestId("notes-open-archives").click();
    await expect(page.locator('[data-tab-kind="archives-home"]')).toHaveCount(1); // 聚焦而不是堆叠

    await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
    await expect(page.locator('[data-tab-kind="archive-type"]')).toHaveCount(1);
    await expect(page.getByTestId("archive-category-view")).toBeVisible();
    await page.getByTestId("archive-row").filter({ hasText: "张三" }).click();
    await expect(page.locator('[data-tab-kind="archive-record"]')).toHaveCount(1);
    await expect(page.getByTestId("archive-view")).toContainText("张三");
    await page.getByRole("button", { name: "全部收起", exact: true }).click();
    await expect(page.getByTestId("archives-tree-record")).toHaveCount(0);
    await page.getByRole("button", { name: "定位当前档案" }).click();
    await expect(page.getByTestId("archives-tree-record").filter({ hasText: "张三" })).toBeFocused();
    // 三个标签可切换、可关闭
    await expect(page.getByTestId("document-tab")).toHaveCount(3);
    await page.getByTestId("document-tab").filter({ hasText: "通讯录" }).click();
    await expect(page.getByTestId("archive-category-view")).toBeVisible();
    await page.getByRole("button", { name: "关闭 通讯录" }).click();
    await expect(page.getByTestId("document-tab")).toHaveCount(2);
  } finally {
    await close();
  }
});

test("U04 类型字段冲突不改任一份文档，修正后改名保留多条记录、子目录和 Markdown 标签", async () => {
  test.setTimeout(90_000);
  const { app, page, vault, close } = await openApp();
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 920));
    const call = await seed(page);
    const original = ".huhu/notes/archives/通讯录/";
    const dir = original + "张三/校样";
    expect((await call("folders.create", { path: dir })).ok).toBe(true);
    expect((await call("notes.create", { folder: dir, name: "跟进", body: "校样备注" })).ok).toBe(true);
    const file = (rel: string) => path.join(vault, rel);
    const read = (rel: string) => readFileSync(file(rel), "utf8");
    const conflict = original + "李四/index.md";
    writeFileSync(file(conflict), "---\n电话: '456'\n手机: '789'\n---\n李四正文\n");
    const snapshot = () => ["index.md", "张三/index.md", "李四/index.md"].map((name) => read(original + name));
    const before = snapshot();
    await page.getByTestId("notes-open-archives").click();
    await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
    const row = (name: string) => page.getByTestId("archive-row").filter({ hasText: name });
    const search = page.getByTestId("archive-category-view").getByLabel("搜索档案");
    for (const [query, match] of [
      ["张三", "张三"],
      ["456", "李四"],
      ["李四正文", "李四"],
    ] as const) {
      await search.fill(query);
      await expect(page.getByTestId("archive-row")).toHaveCount(1);
      await expect(row(match)).toBeVisible();
    }
    await search.clear();
    await expect(page.getByTestId("archive-row")).toHaveCount(2);
    const child = (name: string) => page.getByTestId("archive-file").filter({ hasText: name });
    const tab = (kind: string, title: string) =>
      page.locator(`[data-tab-kind="${kind}"] [data-testid="document-tab"][title="${title}"]`);
    await row("李四").click();
    await expect(page.getByTestId("archive-body")).toContainText("李四正文");
    await row("张三").click();
    await page.getByTestId("archive-open-markdown").click();
    await page.getByTestId("archive-open-record-view").click();
    await child("校样").click();
    const currentFolder = page
      .getByRole("navigation", { name: "当前目录" })
      .getByRole("button", { name: "校样", exact: true });
    await expect(currentFolder).toHaveAttribute("aria-current", "page");
    await expect(currentFolder.locator("strong")).toHaveCSS("font-weight", "600");
    await child("跟进.md").click();
    await expect(page.getByTestId("markdown-editor")).toContainText("校样备注");
    await tab("archive-type", original).click();
    await page.getByTestId("archive-edit-fields").click();
    const form = page.getByTestId("archive-category-dialog");
    const field = form.getByLabel("字段名", { exact: true });
    const typeName = form.getByLabel("类型名称");
    await typeName.fill("联系人");
    await field.fill("手机");
    await form.getByTestId("archive-category-save").click();
    await expect(form).toContainText("李四/index.md");
    await expect(field).toHaveValue("手机");
    await expect(typeName).toHaveValue("联系人");
    expect(snapshot()).toEqual(before);
    expect(existsSync(file(".huhu/notes/archives/联系人"))).toBe(false);
    await expect(tab("archive-type", original)).toHaveAttribute("aria-selected", "true");
    await field.fill("工作电话");
    await form.getByTestId("archive-category-save").click();
    const checkTabs = async (type: string) => {
      await expect(page.locator('[data-tab-kind="archive-type"]')).toHaveCount(1);
      await expect(tab("archive-type", type)).toHaveCount(1);
      await expect(page.locator('[data-tab-kind="archive-record"]')).toHaveCount(2);
      await expect(tab("archive-record", type + "张三/index.md")).toHaveCount(1);
      await expect(tab("archive-record", type + "李四/index.md")).toHaveCount(1);
      await expect(tab("file", type + "张三/index.md")).toHaveCount(1);
      await expect(tab("file", type + "张三/校样/跟进.md")).toHaveCount(1);
      await expect(tab("file", type + "index.md")).toHaveCount(0);
    };
    const renamed = ".huhu/notes/archives/联系人/";
    await checkTabs(renamed);
    await expect(tab("archive-type", renamed)).toHaveAttribute("aria-selected", "true");
    await tab("archive-record", renamed + "张三/index.md").click();
    await expect(child("跟进.md")).toBeVisible();
    await expect(page.getByTestId("archive-fields").getByLabel("工作电话")).toHaveText("123");
    await page.getByTestId("archive-record-type").click();
    await typeName.fill("同事");
    await form.getByTestId("archive-category-save").click();
    const next = ".huhu/notes/archives/同事/";
    await checkTabs(next);
    await expect(tab("archive-record", next + "张三/index.md")).toHaveAttribute("aria-selected", "true");
    await expect(child("跟进.md")).toHaveAttribute("title", next + "张三/校样/跟进.md");
    await tab("archive-record", next + "李四/index.md").click();
    await expect(page.getByTestId("archive-body")).toContainText("李四正文");
    await expect(page.getByTestId("archive-fields").getByLabel("工作电话")).toHaveText("456");
    expect(read(next + "李四/index.md")).toContain("789");
    await tab("archive-type", next).click();
    await page.getByTestId("archive-category-view").getByRole("button", { name: "更多", exact: true }).click();
    await page.getByRole("menuitem", { name: "改名", exact: true }).click();
    await page.getByRole("dialog").getByLabel("类型名称").fill("通讯簿");
    await page.getByRole("dialog").getByRole("button", { name: "保存", exact: true }).click();
    const finalType = ".huhu/notes/archives/通讯簿/";
    await checkTabs(finalType);
    await tab("file", finalType + "张三/校样/跟进.md").click();
    await expect(page.getByTestId("markdown-editor")).toContainText("校样备注");
    await page.getByTestId("archive-breadcrumb").click();
    await expect(child("跟进.md")).toHaveAttribute("title", finalType + "张三/校样/跟进.md");
    expect(existsSync(file(original))).toBe(false);
  } finally {
    await close();
  }
});

test("E02 活动档案标签 → 档案树；文件标签 → 文件树；展开状态各自记忆；手动切换 50 次无抖动", async () => {
  const { page, close } = await openApp();
  try {
    await seed(page);
    // 文件标签：展开“资料”
    await treeFolder(page, "资料").first().click();
    await treeItem(page, "说明").click();
    await expect(page.getByTestId("notes-explorer-tree")).toBeVisible();
    await expect(page.getByTestId("archives-sidebar")).toHaveCount(0);

    // 档案标签 → 档案树；展开“通讯录”
    await page.getByTestId("notes-open-archives").click();
    await expect(page.getByTestId("archives-sidebar")).toBeVisible();
    await expect(page.getByTestId("notes-explorer-tree")).toHaveCount(0);
    const toggle = page.getByTestId("archives-tree-toggle").first();
    await expect(toggle).toHaveAccessibleName("展开 通讯录");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toHaveAccessibleName("折叠 通讯录");
    await expect(page.getByTestId("archives-tree-record")).toHaveCount(2);
    await toggle.press("Space");
    await expect(page.getByTestId("archives-tree-record")).toHaveCount(0);
    await toggle.press("Enter");
    await expect(page.getByTestId("archives-home")).toBeVisible();
    await expect(page.getByTestId("archives-tree-record")).toHaveCount(2);

    // 回到文件标签：文件树恢复且“资料”仍展开
    await page.getByTestId("document-tab").filter({ hasText: "说明" }).click();
    await expect(page.getByTestId("notes-explorer-tree")).toBeVisible();
    await expect(treeItem(page, "说明")).toBeVisible();
    // 再回档案标签：通讯录仍展开
    await page.getByTestId("document-tab").filter({ hasText: "档案" }).first().click();
    await expect(page.getByTestId("archives-tree-record")).toHaveCount(2);

    // 手动点“文件”分类只切上下文，不关标签、不被弹回
    await page.getByTestId("notes-section-all").click();
    await expect(page.getByTestId("notes-explorer-tree")).toBeVisible();
    await expect(page.getByTestId("document-tab")).toHaveCount(2);
    // 连续切换 50 次：没有抖动，页面稳定
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (let i = 0; i < 25; i++) {
      await page.getByTestId("notes-open-archives").click();
      await page.getByTestId("notes-section-all").click();
    }
    await expect(page.getByTestId("notes-explorer-tree")).toBeVisible();
    await expect(page.getByTestId("document-tab")).toHaveCount(2);
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

async function openFirstRecord(page: Page) {
  await page.getByTestId("notes-open-archives").click();
  await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
  await page.getByTestId("archive-row").filter({ hasText: "张三" }).click();
}

test("E03 档案保存在内部目录，普通 Archives 仍可展开并浏览用户笔记", async () => {
  const { page, vault, close } = await openApp();
  try {
    const call = await seed(page);
    expect(existsSync(path.join(vault, "Archives"))).toBe(false);
    expect((await call("notes.create", { name: "个人文档", folder: "Archives" })).ok).toBe(true);
    expect((await call("notes.create", { name: "备注", folder: ".huhu/notes/archives/通讯录/张三" })).ok).toBe(true);
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeFolder(page, "资料").first().click();
    await expect(treeItem(page, "说明")).toBeVisible();
    await treeFolder(page, "Archives").first().click();
    await expect(treeItem(page, "个人文档")).toBeVisible();
    await expect(page.getByTestId("archives-home")).toHaveCount(0);
    await expect(page.getByTestId("notes-resource-tree").locator('[data-item-path^=".huhu/"]')).toHaveCount(0);
    await expect(treeFolder(page, "通讯录")).toHaveCount(0);
    await openFirstRecord(page);
    await expect(page.getByTestId("archive-file").filter({ hasText: "备注" })).toBeVisible();
  } finally {
    await close();
  }
});

test("E04 同一 index.md 同一会话：Markdown 标签里的未保存编辑，不会被档案视图改字段覆盖；“以档案视图打开 / 以 Markdown 打开”互通", async () => {
  const { page, vault, close } = await openApp();
  try {
    await seed(page);
    const file = path.join(vault, ".huhu/notes/archives", "通讯录", "张三", "index.md");
    await openFirstRecord(page);
    await page.getByTestId("archive-open-markdown").click();
    await expect(page.getByTestId("markdown-editor")).toBeVisible();
    await expect(page.getByTestId("archive-view")).toHaveCount(0);
    // 在 Markdown 里追加一行，不等自动保存就切到档案视图改字段
    await page.getByTestId("markdown-editor").locator(".ProseMirror").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("\n来自 Markdown 的修改");
    await page.getByTestId("archive-open-record-view").click();
    await expect(page.getByTestId("archive-view")).toContainText("张三");
    await page.getByTestId("archive-record-fields").click();
    const phone = page.getByTestId("archive-values-dialog").getByLabel("电话");
    await expect(phone).toHaveValue("123");
    await phone.fill("999");
    await page.getByTestId("archive-values-save").click();
    await expect.poll(() => readFileSync(file, "utf8")).toContain("999");
    // 两边的修改都在同一个文件里，没有第二份记录
    const disk = readFileSync(file, "utf8");
    expect(disk).toContain("来自 Markdown 的修改");
    expect(disk.match(/电话/g)?.length).toBe(1);
    expect(existsSync(path.join(vault, ".huhu/notes/archives", "通讯录", "张三", "index.md"))).toBe(true);
    // 切回 Markdown：看到字段与追加行
    await page.getByTestId("archive-open-markdown").click();
    await expect(page.getByTestId("markdown-editor")).toContainText("来自 Markdown 的修改");
    await expect((await openNoteProperties(page)).locator('textarea[data-key="电话"]')).toHaveValue("999");
  } finally {
    await close();
  }
});

test("E04：记录改名同步两个标签，外部改写和删除更新同一档案文件", async () => {
  const { page, vault, close } = await openApp();
  try {
    const call = await seed(page);
    await openFirstRecord(page);
    await page.getByTestId("archive-open-markdown").click();
    const base = ".huhu/notes/archives/通讯录/";
    const oldPath = `${base}张三/index.md`;
    const newPath = `${base}张 三/index.md`;
    await page.getByTestId("archive-open-record-view").click();
    const recordTab = page.locator('[data-tab-kind="archive-record"]').getByTestId("document-tab");
    const markdownTab = page.locator('[data-tab-kind="file"]').getByTestId("document-tab");
    await expect(recordTab).toHaveAttribute("title", oldPath);
    await page.getByTestId("archive-view").getByRole("button", { name: "改名", exact: true }).click();
    await page.getByRole("dialog", { name: "改名" }).getByLabel("新名称").fill("张 三");
    await page.getByTestId("archive-rename-save").click();
    await expect(markdownTab).toHaveAttribute("title", newPath);
    await expect(recordTab).toHaveAttribute("title", newPath);
    expect(readdirSync(path.join(vault, base)).sort()).toEqual(["index.md", "张 三", "李四"]);

    const phone = page.getByTestId("archive-fields").getByLabel("电话");
    await expect(phone).toHaveText("123");
    const disk = path.join(vault, newPath);
    writeFileSync(disk, readFileSync(disk, "utf8").replace("123", "987") + "\n外部写入同一档案。\n");
    await expect
      .poll(async () => (await call("notes.read", { path: newPath })).data?.text)
      .toContain("外部写入同一档案。");
    await expect(phone).toHaveText("987", { timeout: 20_000 });
    await expect(page.getByTestId("archive-body")).toContainText("外部写入同一档案。");
    await markdownTab.click();
    await expect(page.getByTestId("markdown-editor").locator(".ProseMirror")).toContainText("外部写入同一档案。");
    await expect(await openNoteProperties(page)).toContainText("987");
    rmSync(path.dirname(disk), { recursive: true });
    await expect
      .poll(
        async () =>
          (await call("notes.list", { filter: "all" })).data.some((note: { path: string }) => note.path === newPath),
        { timeout: 20_000 },
      )
      .toBe(false);
    await expect(markdownTab).toHaveCount(0, { timeout: 20_000 });
    await expect(recordTab).toHaveCount(0, { timeout: 20_000 });
    expect(readdirSync(path.join(vault, base)).sort()).toEqual(["index.md", "李四"]);
  } finally {
    await close();
  }
});

test("E04 在途 Markdown 保存完成后，档案字段与正文都落盘并可重开", async () => {
  const { page, vault, close } = await openApp();
  const releaseSave = Promise.withResolvers<void>();
  const saveStarted = Promise.withResolvers<void>();
  try {
    await seed(page);
    const indexPath = ".huhu/notes/archives/通讯录/张三/index.md";
    const file = path.join(vault, indexPath);
    await openFirstRecord(page);
    await expect(page.getByTestId("archive-fields").getByLabel("电话")).toHaveText("123");
    await page.getByTestId("archive-open-markdown").click();
    const archiveTab = page.locator('[data-tab-kind="archive-record"]').getByTestId("document-tab");
    const prose = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await prose.click();
    await page.route("**/api/v1/call", async (route) => {
      const body = route.request().postDataJSON() as { capability?: string };
      if (body?.capability === "notes.save") {
        saveStarted.resolve();
        await releaseSave.promise;
      }
      await route.continue();
    });
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText("两种编辑都保留");
    await saveStarted.promise;

    await archiveTab.click();
    await expect(page.getByTestId("archive-body")).toContainText("两种编辑都保留");
    await page.getByTestId("archive-record-fields").click();
    const phone = page.getByTestId("archive-values-dialog").getByLabel("电话");
    await expect(phone).toHaveValue("123");
    await phone.fill("999");
    await page.getByTestId("archive-values-save").click();
    const disk = () => readFileSync(file, "utf8");
    expect(disk()).not.toContain("两种编辑都保留");
    expect(disk()).not.toContain("999");
    // 字段写入磁盘后，会话仍需通过 notes.read 读回合并版本才会解除未保存状态。
    const merged = page.waitForResponse(async (response) => {
      if (!response.url().endsWith("/api/v1/call") || response.request().method() !== "POST" || !response.ok())
        return false;
      if (response.request().postDataJSON()?.capability !== "notes.read") return false;
      const body = await response.text();
      return body.includes("999") && body.includes("两种编辑都保留");
    });
    releaseSave.resolve();
    await merged;
    await expect.poll(disk).toContain("999");
    await expect.poll(disk).toContain("两种编辑都保留");

    await page.getByRole("button", { name: "关闭 张三", exact: true }).click();
    await page.getByRole("button", { name: "关闭 index", exact: true }).click();
    await expect(page.locator('[data-tab-kind="archive-record"], [data-tab-kind="file"]')).toHaveCount(0);
    await page.getByTestId("notes-open-archives").click();
    await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
    await page.getByTestId("archive-row").filter({ hasText: "张三" }).click();
    await page.getByTestId("archive-open-markdown").click();
    await expect(page.locator('[data-tab-kind="file"]').getByTestId("document-tab")).toHaveAttribute(
      "title",
      indexPath,
    );
    await expect(prose).toContainText("两种编辑都保留");
    await expect(await openNoteProperties(page)).toContainText("999");
    expect(disk()).toContain("999");
    expect(disk()).toContain("两种编辑都保留");
  } finally {
    releaseSave.resolve();
    await close();
  }
});

test("E01/E04 档案标签随 Vault 记录：重载后恢复；档案删除后记录标签消失", async () => {
  const { page, close } = await openApp();
  try {
    const call = await seed(page);
    await page.getByTestId("notes-open-archives").click();
    await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
    await page.getByTestId("archive-row").filter({ hasText: "李四" }).click();
    await expect(page.getByTestId("document-tab")).toHaveCount(3);
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await expect(page.getByTestId("document-tab")).toHaveCount(3);
    await expect(page.getByTestId("archive-view")).toContainText("李四");
    // 在档案视图里删除该档案：记录标签关闭，回到类型页
    await page.getByTestId("archive-view").getByRole("button", { name: "删除档案", exact: true }).click();
    await page
      .getByRole("button", { name: /删除|移到系统回收站/ })
      .last()
      .click();
    await expect(page.getByTestId("archive-category-view")).toBeVisible();
    await expect(page.locator('[data-tab-kind="archive-record"]')).toHaveCount(0);
    expect((await call("archives.list", { type: ".huhu/notes/archives/通讯录/" })).data.length).toBe(1);
  } finally {
    await close();
  }
});

test("E05 档案附件使用统一查看器，笔记 @ 引用与档案反链使用真实相对路径", async () => {
  const { page, vault, close } = await openApp();
  try {
    const call = await seed(page);
    expect((await call("notes.create", { name: "引用来源" })).ok).toBe(true);
    const dir = ".huhu/notes/archives/通讯录/张三";
    const attachment = `${dir}/可引用.html`;
    writeFileSync(path.join(vault, dir, "展示.html"), "<!doctype html><h1>档案 HTML 附件</h1>");
    writeFileSync(
      path.join(vault, dir, "密码.pdf"),
      readFileSync(new URL("../../fixtures/password-protected.pdf", import.meta.url)),
    );
    writeFileSync(
      path.join(vault, dir, "图像.png"),
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
      ),
    );
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await page.getByTestId("notes-open-archives").click();
    await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
    await page.getByTestId("archive-row").filter({ hasText: "张三" }).click();
    const record = page.locator('[data-tab-kind="archive-record"]').getByTestId("document-tab");
    const viewer = page.getByTestId("file-card");
    for (const [name, kind] of [
      ["展示.html", "html"],
      ["密码.pdf", "pdf"],
      ["图像.png", "image"],
    ] as const) {
      await page.getByTestId("archive-file").filter({ hasText: name }).click();
      await expect(viewer).toHaveAttribute("data-viewer", kind);
      const attachmentTab = page.getByTestId("document-tab").filter({ hasText: name });
      await expect(attachmentTab).toHaveAttribute("title", `${dir}/${name}`);
      if (kind === "html")
        await expect(page.frameLocator('[data-testid="html-preview-frame"]').getByRole("heading")).toHaveText(
          "档案 HTML 附件",
        );
      if (kind === "pdf") await expect(page.getByTestId("pdf-error")).toContainText("受密码保护");
      if (kind === "image") {
        await expect(viewer.getByTestId("file-image")).toHaveAttribute("alt", name!);
        await expect(viewer.getByTestId("file-image")).toBeVisible();
        await page.getByRole("button", { name: "返回图片目录" }).click();
        await expect(page.getByTestId("image-catalog").locator(`[data-image-path="${dir}/${name}"]`)).toBeFocused();
        // Closing the source note later selects its neighbour. Dismiss the image preview before testing backlinks.
        await page.getByRole("button", { name: `关闭 ${name}`, exact: true }).click();
        await expect(attachmentTab).toHaveCount(0);
      }
      await record.click();
      await expect(record).toHaveAttribute("aria-selected", "true");
    }

    await page
      .getByTestId("archive-file-input")
      .setInputFiles({ name: "可引用.html", mimeType: "text/html", buffer: Buffer.from("<h1>双链目标</h1>") });
    await expect(page.getByTestId("archive-file").filter({ hasText: "可引用.html" })).toBeVisible();
    await page.getByTestId("notes-section-all").click();
    const source = treeItem(page, "引用来源.md");
    await source.click();
    const prose = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await prose.click();
    const menu = page.getByTestId("editor-ref-menu");
    await page.keyboard.type("@通讯录");
    await expect(menu.getByTitle(`${dir}/index.md`, { exact: true })).toBeVisible();
    await expect(menu.getByTitle(`${dir}/`, { exact: true })).toBeVisible();
    await expect(menu.getByTitle(".huhu/notes/archives/通讯录/index.md", { exact: true })).toHaveCount(0);
    for (let i = 0; i < "通讯录".length; i++) await page.keyboard.press("Backspace");
    await page.keyboard.type("可引用");
    await expect(menu).toContainText(attachment);
    await expect(menu.getByRole("option")).toHaveCount(1);
    await expect(menu.getByRole("option")).toHaveAttribute("title", attachment);
    await page.keyboard.press("Enter");
    const readSource = () => readFileSync(path.join(vault, "引用来源.md"), "utf8");
    await expect.poll(readSource).toContain(`[[${attachment}]]`);
    expect(readSource()).not.toContain("[[.huhu/notes/archives/通讯录/index.md]]");
    await page.getByRole("button", { name: "关闭 引用来源", exact: true }).click();
    await record.click();
    await expect(record).toHaveAttribute("aria-selected", "true");
    const backlink = page.getByTestId("archive-backlink").filter({ hasText: "引用来源" });
    await backlink.click();
    const wikiLink = prose.locator(`[data-wiki-link][data-target="${attachment}"]`);
    await expect(wikiLink).toBeVisible();
    expect(readSource()).toContain(`[[${attachment}]]`);
    await wikiLink.press("Enter");
    await expect(viewer).toHaveAttribute("data-viewer", "html");
    await expect(page.frameLocator('[data-testid="html-preview-frame"]').getByRole("heading")).toHaveText("双链目标");
  } finally {
    await close();
  }
});

test("D06 从档案视图重开同一笔记仍读取原评论线程", async () => {
  const { page, vault, close } = await openApp();
  try {
    await seed(page);
    await page.getByTestId("notes-open-archives").click();
    await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
    await page.getByTestId("archive-row").filter({ hasText: "张三" }).click();
    await page.getByTestId("archive-open-markdown").click();
    await page.getByRole("button", { name: "文档详情", exact: true }).click();
    await page.getByTestId("note-inspector").getByRole("tab", { name: "批注" }).click();
    const addComment = await caller(page);
    await addComment("comments.create", {
      path: ".huhu/notes/archives/通讯录/张三/index.md",
      target: "property",
      property: "电话",
      text: "档案同一线程",
    });
    await expect(page.getByTestId("comment-thread")).toContainText("档案同一线程");
    const comments = path.join(vault, ".huhu/notes/comments");
    const stored = () => readdirSync(comments);
    const initial = stored();
    expect(initial).toHaveLength(1);
    const thread = path.join(comments, initial[0]!);
    expect(readFileSync(thread, "utf8")).toContain("documentPath: .huhu/notes/archives/通讯录/张三/index.md");

    await page.getByRole("button", { name: "关闭 index", exact: true }).click();
    await page.locator('[data-tab-kind="archive-record"]').getByTestId("document-tab").click();
    await page.getByTestId("archive-open-markdown").click();
    const inspector = page.getByTestId("note-inspector");
    if (!(await inspector.isVisible())) await page.getByRole("button", { name: "文档详情", exact: true }).click();
    await inspector.getByRole("tab", { name: "批注" }).click();
    await expect(page.getByTestId("comment-thread")).toContainText("档案同一线程");
    expect(stored()).toEqual(initial);
  } finally {
    await close();
  }
});
