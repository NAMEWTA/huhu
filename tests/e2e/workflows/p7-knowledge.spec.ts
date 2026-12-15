import { expect, test as base, type Locator, type Page } from "@playwright/test";
import { constants, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { TaskDto, TaskFolderTree, TaskFolderWriteResult } from "../../../packages/contracts/src/index.js";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { dailyNotePath, todayInZone } from "../../../plugins/notes/src/shared/daily.js";
import { wikiModel } from "../../../plugins/notes/test/fixtures/wiki-model.js";
import { screen } from "../helpers/a09/screens.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { buildPdf } from "../helpers/pdf.js";
import { treeFolder, treeItem, treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const output = process.env["HUHU_P7_DIR"];
const zone = "Asia/Taipei";
type Desktop = Awaited<ReturnType<typeof openApp>>;
const test = base.extend<{ desktop: Desktop }>({
  desktop: async ({ browserName: _browserName }, use) => {
    if (!output) throw new Error("P7 需要全新的 HUHU_P7_DIR");
    const desktop = await openApp({}, withPluginChoices({ notes: true, tasks: true, inbox: true }, seedFiles));
    const { page, app } = desktop;
    try {
      await engineReady(page);
      const win = await app.browserWindow(page);
      await win.evaluate((window) => window.setContentSize(1440, 900));
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await call(page, "settings.update", { patch: { appearance: { theme: "claude", mode: "light", density: "default", fontSize: 14 }, dateTime: { zone } } });
      await page.reload();
      await engineReady(page);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "claude");
      await expect(page.getByTestId("home-dashboard")).toBeVisible();
      await use(desktop);
    } finally {
      await desktop.close();
    }
  },
});

test.skip(process.env["HUHU_P7_CAPTURE"] !== "1", "仅在 P7 取证批次运行");
test.describe.configure({ retries: 0, timeout: 120_000 });
test.use({ trace: "off", screenshot: "off", video: "off" });

const button = (root: Locator | Page, name: string) => root.getByRole("button", { name, exact: true });
const enter = (page: Page, name: string) => button(page.getByRole("navigation", { name: "功能图标栏" }), name).click();
const visible = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true });
const text = (vault: string, file: string) => readFileSync(path.join(vault, file), "utf8");

async function capture(page: Page, id: string, subject: Locator, state: object = {}) {
  await test.step(id, async () => {
    if (!output) throw new Error("缺少 HUHU_P7_DIR");
    await expect(subject).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    // Read the final position of short transitions before screen() disables animations.
    await page.evaluate(async () => {
      const transitions = document.getAnimations().filter((animation) => {
        const timing = animation.effect?.getComputedTiming();
        return animation.playState === "running" && timing && Number(timing.endTime) <= 600;
      });
      await Promise.allSettled(transitions.map((animation) => animation.finished));
    });
    await subject.scrollIntoViewIfNeeded();
    await expect(subject).toBeInViewport();
    const anchor = await subject.boundingBox();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    // Playwright's CSS locator includes the file tree's open shadow root.
    const bounds = await page.locator("button, a, input, textarea, select, [contenteditable=true], [role=button], [role=tab], [role=menuitem], [role=checkbox], [data-item-path], [data-testid=archive-row]").evaluateAll((nodes) =>
      nodes.flatMap((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !width || !height || x >= innerWidth || y >= innerHeight || x + width <= 0 || y + height <= 0) return [];
        const row = el.closest("[data-task-id], [data-record-id], [data-folder-id]");
        return [
          {
            tag: el.tagName,
            role: el.getAttribute("role"),
            testId: el.getAttribute("data-testid"),
            name: el.getAttribute("aria-label") ?? el.getAttribute("title") ?? el.getAttribute("data-item-path") ?? el.textContent?.trim().slice(0, 80),
            objectId: row?.getAttribute("data-task-id") ?? row?.getAttribute("data-record-id") ?? row?.getAttribute("data-folder-id"),
            focused: el.matches(":focus"),
            selected: el.getAttribute("aria-selected") ?? el.getAttribute("aria-current"),
            font: getComputedStyle(el).fontSize,
            x,
            y,
            width,
            height,
          },
        ];
      }),
    );
    const meta = await screen(page, id + ".png");
    const file = path.join(output, id + ".png");
    await mkdir(output, { recursive: true });
    await copyFile(meta.file, file, constants.COPYFILE_EXCL);
    await writeFile(path.join(output, id + ".json"), JSON.stringify({ ...meta, file, id, host: "Electron", anchor, scrollWidth, bounds, state }, null, 2), { flag: "wx" });
    expect.soft(meta, id).toMatchObject({ width: 1440, height: 900, dpr: 1, theme: "claude", mode: "light", density: "default", fontSetting: "14px" });
    expect.soft(scrollWidth, id).toBeLessThanOrEqual(meta.width);
    expect.soft(bounds.length, id).toBeGreaterThan(0);
    expect.soft(anchor, id).not.toBeNull();
  });
}

