"use strict";
const $ = (selector, root = document) => root.querySelector(selector);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const icon = (name) => `<svg aria-hidden="true" class="ico"><use href="#i-${esc(name)}"></use></svg>`;
function btn(act, label, { i, id = "", cls = "", only = false, disabled = false, attr = "", space, hint = false } = {}) {
  const name = esc(label);
  const caption = only ? `aria-label="${name}"${hint ? "" : ` title="${name}"`}` : "";
  const button = `<button type="button" data-act="${act}" data-id="${esc(id)}" class="${cls}${only ? " icon-only" : ""}" ${disabled ? "disabled" : ""} ${attr} ${caption}>${space ? spaceMark(space,false) : i ? icon(i) : ""}${only ? "" : name}</button>`;
  return hint ? `<span class="hint-tool">${button}<span class="button-hint" role="tooltip" aria-hidden="true">${name}</span></span>` : button;
}
function sessionMark(state, named = false) {
  const label = esc(stateNames[state]);
  const semantics = named ? `role="img" aria-label="${label}" title="${label}"` : 'aria-hidden="true"';
  return `<i class="dot ${esc(state)}" ${semantics}></i>`;
}
const badge = (t) => (t.origin === "external" ? "外部" : t.origin === "task" ? "受控任务" : "");
const heading = (title, detail = "", state = "") =>
  `<div class="section-heading"><h2>${state ? sessionMark(state) : ""}${esc(title)}</h2>${detail ? `<small>${esc(detail)}</small>` : ""}</div>`;
