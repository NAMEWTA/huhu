"use strict";

function displayStorageError() {
  $("storage-status").textContent = "浏览器未能访问原型本地存储。本页仍可操作，关闭或刷新可能丢失本次改动。";
  $("storage-status").hidden = false;
}

let activeVault = "sample";
try {
  if (localStorage.getItem(STORAGE_KEY + ".active") === "empty") activeVault = "empty";
} catch {
  displayStorageError();
}
const initialRoute = () => ({ page: "folder", folderId: activeVault === "empty" ? ROOT : "a", graph: false });
let data = readData(activeVault, displayStorageError);
let route = initialRoute();
let filter = { ...DEFAULT_FILTER };
let calendarDay = TODAY;
let graphCompleted = true;
let readOnly = false;
let batch = false;
let editor = null;
let pendingLeave = null;
let planReturn = null;
let navigationOpen = false;
let activeModule = "tasks";
let tier = "";
let preferredQuickFolder = null;
let detailReturnFocus;
let noticeTimer;
const folded = new Set();
const picked = new Set();
const expandedGroups = new Set();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY + "." + activeVault, JSON.stringify(data));
    localStorage.setItem(STORAGE_KEY + ".active", activeVault);
  } catch {
    displayStorageError();
  }
}

function notify(message) {
  clearTimeout(noticeTimer);
  $("notification").textContent = message;
  noticeTimer = setTimeout(() => { $("notification").textContent = ""; }, 3200);
}

function focusKey(key) {
  if (!key) return false;
  const target = Array.from(document.querySelectorAll("[data-focus]"))
    .find((element) => element.dataset.focus === key && element.getClientRects().length);
  target?.focus({ preventScroll: true });
  return Boolean(target);
}

function withFocus(update) {
  const key = document.activeElement?.dataset.focus;
  update();
  if (document.activeElement === document.body) focusKey(key);
}

function searchQuery() {
  return $("task-search").value.trim().toLowerCase();
}

function hasFilters() {
  return Boolean(filter.type || filter.folders.length || filter.tags.length);
}

function filtered() {
  return Boolean(searchQuery() || hasFilters());
}

function parentFolders() {
  return [...new Set(data.folders.map(({ parentId }) => parentId))];
}

function folderChoices(rootName = "根目录", excluded = new Set()) {
  const choices = [[ROOT, rootName]];
  function append(parent) {
    for (const folder of data.folders.filter(({ parentId }) => parentId === parent)) {
      if (excluded.has(folder.id)) continue;
      choices.push([folder.id, pathLabel(data.folders, folder.id)]);
      append(folder.id);
    }
  }
  append(ROOT);
  return choices;
}

function byId(id) {
  return data.tasks.find((task) => task.id === id);
}

function canWrite(task) {
  return !readOnly && task && !task.readOnly;
}

function onDay(task, day) {
  return task.due === day || task.startAt.slice(0, 10) === day;
}

function resultTasks() {
  const query = searchQuery();
  let tasks = data.tasks;
  if (!query) {
    if (route.page === "folder") tasks = tasksInFolder(data, route.folderId);
    if (route.page === "next") tasks = nextTasks(data);
    if (route.page === "completed") tasks = data.tasks.filter(({ status }) => status === "done");
    if (route.page === "calendar") tasks = data.tasks.filter((task) => onDay(task, calendarDay));
  }
  return tasks.filter((task) => matchesFilter(data, task, filter, query));
}

function groupKey() {
  return searchQuery() ? "search" : route.page + "-" + route.folderId.replace("@", "");
}

function showGraph() {
  return route.page === "folder" && !searchQuery() && route.graph;
}

function showDoneRows() {
  return showGraph() ? graphCompleted : (route.page === "completed" && !searchQuery()) || expandedGroups.has(groupKey());
}

function batchCandidates() {
  const showDone = showDoneRows();
  return resultTasks().filter((task) => canWrite(task) && (showDone || task.status !== "done"));
}

function batchTasks() {
  return batchCandidates().filter((task) => picked.has(task.id));
}

function renderBatch() {
  withFocus(() => {
    const bar = $("tasks-batch");
    if (!batch) {
      bar.replaceChildren();
      return;
    }
    const visible = batchCandidates();
    const visibleIds = new Set(visible.map(({ id }) => id));
    for (const id of picked) if (!visibleIds.has(id)) picked.delete(id);
    const selected = batchTasks();
    const all = visible.length > 0 && selected.length === visible.length;
    const actions = [
      ["完成", "done", selected.some(({ status }) => status === "open")],
      ["重开", "open", selected.some(({ status }) => status === "done")],
      ["移动", "move", selected.length > 0],
      ["按顺序串联", "chain", selected.length > 1],
      ["删除", "delete", selected.length > 0],
    ];
    bar.replaceChildren(el("div", { class: "tasks-organization-bar" },
      el("strong", { role: "status" }, "已选 " + selected.length + " 项"),
      button(all ? "全不选" : "全选", () => {
        picked.clear();
        if (!all) for (const { id } of visible) picked.add(id);
        renderResults();
        renderBatch();
      }, { key: "pick-all", attrs: { disabled: visible.length ? null : "" } }),
      actions.map(([label, operation, enabled]) => button(label, () => batchAction(operation), {
        className: operation === "delete" ? "hu-btn hu-btn-danger" : "hu-btn",
        attrs: { disabled: enabled ? null : "" },
      })),
      button("退出", () => setBatch(false), { className: "hu-btn hu-btn-ghost", key: "end-batch" })));
  });
}

