import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { chromium, expect, test, type Browser, type ElectronApplication, type Locator, type Page } from "@playwright/test";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "./session-slow-bridge.js";

const inboxPane = (page: Page) => page.getByTestId("inbox-pane");
const activeCapture = (page: Page) => inboxPane(page).getByRole("article").and(inboxPane(page).locator('[data-layer="active"] > article[data-detail-capture-id]'));
const captureBody = (page: Page) => activeCapture(page).locator(":scope > .inbox-knowledge-inbox-note");
const captureRow = (page: Page, title: string) => page.getByTestId("capture-item").filter({ has: page.getByText(title, { exact: true }) });
const openInbox = (page: Page) => page.getByRole("button", { name: "收件箱", exact: true }).first().click();
const inboxTitle = (page: Page) => activeCapture(page).locator(":scope > h2.inbox-knowledge-inbox-detail-title");
const resizeWindow = (app: ElectronApplication, width: number, height = 860) =>
  app.evaluate(
    ({ BrowserWindow }, size) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      // 桌面窗口下限为 820，收件面板在内容宽度低于 820 时才推入详情。
      if (size.width < 820) win.setMinimumSize(size.width, 600);
      win.setContentSize(size.width, size.height);
    },
    { width, height },
  );
const editCapture = (page: Page) => page.getByRole("button", { name: "编辑收集条目" }).click();

test("桌面与 Web 将捕获的 Markdown 直接写入笔记并保留关联", async () => {
  const { page, vault, close } = await openApp({}, withPluginChoices({ inbox: true }));
  let browser: Browser | undefined;
  const markdown = "正文第一段\n\n```js\nconst kept = 42\n```\n\n[[收集引用]]";
  async function convert(host: Page, title: string, edited?: string) {
    await captureRow(host, title).click();
    await host.getByRole("button", { name: /转为笔记/ }).click();
    const dialog = host.getByTestId("convert-dialog");
    const body = dialog.getByLabel("内容", { exact: true });
    await expect(body).toBeEditable();
    await expect(body).toContainText("正文第一段");
    await expect(body).toContainText("const kept = 42");
    if (edited === "") await body.fill("");
    else if (edited !== undefined) {
      await body.click();
      await host.keyboard.press("ControlOrMeta+Home");
      await host.keyboard.press("Shift+End");
      await host.keyboard.insertText(edited.split("\n")[0]!);
    }
    await dialog.getByRole("button", { name: "创建笔记并完成处理" }).click();
    await expect(dialog).toBeHidden();
    const saved = readFileSync(path.join(vault, `${title}.md`), "utf8");
    if (edited === undefined) expect(saved).toBe(markdown);
    else expect(saved.replace(/\n$/, "")).toBe(edited);
  }
  try {
    await engineReady(page);
    const titles = ["从桌面转换", "从网页转换", "清空正文"];
    const reference = await call<{ path: string }>(page, "notes.create", { name: "收集引用" });
    for (const title of titles) await call(page, "inbox.capture", { title, body: markdown });

    await openInbox(page);
    await convert(page, titles[0]!);
    const access = await createWebAccess(page, await startLocalHost(page), "收件箱浏览器");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1280, height: 950 } });
    await connectWebWorkbench(web, access.link);
    await openInbox(web);
    await convert(web, titles[1]!, markdown.replace("正文第一段", "由 Web 编辑"));
    await convert(web, titles[2]!, "");

    const done = await call<{ title: string; body: string; result: { kind: string; id: string } }[]>(page, "inbox.list", { status: "processed" });
    const notes = await call<{ path: string; id: string }[]>(page, "notes.list", {});
    expect(done).toHaveLength(3);
    for (const { title, body, result } of done) {
      expect(body).toBe(markdown);
      expect(result).toMatchObject({ kind: "note", id: notes.find(({ path: file }) => file === `${title}.md`)?.id });
    }
    expect(await call(page, "notes.backlinks", { path: reference.path })).toEqual(expect.arrayContaining([expect.objectContaining({ path: `${titles[0]}.md` }), expect.objectContaining({ path: `${titles[1]}.md` })]));
  } finally {
    await browser?.close();
    await close();
  }
});

