"use strict";

const byId = (id) => document.getElementById(id);
const filterForm = byId("plan-filters");
const confirmation = byId("confirmation");
const navigation = byId("navigation-drawer");
const demoDialog = byId("demo-dialog");
const stage = byId("stage");
const tabs = { plans: "计划", history: "触发记录", runs: "运行" };
const modules = [
  { view: "tasks", title: "任务", glyph: "ListTodo", href: "#tasks/task-weekly/reminders" },
  { view: "mail", title: "邮件", glyph: "Mail", href: "#mail/draft-weekly" },
  { view: "center", title: "自动化", glyph: "Workflow", href: "#plans" },
];
const pageSize = 8;
let route;
let nextFocus;
let restoreScroll = null;
let focusOnList = null;
let narrowScroll = null;
let toastTimer;

function node(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (typeof value === "function" && key.startsWith("on")) element.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) element.setAttribute(key, "");
    else if (value !== false && value !== undefined && value !== null) element.setAttribute(key, String(value));
  }
  element.append(...domChildren(children));
  return element;
}

function domChildren(children) {
  return children.flat(Infinity)
    .filter((child) => child !== undefined && child !== null && child !== false)
    .map((child) => child instanceof Node ? child : document.createTextNode(String(child)));
}

function button(text, { variant, glyph, plain, ...attrs } = {}) {
  return node("button", { type: "button", class: plain ? null : `hu-btn${variant ? ` hu-btn-${variant}` : ""}`, ...attrs }, glyph ? icon(glyph) : null, text);
}
function iconButton(label, glyph, action, attrs = {}) {
  return button(null, { class: "hu-btn hu-btn-ghost icon-button", "aria-label": label, title: label, glyph, onClick: action, ...attrs });
}
function anchor(href, label, attrs = {}) {
  return node("a", { href, ...attrs }, label);
}
function sourceLink(href, text) {
  return anchor(href, [text, icon("ArrowUpRight")], { class: "subtle-link" });
}
function inputControl(name, type, value, attrs = {}) {
  return node("input", { id: name, name, type, class: "field", value, ...attrs });
}
function fillSelect(select, options, value) {
  select.replaceChildren(...options.map(([id, label]) => node("option", { value: id }, label)));
  select.value = value;
}
function selectControl(name, options, value, attrs = {}) {
  const control = node("select", { id: name, name, class: "field", ...attrs });
  fillSelect(control, options, value);
  return control;
}
function facts(rows) {
  return node("dl", { class: "facts" }, rows.map(([key, value]) => [
    node("dt", {}, key), node("dd", {}, value ?? "—"),
  ]));
}
function badge(text, tone = "neutral") {
  return node("span", { class: "badge", "data-tone": tone }, text);
}
function statusBadge(plan) {
  const status = planStatus(plan);
  const tone = status === "enabled" ? "success" : ["global", "attention", "busy", "unreachable"].includes(status) ? "warning" : "neutral";
  return badge(statusNames[status], tone);
}
function resultBadge(entry) {
  return entry ? badge(...resultNames[entry.state]) : node("span", { class: "muted" }, "尚无记录");
}
function banner(message, tone = "neutral") {
  return node("div", { class: "banner", "data-tone": tone }, icon(tone === "neutral" ? "CircleHelp" : "TriangleAlert"), node("div", {}, message));
}
function empty(title, text, action) {
  return node("div", { class: "empty" }, icon("Inbox"), node("h2", {}, title), node("p", {}, text), action);
}
function announce(message) {
  const toast = byId("toast");
  byId("announcer").textContent = message;
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2600);
}

function dialogTitle(id, title, close, disabled = false) {
  return node("header", { class: "dialog-head" }, node("h1", { id, tabindex: "-1" }, title), iconButton("关闭", "X", close, { disabled }));
}

function confirmAction({ title, content, confirm, action, danger, cancel = "取消" }) {
  const keep = button(cancel, { autofocus: "", onClick: () => confirmation.close() });
  confirmation.replaceChildren(dialogTitle("confirm-title", title, () => confirmation.close()),
    node("div", { class: "dialog-body" }, typeof content === "string" ? node("p", {}, content) : content),
    node("div", { class: "dialog-foot" }, keep, button(confirm, {
      variant: danger ? "danger" : "primary", onClick: () => { confirmation.close(); action(); },
    })));
  confirmation.showModal();
}

function go(hash, focus) {
  nextFocus = focus;
  if (location.hash === hash) refreshView(focus);
  else location.hash = hash;
}

function parseRoute() {
  const [view, key] = location.hash.slice(1).split("/");
  if (view === "tasks") return { view, key: Object.hasOwn(fixtures.tasks, key) ? key : "task-weekly" };
  if (view === "mail") return { view, key: Object.hasOwn(fixtures.drafts, key) || Object.hasOwn(fixtures.accounts, key) ? key : "draft-weekly" };
  return { view: "center", tab: Object.hasOwn(tabs, view) ? view : "plans", key };
}

function renderNavigation() {
  for (const [id, type] of [["rail", "icon"], ["work-tabs", "text"]]) {
    byId(id).replaceChildren(...modules.map(({ view, href, glyph, title }) => {
      const label = type === "icon" ? icon(glyph) : [icon(glyph), title];
      return anchor(href, label, { class: type === "icon" ? "rail-link" : "", "aria-label": title, title, "aria-current": route.view === view ? "page" : null });
    }));
  }
}

function refreshView(focusId) {
  if (route.view === "center") drawCenter();
  else drawSource();
  renderNavigation();
  if (focusId) byId(focusId)?.focus({ preventScroll: true });
}