function renderResults() {
  withFocus(() => {
    const target = $("task-results");
    const tasks = resultTasks();
    const visible = showDoneRows() ? tasks : tasks.filter(({ status }) => status !== "done");
    const duplicates = sharedFolderNames(visible);
    if (showGraph() && tasks.length) {
      const scrollLeft = target.querySelector(".graph-scroll")?.scrollLeft;
      target.replaceChildren(visible.length ? renderGraph(visible) : emptyState());
      if (scrollLeft && visible.length) target.querySelector(".graph-scroll").scrollLeft = scrollLeft;
      return;
    }
    const query = searchQuery();
    const isCalendar = route.page === "calendar" && !query;
    const content = [];
    if (isCalendar) content.push(calendar(calendarDay), el("h2", { class: "calendar-heading" }, calendarDay));
    if (!tasks.length) {
      content.push(emptyState({ filtering: filtered(), calendar: isCalendar }));
    } else if (route.page === "next" && !query) {
      for (const [index, [label, rows]] of nextGroups(data, tasks).entries()) {
        content.push(rowsGroup(label, rows, "next-" + index, duplicates));
      }
    } else if (route.page === "completed" && !query) {
      content.push(rowsGroup("已完成", tasks, groupKey(), duplicates));
    } else {
      content.push(rowsGroup("未完成", tasks.filter(({ status }) => status === "open"), "open", duplicates));
      const done = tasks.filter(({ status }) => status === "done");
      if (done.length || (route.page === "folder" && !query)) content.push(rowsGroup("已完成", done, groupKey(), duplicates, true));
    }
    target.replaceChildren(...content);
  });
}

function renderHeading() {
  withFocus(() => {
    const folderPage = route.page === "folder" && !searchQuery();
    const folder = data.folders.find(({ id }) => id === route.folderId);
    const title = searchQuery() ? "搜索结果" : {
      folder: folder?.name ?? "根目录", next: "接下来", completed: "已完成", calendar: "日历",
    }[route.page];
    const crumb = folderPage && folder ? ["任务", ...folderPath(data.folders, folder.id).map(({ name }) => name)] : ["任务", title];
    const showSegment = folderPage;
    const switchView = showSegment ? el("div", { class: "tasks-view-switch", role: "group", "aria-label": "分类视图" },
      [["列表", false, "List"], ["关系图", true, "Network"]].map(([label, graph, glyph]) => button(label, () => {
        route.graph = graph;
        renderMaster();
      }, { glyph, className: "tool", key: graph ? "graph-view" : "list-view", attrs: { "aria-pressed": String(route.graph === graph) } }))) : null;
    const activeFilter = hasFilters();
    const actions = el("div", { class: "tasks-head-actions" }, switchView,
      showGraph() ? button(graphCompleted ? "隐藏已完成" : "显示已完成", () => {
        graphCompleted = !graphCompleted;
        renderMaster();
      }, { className: "tool", key: "graph-completed", attrs: { "aria-pressed": String(graphCompleted) } }) : null,
      button("筛选任务", showFilter, {
        glyph: "SlidersHorizontal", iconOnly: true, className: "tool" + (activeFilter ? " is-filtering" : ""), key: "filter-open",
        attrs: { "aria-haspopup": "dialog" },
      }),
      button("批量选择", () => setBatch(!batch), {
        glyph: "SquareCheck", iconOnly: true, className: "tool", key: "batch-open",
        attrs: { "aria-pressed": String(batch), disabled: readOnly ? "" : null },
      }),
      folderPage ? button("分类操作 " + title, () => showFolderMenu(route.folderId), {
        glyph: "Ellipsis", iconOnly: true, className: "tool", key: "folder-actions",
        attrs: { "aria-haspopup": "dialog", disabled: readOnly ? "" : null },
      }) : null);
    const chips = [
      ...(filter.type ? [[filter.type === "human" ? "人工任务" : "Agent 任务", () => { filter.type = ""; }]] : []),
      ...filter.folders.map((id) => [pathLabel(data.folders, id), () => { filter.folders = filter.folders.filter((selected) => selected !== id); }]),
      ...filter.tags.map((tag) => ["#" + tag, () => { filter.tags = filter.tags.filter((selected) => selected !== tag); }]),
    ];
    $("tasks-heading").replaceChildren(...[
      el("div", { class: "tasks-toptools", "aria-label": "当前位置" }, crumb.map((part, index) => [
        index === 0 ? null : icon("ChevronRight", 12), el("span", { class: "tasks-crumb" }, part),
      ]).flat()),
      el("div", { class: "tasks-headingline" }, el("h1", { id: "tasks-page-title", tabindex: "-1" }, title), actions),
      chips.length ? el("div", { class: "active-filters" }, chips.map(([label, remove]) => button(label + " ×", () => {
        remove();
        renderMaster();
        focusKey("filter-open");
      }, { className: "filter-chip", attrs: { "aria-label": "清除筛选 " + label } }))) : null].filter(Boolean));
  });
}