async function copySelection(app: ElectronApplication, page: Page, body: Locator, selection: "all" | "inside" | "across" | "space" | "boundary" | "gap") {
  await body.evaluate((element, selection) => {
    const [first, last] = element.querySelectorAll("p");
    if (!first?.firstChild || !last?.firstChild) throw new Error("缺少选区段落");
    const range = document.createRange();
    if (selection === "all") range.selectNodeContents(element);
    else {
      const fromFirst = selection === "across" || selection === "boundary" || selection === "gap";
      const start = selection === "across" ? 2 : selection === "boundary" || selection === "gap" ? first.textContent.length : 6;
      const end = selection === "gap" ? 0 : selection === "across" ? 8 : selection === "boundary" ? 4 : selection === "space" ? 7 : 17;
      range.setStart(fromFirst ? first.firstChild : last.firstChild, start);
      range.setEnd(last.firstChild, end);
    }
    const current = window.getSelection();
    current?.removeAllRanges();
    current?.addRange(range);
  }, selection);
  await app.evaluate(({ clipboard }) => clipboard.clear());
  await page.keyboard.press("ControlOrMeta+c");
  return app.evaluate(async ({ clipboard }) => {
    const [item] = await clipboard.read();
    return {
      text: await clipboard.readText(),
      html: item?.types.includes("text/html") ? await (await item.getType("text/html")).text() : "",
    };
  });
}

test("G07 收件正文的普通段落与原 OK 阅读器复制两种 MIME 一致，富格式保持原节点", async () => {
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await engineReady(page);
    writeFileSync(path.join(vault, "下一页.md"), "# 双链落点\n\n收件正文引用内容。\n");
    const text = "第一段自然语言。\n\nSecond paragraph for the inbox";
    const plain = await call<{ path: string }>(page, "inbox.capture", { title: "普通段落", body: text });
    // Frontmatter forces the unchanged OK reader. OK removes it before reading.
    await call(page, "inbox.capture", { title: "原 OK 阅读", body: `---\nprobe: true\n---\n\n${text}` });
    const rich = [
      ["格式", "有 **重点** 和 [链接](https://example.com)。", "strong", "重点"],
      ["列表", "- 第一项\n- 第二项", "ul > li:nth-child(2)", "第二项"],
      ["代码", "```js\nconst answer = 42\n```", "pre", "const answer = 42"],
      ["双链", "参见 [[下一页]]。", "[data-wiki-link]", "下一页"],
      ["空正文", "", "[data-compact-paragraphs] p", "这条记录还没有补充内容。"],
    ] as const;
    for (const [title, body] of rich) await call(page, "inbox.capture", { title, body });
    const file = path.join(vault, plain.path);
    const before = readFileSync(file, "utf8");

    await openInbox(page);
    await captureRow(page, "普通段落").click();
    const paragraphs = captureBody(page).locator("[data-compact-paragraphs]");
    await expect(paragraphs.locator("p")).toHaveText(text.split("\n\n"));
    await expect(paragraphs).toHaveAttribute("contenteditable", "false");
    const selections = ["all", "inside", "across", "boundary", "gap", "space"] as const;
    const observed = [];
    for (const selection of selections) observed.push(await copySelection(app, page, paragraphs, selection));
    expect(observed[0]?.text).toContain("第一段自然语言。");
    expect(observed[0]?.html).toContain("data-pm-slice");

    await captureRow(page, "原 OK 阅读").click();
    const ok = captureBody(page).locator(".ProseMirror");
    await expect(ok.locator("p")).toHaveText(text.split("\n\n"));
    for (const [i, selection] of selections.entries()) {
      expect(await copySelection(app, page, ok, selection), selection).toEqual(observed[i]);
    }

    for (const [title, , selector, expected] of rich) {
      await captureRow(page, title).click();
      await expect(captureBody(page).locator(selector).first()).toContainText(expected);
      if (title !== "空正文") await expect(ok).toHaveAttribute("contenteditable", "false");
      if (title === "格式") await expect(ok.getByRole("link", { name: /链接/ })).toHaveAttribute("href", "https://example.com");
    }
    // The projection for the last selected record wins even while a rich mount is pending.
    await captureRow(page, "双链").click();
    await captureRow(page, "普通段落").click();
    await expect(paragraphs.locator("p")).toHaveText(text.split("\n\n"));
    await expect(ok).toHaveCount(0);
    expect(readFileSync(file, "utf8")).toBe(before);
    await captureRow(page, "双链").click();

    const navigation = await page.evaluateHandle(() => {
      const url = new URL(location.href);
      url.searchParams.set("inbox-navigation", "probe");
      url.hash = "";
      history.replaceState(history.state, "", url);
      const observed = { href: location.href, timeOrigin: performance.timeOrigin, hashUrl: "" };
      window.addEventListener(
        "hashchange",
        (event) => {
          observed.hashUrl = event.newURL;
        },
        { once: true },
      );
      return observed;
    });
    const beforeNavigation = await navigation.jsonValue();
    const expectedHashUrl = new URL(beforeNavigation.href);
    expectedHashUrl.hash = `#/${encodeURIComponent("下一页")}`;
    await ok.locator("[data-wiki-link]").click();
    // OkRoot consumes the fragment, so observe the URL from the hashchange event.
    await expect.poll(() => navigation.evaluate(({ hashUrl }) => hashUrl)).toBe(expectedHashUrl.href);
    await expect(page.getByTestId("document-tabs").getByRole("tab", { name: "下一页", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("markdown-editor")).toContainText("收件正文引用内容。");
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(beforeNavigation.timeOrigin);
    await expect(page).toHaveURL(beforeNavigation.href);
  } finally {
    await close();
  }
});

async function undoRedo(page: Page, editor: Locator, text: string, initial: string) {
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText(text);
  await expect(editor).toHaveText(initial + text);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor).toHaveText(initial);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(editor).toHaveText(initial + text);
  await page.keyboard.press("ControlOrMeta+End");
}