function readRoute({ initial = false } = {}) {
  const previous = route;
  route = parseRoute();
  if (route.view === "center" && route.tab === "plans" && route.key) state.selectedPlan = route.key;
  const fromPlan = previous?.view === "center" && previous.tab === "plans" && previous.key;
  const fromActivity = previous?.view === "center" && previous.tab !== "plans" && previous.key;
  const preserve = route.view === "center" && !route.key && previous?.tab === route.tab && (fromPlan || fromActivity);
  const focus = nextFocus ?? (route.view === "center"
    ? route.key ? (route.tab === "plans" ? "plan-title" : "occurrence-title") : preserve ? focusOnList : "workspace-heading"
    : route.view === "tasks" ? "task-reminders" : "source-title");
  nextFocus = null;
  refreshView(initial && !route.key ? null : focus);
  const savedScroll = restoreScroll ?? (preserve ? narrowScroll : null);
  if (savedScroll) {
    const { panelId, content, outer } = savedScroll;
    byId(panelId).scrollTop = content;
    stage.scrollTop = outer;
    restoreScroll = null;
  } else if (route.view === "center" && route.key && isNarrow()) stage.scrollTop = 0;
  else if (previous?.view !== route.view || previous?.tab !== route.tab) stage.scrollTop = 0;
}

function isNarrow() {
  return byId("workbench").clientWidth < 820;
}
function rememberList(panelId, focusId) {
  focusOnList = focusId;
  narrowScroll = { panelId, content: byId(panelId).scrollTop, outer: stage.scrollTop };
}
function returnToList(tab) {
  if (tab === "plans") state.selectedPlan = null;
  restoreScroll = narrowScroll;
  go(`#${tab}`, focusOnList ?? (tab === "plans" ? "query" : "activity-filter"));
}

function drawCenter() {
  byId("center").hidden = false;
  byId("source-view").hidden = true;
  const isPlans = route.tab === "plans";
  byId("directory").hidden = !isPlans;
  byId("activity").hidden = isPlans;
  byId("center-tabs").replaceChildren(...Object.entries(tabs).map(([key, title]) =>
    anchor(`#${key}`, title, { id: `tab-${key}`, "aria-current": key === route.tab ? "page" : null,
      onClick: () => { if (key !== "plans") state.historyPlan = ""; },
    })));
  byId("center-actions").replaceChildren(...domChildren([
    button(state.globalPaused ? "恢复自动调度" : "暂停自动调度", {
      id: "global-toggle", glyph: state.globalPaused ? "Play" : "Clock", disabled: readOnly(),
      onClick: () => {
        state.globalPaused = !state.globalPaused;
        refreshView("global-toggle");
        announce(state.globalPaused ? "已暂停自动调度" : "已恢复自动调度，暂停期间不补发");
      },
    }),
    isPlans ? newButton() : null,
  ]));
  byId("center-banner").replaceChildren(...domChildren([
    readOnly() ? banner("当前 Vault 为只读。可以查询计划、来源和历史，写入与运行已禁用。", "warning") : null,
    state.globalPaused ? banner("已暂停此 Vault 的自动调度。各计划的启停设置保持原值。", "warning") : null,
  ]));
  if (isPlans) {
    syncFilters();
    drawPlans();
  } else drawHistory();
}

function newButton() {
  return button("新建计划", { id: "new-plan", glyph: "Plus", variant: "primary", disabled: readOnly(), onClick: () => openEditor() });
}

function syncFilters() {
  const { query, kind, plugin, action, status } = state.filters;
  const fields = filterForm.elements;
  fields.query.id = "query";
  fields.query.value = query;
  fields.plugin.className = fields.action.className = fields.status.className = "field";
  fillSelect(fields.plugin, [["", "全部来源"], ...Object.entries(sourceNames)], plugin);
  const actionOptions = Object.entries(actions)
    .filter(([, definition]) => !plugin || definition.plugin === plugin)
    .map(([id, definition]) => [id, definition.name]);
  fillSelect(fields.action, [["", "全部动作"], ...actionOptions], action);
  fillSelect(fields.status, [["", "全部状态"], ...Object.entries(statusNames), ["failed", "最近失败"]], status);
  for (const control of filterForm.querySelectorAll("[data-kind]")) control.setAttribute("aria-pressed", String(control.dataset.kind === kind));
}

function clearFilters() {
  state.filters = { kind: "all", query: "", plugin: "", action: "", status: "" };
  state.page = 1;
  syncFilters();
  drawPlans();
  filterForm.elements.query.focus();
}

function matchesPlan(plan) {
  const filter = state.filters;
  const action = actionOf(plan);
  return (filter.kind === "all" || plan.kind === filter.kind) &&
    (!filter.plugin || action.plugin === filter.plugin) &&
    (!filter.action || plan.action === filter.action) &&
    (!filter.status || (filter.status === "failed" ? lastOccurrence(plan)?.state === "failed" : planStatus(plan) === filter.status)) &&
    (!filter.query || [plan.title, action.name, objectName(plan), sourceNames[action.plugin]].join(" ").toLowerCase().includes(filter.query.trim().toLowerCase()));
}

function table(headers, rows, label) {
  return node("div", { class: "hu-data-table-root" }, node("div", { class: "hu-data-table-scroll" },
    node("table", { class: "hu-data-table", "aria-label": label },
      node("thead", {}, node("tr", {}, headers.map(([text, classes]) => node("th", { scope: "col", class: classes }, text)))),
      node("tbody", {}, rows))));
}