function quickFolder() {
  return preferredQuickFolder ?? (route.page === "folder" && !searchQuery() ? route.folderId : ROOT);
}

function renderMaster() {
  renderNav();
  renderHeading();
  const entry = $("tasks-entry");
  entry.hidden = readOnly || route.page === "completed" || Boolean(searchQuery());
  populateSelect($("quick-target"), folderChoices("未分类"), quickFolder());
  $("quick-submit").disabled = !$("quick-title").value.trim();
  renderResults();
  renderBatch();
}

function updatePressed() {
  const settings = data.settings;
  document.documentElement.dataset.mode = settings.mode;
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.dataset.density = settings.density;
  document.querySelector('meta[name="color-scheme"]').content = settings.mode;
  setIcon("theme-toggle", settings.mode === "dark" ? "切换浅色主题" : "切换深色主题", settings.mode === "dark" ? "Sun" : "Moon");
  $("theme-family").value = settings.theme;
  $("density").value = settings.density;
  $("sample-vault").value = activeVault;
  $("vault-name").textContent = (activeVault === "empty" ? "空白 Vault" : "演示资料库") + (readOnly ? " · 只读" : "");
  $("vault-read-only").value = readOnly ? "read-only" : "write";
}

function ensureDialog(dialog, open, modal) {
  if (dialog.open && (!open || dialog.matches(":modal") !== modal)) dialog.close();
  if (open && !dialog.open) {
    if (modal) dialog.showModal();
    else dialog.show();
  }
}

function applyLayout() {
  const width = $("tasks-module").getBoundingClientRect().width;
  if (!width) return;
  tier = width >= 980 ? "wide" : $("tasks-module").closest(".workbench").clientWidth >= 820 ? "mid" : "narrow";
  const mobile = tier === "narrow";
  $("tasks-module").dataset.tier = tier;
  $("tasks-module").dataset.detail = String(Boolean(editor));
  $("navigation-toggle").setAttribute("aria-expanded", String(mobile && navigationOpen));
  ensureDialog($("task-navigation"), !mobile || navigationOpen, mobile);
  ensureDialog($("task-detail"), Boolean(editor), mobile);
}

function closeNavigation() {
  navigationOpen = false;
  applyLayout();
}

function revealFolder(id) {
  for (const folder of folderPath(data.folders, id).slice(0, -1)) folded.delete(folder.id);
  folded.delete(ROOT);
}

function selectFolder(id, { badge = false } = {}) {
  guarded(() => {
    editor = null;
    preferredQuickFolder = null;
    route = { page: "folder", folderId: id, graph: false };
    $("task-search").value = "";
    if (badge) {
      filter = { ...DEFAULT_FILTER };
      if (id !== ROOT) revealFolder(id);
    }
    picked.clear();
    batch = false;
    closeNavigation();
    renderMaster();
    $("tasks-scroll").scrollTop = 0;
    if (tier === "narrow") $("tasks-page-title").focus();
    else if (badge) focusKey("folder:" + id);
  });
}

function selectPage(page) {
  guarded(() => {
    editor = null;
    preferredQuickFolder = null;
    route = { ...route, page, graph: false };
    $("task-search").value = "";
    picked.clear();
    batch = false;
    closeNavigation();
    renderMaster();
    $("tasks-scroll").scrollTop = 0;
    if (tier === "narrow") $("tasks-page-title").focus();
  });
}

function clearFilters() {
  filter = { ...DEFAULT_FILTER };
  $("task-search").value = "";
  renderMaster();
  focusKey("filter-open");
}

function setCalendarDay(when) {
  calendarDay = when;
  picked.clear();
  renderMaster();
}

function setBatch(next) {
  batch = next;
  picked.clear();
  renderMaster();
  if (!batch) focusKey("batch-open");
}

function changeSearch() {
  preferredQuickFolder = null;
  picked.clear();
  renderMaster();
}

function showForm(title, body, options = {}) {
  const dialog = $("form-dialog");
  if (dialog.open) dialog.close();
  else {
    dialog.dataset.returnKey = document.activeElement?.dataset.focus ?? "";
    dialog.dataset.returnId = document.activeElement?.id ?? "";
  }
  const actions = el("footer", { class: "dialog-actions" },
    button(options.cancelLabel ?? "取消", () => dialog.close(), { className: "hu-btn hu-btn-ghost" }),
    options.submit ? el("button", { type: "submit", class: options.danger ? "hu-btn hu-btn-danger" : "hu-btn hu-btn-primary" }, options.submit) : null);
  const error = el("p", { class: "field-error", role: "alert", hidden: "" });
  const form = el("form", { class: "dialog-form", novalidate: "" },
    el("header", {}, el("h2", { id: "form-title", tabindex: "-1" }, title),
      button("关闭", () => dialog.close(), { glyph: "X", iconOnly: true, className: "tool" })),
    el("div", { class: "dialog-body" }, body, error), actions);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!options.onSubmit) return;
    const result = options.onSubmit(form);
    if (result) {
      error.textContent = result.message;
      error.hidden = false;
      result.control?.focus();
    } else dialog.close();
  });
  dialog.replaceChildren(form);
  dialog.showModal();
  if (!form.querySelector("[autofocus]")) $("form-title").focus();
}

