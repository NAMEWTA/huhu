import { expect, test, type Locator, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { openApp } from "../helpers/launch.js";
import { treeItem } from "../helpers/tree.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";

// S3 / F07：笔记顶部工具栏在不同窗口宽度、长中文标题下保持单行、不溢出；窄时先收起撤销 / 重做 / 导出，核心按钮仍可达。

const longName = "这是一个非常非常长的中文文件标题用来检验工具栏在窄宽度下的收纳行为与省略号显示效果.md";

async function gotoNotes(page: Page): Promise<void> {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
  await openModuleFromDrawer(page, "知识库");
  await expect(page.getByTestId("notes-module")).toBeVisible();
}

async function openNote(page: Page, name: string, method: "click" | "keyboard") {
  const trigger = page.getByRole("button", { name: "笔记列表", exact: true });
  const list = page.getByRole("dialog", { name: "笔记列表" });
  if ((await trigger.isVisible()) && (await trigger.getAttribute("aria-expanded")) !== "true") {
    await trigger.click();
    await expect(list).toBeVisible();
  }
  const row = treeItem(page, name);
  await expect(row).toBeVisible();
  if (method === "keyboard") await row.press("Enter");
  else await row.click();
  await expect(list).toBeHidden();
  await expect(page.getByTestId("note-document")).toBeVisible();
  await expect(page.getByTestId("note-toolbar").locator(".notes-filename")).toHaveAttribute("title", name);
}

async function expectToolbar(bar: Locator) {
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(64);
  expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  const add = bar.getByRole("button", { name: "添加批注", exact: true });
  await expect(add).toBeVisible();
  await expect(add).toBeEnabled();
  const live = bar.getByRole("tab", { name: "实时预览", exact: true });
  await expect(live).toBeVisible();
  await expect(live).toHaveAttribute("aria-selected", "true");
  expect(await obstructedControls(bar)).toEqual([]);
}

for (const width of [1440, 1100, 900, 800, 480]) {
  test(`S3：窗口 ${width}px，长中文标题下工具栏单行且不溢出`, async () => {
    const { app, page, close } = await openApp({}, (vault) => {
      writeFileSync(path.join(vault, longName), "---\ntitle: T\n---\n\n正文\n");
    });
    try {
      const window = await app.browserWindow(page);
      await window.evaluate((win, w) => {
        // 窄于桌面最小窗口的项目只验证渲染器布局。
        if (w < 820) win.setMinimumSize(1, 1);
        win.setContentSize(w, 800);
      }, width);
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
      await gotoNotes(page);
      await openNote(page, longName, "click");
      await expectToolbar(page.getByTestId("note-toolbar"));
    } finally {
      await close();
    }
  });
}

// F07：系统缩放（Chromium zoom factor）125%–200% 时，工具栏仍单行不溢出，核心按钮可达
for (const zoom of [1.25, 1.5, 2]) {
  test(`S3：缩放 ${zoom * 100}%（窗口 1280px），工具栏单行且核心操作可达`, async () => {
    const { app, page, close } = await openApp({}, (vault) => {
      writeFileSync(path.join(vault, "缩放.md"), "---\ntitle: T\n---\n\n正文\n");
    });
    try {
      const window = await app.browserWindow(page);
      const contentWidth = await window.evaluate((win, z) => {
        win.setSize(1280, 800);
        win.webContents.setZoomFactor(z);
        return win.getContentSize()[0];
      }, zoom);
      await expect.poll(() => window.evaluate((win) => win.getSize()[0])).toBe(1280);
      await expectZoom(page, contentWidth, zoom);
      await gotoNotes(page);
      await openNote(page, "缩放.md", "keyboard");
      const bar = page.getByTestId("note-toolbar");
      await expectToolbar(bar);
      const actions = bar.getByRole("button", { name: "笔记操作", exact: true });
      await actions.press("Enter");
      const menu = page.getByRole("menu", { name: "文件操作菜单" });
      await expect(menu).toBeVisible();
      await page.keyboard.press("End");
      const last = menu.getByRole("menuitem").last();
      await expect(last).toBeFocused();
      await expect(last).toBeInViewport();
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(actions).toBeFocused();
    } finally {
      try {
        // 文件协议的缩放值保存在同一个 Electron 用户数据目录。
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.setZoomFactor(1));
      } finally {
        await close();
      }
    }
  });
}

test("F07：1280px 下详情面板不能覆盖笔记工具栏", async () => {
  const testInfo = test.info();
  const { app, page, close } = await openApp({}, (vault) => {
    writeFileSync(path.join(vault, "工具栏.md"), "# 工具栏\n\n正文\n");
  });
  try {
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.setSize(1280, 800);
      win?.webContents.setZoomFactor(1);
    });
    await gotoNotes(page);
    await openNote(page, "工具栏.md", "click");
    const bar = page.getByTestId("note-toolbar");
    await bar.getByRole("button", { name: "文档详情" }).click();
    await expect(page.getByTestId("note-inspector")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("inspector-open.png"), animations: "disabled" });
    expect(await obstructedControls(bar)).toEqual([]);
  } finally {
    await close();
  }
});

async function expectZoom(page: Page, contentWidth: number | undefined, zoom: number) {
  if (contentWidth === undefined) throw new Error("窗口未返回真实内容宽度");
  await expect
    .poll(async () => Math.abs((await page.evaluate(() => innerWidth)) - contentWidth / zoom))
    .toBeLessThanOrEqual(1);
}