async function compose(page: Page, editor: Locator, save: Locator, read: () => string) {
  const before = read();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.imeSetComposition", { text: "nihao", selectionStart: 5, selectionEnd: 5 });
  await expect(editor).toContainText("nihao");
  // A pointer click moves focus first, which can commit composition. Invoke
  // the real save action without blurring to exercise the in-composition guard.
  const write = page
    .waitForRequest((request) => request.method() === "POST" && request.url().endsWith("/api/v1/call") && ["inbox.update", "inbox.convert", "tasks.create", "tasks.update"].includes(request.postDataJSON()?.capability), { timeout: 600 })
    .catch(() => null);
  await save.evaluate((button: HTMLButtonElement) => button.click());
  expect(await write).toBeNull();
  await expect(editor).toBeVisible();
  expect(read()).toBe(before);
  await cdp.send("Input.insertText", { text: "你好" });
  await expect(editor).toContainText("你好");
  await cdp.send("Input.imeSetComposition", { text: "quxiao", selectionStart: 6, selectionEnd: 6 });
  await expect(editor).toContainText("quxiao");
  await cdp.send("Input.imeSetComposition", { text: "", selectionStart: 0, selectionEnd: 0 });
  await expect(editor).not.toContainText(/nihao|quxiao/);
  await cdp.detach();
}

test("H05 收件想法 compact 保存、重开、@ 引用、撤销重做与 IME，取消不写盘", async () => {
  const { page, vault, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    writeFileSync(path.join(vault, "Reference.md"), "# 引用材料\n");
    await engineReady(page);
    const created = await call<{ path: string }>(page, "inbox.capture", { title: "需要编辑的想法", body: "开头" });
    const read = () => readFileSync(path.join(vault, created.path), "utf8");
    await openInbox(page);
    await captureRow(page, "需要编辑的想法").click();
    await editCapture(page);
    const dialog = page.getByRole("dialog", { name: "编辑收集条目" });
    const editor = dialog.getByLabel("内容", { exact: true });
    const save = dialog.getByRole("button", { name: "保存修改" });
    await undoRedo(page, editor, "改动", "开头");
    await compose(page, editor, save, read);
    await page.keyboard.press("End");
    await page.keyboard.type(" @Refer");
    await page
      .getByTestId("editor-ref-menu")
      .getByRole("option", { name: /Reference\.md/ })
      .click();
    await expect(editor).toContainText("Reference.md");
    await save.click();
    await expect(dialog).toBeHidden();
    await expect.poll(read).toContain("开头改动你好 [[Reference.md]]");

    await page.reload();
    await engineReady(page);
    await openInbox(page);
    await captureRow(page, "需要编辑的想法").click();
    await editCapture(page);
    await expect(editor).toContainText("开头改动你好");
    await expect(editor).toContainText("Reference.md");
    const persisted = read();
    await editor.click();
    await page.keyboard.press("End");
    await page.keyboard.insertText("取消的草稿");
    await expect(editor).toContainText("取消的草稿");
    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(dialog).toBeHidden();
    await editCapture(page);
    await expect(editor).toContainText("Reference.md");
    await expect(editor).not.toContainText("取消的草稿");
    expect(read()).toBe(persisted);
    expect(persisted).not.toMatch(/nihao|quxiao/);
  } finally {
    await close();
  }
});

