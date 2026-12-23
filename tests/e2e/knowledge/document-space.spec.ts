import { chromium, expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { formatWebLocation } from "../../../packages/contracts/src/public-host.js";
import { openApp } from "../helpers/launch.js";
import { buildPdf } from "../helpers/pdf.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { openNoteProperties, treeFolder, treeItem, treeSettled } from "../helpers/tree.js";
import { engineReady } from "./session-slow-bridge.js";

const folder = "自然观察";
const subfolder = "湖畔调查";
const note = "物种索引.md";
const pdf = "湿地鸟类年度观察手册与迁徙路线统计附录.pdf";
const text =
  "---\n类型: 索引\n地点: 湖畔\n状态: 完成\n季节: 春季\n主题: 观鸟\ntags: [自然, 调查]\n---\n\n# 物种索引\n\n" +
  Array.from({ length: 58 }, (_, i) => `第 ${i + 1} 天的记录。\n\n`).join("");
function seed(root: string) {
  const dir = path.join(root, folder, subfolder);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, note), text);
  writeFileSync(path.join(dir, pdf), buildPdf(["Wetland birds", "Field guide"]));
  writeFileSync(path.join(root, folder, "记录.json"), '{"count":2}');
  writeFileSync(path.join(root, folder, "报告.html"), "<p>Field guide</p>");
}
async function openTree(page: Page) {
  await engineReady(page);
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  await treeSettled(page);
  const dir = treeFolder(page, folder);
  await expect(dir).toHaveAccessibleDescription("4 个文件（含子目录）");
  await dir.click();
  const sub = treeFolder(page, subfolder);
  await expect(sub).toHaveAccessibleDescription("2 个文件（含子目录）");
  await sub.click();
  await expect(treeItem(page, note)).toBeVisible();
  await expect(dir).toHaveAccessibleDescription("4 个文件（含子目录）");
}

test("打开笔记后可手动收起祖先，刷新保留折叠，主动定位和键盘收放可用", async () => {
  const { page, vault, close } = await openApp({}, seed);
  try {
    await openTree(page);
    await treeItem(page, note).click();
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await expect(editor).toContainText("物种索引");
    await page.getByTestId("notes-resource-tree").screenshot({ path: test.info().outputPath("tree.png") });
    const dir = treeFolder(page, folder);
    const sub = treeFolder(page, subfolder);
    await sub.click();
    await expect(sub).toHaveAttribute("aria-expanded", "false");
    await expect(treeItem(page, note)).toHaveCount(0);
    await dir.click();
    await expect(dir).toHaveAttribute("aria-expanded", "false");
    writeFileSync(path.join(vault, folder, subfolder, "新增.txt"), "新记录");
    await expect(dir).toHaveAccessibleDescription("5 个文件（含子目录）", { timeout: 40000 });
    await expect(dir).toHaveAttribute("aria-expanded", "false");
    await expect(editor).toContainText("物种索引");
    const locate = page.getByRole("button", { name: "定位当前文件" });
    await locate.press("Enter");
    await expect(treeItem(page, note)).toBeFocused();
    await sub.press("ArrowLeft");
    await expect(sub).toHaveAttribute("aria-expanded", "false");
    await sub.press("ArrowRight");
    await expect(treeItem(page, note)).toBeVisible();
    await expect(sub).toHaveAccessibleDescription("3 个文件（含子目录）");
    await expect(editor).toContainText("物种索引");
  } finally {
    await close();
  }
});

async function scrollDocument(page: Page) {
  const panel = await openNoteProperties(page);
  const scroll = page.getByTestId("editor-scroll-container");
  await expect(scroll.getByTestId("editor-properties")).toBeInViewport();
  await expect(scroll.locator(".ProseMirror")).toContainText("第 58 天");
  const first = panel.getByText("笔记属性").first();
  await first.hover();
  await page.mouse.wheel(0, 850);
  await expect(panel).not.toBeInViewport();
  await expect(scroll).toBeInViewport();
  await scroll.hover();
  await page.mouse.wheel(0, -1600);
  await expect(first).toBeInViewport();
}

test("笔记属性与正文在实时预览和阅读共用滚动区，回到页首可编辑并重新读取", async () => {
  const { page, vault, close } = await openApp({}, seed);
  try {
    await openTree(page);
    await treeItem(page, note).click();
    await scrollDocument(page);
    const doc = page.getByTestId("note-document");
    await doc.screenshot({ path: test.info().outputPath("note.png") });
    await doc.getByRole("tab", { name: "阅读", exact: true }).click();
    await scrollDocument(page);
    await doc.getByRole("tab", { name: "实时预览", exact: true }).click();
    const value = page.getByTestId("editor-properties").getByLabel("地点 的值", { exact: true });
    await value.fill("湖心岛");
    await value.blur();
    await expect
      .poll(() => readFileSync(path.join(vault, folder, subfolder, note), "utf8"))
      .toBe(text.replace("地点: 湖畔", "地点: 湖心岛"));
    await page.getByRole("button", { name: "关闭 物种索引", exact: true }).click();
    await expect(doc).toHaveCount(0);
    await treeItem(page, note).click();
    await expect(value).toHaveValue("湖心岛");
  } finally {
    await close();
  }
});