function filterOptions(title, name, choices, selected) {
  const options = choices.map(([value, label]) => el("label", { class: "filter-option" },
    el("input", { type: "checkbox", name, value, checked: selected.includes(value) ? "" : null }), el("span", {}, label)));
  return options.length ? el("fieldset", { class: "filter-options" }, el("legend", {}, title), options) : null;
}

function showFilter() {
  const tags = [...new Set(data.tasks.flatMap((task) => task.tags))];
  const type = selectField("filter-type", [["", "全部任务类型"], ["human", "人工任务"], ["agent", "Agent 任务"]], filter.type, { name: "type", autofocus: "" });
  showForm("筛选任务", [
    field("任务类型", type),
    filterOptions("分类及其子分类", "folder", folderChoices().slice(1), filter.folders),
    filterOptions("普通标签（全部匹配）", "tag", tags.map((tag) => [tag, "#" + tag]), filter.tags),
    button("清空筛选项", () => {
      type.value = "";
      for (const check of $("form-dialog").querySelectorAll('input[type="checkbox"]')) check.checked = false;
    }, { className: "tool" }),
  ], {
    submit: "应用筛选",
    onSubmit(form) {
      const values = new FormData(form);
      filter = { type: values.get("type"), folders: values.getAll("folder"), tags: values.getAll("tag") };
      renderMaster();
    },
  });
}

function showFolderMenu(id) {
  const current = data.folders.find((folder) => folder.id === id);
  const actions = [button("新建子分类", () => showFolderForm("new", id), { glyph: "FolderPlus", className: "hu-btn" })];
  if (current) actions.push(
    button("重命名", () => showFolderForm("rename", id), { className: "hu-btn" }),
    button("移到另一父分类", () => showFolderForm("move", id), { glyph: "Folder", className: "hu-btn" }));
  showForm(pathLabel(data.folders, id), el("div", { class: "folder-menu-actions" }, actions), { cancelLabel: "关闭" });
}

function showFolderForm(mode, id) {
  if (readOnly) return;
  const current = data.folders.find((folder) => folder.id === id);
  const move = mode === "move";
  const input = move
    ? selectField("folder-parent", folderChoices("根目录", folderScope(data.folders, id)), current.parentId, { autofocus: "" })
    : el("input", { id: "folder-name", type: "text", required: "", maxlength: "80", autofocus: "", autocomplete: "off" });
  if (mode === "rename") input.value = current.name;
  const parentLabel = current?.name ?? "根目录";
  showForm({ new: "新建分类", rename: "重命名分类", move: "移到另一父分类" }[mode], [
    mode === "new" ? el("p", { class: "muted" }, "父分类 · " + pathLabel(data.folders, id)) : null,
    field(move ? "新的父分类" : "分类名称", input),
  ], {
    submit: mode === "new" ? "创建分类" : move ? "移动分类" : "保存",
    onSubmit() {
      const parentId = move ? input.value : mode === "new" ? id : current.parentId;
      const name = move ? current.name : input.value.trim();
      if (!name) return { message: "请填写分类名称。", control: input };
      if (/[/\\]/u.test(name)) return { message: "分类名称不能包含斜杠。", control: input };
      if (data.folders.some((other) => other.parentId === parentId && other.name === name && (mode === "new" || other.id !== id))) {
        return { message: "这个父分类下已经有同名分类。", control: input };
      }
      if (mode === "new") {
        const newId = "folder-" + data.folderSequence++;
        data.folders.push({ id: newId, parentId, name, color: data.nextColor++ });
        revealFolder(newId);
      } else {
        current.name = name;
        current.parentId = parentId;
        if (move) revealFolder(current.id);
      }
      persist();
      renderMaster();
      if (editor) {
        populateSelect($("detail-folder"), folderChoices("未分类"), editor.fields.folderId);
        refreshDetailChips();
      }
      notify(mode === "new" ? "已创建分类 " + name : move ? "已移动 " + parentLabel : "已重命名分类");
    },
  });
}

function createFromFields(fields) {
  const task = generateTask(data, fields);
  $("quick-title").value = "";
  $("quick-error").hidden = true;
  persist();
  renderMaster();
  notify("已创建任务");
  return task;
}

function openCreate() {
  if (readOnly || $("form-dialog").open) return;
  const fields = taskFields("create", { ...NEW_FIELDS, title: $("quick-title").value, folderId: quickFolder() });
  showForm("新建任务", [fields.title, fields.body, fields.folder, fields.tags, fields.dates], {
    submit: "创建任务",
    onSubmit(form) {
      const values = Object.fromEntries(new FormData(form));
      const validation = validateFields(values);
      if (validation) return { message: validation.message, control: form.elements[validation.field] };
      createFromFields(values);
    },
  });
}