const book = "读书与写作/旅行书单.md";
const books = "沿着地图，去读一座城。\n\n## 在路上\n- 《看不见的城市》 · 伊塔洛·卡尔维诺\n- 《行走的哲学》 · 弗雷德里克·格鲁\n- 《悠游度过一天》 · 亨利·梭罗\n\n## 随手记\n把途中遇见的地名，贴回自己的地图。";
const harbor = "项目/沿海步道调研.md";
const route = "沿海步道路线图\n北入口 · 灯塔 · 旧码头\n全程 1.6 公里。请留意潮汐。";
const points = { name: "旧码头", order: 2, distance: "1.6 km" };
function seedFiles(vault: string) {
  const put = (rel: string, data: string | Buffer) => {
    const file = path.join(vault, rel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, data, { flag: "wx" });
  };
  put(book, "---\ntags: [阅读]\n---\n" + books);
  put(harbor, "从车站到海边，第一次来的人会在哪里停下脚步？\n\n## 走访路线\n沿着旧铁道走到观景台。留意光线变化、路口的指引和视线被遮挡的地方。\n\n## 下次走访\n- 北入口的坡道\n- 旧码头照明\n- 海风与行人的动线");
  put("项目/采访提纲.md", "第一眼最先看到的标志在哪里？");
  put("项目/港口旧照片.md", "---\ntags: [影像]\n---\n对照现在的海岸线。");
  put("工作日志/本周回顾.md", "码头的标志已经换好。下周先确认改线时间，再把最新的分段图发给同事。\n\n## 待跟进\n- 补充北入口的导向照片\n- 和林可核对第二版图例\n- 更新走访路线");
  put(dailyNotePath(todayInZone(new Date(), zone)), "上次的采访已经整理完毕。");
  put("参考资料/地图符号与印刷规格.md", "---\ntags: [印刷]\n---\nA3 横版，四周出血 3 mm。核对图例的最小字号和颜色。\n\n## 导出\n印刷文件使用 CMYK 格式。");
  put("参考资料/海岸线观察手册 · 第二版校样及逐页勘误记录.md", "第 12 页地名统一使用「渔人码头」。第 19 页调整图片注释。");
  put("参考资料/展架尺寸.md", "常规宽度 60 厘米。");
  put("参考资料/点位.json", JSON.stringify(points, null, 2));
  put("参考资料/路线图校样.pdf", buildPdf([route], 0, "STSong-Light"));
}

async function notes(page: Page) {
  for (const file of [book, harbor]) await call(page, "notes.setFavorite", { path: file, favorite: true });
  await enter(page, "知识库");
  await expect(treeFolder(page, "读书与写作")).toBeVisible();
  await treeSettled(page);
}

async function expand(page: Page, folder: string, filename: string) {
  const file = treeItem(page, filename);
  if (!(await file.isVisible())) await treeFolder(page, folder).press("ArrowRight");
  await expect(file).toBeVisible();
  return file;
}

test("P7 U04 资料、文件分类和星标返回", async ({ desktop: { page } }) => {
  await notes(page);
  const tabs = page.getByRole("tablist", { name: "文件分类" });
  const tab = async (name: string) => {
    const item = tabs.getByRole("tab", { name, exact: true });
    await item.click();
    await expect(item).toHaveAttribute("aria-selected", "true");
  };
  await capture(page, "notes", page.getByTestId("notes-resource-tree"));
  await tab("星标");
  const favorite = page.getByTestId("note-item").filter({ hasText: "旅行书单" });
  await expect(favorite).toHaveAttribute("title", book);
  await capture(page, "notes-favorites", favorite, { path: book });
  await tab("日记");
  await capture(page, "notes-daily", page.getByTestId("note-item").filter({ hasText: "每日笔记" }));
  await tab("标签");
  const tag = button(page.locator(".notes-tag-cloud"), "阅读");
  await capture(page, "notes-tags", tag);
  await tag.click();
  await expect(favorite).toBeVisible();
  await tab("文件");
  await treeSettled(page);
  const file = await expand(page, "读书与写作", "旅行书单.md");
  await capture(page, "notes-all", file, { path: book });
  await file.click({ button: "right" });
  const rename = page.getByRole("menuitem", { name: "重命名", exact: true });
  await capture(page, "notes-context", rename, { path: book });
  await page.keyboard.press("Escape");
  await expect(rename).toBeHidden();
  await expect(file).toBeVisible();
});

test("P7 U04 旅行书单编辑、阅读、源码与写回", async ({ desktop: { page, vault } }) => {
  await notes(page);
  await (await expand(page, "读书与写作", "旅行书单.md")).click();
  const editor = page.getByTestId("markdown-editor");
  const prose = editor.locator(".ProseMirror").first();
  const mode = (name: string) => page.getByTestId("note-toolbar").getByRole("tab", { name, exact: true }).click();
  await expect(prose).toContainText("看不见的城市");
  await capture(page, "notes-editor", prose, { path: book });
  await mode("阅读");
  const reading = page.getByTestId("notes-reading-pane");
  await expect(reading).toContainText("把途中遇见的地名");
  await capture(page, "notes-read", reading, { path: book });
  await mode("源码");
  const source = editor.locator(".cm-content");
  await expect(source).toContainText("## 在路上");
  await capture(page, "notes-source", source, { path: book });
  await mode("实时预览");
  await prose.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("补记旧码头");
  await page.keyboard.press("Control+s");
  await expect.poll(() => text(vault, book)).toContain("补记旧码头");
  await mode("阅读");
  await expect(reading).toContainText("补记旧码头");
});