for (const convert of [false, true]) {
  test(`H05 ${convert ? "收件转任务" : "新建任务"}的描述可撤销重做，IME 提交后写入磁盘`, async () => {
    const { page, vault, close } = await openApp({}, withPluginChoices({ inbox: convert }));
    try {
      await engineReady(page);
      const title = convert ? "从想法创建任务" : "新建描述测试任务";
      const initial = convert ? "想法原文" : "";
      if (convert) {
        await call(page, "inbox.capture", { title, body: initial });
        await openInbox(page);
        await captureRow(page, title).click();
        await page.getByRole("button", { name: /^转为任务/ }).click();
      } else {
        await page.getByRole("button", { name: "任务", exact: true }).first().click();
        await page.getByTestId("task-new").click();
        await page.getByLabel("任务名称").fill(title);
      }
      const dialog = page.getByTestId(convert ? "convert-dialog" : "task-editor");
      const editor = convert ? dialog.getByLabel("内容", { exact: true }) : dialog.getByTestId("task-body").locator(".ProseMirror");
      const save = convert ? dialog.getByRole("button", { name: "创建任务并完成处理" }) : dialog.getByTestId("task-save");
      const tasks = path.join(vault, ".huhu/tasks/items");
      const read = () =>
        existsSync(tasks)
          ? readdirSync(tasks)
              .filter((file) => file.endsWith(".md"))
              .map((file) => readFileSync(path.join(tasks, file), "utf8"))
              .join("\n")
          : "";
      await undoRedo(page, editor, "描述改动", initial);
      await compose(page, editor, save, read);
      await save.click();
      await expect(dialog).toBeHidden();
      await expect.poll(read).toContain(initial + "描述改动你好");
      expect(read()).not.toMatch(/nihao|quxiao/);

      await page.reload();
      await engineReady(page);
      await page.getByRole("button", { name: "任务", exact: true }).first().click();
      await page.getByRole("button", { name: `打开任务 ${title}` }).click();
      await expect(page.getByTestId("task-body").locator(".ProseMirror")).toContainText(initial + "描述改动你好");
    } finally {
      await close();
    }
  });
}

test("H05 已有任务经 TaskEditor 输入、撤销、再次组合、保存与重开", async () => {
  const { page, vault, close } = await openApp();
  try {
    await engineReady(page);
    const title = "修改已有任务";
    const initial = "已有描述";
    await call(page, "tasks.create", { title, type: "human", body: initial });
    const openTask = async () => {
      await page.getByRole("button", { name: "任务", exact: true }).first().click();
      await page.getByRole("button", { name: `打开任务 ${title}` }).click();
    };
    await openTask();
    const dialog = page.getByTestId("task-detail-editor");
    const editor = dialog.getByTestId("task-body").locator(".ProseMirror");
    const save = dialog.getByTestId("detail-save");
    const folder = path.join(vault, ".huhu/tasks/items");
    const filename = readdirSync(folder).find((entry) => entry.endsWith(".md"))!;
    const read = () => readFileSync(path.join(folder, filename), "utf8");
    await expect(editor).toHaveText(initial);
    await editor.click();
    await page.keyboard.press("End");
    await page.keyboard.insertText("将被撤销");
    await expect(editor).toHaveText(initial + "将被撤销");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor).toHaveText(initial);
    await page.keyboard.press("End");
    await compose(page, editor, save, read);
    await expect(editor).toHaveText(initial + "你好");
    await save.click();
    await expect(dialog).toBeHidden();
    await expect.poll(read).toContain(initial + "你好");
    expect(read()).not.toMatch(/将被撤销|nihao|quxiao/);
    await page.reload();
    await engineReady(page);
    await openTask();
    await expect(editor).toHaveText(initial + "你好");
  } finally {
    await close();
  }
});

