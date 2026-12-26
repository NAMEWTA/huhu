import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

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
  <div class="shell-main-body"><div class="shell-system-layout"><aside class="hu-resource-pane">
    <p class="shell-nav-module-description">本地资料库</p>
  </aside></div></div>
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
  <div id="reading" class="notes-reading-pane"><article class="markdown"><h1>笔记</h1><h2>摘要</h2></article></div>
  <div class="notes-editor-body is-split"><div class="notes-reading-pane">分栏</div></div>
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
        description: css(".shell-nav-module-description", "font-size", "line-height", "padding"),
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
        reading: css("#reading", "padding", "overflow", "min-width"),
        split: css(".is-split .notes-reading-pane", "padding"),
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
    const reading = width <= 560 ? 20 : Math.min(72, width / 20);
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
      description: ["11px", "18.15px", "0px 8px"],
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
      reading: [`30px ${reading}px 48px`, "auto", "0px"],
      split: [width <= 620 ? "22px" : "22px 26px 35px"],
      markdown: ["16px", "28.8px", "790px"],
      h1: ["27px", "600", "39.15px", "22px", "-0.35px"],
      h2: ["20px", "600", "30px", width <= 620 ? "28px" : "32px"],
      value: ["tabular-nums", "anywhere", "0px"],
    });
  }
  await info.attach("css-cascade.json", { contentType: "application/json", body: JSON.stringify(receipts, null, 2) });
  // User-selected editor zoom must also win over the old narrow-screen font sizes.
  await page.evaluate(() => document.documentElement.style.setProperty("--font-size", "17.5px"));
  await expect(page.locator(".markdown")).toHaveCSS("font-size", "20px");
});
