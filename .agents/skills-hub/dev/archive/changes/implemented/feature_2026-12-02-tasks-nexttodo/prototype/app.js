const M = TodoModel;
let data = M.seed();
const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const icon = (name) => TodoIcons[name] || "";
const selectedTask = () => M.get(data, view.selected);
const rootValue = (id) => id || "@root";
const fromValue = (id) => (id === "@root" ? null : id);
function initialView() {
  return {
    page: "next",
    folder: null,
    query: "",
    selected: null,
    nav: false,
    sidebarHidden: false,
    widths: { sidebar: 272, detail: 400 },
    tab: "list",
    closed: new Set(),
    collapsed: new Set(),
    branches: new Set(),
    filter: [],
    type: "",
    tag: "",
    quickTarget: undefined,
    drafts: {},
    pickDay: data.now.slice(0, 10),
    month: data.now.slice(0, 7),
    batch: false,
    picks: new Set(),
    graphDone: false,
    connect: false,
    from: null,
    fresh: new Set(),
  };
}
let view = initialView();
let pending = new Map(),
  modalSubmit = null,
  noticeTimer,
  scanResult = null,
  rowFocus = null;
const visualDone = (t) => !!t.done || pending.has(t.id);
const writable = () => !data.readOnly && data.loadState === "ready";
const btn = (action, label, ico = "", cls = "small", arg = "", disabled = false) =>
  `<button type="button" class="${cls}" data-action="${action}" data-id="${esc(arg)}" ${disabled ? "disabled" : ""}>${icon(ico)}${esc(label)}</button>`;
const ib = (action, label, ico, arg = "", disabled = false, cls = "icon") =>
  `<button type="button" aria-label="${esc(label)}" title="${esc(label)}" class="${cls}" data-action="${action}" data-id="${esc(arg)}" ${disabled ? "disabled" : ""}>${icon(ico)}</button>`;
const seg = (action, label, ico, arg, on) =>
  `<button type="button" aria-pressed="${on}" data-action="${action}" data-id="${esc(arg)}">${icon(ico)}${esc(label)}</button>`;
function folderMark(f) {
  if (!f) return icon("FolderOpen");
  const color = FolderColors.find(([key]) => key === f.color)?.[2] || f.color;
  return `<span class="folder-glyph" ${/^#[0-9a-f]{6}$/i.test(color) ? 'style="--folder-ink:' + color + '"' : ""}>${icon(f.icon)}</span>`;
}
const displayDay = (day) =>
  day
    ? day
        .replace(/^\d{4}-/, "")
        .replace(/^0/, "")
        .replace("-", "月") + "日"
    : "未设置";
