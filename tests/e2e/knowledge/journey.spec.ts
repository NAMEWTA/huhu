/* oxlint-disable typescript/no-explicit-any */
import { _electron as electron, expect, test, type Page, type Route } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp, openOwnedApp, rmTree, root, USER_DATA_ARG } from "../helpers/launch.js";
import {
  openNoteProperties,
  treeFolder,
  treeItem,
  treeMenu,
  treeRows,
  treeSettled,
  treeRename,
} from "../helpers/tree.js";

// 知识库 OK 对等：用户完整路径（spec §1 / plan §5）。真实 Electron，一条连续路径，每一步断言磁盘或界面的真实结果：
// 打开全部真实文件 → 隐藏目录后仍能 `@` → OK 编辑器里输入 / `/` 插块 / 编辑属性 / 评论 → 保存重开一致、无编辑不写盘
// → 编辑 JSON / TXT、查看 PDF、HTML 隔离预览 → 档案真实标签与侧栏切换 → 切回文件继续编辑。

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

/** 手写一个最小合法 PDF（含正确 xref）。 */
function buildPdf(pages: string[]): Buffer {
  const objs: Buffer[] = [];
  const add = (body: string) => (objs.push(Buffer.from(body, "latin1")), objs.length);
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add("");
  const fontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const kids: number[] = [];
  for (const text of pages) {
    const stream = `BT /F1 24 Tf 72 700 Td (${text}) Tj ET`;
    const contentId = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    kids.push(
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>`,
      ),
    );
  }
  objs[1] = Buffer.from(
    `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`,
    "latin1",
  );
  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n", "latin1")];
  const offsets: number[] = [];
  let pos = chunks[0]!.length;
  objs.forEach((o, i) => {
    offsets.push(pos);
    const piece = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, "latin1"), o, Buffer.from("\nendobj\n", "latin1")]);
    chunks.push(piece);
    pos += piece.length;
  });
  const xref = [
    `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`,
    ...offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`),
    `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`,
  ].join("");
  chunks.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(chunks);
}

const prose = (page: Page) => page.getByTestId("markdown-editor").locator(".ProseMirror").first();
const commentsDir = (vault: string) => path.join(vault, ".huhu/notes/comments");
const commentFiles = (vault: string) => (existsSync(commentsDir(vault)) ? readdirSync(commentsDir(vault)) : []);

async function selectText(page: Page, text: string): Promise<void> {
  await prose(page).evaluate((root, needle) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = (n.textContent ?? "").indexOf(needle as string);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(n, at);
      range.setEnd(n, at + (needle as string).length);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
      return;
    }
    throw new Error(`没找到文字：${needle}`);
  }, text);
}