test("MO02 收件箱宽屏分栏只换右侧详情，窄屏推入详情、返回恢复触发行焦点，并随窗口宽度往返", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await engineReady(page);
    const titles = ["收件甲", "收件乙", "收件丙"];
    for (const title of titles) await call(page, "inbox.capture", { title, body: `${title}的正文` });
    await resizeWindow(app, 1500);
    await openInbox(page);

    const checkbox = page.getByRole("checkbox", { name: "选择收集记录 收件乙" });
    const preview = captureRow(page, "收件乙");
    const menu = page.getByRole("button", { name: "整理记录 收件乙" });
    await expect(checkbox).toBeVisible();
    const selectionBox = (await checkbox.boundingBox())!;
    const previewBox = (await preview.boundingBox())!;
    const menuBox = (await menu.boundingBox())!;
    expect(Math.min(selectionBox.width, selectionBox.height)).toBeGreaterThanOrEqual(24);
    expect(selectionBox.x + selectionBox.width).toBeLessThanOrEqual(previewBox.x);
    expect(previewBox.x + previewBox.width).toBeLessThanOrEqual(menuBox.x);

    // 宽屏：点击条目只更新右侧详情，列表节点保持，没有返回按钮
    await expect(inboxPane(page)).toHaveAttribute("data-layout", "split");
    await page.locator(".inbox-knowledge-inbox-list .hu-resource-list").evaluate((element) => ((window as unknown as { __list?: Element }).__list = element));
    await captureRow(page, "收件乙").click();
    await expect(inboxTitle(page)).toHaveText("收件乙");
    await expect(page.getByRole("button", { name: /^返回/ })).toHaveCount(0);
    expect(await page.locator(".inbox-knowledge-inbox-list .hu-resource-list").evaluate((element) => (window as unknown as { __list?: Element }).__list === element)).toBe(true);

    // Force one real container layout in the same task, before ResizeObserver can deliver the new width.
    const firstWidths = await inboxPane(page).evaluate((pane) => {
      const master = pane.querySelector(".hu-master-detail-master")!;
      const detail = pane.querySelector(".hu-master-detail-detail")!;
      pane.style.maxWidth = "390px";
      try {
        return [master.getBoundingClientRect().width, detail.getBoundingClientRect().width];
      } finally {
        pane.style.removeProperty("max-width");
      }
    });
    expect(firstWidths).toEqual([390, 390]);

    // 缩窄到 820 以下：停在已选中的详情，列表被隐藏并不可聚焦
    await resizeWindow(app, 760);
    await expect(inboxPane(page)).toHaveAttribute("data-layout", "stack");
    await expect(inboxPane(page)).toHaveAttribute("data-detail", "open");
    await expect(inboxTitle(page)).toHaveText("收件乙");
    await expect(page.locator(".hu-master-detail-master")).toHaveAttribute("inert", "");

    // 返回：恢复列表、选中项与触发行焦点
    await page.getByRole("button", { name: "返回收件箱" }).click();
    await expect(inboxPane(page)).toHaveAttribute("data-detail", "closed");
    await expect(captureRow(page, "收件乙")).toBeFocused();
    await expect(page.getByRole("tab", { name: /待处理/ })).toHaveAttribute("aria-selected", "true");

    // 键盘：Enter 推入，Esc 返回
    await page.keyboard.press("Enter");
    await expect(inboxPane(page)).toHaveAttribute("data-detail", "open");
    await expect(inboxTitle(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(inboxPane(page)).toHaveAttribute("data-detail", "closed");
    await expect(captureRow(page, "收件乙")).toBeFocused();

    // 展宽：回到双栏，选中项不丢
    await resizeWindow(app, 1500);
    await expect(inboxPane(page)).toHaveAttribute("data-layout", "split");
    await expect(inboxTitle(page)).toHaveText("收件乙");
  } finally {
    await close();
  }
});