function announce(message, alreadyVisible = false) {
  const notice = $("#notice");
  notice.classList.toggle("screen-reader", alreadyVisible);
  notice.textContent = message;
}
function groupTerms(list) {
  const ordered = [],
    seen = new Set(),
    ids = new Set(list.map((t) => t.id));
  function visit(t, depth) {
    if (seen.has(t.id)) return;
    seen.add(t.id);
    ordered.push({ t, depth });
    for (const child of list.filter((x) => x.parent === t.id)) visit(child, depth + 1);
  }
  list.filter((t) => !ids.has(t.parent)).forEach((t) => visit(t, 0));
  list.forEach((t) => visit(t, 0));
  return ordered;
}
function sessionLines(items, active) {
  if (!items.length) return "";
  return `<div class="session-list">${groupTerms(items)
    .map(
      ({ t, depth }) =>
        `<div class="session-line" style="padding-inline-start:${Math.min(depth, 3) * 9}px"><button type="button" data-act="term" data-id="${esc(t.id)}" class="${active?.id === t.id ? "selected" : ""}" title="${esc(`${providers[t.provider]} · ${t.name} · ${statusOf(t)}`)}">${depth ? icon("CornerDownRight") : ""}${icon(t.provider)}<span class="ellipsis">${esc(t.name)}</span>${badge(t) ? `<small>${badge(t)}</small>` : ""}${sessionMark(sessionState(t), true)}</button></div>`,
    )
    .join("")}</div>`;
}
function spaceChildren(s, items, active) {
  if (!s.branch && !s.linked.length) return sessionLines(items, active);
  const rows = checkouts(s)
    .map((w) => {
      const members = items.filter((t) => checkoutOf(s, t)?.root === w.root);
      const label = w.branch || "分离 HEAD";
      const folded = state.foldedTrees.includes(foldKey(s, w.root));
      return `<div class="checkout-row"><div class="tree-controls">${btn("fold-tree", `${folded ? "展开" : "收起"} ${s.name} 的 ${label}`, { id: w.root, only: true, i: folded ? "ChevronRight" : "ChevronDown", cls: "disclose", attr: `data-project="${esc(s.id)}" aria-expanded="${!folded}"` })}<button type="button" data-act="checkout" data-project="${esc(s.id)}" data-id="${esc(w.root)}" aria-pressed="${state.current.id === s.id && w.root === s.selectedRoot}" title="${esc(w.root)}">${icon("GitBranch")}<span class="ellipsis">${esc(label)}</span><small>${w.primary ? "主工作树" : "worktree"}</small><span class="count">${members.length}</span></button></div>${folded ? "" : sessionLines(members, active)}</div>`;
    })
    .join("");
  const other = items.filter((t) => !checkoutOf(s, t));
  return rows + (other.length ? `<small>其他目录</small>${sessionLines(other, active)}` : "");
}
function sidebar() {
  const current = scopeSpace(),
    active = activeSession();
  const groups = state.hosts
    .map((h) => {
      const expanded = state.expanded.includes(h.id);
      const spaces = state.spaces.filter((s) => s.host === h.id);
      const list = spaces
        .filter((s) => !s.hidden)
        .map((s) => {
          const selected = current === s && !["vault","vault-graph","notes"].includes(ui.reviewPage),
            items = liveFor(s);
          const open = state.openProjects.includes(s.id);
          const sessions = open ? spaceChildren(s, items, active) : "";
          return `<div class="space-line">${btn("fold-project", `${open ? "收起" : "展开"} ${s.name} 项目`, { id: s.id, only: true, i: open ? "ChevronDown" : "ChevronRight", cls: "disclose", attr: `aria-expanded="${open}"` })}<button type="button" data-act="space" data-id="${esc(s.id)}" class="${selected ? "current" : ""}" ${selected ? 'aria-current="page"' : ""} title="${esc(h.name + " / " + s.root + " · " + spaceColor(s.colorSlot)[0])}">${spaceMark(s, open)}<span class="ellipsis">${esc(s.name)}</span><span class="count">${items.length}</span></button>${spaceMenuButton(s, true)}</div>${sessions}`;
        })
        .join("");
      const loose = looseFor(h.id),
        hidden = spaces.filter((s) => s.hidden);
      return `<section class="host-group" aria-label="${esc(h.name)}"><div class="host-line"><button type="button" class="host-toggle" data-act="fold" data-id="${h.id}" aria-expanded="${expanded}" aria-controls="group-${h.id}">${icon(expanded ? "ChevronDown" : "ChevronRight")}${icon(h.id === "local" ? "Monitor" : "Server")}<span class="ellipsis">${esc(h.name)}</span></button><small class="host-state ${connectionState(h)}">${esc(connectionNames[connectionState(h)])}</small>${btn("new-space", `在 ${h.name} 新建 Space`, { i: "Plus", id: h.id, only: true, disabled: !isConnected(h) })}</div><div class="space-list" id="group-${h.id}" ${expanded ? "" : "hidden"}>${list}${!spaces.length ? `<small>暂无 Space</small>` : ""}${loose.length ? btn("inbox", `未归类 · ${loose.length}`, { i: "Inbox", id: h.id, cls: "loose-link" }) : ""}${hidden.length ? btn("hidden", `已隐藏 · ${hidden.length}`, { id: h.id, cls: "hidden-link" }) : ""}</div></section>`;
    })
    .join("");
  $("#sidebar").innerHTML =
    `<div class="brand"><span class="brand-mark">${icon("SquareTerminal")}</span><strong>Home CLI</strong>${btn("search", "快速查找", { i: "Search", only: true })}${btn("nav", "返回工作区", { i: "PanelLeftClose", only: true, cls: "mobile-nav" })}</div><div class="side-intro">${btn("activity", "全部会话", { i: "Activity", cls: state.current.page === "activity" ? "chosen" : "" })}</div><div class="side-scroll"><h2 class="side-title">机器与 Space</h2>${groups}</div><div class="side-foot">${btn("machines", "机器管理", { i: "Server" })}${btn("theme", state.mode === "dark" ? "切换浅色" : "切换深色", { i: state.mode === "dark" ? "Sun" : "Moon", only: true })}</div>`;
}
function head(label, title, metadata = "", actions = "", device) {
  return `<header class="work-head"><div class="crumb">${btn("nav", "打开导航", { cls: "mobile-nav", only: true, i: "PanelLeft" })}${icon(device?.id === "local" ? "Monitor" : device ? "Server" : "PanelsTopLeft")}<span>${esc(device?.name || "Home CLI")}</span><span class="divider">/</span><span>${esc(label)}</span>${device ? `<span class="spacer"></span><i aria-hidden="true" class="machine-dot ${connectionState(device)}"></i>${esc(connectionNames[connectionState(device)])}` : ""}</div><div class="title-row"><h1>${esc(title)}</h1><div class="title-actions">${actions}</div></div>${metadata ? `<div class="scope-meta">${metadata}</div>` : ""}</header>`;
}
function termRow(t, detail = "", depth = 0) {
  return `<button type="button" data-act="term" data-id="${esc(t.id)}" class="list-row" style="padding-inline-start:${4 + depth * 14}px">${depth ? icon("CornerDownRight") : ""}${icon(t.provider)}<span><strong>${esc(t.name)}</strong><span class="sub">${esc(detail || `${providers[t.provider]} · ${addressOf(t)}`)}</span></span><span class="spacer"></span><span class="tag">${esc(badge(t))}</span>${sessionMark(sessionState(t))}<small>${esc(statusOf(t))}</small>${icon("ChevronRight")}</button>`;
}
function empty(title, copy, actions = "", i = "FolderOpen") {
  return `<section class="empty">${icon(i)}<h2>${esc(title)}</h2><p>${esc(copy)}</p><div class="tools">${actions}</div></section>`;
}
function sampleOutput(t) {
  const h = hostById(t.host);
  if (t.sample === "review")
    return `<p class="term-title">${icon("codex")} Codex</p><p class="muted">工作目录　${esc(t.cwd)}</p><p class="callout">› 检查 Home CLI 的 Space 归属规则。</p><p>已找到工作区配置，以及本机和远程的启动入口。</p><div class="log"><span class="reply">✓</span> 读取工作区配置<br><span class="reply">✓</span> 核对终端启动回执<br><span class="reply">✓</span> 确认机器身份</div><p class="prompt">下一步先检查哪一侧？</p>`;
  if (t.sample === "shell")
    return `<p class="term-title">${icon("shell")} ${esc(h.name)} · Shell</p><div class="log"><span class="prompt">$ pwd</span><br>${esc(t.launchCwd)}<br><br><span class="prompt">$ hc ls</span><br>${esc(
      state.terms
        .filter((x) => x.host === t.host && live(x))
        .map((x) => `${x.address.padEnd(6)} ${providers[x.provider]}  ${x.name}`)
        .join("\n"),
    )}</div>`;
  return `<p class="term-title">${icon(t.provider)} ${esc(providers[t.provider])}</p><p class="muted">${esc(addressOf(t))} · ${esc(t.cwd || "目录待确认")}</p><p>${t.resume ? "已从所选历史恢复。" : t.origin === "task" ? "正在等待任务调度结果。" : t.origin === "external" ? "已附着到外部启动的终端。" : "会话已就绪。"}</p>${t.options ? `<p class="muted">${esc(t.options)}</p>` : ""}`;
}
function pane(t) {
  const online = isConnected(hostById(t.host)),
    current = activeSession()?.id === t.id;
  const onlineInput = controllable(t);
  const tree = checkoutOf(resolveSpace(t), t);
  return `<section class="pane ${current ? "current" : ""}" data-pane="${esc(t.id)}" aria-label="${esc(`${t.name} 分栏`)}"><div class="pane-head">${icon(t.provider)}<span class="label ellipsis">${esc(t.name)}</span>${sessionMark(sessionState(t))}<span class="tag">${esc(statusOf(t))}</span><code>${esc(addressOf(t))}</code>${btn("pane-actions", `${t.name}的操作`, { i: "Ellipsis", id: t.id, only: true })}${btn("detach", `收起${t.name}视图`, { i: "X", id: t.id, only: true })}</div>${tree?.branch ? `<div class="pane-worktree" title="${esc(tree.root)}">${icon("GitBranch")}<b>${esc(tree.branch)}</b><code>${esc(tree.root)}</code></div>` : t.origin === "external" ? `<div class="pane-worktree">实际目录 <code>${esc(t.cwd || "待确认")}</code></div>` : ""}<div class="transcript" tabindex="0" aria-label="模拟终端输出">${sampleOutput(t)}${t.lines.map((l) => `<p class="log ${l.type === "in" ? "prompt" : "reply"}">${esc(l.value)}</p>`).join("")}</div>${onlineInput ? `<form class="command" data-command="${esc(t.id)}"><span aria-hidden="true">›</span><input class="command-input" aria-label="${esc(t.name)}的终端输入" value="${esc(drafts.get(t.id) || "")}" placeholder="${t.provider === "shell" ? "输入 pwd、hc ls 或 echo…" : "输入消息…"}" autocomplete="off"><button type="submit" class="icon-only" aria-label="发送到${esc(t.name)}">${icon("ArrowRight")}</button></form>` : `<div class="pane-info">${esc(!online ? "连接离线，等待核对原进程。" : !live(t) ? stateNames[t.state] : t.origin === "task" ? "受控任务 · 观察输出" : "观察模式 · 输入由另一视图持有")}${t.observed && live(t) && online ? btn("take", "接管输入", { id: t.id }) : ""}</div>`}</section>`;
}
function drawTree(tree) {
  if (typeof tree === "string") return pane(termById(tree));
  return `<div class="split ${tree.axis}">${drawTree(tree.first)}${drawTree(tree.second)}</div>`;
}
function bar(host, count) {
  return `<div class="statusline">${icon("Cable")}<span>HC · ${esc(host.name)}</span><span>／</span><span>${isConnected(host) ? `${count} 个活跃会话` : `${count} 个上次可见 · 待核对`}</span><span class="tail">当前 Vault</span></div>`;
}
function offline(h) {
  if (h.connection === "needs_update")
    return `<div class="context-bar" data-hc-host="${esc(h.id)}">${icon("Server")}<span data-hc-note>${esc(hcCheckNote(h) || h.name + " 需要更新 HC 后才能接回终端。")}</span>${hcCheckButton(h)}</div>`;
  return isConnected(h)
    ? ""
    : `<div class="context-bar">${icon("Unplug")}<span>显示上次布局，终端状态待核对。</span>${btn("reconnect", "重新连接", { id: h.id, cls: "outlined" })}</div>`;
}
function spaceView(s) {
  const h = hostById(s.host),
    active = liveFor(s),
    target = selectedCheckout(s);
  const controls =
    btn("launch", "新建会话", { i: "Plus", cls: "primary", disabled: !isConnected(h) }) +
    spaceMenuButton(s);
  let html =
    head(
      "Space",
      s.name,
      `${spaceMark(s,true)}<code>${esc(target.root)}</code>${target.branch ? `${icon("GitBranch")}<span>${esc(target.branch)}</span>` : ""}`,
      controls,
      h,
    ) + offline(h);
  html += `<nav class="subnav" aria-label="Space 工具">${[
    ["terminal", "终端", "SquareTerminal"],
    ["files", "文件", "Files"],
    ["changes", "变更", "GitPullRequest"],
    ["history", "历史", "History"],
  ]
    .map(([id, label, i]) => btn("tool", label, { id, i, attr: `aria-pressed="${id === ui.tool}"` }))
    .join("")}</nav>`;
  const header = html;
  html = "";
  const temporary = termById(state.temporary);
  if (s.treeLanding && !temporary) {
    html += empty(
      "这个工作树还没有活跃会话",
      `${target.branch || s.name} · ${target.root}`,
      btn("launch", "在此工作树启动", { i: "Plus", cls: "outlined", disabled: !isConnected(h) }),
    );
  } else if (s.tabs.length || temporary) {
    const tab = s.tabs.find((x) => x.id === s.activeTab) || s.tabs[0];
    const labels = s.tabs
      .map((item) => {
        const ids = members(item.tree),
          first = termById(ids[0]);
        return btn("tab", `${first.name}${ids.length > 1 ? ` · ${ids.length} 栏` : ""}`, {
          id: item.id,
          i: first.provider,
          cls: !temporary && tab === item ? "active-tab" : "",
          attr: `aria-pressed="${!temporary && tab === item}"`,
        });
      })
      .join("");
    html += `<div class="tabs" aria-label="终端标签">${labels}${temporary ? `<span class="tag">临时视图 · ${esc(temporary.name)}</span>` : ""}<div class="tools">${temporary && live(temporary) && isConnected(h) ? (temporary.origin === "manual" ? btn("place", "放回标签", { id: temporary.id }) : temporary.origin === "external" ? btn("classify", "归入 Space", { id: temporary.id }) : "") : ""}${btn("split", "新建分栏", { i: "Columns2", only: true, disabled: !isConnected(h) || !tab || !!temporary })}</div></div><div class="canvas">${temporary ? pane(temporary) : drawTree(tab.tree)}</div>`;
  } else {
    html += empty(
      active.length ? "视图已收起" : "这个 Space 还没有终端",
      active.length
        ? `这里有 ${active.length} 个活跃会话，可重新接入原进程。`
        : "Space 已保存。可以在这个目录启动 Agent CLI 或 Shell。",
      active.length
        ? btn("term", "打开原终端", { id: active[0].id, i: "Link2", disabled: !isConnected(h) })
        : btn("launch", "启动第一个会话", { i: "Plus", cls: "outlined", disabled: !isConnected(h) }),
    );
  }
  const showWorktree = ui.tool === "files" && s.branch && isConnected(h) && (!temporary || checkoutOf(s, temporary));
  const worktreeAction = showWorktree
    ? btn("worktree", "新建 Git 工作树", { i: "GitBranch", only: true, hint: true, cls: "compact-tool" })
    : "";
  const inspector =
    ui.tool === "terminal"
      ? ""
      : `<aside class="inspector" aria-label="工作区辅助面板"><div class="aux-head"><strong>${esc({ files: "文件", changes: "变更", history: "历史" }[ui.tool])}</strong><span class="spacer"></span>${worktreeAction}${btn("tool", "关闭辅助面板", { i: "X", id: "terminal", only: true, hint: true, cls: "compact-tool" })}</div>${auxiliary(s)}</aside>`;
  return (
    header +
    `<div class="work-surface"><div class="term-surface">${html}</div>${inspector}</div>` +
    bar(h, active.length)
  );
}
function inboxView(h) {
  const list = looseFor(h.id),
    t = termById(state.temporary),
    groups = new Map();
  for (const row of list) {
    const key = row.launchCwd || "目录待确认";
    groups.set(key, [...(groups.get(key) || []), row]);
  }
  let html = head("外部发现", "未归类", `<span>在这台机器发现的终端按目录显示。</span>`, "", h) + offline(h);
  if (t) {
    html += `<div class="tabs">${btn("inbox", "返回目录列表", { i: "ArrowLeft", id: h.id })}<span class="spacer"></span>${btn("classify", "归入 Space", { i: "Folder", id: t.id, disabled: !live(t) || !isConnected(h) })}${btn("save-group", "保存为常用 Space", { i: "FolderPlus", id: t.id, disabled: !isConnected(h) })}</div><div class="canvas">${pane(t)}</div>`;
  } else if (!list.length) html += empty("未归类已清空", "新的外部终端会在核对归属后出现。", "", "Inbox");
  else
    html += `<div class="page-scroll">${[...groups]
      .map(
        ([dir, rows]) =>
          `<section>${heading(dir, `${rows.length} 个会话`)}${groupTerms(rows)
            .map(({ t, depth }) => termRow(t, "", depth))
            .join("")}</section>`,
      )
      .join("")}</div>`;
  return html + bar(h, list.length);
}
function matchingSessions() {
  const query = ui.search.trim().toLowerCase();
  return state.terms.filter(t => {
    if (!live(t) || (ui.filterHost && t.host !== ui.filterHost) || (ui.attentionOnly && sessionState(t) !== "action")) return false;
    if (!query) return true;
    const project = resolveSpace(t);
    return [t.name, providers[t.provider], addressOf(t), hostById(t.host).name, project?.name, t.cwd,
      t.launchCwd, checkoutOf(project,t)?.root, checkoutOf(project,t)?.branch]
      .join(" ").toLowerCase().includes(query);
  });
}
function activityRows(list) {
  if (!list.length) {
    const constrained = ui.search || ui.filterHost || ui.attentionOnly;
    return `<div class="activity-empty"><strong>${constrained ? "没有匹配的会话" : "暂无活跃会话"}</strong>${constrained ? btn("activity-reset","清空搜索与筛选",{cls:"outlined"}) : ""}</div>`;
  }
  const groups = new Map();
  function collect(key, name, members, state) {
    if (!groups.has(key)) groups.set(key, { name, members: [], state });
    groups.get(key).members.push(...members);
  }
  if (ui.priority) {
    const branches = [];
    for (const member of groupTerms(list)) {
      if (!member.depth) branches.push([]);
      branches.at(-1).push(member.t);
    }
    for (const branch of branches) {
      const priority = priorityStates.find(state => branch.some(t => sessionState(t) === state)) || "unverified";
      collect(priority, stateNames[priority], branch, priority);
    }
  } else {
    for (const t of list) {
      const project = resolveSpace(t);
      collect(JSON.stringify([t.host, project?.id || ""]), `${hostById(t.host).name} / ${project?.name || "未归类"}`, [t]);
    }
  }
  const ordered = ui.priority ? priorityStates.filter(level => groups.has(level)).map(level => groups.get(level)) : [...groups.values()];
  return ordered.map(({name,members,state}) => {
    const rows = groupTerms(members).map(({t,depth}) => {
      const project = resolveSpace(t);
      const scope = ui.priority ? [hostById(t.host).name, project?.name || "未归类"] : [];
      const branch = checkoutOf(project,t)?.branch;
      if (branch) scope.push(branch);
      return termRow(t, [...scope, addressOf(t)].join(" · "), depth);
    }).join("");
    return `<section class="session-group">${heading(name, String(members.length), state)}${rows}</section>`;
  }).join("");
}
function filterCaption() {
  return [ui.attentionOnly ? "待处理" : "", hostById(ui.filterHost)?.name].filter(Boolean).join(" · ") || "筛选";
}
function radioChoice(name,value,label,checked) {
  return `<label class="radio-pill"><input type="radio" name="${name}" value="${esc(value)}" ${checked ? "checked" : ""}><span>${esc(label)}</span></label>`;
}
function activityView() {
  const list = matchingSessions(), caption = filterCaption();
  const status = radioChoice("activity-status","all","全部",!ui.attentionOnly) + radioChoice("activity-status","action","待处理",ui.attentionOnly);
  const machines = radioChoice("activity-host","","全部",!ui.filterHost) +
    state.hosts.map(h => radioChoice("activity-host",h.id,h.name,h.id === ui.filterHost)).join("");
  const grouping = radioChoice("activity-group","priority","优先级",ui.priority) + radioChoice("activity-group","space","Space",!ui.priority);
  return head("会话","全部会话") + `<section class="page-scroll activity-page">
    <div class="activity-toolbar">
      <label class="activity-search">${icon("Search")}<input type="search" id="activity-search" aria-label="搜索会话名称、目录或 HC 地址" placeholder="搜索会话" value="${esc(ui.search)}"></label>
      <div class="activity-controls">
        <button type="button" id="activity-filter-toggle" data-act="activity-filters" aria-expanded="${ui.filtersOpen}" aria-controls="activity-conditions" aria-label="筛选会话 · ${esc(caption)}" class="filter-trigger${ui.filterHost || ui.attentionOnly ? " applied" : ""}">${icon("ListFilter")}<span class="ellipsis">${esc(caption)}</span>${icon("ChevronDown")}</button>
        <fieldset class="activity-grouping"><legend class="screen-reader">会话分组方式</legend>${grouping}</fieldset>
      </div>
    </div>
    <div id="activity-conditions" class="activity-conditions" ${ui.filtersOpen ? "" : "hidden"}>
      <fieldset><legend>状态</legend><div>${status}</div></fieldset>
      <fieldset><legend>机器</legend><div class="machine-choices">${machines}</div></fieldset>
      <button type="button" data-act="activity-clear" ${!ui.filterHost && !ui.attentionOnly ? "disabled" : ""}>清除筛选</button>
    </div>
    <span id="activity-count" class="screen-reader" role="status">${list.length} 个会话</span>
    <div id="activity-rows">${activityRows(list)}</div></section>`;
}
function refreshActivity() {
  const list = matchingSessions(), caption = filterCaption(), trigger = $("#activity-filter-toggle");
  $("#activity-rows").innerHTML = activityRows(list);
  $("#activity-count").textContent = `${list.length} 个会话`;
  trigger.querySelector("span").textContent = caption;
  trigger.classList.toggle("applied", !!ui.filterHost || ui.attentionOnly);
  trigger.setAttribute("aria-label","筛选会话 · " + caption);
  trigger.setAttribute("aria-expanded",String(ui.filtersOpen));
  $("#activity-conditions").hidden = !ui.filtersOpen;
  $("#activity-conditions [data-act=activity-clear]").disabled = !ui.filterHost && !ui.attentionOnly;
  for (const input of document.querySelectorAll("#activity-conditions input")) {
    input.checked = input.name === "activity-host" ? input.value === ui.filterHost : (input.value === "action") === ui.attentionOnly;
  }
}
function auxiliary(s) {
  const h = hostById(s.host),
    w = selectedCheckout(s);
  if (state.temporary && s.branch && !checkoutOf(s, termById(state.temporary)))
    return empty("请选择工作树", "当前终端的实际目录属于其他位置。点击项目下的工作树可查看该检出。");
  if (!isConnected(h))
    return empty(
      "目标机离线",
      "重新连接后读取这个 Space 的文件、变更与历史。",
      btn("reconnect", "重新连接", { id: h.id }),
    );
  if (ui.tool === "history") {
    const rows = state.terms.filter(
      (t) =>
        t.host === s.host &&
        t.owner === s.id &&
        (!s.branch || checkoutOf(s, t)?.root === w.root) &&
        t.state === "ended" &&
        t.provider !== "shell",
    );
    return `<section class="page-scroll">${heading("会话历史", h.name)}${rows.length ? rows.map((t) => `<div>${btn("history-item", `${providers[t.provider]} · ${t.name}`, { cls: "list-row", id: t.id, i: "History" })}${ui.historyId === t.id ? `<div class="aux"><p>${esc(t.cwd)} · 原进程已退出</p>${btn("resume", "从历史恢复为新会话", { id: t.id, i: "Play", cls: "outlined" })}</div>` : ""}</div>`).join("") : "<p>此 Space 暂无可恢复的原生历史。</p>"}</section>`;
  }
  return checkoutInspector(s, w);
}
function draw(message) {
  document.documentElement.dataset.mode = state.mode;
  document.body.classList.toggle("nav-open", ui.sidebar);
  sidebar();
  const cur = state.current;
  $("#workspace").innerHTML =
    ui.reviewPage === "notes" ? notesExamplePage()
    : ui.reviewPage === "vault" ? vaultPage()
    : ui.reviewPage === "vault-graph" ? graphPage(vaultExample)
    : ui.reviewPage === "graph" && scopeSpace() && isConnected(scopeHost()) ? graphPage(workContext(scopeSpace()))
    : cur.page === "space" && spaceById(cur.id)
      ? spaceView(spaceById(cur.id))
      : cur.page === "inbox" && hostById(cur.id)
        ? inboxView(hostById(cur.id))
        : cur.page === "activity"
          ? activityView()
          : head("工作台", "工作空间") +
            empty(
              "选择一个 Space",
              "展开一台机器，打开已有 Space 或新建一个。",
              btn("new-space", "在本机新建 Space", { id: "local", i: "FolderPlus" }),
            );
  document.querySelectorAll("[data-pane]").forEach((p) => {
    const top = scrollback.get(p.dataset.pane);
    if (top !== undefined) p.querySelector(".transcript").scrollTop = top;
  });
  persist();
  if (message) announce(message);
}
function focusInput(t) {
  const field = t && document.querySelector(`[data-command="${CSS.escape(t.id)}"] input`);
  if (field) field.focus({ preventScroll: true });
  else $("#workspace").focus({ preventScroll: true });
}