test("用户完整路径：全部真实文件 → 隐藏后仍可 @ → 编辑 / 插块 / 属性 / 评论 → 保存重开 → JSON·TXT·PDF·HTML → 档案标签 → 切回继续编辑", async () => {
  test.setTimeout(240_000);
  const { page, vault, close } = await openApp();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    // ── 样本：真实文件系统里的各种文件 ──
    mkdirSync(path.join(vault, "资料"));
    for (const dir of ["Tasks", "Comments", "常规/Tasks", ".obsidian", "空目录"])
      mkdirSync(path.join(vault, dir), { recursive: true });
    writeFileSync(path.join(vault, "常规/Tasks/嵌套.md"), "嵌套任务");
    writeFileSync(path.join(vault, "未知.weird"), "未知扩展名");
    writeFileSync(path.join(vault, "资料", "机密笔记.md"), "# 机密笔记\n\n仅供引用。\n");
    writeFileSync(
      path.join(vault, "日志.md"),
      "---\ntitle: 旅程\nzip: 007\n---\n\n# 日志\n\n第一段正文，用于批注与选择。\n",
    );
    writeFileSync(path.join(vault, "冷笔记.md"), "# 冷笔记\n\n不会被编辑。\n");
    writeFileSync(path.join(vault, "说明.txt"), "第一行\n");
    writeFileSync(path.join(vault, "数据.json"), '{"a":1}\n');
    writeFileSync(path.join(vault, "手册.pdf"), buildPdf(["Alpha Page", "Bravo Page"]));
    writeFileSync(
      path.join(vault, "页面.html"),
      `<!doctype html><html><head><meta charset="utf-8"></head><body><h1 id="h">你好页面</h1><div id="js">no-js</div><script>document.getElementById("js").textContent="js-ran"</script></body></html>`,
    );

    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    const call = await caller(page);
    await call("archives.types.save", { name: "通讯录", fields: [{ name: "电话", type: "text" }] });
    await call("archives.create", { type: "通讯录", name: "张三", fields: { 电话: "123" } });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await expect(page.getByTestId("notes-module")).toBeVisible();
    await treeSettled(page);

    // ── 1 全部真实文件可见（含 json / txt / pdf / html / 目录），不止 Markdown ──
    for (const name of ["日志", "冷笔记", "说明", "数据", "手册", "页面"])
      await expect(treeItem(page, name)).toHaveCount(1);
    await expect(treeFolder(page, "资料")).toHaveCount(1);

    for (const dir of ["Tasks", "Comments", "空目录", ".agents"]) await expect(treeFolder(page, dir)).toBeVisible();
    for (const dir of [".obsidian", ".huhu"]) await expect(treeFolder(page, dir)).toHaveCount(0);
    await expect(treeItem(page, "未知")).toBeVisible();
    await treeFolder(page, "常规").click();
    await page.locator('[data-testid="notes-resource-tree"] [data-item-path="常规/Tasks/"]').click();
    await expect(treeItem(page, "嵌套")).toBeVisible();
    await treeFolder(page, "常规").click();

    // ── 2 隐藏目录 → 树里消失、写入偏好文件；但 `@` 仍能引用其中的文件 ──
    await treeMenu(page, treeFolder(page, "资料"), /隐藏/);
    await expect(treeFolder(page, "资料")).toHaveCount(0);
    await expect
      .poll(() =>
        existsSync(path.join(vault, ".huhu/notes/ui-preferences.json"))
          ? readFileSync(path.join(vault, ".huhu/notes/ui-preferences.json"), "utf8")
          : "",
      )
      .toContain("资料");
    expect(existsSync(path.join(vault, "资料", "机密笔记.md"))).toBe(true); // 隐藏只是视图：磁盘不动
    await treeItem(page, "冷笔记").click(); // 先看冷笔记，记 mtime 以验证“只读不写盘”
    await expect(prose(page)).toContainText("不会被编辑", { timeout: 30_000 });
    const coldMtime = statSync(path.join(vault, "冷笔记.md")).mtimeMs;
    const coldBytes = readFileSync(path.join(vault, "冷笔记.md"), "utf8");

    await treeItem(page, "日志").click();
    await expect(prose(page)).toContainText("第一段正文", { timeout: 30_000 });

    // ── 3 OK 编辑器：`@` 引用被隐藏目录里的文件（磁盘上落成 wiki 链接） ──
    await prose(page).click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("参见 @机密");
    const refMenu = page.getByTestId("editor-ref-menu");
    await expect(refMenu).toContainText("资料/机密笔记.md", { timeout: 15_000 });
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("save-state")).toHaveText("已保存", { timeout: 15_000 });
    await expect.poll(() => readFileSync(path.join(vault, "日志.md"), "utf8")).toContain("[[资料/机密笔记.md]]");

    // ── 4 `/` 插块 ──
    await page.keyboard.press("Enter");
    await page.keyboard.type("/无序");
    await expect(page.locator('[role="listbox"]').first()).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Enter");
    await page.keyboard.type("条目甲");
    await expect(page.getByTestId("save-state")).toHaveText("已保存", { timeout: 15_000 });
    await expect.poll(() => readFileSync(path.join(vault, "日志.md"), "utf8")).toMatch(/[-*] 条目甲/);

    // ── 5 属性：改 title，其它键（含前导零 zip: 007）与正文原样保留 ──
    const panel = await openNoteProperties(page);
    await expect(panel).toContainText("title");
    const title = panel.locator("textarea, input[type=text], input:not([type])").first();
    await title.click();
    await title.fill("旅程乙");
    await title.blur();
    await expect(page.getByTestId("save-state")).toHaveText("已保存", { timeout: 15_000 });
    await expect
      .poll(() => readFileSync(path.join(vault, "日志.md"), "utf8"))
      .toEqual(expect.stringContaining("title: 旅程乙"));
    const afterProp = readFileSync(path.join(vault, "日志.md"), "utf8");
    expect(afterProp).toContain("zip: 007");
    expect(afterProp).toContain("[[资料/机密笔记.md]]");
    expect(afterProp).toContain("第一段正文");

    // ── 6 评论：选区批注落到真实存储 ──
    await selectText(page, "第一段正文");
    await page.getByRole("button", { name: "添加批注" }).first().click();
    const composer = page.getByTestId("comment-composer");
    await expect(composer).toBeVisible();
    await composer.getByRole("textbox").click();
    await page.keyboard.type("旅程批注");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("comment-thread")).toHaveCount(1);
    await expect.poll(() => commentFiles(vault).length).toBe(1);
    expect(readFileSync(path.join(commentsDir(vault), commentFiles(vault)[0]!), "utf8")).toContain("第一段正文");

    // ── 7 保存重开一致；无编辑不写盘 ──
    const saved = readFileSync(path.join(vault, "日志.md"), "utf8");
    // 批注落盘会刷新文件树。两个笔记已经打开，直接切换标签。
    const coldTab = page.getByTestId("document-tab").and(page.locator('[title="冷笔记.md"]'));
    const journalTab = page.getByTestId("document-tab").and(page.locator('[title="日志.md"]'));
    await coldTab.click();
    await expect(prose(page)).toContainText("不会被编辑", { timeout: 30_000 });
    await page.waitForTimeout(2500);
    expect(readFileSync(path.join(vault, "冷笔记.md"), "utf8")).toBe(coldBytes);
    expect(statSync(path.join(vault, "冷笔记.md")).mtimeMs).toBe(coldMtime); // 打开—停留—离开，一次都没写
    await journalTab.click();
    await expect(prose(page)).toContainText("条目甲", { timeout: 30_000 });
    await expect(prose(page)).toContainText("资料/机密笔记.md");
    expect(readFileSync(path.join(vault, "日志.md"), "utf8")).toBe(saved); // 重开不改写

    // ── 8 JSON / TXT 可编辑 ──
    await treeItem(page, "说明").click();
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.insertText("第二行");
    await expect.poll(() => readFileSync(path.join(vault, "说明.txt"), "utf8")).toBe("第一行\n第二行");
    await treeItem(page, "数据").click();
    await expect(page.getByTestId("file-diagnostic")).toContainText("JSON 语法正确");
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.insertText(',"b":2');
    await expect.poll(() => readFileSync(path.join(vault, "数据.json"), "utf8")).toBe('{"a":1,"b":2}\n'); // 保存不格式化

    // ── 9 PDF 查看；HTML 隔离预览 ──
    await treeItem(page, "手册").click();
    await expect(page.getByTestId("pdf-view")).toBeVisible();
    await expect(page.locator(".pdfViewer .page")).toHaveCount(2, { timeout: 30_000 });
    await expect(page.locator(".pdfViewer .textLayer").first()).toContainText("Alpha Page", { timeout: 30_000 });
    await treeItem(page, "页面").click();
    const handle = await page.getByTestId("html-preview-frame").elementHandle();
    const frame = await handle!.contentFrame();
    expect(frame).not.toBeNull();
    await expect(frame!.locator("#h")).toHaveText("你好页面");
    await expect(frame!.locator("#js")).toHaveText("js-ran"); // 脚本在沙箱里运行
    expect(await page.getByTestId("html-preview-frame").getAttribute("sandbox")).toBe("allow-scripts"); // 不含 allow-same-origin

    // ── 10 档案：真实标签 + 侧栏切换 ──
    await page.getByTestId("notes-open-archives").click();
    await expect(page.getByTestId("archives-home")).toBeVisible();
    await expect(page.locator('[data-tab-kind="archives-home"]')).toHaveCount(1);
    await expect(page.getByTestId("archives-sidebar")).toBeVisible();
    await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
    await page.getByTestId("archive-row").filter({ hasText: "张三" }).click();
    await expect(page.locator('[data-tab-kind="archive-record"]')).toHaveCount(1);
    await expect(page.getByTestId("archive-view")).toContainText("张三");
    await page.getByTestId("archive-record-fields").click();
    const phone = page.getByTestId("archive-values-dialog").getByLabel("电话");
    await phone.fill("456");
    await page.getByTestId("archive-values-save").click();
    await expect
      .poll(() => readFileSync(path.join(vault, ".huhu/notes/archives", "通讯录", "张三", "index.md"), "utf8"))
      .toContain("456");

    // ── 11 切回文件继续编辑：侧栏回到文件树，内容仍在，新输入落盘 ──
    await journalTab.click();
    await expect(page.getByTestId("notes-explorer-tree")).toBeVisible();
    const item = prose(page).getByText("条目甲", { exact: true });
    await expect(item).toBeVisible({ timeout: 30_000 });
    await item.click();
    await page.keyboard.press("End");
    const tail = "切回后继续写";
    await page.keyboard.type(tail);
    // 富文本桥接尚未提交这次输入时，状态仍可能显示上一次的「已保存」。
    const expected = saved.replace("条目甲", `条目甲${tail}`);
    await expect.poll(() => readFileSync(path.join(vault, "日志.md"), "utf8"), { timeout: 15_000 }).toBe(expected);
    await expect(page.getByTestId("save-state")).toHaveText("已保存", { timeout: 15_000 });
    expect(treeRows(page)).toBeTruthy();
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("A02/A03/OP-D11：隐藏后原标签、双链和搜索仍可访问，重启后从管理恢复", async () => {
  const { app, page, vault } = await openApp();
  const initialProcess = app.process();
  const dir = path.join(vault, "隐藏目录");
  const target = "隐藏目录/隐蔽目标.md";
  const preference = path.join(vault, ".huhu/notes/ui-preferences.json");
  mkdirSync(dir);
  writeFileSync(path.join(vault, target), "# 隐蔽目标\n\n可编辑正文\n");
  writeFileSync(path.join(vault, "入口.md"), `# 入口\n\n[[${target}]]\n`);
  const navigate = async (p: Page) => {
    await expect(p.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await p.getByRole("button", { name: "知识库", exact: true }).first().click();
  };
  try {
    await navigate(page);
    await treeFolder(page, "隐藏目录").click();
    await treeItem(page, "隐蔽目标.md").click();
    await expect(prose(page)).toContainText("可编辑正文");
    const tab = page.getByTestId("document-tab").filter({ hasText: "隐蔽目标" });
    await treeMenu(page, treeFolder(page, "隐藏目录"), /隐藏/);
    await expect(treeFolder(page, "隐藏目录")).toHaveCount(0);
    await tab.click();
    await prose(page).click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText("原标签可保存");
    await expect.poll(() => readFileSync(path.join(vault, target), "utf8")).toContain("原标签可保存");
    await treeItem(page, "入口.md").click();
    const link = prose(page).getByRole("button", { name: `Wiki link: ${target}`, exact: true });
    await expect(link).toHaveAttribute("data-resolution-state", "resolved");
    await link.press("Enter");
    await expect(prose(page)).toContainText("原标签可保存");
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await tab.focus();
    await page.keyboard.press("ControlOrMeta+k");
    const search = page.getByTestId("command-palette");
    await search.getByRole("combobox").fill("隐蔽目标");
    await page
      .getByRole("listbox", { name: "搜索结果" })
      .getByRole("option")
      .filter({ has: page.getByText(target, { exact: true }) })
      .click();
    await expect(prose(page)).toContainText("原标签可保存");
    expect(JSON.parse(readFileSync(preference, "utf8"))).toEqual({ displayIgnore: "/隐藏目录/" });

    await app.close();
    const reopened = await electron.launch({
      args: [root, "--no-sandbox", USER_DATA_ARG],
      env: { ...process.env, HUHU_VAULT: vault },
    });
    try {
      const p = await reopened.firstWindow();
      await navigate(p);
      await expect(p.getByTestId("notes-hidden-manage")).toBeVisible();
      await expect(treeFolder(p, "隐藏目录")).toHaveCount(0);
      // 外部改名保留旧规则，新路径仍可见；改回时旧规则继续匹配。
      const external = path.join(vault, "外部改名");
      renameSync(dir, external);
      await expect(treeFolder(p, "外部改名")).toBeVisible({ timeout: 15_000 });
      expect(JSON.parse(readFileSync(preference, "utf8"))).toEqual({ displayIgnore: "/隐藏目录/" });
      renameSync(external, dir);
      await expect(treeFolder(p, "外部改名")).toHaveCount(0, { timeout: 15_000 });
      await expect(treeFolder(p, "隐藏目录")).toHaveCount(0);
      await p.getByTestId("notes-hidden-manage").click();
      await expect(p.getByTestId("notes-hidden-list")).toContainText("隐藏目录");
      await p.getByTestId("notes-hidden-restore").click();
      await expect(p.getByTestId("notes-hidden-list")).toHaveCount(0);
      const restored = treeFolder(p, "隐藏目录");
      await expect(restored).toHaveAttribute("aria-expanded", /^(true|false)$/);
      if ((await restored.getAttribute("aria-expanded")) === "false") await restored.click();
      await expect(restored).toHaveAttribute("aria-expanded", "true");
      await expect(treeItem(p, target)).toBeVisible();
      await treeItem(p, target).click();
      await expect(prose(p)).toContainText("原标签可保存");
      expect(JSON.parse(readFileSync(preference, "utf8"))).toEqual({ displayIgnore: "" });
    } finally {
      await reopened.close();
    }
  } finally {
    if (initialProcess.exitCode === null && initialProcess.signalCode === null) await app.close();
    rmTree(vault);
  }
});

test("MO08 档案列表 → 记录页：宽屏分栏、窄屏推入与返回（搜索词与原行焦点保留）；字段排序的按钮、键盘与鼠标拖动结果一致", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    await call("archives.types.save", {
      name: "通讯录",
      fields: [
        { name: "电话", type: "text" },
        { name: "生日", type: "date" },
      ],
    });
    for (const name of ["张三", "李四", "王五"])
      await call("archives.create", { type: "通讯录", name, fields: { 电话: "123" } });
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await page.getByTestId("notes-open-archives").click();
    await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();

    // 宽屏：列表在左，右侧是空状态；点行后记录页填入右侧，记录标签照常打开，列表和当前行仍在
    const browser = page.getByTestId("archive-browser");
    await expect(browser).toHaveAttribute("data-layout", "split");
    await expect(browser).toContainText("选择一条档案查看");
    await page.getByTestId("archive-row").filter({ hasText: "张三" }).click();
    await expect(page.locator('[data-tab-kind="archive-record"]')).toHaveCount(1);
    await expect(page.getByTestId("archive-view")).toContainText("张三");
    await expect(page.getByTestId("archive-category-view")).toBeVisible();
    await expect(page.getByTestId("archive-row").filter({ hasText: "张三" })).toHaveAttribute("aria-current", "true");

    // 窄屏：记录页被推入，返回后回到同一份列表（搜索词、原来那一行的焦点都在）
    await page.setViewportSize({ width: 560, height: 800 });
    await expect(browser).toHaveAttribute("data-layout", "stack");
    await expect(browser).toHaveAttribute("data-detail", "open");
    await page.getByTestId("archive-browser-back").click();
    await expect(browser).toHaveAttribute("data-detail", "closed");
    await expect(page.getByTestId("archive-row").filter({ hasText: "张三" })).toBeFocused();
    const search = browser.getByRole("textbox", { name: "搜索档案", exact: true });
    await search.fill("李");
    await expect(page.getByTestId("archive-row")).toHaveCount(1);
    await page.getByTestId("archive-row").filter({ hasText: "李四" }).click();
    await expect(browser).toHaveAttribute("data-detail", "open");
    await page.getByTestId("archive-browser-back").click();
    await expect(search).toHaveValue("李");
    await expect(page.getByTestId("archive-row").filter({ hasText: "李四" })).toBeFocused();
    // Esc 同样返回
    await page.keyboard.press("Enter");
    await expect(browser).toHaveAttribute("data-detail", "open");
    await page.keyboard.press("Escape");
    await expect(browser).toHaveAttribute("data-detail", "closed");
    await page.setViewportSize({ width: 1600, height: 900 });
    await search.clear();

    // 字段排序：按钮、手柄方向键、鼠标拖动得到同一顺序；取消后顺序恢复
    const fieldNames = (dialog: ReturnType<Page["getByTestId"]>) =>
      dialog.getByTestId("archive-field-row").locator('input[aria-label="字段名"]');
    await page.getByTestId("archive-edit-fields").click();
    const dialog = page.getByTestId("archive-category-dialog");
    const names = async () =>
      fieldNames(dialog).evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
    expect(await names()).toEqual(["电话", "生日"]);
    await dialog.getByRole("button", { name: "上移生日" }).click();
    await expect.poll(names).toEqual(["生日", "电话"]);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.getByTestId("archive-edit-fields").click();
    expect(await names()).toEqual(["电话", "生日"]);
    await dialog.getByRole("button", { name: "调整电话的位置" }).focus();
    await page.keyboard.press("ArrowDown");
    await expect.poll(names).toEqual(["生日", "电话"]);
    await page.keyboard.press("ArrowUp");
    await expect.poll(names).toEqual(["电话", "生日"]);

    // 鼠标拖动手柄：电话拖到生日下面；拖动途中 Esc 只取消拖动，不关闭对话框
    const handle = dialog.getByRole("button", { name: "调整电话的位置" });
    const target = dialog.getByRole("button", { name: "调整生日的位置" });
    // 方向键已提交 DOM 顺序，等对话框和排序动画停下后再记录拖动前的坐标。
    await expect
      .poll(() =>
        dialog.evaluate((element) =>
          element
            .getAnimations({ subtree: true })
            .some((animation) => animation.pending || animation.playState === "running"),
        ),
      )
      .toBe(false);
    const from = (await handle.boundingBox())!;
    const to = (await target.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height + 12, { steps: 8 });
    await expect(dialog.locator("[data-sortable-lifted]").getByRole("button", { name: "调整电话的位置" })).toHaveCount(
      1,
    );
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(dialog).toBeVisible();
    expect(await names()).toEqual(["电话", "生日"]);

    await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? Infinity) - from.y)).toBeLessThan(1);
    const restoredHandle = (await handle.boundingBox())!;
    const restoredTarget = (await target.boundingBox())!;
    await page.mouse.move(restoredHandle.x + restoredHandle.width / 2, restoredHandle.y + restoredHandle.height / 2);
    await page.mouse.down();
    await page.mouse.move(restoredTarget.x + restoredTarget.width / 2, restoredTarget.y + restoredTarget.height + 12, {
      steps: 8,
    });
    await page.mouse.up();
    await expect.poll(names).toEqual(["生日", "电话"]);

    // 减少动效：同样直接到最终顺序
    await page.emulateMedia({ reducedMotion: "reduce" });
    await dialog.getByRole("button", { name: "上移电话" }).click();
    await expect.poll(names).toEqual(["电话", "生日"]);
    await dialog.getByRole("button", { name: "下移电话" }).click();
    await expect.poll(names).toEqual(["生日", "电话"]);
    await dialog.getByTestId("archive-category-save").click();
    await expect(dialog).toBeHidden();
    const saved = await call("archives.types.list");
    expect(
      saved.data
        .find((type: { name: string }) => type.name === "通讯录")
        .fields.map((field: { name: string }) => field.name),
    ).toEqual(["生日", "电话"]);
  } finally {
    await close();
  }
});