function drawPlans() {
  const master = byId("plan-master");
  const scrollTop = master.scrollTop;
  const all = visiblePlans();
  const plans = all.filter(matchesPlan);
  const lastPage = Math.max(1, Math.ceil(plans.length / pageSize));
  state.page = Math.min(state.page, lastPage);
  const pageStart = (state.page - 1) * pageSize;
  const currentPlans = plans.slice(pageStart, pageStart + pageSize);
  const planId = route.key || state.selectedPlan;
  const plan = all.find((item) => item.id === planId);
  const selected = plan && (route.key || plans.includes(plan)) ? plan : null;
  if (state.reads === "failed") {
    master.replaceChildren(empty("无法加载计划", "计划目录暂时无法读取。", button("重试", { id: "retry-directory", onClick: retryDirectory })));
    renderPlanDetail(null);
    return;
  }
  if (state.reads === "loading") {
    master.replaceChildren(node("div", { role: "status", class: "empty" }, "正在读取计划…"));
    renderPlanDetail(null);
    return;
  }
  if (!plans.length) {
    const message = state.scene === "mailNever" && state.filters.plugin === "mail"
      ? empty("Mail 尚未启用", "启用 Mail 并添加账户后，会出现账户同步计划。", button("打开原型场景", { onClick: openScenarios }))
      : all.length
        ? empty("没有匹配的计划", "可清除筛选后重新查找。", button("清除筛选", { onClick: clearFilters }))
        : empty("当前 Vault 还没有计划", "可通过「新建计划」选择动作或模板。");
    master.replaceChildren(message);
  } else master.replaceChildren(table([
    ["计划"], ["类型", "kind-column"], ["来源 / 目标", "wide-column"], ["排期", "schedule-column"], ["下次执行"], ["最近结果", "wide-column"],
  ], currentPlans.map((row) => planRow(row, selected)), "自动化计划"),
  node("div", { class: "pagination", "data-control-toolbar": "" },
    node("span", {}, `共 ${plans.length} 条`),
    plans.length > pageSize ? node("div", { class: "inline tight" },
      iconButton("上一页计划", "ArrowLeft", () => changePage(-1), { id: "prev-plans", disabled: state.page === 1 }),
      node("span", { class: "mono" }, `${state.page} / ${lastPage}`),
      iconButton("下一页计划", "ChevronRight", () => changePage(1), { id: "next-plans", disabled: state.page === lastPage })) : null));
  master.scrollTop = scrollTop;
  renderPlanDetail(selected ?? null);
}

function planRow(plan, selected) {
  const rowId = `row-${plan.id}`;
  const href = `#plans/${plan.id}`;
  return node("tr", { "data-plan-id": plan.id, "data-selected": selected?.id === plan.id },
    node("td", {},
      anchor(href, plan.title, { id: rowId, class: "row-link", "aria-current": selected?.id === plan.id ? "true" : null,
        onClick: (event) => {
          event.preventDefault();
          rememberList("plan-master", rowId);
          go(href, "plan-title");
        },
      }),
      node("span", { class: "row-meta" }, statusNames[planStatus(plan)])),
    node("td", { class: "kind-column" }, badge(plan.kind === "builtin" ? "内置" : "用户创建")),
    node("td", { class: "wide-column" }, sourceNames[actionOf(plan).plugin], node("span", { class: "row-meta" }, objectName(plan))),
    node("td", { class: "schedule-column" }, scheduleLabel(plan.trigger)),
    node("td", {}, node("span", { class: "row-meta" }, nextLabel(plan))),
    node("td", { class: "wide-column" }, resultBadge(lastOccurrence(plan))));
}

function changePage(delta) {
  state.page += delta;
  drawPlans();
  byId(delta === 1 ? "next-plans" : "prev-plans")?.focus();
  if (document.activeElement === document.body || document.activeElement.disabled) {
    byId("plan-master").querySelector("a")?.focus();
  }
}

function retryDirectory() {
  state.reads = "loading";
  drawPlans();
  setTimeout(() => {
    if (state.reads !== "loading") return;
    state.reads = "ready";
    if (state.scene === "loadFailure") state.scene = "normal";
    drawPlans();
    filterForm.elements.query.focus();
    announce("已重新载入计划");
  }, 300);
}

function fixedField(label, value, reason) {
  const displayed = node("div", {}, value);
  return node("div", { class: "fixed-field" },
    node("div", {}, node("strong", {}, label), displayed, node("small", {}, reason)),
    iconButton(`复制${label}`, "Copy", async () => {
      try {
        await navigator.clipboard.writeText(String(value));
        announce(`已复制${label}`);
      } catch {
        const selection = window.getSelection();
        if (!selection) return;
        const range = document.createRange();
        range.selectNodeContents(displayed);
        selection.removeAllRanges();
        selection.addRange(range);
        announce(`已选中${label}，可通过系统快捷键复制`);
      }
    }));
}

function detailBlock(title, ...content) {
  return node("section", { class: "detail-block" }, node("h3", {}, title), content);
}