test("P7 U04 新建笔记、文件夹和模板的取消与落盘", async ({ desktop: { page, vault } }) => {
  const quick = page.getByTestId("home-quick");
  await quick.click();
  await page.getByRole("menuitem", { name: "新建笔记" }).click();
  const dialog = page.getByTestId("new-note-dialog");
  await capture(page, "notes-new", dialog.getByLabel("文件名"), { entry: "工作台快捷操作" });
  await dialog.getByLabel("文件名").fill("走访会议记录");
  await page.keyboard.press("Escape");
  await expect(quick).toBeFocused();
  expect(existsSync(path.join(vault, "走访会议记录.md"))).toBe(false);
  await quick.click();
  await page.getByRole("menuitem", { name: "新建笔记" }).click();
  await dialog.getByLabel("文件名").fill("走访会议记录");
  await dialog.getByLabel("正文").fill("对齐图例和入口标注。");
  await dialog.getByTestId("new-note-submit").click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => text(vault, "走访会议记录.md")).toContain("对齐图例和入口标注。");
  await notes(page);
  const side = page.locator("aside.notes-note-list");
  await button(side, "新建文件夹").click();
  const folder = page.getByRole("dialog", { name: "新建文件夹" });
  await capture(page, "notes-new-folder", folder);
  await folder.getByRole("textbox").fill("周末走访");
  await folder.getByTestId("name-dialog-submit").click();
  await expect(folder).toBeHidden();
  await expect(treeFolder(page, "周末走访")).toBeVisible();
  const folders = await call<string[]>(page, "notes.folders", {});
  const createdFolders = folders.filter((name) => path.basename(name) === "周末走访");
  expect(createdFolders).toHaveLength(1);
  expect(existsSync(path.join(vault, createdFolders[0]!))).toBe(true);
  await button(side, "从模板新建").click();
  const template = dialog.getByLabel("内容模板");
  await capture(page, "notes-template", template);
  await template.selectOption("meeting");
  await dialog.getByLabel("文件名").fill("印刷会议");
  await dialog.getByTestId("new-note-submit").click();
  await expect(dialog).toBeHidden();
  const created = async () => (await call<{ path: string }[]>(page, "notes.list", {})).filter((row) => row.path.endsWith("印刷会议.md"));
  await expect.poll(created).toHaveLength(1);
  const body = text(vault, (await created())[0]!.path);
  expect(body).toContain("## 参会者");
  await expect(page.getByTestId("markdown-editor")).toContainText("参会者");
  // The explorer creates immediately, while Home opens the named creation dialog.
  await button(side, "新建笔记").click();
  const untitled = async () => (await call<{ path: string }[]>(page, "notes.list", {})).filter((row) => path.basename(row.path) === "无标题.md");
  await expect.poll(untitled).toHaveLength(1);
  expect(existsSync(path.join(vault, (await untitled())[0]!.path))).toBe(true);
});

test("P7 U04 文本、PDF 校样和查找返回", async ({ desktop: { page, vault } }) => {
  await notes(page);
  const json = await expand(page, "参考资料", "点位.json");
  await json.click();
  await expect(page.getByTestId("file-diagnostic")).toContainText("JSON 语法正确");
  const code = visible(page, "file-format-json");
  await capture(page, "notes-json", code, { path: "参考资料/点位.json" });
  expect(JSON.parse(text(vault, "参考资料/点位.json"))).toEqual(points);
  await treeItem(page, "路线图校样.pdf").click();
  const viewer = page.getByTestId("pdf-view");
  await expect(viewer.locator(".textLayer").first()).toContainText("旧码头", { timeout: 30_000 });
  await capture(page, "notes-pdf", viewer, { path: "参考资料/路线图校样.pdf" });
  await viewer.focus();
  await page.keyboard.press("Control+f");
  const find = page.getByTestId("pdf-find-input");
  await expect(find).toBeFocused();
  await find.fill("旧码头");
  await expect(page.getByTestId("pdf-find-count")).toContainText("1 / 1", { timeout: 15_000 });
  await capture(page, "notes-pdf-find", find);
  await find.press("Escape");
  await expect(find).toBeHidden();
  await json.click();
  await expect(page.getByTestId("file-diagnostic")).toContainText("JSON 语法正确");
});

test("P7 U04 真实知识编译与记忆回读", async ({ desktop: { page } }) => {
  const provider = await wikiModel();
  try {
    const { path: rel } = await call<{ path: string }>(page, "notes.create", { name: "铜湾", body: "铜湾目前开放。" });
    const source = await call<KnowledgeCapabilityOutput<"knowledge.sources.configure">>(
      page,
      "knowledge.sources.configure",
      {
        registration: { kind: "vault", path: rel },
        expectedRevision: "r0",
        permissions: { model: true, wiki: true, recall: true, evidence: true },
      },
      "p7-wiki-source",
    );
    await call(page, "knowledge.model.configure", { endpoint: provider.endpoint, model: "wiki-fixture", enabled: true, expectedRevision: null });
    const statement = "沿海步道调研先核对北入口的坡道和旧码头照明。";
    const memory = await call<KnowledgeCapabilityOutput<"memory.remember">>(page, "memory.remember", { statement, type: "decision", scope: {} });
    await enter(page, "知识库");
    const tabs = page.getByRole("tablist", { name: "知识库视图" });
    await tabs.getByRole("tab", { name: /^记忆/ }).click();
    const row = page.getByTestId("knowledge-memory").getByRole("row").filter({ hasText: statement });
    await capture(page, "notes-memory", row, { ref: memory.ref });
    expect(await call(page, "knowledge.read", { ref: memory.ref })).toMatchObject({ content: statement });
    await tabs.getByRole("tab", { name: /^Wiki/ }).click();
    const wiki = page.getByRole("tabpanel", { name: "Wiki", exact: true });
    await button(wiki, "立即更新").click();
    await expect.poll(async () => (await call<KnowledgeCapabilityOutput<"wiki.status">>(page, "wiki.status", {})).latestAttempt?.state, { timeout: 48_000 }).toBe("success");
    const wikiDirectory = wiki.getByRole("navigation", { name: "Wiki 目录" });
    await button(wikiDirectory, "总览").click();
    await expect(wiki.getByRole("heading", { name: "Wiki 首页" })).toBeVisible();
    await capture(page, "notes-wiki", button(wikiDirectory, "铜湾"), { sourceId: source.sourceId, provider: "wiki-fixture" });
    await button(wikiDirectory, "铜湾").click();
    const article = wiki.getByRole("article", { name: "铜湾", exact: true });
    await expect(article).toContainText("Current picture");
    await article
      .getByRole("button", { name: /打开来源 1/ })
      .first()
      .click();
    const citation = page.getByRole("dialog", { name: "引用来源" });
    await expect(citation).toContainText("铜湾目前开放。");
    await button(citation, "关闭来源").click();
    await expect(citation).toBeHidden();
    await tabs.getByRole("tab", { name: /^全部资料/ }).click();
    await expect(treeItem(page, "铜湾.md")).toBeVisible();
  } finally {
    await provider.close();
  }
});

