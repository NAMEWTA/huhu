"use strict";
const modal = $("#dialog");
let trigger = null;
function closeModal() {
  if (modal.open) modal.close();
  ui.dialog = null;
}
function show(title, body, headerActions = "") {
  if (!modal.open) trigger = document.activeElement;
  $("#dialog-content").innerHTML =
    `<div class="dialog-heading"><h2 id="dialog-title">${esc(title)}</h2><div class="dialog-tools">${headerActions}${btn("cancel", "关闭对话框", { i: "X", only: true })}</div></div><div class="dialog-inner">${body}</div>`;
  if (!modal.open) modal.showModal();
  const first = modal.querySelector("[autofocus]");
  if (first) first.focus();
}
function finish(message, t) {
  const source = modal.open ? trigger : document.activeElement;
  closeModal();
  trigger = null;
  draw(message);
  if (t) focusInput(t);
  else if (source?.dataset.act) {
    const controls = [...document.querySelectorAll("button[data-act]")];
    const next = controls.find(
      (b) =>
        b.dataset.act === source.dataset.act &&
        b.dataset.id === source.dataset.id &&
        b.dataset.project === source.dataset.project &&
        (source.dataset.act !== "space-actions" || b.classList.contains("space-more") === source.classList.contains("space-more")) &&
        b.offsetWidth &&
        !b.disabled,
    );
    (next || $("#workspace")).focus({ preventScroll: true });
  } else $("#workspace").focus({ preventScroll: true });
}
function field(name, label, html) {
  return `<div class="field"><label for="${name}">${esc(label)}</label>${html}</div>`;
}
function input(name, label, value = "", attrs = "") {
  return field(name, label, `<input id="${name}" name="${name}" value="${esc(value)}" ${attrs}>`);
}
function select(name, label, items, current, attrs = "") {
  return field(
    name,
    label,
    `<select id="${name}" name="${name}" ${attrs}>${items.map(([v, l]) => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`,
  );
}
function form(kind, body, submit, destructive = false) {
  return `<form id="review-form" data-form="${kind}">${body}<p class="form-error" role="alert"></p><div class="actions">${btn("cancel", "取消", { attr: destructive ? "autofocus" : "" })}<button type="submit" class="${destructive ? "danger" : "primary"}">${esc(submit)}</button></div></form>`;
}
function err(text) {
  const el = modal.querySelector(".form-error");
  if (el) el.textContent = text;
  else announce(text);
}
function spaceForm(hostId, edit, from) {
  const h = hostById(hostId);
  ui.dialog = { kind: "space", host: hostId, edit: edit?.id, from: from?.id };
  const root = edit?.root || from?.launchCwd || "";
  const suggested = edit?.name || (from?.launchCwd ? root.split("/").filter(Boolean).at(-1) : "");
  const title = edit ? "编辑 Space" : from ? "保存为常用 Space" : "新建 Space";
  const repo = availableRepositories.find((repo) => repo.host === hostId);
  const chooser =
    !edit && !from && repo
      ? btn("sample-directory", "选用示例项目 " + repo.name, { id: repo.root, i: "FolderOpen", cls: "outlined" })
      : "";
  show(
    title,
    form(
      "space",
      `<p class="target-location">${icon(h.id === "local" ? "Monitor" : "Server")} ${esc(h.name)} · ${esc(h.location)}</p>${input("space-name", "Space 名称", suggested, 'required autofocus maxlength="80" placeholder="例如：发布准备"')}${input("directory", "目标机绝对目录", root, `required ${from?.launchCwd ? "readonly" : ""} placeholder="${hostId === "local" ? "/work/project" : "/srv/project"}"`)}${chooser}<p class="muted">${from ? "同目录的其他外部终端也会按归属规则显示。" : "创建后即可在这个 Space 中启动会话。"}</p>`,
      edit ? "保存修改" : from ? "保存并打开" : "创建 Space",
    ),
  );
}
function worktreeForm(s) {
  const checkout = selectedCheckout(s);
  ui.dialog = { kind: "worktree", space: s.id };
  show(
    "新建 Git worktree",
    form(
      "worktree",
      `<p>${esc(hostById(s.host).name)} / <strong>${esc(s.name)}</strong><br>${esc(checkout.branch)} · <code>${esc(checkout.root)}</code></p>${input("branch", "新分支名称", "", "required autofocus placeholder=feat/search")}${input("directory", "新 worktree 的绝对目录", "", "required placeholder=/work/trees/search")}<p class="muted">创建后显示在本项目下，可在此检出中启动会话。</p>`,
      "创建工作树",
    ),
  );
}
function launchForm(position) {
  const s = scopeSpace(),
    h = hostById(s.host);
  ui.dialog = { kind: "launch", space: s.id, focus: s.focus };
  const choices =
    Object.entries(providers)
      .map(
        ([id, name]) =>
          `<label class="choice"><input type="radio" name="provider" value="${id}" ${id === "shell" ? "checked" : ""} ${h.cli.includes(id) ? "" : "disabled"}>${icon(id)} ${esc(name)}${h.cli.includes(id) ? "" : " · 未安装"}</label>`,
      )
      .join("") +
    (h.id === "local"
      ? `<label class="choice"><input type="radio" name="provider" value="template">${icon("BookOpen")} HC 模板</label>`
      : "");
  const positions = [["tab", "新标签"]];
  if (!s.treeLanding && !state.temporary && tabFor(s, s.focus))
    positions.push(["right", "向右分栏"], ["down", "向下分栏"], ["left", "向左分栏"], ["up", "向上分栏"]);
  const wt = selectedCheckout(s);
  const picker = s.branch
    ? select(
        "launch-root",
        "目标工作树",
        checkouts(s).map((w) => [w.root, `${w.branch || "分离 HEAD"} · ${w.root}`]),
        wt.root,
      )
    : "";
  show(
    "新建会话",
    form(
      "launch",
      `<p class="target-location">${esc(h.name)} / <strong>${esc(s.name)}</strong><br><code id="launch-path">${esc(wt.root)}</code></p>${picker}<fieldset><legend class="field-label">程序</legend><div class="choices">${choices}</div></fieldset>${input("session-name", "会话名称（可选）", "", 'placeholder="默认使用程序名称"')}${select("position", "打开位置", positions, position)}<details id="advanced"><summary>启动选项</summary><div id="provider-options"></div></details>`,
      "启动会话",
    ),
  );
  providerOptions("shell");
}
function providerOptions(provider) {
  const host = scopeHost();
  if (provider === "template") {
    $("#advanced").open = true;
    $("#provider-options").innerHTML =
      `${select("template-name", "目标机模板", [["reviewer", "reviewer · 代码审查"]], "reviewer")}<p class="muted">该示例模板使用 Codex。</p>`;
    return;
  }
  const effort = ["codex", "claude", "agy"].includes(provider)
    ? select(
        "effort",
        "推理强度",
        [
          ["", "CLI 默认"],
          ["medium", "Medium"],
          ["high", "High"],
        ],
        "",
      )
    : "";
  const environment =
    host.id === "local"
      ? select(
          "environment",
          "启动环境",
          [
            ["", "默认环境"],
            ["review", "受保护的审查环境（示例）"],
          ],
          "",
        )
      : "";
  $("#provider-options").innerHTML =
    provider === "shell"
      ? "<p class='muted'>使用目标机的默认 Shell。</p>"
      : `${input("model-option", "模型（可选）", "", 'placeholder="使用目标 CLI 默认设置"')}${effort}${provider === "codex" || provider === "claude" ? '<label class="checkline"><input type="checkbox" name="fast">快速模式</label>' : ""}${input("extra-option", "追加参数（可选）", "", 'placeholder="使用目标 CLI 的参数"')}${environment}`;
}
function classifyForm(t) {
  const options = state.spaces.filter((s) => s.host === t.host).map((s) => [s.id, `${s.name} · ${s.root}`]);
  ui.dialog = { kind: "classify", id: t.id };
  show(
    "归入 Space",
    form(
      "classify",
      `<p>${esc(addressOf(t))} · ${esc(t.name)}</p>${select("destination", "这台机器上的 Space", [...options, ["new", "新建 Space…"]], resolveSpace(t)?.id || options[0]?.[0] || "new")}<p class="muted">保留原进程、当前目录和输入权限。归属记录只适用于这一代进程。</p>`,
      "继续",
    ),
  );
}
function paneActions(t) {
  const s = resolveSpace(t);
  ui.dialog = { kind: "pane", id: t.id };
  const canStop = controllable(t) && t.origin === "manual";
  show(
    t.name,
    `<p>${icon(t.provider)} ${esc(providers[t.provider])} · <code>${esc(addressOf(t))}</code><br><small>${esc(t.cwd || "目录待确认")} · ${esc(statusOf(t))}</small></p><div class="menu-rows">${btn("detach", "收起视图，保留进程", { i: "PanelLeftClose", id: t.id })}${s && tabFor(s, t.id) ? btn("split", "从此分栏启动会话…", { i: "Columns2", id: t.id, disabled: !isConnected(hostById(t.host)) }) : ""}${t.origin === "external" && live(t) ? btn("classify", "归入 Space…", { id: t.id, i: "Folder", disabled: !isConnected(hostById(t.host)) }) : ""}${t.origin === "manual" && s && controllable(t) ? btn("rename-term", "重命名会话…", { i: "Pencil", id: t.id }) : ""}${canStop ? btn("interrupt", "中断当前命令", { i: "Square", id: t.id }) + btn("stop", "终止进程…", { i: "LogOut", id: t.id }) : ""}</div>`,
  );
}
function descendants(t) {
  const found = new Set([t.id]);
  function collect(p) {
    return state.terms
      .filter((x) => x.parent === p.id && x.host === t.host && live(x) && !found.has(x.id))
      .flatMap((x) => {
        found.add(x.id);
        return [x, ...collect(x)];
      });
  }
  return collect(t);
}
function stopForm(t) {
  const children = descendants(t);
  const blocked = children.some((x) => x.origin !== "manual" || !controllable(x));
  ui.dialog = { kind: "stop", id: t.id };
  const items = [t, ...children]
    .map((x) => `<li>${esc(x.name)} · <code>${esc(addressOf(x))}</code> ${esc(badge(x))}</li>`)
    .join("");
  const body = `<p>${blocked ? "这个终端有受保护的子进程。可以收起视图，或先在任务入口处理子进程。" : "HC 会结束以下进程，Space 与项目目录保留。"} </p><ul>${items}</ul>`;
  show(
    "终止进程",
    blocked
      ? `${body}<div class="actions">${btn("cancel", "返回", { attr: "autofocus" })}${btn("detach", "仅收起视图", { id: t.id, cls: "outlined" })}</div>`
      : form("stop", body, "终止列出的进程", true),
  );
}
const pendingHcChecks = new Map();
const canCheckHc = h => isConnected(h) || h.connection === "needs_update";