test("B07 右键隐藏等待写入，遇到版本冲突保留原件并按最新规则重试", async () => {
  const { page, vault, close } = await openOwnedApp();
  const release = Promise.withResolvers<void>();
  const endpoint = "**/api/v1/call";
  let held = false;
  const delay = async (route: Route) => {
    const request = route.request();
    if (!held && request.method() === "POST" && request.postDataJSON()?.capability === "notes.hidden.set") {
      held = true;
      await release.promise;
    }
    await route.continue();
  };
  try {
    const name = "B07-conflict.md";
    const source = path.join(vault, name);
    writeFileSync(source, "原件");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 40_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const row = treeItem(page, name);
    await expect(row).toBeVisible();
    const call = await caller(page);
    const initial = (await call("notes.hidden.get")).data;
    const success = page.getByText(/已添加文件显示规则|Hidden .*B07-conflict|已隐藏.*B07-conflict/);
    await page.route(endpoint, delay);
    await treeMenu(page, row, /隐藏/);
    await expect.poll(() => held).toBe(true);
    await expect(success).toHaveCount(0);
    await expect(row).toBeVisible();
    const other = "# 并发保存";
    const changed = await call("notes.hidden.set", {
      kind: "displayRules",
      displayIgnore: other,
      expectedVersion: initial.version,
    });
    expect(changed.ok).toBe(true);
    release.resolve();
    await expect(page.getByText(/文件已被修改/).first()).toBeVisible();
    await expect(success).toHaveCount(0);
    await expect(row).toBeVisible();
    expect((await call("notes.hidden.get")).data).toEqual(changed.data);
    expect(readFileSync(source, "utf8")).toBe("原件");
    await treeMenu(page, row, /隐藏/);
    await expect(page.getByText("已添加文件显示规则。", { exact: true })).toBeVisible();
    await expect(row).toHaveCount(0);
    expect((await call("notes.hidden.get")).data.displayIgnore).toBe(`${other}\n/${name}`);
    expect(readFileSync(source, "utf8")).toBe("原件");
  } finally {
    release.resolve();
    await page.unroute(endpoint, delay).catch(() => {});
    await close();
  }
});

