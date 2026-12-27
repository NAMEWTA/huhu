import { writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { openOwnedApp } from "../helpers/launch.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

// Let Chromium resolve the real @imports, layer declarations and breakpoints. The isolated DOM
// exercises even the low-specificity defaults normally hidden by a route or an editor wrapper.
const entries = [
  "packages/ui/src/styles/index.css",
  "packages/workbench/src/shell/shell.css",
  "packages/workbench/src/settings/storage.css",
  "packages/workbench/src/home/habit-list.css",
  "packages/workbench/src/home/dashboard-modules.css",
  "plugins/notes/src/ui/notes.css",
];
const markup = `<!doctype html>
<html lang="zh"><head>
${entries.map((name) => `<link rel="stylesheet" href="/${name}">`).join("\n")}
</head><body>
  <header id="page" class="hu-page-head"><h1>标题</h1><div class="hu-page-actions"><button>添加</button></div></header>
  <main class="hu-page"><header class="hu-page-head">页面</header></main>
  <div class="hu-home-content"><header id="home" class="hu-page-head">首页</header></div>
  <aside class="hu-primary-nav"><div class="hu-nav-heading"><strong>知识库</strong></div>
    <nav class="shell-section-nav"><button>文档</button></nav>
  </aside>
  <div class="shell-main-body"><div class="shell-system-layout"><aside class="hu-resource-pane">资源</aside></div></div>
  <section class="shell-storage-ownership hu-card"><h2>存储</h2><p>仅在本机</p></section>
  <div class="shell-storage-file-list"><button><span><strong>文件名</strong><small>详情</small></span></button></div>
  <div id="card" class="shell-card-head"><h2>标题</h2></div>
  <div class="shell-system-card"><div class="shell-card-head">设置</div></div>
  <div class="shell-home-layout"><div class="hu-home-content">
    <header class="hu-page-head">今日</header>
    <div class="hu-dashboard-widget"><div class="shell-card-head"><h2>习惯</h2></div>
      <label class="shell-habit-row">阅读</label><label class="shell-habit-row">运动</label>
    </div>
  </div></div>
  <article class="markdown"><h1>笔记</h1><h2>摘要</h2></article>
  <div class="notes-editor-body"><div class="notes-editor-surface">文稿</div></div>
  <dl class="notes-property-grid"><dt>属性</dt><dd>1000</dd></dl>
</body></html>`;

test("A16 页头、外壳、存储和笔记的样式归属在断点两侧保持一致", async ({ page }, info) => {
  const origin = "https://cascade.invalid";
  const missing: string[] = [];
  await page.route(origin + "/**", async (route) => {
    const file = new URL(route.request().url()).pathname.slice(1);
    if (!file) return route.fulfill({ contentType: "text/html; charset=utf-8", body: markup });
    // Only the bundler resolves the external JetBrains Mono import. No font metrics are compared.
    if (file === "packages/ui/src/styles/@fontsource-variable/jetbrains-mono/wght.css") {
      return route.fulfill({ contentType: "text/css", body: "" });
    }
    if (!/^(packages\/(ui|workbench)|plugins\/notes)\/src\/[a-z0-9./-]+\.css$/.test(file)) return route.abort();
    try {
      const body = await readFile(new URL("../../../" + file, import.meta.url), "utf8");
      return route.fulfill({ contentType: "text/css; charset=utf-8", body });
    } catch {
      missing.push(file);
      return route.abort();
    }
  });
  await page.goto(origin);
  expect(missing).toEqual([]);
  const receipts = [];
  for (const width of [1920, 1440, 1280, 1180, 1080, 1050, 900, 781, 780, 620, 560, 520, 360]) {
    await page.setViewportSize({ width, height: 1080 });
    const styles = await page.evaluate(() => {
      function css(selector: string, ...keys: string[]) {
        const node = document.querySelector(selector);
        if (!node || !node.getClientRects().length) throw Error("Missing layout for " + selector);
        const style = getComputedStyle(node);
        return keys.map((key) => style.getPropertyValue(key).trim());
      }
      return {
        colors: css(":root", "--shadow-ink", "--on-solid"),
        page: css("#page", "display", "padding", "gap", "align-items", "flex-wrap"),
        actions: css(".hu-page-actions", "display", "gap", "min-width", "flex-wrap"),
        framed: css(".hu-page > header", "padding-top", "flex-wrap"),
        home: css("#home", "padding"),
        dashboard: css(".shell-home-layout header", "padding", "gap", "align-items"),
        body: css(".shell-main-body", "display", "min-width", "min-height", "overflow"),
        pane: css(".hu-resource-pane", "width", "flex-basis"),
        heading: css(".hu-nav-heading", "font-size", "min-height", "padding"),
        sections: css(".shell-section-nav", "display", "gap"),
        storage: css(".shell-storage-ownership", "display", "gap", "padding", "flex-wrap"),
        summary: css(".shell-storage-ownership p", "font-size", "line-height", "margin"),
        name: css(".shell-storage-file-list strong", "font-size", "font-weight", "overflow-wrap"),
        details: css(".shell-storage-file-list small", "font-size", "white-space"),
        card: css("#card", "display", "padding", "gap"),
        title: css("#card h2", "font-size", "font-weight", "gap"),
        system: css(".shell-system-card > div", "padding", "flex-wrap"),
        widget: css(".hu-dashboard-widget h2", "font-size", "gap"),
        habit: css(".shell-habit-row", "display", "font-size", "padding", "min-height"),
        last: css(".shell-habit-row:last-child", "padding-bottom"),
        editor: css(".notes-editor-body", "display", "overflow", "min-width", "min-height", "position"),
        surface: css(".notes-editor-surface", "flex-grow", "min-width", "min-height"),
        markdown: css(".markdown", "font-size", "line-height", "max-width"),
        h1: css(".markdown h1", "font-size", "font-weight", "line-height", "margin-bottom", "letter-spacing"),
        h2: css(".markdown h2", "font-size", "font-weight", "line-height", "margin-top"),
        value: css(".notes-property-grid dd", "font-variant-numeric", "overflow-wrap", "margin"),
      };
    });
    receipts.push({ width, styles });
    const gutter = width <= 1080 ? 20 : width <= 1280 ? 24 : 28;
    const home = width <= 1080 ? 24 : width <= 1440 ? 28 : 36;
    const pane = width <= 900 ? "196px" : width <= 1180 ? "220px" : "244px";
    expect.soft(styles, String(width)).toEqual({
      colors: ["#000", "#fff"],
      page: [
        "flex",
        width <= 780 ? "20px 16px 12px" : `24px ${gutter}px 12px`,
        width <= 780 ? "16px" : "20px",
        "center",
        width <= 1080 ? "wrap" : "nowrap",
      ],
      actions: ["flex", "8px", "0px", "wrap"],
      framed: ["20px", "wrap"],
      home: [width <= 780 ? "24px 16px 20px" : `32px ${home}px 24px`],
      dashboard: ["16px 0px 12px", "8px", width <= 560 ? "stretch" : "center"],
      body: ["flex", "0px", "0px", "hidden"],
      pane: [pane, pane],
      heading: ["16px", "32px", "0px 4px"],
      sections: ["grid", "2px"],
      storage: ["flex", "20px", "24px", width <= 1100 ? "wrap" : "nowrap"],
      summary: ["11px", "18.15px", "5px 0px 0px"],
      name: ["12px", "500", "anywhere"],
      details: ["11px", "normal"],
      card: ["flex", "16px 20px", "12px"],
      title: ["16px", "600", "9px"],
      system: ["0px", "wrap"],
      widget: ["14px", "9px"],
      habit: ["flex", "13px", "7px 20px", "34px"],
      last: ["17px"],
      editor: ["flex", "hidden", "0px", "0px", "relative"],
      surface: ["1", "0px", "0px"],
      markdown: ["16px", "28.8px", "none"],
      h1: ["28px", "650", "36.4px", "18px", "-0.8px"],
      h2: ["21px", "600", "28.35px", "30px"],
      value: ["tabular-nums", "anywhere", "0px"],
    });
  }
  await info.attach("css-cascade.json", { contentType: "application/json", body: JSON.stringify(receipts, null, 2) });
  // The shared Markdown defaults still scale with the user-selected font at the narrowest breakpoint.
  await page.evaluate(() => document.documentElement.style.setProperty("--font-size", "17.5px"));
  await expect(page.locator(".markdown")).toHaveCSS("font-size", "20px");
});

test("A16 实际文稿在实时预览、阅读与源码间切换，正文可滚动且焦点留在现役编辑器", async () => {
  const filename = "文稿样式.md";
  const text = "# 分区观察\n\n" + Array.from({ length: 80 }, (_, i) => `第 ${i + 1} 段记录。\n\n`).join("");
  const { page, vault, close } = await openOwnedApp({}, (root) => writeFileSync(path.join(root, filename), text));
  try {
    await page.setViewportSize({ width: 1440, height: 800 });
    await engineReady(page);
    await page.locator('[data-region="rail"]').getByRole("button", { name: "知识库", exact: true }).click();
    await treeSettled(page);
    await treeItem(page, filename).click();
    const body = page.getByTestId("markdown-editor");
    const surface = body.locator(":scope > .notes-editor-surface");
    const scroll = surface.getByTestId("editor-scroll-container");
    const toolbar = page.getByTestId("note-toolbar");
    const mode = (name: string) => toolbar.getByRole("tab", { name, exact: true });
    const title = scroll.getByRole("heading", { name: "分区观察", exact: true });
    const prose = scroll.locator(".tiptap-editor-portal-content > .ProseMirror");
    const checkView = async (name: string, host: string, view: string) => {
      await expect(mode(name)).toHaveAttribute("aria-selected", "true");
      await expect(body).toHaveClass(/\bnotes-editor-body\b/);
      await expect(body).toHaveAttribute("data-editor-mode", host);
      await expect(surface).toHaveAttribute("data-editor-mode", host);
      await expect(surface.locator("[data-ok-editor]")).toHaveAttribute("data-mode", view);
      await expect(scroll).toBeVisible();
      await expect(scroll).toHaveCSS("overflow-x", "hidden");
      await expect(scroll).toHaveCSS("overflow-y", "auto");
      await expect(
        page.locator(
          ".notes-reading-pane, .notes-source-pane, .notes-editor-body.is-split, .shell-nav-module-description",
        ),
      ).toHaveCount(0);
    };
    await checkView("实时预览", "live", "rich");
    await expect(title).toBeInViewport();
    await prose.getByText("第 1 段记录。", { exact: true }).click();
    await page.keyboard.press("Shift+End");
    await expect(prose).toBeFocused();
    await expect(prose).toHaveCSS("outline-style", "none");
    await expect.poll(() => body.evaluate((el) => getComputedStyle(el, "::before").borderBlockStartWidth)).toBe("2px");

    await mode("阅读").click();
    await checkView("阅读", "preview", "read");
    await expect(surface).toHaveAttribute("data-testid", "notes-reading-pane");
    await expect(scroll).toHaveClass(/\beditor-ok-scroll\b/);
    await expect(prose).toHaveAttribute("contenteditable", "false");
    await expect(title).toBeInViewport();
    const last = prose.getByText("第 80 段记录。", { exact: true });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await title.scrollIntoViewIfNeeded();

    await mode("源码").click();
    await checkView("源码", "source", "source");
    await expect(body.getByTestId("notes-reading-pane")).toHaveCount(0);
    const source = scroll.locator(".source-editor .cm-content");
    await expect(source).toContainText("# 分区观察");
    await source.getByText("第 1 段记录。", { exact: true }).click();
    await expect(source).toBeFocused();
    await page.keyboard.press("ControlOrMeta+End");
    await expect(source.getByText("第 80 段记录。", { exact: true })).toBeInViewport();
    await expect
      .poll(() => scroll.evaluate((el) => el.scrollTop + (el.querySelector(".cm-scroller")?.scrollTop ?? 0)))
      .toBeGreaterThan(0);
    await mode("实时预览").click();
    await checkView("实时预览", "live", "rich");
    await expect(last).toBeVisible();
    await expect(prose).toHaveAttribute("contenteditable", "true");
    expect(await readFile(path.join(vault, filename), "utf8")).toBe(text);
  } finally {
    await close();
  }
});