function renderPlanDetail(plan) {
  const layout = byId("plan-layout");
  const detail = byId("plan-detail");
  const missing = route.key && !plan && state.reads === "ready";
  layout.toggleAttribute("data-has-detail", Boolean(plan || missing));
  layout.toggleAttribute("data-drill", Boolean(route.key && (plan || missing)));
  detail.hidden = !(plan || missing);
  if (missing) {
    detail.replaceChildren(button("返回计划", { class: "hu-btn hu-btn-ghost", glyph: "ArrowLeft", onClick: () => returnToList("plans") }),
      node("h2", { id: "plan-title", tabindex: "-1" }, "无法查看此计划"),
      node("p", { class: "muted" }, "当前目录没有此计划。可在触发记录查看已有发生。"));
    return;
  }
  if (!plan) { detail.replaceChildren(); return; }
  const action = actionOf(plan);
  const href = sourceHref(plan);
  const status = planStatus(plan);
  const reason = statusReason(plan);
  const canEdit = !readOnly() && !plan.fixedSchedule && !["disabled", "attention", "done"].includes(status);
  const canPause = !readOnly() && !plan.fixedSchedule && !["disabled", "attention", "done"].includes(status);
  const factsRows = [["来源 / 目标", `${sourceNames[action.plugin]} · ${objectName(plan)}`], ["执行归属", plan.owner],
    ["下次执行", nextLabel(plan)], ["工作台时区", zone], ["启停设置", plan.intent === "paused" ? "已暂停" : "启用"]];
  const last = lastOccurrence(plan);
  const detailParts = [node("div", { class: "detail-head" },
    button("返回计划", { class: "hu-btn hu-btn-ghost detail-back", glyph: "ArrowLeft", id: "back-to-plans", onClick: () => returnToList("plans") }),
    node("div", { class: "inline headline" }, node("h2", { id: "plan-title", tabindex: "-1" }, plan.title),
      iconButton("关闭计划详情", "X", () => returnToList("plans"), { class: "hu-btn hu-btn-ghost icon-button detail-close" })),
    node("div", { class: "inline tight", "data-plan-id": plan.id, "data-revision": plan.revision },
      badge(plan.kind === "builtin" ? "内置" : "用户创建"),
      statusBadge(plan), node("small", { class: "mono" }, `r${plan.revision}`)),
    reason ? banner(reason, ["attention", "busy", "unreachable", "disabled"].includes(status) ? "warning" : "neutral") : null,
    plan.fixedSchedule ? banner("此计划的所有字段均由模块固定，可查看详情与历史。") : null,
  )];
  detailParts.push(node("div", { class: "detail-actions", "data-control-toolbar": "" },
    canEdit ? button("编辑排期", { id: "edit-plan", glyph: "Pencil", onClick: () => openEditor({ plan }) }) : null,
    canPause ? button(plan.intent === "paused" ? "恢复计划" : "暂停计划", { id: "pause-plan", onClick: () => setPlanPause(plan) }) : null,
    canRun(plan) ? button("立即运行", { id: "run-now", glyph: "Play", onClick: () => confirmRun(plan) }) : null,
    node("details", { class: "detail-more" },
      node("summary", {}, "更多"),
      node("div", { class: "inline more-actions" },
        button("查看计划历史", { onClick: () => {
          state.historyPlan = plan.id;
          go("#history", "activity-filter");
        } }),
        canEdit && plan.kind === "builtin" && scheduleLabel(plan.trigger) !== scheduleLabel(plan.defaultTrigger)
          ? button("恢复默认", { glyph: "RotateCcw", onClick: () => restoreDefault(plan) }) : null,
        !readOnly() && plan.kind === "user" ? button("删除计划", { glyph: "Trash2", onClick: () => deletePlan(plan) }) : null)),
  ));
  detailParts.push(detailBlock("计划信息", facts(factsRows), href ? sourceLink(href, action.plugin === "tasks" ? "打开来源任务" : "打开 Mail 来源") : null));
  if (!plan.fixedSchedule) {
    const adjustable = [["排期", scheduleLabel(plan.trigger)]];
    for (const field of action.fields) {
      if (plan.kind !== "user") continue;
      const value = plan.params[field.key] ?? field.default;
      adjustable.push([field.label, field.options?.find(([id]) => id === value)?.[1] ?? value]);
    }
    detailParts.push(detailBlock("可以调整", facts(adjustable)));
  }
  detailParts.push(detailBlock("由模块固定",
    node("div", { class: "fixed-fields" },
      fixedField("动作", action.name, `${sourceNames[action.plugin]} 提供。计划创建后固定。`),
      fixedField("目标", objectName(plan), `${sourceNames[action.plugin]} 绑定业务对象。`),
      fixedField("执行归属", plan.owner, "由该动作的 Vault、设备或连接资格决定。"),
      plan.kind === "builtin" && plan.intervalPolicy ? fixedField("触发单位", units[plan.intervalPolicy.unit], `${sourceNames[action.plugin]} 为内置定义指定单位。`) : null,
      plan.fixedSchedule ? fixedField("排期", scheduleLabel(plan.trigger), "Notes 维护窗口统一管理。") : null,
      plan.action === "tasks.scan" && plan.kind === "builtin" ? fixedField("扫描条件", "只扫描可派遣、无占用任务", "Tasks 内置定义固定筛选条件。") : null,
      plan.confirmedVersion ? fixedField("确认版本", `v${plan.confirmedVersion}`, "在 Mail 中显式确认当前草稿版本。") : null,
      plan.confirmedVersion ? fixedField("收件人摘要", fixtures.drafts[plan.object].recipients, "Mail 以确认版本绑定收件人。") : null,
    )));
  detailParts.push(detailBlock("最近触发", last ? node("div", { class: "inline" }, resultBadge(last), sourceLink(`#history/${last.id}`, timeLabel(last.actual))) : node("span", { class: "muted" }, "尚无触发记录")));
  const previousScroll = detail.dataset.plan === plan.id ? detail.scrollTop : 0;
  detail.dataset.plan = plan.id;
  detail.replaceChildren(...detailParts);
  detail.scrollTop = previousScroll;
}

function setPlanPause(plan) {
  if (readOnly()) return;
  plan.intent = plan.intent === "paused" ? "enabled" : "paused";
  plan.revision += 1;
  refreshView("pause-plan");
  announce(plan.intent === "paused" ? "计划已暂停" : "已恢复计划，暂停期间不补发");
}

function restoreDefault(plan) {
  confirmAction({
    title: "恢复默认排期？", content: `将恢复为当前定义的${scheduleLabel(plan.defaultTrigger)}。计划的启停设置保持原值。`,
    confirm: "恢复默认", action: () => {
      plan.trigger = structuredClone(plan.defaultTrigger);
      plan.revision += 1;
      refreshView("plan-title");
      announce("已恢复当前默认排期");
    },
  });
}