function toggleCompletion(task) {
  if (!canWrite(task)) return;
  const next = task.status === "done" ? "open" : "done";
  const commit = () => {
    task.status = next;
    task.revision += 1;
    persist();
    renderMaster();
    if (editor && !isDirty()) loadEditor(editor.id);
    notify(next === "done" ? "任务已完成" : "任务已重开");
  };
  if (next === "done" && isWaiting(data, task)) {
    showForm("提前完成任务", el("p", {}, task.title + " 仍在等待。仍要标为完成吗？"), { submit: "确认完成", onSubmit: commit });
  } else commit();
}

function batchAction(operation) {
  const tasks = batchTasks();
  if (!tasks.length) return;
  const target = selectField("batch-folder", folderChoices("未分类"), route.folderId, { autofocus: "" });
  const title = { done: "批量完成任务", open: "批量重开任务", move: "批量移动任务", chain: "按可见顺序串联任务", delete: "批量删除任务" }[operation];
  const commit = () => {
    if (operation === "chain" && chainWouldCycle(data, tasks)) return { message: "这些任务已有会成环的依赖关系，请改选任务。" };
    if (operation === "delete") {
      const removed = new Set(tasks.map(({ id }) => id));
      data.tasks = data.tasks.filter(({ id }) => !removed.has(id));
      for (const task of data.tasks) {
        const next = task.dependencies.filter((id) => !removed.has(id));
        if (next.length !== task.dependencies.length) {
          task.dependencies = next;
          task.revision += 1;
        }
      }
      if (editor && removed.has(editor.id)) editor = null;
    } else {
      for (const [index, task] of tasks.entries()) {
        if (operation === "move") task.folderId = target.value;
        else if (operation === "done" || operation === "open") task.status = operation;
        else if (index > 0 && !task.dependencies.includes(tasks[index - 1].id)) task.dependencies.push(tasks[index - 1].id);
        task.revision += 1;
      }
    }
    picked.clear();
    persist();
    if (editor && !isDirty()) loadEditor(editor.id);
    applyLayout();
    renderMaster();
    notify(title + " · " + tasks.length + " 项");
  };
  const open = () => showForm(title, [
    el("ul", { class: "batch-preview" }, tasks.map(({ title }) => el("li", {}, title))),
    operation === "move" ? field("目标分类", target) : null,
    operation === "done" && tasks.some((task) => isWaiting(data, task)) ? el("p", { class: "muted" }, "其中有等待中的任务。确认后会将所选任务标为完成。") : null,
  ], { submit: "确认", danger: operation === "delete", onSubmit: commit });
  if (operation === "delete" && tasks.some(({ id }) => id === editor?.id)) guarded(open);
  else open();
}

function isDirty() {
  return editor && Object.keys(FIELD_LABELS).some((key) => editor.fields[key] !== editor.base[key]);
}

function loadEditor(id) {
  const task = byId(id);
  if (!task) return;
  const fields = editingFields(task);
  editor = { id, base: fields, fields: { ...fields }, revision: task.revision, issue: null, compare: false };
  renderDetail();
}

function openTask(id) {
  if (!byId(id) || editor?.id === id) return;
  const source = document.activeElement?.dataset.focus;
  guarded(() => {
    detailReturnFocus = source;
    loadEditor(id);
    applyLayout();
    renderResults();
    $("detail-heading").focus({ preventScroll: true });
  });
}

function closeDetail() {
  guarded(() => {
    editor = null;
    applyLayout();
    renderResults();
    if (!focusKey(detailReturnFocus)) $("tasks-page-title").focus({ preventScroll: true });
  });
}

function guarded(action) {
  if (!isDirty()) {
    action();
    return;
  }
  pendingLeave = action;
  if (!$("draft-dialog").open) $("draft-dialog").showModal();
}

function discardAndLeave() {
  const action = pendingLeave;
  pendingLeave = null;
  $("draft-dialog").close();
  if (editor) loadEditor(editor.id);
  action?.();
}

function continueEditing() {
  pendingLeave = null;
  $("draft-dialog").close();
}

function saveAndLeave() {
  const action = pendingLeave;
  pendingLeave = null;
  $("draft-dialog").close();
  if (saveDetail()) action?.();
}

function refreshDetailChips() {
  const tray = $("detail-chips");
  if (!tray || !editor) return;
  const draft = { folderId: editor.fields.folderId, tags: parseTags(editor.fields.tags) };
  withFocus(() => tray.replaceChildren(folderChip(draft, { short: false, key: "detail-badge" }), ...draft.tags.map(tagChip)));
}

function refreshDetailActions() {
  if (!$("detail-actions")) return;
  $("detail-actions").hidden = !isDirty() || !canWrite(byId(editor.id));
  $("detail-save").disabled = Boolean(editor.issue?.kind === "conflict");
  $("detail-save").textContent = editor.issue?.kind === "failure" ? "重试保存" : "保存";
}

function showDetailIssue({ kind, message, field }) {
  editor.issue = { kind, message, field };
  editor.compare = false;
  paintDetailIssue();
  refreshDetailActions();
  if (field) $("detail-editor").elements[field].focus();
  else $("detail-error").focus();
}

