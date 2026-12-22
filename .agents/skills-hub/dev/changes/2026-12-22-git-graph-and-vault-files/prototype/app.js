"use strict";
const $ = (q) => document.querySelector(q);
const esc = (v) =>
  String(v ?? "").replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c],
  );
const icon = (n) =>
  n
    ? `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none">${icons[n]}</svg>`
    : "";
const btn = (a, label, i = "", cls = "", extra = "") =>
  `<button type="button" data-act="${a}" class="${cls}" ${extra}>${icon(i)}${label}</button>`;
const tool = (a, label, i, cls = "", extra = "") =>
  btn(a, "", i, "icon " + cls, `title="${label}" aria-label="${label}" ${extra}`);
const on = (v) => (v ? "selected" : "");
const tab = (a, title, active, i) => btn(a, title, i, on(active), `aria-pressed="${active}"`);
const doc = document.documentElement,
  dlg = $("dialog"),
  pop = $("#floating");
let state, msgTimer, anchor, restore, lastFocus;
const views = [
  ["git", "版本历史", "History"],
  ["files", "知识库", "NotebookPen"],
  ["tasks", "任务", "ListTodo"],
  ["settings", "设置", "Settings"],
  ["home", "工作台", "Home"],
];
function reset() {
  if (dlg.open) dlg.close();
  hide();
  state = { page: "git", host: "desktop", demo: "normal", ...gitData(), ...fileData(), ...workData() };
  render();
}
function toast(t) {
  const n = $("#notice");
  (dlg.open ? dlg : document.body).append(n);
  n.textContent = t;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => (n.textContent = ""), 3100);
}
function focusAction(key) {
  const match = [...document.querySelectorAll("[data-act]")].find(
    (b) => b.dataset.act === key && b.getClientRects().length,
  );
  match?.focus({ preventScroll: true });
}
function modal(title, body, cls = "", returnTo) {
  if (!dlg.open) restore = returnTo || document.activeElement?.dataset.act || lastFocus;
  hide();
  const n = $("#notice");
  if (n) document.body.append(n);
  dlg.className = cls;
  dlg.innerHTML = `<header class="line"><h2 id="modal-title" class="fill">${esc(title)}</h2>${tool("close", "关闭", "X")}</header>${body}`;
  if (!dlg.open) dlg.showModal();
  (dlg.querySelector("[autofocus]") || dlg.querySelector("button")).focus();
}
function hide(refocus = false) {
  pop.hidden = true;
  pop.innerHTML = "";
  if (anchor) anchor.setAttribute("aria-expanded", "false");
  if (refocus) anchor?.focus();
  anchor = null;
}
function place() {
  if (!anchor || pop.hidden) return;
  const r = anchor.getBoundingClientRect();
  const x = Math.max(10, Math.min(innerWidth - pop.offsetWidth - 10, r.right - pop.offsetWidth));
  const y =
    r.bottom + 6 + pop.offsetHeight < innerHeight - 10 ? r.bottom + 6 : Math.max(10, r.top - pop.offsetHeight - 6);
  pop.style.left = x + "px";
  pop.style.top = y + "px";
}
function floatAt(b, body, name, cls = "") {
  if (anchor === b) {
    hide(true);
    return;
  }
  hide();
  anchor = b;
  b.setAttribute("aria-expanded", "true");
  pop.className = cls;
  pop.setAttribute("role", "group");
  pop.setAttribute("aria-label", name);
  pop.innerHTML = body;
  pop.hidden = false;
  place();
  pop.querySelector("button,input")?.focus({ preventScroll: true });
}
new ResizeObserver(place).observe(pop);
window.addEventListener("resize", place);
document.addEventListener("pointerdown", (e) => {
  if (!pop.hidden && !pop.contains(e.target) && !anchor?.contains(e.target)) hide();
});
dlg.addEventListener("cancel", () => {
  if ($("#day")) state.backToReminder = true;
});
dlg.addEventListener("close", () => {
  if (!dlg.open) {
    const n = $("#notice");
    if (n) document.body.append(n);
    focusAction(restore);
    dlg.innerHTML = "";
    if (state.backToReminder) {
      state.backToReminder = false;
      reminders($("[data-act=reminders]"));
    }
  }
});
function render() {
  hide();
  let f = document.activeElement?.dataset.act;
  const s = state;
  const dark = doc.dataset.mode === "dark";
  $("#bar").innerHTML =
    `<img src="huhu-mark-128.png" alt="HUHU"><span class="vault">岛屿笔记</span><nav aria-label="演练模块">${views.map(([k, t, i]) => tab("go:" + k, t, k === s.page, i)).join("")}</nav>${tool("mode", dark ? "切到浅色" : "切到深色", dark ? "Sun" : "Moon")}${tool("options", "演练选项", "Ellipsis")}`;
  $("#page").innerHTML = { git: gitView, files: filesView, tasks: taskView, settings: settingsView, home: homeView }[
    s.page
  ]();
  $("#foot").innerHTML =
    `<span class="live"></span> 离线模拟 · ${s.host === "web" ? "Web" : "桌面"}${s.demo === "normal" ? "" : " · " + { readonly: "只读", error: "模拟失败", none: "无仓库", conflict: "远端分叉" }[s.demo]}<span class="fill"></span>${btn("help", "走查路线", "BookOpen")}${btn("reset", "重置", "RotateCcw")}`;
  if (f) focusAction(f);
  if (s.page === "git") revealGit();
}
function options() {
  const select = (name, values, v) =>
    `<select id="${name}" aria-label="${name}">${Object.entries(values)
      .map(([key, label]) => `<option value="${key}" ${v === key ? "selected" : ""}>${label}</option>`)
      .join("")}</select>`;
  modal(
    "演练选项",
    `<div class="pad stack">
    <label>宿主 ${select("host", { desktop: "桌面", web: "Web" }, state.host)}</label>
    <label>场景 ${select("demo", { normal: "常规", none: "无仓库", readonly: "只读", error: "模拟失败", conflict: "远端分叉" }, state.demo)}</label>
    <label>主题 ${select("theme", { claude: "Claude", notion: "Notion", apple: "Apple", vercel: "Vercel" }, doc.dataset.theme)}</label>
    <label>密度 ${select("density", { normal: "普通", compact: "紧凑", touch: "触摸" }, doc.dataset.density)}</label>
    ${btn("apply", "应用", "", "primary")}</div>`,
  );
}
function dispatch(a, b, e) {
  const [k, id, arg] = a.split(":");
  lastFocus = a;
  if (k === "go") {
    state.page = id;
    state.fromTask = false;
    render();
    return;
  }
  if (k === "close") {
    if ($("#day")) state.backToReminder = true;
    dlg.close();
    return;
  }
  if (k === "reset") {
    doc.dataset.mode = "light";
    doc.dataset.theme = "claude";
    doc.dataset.density = "normal";
    reset();
    toast("示例已重置");
    return;
  }
  if (k === "mode") {
    doc.dataset.mode = doc.dataset.mode === "light" ? "dark" : "light";
    render();
    return;
  }
  if (k === "options") {
    options();
    return;
  }
  if (k === "apply") {
    for (let key of ["host", "demo"]) state[key] = $("#" + key).value;
    for (let key of ["theme", "density"]) doc.dataset[key] = $("#" + key).value;
    dlg.close();
    render();
    return;
  }
  if (k === "help") {
    modal(
      "走查路线",
      `<div class="pad stack"><p>仅在内存中演示。不会写入仓库、系统剪贴板或磁盘。刷新或重置可从头体验。</p>
      <ol><li>版本历史 · 选合并点，切父提交，再点右侧文件。点工作区暂存、提交，再对照推送和同步。</li>
      <li>知识库 · 打开版本历史、选择文件或照片。用 Ctrl / ⌘ 或 Shift 多选，右键复制。设置中更改忽略规则后回树查看。</li>
      <li>任务 · 打开笔记，或添加提醒，拖过傍晚与夜间。</li>
      <li>设置 · 查看数据与存储四页。工作台 · 调整卡片后保存或取消。</li></ol>
      <p>右上角“…”可切换主题、密度、Web、只读、无仓库、失败与分叉场景。</p></div>`,
    );
    return;
  }
  if (k === "retry") {
    state.demo = "normal";
    if (dlg.open) dlg.close();
    render();
    toast("已恢复演练状态");
    return;
  }
  if (k === "copy") {
    modal("模拟剪贴板", `<pre class="pad">${esc(state.selected)}</pre>`);
    return;
  }
  if (!gitAction(k, id, arg, b, e) && !fileAction(k, id, arg, b, e)) workAction(k, id, arg, b, e);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (b && !b.disabled) dispatch(b.dataset.act, b, e);
});
document.addEventListener("keydown", (e) => {
  if (e.isComposing || e.keyCode === 229 || dlg.open) return;
  if (!pop.hidden) {
    if (e.key === "Escape") {
      e.preventDefault();
      hide(true);
      return;
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
      let a = [...pop.querySelectorAll("button:not(:disabled)")];
      let i = a.indexOf(document.activeElement);
      a[
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? a.length - 1
            : (i + (e.key === "ArrowDown" ? 1 : -1) + a.length) % a.length
      ]?.focus();
      e.preventDefault();
    }
    return;
  }
  if (e.shiftKey && e.key === "F10" && e.target.matches("[data-file]")) {
    e.preventDefault();
    treeMenu(e.target);
    return;
  }
  if (e.target.matches(".commit") && ["ArrowUp", "ArrowDown"].includes(e.key)) {
    e.preventDefault();
    let rows = [...document.querySelectorAll(".commit")];
    rows[rows.indexOf(e.target) + (e.key === "ArrowUp" ? -1 : 1)]?.focus();
  }
});
document.addEventListener("focusin", (e) => {
  if (anchor && e.target !== anchor && !pop.contains(e.target)) hide();
});
const canWrite = () => state.demo !== "readonly";
const locked = () => (canWrite() ? "" : "disabled");
const failure = () => state.demo === "error";
const problem = () =>
  `<div class="pad warn" role="alert">读取失败，已保留当前内容。 ${btn("retry", "重试", "RefreshCw")}</div>`;
reset();
if (location.hash === "#time") {
  state.page = "tasks";
  render();
  editTime("new");
}