function hcCheckNote(h) {
  const pending = pendingHcChecks.get(h.id);
  if (pending) return pending.message;
  if (h.hcResult && !h.hcError && !isConnected(h)) return `上次核实 · HC ${h.hcVersion}`;
  return h.hcResult || "";
}

function hcCheckButton(h) {
  const busy = pendingHcChecks.has(h.id);
  return btn("hc-check", "检测与更新", {
    id: h.id, i: "RefreshCw", only: true, hint: true, disabled: !canCheckHc(h),
    cls: "compact-tool hc-check" + (busy ? " working" : ""),
    attr: `aria-description="${esc(h.name + " 的 HC")}" aria-disabled="${busy || !canCheckHc(h)}"`,
  });
}

function refreshHcCheck(h) {
  refreshMachineRow(h);
  refreshOpenSpaceMenu(h.id);
  const banner = document.querySelector(`.context-bar[data-hc-host="${CSS.escape(h.id)}"]`);
  if (banner) {
    banner.querySelector("[data-hc-note]").textContent = hcCheckNote(h) || `${h.name} 需要更新 HC 后才能接回终端。`;
    const button = banner.querySelector('[data-act="hc-check"]');
    button.classList.toggle("working", pendingHcChecks.has(h.id));
    button.setAttribute("aria-disabled", String(pendingHcChecks.has(h.id) || !canCheckHc(h)));
  }
  if (!modal.open) {
    const inMenu = spaceById(spaceMenuOrigin?.id)?.host === h.id;
    announce(`${h.name} · ${hcCheckNote(h)}`, Boolean(banner) || inMenu);
  }
}