function paintDetailIssue() {
  const host = $("detail-error");
  if (!host) return;
  const issue = editor.issue;
  host.hidden = !issue;
  host.replaceChildren();
  if (!issue) return;
  host.append(el("p", {}, icon("CircleAlert", 16), issue.message));
  if (issue.kind !== "conflict") return;
  if (!editor.compare) {
    host.append(button("核对最新版", () => {
      editor.compare = true;
      paintDetailIssue();
      $("compare-title").focus();
    }, { className: "hu-btn" }));
    return;
  }
  const current = byId(editor.id);
  const latest = editingFields(current);
  const changed = Object.keys(FIELD_LABELS).filter((key) => latest[key] !== editor.base[key]);
  const value = (key, raw) => key === "folderId" ? pathLabel(data.folders, raw, "未分类") : raw || "（空）";
  host.append(
    el("h3", { id: "compare-title", tabindex: "-1" }, "已保存版本 r" + current.revision + " 与我的草稿"),
    changed.length ? el("dl", { class: "draft-diff" }, changed.map((key) => [
      el("dt", {}, FIELD_LABELS[key]),
      el("dd", {}, "已保存 · " + value(key, latest[key])),
      el("dd", {}, "我的草稿 · " + value(key, editor.fields[key])),
    ]).flat()) : el("p", {}, "任务状态或其它信息已变化。可继续使用当前草稿。"),
    el("p", {}, "继续编辑会保留你改过的字段，并读取其它字段的最新值。确认内容后再保存。"),
    button("基于最新版继续编辑", () => {
      for (const key of Object.keys(FIELD_LABELS)) if (editor.base[key] === editor.fields[key]) editor.fields[key] = latest[key];
      editor.base = latest;
      editor.revision = current.revision;
      editor.issue = null;
      editor.compare = false;
      renderDetail();
      $("detail-body").focus({ preventScroll: true });
    }));
}

function saveDetail() {
  if (!editor || !canWrite(byId(editor.id))) return false;
  if (!isDirty()) return true;
  if (editor.issue?.kind === "conflict") {
    $("detail-error").focus();
    return false;
  }
  const invalid = validateFields(editor.fields);
  if (invalid) {
    showDetailIssue({ kind: "validation", ...invalid });
    return false;
  }
  const task = byId(editor.id);
  const mode = $("save-scenario").value;
  $("save-scenario").value = "";
  if (mode === "failure") {
    showDetailIssue({ kind: "failure", message: "模拟写入失败。草稿已保留，可以重试保存。" });
    return false;
  }
  if (mode === "conflict") {
    task.body += "\n同时编辑者：已补充交付说明。";
    task.revision += 1;
    persist();
    renderMaster();
  }
  if (task.revision !== editor.revision) {
    showDetailIssue({ kind: "conflict", message: "任务已更新。请先核对最新版，当前草稿保留在详情中。" });
    return false;
  }
  applyFields(task, editor.fields);
  persist();
  loadEditor(task.id);
  renderMaster();
  notify("修改已保存");
  $("detail-heading").focus({ preventScroll: true });
  return true;
}

function renderDetail() {
  const task = byId(editor?.id);
  if (!task) return;
  const pane = $("detail-content");
  const scrollTop = pane.querySelector(".tasks-detail-scroll")?.scrollTop ?? 0;
  const writable = canWrite(task);
  const fields = taskFields("detail", editor.fields, writable, true);
  const detailForm = el("form", { id: "detail-editor", novalidate: "" },
    fields.title, el("div", { class: "tasks-detail-chips", id: "detail-chips" }),
    fields.body, fields.folder, fields.tags, fields.dates);
  const close = button("关闭详情", closeDetail, { glyph: "X", iconOnly: true, className: "tool detail-close", key: "detail-close" });
  const back = button("返回任务列表", closeDetail, { glyph: "ArrowLeft", className: "tool detail-back", key: "detail-back" });
  const save = el("button", { type: "submit", class: "hu-btn hu-btn-primary", id: "detail-save", form: "detail-editor" }, "保存");
  const cancel = button("取消", () => {
    loadEditor(task.id);
    $("detail-heading").focus({ preventScroll: true });
    notify("已取消本次修改");
  }, { className: "hu-btn hu-btn-ghost", key: "cancel-edit" });
  const actions = el("div", { class: "detail-actions", id: "detail-actions", hidden: "" }, cancel, save);
  const comments = task.comments.length ? task.comments.map((content) =>
    el("article", { class: "tasks-detail-card comment" }, el("strong", {}, "协作者"), el("p", {}, content)))
    : el("p", { class: "muted" }, "暂无评论");
  const waitingFor = waitFor(data, task);
  const content = el("div", { class: "tasks-detail-scroll" },
    writable ? null : el("div", { class: "readonly-note" }, icon("LockKeyhole", 15), readOnly ? "资料库只读" : "来源任务只读"),
    waitingFor.length ? el("p", { class: "readonly-note waiting" }, icon("GitBranch", 15), "等待前置 · " + waitingFor.map(({ title }) => title).join("、")) : null,
    el("div", { class: "detail-error", id: "detail-error", role: "alert", tabindex: "-1", hidden: "" }),
    detailForm,
    relatedTasks(task),
    reminderProjection(task),
    task.type === "agent" ? detailSection("Agent 执行记录",
      el("article", { class: "tasks-detail-card agent-record" }, icon("Bot"), el("div", {}, el("strong", {}, "整理发布清单"), el("p", { class: "muted" }, "Codex · 已派发 · 2026-12-05 10:20")))) : null,
    detailSection("评论", comments));
  const head = el("header", { class: "tasks-detail-head" },
    back, completionButton(task, "detail"), el("h2", { id: "detail-heading", tabindex: "-1" }, "任务详情"), close);
  detailForm.addEventListener("input", (event) => {
    const control = event.target;
    if (!writable || !Object.hasOwn(FIELD_LABELS, control.name)) return;
    editor.fields[control.name] = control.value;
    if (control.name === "folderId" || control.name === "tags") refreshDetailChips();
    if (editor.issue?.kind === "validation") {
      editor.issue = null;
      paintDetailIssue();
    } else if (editor.compare) paintDetailIssue();
    refreshDetailActions();
  });
  detailForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (writable) saveDetail();
  });
  withFocus(() => pane.replaceChildren(head, content, actions));
  content.scrollTop = scrollTop;
  refreshDetailChips();
  paintDetailIssue();
  refreshDetailActions();
}