function deletePlan(plan) {
  confirmAction({
    title: "删除此计划？", content: "删除后将停止未来排期，已有发生与业务回执仍可查看。",
    confirm: "删除计划", danger: true, action: () => {
      plan.deleted = true;
      returnToList("plans");
      announce("计划已删除");
    },
  });
}

function confirmRun(plan) {
  if (!canRun(plan)) return;
  const action = actionOf(plan);
  const mail = plan.confirmedVersion ? fixtures.drafts[plan.object] : null;
  confirmAction({
    title: "立即运行计划？", confirm: "确认运行",
    content: node("div", { class: "dialog-body" },
      facts([["目标", objectName(plan)], ["执行前提", action.preflight],
        ...(mail ? [["确认版本", `v${plan.confirmedVersion}`], ["账户", mail.account], ["收件人", mail.recipients]] : [])]),
      node("p", {}, "将登记一次手动发生，自动排期保持原设置。")),
    action: () => {
      if (!canRun(plan)) return;
      const entry = addRun(plan);
      state.historyPlan = plan.id;
      go(`#history/${entry.id}`, "occurrence-title");
      announce("已登记模拟手动发生");
    },
  });
}

const runStates = new Set(["accepted", "running", "success", "partial", "failed", "unknown"]);

function drawHistory() {
  const isRuns = route.tab === "runs";
  const master = byId("activity-master");
  const detail = byId("activity-detail");
  const layout = byId("activity-layout");
  const options = [["", "全部计划"], ...state.plans.map((plan) => [plan.id, plan.title])];
  byId("activity-tools").replaceChildren(
    selectControl("activity-filter", options, state.historyPlan, { "aria-label": "按计划筛选记录", onChange: (event) => {
      state.historyPlan = event.target.value;
      if (route.key) go(`#${route.tab}`, "activity-filter");
      else refreshView("activity-filter");
    } }),
    node("small", {}, `时间使用 ${zone}`));
  const rows = state.history.filter((entry) =>
    (state.scene !== "empty" || state.plans.some((plan) => plan.id === entry.planId && plan.added)) &&
    (state.scene !== "mailNever" || !entry.planId.startsWith("plan-mail-")) &&
    (!state.historyPlan || entry.planId === state.historyPlan) && (!isRuns || runStates.has(entry.state)));
  const displayed = groupUnchanged(rows);
  const selected = historyById(route.key);
  master.replaceChildren(displayed.length ? table([
    ["计划 / 结果"], ["计划时刻", "wide-column"], ["实际时刻"], ["来源", "schedule-column"],
  ], displayed.map((entry) => activityRow(entry, selected)), isRuns ? "自动化运行" : "触发记录")
    : empty("暂无记录", "可更换筛选，或等待计划产生发生。"));
  detail.hidden = !route.key;
  layout.toggleAttribute("data-has-detail", Boolean(route.key));
  layout.toggleAttribute("data-drill", Boolean(route.key));
  if (route.key) renderOccurrence(selected, detail);
}

function groupUnchanged(rows) {
  const groups = [];
  for (const entry of rows) {
    const previous = groups.at(-1);
    if (entry.state === "unchanged" && previous?.state === "unchanged" && previous.planId === entry.planId) previous.entries.push(entry);
    else groups.push({ ...entry, entries: [entry] });
  }
  return groups;
}

function occurrenceLink(entry, label = entry.title) {
  const id = `row-${entry.id}`;
  const href = `#${route.tab}/${entry.id}`;
  return anchor(href, label, {
    id, class: "row-link",
    onClick: (event) => {
      event.preventDefault();
      rememberList("activity-master", id);
      go(href, "occurrence-title");
    },
  });
}

function activityRow(entry, selected) {
  const group = entry.entries.length > 1;
  const title = group
    ? node("details", { class: "activity-fold", id: `fold-${entry.id}`, open: entry.entries.some(({ id }) => id === selected?.id || `row-${id}` === focusOnList) },
      node("summary", {}, `${entry.title} · ${entry.entries.length} 次无变化`),
      node("ul", {}, entry.entries.map((item) => node("li", {}, occurrenceLink(item, timeLabel(item.actual))))))
    : node("div", {}, occurrenceLink(entry), node("div", { class: "row-meta" }, resultBadge(entry)));
  return node("tr", { "data-selected": entry.entries.some(({ id }) => id === selected?.id) },
    node("td", {}, title), node("td", { class: "wide-column" }, timeLabel(entry.planned)),
    node("td", {}, timeLabel(entry.actual)), node("td", { class: "schedule-column" }, entry.method === "manual" ? "手动" : "自动"));
}

function renderOccurrence(entry, detail) {
  const title = entry?.title ?? "未找到该记录";
  const plan = entry ? planById(entry.planId) : null;
  detail.replaceChildren(node("div", { class: "detail-head" },
    button("返回记录", { class: "hu-btn hu-btn-ghost detail-back", glyph: "ArrowLeft", onClick: () => returnToList(route.tab) }),
    node("div", { class: "inline headline" }, node("h2", { id: "occurrence-title", tabindex: "-1" }, title),
      iconButton("关闭记录详情", "X", () => returnToList(route.tab), { class: "hu-btn hu-btn-ghost icon-button detail-close" })),
    entry ? node("div", { class: "inline tight" }, resultBadge(entry), node("small", { class: "mono" }, `r${entry.revision}`)) : null));
  if (!entry) return;
  detail.append(...domChildren([
    entry.reason ? detailBlock("结果", node("p", {}, entry.reason)) : null,
    detailBlock("发生信息", facts([
      ["触发方式", entry.method === "manual" ? "手动" : "自动"],
      ["计划时刻", timeLabel(entry.planned)], ["实际时刻", timeLabel(entry.actual)], ["时区", zone],
      ...(entry.acceptedAt ? [["业务受理", timeLabel(entry.acceptedAt)]] : []),
      ...(entry.finishedAt ? [["业务结束", timeLabel(entry.finishedAt)]] : []),
      ["原计划", node("code", {}, entry.planId)], ["发生编号", node("code", {}, entry.id)],
      ...(entry.confirmedVersion ? [["确认草稿", `v${entry.confirmedVersion}`]] : []),
    ])),
    detailBlock("逐项效果",
      entry.effects.length ? node("ul", { class: "effects" }, entry.effects.map((effect) => node("li", {}, effect.href ? sourceLink(effect.href, effect.text) : effect.text))) : node("p", { class: "muted" }, "没有业务效果"),
      entry.operation ? sourceLink(`#mail/${plan.object}`, `查看 Outbox · ${entry.operation}`) : null,
      plan && !plan.deleted ? sourceLink(`#plans/${plan.id}`, "在自动化中管理") : null),
  ]));
}