async function obstructedControls(bar: Locator): Promise<string[]> {
  return bar.evaluate((toolbar) =>
    [...toolbar.querySelectorAll<HTMLElement>("button, select")].flatMap((control) => {
      const { x, y, width, height } = control.getBoundingClientRect();
      if (!width || !height || getComputedStyle(control).visibility !== "visible") return [];
      const hit = document.elementFromPoint(x + width / 2, y + height / 2);
      return control.contains(hit)
        ? []
        : [`${control.getAttribute("aria-label") ?? control.textContent}: ${hit?.outerHTML.slice(0, 160) ?? "视口外"}`];
    }),
  );
}

for (const width of [800, 1024, 1280, 1439, 1440, 1920]) {
  test(`F07：${width}px × 4 个缩放 × 4 个详情/批注状态`, async () => {
    const testInfo = test.info();
    const other = "另一篇笔记.md";
    const { app, page, close } = await openApp({}, (vault) => {
      writeFileSync(path.join(vault, other), "# 另一篇笔记\n");
      writeFileSync(path.join(vault, longName), "# 中文标题\n\n用于验收的笔记正文。\n");
    });
    test.setTimeout(120_000);
    try {
      const window = await app.browserWindow(page);
      await window.evaluate((win, w) => {
        // 允许 Electron 按矩阵请求的窗口宽度调整大小。
        win.setMinimumSize(1, 1);
        win.setSize(w, 960);
        win.webContents.setZoomFactor(1);
      }, width);
      await expect
        .poll(() => window.evaluate((win) => win.getSize()[0]), { message: "原生窗口达到矩阵要求的宽度" })
        .toBe(width);
      await gotoNotes(page);
      // 标签是测试前置状态，矩阵中真实点击的是工具栏和详情控件。
      for (const title of [other, longName]) await openNote(page, title, "keyboard");
      await expect(page.getByTestId("document-tab")).toHaveCount(2);
      if (await page.getByRole("button", { name: "笔记列表", exact: true }).isVisible()) {
        await expect(page.getByRole("dialog", { name: "笔记列表" })).toBeHidden();
      } else {
        await expect(page.locator(".notes-note-list")).toBeVisible();
      }
      await expect(page.getByTestId("markdown-editor").locator(".ProseMirror")).toContainText("用于验收的笔记正文");

      const bar = page.getByTestId("note-toolbar");
      const inspector = page.getByTestId("note-inspector");
      const outline = inspector.getByRole("tab", { name: "大纲", exact: true });
      const comments = inspector.getByRole("tab", { name: "批注" });
      const add = bar.getByRole("button", { name: "添加批注" });
      const actions = bar.getByRole("button", { name: "笔记操作" });
      const toggle = bar.getByRole("button", { name: "文档详情" });
      const noteMenu = page.getByRole("menu", { name: "文件操作菜单" });

      for (const zoom of [1, 1.25, 1.5, 2]) {
        const contentWidth = await window.evaluate((win, factor) => {
          win.webContents.setZoomFactor(factor);
          return win.getContentSize()[0];
        }, zoom);
        await expectZoom(page, contentWidth, zoom);
        for (const commentTab of [false, true]) {
          for (const detailOpen of [false, true]) {
            // 批注是详情栏内的标签。关闭详情栏后仍保留最后选择的标签。
            const selected = commentTab ? comments : outline;
            await clickCenter(page, toggle);
            await expect(inspector).toBeVisible();
            await selected.click();
            await expect(selected).toHaveAttribute("aria-selected", "true");
            if (!detailOpen) {
              await clickCenter(page, toggle);
              await expect(inspector).toBeHidden();
            }
            const context = `${width}px / ${zoom * 100}% / 详情 ${detailOpen} / 批注标签 ${commentTab}`;
            expect(await obstructedControls(bar), context).toEqual([]);
            expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth), context).toBeLessThanOrEqual(1);
            expect(await bar.evaluate((el) => el.getBoundingClientRect().height), context).toBeLessThan(64);

            if (detailOpen && commentTab) {
              const png = await app.evaluate(async ({ BrowserWindow }) => {
                const image = await BrowserWindow.getAllWindows()[0]!.webContents.capturePage();
                return image.toPNG().toString("base64");
              });
              writeFileSync(testInfo.outputPath(`toolbar-${width}-${zoom * 100}.png`), Buffer.from(png, "base64"));
            }
            await clickCenter(page, actions);
            await expect(noteMenu).toBeVisible();
            const exportMarkdown = noteMenu.getByRole("menuitem", { name: "导出 Markdown" });
            await expect(exportMarkdown).toBeVisible();
            await exportMarkdown.scrollIntoViewIfNeeded();
            await expect(exportMarkdown).toBeInViewport();
            await clickCenter(page, toggle);
            await expect(noteMenu).toHaveCount(0);
            await expect(toggle).toHaveAttribute("aria-expanded", String(!detailOpen));
            if (detailOpen) await clickCenter(page, toggle);

            await clickCenter(page, add);
            await expect(comments).toHaveAttribute("aria-selected", "true");
            const panel = inspector.getByRole("tabpanel", { name: "批注" }).getByTestId("comments-panel");
            await expect(panel, context).toBeVisible();
            await expect(panel, context).toBeInViewport();
            await expect(panel.getByTestId("comment-whole-note-input")).toHaveCount(0);
            await clickCenter(page, toggle);
            await expect(inspector).toBeHidden();
          }
        }
      }
    } finally {
      try {
        // 文件协议的缩放值保存在同一个 Electron 用户数据目录。
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.setZoomFactor(1));
      } finally {
        await close();
      }
    }
  });
}

/** 使用渲染器 CSS 坐标发送真实鼠标事件，并确认该点属于目标控件。 */
async function clickCenter(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  const { x, y, blocker } = await target.evaluate((el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, blocker: el.contains(hit) ? null : (hit?.outerHTML.slice(0, 160) ?? "视口外") };
  });
  expect(blocker, `鼠标中心被遮挡：${target} (${x}, ${y})`).toBeNull();
  await page.mouse.click(x, y);
}