function renderModule() {
  const tasksActive = activeModule === "tasks";
  $("tasks-module").hidden = !tasksActive;
  $("automation-page").hidden = tasksActive;
  $("navigation-toggle").hidden = !tasksActive;
  $("module-tab").replaceChildren(icon(tasksActive ? "ListTodo" : "Workflow"), tasksActive ? "任务" : "自动化");
  for (const [id, active] of [["rail-tasks", tasksActive], ["rail-automations", !tasksActive]]) {
    if (active) $(id).setAttribute("aria-current", "page");
    else $(id).removeAttribute("aria-current");
  }
  if (tasksActive) {
    renderMaster();
    applyLayout();
  } else {
    ensureDialog($("task-detail"), false, false);
    ensureDialog($("task-navigation"), false, false);
    renderPlan();
  }
}

function openPlan(id = data.reminder?.id) {
  if (id !== data.reminder?.id || activeModule === "plan") return;
  const source = document.activeElement?.dataset.focus;
  guarded(() => {
    planReturn = { taskId: editor?.id, source };
    activeModule = "plan";
    editor = null;
    navigationOpen = false;
    renderModule();
    ($("plan-next") ?? $("automation-page").querySelector("button")).focus();
  });
}

function backFromPlan(toSource) {
  if (activeModule === "tasks") return;
  const id = toSource ? data.reminder?.taskId : planReturn?.taskId;
  activeModule = "tasks";
  if (id && byId(id)) loadEditor(id);
  renderModule();
  if (editor) focusKey("open-plan");
  else if (!focusKey(planReturn?.source)) $("tasks-page-title").focus();
}

function rescheduleReminder(task) {
  const plan = data.reminder;
  if (plan?.taskId !== task.id || !canWrite(task) || task.status === "done") return;
  const next = el("input", { type: "datetime-local", id: "source-next", required: "", autofocus: "" });
  next.value = plan.at;
  showForm("快捷改期", field("提醒时间（" + ZONE + "）", next), {
    submit: "保存排期",
    onSubmit() {
      if (!next.value || next.value <= DEMO_NOW) return { message: "请选择未来时刻。", control: next };
      savePlan({ at: next.value });
    },
  });
}

function savePlan(patch) {
  const plan = data.reminder;
  if (!plan || !canWrite(byId(plan.taskId))) return;
  Object.assign(plan, patch);
  plan.revision += 1;
  persist();
  if (activeModule === "tasks") {
    renderDetail();
  } else {
    renderPlan();
    ($("plan-next") ?? $("automation-page").querySelector("button")).focus();
  }
  notify("提醒计划已更新");
}

function usingReadOnly(value) {
  const apply = () => {
    readOnly = value;
    batch = false;
    picked.clear();
    if (editor) loadEditor(editor.id);
    updatePressed();
    renderModule();
  };
  $("vault-read-only").value = readOnly ? "read-only" : "write";
  $("review-controls").open = false;
  guarded(apply);
}

function restoreScene() {
  route = initialRoute();
  filter = { ...DEFAULT_FILTER };
  calendarDay = TODAY;
  graphCompleted = true;
  preferredQuickFolder = null;
  readOnly = false;
  batch = false;
  activeModule = "tasks";
  editor = pendingLeave = planReturn = detailReturnFocus = null;
  navigationOpen = false;
  picked.clear();
  folded.clear();
  expandedGroups.clear();
  $("task-search").value = $("quick-title").value = $("save-scenario").value = "";
  $("quick-error").hidden = true;
  $("review-controls").open = false;
  updatePressed();
  renderModule();
  $("tasks-scroll").scrollTop = 0;
  $("tasks-page-title").focus();
}

function resetPrototype() {
  data = initialData(activeVault);
  restoreScene();
  persist();
  notify("已恢复当前 Vault 的初始状态");
}