test("MO02 收件箱状态分类：点击、方向键、横向拖动与减少动效共用同一进度，计数与列表一致", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await engineReady(page);
    const ids: string[] = [];
    for (const title of ["待办一", "待办二", "已放弃"]) ids.push((await call<{ id: string }>(page, "inbox.capture", { title, body: `${title}的正文` })).id);
    await call(page, "inbox.dismiss", { id: ids[2]! });
    await resizeWindow(app, 1500);
    await openInbox(page);

    const tabs = page.getByRole("tablist", { name: "收集状态" });
    const categories = page.getByTestId("inbox-categories");
    await expect(tabs.getByRole("tab", { name: "待处理", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(tabs.getByRole("tab", { name: "待处理", exact: true })).toContainText("2");
    await expect(page.getByTestId("capture-item")).toHaveCount(2);

    // 点击：下划线与内容轨道同时移动，结束后只剩当前分类的列表
    await tabs.getByRole("tab", { name: "已归档", exact: true }).click();
    await expect(tabs.getByRole("tab", { name: "已归档", exact: true })).toContainText("1");
    await expect(captureRow(page, "已放弃")).toBeVisible();
    await expect(page.getByTestId("capture-item")).toHaveCount(1);
    await expect(categories.getByRole("tabpanel", { includeHidden: true })).toHaveCount(1);

    // 方向键：选择跟随焦点
    await page.getByRole("tab", { name: /已归档/ }).focus();
    await page.keyboard.press("Home");
    await expect(page.getByRole("tab", { name: /待处理/ })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: /已整理/ })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: /已归档/ })).toHaveAttribute("aria-selected", "true");

    // 横向拖动分类栏：吸附到最近的分类，拖动后的点击不会误选
    await page.getByRole("tab", { name: /待处理/ }).click();
    await expect(categories.getByRole("tabpanel", { includeHidden: true })).toHaveCount(1);
    await expect(categories.getByRole("tabpanel")).toHaveAttribute("data-value", "pending");
    const bar = (await tabs.boundingBox())!;
    const y = bar.y + bar.height / 2;
    await page.mouse.move(bar.x + bar.width * 0.2, y);
    await page.mouse.down();
    await page.mouse.move(bar.x + bar.width * 0.5, y, { steps: 6 });
    await page.mouse.move(bar.x + bar.width * 0.55, y, { steps: 2 });
    await page.mouse.up();
    await expect(page.getByRole("tab", { name: /已整理/ })).toHaveAttribute("aria-selected", "true");
    await expect(categories.getByRole("tabpanel", { includeHidden: true })).toHaveCount(1);

    // 减少动效：直接切到终态，没有进行中的动画
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByRole("tab", { name: /待处理/ }).click();
    await expect(page.getByRole("tab", { name: /待处理/ })).toHaveAttribute("aria-selected", "true");
    const activeAnimations = await categories.evaluate((element) =>
      element.getAnimations({ subtree: true }).map((animation) => ({
        target: animation.effect instanceof KeyframeEffect ? animation.effect.target?.className : null,
        properties: animation.effect instanceof KeyframeEffect ? animation.effect.getKeyframes() : [],
        preference: matchMedia("(prefers-reduced-motion: reduce)").matches,
      })),
    );
    expect(activeAnimations).toEqual([]);
  } finally {
    await close();
  }
});

const quickDialog = (page: Page) => page.getByTestId("quick-capture-dialog");

for (const [layout, width] of [
  ["宽屏", 1500],
  ["窄屏", 760],
] as const) {
  test(`MO03 收件箱新建弹窗（${layout}）：居中、焦点在标题，关闭保留草稿，空内容报错，写入后草稿清空`, async () => {
    const { app, page, close } = await openApp({}, withPluginChoices({ inbox: true }));
    try {
      await engineReady(page);
      await call(page, "inbox.capture", { title: "已有一条", body: "正文" });
      await resizeWindow(app, width);
      if (layout === "窄屏") await openModuleFromDrawer(page, "收件箱");
      else await openInbox(page);
      await expect(inboxPane(page)).toHaveAttribute("data-layout", layout === "窄屏" ? "stack" : "split");
      const opener = page.getByRole("button", { name: "展开完整编辑" });
      const title = quickDialog(page).getByRole("textbox", { name: "标题" });
      const tab = page.getByRole("tablist", { name: "收集状态" }).getByRole("tab", { name: "待处理", exact: true });

      await opener.click();
      await expect(quickDialog(page)).toBeVisible();
      await expect(title).toBeFocused();
      const box = (await quickDialog(page).boundingBox())!;
      const view = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
      expect(Math.abs(box.x + box.width / 2 - view.width / 2)).toBeLessThan(2);

      // 空白记录提示并回到标题，不写入
      await quickDialog(page).getByRole("button", { name: "收进收件箱" }).click();
      await expect(quickDialog(page)).toContainText("请输入标题或内容");
      await expect(title).toBeFocused();
      await expect(tab).toContainText("1");

      // Esc、关闭按钮、遮罩都只收起弹窗，草稿在重新打开时恢复，焦点回到触发按钮
      await title.fill("半截想法");
      await page.keyboard.press("Escape");
      await expect(quickDialog(page)).toBeHidden();
      await expect(opener).toBeFocused();
      await opener.click();
      await expect(title).toHaveValue("半截想法");
      await quickDialog(page).getByRole("button", { name: "关闭（保留草稿）" }).click();
      await expect(quickDialog(page)).toBeHidden();
      await opener.click();
      await expect(title).toHaveValue("半截想法");
      await page.mouse.click(4, 4);
      await expect(quickDialog(page)).toBeHidden();
      await opener.click();
      await expect(title).toHaveValue("半截想法");

      // 保存成功：多一条记录，计数更新，草稿清空
      await quickDialog(page).getByRole("button", { name: "收进收件箱" }).click();
      await expect(quickDialog(page)).toBeHidden();
      await expect(tab).toContainText("2");
      await expect(captureRow(page, "半截想法")).toHaveCount(1);
      await opener.click();
      await expect(title).toHaveValue("");
    } finally {
      await close();
    }
  });
}