function drawSource() {
  byId("center").hidden = true;
  const view = byId("source-view");
  view.hidden = false;
  const tasks = route.view === "tasks";
  const entity = route.key;
  const items = tasks ? Object.entries(fixtures.tasks) : [...Object.entries(fixtures.drafts), ...Object.entries(fixtures.accounts)];
  const hrefFor = (id) => tasks ? `#tasks/${id}/reminders` : `#mail/${id}`;
  view.replaceChildren(
    node("header", { class: "page-title" }, node("h1", {}, tasks ? "任务" : "邮件")),
    node("div", { class: "source-grid" },
      node("nav", { class: "source-sidebar", "aria-label": tasks ? "来源任务" : "草稿与账户" },
        items.map(([id, item]) => anchor(hrefFor(id), item.name, { class: "hu-btn hu-btn-ghost wrap", "aria-current": id === entity ? "page" : null }))),
      tasks ? drawTask(entity) : drawMail(entity)));
}

function sourceCard(plan, options = {}) {
  const status = planStatus(plan);
  const canEdit = !readOnly() && !["disabled", "attention", "done"].includes(status);
  return node("article", { class: "source-card", "data-plan-id": plan.id, "data-revision": plan.revision },
    node("div", { class: "inline" }, node("strong", {}, plan.title), statusBadge(plan)),
    node("p", { class: "muted" }, `${scheduleLabel(plan.trigger)} · ${zone} · r${plan.revision}`),
    plan.confirmedVersion ? node("p", {}, `确认草稿 v${plan.confirmedVersion}`) : null,
    statusReason(plan) ? node("p", {}, statusReason(plan)) : null,
    options.reconfirm ? button("确认当前版本", { id: "confirm-current-version", onClick: () => reconfirmVersion(plan) }) : null,
    node("div", { class: "toolbar", "data-control-toolbar": "" },
      sourceLink(`#plans/${plan.id}`, "在自动化中管理"),
      canEdit ? button("快捷改期", { id: `quick-${plan.id}`, glyph: "Pencil", onClick: () => openEditor({ plan, quick: true }) }) : null));
}

function drawTask(taskId) {
  const item = fixtures.tasks[taskId];
  const done = taskId === "task-weekly" && state.taskComplete;
  const plans = sourceObjects("tasks", taskId);
  return node("article", { class: "source-content", "aria-labelledby": "source-title" },
    node("div", { class: "inline" }, node("h2", { id: "source-title", tabindex: "-1" }, item.name),
      item.reference ? node("span", { class: "mono muted" }, item.reference) : null,
      badge(done ? "已完成" : "待办", done ? "success" : "neutral")),
    node("p", { class: "muted" }, item.description),
    detailBlock("任务信息", facts([["分类", item.list], ["标签", item.tags]])),
    node("section", { class: "detail-block", id: "task-reminder-section", "aria-labelledby": "task-reminders" },
      node("div", { class: "inline headline" },
        node("h3", { id: "task-reminders", tabindex: "-1" }, "提醒"),
        !readOnly() && !done ? button("添加提醒", { id: "task-add-reminder", glyph: "Plus",
          onClick: () => openEditor({ action: "tasks.remind", object: taskId, label: "添加任务提醒" }),
        }) : null),
      readOnly() ? banner("当前 Vault 为只读，无法修改提醒。", "warning") : null,
      done ? banner("任务已完成，本次到期将跳过通知。", "warning") : null,
      plans.length ? plans.map((plan) => sourceCard(plan)) : node("p", { class: "muted" }, "此任务暂无提醒。")));
}

function drawMail(id) {
  const draftInfo = fixtures.drafts[id];
  const account = fixtures.accounts[id];
  const plans = sourceObjects("mail", id);
  const operations = state.history.filter((entry) => entry.operation && planById(entry.planId)?.object === id);
  return node("article", { class: "source-content", "aria-labelledby": "source-title" },
    node("div", { class: "inline" }, node("h2", { id: "source-title", tabindex: "-1" }, (draftInfo ?? account).name),
      draftInfo ? badge(`草稿 v${draftVersion(id)}`) : badge("邮箱账户")),
    readOnly() ? banner("当前 Vault 为只读。可查看草稿、计划和 Outbox。", "warning") : null,
    !mailAvailable() ? banner(state.scene === "mailNever" ? "Mail 尚未启用。此来源没有已登记的计划。" : "Mail 插件已停用，计划和回执仍可查阅。", "warning") : null,
    draftInfo ? detailBlock("草稿摘要", facts([["发件账户", draftInfo.account], ["收件人摘要", draftInfo.recipients]]))
      : detailBlock("账户信息", facts([["地址", account.address], ["连接状态", mailAvailable() ? "可用" : "不可用"]])),
    detailBlock(draftInfo ? "定时发送" : "同步计划",
      draftInfo && !readOnly() && mailAvailable() ? node("div", {},
        button("安排定时发送", { id: "mail-add-plan", glyph: "Plus", onClick: () => openEditor({ action: "mail.send", object: id, label: "安排定时发送" }) })) : null,
      plans.length ? plans.map((plan) => sourceCard(plan, {
        reconfirm: planStatus(plan) === "attention" && mailAvailable() && !readOnly(),
      })) : node("p", { class: "muted" }, "暂无关联计划。")),
    draftInfo ? detailBlock("发件箱 Outbox",
      operations.length ? operations.map(outboxCard) : node("p", { class: "muted" }, "暂无投递回执。")) : null);
}