const directory = ".huhu/notes/archives/通讯录/";
const person = directory + "张三/";
const contact = { 电子邮箱: "zhang@example.test", 负责事项: "印刷与校对", 下次见面: "2026-12-18" };
const memo = "印刷校对，周五在工作室碰面。请带上第二版地图。";

async function contacts(page: Page) {
  await call(page, "archives.types.save", { name: "资料", fields: [] });
  await call(page, "archives.types.save", {
    name: "通讯录",
    fields: [
      { name: "电子邮箱", type: "text" },
      { name: "负责事项", type: "text" },
      { name: "下次见面", type: "date" },
    ],
  });
  await call(page, "archives.create", { type: directory, name: "林可", body: "核对展架净宽。", fields: { 负责事项: "展览布置" } });
}

const archiveFile = (page: Page, name: string) => page.getByTestId("archive-file").filter({ hasText: name });

async function addFile(page: Page, kind: "folder" | "note" | "file", name: string, body?: string) {
  await page.getByTestId("archive-new-" + kind).click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel(kind === "note" ? "笔记名称" : "名称", { exact: true }).fill(name);
  if (body) await modal.getByLabel("文件内容").fill(body);
  await modal.getByTestId("archive-" + kind + "-save").click();
}

test("P7 U04 档案分类、通讯录、张三字段和文件", async ({ desktop: { page, vault } }) => {
  await contacts(page);
  await call(page, "archives.create", { type: directory, name: "张三", body: memo, fields: contact });
  await notes(page);
  await page.getByTestId("notes-open-archives").click();
  const card = page.getByTestId("archives-home").getByTestId("archive-category-card").filter({ hasText: "通讯录" });
  await capture(page, "notes-archives", card);
  await card.click();
  const list = page.getByTestId("archive-category-view");
  await expect(list).toContainText("林可");
  const row = list.getByTestId("archive-row").filter({ hasText: "张三" });
  await capture(page, "notes-directory", row, { path: directory });
  await row.click();
  const view = page.getByTestId("archive-view");
  await expect(view.getByTestId("archive-body")).toContainText(memo);
  await addFile(page, "folder", "校样");
  await expect(archiveFile(page, "校样")).toBeVisible();
  await addFile(page, "file", "送印清单.txt", "第二版地图\n入口折页");
  await expect(archiveFile(page, "送印清单.txt")).toBeVisible();
  await addFile(page, "note", "校对纪要", "对齐图例和入口标注。");
  await expect(page.getByTestId("markdown-editor")).toContainText("对齐图例和入口标注。");
  await page.getByTestId("archive-breadcrumb").click();
  await expect(archiveFile(page, "校对纪要.md")).toBeVisible();
  const fields = view.getByTestId("archive-fields");
  await expect(fields.getByLabel("负责事项")).toHaveValue(contact.负责事项);
  await capture(page, "notes-person", fields, { path: person });
  expect(text(vault, person + "送印清单.txt")).toBe("第二版地图\n入口折页");
  expect(text(vault, person + "校对纪要.md")).toContain("对齐图例和入口标注。");
  expect(await call(page, "archives.read", { path: person })).toMatchObject({ fields: contact });
});

const titles = [
  "补充北入口到旧码头沿途的无障碍设施位置与夜间照明记录",
  "把采访录音整理成文字稿",
  "确认周末沿海步道的集合点",
  "校对第二版路线图",
  "取回冲洗好的照片",
  "读完《看不见的城市》",
  "整理上周的收据",
  "整理照片和底片编号",
  "寄出工作坊邀请函",
] as const;
const active = (page: Page) => page.locator('.tasks-views > [data-layer="active"]');
const taskRow = (page: Page, id: string) =>
  active(page)
    .locator('[data-testid="task-row"][data-task-id="' + id + '"]')
    .filter({ visible: true });
const taskRead = (page: Page, id: string) => call<TaskDto>(page, "tasks.read", { id });
const taskFolder = async (page: Page, name: string, parentId: string | null = null) => (await call<TaskFolderWriteResult>(page, "tasks.folders.create", { parentId, name })).folder.id;

async function tasks(page: Page) {
  const project = await taskFolder(page, "山海计划");
  const survey = await taskFolder(page, "步道调研", project);
  const print = await taskFolder(page, "手册编排", project);
  const daily = await taskFolder(page, "日常");
  const reading = await taskFolder(page, "读书与写作");
  const folders = [survey, print, survey, print, daily, reading, null, survey, project];
  const tags = ["走访", "编辑", "走访", "校对", "日常", "阅读", "财务", "影像", "日常"];
  const offsets = [-1, 0, 0, 1, 2, 5, 6, 8, -2];
  const day = Date.parse(todayInZone(new Date(), zone) + "T00:00:00Z");
  const rows: TaskDto[] = [];
  for (const [index, title] of titles.entries()) {
    rows.push(
      await call<TaskDto>(page, "tasks.create", {
        title,
        ...(folders[index] && { folderId: folders[index] }),
        tags: [tags[index]],
        order: index + 1,
        due: new Date(day + offsets[index]! * 86400000).toISOString().slice(0, 10),
        ...(index === 0 && { body: "沿无障碍坡道步行一次，标出可供休息的位置。记得带上照度计。" }),
      }),
    );
  }
  const before = await taskRead(page, rows[1]!.id);
  await call(page, "tasks.dependencies.add", { beforeId: before.id, afterId: rows[3]!.id, expectedGraphVersion: before.graphVersion });
  const finished = await taskRead(page, rows[8]!.id);
  await call(page, "tasks.setStatus", { id: finished.id, expectedVersion: finished.version, status: "completed" });
  const first = await taskRead(page, rows[0]!.id);
  await enter(page, "任务");
  await expect(page.getByTestId("task-nav-next")).toHaveAttribute("aria-current", "page");
  await expect(taskRow(page, rows[0]!.id)).toContainText(titles[0]);
  return { project, rows, first, finished };
}