function switchVault(vault) {
  if (vault === activeVault) return;
  $("sample-vault").value = activeVault;
  $("review-controls").open = false;
  guarded(() => {
    activeVault = vault;
    data = readData(activeVault, displayStorageError);
    restoreScene();
    persist();
  });
}

setIcon("navigation-toggle", "打开任务导航", "PanelLeft");
setIcon("navigation-close", "关闭任务导航", "X");
setIcon("new-folder", "新建分类", "FolderPlus");
setIcon("open-create", "新建任务", "Plus");
setIcon("quick-submit", "快速添加任务", "ArrowRight");
setIcon("rail-tasks", "任务", "ListTodo");
setIcon("rail-automations", "自动化", "Workflow");
$("tasks-brand-mark").append(icon("ListChecks"));
$("search-icon").append(icon("Search", 15));
$("tasks-nav-bottom").append(button("自动化", () => openPlan(), {
  glyph: "Workflow", className: "tasks-navlink", key: "nav-automation",
}), el("p", {}, "Agent 任务由自动化派发", el("br"), "完成状态由本人关闭"));
$("navigation-toggle").addEventListener("click", () => {
  navigationOpen = true;
  applyLayout();
  $("task-search").focus();
});
$("navigation-close").addEventListener("click", closeNavigation);
$("task-navigation").addEventListener("cancel", (event) => {
  event.preventDefault();
  closeNavigation();
});
$("task-navigation").addEventListener("click", (event) => {
  if (event.target === $("task-navigation") && tier === "narrow") closeNavigation();
});
$("task-detail").addEventListener("cancel", (event) => {
  event.preventDefault();
  closeDetail();
});
$("task-detail").addEventListener("click", (event) => {
  if (event.target === $("task-detail") && tier === "narrow") closeDetail();
});
$("new-folder").addEventListener("click", () => showFolderForm("new", route.page === "folder" ? route.folderId : ROOT));
$("toggle-folders").addEventListener("click", () => {
  const parents = parentFolders();
  if (parents.every((id) => folded.has(id))) folded.clear();
  else parents.forEach((id) => folded.add(id));
  renderNav();
});
$("task-search").addEventListener("input", changeSearch);
$("task-search").addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !searchQuery() || event.isComposing) return;
  event.preventDefault();
  $("task-search").value = "";
  changeSearch();
});
$("search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (tier === "narrow") {
    closeNavigation();
    $("tasks-page-title").focus();
  }
});
$("quick-target").addEventListener("change", () => { preferredQuickFolder = $("quick-target").value; });
$("quick-title").addEventListener("input", () => {
  $("quick-submit").disabled = !$("quick-title").value.trim();
  $("quick-error").hidden = true;
});
$("open-create").addEventListener("click", openCreate);
$("quick-add").addEventListener("submit", (event) => {
  event.preventDefault();
  if (readOnly) return;
  const fields = { ...NEW_FIELDS, title: $("quick-title").value, folderId: quickFolder() };
  if (!fields.title.trim()) {
    $("quick-error").textContent = "请填写任务标题。";
    $("quick-error").hidden = false;
    $("quick-title").focus();
    return;
  }
  createFromFields(fields);
  $("quick-title").focus();
});
$("discard-leave").addEventListener("click", discardAndLeave);
$("continue-edit").addEventListener("click", continueEditing);
$("save-leave").addEventListener("click", saveAndLeave);
$("draft-dialog").addEventListener("cancel", (event) => {
  event.preventDefault();
  continueEditing();
});
$("rail-tasks").addEventListener("click", () => backFromPlan(false));
$("rail-automations").addEventListener("click", () => openPlan());
$("module-tab").addEventListener("click", () => {
  if (activeModule === "plan") backFromPlan(false);
  else $("tasks-page-title").focus();
});
$("theme-toggle").addEventListener("click", () => {
  data.settings.mode = data.settings.mode === "light" ? "dark" : "light";
  persist();
  updatePressed();
});
$("theme-family").addEventListener("change", (event) => {
  data.settings.theme = event.target.value;
  persist();
  updatePressed();
});
$("density").addEventListener("change", (event) => {
  data.settings.density = event.target.value;
  persist();
  updatePressed();
});
$("save-scenario").addEventListener("change", () => { $("review-controls").open = false; });
$("vault-read-only").addEventListener("change", (event) => usingReadOnly(event.target.value === "read-only"));
$("reset").addEventListener("click", () => {
  $("review-controls").open = false;
  guarded(resetPrototype);
});
$("sample-vault").addEventListener("change", (event) => switchVault(event.target.value));
$("form-dialog").addEventListener("close", (event) => {
  const dialog = event.currentTarget;
  if (dialog.open || document.activeElement !== document.body) return;
  if (!focusKey(dialog.dataset.returnKey)) {
    const previous = $(dialog.dataset.returnId);
    if (previous?.getClientRects().length) previous.focus();
    else if (navigationOpen) $("task-search").focus();
    else $("tasks-page-title")?.focus();
  }
});

const observer = new ResizeObserver(applyLayout);
observer.observe($("tasks-module"));
updatePressed();
renderModule();