function relativeDay(day) {
  if (day === data.now.slice(0, 10)) return "今天";
  if (day === M.plusDay(data.now.slice(0, 10), 1)) return "明天";
  if (day === M.plusDay(data.now.slice(0, 10), -1)) return "昨天";
  return displayDay(day);
}
const clockTime = (instant) => (instant ? instant.replace("T", " ") : "未设置");
const folderName = (id) => M.getFolder(data, id)?.name || "根目录";
function countIn(id) {
  return data.tasks.filter((t) => !t.done && M.within(data, t.folderId, id)).length;
}
function inFilter(t) {
  return !view.filter.length || view.filter.some((id) => M.within(data, t.folderId, id));
}
function matchesTags(t) {
  const terms = view.tag
    .trim()
    .toLowerCase()
    .split(/[\s,，]+/)
    .filter(Boolean);
  return (
    (!view.type || view.type === t.type) && terms.every((term) => t.tags.some((tag) => tag.toLowerCase() === term))
  );
}
const nextRows = () => M.sortedNext(data).filter((t) => inFilter(t) && matchesTags(t));
function renderNav() {
  const nav = (key, label, ic, count = "") =>
    `<button class="navlink ${!view.query && view.page === key ? "active" : ""}" data-action="page" data-id="${key}">${icon(ic)}${label}<span class="count">${count}</span></button>`;
  const tree = (id, depth) => {
    const f = M.getFolder(data, id),
      kids = M.children(data, id),
      key = rootValue(id);
    return `<div class="folderline ${!view.query && view.page === "folder" && view.folder === id ? "active" : ""}" style="--depth:${depth}" data-drop-folder="${esc(key)}" ${f && writable() ? 'draggable="true" data-drag-folder="' + esc(id) + '"' : ""}>
      ${kids.length ? ib("fold-folder", view.collapsed.has(key) ? "展开 " + folderName(id) : "折叠 " + folderName(id), view.collapsed.has(key) ? "ChevronRight" : "ChevronDown", key) : '<span class="fold-space"></span>'}
      <button class="navlink" data-action="folder" data-id="${esc(key)}">${folderMark(f)}<span class="truncate">${esc(folderName(id))}</span><span class="count">${countIn(id)}</span></button></div>
      ${view.collapsed.has(key) ? "" : kids.map((n) => tree(n.id, depth + 1)).join("")}`;
  };
  $("sidebar").innerHTML =
    `<div class="brand"><span class="brand-mark">${icon("ListChecks")}</span>任务${ib("nav", "返回任务列表", "X", "", "", "nav-close icon")}</div>
    <form class="search" id="search-form">${icon("Search")}<input id="search" type="search" aria-label="搜索任务" placeholder="搜索" value="${esc(view.query)}"></form>
    ${nav("next", "接下来", "ListChecks", nextRows().length)}${nav("done", "已完成", "History")}${nav("calendar", "日历", "CalendarDays")}
    <div class="navtitle"><span>分类文件夹</span>${ib("toggle-tree", "展开或收起全部文件夹", "ChevronsDownUp")}${ib("folder-new", "新建文件夹", "FolderPlus", "@root", !writable())}</div>${tree(null, 0)}`;
}
const draftKey = () => (view.page === "folder" ? "folder:" + rootValue(view.folder) : view.page);
function quickFolder() {
  if (view.quickTarget !== undefined) return view.quickTarget;
  if (view.page === "folder") return view.folder;
  return view.page === "next" && view.filter.length
    ? M.folderTree(data).find((f) => view.filter.includes(f.id))?.id || null
    : null;
}
function renderHeader() {
  const searching = !!view.query.trim(),
    f = M.getFolder(data, view.folder);
  const title = searching
    ? "搜索"
    : view.page === "folder"
      ? folderName(view.folder)
      : { next: "接下来", done: "已完成", calendar: "日历" }[view.page];
  const day = new Date(data.now.slice(0, 10) + "T12:00:00Z");
  const date = new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
    timeZone: "Asia/Taipei",
  }).format(day);
  const filterLabel = view.filter.map(folderName).slice(0, 2).join("、") + (view.filter.length > 2 ? "等" : "");
  let actions = "";
  if (!searching && view.page === "next")
    actions =
      ib(
        "filters",
        "筛选分类和任务",
        "SlidersHorizontal",
        "",
        false,
        "icon " + (view.filter.length || view.type || view.tag ? "active-filter" : ""),
      ) + (filterLabel ? btn("filters", filterLabel, "", "tag-button active-filter") : "");
  if (!searching && view.page === "folder")
    actions = `<div class="seg">${seg("tab", "列表", "List", "list", view.tab === "list")}${seg("tab", "关系图", "Network", "graph", view.tab === "graph")}</div>${ib("folder-menu", "文件夹操作", "Ellipsis", rootValue(view.folder))}`;
  if (!searching && view.page === "done") actions = ib("batch", "批量操作", "SquareCheck", "", !writable());
  if (view.batch) actions = btn("select-all", "全选 / 全不选") + btn("batch", "退出");
  $("heading").innerHTML =
    `<div class="toptools">${ib("nav", $("surface").clientWidth >= 680 && !view.sidebarHidden ? "收起任务导航" : "打开任务导航", "PanelLeft")}<span class="crumb">${searching ? "任务" : view.page === "folder" ? esc(M.path(data, f?.parent || null)) : esc(date)}</span></div>
    <div class="headingline"><h1 id="page-title" tabindex="-1">${esc(view.batch ? "已选 " + view.picks.size + " 项" : title)}</h1><div class="head-actions">${actions}</div></div>`;
  const showAdd = !searching && !view.batch && !view.connect && view.page !== "done" && data.loadState === "ready";
  const draft = view.drafts[draftKey()] || "";
  $("entry").innerHTML = showAdd
    ? `<form id="quick" class="quick"><input id="quick-title" aria-label="添加任务标题" placeholder="添加任务" value="${esc(draft)}" ${writable() ? "" : "disabled"}>
    ${ib("edit-new", "详细新建任务", "SlidersHorizontal", "", !writable())}
    ${btn("quick-target", folderName(quickFolder()), "Folder", "target", "", !writable())}
    <button class="send" aria-label="添加任务" type="submit" ${writable() && draft.trim() ? "" : "disabled"}>${icon("ArrowUp")}</button></form>`
    : "";
}
function check(t) {
  const done = visualDone(t),
    wait = !M.ready(data, t) && !done;
  const label = (pending.has(t.id) ? "撤销完成 " : done ? "重新打开 " : "完成 ") + t.title;
  return `<button class="tick" type="button" role="checkbox" aria-checked="${done}" aria-label="${esc(label)}" data-action="toggle" data-id="${esc(t.id)}" ${writable() ? "" : "disabled"}><span class="circle ${done ? "done" : wait ? "wait" : ""}">${done ? icon("Check") : ""}</span></button>`;
}
function row(t, { folder = false, calendar = "", showChain = false } = {}) {
  const done = visualDone(t),
    wait = M.whyWait(data, t),
    by = M.effective(data, t),
    unlock = M.unlocks(data, t);
  const meta = [],
    piece = (i, txt, cl = "") => meta.push(`<span class="${cl}">${icon(i)}${esc(txt)}</span>`);
  if (!folder) {
    if (view.batch) piece("Folder", M.path(data, t.folderId));
    else meta.push(btn("folder", M.path(data, t.folderId), "Folder", "path-link", rootValue(t.folderId)));
  }
  const inherited = showChain && by.id !== t.id;
  if (t.due)
    piece(
      "Clock",
      relativeDay(t.due),
      t.due < data.now.slice(0, 10) && !done ? "danger" : t.due === data.now.slice(0, 10) && !done ? "warn" : "",
    );
  if (inherited) piece("CornerDownRight", t.due ? "晚于后续" : "后续 " + relativeDay(by.due), "warn");
  if (!done && wait.waiting.length) piece("GitBranch", "等 " + wait.waiting.length + " 项");
  if (!done && wait.timed)
    piece("CalendarClock", relativeDay(t.start.slice(0, 10)) + " " + t.start.slice(11) + " 可做");
  if (!done && wait.ready && unlock.length) piece("CornerDownRight", "解锁 " + unlock.length + " 项", "good");
  if (t.type === "agent")
    piece(
      "Bot",
      M.dispatchLabel[t.dispatch] + (t.dispatch === "result" ? " · 已派发" : ""),
      t.dispatch === "unknown" ? "warn" : "",
    );
  if (calendar) piece("CalendarDays", calendar);
  const state = done ? "done" : wait.ready ? "" : "wait",
    step = showChain ? M.step(data, t) : "";
  const title = `<span class="rowtitle"><b class="truncate">${esc(t.title)}</b>${step ? "<small>" + step + "</small>" : ""}</span>`;
  const pick = view.picks.has(t.id),
    operation = view.batch ? "choose" : "open";
  const hasAfter = M.nextTasks(data, t.id).some((n) => !n.done);
  return `<div class="taskrow ${state} ${t.id === view.selected || pick ? "selected" : ""} ${view.fresh.has(t.id) ? "fresh" : ""}" data-row="${esc(t.id)}" ${folder && !view.batch && writable() ? 'draggable="true" data-drag-task="' + esc(t.id) + '"' : ""}>
    ${view.batch ? ib("choose", (pick ? "取消选择 " : "选择 ") + t.title, pick ? "SquareCheck" : "Plus", t.id) : check(t)}
    <div class="row-body"><button type="button" class="openrow" data-action="${operation}" data-id="${esc(t.id)}">${title}</button><div class="meta">${meta.join("")}</div></div>
    ${showChain && hasAfter ? ib("chain", (view.branches.has(t.id) ? "收起后续 " : "展开后续 ") + t.title, "ChevronDown", t.id, false, "icon chain-toggle " + (view.branches.has(t.id) ? "unfolded" : "")) : ""}
    </div>${showChain && view.branches.has(t.id) ? chain(t) : ""}`;
}
function chain(t) {
  const rows = M.ordered(data, M.descendants(data, t)),
    unlocked = M.unlocks(data, t);
  const shown = view.branches.has("all:" + t.id) ? rows : rows.slice(0, 8);
  return (
    shown
      .map((n) => {
        const others = n.before.filter(
          (id) => id !== t.id && !M.get(data, id)?.done && !rows.some((r) => r.id === id),
        );
        const reason = unlocked.includes(n)
          ? "完成后可做"
          : others.length
            ? "另需 " + (others.length === 1 ? M.get(data, others[0])?.title : others.length + " 项")
            : M.whyWait(data, n).timed
              ? clockTime(n.start)
              : n.due
                ? relativeDay(n.due)
                : "等待前置";
        return `<div class="chainline ${view.selected === n.id ? "selected" : ""}"><button data-action="open" data-id="${esc(n.id)}">${icon("CornerDownRight")}<span class="truncate">${esc(n.title)}</span></button><small class="${unlocked.includes(n) ? "good" : "muted"}">${esc(reason)}</small></div>`;
      })
      .join("") +
    (rows.length > shown.length
      ? btn("chain-more", "还有 " + (rows.length - shown.length) + " 项", "", "textbtn", t.id)
      : "")
  );
}
function group(key, label, contents, count, cl = "", defaultClosed = false) {
  const hidden = defaultClosed ? !view.closed.has(key) : view.closed.has(key);
  return `<section><h2><button class="group-title ${cl}" data-action="fold" data-id="${esc(key)}" aria-expanded="${!hidden}">${esc(label)}${hidden ? "<small>" + count + " 项</small>" : ""}${icon(hidden ? "ChevronRight" : "ChevronDown")}</button></h2>
    ${hidden ? "" : '<div class="groupbox">' + contents + "</div>"}</section>`;
}
const empty = (msg, extra = "") => `<div class="empty"><p>${esc(msg)}</p>${extra}</div>`;
function nextPage() {
  const rows = nextRows();
  if (!rows.length)
    return empty(
      view.filter.length || view.type || view.tag ? "这些条件下暂时没有可做的任务。" : "现在没有可做的任务。",
      view.filter.length || view.type || view.tag ? btn("clear-filters", "看全部", "", "textbtn") : "",
    );
  return M.groups
    .map((name, i) => {
      const list = rows.filter((t) => M.bucket(data, t) === name);
      return list.length
        ? group(
            "next-" + i,
            name,
            list.map((t) => row(t, { showChain: true })).join(""),
            list.length,
            ["danger", "warn"][i] || "",
          )
        : "";
    })
    .join("");
}
function donePage() {
  const rows = data.tasks
    .filter((t) => t.done)
    .sort((a, b) => b.done.localeCompare(a.done) || a.id.localeCompare(b.id));
  return (
    [...new Set(rows.map((t) => t.done.slice(0, 10)))]
      .map((d) => {
        const day = rows.filter((t) => t.done.startsWith(d));
        return group("done-" + d, relativeDay(d) + " · " + d, day.map((t) => row(t)).join(""), day.length);
      })
      .join("") || empty("暂无已完成的任务。")
  );
}
function folderRows() {
  const all = data.tasks.filter((t) => t.folderId === view.folder);
  return [
    ...M.ordered(
      data,
      all.filter((t) => !t.done),
    ),
    ...all.filter((t) => t.done).sort((a, b) => b.done.localeCompare(a.done)),
  ];
}
function folderPage() {
  if (view.tab === "graph" && !view.batch) return graphPage();
  const children = M.children(data, view.folder),
    list = folderRows(),
    open = list.filter((t) => !t.done),
    done = list.filter((t) => t.done);
  const folders = children
    .map((f) => btn("folder", f.name + "　" + countIn(f.id), f.icon, "folderchild", f.id, view.batch))
    .join("");
  const prefix = children.length
    ? group("folders-" + rootValue(view.folder), "子文件夹", folders, children.length)
    : "";
  const rails = open.length ? folderRails(open) : "";
  return (
    prefix +
      rails +
      (done.length
        ? group(
            "ended-" + rootValue(view.folder),
            "已完成",
            done.map((t) => row(t, { folder: true })).join(""),
            done.length,
            "",
            true,
          )
        : "") || empty("这个文件夹是空的，可以从上方添加任务。")
  );
}
function meaningfulEdges(rows) {
  const ids = new Set(rows.map((t) => t.id)),
    edges = [];
  for (const b of rows)
    for (const a of b.before) {
      if (!ids.has(a)) continue;
      const redundant = b.before.some(
        (other) =>
          other !== a && ids.has(other) && M.descendants(data, M.get(data, a), false).some((t) => t.id === other),
      );
      if (!redundant) edges.push([a, b.id]);
    }
  return edges;
}
function folderRails(rows) {
  const edges = meaningfulEdges(rows),
    positions = new Map(rows.map((t, i) => [t.id, i]));
  const ranges = [],
    lanes = [];
  for (const [a, b] of edges) {
    const start = positions.get(a),
      end = positions.get(b);
    let lane = ranges.findIndex((r) => r.end <= start || r.a === a);
    if (lane < 0) lane = ranges.length;
    ranges[lane] = { end: Math.max(end, ranges[lane]?.a === a ? ranges[lane].end : 0), a };
    lanes.push([a, b, lane]);
  }
  const maximum = $("surface").clientWidth < 680 ? 3 : 5,
    dense = ranges.length > maximum;
  const note = dense ? btn("tab", "依赖较多，查看关系图", "Network", "textbtn", "graph") : "";
  const list = rows.map((t) => row(t, { folder: true })).join("");
  return group(
    "active-" + rootValue(view.folder),
    "未完成",
    note +
      `<div class="railbox" style="position:relative" data-lanes="${esc(JSON.stringify(dense ? [] : lanes))}">${list}<svg class="wires" aria-hidden="true"></svg></div>`,
    rows.length,
  );
}
function graphPage() {
  const member = data.tasks.filter((t) => t.folderId === view.folder && (view.graphDone || !t.done));
  const ids = new Set(member.map((t) => t.id)),
    all = new Set(member);
  member.forEach((t) =>
    [...t.before.map((id) => M.get(data, id)), ...M.nextTasks(data, t.id)].forEach((n) => {
      if (n && (view.graphDone || !n.done)) all.add(n);
    }),
  );
  const nodes = M.ordered(data, [...all]),
    edges = meaningfulEdges(nodes),
    levels = new Map(),
    counts = new Map();
  const vertical = $("surface").clientWidth < 680,
    selected = selectedTask();
  const related = new Set();
  if (selected) {
    const visit = (t, up) => {
      const ns = up ? t.before.map((id) => M.get(data, id)).filter(Boolean) : M.nextTasks(data, t.id);
      for (const n of ns) {
        related.add(n.id);
        visit(n, up);
      }
    };
    visit(selected, true);
    visit(selected, false);
    related.add(selected.id);
  }
  const boxes = nodes
    .map((t) => {
      const level = 1 + Math.max(0, ...edges.filter((e) => e[1] === t.id).map((e) => levels.get(e[0]) || 0));
      levels.set(t.id, level);
      const index = (counts.get(level) || 0) + 1;
      counts.set(level, index);
      const state = t.done ? "done" : M.ready(data, t) ? "" : "wait";
      return `<button class="graphnode ${state} ${ids.has(t.id) ? "" : "outside"} ${view.selected === t.id || view.from === t.id ? "active" : ""} ${selected && nodes.includes(selected) && !related.has(t.id) ? "dim" : ""}" style="grid-column:${vertical ? index : level};grid-row:${vertical ? level : index}" data-node="${t.id}" data-action="node" data-id="${t.id}"><b>${esc(t.title)}</b><small>${esc(!ids.has(t.id) ? M.path(data, t.folderId) : t.done ? "已完成" : M.ready(data, t) ? "可做" : "等待")}</small></button>`;
    })
    .join("");
  return `<div class="row-actions">${btn("connect", view.connect ? "结束连线" : "连线", "GitBranch", "small", "", !writable())}${btn("graph-done", view.graphDone ? "隐藏已完成" : "显示已完成", "CheckCheck")}</div>
    ${view.connect ? '<p role="status" class="aux">' + (view.from ? "再选后续任务" : "先选前置任务") + "</p>" : ""}
    ${nodes.length ? '<div class="graphwrap"><div class="graphboard" data-edges="' + esc(JSON.stringify(edges)) + '"><svg class="edges" aria-hidden="true"></svg>' + boxes + "</div></div>" : empty("这个文件夹还没有可显示的节点。")}
    ${edges.length ? "<details><summary>查看连线（" + edges.length + "）</summary>" + edges.map(([a, b]) => '<div class="canvaslink">' + esc(M.get(data, a).title + " → " + M.get(data, b).title) + ib("unlink", "移除这条连线", "X", a + "|" + b, !writable()) + "</div>").join("") + "</details>" : ""}`;
}
function calendarPage() {
  const [y, m] = view.month.split("-").map(Number),
    first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7,
    days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  let cells =
    ["一", "二", "三", "四", "五", "六", "日"].map((d) => "<small>" + d + "</small>").join("") +
    "<span></span>".repeat(offset);
  for (let n = 1; n <= days; n++) {
    const d = view.month + "-" + String(n).padStart(2, "0"),
      due = data.tasks.some((t) => t.due === d),
      done = data.tasks.some((t) => t.done.startsWith(d));
    cells += `<button class="${d === view.pickDay ? "chosen" : ""}" data-action="day" data-id="${d}" aria-label="${d}${due ? " 有截止" : ""}${done ? " 有完成" : ""}">${n}<span class="dots">${due ? "<i></i>" : ""}${done ? '<i class="finished"></i>' : ""}</span></button>`;
  }
  const day = data.tasks.filter((t) => t.due === view.pickDay || t.done.startsWith(view.pickDay));
  return `<div class="calendar card"><div class="cal-head">${ib("month", "上月", "ChevronLeft", "-1")}<strong>${y} 年 ${m} 月</strong>${btn("cal-today", "今天")}${ib("month", "下月", "ChevronRight", "1")}</div><div class="monthgrid">${cells}</div></div>
    ${day.length ? group("cal-" + view.pickDay, view.pickDay, day.map((t) => row(t, { calendar: [t.due === view.pickDay ? "截止" : "", t.done.startsWith(view.pickDay) ? "完成" : ""].filter(Boolean).join(" · ") })).join(""), day.length) : empty(view.pickDay + " 没有截止或完成的任务。")}`;
}
function searchPage() {
  const terms = view.query.trim().toLowerCase().split(/\s+/);
  const hits = data.tasks
    .filter((t) =>
      terms.every((term) => (t.title + " " + t.body + " " + M.path(data, t.folderId)).toLowerCase().includes(term)),
    )
    .sort((a, b) => Number(!!a.done) - Number(!!b.done));
  return hits.length
    ? group("hits", "搜索结果", hits.map((t) => row(t)).join(""), hits.length)
    : empty("没有找到“" + view.query + "”。", btn("search-clear", "清除搜索", "", "textbtn"));
}
function renderList() {
  $("scroll").setAttribute("aria-busy", String(data.loadState === "loading"));
  if (data.loadState !== "ready") {
    $("scroll").innerHTML =
      data.loadState === "loading"
        ? empty("正在读取任务…")
        : empty("任务读取失败。", btn("retry-load", "重新读取", "", "action"));
    return;
  }
  const batch = view.batch
    ? `<div class="bulkbar">${btn("bulk-done", view.page === "done" || ([...view.picks].length && [...view.picks].every((id) => M.get(data, id)?.done)) ? "重开" : "完成", "", "small", "", !view.picks.size)}
    ${view.page === "folder" ? btn("bulk-chain", "按顺序串联", "", "small", "", view.picks.size < 2) + btn("bulk-move", "移动", "", "small", "", !view.picks.size) : ""}
    ${btn("bulk-delete", "删除", "", "small danger", "", !view.picks.size)}</div>`
    : "";
  $("scroll").innerHTML =
    batch +
    (view.query.trim()
      ? searchPage()
      : { next: nextPage, done: donePage, folder: folderPage, calendar: calendarPage }[view.page]());
}
const section = (title, body, action = "") =>
  `<section class="dsection"><div class="dlabel"><h3>${esc(title)}</h3>${action}</div><div class="card">${body}</div></section>`;