test("MO03 收件箱筛选弹窗：应用才生效，取消与 Esc 丢弃，无匹配时显示空状态并保留筛选入口", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await engineReady(page);
    await call(page, "inbox.capture", { title: "来自快捷", source: "quick" });
    await call(page, "inbox.capture", { title: "来自终端", source: "homecli" });
    await resizeWindow(app, 1500);
    await openInbox(page);
    const filterDialog = page.getByTestId("inbox-filter-dialog");
    const source = filterDialog.getByLabel("来源", { exact: true });
    const tab = page.getByRole("tablist", { name: "收集状态" }).getByRole("tab", { name: "待处理", exact: true });
    await expect(page.getByTestId("capture-item")).toHaveCount(2);

    await page.getByRole("button", { name: "筛选", exact: true }).click();
    await expect(source).toBeFocused();
    await source.selectOption("homecli");
    await filterDialog.getByRole("button", { name: "取消" }).click();
    await expect(filterDialog).toBeHidden();
    await expect(page.getByTestId("capture-item")).toHaveCount(2);

    await page.getByRole("button", { name: "筛选", exact: true }).click();
    await source.selectOption("homecli");
    await page.keyboard.press("Escape");
    await expect(filterDialog).toBeHidden();
    await expect(page.getByTestId("capture-item")).toHaveCount(2);

    await page.getByRole("button", { name: "筛选", exact: true }).click();
    await source.selectOption("homecli");
    await filterDialog.getByRole("button", { name: "应用筛选" }).click();
    await expect(page.getByTestId("capture-item")).toHaveCount(1);
    await expect(captureRow(page, "来自终端")).toBeVisible();
    await expect(tab).toContainText("1");

    // 已整理分类下没有 homecli 记录：空状态，筛选入口仍在，可以清除
    await page.getByRole("tab", { name: /已整理/ }).click();
    const category = page.getByTestId("inbox-categories").getByRole("tabpanel");
    await expect(category.getByRole("heading", { name: "没有匹配的内容", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "筛选", exact: true })).toBeVisible();
    await page.getByRole("button", { name: /清除来源筛选/ }).click();
    await page.getByRole("tab", { name: /待处理/ }).click();
    await expect(page.getByTestId("capture-item")).toHaveCount(2);
  } finally {
    await close();
  }
});

test("MO03 收件箱行的 … 入口在键盘上可达，Enter 展开并把焦点交给删除按钮，Esc 不触发删除", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await engineReady(page);
    await call(page, "inbox.capture", { title: "键盘可达", body: "正文" });
    await resizeWindow(app, 1500);
    await openInbox(page);
    const more = page.getByRole("button", { name: "键盘可达的操作", exact: true });
    await expect(more).toBeVisible();
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await more.focus();
    await page.keyboard.press("Enter");
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("button", { name: "删除 键盘可达", exact: true })).toBeFocused();
    // 展开只是露出按钮，不会自己删除
    expect(await call<unknown[]>(page, "inbox.list", { status: "pending" })).toHaveLength(1);
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("inbox-delete-dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("inbox-delete-dialog")).toBeHidden();
    expect(await call<unknown[]>(page, "inbox.list", { status: "pending" })).toHaveLength(1);
  } finally {
    await close();
  }
});