function reconfirmVersion(plan) {
  const mail = fixtures.drafts[plan.object];
  const nextVersion = draftVersion(plan.object);
  confirmAction({
    title: "确认当前草稿版本？", confirm: `确认 v${nextVersion}`,
    content: facts([["原确认版本", `v${plan.confirmedVersion}`], ["当前草稿", `v${nextVersion}`],
      ["账户", mail.account], ["收件人摘要", mail.recipients], ["有效发送窗口", `${plan.params.window} 分钟`]]),
    action: () => {
      plan.confirmedVersion = nextVersion;
      plan.revision += 1;
      plan.finished = false;
      refreshView(`quick-${plan.id}`);
      announce("已确认当前草稿版本，旧修订排期已撤销");
    },
  });
}

function outboxCard(entry) {
  const retryable = entry.state === "partial" && entry.effects.some(({ text }) => text.includes("明确未投递"));
  return node("article", { class: "source-card", "data-operation-id": entry.operation },
    node("div", { class: "inline" }, node("code", {}, entry.operation), resultBadge(entry)),
    node("p", {}, entry.reason),
    entry.effects.length ? node("ul", { class: "effects" }, entry.effects.map((effect) => node("li", {}, effect.text))) : null,
    node("div", { class: "toolbar", "data-control-toolbar": "" },
      sourceLink(`#history/${entry.id}`, "查看原发生"),
      entry.state === "unknown" && mailAvailable() ? button("核对原操作", { onClick: () => {
        entry.reason = "原操作仍待核实，本次查询未重新提交投递。";
        refreshView("source-title");
        announce("仍待核实，同一操作没有重新投递");
      } }) : null,
      retryable && !readOnly() && mailAvailable() ? button("仅重试未投递收件人", { onClick: () => retryRecipients(entry) }) : null,
    ));
}

function retryRecipients(entry) {
  confirmAction({
    title: "重试明确未投递的收件人？", confirm: "重试未投递收件人",
    content: node("div", {},
      node("p", {}, `原操作 ${entry.operation}`),
      node("ul", {}, entry.effects.filter(({ text }) => text.includes("明确未投递")).map((effect) => node("li", {}, effect.text)))),
    action: () => {
      entry.effects = entry.effects.map((effect) => ({ ...effect, text: effect.text.replace("明确未投递", "重试后已送达") }));
      entry.state = "success";
      entry.reason = "原 Outbox 操作已结束，本次仅重试此前明确未投递的收件人。";
      refreshView("source-title");
      announce("模拟重试完成，原 Outbox 操作编号保持不变");
    },
  });
}

function openScenarios() {
  const panel = node("div", { class: "dialog-body" },
    node("p", { class: "muted" }, `本地模拟 · 原型时钟为 ${timeLabel(demoNow)}（${zone}）。刷新或复位可回到示例初始状态。`),
    node("div", { class: "field-row" },
      formField("demo-scene", "Vault / 来源状态", selectControl("demo-scene", [
        ["normal", "示例 Vault"], ["readonly", "只读 Vault"], ["empty", "空 Vault"],
        ["loadFailure", "读取失败"], ["mailDisabled", "Mail 已停用"], ["mailNever", "Mail 从未启用"],
      ], state.scene, { onChange: (event) => {
        state.scene = event.target.value;
        state.reads = state.scene === "loadFailure" ? "failed" : "ready";
        if (state.scene === "mailNever") state.filters.plugin = "mail";
        else if (state.scene === "empty") state.filters = { kind: "all", query: "", plugin: "", action: "", status: "" };
        state.filters.action = "";
        state.page = 1;
        refreshView();
      } })),
      formField("demo-write", "下次表单保存", selectControl("demo-write", [
        ["normal", "正常"], ["failure", "失败后可重试"], ["conflict", "过期修订（编辑现有计划）"],
        ["uncertain", "写入后响应丢失"], ["fixed", "混入固定字段，整批拒绝"],
      ], state.nextWrite, { onChange: (event) => { state.nextWrite = event.target.value; } })),
      formField("demo-appearance", "明暗", selectControl("demo-appearance", [["light", "浅色"], ["dark", "深色"]],
        document.documentElement.dataset.mode, { onChange: (event) => { document.documentElement.dataset.mode = event.target.value; } })),
      formField("demo-density", "外观密度", selectControl("demo-density", [["default", "默认"], ["compact", "紧凑"], ["touch", "触摸"]],
        document.documentElement.dataset.density, { onChange: (event) => { document.documentElement.dataset.density = event.target.value; } }))),
    node("div", { class: "inline" },
      demoToggle("demo-drift", "周报草稿已保存为 v8", state.draftVersion === 8, (checked) => {
        state.draftVersion = checked ? 8 : 7; refreshView();
      }),
      demoToggle("demo-task-done", "周会材料已完成", state.taskComplete, (checked) => {
        state.taskComplete = checked; refreshView();
      })),
    node("section", {}, node("h2", {}, "模拟到期"),
      node("p", { class: "muted" }, "推进一条一次性计划，检查历史和来源回执。"),
      node("div", { class: "inline" },
        demoDueButton("周会提醒到期", "plan-task-weekly"),
        demoDueButton("周报草稿到期", "plan-mail-weekly"),
        demoDueButton("周报超过发送窗口", "plan-mail-weekly", true)),
      node("div", { class: "inline" }, button("推进已受理的周报投递", { id: "advance-outbox", onClick: advanceOutbox,
        disabled: readOnly() || !mailAvailable(),
      }))),
    node("section", {}, node("h2", {}, "示例入口"),
      node("div", { class: "inline" },
        demoLink("#tasks/T2/reminders", "T2 提醒"),
        demoLink("#plans/plan-knowledge", "全固定计划"),
        demoLink("#history/occ-mail-unknown", "Outbox 待核实"),
        demoLink("#history/occ-scan-failure", "失败记录"))));
  demoDialog.replaceChildren(dialogTitle("demo-title", "原型场景", () => demoDialog.close()), panel,
    node("div", { class: "dialog-foot" },
      button("复位样例", { id: "reset-preview", onClick: resetPreview }),
      button("返回工作台", { variant: "primary", onClick: () => demoDialog.close() })));
  const first = byId("demo-scene");
  first.setAttribute("autofocus", "");
  demoDialog.showModal();
}