test("P7 U05 接下来、筛选、详情、撤销、已完成和日历", async ({ desktop: { page } }) => {
  const { first, finished, rows } = await tasks(page);
  const row = taskRow(page, first.id);
  const count = page.getByTestId("task-nav-next").locator(".tasks-count");
  const open = row.getByTestId("task-open");
  await capture(page, "tasks", open, { ids: rows.map((task) => task.id) });
  await active(page).getByTestId("task-filter-open").click();
  const filter = page.getByTestId("task-filter-dialog");
  await capture(page, "tasks-filter", filter);
  await filter.getByRole("checkbox", { name: "山海计划", exact: true }).check();
  await filter.getByTestId("task-filter-apply").click();
  await expect(row).toBeVisible();
  await expect(taskRow(page, rows[4]!.id)).toBeHidden();
  await active(page).getByTestId("task-filter-open").click();
  await button(filter, "清除筛选").click();
  await expect(filter).toBeHidden();
  await expect(taskRow(page, rows[4]!.id)).toBeVisible();
  await open.focus();
  await expect(open).toBeFocused();
  await page.keyboard.press("Enter");
  const detail = page.getByTestId("task-detail");
  await expect(detail).toHaveAttribute("data-detail-task-id", first.id);
  await expect(detail.getByTestId("detail-title")).toHaveText(first.title);
  await capture(page, "tasks-detail", detail, { id: first.id, version: first.version });
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  const before = Number(await count.innerText());
  await row.getByTestId("task-status").click();
  const undo = page.locator('[data-sonner-toast][data-removed="false"]').filter({ hasText: "5 秒内可撤销" });
  await expect(count).toHaveText(String(before - 1));
  await capture(page, "tasks-undo", button(undo, "撤销"), { id: first.id, before });
  await button(undo, "撤销").click();
  await expect(count).toHaveText(String(before));
  await expect.poll(() => taskRead(page, first.id)).toMatchObject({ status: "open", version: first.version });
  await page.getByTestId("task-nav-completed").click();
  const done = taskRow(page, finished.id);
  await expect(done).toContainText(finished.title);
  await capture(page, "tasks-completed", done, { id: finished.id });
  expect(await taskRead(page, finished.id)).toMatchObject({ status: "completed" });
  await page.getByTestId("task-nav-calendar").click();
  const calendar = active(page).getByTestId("task-calendar");
  await capture(page, "tasks-calendar", calendar);
  await page.getByTestId("task-nav-next").click();
  await expect(open).toBeVisible();
});

test("P7 U05 分类新建、任务表单与录入位置", async ({ desktop: { page } }) => {
  const { project } = await tasks(page);
  await page.getByTestId("task-folder-new").click();
  const folder = page.getByRole("dialog", { name: "新建分类" });
  await capture(page, "tasks-folder-new", folder);
  await folder.getByLabel("分类名称").fill("补访");
  await button(folder, "创建分类").click();
  await expect(folder).toBeHidden();
  const saved = (await call<TaskFolderTree>(page, "tasks.folders.list", {})).folders.filter((item) => item.name === "补访");
  expect(saved).toHaveLength(1);
  await page.getByTestId("task-nav-next").click();
  const add = active(page).getByTestId("task-new");
  await add.click();
  const form = page.getByTestId("task-editor");
  await capture(page, "tasks-create", form.getByRole("textbox", { name: "任务名称" }));
  await page.keyboard.press("Escape");
  await expect(form).toBeHidden();
  await expect(add).toBeFocused();
  const target = active(page).getByTestId("task-quick-target");
  await target.click();
  const popup = page.getByTestId("task-target-popover");
  await capture(page, "tasks-target", popup, { folderId: project });
  await popup.getByRole("combobox").selectOption(project);
  await expect(target).toBeFocused();
  const quick = active(page).getByTestId("task-quick-title");
  const title = "核对北入口到旧码头的路线图";
  await quick.fill(title);
  await quick.press("Enter");
  await expect(quick).toHaveValue("");
  const matches = async () => (await call<TaskDto[]>(page, "tasks.list", { category: "all" })).filter((task) => task.title === title);
  await expect.poll(matches).toHaveLength(1);
  expect((await matches())[0]).toMatchObject({ folderId: project, status: "open" });
});