const prop = (name, value, ico, action = "", id = "", disabled = false) =>
  action
    ? `<button class="prop" data-action="${action}" data-id="${esc(id)}" ${disabled ? "disabled" : ""}>${icon(ico)}${esc(name)}<span class="val">${esc(value)}</span></button>`
    : `<div class="prop">${icon(ico)}${esc(name)}<span class="val">${esc(value)}</span></div>`;
function renderDetail() {
  const t = selectedTask(),
    detail = $("detail");
  detail.hidden = !t || data.loadState !== "ready";
  if (detail.hidden) {
    detail.innerHTML = "";
    return;
  }
  const wait = M.whyWait(data, t),
    state = t.done ? "已完成" : pending.has(t.id) ? "待提交" : wait.ready ? "可做" : "等待",
    ro = !writable();
  const by = M.effective(data, t),
    links = (rows, pred) =>
      rows
        .map(
          (n) =>
            `<div class="canvaslink">${btn("open", n.title, "CornerDownRight", "textbtn", n.id)}${ib("unlink", "移除关联 " + n.title, "X", pred ? n.id + "|" + t.id : t.id + "|" + n.id, ro)}</div>`,
        )
        .join("");
  const agent =
    t.type === "agent" || t.prior
      ? section(
          "Agent 执行",
          prop("派发标记", M.dispatchLabel[t.dispatch], "Bot") +
            (t.prior ? prop("上一版输入", M.dispatchLabel[t.prior], "History") : "") +
            prop("最早派发", clockTime(t.earliest), "CalendarClock", "edit", t.id, ro) +
            prop("执行资格", M.eligibility(data, t), "Info") +
            '<div class="pad stack">' +
            (t.history.length ? "<small>" + t.history.map(esc).join("<br>") + "</small>" : "") +
            btn("dispatch", "派发给 Agent", "Send", "action", t.id, ro || M.eligibility(data, t) !== "可派发") +
            (t.dispatch === "unknown" || t.prior === "unknown"
              ? btn("inspect", "核对原回执", "History", "small", t.id, ro)
              : "") +
            "</div>",
        )
      : "";
  const reminders = t.reminders
    .map(
      (r) =>
        `<div class="canvaslink"><span>${esc(clockTime(r.at))} · ${r.sent ? "已递送" : r.paused ? "已暂停" : t.done ? "任务已完成" : "待触发"}</span>${ib("reminder-edit", "管理提醒", "Pencil", t.id + "|" + r.id, ro || r.sent)}</div>`,
    )
    .join("");
  const tags = t.tags.length ? t.tags.map((tag) => '<span class="chip">#' + esc(tag) + "</span>").join(" ") : "";
  const refs = [...new Set([...t.body.matchAll(/\[\[([^\]\n]+)\]\]/g)].map((m) => m[1]))];
  detail.innerHTML = `<div class="detail-head">${check(t)}<div class="detail-name"><h2>${esc(t.title)}</h2><span class="dstate ${wait.ready ? "" : "wait"}">${state}</span><span class="aux">${t.type === "agent" ? "Agent 任务" : "人工任务"}</span></div>${ib("close-detail", "关闭详情", "X")}</div>
    <div class="card">${prop("分类", M.path(data, t.folderId), "Folder", "folder", rootValue(t.folderId))}${prop("可做时间", clockTime(t.start), "CalendarClock", "edit", t.id, ro)}${prop("截止", t.due || "未设置", "CalendarDays", "edit", t.id, ro)}
    ${prop("提醒", t.reminders.length ? t.reminders.length + " 个计划" : "未设置", "Bell", "reminder", t.id, ro || !!t.done)}</div>
    ${by.id !== t.id && !t.done ? '<p class="aux warn pad">后续「' + esc(by.title) + "」" + esc(relativeDay(by.due)) + "截止</p>" : ""}
    ${section("描述", '<div class="notes pad">' + esc(t.body || "暂无描述") + "</div>", btn("edit", "编辑", "Pencil", "small", t.id, ro))}
    ${refs.length ? section("相关资源", refs.map((path) => btn("resource", path, "Paperclip", "textbtn", path)).join("")) : ""}
    ${tags ? '<div class="dbuttons">' + tags + "</div>" : ""}
    ${section("前置", links(t.before.map((id) => M.get(data, id)).filter(Boolean), true) + btn("link-before", "添加前置", "Plus", "textbtn", t.id, ro))}
    ${section("后续", links(M.nextTasks(data, t.id), false) + btn("link-after", "添加后续", "Plus", "textbtn", t.id, ro))}
    ${section("提醒计划", reminders + btn("reminder", "添加提醒", "Bell", "textbtn", t.id, ro || !!t.done))}
    ${agent}
    ${section("活动", prop("创建来源", t.source, "Inbox") + (t.done ? prop("完成于", clockTime(t.done), "CheckCheck") : "") + t.comments.map((c) => '<p class="pad">' + esc(c) + "</p>").join("") + btn("comment", "添加评论", "MessageSquare", "textbtn", t.id, ro))}
    <div class="dbuttons">${btn("move-one", "移动", "FolderInput", "small", t.id, ro)}${btn("duplicate", "复制任务", "Copy", "small", t.id, ro)}${btn("delete-one", "删除", "Trash2", "small danger", t.id, ro)}</div>`;
}
function drawLines() {
  function path(d, color) {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", color);
    p.setAttribute("stroke-width", "1.7");
    return p;
  }
  const box = document.querySelector(".graphboard");
  if (box?.offsetWidth) {
    const r = box.getBoundingClientRect(),
      vertical = $("surface").clientWidth < 680,
      svg = box.querySelector("svg.edges");
    svg.replaceChildren();
    for (const [a, b] of JSON.parse(box.dataset.edges)) {
      const x = box.querySelector('[data-node="' + a + '"]').getBoundingClientRect(),
        y = box.querySelector('[data-node="' + b + '"]').getBoundingClientRect();
      const sx = (vertical ? x.left + x.width / 2 : x.right) - r.left,
        sy = (vertical ? x.bottom : x.top + x.height / 2) - r.top;
      const ex = (vertical ? y.left + y.width / 2 : y.left) - r.left,
        ey = (vertical ? y.top : y.top + y.height / 2) - r.top;
      svg.append(
        path(
          vertical
            ? "M" + sx + " " + sy + " V" + (sy + ey) / 2 + " H" + ex + " V" + ey
            : "M" + sx + " " + sy + " H" + (sx + ex) / 2 + " V" + ey + " H" + ex,
          "var(--success-text)",
        ),
      );
    }
  }
  for (const box of document.querySelectorAll(".railbox")) {
    if (!box.offsetWidth || view.batch) continue;
    const svg = box.querySelector("svg.wires"),
      r = box.getBoundingClientRect();
    svg.replaceChildren();
    for (const [a, b, lane] of JSON.parse(box.dataset.lanes)) {
      const circle = (id) => box.querySelector('[data-row="' + id + '"] .circle')?.getBoundingClientRect();
      const x = circle(a),
        y = circle(b);
      if (!x || !y) continue;
      const sx = x.left + x.width / 2 - r.left,
        sy = x.bottom - r.top,
        ey = y.top - r.top,
        lx = Math.max(2, sx - lane * 6);
      svg.append(
        path(
          "M" +
            sx +
            " " +
            sy +
            " Q" +
            lx +
            " " +
            sy +
            " " +
            lx +
            " " +
            (sy + 4) +
            " V" +
            (ey - 4) +
            " Q" +
            lx +
            " " +
            ey +
            " " +
            sx +
            " " +
            ey,
          M.ready(data, M.get(data, a)) ? "var(--success-text)" : "var(--line-strong)",
        ),
      );
    }
  }
}
const columnBounds = { sidebar: [200, 272, 400], detail: [320, 400, 600] };
function sizeColumns() {
  const width = $("surface").clientWidth;
  if (width < 980) return;
  const hasDetail = !$("detail").hidden;
  const room = width - 320;
  const leftMax = Math.min(400, room - (hasDetail ? 320 : 0));
  const left = view.sidebarHidden ? 0 : Math.min(leftMax, view.widths.sidebar);
  const rightMax = Math.min(600, room - left);
  const right = hasDetail ? Math.min(rightMax, view.widths.detail) : 0;
  for (const [name, value, max] of [
    ["sidebar", left, leftMax],
    ["detail", right, rightMax],
  ]) {
    $("layout").style.setProperty("--" + name + "-width", value + "px");
    const edge = $(name + "-edge");
    edge.setAttribute("aria-valuenow", String(value || columnBounds[name][1]));
    edge.setAttribute("aria-valuemax", String(max));
  }
}
function render() {
  const detail = selectedTask(),
    layout = $("layout");
  layout.className = [
    detail && data.loadState === "ready" ? "with-detail" : "",
    view.nav ? "nav-open" : "",
    view.sidebarHidden ? "sidebar-hidden" : "",
  ].join(" ");
  renderNav();
  renderHeader();
  renderList();
  renderDetail();
  sizeColumns();
  $("theme").innerHTML = icon(document.documentElement.dataset.mode === "dark" ? "Sun" : "Moon");
  requestAnimationFrame(drawLines);
}