async function checkBar(page: Page, name: string, desktop: boolean) {
  const bar = page.getByTestId("file-toolbar");
  await expect(bar.locator(".notes-filename")).toHaveText(name);
  await expect(bar.locator(".notes-filename")).toHaveAttribute("title", new RegExp(name + "$"));
  const details = bar.getByRole("button", { name: "文档详情" });
  await expect(details).toBeVisible();
  await expect(bar.getByTestId("file-open-external")).toHaveCount(desktop ? 1 : 0);
  const layout = await bar.evaluate((el) => {
    const name = el.querySelector(".notes-filename")!.getBoundingClientRect();
    const buttons = Array.from(el.querySelectorAll("button")).map((b) => b.getBoundingClientRect());
    return {
      fits: el.scrollWidth <= el.clientWidth + 1,
      visible: name.width > 0,
      aligned: buttons.every(
        (b) =>
          b.left >= name.right - 1 &&
          b.width >= 24 &&
          b.height >= 24 &&
          Math.abs(b.top + b.height / 2 - name.top - name.height / 2) < 2,
      ),
    };
  });
  expect(layout).toEqual({ fits: true, visible: true, aligned: true });
}
test("桌面附件文件名和操作同排，PDF 底栏合并，详情可回焦", async () => {
  const { page, close } = await openApp({}, seed);
  try {
    await openTree(page);
    for (const name of ["记录.json", "报告.html", pdf]) {
      await treeItem(page, name).click();
      await checkBar(page, name, true);
      await expect(page.getByTestId("file-toolbar").locator(".notes-breadcrumb")).toBeVisible();
    }
    await expect(page.getByTestId("pdf-view").getByTestId("file-size-footer")).toBeVisible();
    await expect(page.getByTestId("pdf-zoom")).toBeVisible();
    const card = page.getByTestId("file-card");
    await expect(card.locator(".textLayer").first()).toContainText("Wetland birds");
    await card.screenshot({ path: test.info().outputPath("pdf.png") });
    const details = card.getByRole("button", { name: "文档详情" });
    await details.press("Enter");
    const dismiss = page.getByTestId("note-inspector-close");
    await expect(dismiss).toBeFocused();
    await dismiss.press("Enter");
    await expect(details).toBeFocused();
    await page.setViewportSize({ width: 360, height: 760 });
    await checkBar(page, pdf, true);
    await expect
      .poll(() => card.locator(".notes-pdf-container").evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBeLessThanOrEqual(1);
    const bottom = card.locator(".notes-pdf-bar");
    expect(await bottom.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    await card.screenshot({ path: test.info().outputPath("pdf-narrow.png") });
  } finally {
    await close();
  }
});

test("手机 Web 可收起当前目录、滚动完整笔记并打开无桌面操作的附件", async () => {
  test.setTimeout(90000);
  const { page: desktop, close } = await openApp({}, seed);
  try {
    const listener = await startLocalHost(desktop);
    const { link } = await createWebAccess(desktop, listener, "知识库文档验收");
    const url = new URL(link);
    url.pathname = formatWebLocation({ module: "notes", target: [folder, subfolder, note].join("/") });
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        locale: "zh-CN",
      });
      await connectWebWorkbench(web, url.href);
      await scrollDocument(web);
      const trigger = web.getByRole("button", { name: "笔记列表", exact: true });
      await trigger.tap();
      const drawer = web.getByRole("dialog", { name: "笔记列表" });
      await expect(drawer).toBeVisible();
      const sub = treeFolder(web, subfolder);
      await expect(sub).toHaveAttribute("aria-expanded", "true");
      await sub.tap();
      await expect(sub).toHaveAttribute("aria-expanded", "false");
      await treeSettled(web);
      await expect(drawer).toBeVisible();
      await sub.tap();
      await expect(sub).toHaveAttribute("aria-expanded", "true");
      await treeItem(web, pdf).tap();
      await expect(drawer).not.toBeVisible();
      await web.setViewportSize({ width: 320, height: 740 });
      await checkBar(web, pdf, false);
      await expect(web.locator(".pdfViewer .textLayer").first()).toContainText("Wetland birds");
      await web.getByTestId("file-card").screenshot({ path: test.info().outputPath("mobile.png") });
      await trigger.tap();
      await expect(drawer).toBeVisible();
      await expect(treeItem(web, pdf)).toBeVisible();
      await treeSettled(web);
      await treeItem(web, "报告.html").tap();
      await expect(drawer).not.toBeVisible();
      await checkBar(web, "报告.html", false);
      await web.getByRole("button", { name: "文档详情", exact: true }).tap();
      await expect(web.getByTestId("note-inspector-close")).toBeVisible();
    } finally {
      await browser.close();
    }
  } finally {
    await close();
  }
});