test("P7 U05 山海计划、分类菜单、依赖图、空搜索与收起导航", async ({ desktop: { page } }) => {
  const { project, rows } = await tasks(page);
  const view = active(page);
  const link = page
    .getByTestId("task-nav")
    .locator('[data-folder-id="' + project + '"]')
    .getByTestId("task-folder-link");
  await link.click();
  await expect(link).toHaveAttribute("aria-current", "page");
  await expect(taskRow(page, rows[0]!.id)).toBeVisible();
  await capture(page, "tasks-folder", link, { folderId: project });
  await view.getByTestId("task-folder-menu-open").click();
  const menu = page.getByTestId("task-folder-menu");
  await capture(page, "tasks-folder-menu", menu, { folderId: project });
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  const change = view.getByTestId("task-folder-view");
  await change.getByRole("tab", { name: "关系图" }).click();
  const graph = view.locator('.tasks-folder-views > [data-layer="active"]').getByTestId("task-graph");
  const after = rows[3]!;
  const before = rows[1]!;
  const node = (id: string) => graph.locator('[data-testid="graph-node"][data-task-id="' + id + '"]');
  await expect(node(before.id)).toBeVisible();
  await expect(node(after.id)).toBeVisible();
  expect((await taskRead(page, after.id)).prerequisiteIds).toContain(before.id);
  await capture(page, "tasks-graph", graph, { folderId: project, edge: [before.id, after.id] });
  await change.getByRole("tab", { name: "列表" }).click();
  await expect(taskRow(page, after.id)).toContainText(after.title);
  await page.getByTestId("task-nav-next").click();
  const search = page.getByTestId("task-search");
  await search.fill("未找到的任务名称");
  await capture(page, "tasks-empty", view.getByTestId("task-empty"));
  await search.fill("");
  await expect(taskRow(page, rows[0]!.id)).toBeVisible();
  const toggle = view.getByTestId("task-nav-toggle");
  await toggle.click();
  await expect(page.getByTestId("task-workspace")).toHaveAttribute("data-sidebar", "closed");
  await capture(page, "tasks-collapse", toggle);
  await toggle.click();
  await expect(page.getByTestId("task-workspace")).toHaveAttribute("data-sidebar", "open");
  await expect(page.getByTestId("task-nav-next")).toHaveAttribute("aria-current", "page");
});

type RecordInfo = {
  id: string;
  version: string;
  title: string;
  body: string;
  status: string;
  result: { kind: string; id: string } | null;
};
const records = (page: Page) => call<RecordInfo[]>(page, "inbox.list", {});
const byId = async (page: Page, id: string) => (await records(page)).find((record) => record.id === id);
const pane = (page: Page) => page.getByTestId("inbox-pane");
const row = (page: Page, id: string) =>
  pane(page)
    .getByRole("tabpanel")
    .locator('[data-record-id="' + id + '"]')
    .getByTestId("capture-item");
const detail = (page: Page, id: string) => pane(page).locator('[data-layer="active"] article[data-detail-capture-id="' + id + '"]');
const queue = (page: Page, name: string) => pane(page).getByRole("tab", { name, exact: true });
const stand = "周五之前确认展架尺寸";
const reminder = "请林可确认展架净宽，给左右各留 5 cm。";

async function inbox(page: Page, quick = false) {
  const put = (title: string, body: string, source: string) => call<RecordInfo>(page, "inbox.capture", { title, body, source });
  const archived = await put("上次展览的入场券", "收在透明袋里。", "import");
  await call(page, "inbox.dismiss", { id: archived.id, expectedVersion: archived.version });
  const processed = await put("把集合地点写进通知", "周末集合点在旧车站。", "import");
  await call(page, "inbox.convert", {
    id: processed.id,
    expectedVersion: processed.version,
    target: "note",
    fields: { name: processed.title, body: processed.body },
  });
  await put("拍一张北入口的夜景", "等亮灯以后再去。", "import");
  await put("借一支录音笔", "下周三之前归还。", "quick");
  await put("联系周末工作坊的志愿者", "还有两人没有确认出席。", "import");
  const history = await put("旧码头口述历史", "整理采访录音，保留原始音频文件。", "note-excerpt");
  if (!quick) await put(stand, reminder, "quick");
  await enter(page, "收件箱");
  await expect(queue(page, "待处理")).toHaveAttribute("aria-selected", "true");
  if (quick) {
    await pane(page).getByTestId("inbox-quick-capture").click();
    const draft = page.getByTestId("quick-capture").getByLabel("快速捕获内容");
    await draft.fill(stand);
    await draft.press("Enter");
    await expect(draft).toBeHidden();
  }
  const matches = async () => (await records(page)).filter((item) => item.title === stand);
  await expect.poll(matches).toHaveLength(1);
  const source = (await matches())[0]!;
  await expect(row(page, source.id)).toContainText(stand);
  return { source, history, processed, archived };
}

async function convert(page: Page, source: RecordInfo, kind: "任务" | "笔记" | "档案") {
  await row(page, source.id).click();
  const view = detail(page, source.id);
  await expect(view).toContainText(source.title);
  await button(view, "转为" + kind).click();
  const form = page.getByTestId("convert-dialog");
  await expect(form.getByTestId("inbox-convert-source")).toContainText(source.title);
  return form;
}

async function reopenSource(page: Page, source: RecordInfo, target: string, label: string) {
  await enter(page, "收件箱");
  const view = detail(page, source.id);
  await expect(view).toContainText(source.title);
  await expect(button(view, label)).toBeVisible();
  expect(await byId(page, source.id)).toMatchObject({ status: "processed", result: { id: target }, body: source.body });
}

