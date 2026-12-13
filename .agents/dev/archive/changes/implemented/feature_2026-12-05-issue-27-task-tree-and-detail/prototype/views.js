"use strict";

const $ = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";

function el(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) if (value !== null && value !== undefined) {
    element.setAttribute(name, value);
  }
  element.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined));
  return element;
}

function svgEl(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

function icon(name, size = 16) {
  const image = svgEl("svg", {
    class: "icon", width: size, height: size, viewBox: "0 0 24 24", fill: "none",
    stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true",
  });
  image.append(svgEl("use", { href: "#icon-" + name }));
  return image;
}

function button(label, action, options = {}) {
  const { glyph, glyphSize, iconOnly = false, className = "hu-btn", attrs = {}, key } = options;
  const element = el("button", {
    type: "button",
    class: className + (iconOnly ? " icon-button" : ""),
    "aria-label": iconOnly ? label : null,
    title: iconOnly ? label : null,
    "data-focus": key,
    ...attrs,
  }, glyph ? icon(glyph, glyphSize) : null, iconOnly ? null : label);
  element.addEventListener("click", action);
  return element;
}

function setIcon(id, label, glyph) {
  const element = $(id);
  element.setAttribute("aria-label", label);
  element.title = label;
  element.replaceChildren(icon(glyph));
}

function selectField(id, choices, value, attrs = {}) {
  const select = el("select", { id, ...attrs });
  populateSelect(select, choices, value);
  return select;
}

function populateSelect(select, choices, value) {
  select.replaceChildren(...choices.map(([key, label]) => el("option", { value: key }, label)));
  select.value = value;
}

function field(label, control, help) {
  const labelElement = el("label", { for: control.id }, label);
  if (!help) return el("div", { class: "field" }, labelElement, control);
  const helpId = control.id + "-help";
  control.setAttribute("aria-describedby", helpId);
  return el("div", { class: "field" }, labelElement, el("small", { id: helpId }, help), control);
}

function chip(label, slot, action, attributes = {}) {
  const children = [el("span", { class: "chip-dot", "aria-hidden": "true" }), el("span", {}, label)];
  const node = action
    ? el("button", { type: "button", class: "task-chip folder-chip", ...attributes }, children)
    : el("span", { class: "task-chip", ...attributes }, children);
  if (action) node.addEventListener("click", action);
  applyColor(node, slot);
  return node;
}

function sharedFolderNames(tasks) {
  const identities = new Map();
  for (const { folderId } of tasks) {
    const folder = data.folders.find(({ id }) => id === folderId);
    if (!folder) continue;
    if (!identities.has(folder.name)) identities.set(folder.name, new Set());
    identities.get(folder.name).add(folderId);
  }
  return new Set([...identities].filter(([, ids]) => ids.size > 1).map(([name]) => name));
}

function folderChip(task, { short = true, duplicates = new Set(), key } = {}) {
  const folder = data.folders.find(({ id }) => id === task.folderId);
  const actualPath = pathLabel(data.folders, task.folderId, "未分类");
  const label = short && folder && !duplicates.has(folder.name) ? folder.name : actualPath;
  return chip(label, folder?.color, () => selectFolder(task.folderId, { badge: true }), {
    title: actualPath,
    "aria-label": "定位分类 " + actualPath,
    "data-folder-id": task.folderId,
    "data-focus": key,
  });
}

function tagChip(name) {
  return chip("#" + name, tagColor(name), null, { "data-kind": "tag" });
}

function renderTree(parentId = ROOT, depth = 0) {
  const root = parentId === ROOT;
  const folder = data.folders.find(({ id }) => id === parentId);
  const name = root ? "根目录" : folder.name;
  const label = pathLabel(data.folders, parentId);
  const children = data.folders.filter((entry) => entry.parentId === parentId);
  const expanded = !folded.has(parentId);
  const active = route.page === "folder" && route.folderId === parentId && !searchQuery();
  const count = tasksInFolder(data, parentId).filter(({ status }) => status !== "done").length;
  const glyph = el("span", { class: "tasks-folder-glyph" }, icon(root ? "Database" : active ? "FolderOpen" : "Folder", 17));
  applyColor(glyph, folder?.color);
  const select = button("", () => selectFolder(parentId), {
    className: "tasks-navlink",
    key: "folder:" + parentId,
    attrs: { "aria-current": active ? "page" : null, "aria-label": label, title: label },
  });
  select.append(glyph, el("span", { class: "tasks-truncate" }, name), el("span", { class: "tasks-count", "aria-label": count + " 项未完成" }, String(count)));
  const toggle = children.length ? button((expanded ? "折叠 " : "展开 ") + label, () => {
    if (!folded.delete(parentId)) folded.add(parentId);
    renderNav();
  }, {
    glyph: expanded ? "ChevronDown" : "ChevronRight",
    glyphSize: 14, className: "tool folder-toggle", iconOnly: true, key: "fold:" + parentId,
    attrs: { "aria-expanded": String(expanded), "aria-controls": "subtree-" + parentId },
  }) : el("span", { class: "tasks-fold-space" });
  const menu = button("分类菜单 " + label, () => showFolderMenu(parentId), {
    glyph: "Ellipsis", glyphSize: 14, iconOnly: true, className: "tool tasks-folder-more",
    key: "folder-menu:" + parentId, attrs: { "aria-haspopup": "dialog", disabled: readOnly ? "" : null },
  });
  const line = el("div", { class: "tasks-folderline" + (active ? " active" : ""), "data-folder-id": parentId }, toggle, select, menu);
  line.style.setProperty("--depth", Math.min(depth, 8));
  line.addEventListener("contextmenu", (event) => {
    if (readOnly) return;
    event.preventDefault();
    menu.focus();
    showFolderMenu(parentId);
  });
  const branch = el("li", {}, line);
  if (children.length) branch.append(el("ul", {
    class: "tasks-tree", id: "subtree-" + parentId, hidden: expanded ? null : "",
  }, expanded ? children.map((child) => renderTree(child.id, depth + 1)) : []));
  return branch;
}

function renderNav() {
  withFocus(() => {
    $("task-nav-pages").replaceChildren(...[
      ["next", "接下来", "ListChecks"], ["completed", "已完成", "History"], ["calendar", "日历", "CalendarDays"],
    ].map(([page, label, glyph]) => {
      const active = route.page === page && !searchQuery();
      const entry = button(label, () => selectPage(page), {
        glyph, className: "tasks-navlink" + (active ? " active" : ""), key: "page:" + page,
        attrs: { "aria-current": active ? "page" : null },
      });
      if (page === "next") entry.append(el("span", { class: "tasks-count" }, String(nextTasks(data).length)));
      return entry;
    }));
    $("folder-tree").replaceChildren(renderTree());
    $("new-folder").disabled = readOnly;
    const hasExpanded = parentFolders().some((id) => !folded.has(id));
    setIcon("toggle-folders", hasExpanded ? "折叠所有分类" : "展开所有分类", hasExpanded ? "ChevronsDownUp" : "ChevronsUpDown");
  });
}

function checkedBox(task) {
  const check = el("input", {
    type: "checkbox", "aria-label": "选择 " + task.title, "data-focus": "pick:" + task.id,
    disabled: canWrite(task) ? null : "",
  });
  check.checked = picked.has(task.id);
  check.addEventListener("change", () => {
    if (check.checked) picked.add(task.id);
    else picked.delete(task.id);
    renderBatch();
  });
  return el("label", { class: "tasks-row-pick" }, check);
}

function completionButton(task, location) {
  const done = task.status === "done";
  const buttonElement = button((done ? "重开 " : "完成 ") + task.title, () => toggleCompletion(task), {
    iconOnly: true, className: "tasks-tick", key: location + "-status:" + task.id,
    attrs: { disabled: canWrite(task) ? null : "" },
  });
  const state = done ? " is-done" : isWaiting(data, task) ? " is-waiting" : "";
  buttonElement.append(el("span", { class: "tasks-circle" + state }, done ? icon("Check", 13) : null));
  return buttonElement;
}

function taskRow(task, duplicates) {
  const done = task.status === "done";
  const waiting = isWaiting(data, task);
  const waitingFor = waitFor(data, task);
  const active = editor?.id === task.id;
  const title = button(task.title, () => openTask(task.id), {
    className: "tasks-row-open", key: "task:" + task.id, attrs: { "aria-current": active ? "true" : null },
  });
  const meta = el("div", { class: "tasks-row-meta" },
    folderChip(task, { duplicates, key: "card-folder:" + task.id }),
    task.tags.map(tagChip),
    task.due ? el("span", { class: "tasks-piece" }, icon("Clock", 13), el("time", { datetime: task.due }, task.due === TODAY ? "今天" : task.due.slice(5))) : null,
    waiting && waitingFor.length ? el("span", { class: "tasks-piece waiting", title: waitingFor.map(({ title }) => title).join("、") }, icon("GitBranch", 13), "等待前置 · " + waitingFor.length) : null,
    waiting && !waitingFor.length ? el("span", { class: "tasks-piece waiting" }, icon("CalendarClock", 13), "等待开始") : null,
    task.type === "agent" ? el("span", { class: "tasks-piece" }, icon("Bot", 13), "Agent") : null,
    task.readOnly ? el("span", { class: "tasks-piece" }, icon("LockKeyhole", 13), "只读") : null,
  );
  return el("article", {
    class: "tasks-row" + (done ? " is-done" : waiting ? " is-wait" : "") + (active ? " selected" : ""),
    "data-task-id": task.id,
  }, batch ? checkedBox(task) : completionButton(task, "row"), el("div", { class: "tasks-row-body" }, title, meta));
}

function rowsGroup(label, tasks, key, duplicates, collapsible = false) {
  const open = !collapsible || expandedGroups.has(key);
  const title = collapsible ? button(label + " " + tasks.length, () => {
    if (!expandedGroups.delete(key)) expandedGroups.add(key);
    renderResults();
    renderBatch();
  }, {
    glyph: open ? "ChevronDown" : "ChevronRight", glyphSize: 14, className: "tasks-group-button",
    key: "group:" + key, attrs: { "aria-expanded": String(open), "aria-controls": "group-" + key },
  }) : el("span", {}, label + " " + tasks.length);
  return el("section", { class: "tasks-group", "aria-label": label },
    el("h2", { class: "tasks-group-title" }, title),
    el("div", { class: "tasks-groupbox", id: "group-" + key, hidden: open ? null : "" }, open ? tasks.map((task) => taskRow(task, duplicates)) : []));
}

function emptyState({ filtering = false, calendar = false } = {}) {
  const content = el("div", { class: "empty-state" }, icon(calendar ? "CalendarDays" : "ListTodo", 20),
    el("strong", {}, filtering ? "没有符合条件的任务" : calendar ? "当天没有任务" : "暂无任务"));
  if (filtering) content.append(button("清除筛选", clearFilters, { className: "hu-btn hu-btn-ghost", key: "empty-clear" }));
  else if (!readOnly && route.page === "folder") {
    content.append(button("新建任务", openCreate, { glyph: "Plus", attrs: { "aria-haspopup": "dialog" } }));
  }
  return content;
}

function renderGraph(tasks) {
  const graph = graphScope(data, tasks, graphCompleted);
  const duplicates = sharedFolderNames(graph.nodes);
  const layout = graphLayout(graph);
  const art = svgEl("svg", { class: "graph-links", width: layout.width, height: layout.height, "aria-hidden": "true" });
  const defs = svgEl("defs");
  const marker = svgEl("marker", { id: "dependency-arrow", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto" });
  marker.append(svgEl("path", { d: "M 0 0 L 10 5 L 0 10 Z", fill: "currentColor" }));
  defs.append(marker);
  art.append(defs);
  for (const { before, after } of graph.edges) {
    const a = layout.points.get(before);
    const b = layout.points.get(after);
    if (!a || !b) continue;
    const from = a.x + 206;
    const to = b.x - 4;
    const y = a.y + 42;
    const targetY = b.y + 42;
    if (a.x === b.x) {
      // Keep same-lane edges to the right and enter the target along its lower edge.
      art.append(svgEl("path", { d: `M ${from} ${y} H ${from + 12} V ${targetY + 42} H ${b.x + 180} v -4`, "marker-end": "url(#dependency-arrow)" }));
    } else {
      const middle = (from + to) / 2;
      art.append(svgEl("path", { d: `M ${from} ${y} C ${middle} ${y}, ${middle} ${targetY}, ${to} ${targetY}`, "marker-end": "url(#dependency-arrow)" }));
    }
  }
  const surface = el("div", { class: "graph-surface" }, art);
  surface.style.width = layout.width + "px";
  surface.style.height = layout.height + "px";
  for (const task of graph.nodes) {
    const external = !graph.ids.has(task.id);
    const point = layout.points.get(task.id);
    const name = button(task.title, () => openTask(task.id), {
      className: "tasks-row-open", key: "graph:" + task.id, attrs: { title: task.title },
    });
    const badge = external ? "外部依赖" : task.status === "done" ? "已完成" : isWaiting(data, task) ? "等待前置" : "未完成";
    const node = el("article", { class: "graph-node" + (external ? " external" : ""), "data-task-id": task.id, "data-scope": external ? "outside" : "inside" },
      el("div", { class: "graph-node-head" }, !external && batch ? checkedBox(task) : null, name),
      el("div", { class: "graph-node-meta" }, folderChip(task, { duplicates, key: "graph-folder:" + task.id }), el("small", {}, badge)));
    node.style.left = point.x + "px";
    node.style.top = point.y + "px";
    surface.append(node);
  }
  const edgeList = graph.edges.map(({ before, after }) => {
    const from = data.tasks.find(({ id }) => id === before);
    const to = data.tasks.find(({ id }) => id === after);
    return from && to ? el("li", {}, from.title + " → " + to.title) : null;
  });
  return el("section", { class: "graph-section", "aria-label": "任务关系图" },
    el("div", { class: "graph-legend" }, el("span", {}, "当前范围 " + graph.ids.size),
      el("span", { class: "graph-external-key" }, "外部依赖 " + (graph.nodes.length - graph.ids.size))),
    el("div", { class: "graph-scroll", tabindex: "0", role: "region", "aria-label": "任务关系图画布" }, surface),
    edgeList.length ? el("details", { class: "graph-relations" }, el("summary", {}, "依赖关系"), el("ul", {}, edgeList)) : null);
}

function calendar(day) {
  const [year, month] = day.split("-").map(Number);
  const dates = new Date(year, month, 0).getDate();
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const period = (delta) => {
    const date = new Date(year, month - 1 + delta, 1);
    setCalendarDay(date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-01");
  };
  const week = ["一", "二", "三", "四", "五", "六", "日"];
  const head = el("div", { class: "tasks-calendar-head" },
    button("上个月", () => period(-1), { glyph: "ChevronLeft", iconOnly: true, className: "tool", key: "calendar-prev" }),
    el("strong", {}, year + " 年 " + month + " 月"),
    button("今天", () => setCalendarDay(TODAY), { className: "tool", key: "calendar-today" }),
    button("下个月", () => period(1), { glyph: "ChevronRight", iconOnly: true, className: "tool", key: "calendar-next" }));
  const monthPrefix = day.slice(0, 7);
  const cells = Array.from({ length: Math.ceil((offset + dates) / 7) * 7 }, (_, index) => {
    const dayNumber = index - offset + 1;
    if (dayNumber < 1 || dayNumber > dates) return el("td");
    const date = monthPrefix + "-" + String(dayNumber).padStart(2, "0");
    const count = data.tasks.filter((task) => onDay(task, date) && matchesFilter(data, task, filter, "")).length;
    const cell = button(String(dayNumber), () => setCalendarDay(date), {
      className: "tool calendar-day", key: "calendar:" + date,
      attrs: { "aria-label": date + " · " + count + " 项任务", "aria-pressed": String(date === day) },
    });
    if (count) cell.append(el("span", { class: "calendar-dot", "aria-hidden": "true" }));
    return el("td", {}, cell);
  });
  const table = el("table", { class: "tasks-calendar-grid", "aria-label": year + " 年 " + month + " 月" },
    el("thead", {}, el("tr", {}, week.map((label) => el("th", { scope: "col" }, label)))),
    el("tbody", {}, Array.from({ length: cells.length / 7 }, (_, index) => el("tr", {}, cells.slice(index * 7, index * 7 + 7)))));
  return el("section", { class: "tasks-calendar", "aria-label": "任务日历" }, head, table);
}

function taskFields(prefix, fields, writable = true, detail = false) {
  const title = el("input", {
    id: prefix + "-title", name: "title", type: "text", maxlength: 120, required: "",
    readonly: writable ? null : "", placeholder: "任务标题", class: detail ? "detail-title-input" : null,
    autofocus: detail ? null : "",
  });
  title.value = fields.title;
  const body = el("textarea", {
    id: prefix + "-body", name: "body", rows: detail ? 4 : 3, readonly: writable ? null : "", placeholder: "添加描述…",
  });
  body.value = fields.body;
  const folder = selectField(prefix + "-folder", folderChoices("未分类"), fields.folderId, { name: "folderId", disabled: writable ? null : "" });
  const tags = el("input", {
    id: prefix + "-tags", name: "tags", type: "text", readonly: writable ? null : "", placeholder: "待审，发布",
  });
  tags.value = fields.tags;
  const start = el("input", { id: prefix + "-start", name: "startAt", type: "datetime-local", readonly: writable ? null : "" });
  start.value = fields.startAt;
  const due = el("input", { id: prefix + "-due", name: "due", type: "date", readonly: writable ? null : "" });
  due.value = fields.due;
  return {
    title: field("标题", title), body: field("描述", body), folder: field("直属分类", folder),
    tags: field("普通标签", tags, writable ? "用逗号分隔多个标签" : null),
    dates: el("div", { class: "field-grid" }, field("开始时间", start), field("截止日期", due)),
  };
}

function detailSection(title, ...children) {
  return el("section", { class: "tasks-detail-section" }, el("h3", {}, title), children);
}

function relatedTasks(task) {
  const rows = [];
  for (const other of data.tasks) {
    const prerequisite = task.dependencies.includes(other.id);
    if (!prerequisite && !other.dependencies.includes(task.id)) continue;
    rows.push(el("li", {}, el("span", {}, prerequisite ? "前置" : "后续"),
      button(other.title, () => openTask(other.id), { glyph: "GitBranch", glyphSize: 13, className: "tool related-task", key: "related:" + other.id })));
  }
  return detailSection("依赖", rows.length ? el("ul", { class: "detail-links" }, rows) : el("p", { class: "muted" }, "暂无依赖"));
}

function reminderProjection(task) {
  if (task.id !== data.reminder?.taskId) return detailSection("提醒计划", el("p", { class: "muted" }, "暂无提醒计划"));
  const plan = data.reminder;
  const status = !plan.enabled ? "已暂停" : task.status === "done" ? "任务已完成" : "已启用";
  return detailSection("提醒计划",
    el("article", { class: "tasks-detail-card reminder-card", "data-plan-id": plan.id, "data-revision": plan.revision },
      el("div", { class: "reminder-title" }, icon("CalendarClock"), el("strong", {}, plan.name), el("span", { class: "reminder-state" }, status)),
      el("p", { class: "muted" }, (plan.enabled && task.status !== "done" ? "下次 " + displayDateTime(plan.at) + " · " + ZONE : "暂无下一次触发") + " · r" + plan.revision),
      el("p", { class: "muted", "data-occurrence-id": plan.latest.id },
        "最近发生 · " + displayDateTime(plan.latest.at) + " · " + plan.latest.status),
      el("div", { class: "plan-actions", "data-control-toolbar": "" },
        canWrite(task) && task.status !== "done"
          ? button("快捷改期", () => rescheduleReminder(task), { className: "tool", key: "source-reschedule" }) : null,
        button("在自动化中管理", () => openPlan(plan.id), { glyph: "ArrowUpRight", glyphSize: 13, className: "tool", key: "open-plan" }))));
}

function renderPlan() {
  const plan = data.reminder;
  if (!plan) {
    $("automation-page").replaceChildren(
      el("header", { class: "automation-heading" }, el("h1", {}, "自动化")),
      el("section", { class: "plan-pane" }, el("p", { class: "muted" }, "暂无提醒计划"),
        button("返回任务", () => backFromPlan(false), { glyph: "ArrowLeft", className: "tool", key: "plan-back" })));
    return;
  }
  const task = data.tasks.find(({ id }) => id === plan.taskId);
  const next = el("input", { id: "plan-next", name: "next", type: "datetime-local", required: "", readonly: readOnly ? "" : null });
  next.value = plan.at;
  const form = el("form", { class: "plan-form" },
    field("下次时间（" + ZONE + "）", next),
    el("div", { class: "plan-actions" },
      el("button", { type: "submit", class: "hu-btn hu-btn-primary", disabled: readOnly ? "" : null }, "保存排期"),
      button(plan.enabled ? "暂停计划" : "恢复计划", () => savePlan({ enabled: !plan.enabled }), { attrs: { disabled: readOnly ? "" : null } })));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    savePlan({ at: next.value });
  });
  $("automation-page").replaceChildren(
    el("header", { class: "automation-heading" }, el("span", { class: "muted" }, "工作台 / 自动化"), el("h1", {}, "自动化")),
    el("div", { class: "automation-layout" },
      el("aside", { class: "plan-list" }, el("h2", {}, "计划"),
        el("div", { class: "plan-row", "aria-current": "true" }, icon("CalendarClock"), el("span", {}, plan.name))),
      el("section", { class: "plan-pane", "data-plan-id": plan.id, "data-revision": plan.revision },
        el("header", { class: "plan-header" }, el("h2", {}, plan.name), el("span", { class: "reminder-state" }, plan.enabled ? "已启用" : "已暂停")),
        el("dl", { class: "plan-facts" },
          el("dt", {}, "来源"),
          el("dd", {}, task ? button(task.title, () => backFromPlan(true), { glyph: "ArrowUpRight", glyphSize: 13, className: "tool", key: "plan-source" }) : "来源任务已删除"),
          el("dt", {}, "计划 ID"), el("dd", {}, plan.id),
          el("dt", {}, "修订"), el("dd", {}, String(plan.revision))),
        form,
        detailSection("触发记录", el("article", { class: "tasks-detail-card", "data-occurrence-id": plan.latest.id },
          el("strong", {}, plan.latest.status), el("p", {}, displayDateTime(plan.latest.at) + " · " + ZONE))),
        button("返回任务", () => backFromPlan(false), { glyph: "ArrowLeft", className: "tool", key: "plan-back" }))));
}
