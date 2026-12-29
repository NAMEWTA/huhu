"use strict";
// An offline preview only. The real workbench module lives in plugins/tools.
function newToolsDemo() {
  return {
    app: "books",
    tab: "ocr",
    layout: false,
    page: 0,
    file: false,
    query: "site:example.test 城市步道",
    content: false,
    result: null,
  };
}
let hub = newToolsDemo();
const productNames = { books: "事务所账务", tools: "工具" };
function moduleRail() {
  const active = hub.app;
  const modules = { book: "books", tools: "tools" };
  const short = { books: "账务", tools: "工具" };
  const list = [...passive.slice(0, 3), ["book", productNames.books], ...passive.slice(3)];
  $("rail").innerHTML =
    list
      .map(([ic, name]) => {
        const app = modules[ic];
        if (!app)
          return (
            '<button class="rail-button" disabled data-passive aria-label="' +
            name +
            '（框架示意）" title="' +
            name +
            '（框架示意）">' +
            I(ic) +
            "</button>"
          );
        return (
          '<button class="rail-button" data-a="hub:' +
          app +
          '" title="' +
          name +
          '" aria-label="' +
          name +
          '" ' +
          (app === active ? 'aria-current="page"' : "") +
          ">" +
          I(ic) +
          (app === active ? "<small>" + short[app] + "</small>" : "") +
          "</button>"
        );
      })
      .join("") +
    '<span class="grow"></span>' +
    (active === "books" ? icon("nav:chart", "账套设置", "settings", "rail-button") : "");
  const tabs = $("app-tabs");
  if (tabs.dataset.current !== active) {
    tabs.dataset.current = active;
    tabs.innerHTML = Object.entries(productNames)
      .map(
        ([app, name]) =>
          `<button class="shell-tab" data-a="hub:${app}" ${active === app ? 'aria-current="page"' : ""}>${I(app === "books" ? "book" : app)}${name}</button>`,
      )
      .join("");
  }
  $("module-title").textContent = productNames[active];
  document.querySelector(".hu-app").dataset.module = active;
  $("module-shortcut").textContent =
    active === "books"
      ? st.section === "work"
        ? "↑ ↓ 选择资料　Ctrl + Enter 保存草稿"
        : "Ctrl K 切换账套"
      : "仅用合成样本 · 不联网";
}
function moduleHeader(title, sub, commands) {
  $("page-head").innerHTML =
    '<div class="page-left"><h1>' +
    title +
    '</h1><p class="subtitle">' +
    sub +
    '</p></div><div class="page-actions">' +
    commands +
    "</div>";
}
function renderModule() {
  moduleRail();
  if (hub.app === "books") return false;
  $("work").dataset.pane = "page";
  $("footerbook").textContent = "工具 · DeepSeek 离线示意";
  const scan = hub.tab === "ocr";
  $("sections").innerHTML =
    '<div class="nav-heading">工具</div>' +
    [
      ["ocr", "OCR 文字识别", "scan"],
      ["search", "WebSearch", "search"],
    ]
      .map(
        ([id, label, ic]) =>
          `<button data-a="hub:${id}" ${id === hub.tab ? 'aria-current="page"' : ""}>${I(ic)}${label}</button>`,
      )
      .join("");
  moduleHeader("工具", "DeepSeek · 离线预览", b("hub:reset", "清空样例", "secondary"));
  $("toolbar").innerHTML =
    b("hub:ocr", "OCR 文字识别", scan ? "primary" : "secondary", "scan") +
    b("hub:search", "WebSearch", scan ? "secondary" : "primary", "search");
  const pages = ["清风城市步道开放指南\n服务中心开放时间 08:30–17:00。", "沿河步道\n全长 3.2 公里，设有三处饮水点。"];
  const page = pages[hub.page];
  const raw = hub.layout ? "<｜ref｜>Text<｜/ref｜><｜box｜>[[80, 90, 904, 218]]<｜/box｜>\n" + page : page;
  const sample =
    `<div class="service-row">
    <div class="service-info"><h3>城市步道指南.pdf</h3><p>两页合成文档，不读取本地文件</p></div>
    <label>识别模式 <select id="tool-layout"><option value="text">文字识别</option><option value="layout" ${hub.layout ? "selected" : ""}>版面识别</option></select></label>
    ${b("hub:run", "识别样例", "primary", "scan")}
  </div>` +
    (hub.file
      ? `<div class="service-row"><div class="service-info"><h3>第 ${hub.page + 1} 页 / 2</h3>
    <pre class="tool-excerpt">${enc(raw)}</pre></div>
    ${b("hub:page", hub.page ? "上一页" : "下一页", "secondary", hub.page ? "left" : "right")}</div>`
      : "");
  const search =
    `<div class="service-row">
    <label class="service-info field">搜索词<input type="search" id="tool-query" value="${enc(hub.query)}" maxlength="10000"></label>
    <label class="checkline"><input id="tool-content" type="checkbox" ${hub.content ? "checked" : ""}>获取网页正文</label>
    ${b("hub:run", "搜索样例", "primary", "search")}
  </div>` +
    (hub.result
      ? `<div class="service-row"><div class="service-info">
    <h3>${enc(hub.result.query)} · 1 条合成结果</h3>
    <p>example.test · 城市步道开放指南</p>
    <p>沿河步道开放时间和沿线设施一览。</p>
    ${hub.result.content ? '<details><summary>网页正文</summary><pre class="tool-excerpt">' + enc(pages.join("\n")) + "</pre></details>" : ""}
  </div></div>`
      : "");
  $("workspace").innerHTML = `<div class="service-page"><section class="service-block">
    <h2>${scan ? "OCR 文字识别" : "WebSearch 网页搜索"}</h2>
    <div class="service-row"><div class="service-info"><h3>DeepSeek API Key</h3>
      <p>演示使用固定样例，不接收密钥，不向外发送内容。实际调用请在 HUHU 插件中心启用“工具”。</p></div>${badge("离线样例")}</div>
    ${scan ? sample : search}
  </section></div>`;
  if (scan)
    $("tool-layout").onchange = (event) => {
      hub.layout = event.target.value === "layout";
      hub.file = false;
      render();
      $("tool-layout").focus();
    };
  else {
    $("tool-content").onchange = (event) => {
      hub.content = event.target.checked;
    };
    $("tool-query").oninput = (event) => {
      hub.query = event.target.value;
    };
    $("tool-query").onkeydown = (event) => {
      if (!event.isComposing && event.key === "Enter") hubAction("run");
    };
  }
  return true;
}
function hubAction(action) {
  if (action === "books" || action === "tools") {
    if (action === hub.app) return;
    return guard(() => {
      hub.app = action;
      $("workspace").scrollTop = 0;
      render();
      $("work").focus({ preventScroll: true });
    });
  }
  if (action === "reset") hub = { ...newToolsDemo(), app: "tools", tab: hub.tab };
  if (action === "ocr" || action === "search") hub.tab = action;
  if (action === "page") hub.page = 1 - hub.page;
  if (action === "run") {
    if (hub.tab === "ocr") {
      hub.page = 0;
      hub.file = true;
    } else if (!hub.query.trim()) {
      $("tool-query").focus();
      return msg("请输入搜索词。", true);
    } else hub.result = { query: hub.query, content: hub.content };
  }
  render();
  document.querySelector('#work [data-a="hub:' + action + '"]')?.focus({ preventScroll: true });
}