function checkAndUpdateHc(h) {
  if (!h || pendingHcChecks.has(h.id) || !canCheckHc(h)) return;
  const latest = demoHcVersions.at(-1);
  const job = { message: "检测中…", timer: 0 };
  pendingHcChecks.set(h.id, job);
  delete h.hcError;
  delete h.hcResult;
  refreshHcCheck(h);

  function settle(message, failed = false) {
    pendingHcChecks.delete(h.id);
    h.hcResult = message;
    h.hcError = failed;
    if (!failed && h.connection === "needs_update") {
      setConnection(h, "connected");
      redrawAfterHcReconnect(h);
    }
    persist();
    refreshHcCheck(h);
  }

  job.timer = setTimeout(() => {
    if (!canCheckHc(h)) return settle("检测失败 · 连接已断开", true);
    if (!demoHcVersions.includes(h.hcVersion)) return settle("检测失败 · 未能核对 HC 版本", true);
    if (h.hcVersion === latest && h.connection !== "needs_update") return settle(`已是最新 · HC ${h.hcVersion}`);
    job.message = "更新中…";
    refreshHcCheck(h);
    job.timer = setTimeout(() => {
      if (h.failFirstUpdate || !canCheckHc(h)) {
        delete h.failFirstUpdate;
        return settle("更新失败 · 维护连接中断，可重试", true);
      }
      h.hcVersion = latest;
      settle(`已更新至 HC ${h.hcVersion}`);
    }, 800);
  }, 450);
}
function machineRow(h, expanded = false) {
  const stateName = connectionState(h);
  const label = connectionNames[stateName];
  const target = h.location || "未提供连接目标";
  const deviceIcon = h.id === "local" ? "Monitor" : "Server";
  const canConnect = h.id !== "local" && ["disconnected", "failed", "connecting"].includes(stateName);
  const action = stateName === "failed" ? "重试连接" : "连接";
  const status = `<span class="machine-state"><i aria-hidden="true" class="machine-dot ${stateName}"></i><span>${esc(label)}</span></span>`;
  const connection = canConnect ? btn("machine-connect", `${action} ${h.name}`, {
    id: h.id, i: stateName === "failed" ? "RotateCcw" : "Cable", only: true, hint: true,
    cls: "compact-tool", disabled: stateName === "connecting",
  }) : "";
  const why = h.why ? `<p class="machine-failure">${esc(h.why)}</p>` : "";
  const version = h.hcVersion ? `HC ${h.hcVersion}` : "HC 版本待核对";
  const note = hcCheckNote(h);
  return `<li class="machine-entry" id="machine-row-${esc(h.id)}">
    <details ${expanded ? "open" : ""}>
      <summary class="machine-summary" title="${esc(h.name + " · " + target + " · " + label)}">
        ${icon(deviceIcon)}<span class="machine-name"><strong class="ellipsis">${esc(h.name)}</strong>${icon("ChevronRight")}</span><code class="ellipsis">${esc(target)}</code>${status}
      </summary>
      <div class="machine-details"><strong>${esc(h.name)}</strong><code>${esc(target)}</code><span>${esc(label)}</span><span>${esc(version)}</span>${why}</div>
    </details><div class="machine-action">${connection}${hcCheckButton(h)}</div>
    ${note ? `<p class="hc-machine-note${h.hcError ? " failed" : ""}">${esc(note)}</p>` : ""}</li>`;
}
function machines(focusHost) {
  ui.dialog = { kind: "machines" };
  const add = btn("add-host", "添加 HC 机器", { i: "Plus", only: true, hint: true, cls: "compact-tool" });
  show("机器管理", `<ul class="machine-list" aria-label="HC 机器">${state.hosts.map(h => machineRow(h, h.id === focusHost)).join("")}</ul><span id="machine-feedback" role="status" class="screen-reader"></span>`, add);
  if (focusHost) document.getElementById("machine-row-" + focusHost)?.querySelector("summary")?.focus();
}
function refreshMachineRow(h) {
  if (!h || !modal.open || ui.dialog?.kind !== "machines") return;
  const row = document.getElementById("machine-row-" + h.id);
  if (!row) return;
  const hadFocus = row.contains(document.activeElement);
  const focusedAction = hadFocus && document.activeElement.dataset.act;
  const expanded = row.querySelector("details").open;
  row.outerHTML = machineRow(h, expanded);
  const fresh = document.getElementById("machine-row-" + h.id);
  if (hadFocus) {
    const button = [...fresh.querySelectorAll("button:not(:disabled)")].find(b => b.dataset.act === focusedAction);
    (button || fresh.querySelector("summary")).focus({ preventScroll: true });
  }
  $("#machine-feedback").textContent = `${h.name} · ${hcCheckNote(h) || connectionNames[connectionState(h)]}`;
}
function connectFromList(h) {
  if (!h || h.id === "local" || isConnected(h) || pendingConnections.has(h.id)) return;
  const timer = setTimeout(() => {
    setConnection(h, "connected");
    persist();
    if (modal.open && ui.dialog?.kind === "machines") {
      draw();
      refreshMachineRow(h);
    } else {
      sidebar();
      if (scopeHost()?.id === h.id && !modal.open) draw();
    }
  }, 550);
  pendingConnections.set(h.id, timer);
  refreshMachineRow(h);
}
function guides() {
  ui.dialog = { kind: "guide" };
  show(
    "走查工具",
    `<p class="muted">此页只操作浏览器中的示例。可自由切换 Space，刷新后继续。</p><div class="menu-rows">${btn("review-sample","工作区文件树",{id:"files",i:"Files"})}${btn("review-sample","工作区变更与 Git 图谱",{id:"graph",i:"GitBranch"})}${btn("review-notes","笔记 · 同款 Vault 文件树",{i:"Files"})}${btn("review-vault","Vault 同步对比",{i:"GitPullRequest"})}${btn("scenario-trees", "同名工作树 · Huhu 和 Atlas", { i: "GitBranch" })}${btn("scenario-empty", "空 Space · 本机发布清单", { i: "FolderOpen" })}${btn("scenario-loose", "外部终端 · ubuntu26 的未归类", { i: "Inbox" })}${btn("scenario-offline", "离线缓存 · build-02", { i: "Unplug" })}${btn("inject", "模拟从 hc 命令行启动…", { i: "Terminal" })}${btn("simulate-host", "模拟断线、重连或地址复用…", { i: "Cable" })}${btn("simulate-exit", "模拟当前进程自然退出", { i: "LogOut", disabled: !live(activeSession()) || !isConnected(scopeHost()) })}${btn("simulate-lease", "模拟其他视图取得输入权", { i: "Eye", disabled: !controllable(activeSession()) })}${btn("reload", "重新打开 Home CLI", { i: "RotateCcw" })}${btn("reset", "重置所有示例…", { i: "RotateCcw" })}</div>`,
  );
}
function pickerResults(query) {
  const q = query.trim().toLowerCase(),
    lines = [];
  for (const s of state.spaces) {
    if (`${s.name} ${s.root} ${hostById(s.host).name}`.toLowerCase().includes(q))
      lines.push(btn("space", `${hostById(s.host).name} / ${s.name}`, { id: s.id, space: s, cls: "list-row" }));
  }
  if (q) {
    for (const project of state.spaces.filter((s) => s.branch)) {
      for (const tree of checkouts(project)) {
        if ([tree.branch, tree.root].join(" ").toLowerCase().includes(q)) {
          lines.push(
            btn("checkout", `${hostById(project.host).name} / ${project.name} / ${tree.branch} · ${tree.root}`, {
              id: tree.root,
              i: "GitBranch",
              cls: "list-row",
              attr: `data-project="${esc(project.id)}"`,
            }),
          );
        }
      }
    }
  }
  for (const t of state.terms.filter(live)) {
    if (
      [t.name, addressOf(t), providers[t.provider], t.cwd, t.launchCwd, checkoutOf(resolveSpace(t), t)?.branch]
        .join(" ")
        .toLowerCase()
        .includes(q)
    )
      lines.push(termRow(t, `${hostById(t.host).name} · ${addressOf(t)}`));
  }
  return lines.join("") || "<p>没有匹配结果。</p>";
}
function displayAction(act, id, projectId, control, keyboard = false) {
  if (act.startsWith("review-")) return reviewAction(act, id, projectId, control);
  if (["activity", "inbox"].includes(act)) ui.reviewPage = "";
  const s = spaceById(projectId) || scopeSpace(),
    t = termById(id),
    h = hostById(id);
  switch (act) {
    case "cancel":
      closeModal();
      break;
    case "guide":
      guides();
      break;
    case "theme":
      state.mode = state.mode === "light" ? "dark" : "light";
      finish("主题已切换");
      break;
    case "nav":
      ui.sidebar = !ui.sidebar;
      draw();
      (ui.sidebar ? $("#sidebar .brand button") : $("#workspace")).focus();
      break;
    case "fold":
      state.expanded = state.expanded.includes(id) ? state.expanded.filter((x) => x !== id) : [...state.expanded, id];
      finish();
      break;
    case "space":
      selectSpace(spaceById(id));
      finish("", activeSession());
      break;
    case "sample-directory": {
      const repo = availableRepositories.find((item) => item.root === id);
      $("#directory").value = repo.root;
      if (!$("#space-name").value.trim()) $("#space-name").value = repo.name;
      $("#directory").focus();
      break;
    }
    case "new-space":
      spaceForm(id);
      break;
    case "existing-path": {
      const project = spaceById(ui.dialog.existing);
      const root = ui.dialog.existingRoot;
      if (project.branch) selectCheckout(project, root);
      else selectSpace(project);
      finish("", activeSession());
      break;
    }
    case "edit":
      spaceForm(s.host, s);
      break;
    case "worktree":
      worktreeForm(s);
      break;
    case "fold-project":
      state.openProjects = state.openProjects.includes(id)
        ? state.openProjects.filter((key) => key !== id)
        : [...state.openProjects, id];
      finish();
      break;
    case "fold-tree": {
      const key = foldKey(spaceById(projectId), id);
      state.foldedTrees = state.foldedTrees.includes(key)
        ? state.foldedTrees.filter((x) => x !== key)
        : [...state.foldedTrees, key];
      finish();
      break;
    }
    case "checkout":
      selectCheckout(spaceById(projectId) || s, id);
      finish("", activeSession());
      break;
    case "space-actions":
      if (spaceMenuOrigin?.button === control) closeSpaceMenu();
      else openSpaceMenu(spaceById(id) || s, control, null, keyboard);
      break;
    case "hide":
      s.hidden = true;
      if (state.current.page === "space" && state.current.id === s.id) {
        state.current = { page: "home" };
        state.temporary = null;
      }
      finish("Space 已隐藏，可在原机器下恢复");
      break;
    case "hidden":
      show(
        "已隐藏的 Space",
        state.spaces
          .filter((x) => x.host === id && x.hidden)
          .map((x) => btn("space", `重新显示 ${x.name}`, { id: x.id, space: x, cls: "list-row" }))
          .join(""),
      );
      break;
    case "close-layout":
      ui.dialog = { kind: "close-layout", id: s.id };
      show(
        "收起全部视图",
        form(
          "close-layout",
          `<p>${esc(s.name)} 的 ${s.tabs.length} 个标签将收起。${liveFor(s).length} 个活跃会话仍可从侧栏打开。</p>`,
          "仅收起视图",
        ),
      );
      break;
    case "delete-space":
      ui.dialog = { kind: "delete-space", id: s.id };
      if (liveFor(s).length)
        show(
          "删除 Space 配置",
          `<p>这个 Space 有 ${liveFor(s).length} 个活跃或待核对的会话。核对后可删除配置，也可以先隐藏。</p><div class="actions">${btn("cancel", "返回", { attr: "autofocus" })}${btn("hide", "隐藏 Space", { attr: `data-project="${esc(s.id)}"` })}</div>`,
        );
      else
        show(
          "删除 Space 配置",
          form("delete-space", `<p>移除「${esc(s.name)}」的配置。磁盘目录、文件及原生历史保留。</p>`, "删除配置", true),
        );
      break;
    case "tool":
      ui.tool = id;
      ui.historyId = "";
      finish();
      break;
    case "history-item":
      ui.historyId = ui.historyId === id ? "" : id;
      finish();
      break;
    case "resume": {
      const n = launch(s, t.provider, t.name, "tab", { resume: t.id, checkoutRoot: checkoutOf(s, t)?.root || s.root });
      finish(`历史已在 ${hostById(s.host).name} 恢复为新会话`, n);
      break;
    }
    case "term":
      focusTerm(t);
      finish("", t);
      break;
    case "tab": {
      const tab = s.tabs.find((x) => x.id === id);
      state.temporary = null;
      s.activeTab = id;
      s.focus = members(tab.tree).includes(s.focus) ? s.focus : members(tab.tree)[0];
      focusTerm(termById(s.focus));
      finish("", termById(s.focus));
      break;
    }
    case "launch":
      launchForm("tab");
      break;
    case "split":
      if (t) focusTerm(t);
      launchForm("right");
      break;
    case "pane-actions":
      paneActions(t);
      break;
    case "detach":
      if (!isConnected(hostById(t.host)) && state.temporary !== id) {
        closeModal();
        announce("离线期间保留上次确认的布局，连接后可以调整");
        break;
      }
      detach(resolveSpace(t), id);
      finish(live(t) ? "视图已收起，HC 进程仍在运行" : "已收起终端视图");
      break;
    case "place":
      newTab(resolveSpace(t), t);
      focusTerm(t);
      finish("已放回原 Space 的标签", t);
      break;
    case "classify":
      classifyForm(t);
      break;
    case "save-group":
      spaceForm(t.host, null, t);
      break;
    case "rename-term":
      ui.dialog = { kind: "rename-term", id };
      show("重命名会话", form("rename-term", input("new-name", "显示名称", t.name, "required autofocus"), "保存"));
      break;
    case "interrupt":
      t.lines.push({ type: "out", value: "^C · 当前命令已中断" });
      t.state = "idle";
      finish("已向原进程发送中断", t);
      break;
    case "stop":
      stopForm(t);
      break;
    case "take":
      t.observed = false;
      finish("已取得示例终端输入权", t);
      break;
    case "activity":
      state.current = { page: "activity" };
      state.temporary = null;
      ui.sidebar = false;
      ui.filtersOpen = false;
      finish();
      break;
    case "activity-filters":
      ui.filtersOpen = !ui.filtersOpen;
      refreshActivity();
      break;
    case "activity-clear":
    case "activity-reset":
      ui.filterHost = "";
      ui.attentionOnly = false;
      if (act === "activity-reset") {
        ui.search = "";
        $("#activity-search").value = "";
      }
      refreshActivity();
      $(act === "activity-reset" ? "#activity-search" : "#activity-filter-toggle").focus();
      break;
    case "inbox":
      state.current = { page: "inbox", id };
      state.temporary = null;
      ui.sidebar = false;
      finish();
      break;
    case "search":
      show(
        "快速查找",
        `${input("finder", "搜索 Space 或会话", "", 'autofocus placeholder="名称、目录或 HC 地址"')}<div id="hits">${pickerResults("")}</div>`,
      );
      break;
    case "machine-connect":
      connectFromList(h);
      break;
    case "hc-check":
      checkAndUpdateHc(h);
      break;
    case "machines":
      machines(h?.id);
      break;
    case "add-host":
      ui.dialog = { kind: "add-host" };
      show(
        "添加 HC 机器",
        form(
          "add-host",
          `${input("host-name", "显示名称", "", 'required autofocus placeholder="build-03"')}${select(
            "transport",
            "连接方式",
            [
              ["ssh", "OpenSSH"],
              ["via", "自定义 --via"],
            ],
            "ssh",
          )}${input("host-target", "OpenSSH 目标或 via 命令", "", 'required placeholder="dev@build-03"')}<p class="muted">示例模拟连接成功。实际登录或指纹确认在 HC 的交互终端内完成。</p>`,
          "连接机器",
        ),
      );
      break;
    case "reconnect":
      if (h?.connection === "needs_update") { machines(h.id); break; }
      setConnection(h, "connected");
      finish(`已重新核对 ${h.name} 的示例进程`, activeSession());
      break;
    case "scenario-trees": {
      const atlas = spaceById("atlas"),
        dev = termById("dev");
      if (atlas) revealProject(atlas);
      if (resolveSpace(dev)) {
        focusTerm(dev);
        finish("", dev);
      } else finish("可在走查工具重置后重看示例项目");
      break;
    }
    case "scenario-empty": {
      const target = spaceById("release") || state.spaces.find((project) => !liveFor(project).length);
      if (target) selectSpace(target);
      else return spaceForm("local");
      finish();
      break;
    }
    case "scenario-loose":
      displayAction("inbox", "lab");
      break;
    case "scenario-offline": {
      const hh = hostById("build");
      setConnection(hh, "disconnected");
      const target = spaceById("build-space") || state.spaces.find((x) => x.host === "build");
      if (target) selectSpace(target);
      else state.current = { page: "inbox", id: "build" };
      finish();
      break;
    }
    case "inject":
      ui.dialog = { kind: "inject" };
      show(
        "模拟外部 hc run",
        form(
          "inject",
          `${select(
            "machine",
            "命令在哪台机器运行",
            state.hosts.filter((h) => isConnected(h)).map((h) => [h.id, h.name]),
            scopeHost()?.id,
          )}${select("program", "程序", Object.entries(providers), "shell")}${input("cwd", "HC 报告的目录（留空模拟未知）", "/srv/ops")}${input("title", "终端名称", "外部终端", "required")}`,
          "模拟启动",
        ),
      );
      break;
    case "simulate-host":
      ui.dialog = { kind: "simulate-host" };
      show(
        "模拟机器状态",
        form(
          "simulate-host",
          `${select(
            "machine",
            "远程机器",
            state.hosts.filter((h) => h.id !== "local").map((h) => [h.id, h.name]),
            scopeHost()?.id === "local" ? "lab" : scopeHost()?.id,
          )}${select(
            "event",
            "HC 事件",
            [
              ["off", "断开连接"],
              ["failure", "连接失败（超时）"],
              ["needs_update", "HC 需要更新"],
              ["on", "原进程仍在，重新连接"],
              ["replace", "地址已复用，重新连接"],
            ],
            "off",
          )}`,
          "应用事件",
        ),
      );
      break;
    case "simulate-exit": {
      const a = activeSession();
      [a, ...descendants(a)].forEach((x) => {
        x.state = "ended";
      });
      finish("示例 HC 已确认进程退出");
      break;
    }
    case "simulate-lease": {
      const a = activeSession();
      a.observed = true;
      finish("当前视图已切到观察模式");
      break;
    }
    case "reload":
      persist();
      location.reload();
      break;
    case "reset":
      ui.dialog = { kind: "reset" };
      show(
        "重置走查数据",
        form("reset", "<p>将此浏览器中的示例 Space、会话和布局恢复为初始样本。</p>", "重置示例", true),
      );
      break;
  }
}
function submitForm(kind, f) {
  const d = ui.dialog;
  if (kind === "worktree") {
    const s = spaceById(d.space),
      branch = f.get("branch").trim(),
      raw = f.get("directory").trim();
    if (!branch || !raw.startsWith("/") || raw.split("/").includes("..")) return err("请输入分支和一个绝对工作目录。");
    const root = pathKey(raw);
    if (
      state.spaces.some((project) => project.host === s.host && checkouts(project).some((w) => w.root === root)) ||
      checkouts(s).some((w) => w.branch === branch)
    )
      return err("目标目录已登记或该分支已有工作树。");
    s.linked.push({ root, branch });
    selectCheckout(s, root);
    return finish("工作树已添加到原项目 Space");
  }
  if (kind === "space") {
    const name = f.get("space-name").trim(),
      raw = f.get("directory").trim();
    if (!name || !raw.startsWith("/") || raw.split("/").includes(".."))
      return err("请输入名称和示例 Linux 机器的绝对目录。");
    const root = pathKey(raw),
      other = state.spaces.find(
        (s) => s.host === d.host && checkouts(s).some((w) => w.root === root) && s.id !== d.edit,
      );
    if (other && !d.from) {
      d.existing = other.id;
      d.existingRoot = root;
      err(`该机器的这个目录已有「${other.name}」。`);
      modal
        .querySelector(".form-error")
        .insertAdjacentHTML("beforeend", btn("existing-path", "打开已有 Space", { id: other.id }));
      return;
    }
    const discovered = availableRepositories.find(
      (repo) => repo.host === d.host && checkouts(repo).some((w) => w.root === root),
    );
    const s = other || spaceById(d.edit) || spaceData(newId("space"), d.host, name, discovered?.root || root);
    if (!other) {
      s.name = name;
      if (!state.spaces.includes(s) || (d.edit && root !== s.root)) {
        s.root = discovered?.root || root;
        s.selectedRoot = root;
        s.branch = discovered?.branch || "";
        s.linked = discovered ? discovered.linked.map((w) => ({ ...w })) : [];
      }
    }
    if (!state.spaces.includes(s)) {
      s.colorSlot = state.nextSpaceColor++;
      state.spaces.push(s);
    }
    if (!state.expanded.includes(s.host)) state.expanded.push(s.host);
    const t = termById(d.from);
    if (t) t.assigned = s.id;
    if (d.edit) return finish("Space 已保存");
    selectSpace(s);
    if (s.branch && root !== s.root) selectCheckout(s, root);
    if (t && live(t)) focusTerm(t);
    return finish(other ? "已打开同机同目录的 Space" : "Space 已保存", t && live(t) ? t : null);
  }
  if (kind === "launch") {
    const s = spaceById(d.space),
      template = f.get("provider") === "template",
      p = template ? "codex" : f.get("provider"),
      h = hostById(s.host);
    if (!isConnected(h) || !h.cli.includes(p)) return err("目标机离线或程序不可用。");
    const options =
      p === "shell"
        ? ""
        : [
            template ? f.get("template-name") : null,
            f.get("model-option"),
            f.get("effort"),
            f.get("fast") ? "Fast" : null,
            f.get("extra-option"),
          ]
            .filter(Boolean)
            .join(" · ");
    const name = f.get("session-name").trim() || (template ? f.get("template-name") : "");
    const checkoutRoot = f.get("launch-root") || s.root;
    if (f.get("environment")) {
      ui.dialog = { kind: "protected", space: s.id, p, name, position: f.get("position"), options, checkoutRoot };
      show(
        "确认启动环境",
        form(
          "protected",
          `<p>${esc(h.name)} / ${esc(s.name)} · ${esc(providers[p])}</p><p>使用「受保护的审查环境」的示例授权。取消后不会创建进程。</p>`,
          "授权并启动",
          true,
        ),
      );
      return;
    }
    const n = launch(s, p, name, f.get("position"), { options, checkoutRoot });
    return finish(`${h.name} 已启动 ${providers[p]} · ${addressOf(n)}`, n);
  }
  if (kind === "protected") {
    const s = spaceById(d.space),
      n = launch(s, d.p, d.name, d.position, {
        checkoutRoot: d.checkoutRoot,
        options: [d.options, "受保护的审查环境"].filter(Boolean).join(" · "),
      });
    return finish("已使用示例环境启动会话", n);
  }
  if (kind === "classify") {
    const t = termById(d.id),
      target = f.get("destination");
    if (target === "new") return spaceForm(t.host, null, t);
    t.assigned = target;
    focusTerm(t);
    return finish("已归入所选 Space，继续使用同一终端", t);
  }
  if (kind === "rename-term") {
    const t = termById(d.id),
      name = f.get("new-name").trim();
    if (!name) return err("名称必填。");
    t.name = name;
    return finish("会话已重命名", t);
  }
  if (kind === "stop") {
    const t = termById(d.id),
      children = descendants(t);
    if (!controllable(t) || t.origin !== "manual" || children.some((c) => c.origin !== "manual" || !controllable(c)))
      return err("影响范围已变化，请重新核对。");
    [t, ...children].forEach((x) => {
      x.state = "ended";
    });
    return finish("HC 已确认所列进程退出");
  }
  if (kind === "close-layout") {
    const s = spaceById(d.id);
    s.tabs = [];
    s.activeTab = "";
    s.focus = "";
    if (scopeSpace() === s) state.temporary = null;
    return finish("已收起全部视图，Space 仍在原机器下");
  }
  if (kind === "delete-space") {
    const s = spaceById(d.id);
    if (liveFor(s).length) return err("请先核对活动会话。");
    if (scopeSpace() === s) {
      state.current = { page: "home" };
      state.temporary = null;
    }
    state.spaces = state.spaces.filter((x) => x !== s);
    return finish("配置已删除，项目目录保留");
  }
  if (kind === "add-host") {
    const name = f.get("host-name").trim(),
      location = f.get("host-target").trim();
    if (!/^[a-z0-9][a-z0-9_.-]{0,31}$/.test(name) || state.hosts.some((h) => h.name === name) || !location)
      return err("请输入唯一的 HC 机器短名与连接目标。");
    const h = {
      id: newId("machine"),
      name,
      location: f.get("transport") === "via" ? "自定义传输" : location,
      transport: f.get("transport"),
      hcVersion: demoHcVersions[1],
      connection: "connected",
      cli: ["shell", "codex"],
    };
    state.hosts.push(h);
    state.expanded.push(h.id);
    state.current = { page: "inbox", id: h.id };
    state.temporary = null;
    ui.sidebar = false;
    return finish(`已连接示例机器 ${name}`);
  }
  if (kind === "inject") {
    const host = f.get("machine"),
      cwd = f.get("cwd").trim(),
      p = f.get("program"),
      name = f.get("title").trim();
    if (!host || !name || (cwd && !cwd.startsWith("/"))) return err("请输入终端名称及有效的示例目录。");
    const id = newId("external"),
      t = terminalData(id, host, `t${state.serial}`, p, name, cwd ? pathKey(cwd) : "", null, { origin: "external" });
    state.terms.push(t);
    const s = resolveSpace(t);
    if (s) selectSpace(s);
    else {
      state.current = { page: "inbox", id: host };
      state.temporary = null;
    }
    ui.sidebar = false;
    return finish(`已发现 ${addressOf(t)} · ${s?.name || "未归类"}`);
  }
  if (kind === "simulate-host") {
    const h = hostById(f.get("machine")),
      event = f.get("event");
    if (event === "failure") setConnection(h, "failed", "上次连接超时。");
    else if (event === "needs_update") {
      h.hcVersion = demoHcVersions[0];
      delete h.hcResult;
      delete h.hcError;
      setConnection(h, "needs_update", "目标机 HC 需要更新后才能恢复连接。");
    } else setConnection(h, event === "off" ? "disconnected" : "connected");
    if (event === "replace") {
      const t = state.terms.find((x) => x.host === h.id && live(x));
      if (t) {
        t.state = "replaced";
        state.terms.push(
          terminalData(newId("external"), h.id, t.address, "shell", "新进程", t.cwd, null, { origin: "external" }),
        );
      }
    }
    return finish(
      event === "replace"
        ? `${h.name} 已重连，旧视图保留失效提示`
        : isConnected(h)
          ? "已核对同一批进程"
          : event === "needs_update" ? "目标机 HC 需要更新" : event === "failure" ? "连接失败，上次布局仍可查看" : "连接已断开，保留上次布局",
    );
  }
  if (kind === "reset") {
    drafts.clear();
    scrollback.clear();
    reviewPrefs.clear();
    pendingConnections.forEach(clearTimeout);
    pendingConnections.clear();
    pendingHcChecks.forEach(job => clearTimeout(job.timer));
    pendingHcChecks.clear();
    state = examples();
    Object.assign(ui, {
      tool: "files",
      reviewPage: "",
      sidebar: false,
      historyId: "",
      search: "",
      filterHost: "",
      attentionOnly: false,
      filtersOpen: false,
      priority: true,
    });
    return finish("已恢复初始示例");
  }
}
function terminalInput(id, line) {
  const t = termById(id);
  if (!controllable(t) || !line.trim()) return;
  drafts.delete(id);
  if (t.provider === "shell" && line === "exit") {
    t.lines.push({ type: "in", value: "$ exit" });
    t.state = "ended";
    draw("原进程已退出");
    return;
  }
  const command = line.trim();
  let reply;
  if (command === "pwd") reply = t.cwd || "目录待确认";
  else if (command === "hc ls")
    reply = state.terms
      .filter((x) => x.host === t.host && live(x))
      .map((x) => `${addressOf(x)}  ${x.name}`)
      .join("\n");
  else if (command.startsWith("echo ")) reply = command.slice(5);
  else if (command.startsWith("cd /") && t.provider === "shell") {
    t.cwd = pathKey(command.slice(3));
    reply = `工作目录 ${t.cwd}`;
  } else reply = t.provider === "shell" ? "模拟终端支持 pwd、cd /目录、echo、hc ls 和 exit。" : "已收到示例输入。";
  t.lines.push({ type: "in", value: `${t.provider === "shell" ? "$" : "›"} ${line}` }, { type: "out", value: reply });
  if (t.state === "action") t.state = "running";
  draw("示例输入已送达");
  focusInput(t);
  const log = document.querySelector(`[data-pane="${CSS.escape(t.id)}"] .transcript`);
  if (log) log.scrollTop = log.scrollHeight;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-act]");
  if (b && !b.disabled) {
    if (spaceMenu.contains(b) && b.dataset.act !== "hc-check") closeSpaceMenu();
    displayAction(b.dataset.act, b.dataset.id, b.dataset.project, b, e.detail === 0);
    return;
  }
  const commit = e.target.closest("tr[data-commit]")?.querySelector(".commit-subject");
  if (commit) return commit.click();
  const section = e.target.closest("[data-pane]");
  if (section) markFocused(section.dataset.pane);
});
function markFocused(id) {
  const s = scopeSpace();
  if (!s || state.temporary || s.focus === id || !tabFor(s, id)) return;
  s.focus = id;
  const wt = checkoutOf(s, termById(id));
  if (wt) s.selectedRoot = wt.root;
  persist();
  sidebar();
  const meta = $("#workspace .scope-meta");
  if (meta && wt)
    meta.innerHTML = `${spaceMark(s,true)}<code>${esc(wt.root)}</code>${wt.branch ? icon("GitBranch") + esc(wt.branch) : ""}`;
  const panel = $(".inspector .page-scroll");
  if (panel) {
    ui.historyId = "";
    panel.outerHTML = auxiliary(s);
  }
  document.querySelectorAll("[data-pane]").forEach((p) => p.classList.toggle("current", p.dataset.pane === id));
}
document.addEventListener("focusin", (e) => {
  const p = e.target.closest("[data-pane]");
  if (p) markFocused(p.dataset.pane);
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.dataset.form) submitForm(e.target.dataset.form, new FormData(e.target));
  else if (e.target.dataset.command) terminalInput(e.target.dataset.command, e.target.querySelector("input").value);
});
document.addEventListener("input", (e) => {
  const terminalForm = e.target.closest("[data-command]");
  if (terminalForm) drafts.set(terminalForm.dataset.command, e.target.value);
  if (e.target.id === "finder") $("#hits").innerHTML = pickerResults(e.target.value);
  if (e.target.id === "activity-search") {
    ui.search = e.target.value;
    refreshActivity();
  }
});
document.addEventListener(
  "scroll",
  (e) => {
    if (e.target.matches?.(".transcript"))
      scrollback.set(e.target.closest("[data-pane]").dataset.pane, e.target.scrollTop);
  },
  true,
);
document.addEventListener("change", (e) => {
  if (e.target.name === "provider") providerOptions(e.target.value);
  if (e.target.id === "launch-root") $("#launch-path").textContent = e.target.value;
  if (["activity-host","activity-status","activity-group"].includes(e.target.name)) {
    if (e.target.name === "activity-host") ui.filterHost = e.target.value;
    if (e.target.name === "activity-status") ui.attentionOnly = e.target.value === "action";
    if (e.target.name === "activity-group") ui.priority = e.target.value === "priority";
    refreshActivity();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented) return;
  if (e.key === "Escape") {
    const shown = [...document.querySelectorAll(".hint-tool:hover, .hint-tool:focus-within")].filter(w =>
      (!modal.open || modal.contains(w)) && getComputedStyle(w.querySelector(".button-hint")).visibility === "visible");
    if (shown.length) {
      shown.forEach(w => w.setAttribute("data-dismissed", ""));
      e.preventDefault();
      return;
    }
    if (!modal.open && ui.filtersOpen && $("#activity-conditions")) {
      ui.filtersOpen = false;
      refreshActivity();
      $("#activity-filter-toggle").focus();
      e.preventDefault();
      return;
    }
  }
  if (modal.open) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    displayAction("search");
  }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "n") {
    const h = scopeHost();
    if (isConnected(h)) {
      e.preventDefault();
      spaceForm(h.id);
    }
  }
});
for (const eventName of ["pointerover","focusin"]) {
  document.addEventListener(eventName, event => {
    const wrap = event.target.closest?.(".hint-tool[data-dismissed]");
    if (wrap && !wrap.contains(event.relatedTarget)) wrap.removeAttribute("data-dismissed");
  });
}
modal.addEventListener("close", () => {
  if (modal.open) return;
  ui.dialog = null;
  if (trigger?.dataset.act && document.activeElement === document.body) {
    const original = [...document.querySelectorAll("#workbench button[data-act]")].find(button =>
      button.dataset.act === trigger.dataset.act && button.dataset.id === trigger.dataset.id &&
      (trigger.dataset.act !== "space-actions" || button.classList.contains("space-more") === trigger.classList.contains("space-more")) && button.offsetWidth);
    original?.focus({preventScroll:true});
  }
  trigger = null;
});
document.querySelector(".symbols defs").insertAdjacentHTML("beforeend", reviewFileSymbols);
const initialView = applyReviewLink();
draw(saveAvailable ? "" : "浏览器禁用了本地存储，本次走查仅在当前页面保留。");
if (initialView === "space-menu" || initialView === "remote-menu") {
  const opener = document.querySelector('#workspace [data-act="space-actions"]');
  if (opener) openSpaceMenu(scopeSpace(), opener, null, true);
}
if (initialView === "machines" || initialView === "hc-check") {
  document.querySelector('#sidebar [data-act="machines"]')?.focus();
  machines(initialView === "hc-check" ? "local" : undefined);
}