test("P7 U06 待处理、筛选、展开完整编辑、读写展架记录", async ({ desktop: { page } }) => {
  const { source, history } = await inbox(page);
  await capture(page, "inbox", row(page, source.id), { id: source.id });
  await button(pane(page), "筛选").click();
  const filter = page.getByTestId("inbox-filter-dialog");
  await capture(page, "inbox-filter", filter);
  await filter.getByPlaceholder("搜索标题和内容").fill("展架");
  await button(filter, "应用筛选").click();
  await expect(filter).toBeHidden();
  await expect(row(page, history.id)).toBeHidden();
  await expect(row(page, source.id)).toBeVisible();
  await pane(page).getByPlaceholder("搜索收集内容…").fill("");
  await expect(row(page, history.id)).toBeVisible();
  await button(pane(page), "展开完整编辑").click();
  const create = page.getByTestId("quick-capture-dialog");
  await capture(page, "inbox-create", create.getByLabel("标题", { exact: true }));
  const title = "标记走访路线";
  await create.getByLabel("标题", { exact: true }).fill(title);
  await create.getByLabel("内容", { exact: true }).click();
  await page.keyboard.insertText("从旧车站出发。");
  await button(create, "收进收件箱").click();
  await expect(create).toBeHidden();
  expect((await records(page)).filter((item) => item.title === title)).toMatchObject([{ status: "pending", body: expect.stringContaining("从旧车站出发。") }]);
  await row(page, source.id).click();
  const view = detail(page, source.id);
  await expect(view).toContainText(reminder);
  await capture(page, "inbox-read", view, { id: source.id });
  await button(view, "编辑收集条目").click();
  const edit = page.getByTestId("edit-capture-dialog");
  await capture(page, "inbox-edit", edit, { id: source.id, version: source.version });
  const revised = "周四之前确认展架尺寸";
  await edit.getByLabel("标题", { exact: true }).fill(revised);
  await button(edit, "保存修改").click();
  await expect(view.getByRole("heading", { name: revised })).toBeVisible();
  expect(await byId(page, source.id)).toMatchObject({ title: revised, body: source.body, status: "pending", result: null });
});

test("P7 U06 已整理、已归档和批量归档还原", async ({ desktop: { page } }) => {
  const { source, history, archived, processed } = await inbox(page);
  await queue(page, "已整理").click();
  await capture(page, "inbox-organized", row(page, processed.id), { id: processed.id });
  expect(await byId(page, processed.id)).toMatchObject({ status: "processed", result: { kind: "note" } });
  await queue(page, "已归档").click();
  await capture(page, "inbox-archived", row(page, archived.id), { id: archived.id });
  const selected = pane(page).getByRole("group", { name: "所选记录" });
  const selectBoth = async () => {
    for (const item of [source, history]) {
      await pane(page)
        .getByRole("checkbox", { name: "选择收集记录 " + item.title, exact: true })
        .check();
    }
    await expect(selected).toContainText("已选 2 条");
  };
  const statuses = async () => Object.fromEntries((await records(page)).map((item) => [item.id, item.status]));
  const initial = await statuses();
  await queue(page, "待处理").click();
  await selectBoth();
  await capture(page, "inbox-bulk", selected, { ids: [source.id, history.id] });
  await button(selected, "归档").click();
  await expect.poll(statuses).toEqual({ ...initial, [source.id]: "dismissed", [history.id]: "dismissed" });
  await queue(page, "已归档").click();
  await selectBoth();
  await button(selected, "还原").click();
  await expect.poll(statuses).toEqual(initial);
  await queue(page, "待处理").click();
  await expect(row(page, source.id)).toBeVisible();
  await expect(row(page, history.id)).toBeVisible();
});

test("P7 U06 → U05 快速捕获，丢失成功回执后核实同一任务并返回", async ({ desktop: { page } }) => {
  const folderId = await taskFolder(page, "山海计划");
  const { source } = await inbox(page, true);
  const count = (status: string) => queue(page, status).locator(".hu-swipe-count");
  await expect(count("待处理")).toHaveText("5");
  await expect(count("已整理")).toHaveText("1");
  const form = await convert(page, source, "任务");
  await form.getByLabel("任务文件夹").selectOption(folderId);
  await capture(page, "inbox-task", form, { id: source.id, folderId });
  await page.keyboard.press("Escape");
  await expect(form).toBeHidden();
  const matches = async () => (await call<TaskDto[]>(page, "tasks.list", { category: "all" })).filter((entry) => entry.title === stand);
  expect(await matches()).toHaveLength(0);
  expect(await byId(page, source.id)).toEqual(source);
  const view = detail(page, source.id);
  await button(view, "转为任务").click();
  await form.getByLabel("任务文件夹").selectOption(folderId);

  // Let the engine commit, then drop just the first response to this conversion.
  let lost = false;
  await page.route("**/api/v1/call", async (route) => {
    const request = route.request().postDataJSON();
    if (lost || request?.capability !== "inbox.convert" || request.input?.id !== source.id) return route.continue();
    const response = await route.fetch();
    lost = (await response.json()).ok === true;
    await route.abort();
  });
  await button(form, "创建任务并完成处理").click();
  const retry = button(form, "核实原转换");
  await expect(retry).toBeVisible();
  expect(lost).toBe(true);
  const committed = await matches();
  expect(committed).toHaveLength(1);
  const target = committed[0]!.id;
  await retry.click();
  await expect(form).toBeHidden();
  await expect(button(view, "打开原任务")).toBeVisible();
  expect((await matches()).map((entry) => entry.id)).toEqual([target]);
  expect(await byId(page, source.id)).toMatchObject({ status: "processed", result: { kind: "task", id: target } });
  expect(await taskRead(page, target)).toMatchObject({ title: stand, body: source.body, folderId });
  await expect(count("待处理")).toHaveText("4");
  await expect(count("已整理")).toHaveText("2");
  await button(view, "打开原任务").click();
  await expect(page.getByTestId("task-detail")).toHaveAttribute("data-detail-task-id", target);
  await expect(page.getByTestId("detail-title")).toHaveText(stand);
  await reopenSource(page, source, target, "打开原任务");
  await queue(page, "已整理").click();
  await expect(row(page, source.id)).toContainText(stand);
  await queue(page, "待处理").click();
  await expect(row(page, source.id)).toHaveCount(0);
});