test("B07 显示规则反选与移动跟随：真实设置保存、取消、暂显、冲突、清空", async () => {
  const { page, vault, close } = await openOwnedApp();
  try {
    const out = path.join(vault, "B07-out");
    mkdirSync(out);
    writeFileSync(path.join(out, "keep.md"), "保留正文");
    writeFileSync(path.join(out, "draft.md"), "隐藏正文");
    writeFileSync(path.join(vault, "B07-file.tmp"), "原字节");
    writeFileSync(path.join(vault, "B07-case.TMP"), "区分大小写");
    const pref = path.join(vault, ".huhu", "notes", "ui-preferences.json");
    mkdirSync(path.dirname(pref), { recursive: true });
    writeFileSync(pref, JSON.stringify({ hiddenPaths: ["B07-out"] }));
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 40_000 });
    const settings = page.getByRole("button", { name: "设置" }).first();
    const notes = page.getByRole("button", { name: "知识库" }).first();
    const openSettings = async () => {
      await settings.click();
      await page.getByTestId("settings-nav-notes").click();
      await expect(page.getByTestId("notes-display-rules")).toBeVisible();
    };
    const edit = page.getByTestId("notes-display-rules-text");
    const save = page.getByTestId("notes-display-rules-save");
    const rules = "# 合成规则\n*.tmp\nB07-out/*\n!B07-out/keep.md";
    await openSettings();
    await expect(edit).toHaveValue("");
    await expect(page.getByText("旧隐藏路径偏好不再读取，请重新配置。", { exact: true })).toBeVisible();
    await edit.fill("../outside");
    await expect(page.getByTestId("notes-display-rules").getByRole("alert")).toContainText("第 1 行");
    await expect(save).toBeDisabled();
    await page.getByTestId("notes-display-rules-cancel").click();
    await expect(edit).toHaveValue("");
    expect(JSON.parse(readFileSync(pref, "utf8"))).toEqual({ hiddenPaths: ["B07-out"] });
    await edit.fill(rules);
    await expect(page.getByTestId("notes-display-rules-preview")).toContainText("样本");
    await save.click();
    await expect(page.getByTestId("notes-display-rules-status")).toHaveText("已保存");
    expect(JSON.parse(readFileSync(pref, "utf8"))).toEqual({ displayIgnore: rules });
    expect(existsSync(path.join(vault, ".notesshowignore"))).toBe(false);
    await notes.click();
    await treeSettled(page);
    await expect(treeItem(page, "B07-file.tmp")).toHaveCount(0);
    await expect(treeItem(page, "B07-case.TMP")).toBeVisible();
    await treeFolder(page, "B07-out").click();
    await expect(treeItem(page, "keep.md")).toBeVisible();
    await expect(treeItem(page, "draft.md")).toHaveCount(0);
    await page.getByTestId("notes-hidden-toggle").click();
    await expect(treeItem(page, "draft.md")).toBeVisible();
    await page.getByTestId("notes-hidden-toggle").click();
    await expect(treeItem(page, "draft.md")).toHaveCount(0);
    await page.getByTestId("notes-hidden-manage").click();
    const ruleList = page.getByRole("list", { name: "文件显示规则" });
    await expect(ruleList).toBeVisible();
    const negation = ruleList.getByRole("listitem").filter({ hasText: "!B07-out/keep.md" });
    await expect(negation.getByRole("button", { name: "移除此行", exact: true })).toBeVisible();
    await page.getByTestId("notes-hidden-manage").click();
    await openSettings();
    await expect(edit).toHaveValue(rules);
    const draft = rules + "\n# 当前草稿";
    await edit.fill(draft);
    const call = await caller(page);
    const before = (await call("notes.hidden.get")).data;
    expect(before).toMatchObject({ kind: "displayRules", displayIgnore: rules });
    const other = rules + "\n# 其他已保存版本";
    expect(
      (await call("notes.hidden.set", { kind: "displayRules", displayIgnore: other, expectedVersion: before.version }))
        .ok,
    ).toBe(true);
    await expect(page.getByTestId("notes-display-rules-conflict")).toBeVisible();
    await expect(edit).toHaveValue(draft);
    await expect(save).toBeDisabled();
    expect(JSON.parse(readFileSync(pref, "utf8"))).toEqual({ displayIgnore: other });
    await page.getByTestId("notes-display-rules-cancel").click();
    await expect(edit).toHaveValue(other);
    await page.getByTestId("notes-display-rules-clear").click();
    await expect(edit).toHaveValue("");
    expect(JSON.parse(readFileSync(pref, "utf8"))).toEqual({ displayIgnore: other });
    await save.click();
    await expect(page.getByTestId("notes-display-rules-status")).toHaveText("已保存");
    expect(JSON.parse(readFileSync(pref, "utf8"))).toEqual({ displayIgnore: "" });
    await notes.click();
    await expect(treeItem(page, "B07-file.tmp")).toBeVisible();
    expect(readFileSync(path.join(vault, "B07-file.tmp"), "utf8")).toBe("原字节");
    expect(readFileSync(path.join(out, "draft.md"), "utf8")).toBe("隐藏正文");
    await treeMenu(page, treeItem(page, "B07-case.TMP"), /隐藏/);
    await expect(treeItem(page, "B07-case.TMP")).toHaveCount(0);
    await page.getByTestId("notes-hidden-toggle").click();
    await treeRename(page, treeItem(page, "B07-case.TMP"), "B07-renamed");
    await expect(treeItem(page, "B07-renamed.TMP")).toBeVisible();
    // 树会先投影新行。等同一移动操作的物理改名完成，再核对随它写入的规则。
    const renamed = path.join(vault, "B07-renamed.TMP");
    await expect.poll(() => existsSync(renamed)).toBe(true);
    expect(existsSync(path.join(vault, "B07-case.TMP"))).toBe(false);
    expect(readFileSync(renamed, "utf8")).toBe("区分大小写");
    expect(JSON.parse(readFileSync(pref, "utf8"))).toEqual({ displayIgnore: "/B07-renamed.TMP" });
    await expect(treeItem(page, "B07-case.TMP")).toHaveCount(0);
    await page.getByTestId("notes-hidden-toggle").click();
    await expect(treeItem(page, "B07-renamed.TMP")).toHaveCount(0);
    await page.getByTestId("notes-hidden-manage").click();
    await page.getByTestId("notes-hidden-restore").click();
    await expect(treeItem(page, "B07-renamed.TMP")).toBeVisible();
    await expect.poll(() => JSON.parse(readFileSync(pref, "utf8"))).toEqual({ displayIgnore: "" });
    expect(readFileSync(renamed, "utf8")).toBe("区分大小写");
  } finally {
    await close();
  }
});