function demoToggle(id, label, checked, update) {
  return node("label", { class: "confirm-check" },
    node("input", { id, type: "checkbox", checked, onChange: (event) => update(event.target.checked) }), label);
}

function demoLink(href, title) {
  return anchor(href, title, { class: "hu-btn", onClick: () => demoDialog.close() });
}

function demoDueButton(label, id, expired = false) {
  return button(label, { onClick: () => {
    const plan = planById(id);
    const status = planStatus(plan);
    if (readOnly() || !visiblePlans().includes(plan) || !["enabled", "attention"].includes(status) || plan.finished) {
      announce("当前计划没有可领取的时隙");
      return;
    }
    let entry;
    if (expired && status === "enabled") {
      entry = {
        id: `occ-demo-${state.nextOccurrence++}`, planId: plan.id, title: plan.title, revision: plan.revision,
        method: "auto", planned: plan.trigger.at, actual: timePart(timeValue(plan.trigger.at) + (plan.params.window + 1) * duration.minutes),
        state: "missed", reason: "已超过确认的有效发送窗口，未向 Outbox 提交。", effects: [],
      };
      state.history.unshift(entry);
      plan.finished = true;
    } else entry = simulateDue(plan);
    if (!entry) { announce("当前计划没有可领取的时隙"); return; }
    demoDialog.close();
    state.historyPlan = plan.id;
    go(`#history/${entry.id}`, "occurrence-title");
  } });
}

function advanceOutbox() {
  if (readOnly() || !mailAvailable()) return;
  const entry = state.history.find(({ planId, state: result }) => planId === "plan-mail-weekly" && result === "accepted");
  if (!entry) {
    announce("没有等待结果的周报投递");
    return;
  }
  entry.state = "partial";
  entry.reason = "1 位已送达，1 位明确未投递。";
  entry.effects = [{ text: "y***@…test · 已送达" }, { text: "l***@…test · 明确未投递" }];
  demoDialog.close();
  go("#mail/draft-weekly", "source-title");
}

function resetPreview() {
  state = freshState();
  narrowScroll = restoreScroll = focusOnList = null;
  document.documentElement.dataset.density = "default";
  document.documentElement.dataset.mode = "light";
  demoDialog.close();
  go("#plans", "query");
  stage.scrollTop = 0;
  announce("已复位样例");
}

filterForm.addEventListener("submit", (event) => event.preventDefault());
filterForm.addEventListener("input", (event) => {
  if (event.target.name !== "query") return;
  state.filters.query = event.target.value;
  state.page = 1;
  drawPlans();
});
filterForm.addEventListener("change", (event) => {
  const { name, value } = event.target;
  if (!["plugin", "action", "status"].includes(name)) return;
  state.filters[name] = value;
  if (name === "plugin") {
    state.filters.action = "";
    syncFilters();
  }
  state.page = 1;
  drawPlans();
});
for (const control of filterForm.querySelectorAll("[data-kind]")) control.addEventListener("click", () => {
  state.filters.kind = control.dataset.kind;
  state.page = 1;
  syncFilters();
  drawPlans();
});

byId("demo-trigger").prepend(icon("SlidersHorizontal"));
byId("demo-trigger").addEventListener("click", openScenarios);
byId("search-icon").append(icon("Search"));
byId("nav-trigger").append(icon("Menu"));
byId("nav-trigger").setAttribute("aria-expanded", "false");
byId("nav-trigger").addEventListener("click", () => {
  navigation.replaceChildren(dialogTitle("nav-title", "工作台导航", () => navigation.close()),
    node("nav", { "aria-label": "工作台导航" }, modules.map(({ view, title, glyph, href }) =>
      anchor(href, [icon(glyph), title], { "aria-current": route.view === view ? "page" : null, onClick: () => navigation.close() }))));
  byId("nav-trigger").setAttribute("aria-expanded", "true");
  navigation.showModal();
});
navigation.addEventListener("close", () => byId("nav-trigger").setAttribute("aria-expanded", "false"));
navigation.addEventListener("click", (event) => {
  if (event.target !== navigation) return;
  const rect = navigation.getBoundingClientRect();
  if (event.clientX > rect.right || event.clientY > rect.bottom) navigation.close();
});
document.querySelector(".skip").addEventListener("click", (event) => {
  event.preventDefault();
  byId(route.view === "center" ? "workspace-heading" : "source-title").focus();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || document.querySelector("dialog[open]") || !route.key || route.view !== "center" || !isNarrow()) return;
  event.preventDefault();
  returnToList(route.tab);
});
window.addEventListener("hashchange", () => readRoute());
readRoute({ initial: true });