test("P7 U06 → U04 展架记录转笔记、打开原文并返回", async ({ desktop: { page, vault } }) => {
  const { source } = await inbox(page);
  const form = await convert(page, source, "笔记");
  await capture(page, "inbox-note", form, { id: source.id });
  await button(form, "创建笔记并完成处理").click();
  await expect(form).toBeHidden();
  const file = stand + ".md";
  const open = button(detail(page, source.id), "打开原笔记");
  await expect(open).toBeVisible();
  const notes = await call<{ path: string; id: string | null }[]>(page, "notes.list", {});
  const target = notes.find((entry) => entry.path === file)?.id;
  if (!target) throw new Error("转换后的笔记缺少稳定 ID");
  expect(await byId(page, source.id)).toMatchObject({ status: "processed", result: { kind: "note", id: target } });
  expect(readdirSync(vault).filter((name) => name.startsWith(stand))).toEqual([file]);
  expect(text(vault, file)).toContain(reminder);
  await open.click();
  await expect(page.getByTestId("markdown-editor")).toContainText(reminder);
  await reopenSource(page, source, target, "打开原笔记");
});

test("P7 U06 → U04 转档案取消、重名拒绝、张三字段正文与子目录写回", async ({ desktop: { page, vault } }) => {
  await contacts(page);
  const second = await call<RecordInfo>(page, "inbox.capture", { title: "张三", body: memo });
  const { source } = await inbox(page);
  const form = await convert(page, source, "档案");
  const types = form.getByLabel("档案类型", { exact: true });
  await types.selectOption(directory);
  await capture(page, "inbox-archive", form, { id: source.id, type: directory });
  await button(form, "取消").click();
  await expect(form).toBeHidden();
  expect(await byId(page, source.id)).toEqual(source);
  expect(await call(page, "archives.list", { type: directory })).toHaveLength(1);

  await convert(page, second, "档案");
  await types.selectOption(directory);
  const name = form.getByLabel("档案名称", { exact: true });
  await name.fill("林可");
  for (const [key, value] of Object.entries(contact)) await form.getByLabel(key, { exact: true }).fill(value);
  const save = button(form, "创建档案并完成处理");
  const original = text(vault, directory + "林可/index.md");
  await save.click();
  await expect(form).toContainText("已有同名");
  expect(await byId(page, second.id)).toMatchObject({ status: "pending", version: second.version, result: null });
  expect(text(vault, directory + "林可/index.md")).toBe(original);
  await expect(form.getByLabel("电子邮箱")).toHaveValue(contact.电子邮箱);
  await name.fill("张三");
  await save.click();
  await expect(form).toBeHidden();
  const open = button(detail(page, second.id), "打开原档案");
  await expect(open).toBeVisible();
  expect(await byId(page, second.id)).toMatchObject({ status: "processed", result: { kind: "archive", id: person } });
  expect(await call(page, "archives.read", { path: person })).toMatchObject({ fields: contact });
  const index = () => text(vault, person + "index.md");
  expect(index()).toContain(memo);
  await open.click();
  await expect(page.getByTestId("archive-view").getByRole("heading", { name: "张三", exact: true })).toBeVisible();
  const field = page.getByTestId("archive-fields").getByLabel("负责事项");
  const revision = "第二版地图印刷校对";
  await field.fill(revision);
  await field.press("Tab");
  await expect.poll(index).toContain(revision);
  await page.getByTestId("archive-open-markdown").click();
  await page.getByTestId("markdown-editor").locator(".ProseMirror").first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("校样请在周四寄出。");
  await page.keyboard.press("Control+s");
  await expect.poll(index).toContain("校样请在周四寄出。");
  await page.getByTestId("archive-open-record-view").click();
  await expect(page.getByTestId("archive-body")).toContainText("校样请在周四寄出。");
  await expect(field).toHaveValue(revision);

  await addFile(page, "folder", "校样");
  await archiveFile(page, "校样").click();
  await expect(button(page.getByRole("navigation", { name: "当前目录" }), "校样")).toHaveAttribute("aria-current", "page");
  const folder = person + "校样/";
  await addFile(page, "file", "说明.txt", "第二版");
  await expect(archiveFile(page, "说明.txt")).toBeVisible();
  await addFile(page, "file", "说明.txt", "不应覆盖");
  await expect(page.getByRole("dialog")).toContainText("同名");
  await page.keyboard.press("Escape");
  expect(text(vault, folder + "说明.txt")).toBe("第二版");
  const upload = page.getByTestId("archive-file-input");
  await upload.setInputFiles({ name: "受限.exe", mimeType: "application/octet-stream", buffer: Buffer.from("invalid") });
  await expect(page.getByRole("region", { name: "档案文件" })).toContainText("不支持的附件类型");
  expect(existsSync(path.join(vault, folder, "受限.exe"))).toBe(false);
  await upload.setInputFiles({ name: "点位.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(points)) });
  await expect(archiveFile(page, "点位.json")).toBeVisible();
  expect(JSON.parse(text(vault, folder + "点位.json"))).toEqual(points);
  await addFile(page, "note", "校对纪要", "对齐图例和入口标注。");
  await expect(page.getByTestId("markdown-editor")).toContainText("对齐图例和入口标注。");
  await page.getByTestId("archive-breadcrumb").click();
  await expect(archiveFile(page, "校对纪要.md")).toBeVisible();
  expect(text(vault, folder + "校对纪要.md")).toContain("对齐图例和入口标注。");
  expect(await call(page, "archives.read", { path: person })).toMatchObject({ fields: { ...contact, 负责事项: revision } });
  expect(await call(page, "archives.list", { type: directory })).toHaveLength(2);
  await reopenSource(page, second, person, "打开原档案");
  expect(await byId(page, source.id)).toEqual(source);
});
