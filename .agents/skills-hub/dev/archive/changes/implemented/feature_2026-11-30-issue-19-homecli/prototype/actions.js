/* 动作：菜单、对话框、机器维护、关闭确认。共享菜单/对话框/提示全部走 Kit（kit/primitives.js）。 */
(function () {
  const HC = window.HC;
  const { esc, ic, $, $$ } = HC;
  const { h } = Kit;
  const A = HC.ACT;
  const S = () => HC.S;
  const base = (p) => p.replace(/\/+$/, "").split("/").pop() || p;
  const live = (m) => m && m.state === "connected";

  /* 对话框关闭后的焦点：取消/Esc 回到触发控件；成功提交则保留动作自己设定的焦点（没有就退回触发控件或当前终端） */
  function restore(key, always) {
    return () => requestAnimationFrame(() => {
      const el = key && $(`#hc [data-k="${CSS.escape(key)}"]`);
      const idle = !document.activeElement || document.activeElement === document.body;
      if (!always && !idle) return;
      (el && !el.disabled ? el : $(".hc-pane[data-focused='true'] .hc-term") || $("#hc [data-k]")).focus({ preventScroll: true });
    });
  }
  const wrap = (fn) => (o, trigger) => { const key = trigger && trigger.dataset ? trigger.dataset.k : trigger; let api; api = fn(Object.assign({}, o, { onClose: (v) => { o.onClose && o.onClose(v); if (api && api.noRestore) return; restore(key, v !== "ok")(); } })); return api; };
  HC.dlg = wrap(Kit.dialog);
  HC.ask = wrap(Kit.confirm);
  const R = () => HC.render();
  const toast = (t, o) => Kit.toast(t, o);

  /* ---------- 菜单锚点（右键 / 键盘菜单键） ---------- */
  let pt;
  function pointAnchor(e, el) {
    if (!pt) { pt = h("div", { style: { position: "fixed", width: "1px", height: "1px", pointerEvents: "none" }, "aria-hidden": "true" }); document.body.appendChild(pt); }
    let x = e.clientX, y = e.clientY;
    if (!x && !y && el) { const r = el.getBoundingClientRect(); x = r.left + 12; y = r.bottom - 4; }
    pt.style.left = x + "px"; pt.style.top = y + "px";
    return pt;
  }

  /* ================= 侧栏 ================= */
  A["toggle-sidebar"] = () => { S().collapsed = !S().collapsed; R(); };
  A["fold-machine"] = (el) => { const m = el.dataset.m; S().folded[m] = !S().folded[m]; R(); };
  A["select-space"] = (el) => { const sp = HC.space(el.dataset.id); S().view = "work"; S().active = sp.id; S().peek = null; R(); focusActiveTerm(); };
  A["toggle-hidden"] = (el) => { S().hiddenOpen[el.dataset.m] = !S().hiddenOpen[el.dataset.m]; R(); };
  A["unhide-space"] = (el) => { const sp = HC.space(el.dataset.id); sp.hidden = false; S().active = sp.id; R(); toast(`已显示 Space「${sp.name}」，进程一直在运行`); };
  A["new-space"] = (el) => { const sp = HC.aSpace(); HC.newSpaceDialog(sp ? sp.machine : "local", {}, el); };
  A["new-space-on"] = (el, e) => { e.stopPropagation(); const m = HC.mach(el.dataset.m); if (!live(m)) { toast(`${HC.mLabel(m)}${HC.STATE_WORD[m.state]}：先恢复连接再新建 Space`, { tone: "danger" }); return; } HC.newSpaceDialog(m.id, {}, el); };
  A["settings"] = () => { S().view = "settings"; R(); };
  A["settings-back"] = () => { S().view = "work"; R(); };
  A["settings-section"] = (el) => { S().settingsSection = el.dataset.sec; R(); };
  A["add-machine"] = (el) => HC.addMachineDialog(el);
  A["keep-info"] = (el, e) => { e.stopPropagation(); keepInfo(HC.mach(el.dataset.m), el); };
  A["copy-login"] = (el) => { try { navigator.clipboard && navigator.clipboard.writeText("hc machine login " + HC.mach(el.dataset.m).name); } catch (e) { /* 剪贴板不可用 */ } S().copied = "login-" + el.dataset.m; R(); setTimeout(() => { S().copied = ""; R(); }, 1500); };

  function focusActiveTerm() { requestAnimationFrame(() => { const t = $(".hc-pane[data-focused='true'] .hc-term") || $(".hc-term"); t && t.focus({ preventScroll: true }); }); }
  HC.focusActiveTerm = focusActiveTerm;

  /* Agents 区 */
  A["open-agent"] = (el) => {
    const t = HC.term(el.dataset.a);
    if (!t) return;
    if (t.pane) { HC.focusPane(t.pane); R(); focusActiveTerm(); }
    else { S().peek = t.addr; R(); const b = $('[data-k="pk-keep"]'); b && b.focus(); }
  };
  A["pin"] = (el, e) => { e.stopPropagation(); const t = HC.term(el.dataset.a); t.pinned = !t.pinned; R(); };
  A["fold-agent"] = (el) => { const k = el.dataset.a; S().foldedAgents[k] = !S().foldedAgents[k]; R(); };
  A["agents-menu"] = (el) => Kit.menu(el, [
    { head: "排序 Agent" },
    { label: "优先级", icon: "circle-half", checked: S().agentSort === "priority", onSelect: () => { S().agentSort = "priority"; R(); } },
    { label: "按 Space 分组", icon: "folder", checked: S().agentSort === "grouped", onSelect: () => { S().agentSort = "grouped"; R(); } },
    { sep: true },
    { label: "会话历史…", icon: "list", onSelect: () => { S().panel = "history"; R(); const i = $('[data-k="hist-q"]'); i && i.focus(); } },
  ], { align: "start" });

  /* ================= Tab / Pane ================= */
  A["select-tab"] = (el) => { const sp = HC.aSpace(); sp.activeTab = el.dataset.id; S().peek = null; R(); focusActiveTerm(); };
  A["close-tab"] = (el) => closeTab(HC.aSpace(), el.dataset.id, el);
  A["settled-menu"] = (el) => { const sp = HC.aSpace(); Kit.menu(el, [{ head: "已收起的 Tab（仍在运行）" }, ...sp.tabs.filter((t) => t.settled).map((tb) => ({ label: tabLabel(tb), icon: "archive", onSelect: () => { tb.settled = false; sp.activeTab = tb.id; R(); } })), { sep: true }, { label: "全部恢复", onSelect: () => { sp.tabs.forEach((t) => (t.settled = false)); R(); } }]); };
  A["unsettle-all"] = () => { HC.aSpace().tabs.forEach((t) => (t.settled = false)); R(); };
  A["rename-tab"] = (el) => renameTab(HC.aSpace(), el.dataset.id, el);
  A["rename-space"] = (el) => renameSpace(HC.space(el.dataset.id), el);
  const tabLabel = (tb) => { const l = HC.termsOfTab(tb).find(HC.isAgent) || HC.termsOfTab(tb)[0]; return tb.named ? tb.name : l && HC.isAgent(l) ? l.title || l.name : /^\d+$/.test(tb.name) ? (l ? HC.PROGRAMS[l.program].name : "Shell") : tb.name; };
  HC.tabLabel = tabLabel;

  A["split"] = (el) => splitPane(el.dataset.pane, el.dataset.dir === "down" ? "down" : "right");
  A["zoom"] = (el) => { const tb = HC.locate(el.dataset.pane).tb; tb.zoom = tb.zoom ? null : el.dataset.pane; R(); };
  A["close-pane"] = (el) => closePane(el.dataset.pane, el);
  A["pane-menu"] = (el) => paneMenu(el.dataset.pane, el);
  A["peek-close"] = () => { S().peek = null; R(); };
  A["peek-keep"] = (el) => {
    const t = HC.term(el.dataset.a);
    if (t.pane) { HC.focusPane(t.pane); R(); return; }
    const sp = HC.keepSpaceFor(t);
    Kit.menu(el, [{ head: `放入 Space「${sp.name}」（${HC.mLabel(HC.mach(sp.machine))}）` }, { label: "作为新 Tab", onSelect: () => keep(t, sp, "tab") }, { label: "放在当前 pane 右侧", onSelect: () => keep(t, sp, "right") }, { label: "放在当前 pane 下方", onSelect: () => keep(t, sp, "down") }]);
  };
  function keep(t, sp, place) { S().peek = null; HC.openTerm(sp, t, place); t.detached = false; R(); focusActiveTerm(); toast(`已把 ${t.addr} 放进「${sp.name}」`); }
  HC.keepSpaceFor = (t) => {
    const all = S().spaces.filter((s) => s.machine === t.machine && !s.hidden);
    const shown = HC.aSpace();
    if (shown && shown.machine === t.machine) return shown;
    let cur = t.parent && HC.term(t.parent), n = 0;
    while (cur && n++ < 9) { const sp = HC.termSpace(cur); if (sp && sp.machine === t.machine) return sp; cur = cur.parent && HC.term(cur.parent); }
    return all[0] || null;
  };

  function splitPane(paneId, dir) {
    const loc = HC.locate(paneId);
    const t = HC.term(HC.leaves(loc.tb.layout).find((l) => l.id === paneId).term);
    if (!live(HC.mach(t.machine))) { toast(`${HC.mLabel(HC.mach(t.machine))}未连接，无法在那里新建终端`, { tone: "danger" }); return; }
    const nt = HC.makeTerm(t.machine, "shell", t.cwd);
    loc.tb.zoom = null;
    HC.insertBeside(loc.tb, paneId, HC.newLeaf(nt.addr), dir);
    loc.tb.focus = nt.pane; S().focusPane = nt.pane;
    R(); focusActiveTerm();
  }
  HC.splitPane = splitPane;

  function paneMenu(paneId, anchor) {
    const loc = HC.locate(paneId);
    if (!loc) return;
    const leaf = HC.leaves(loc.tb.layout).find((l) => l.id === paneId);
    const t = HC.term(leaf.term);
    const parent = t.parent && HC.term(t.parent);
    Kit.menu(anchor, [
      { label: "重命名…", onSelect: () => renamePane(leaf, anchor) },
      { label: "向右分栏", onSelect: () => splitPane(paneId, "right") },
      { label: "向下分栏", onSelect: () => splitPane(paneId, "down") },
      { label: "向左分栏", onSelect: () => splitDir(paneId, "left") },
      { label: "向上分栏", onSelect: () => splitDir(paneId, "up") },
      { label: loc.tb.zoom ? "取消最大化" : "最大化", onSelect: () => { loc.tb.zoom = loc.tb.zoom ? null : paneId; R(); } },
      { label: "与右侧/下方交换", disabled: HC.leaves(loc.tb.layout).length < 2, onSelect: () => swapNext(paneId) },
      { sep: true },
      ...(parent ? [{ label: `放回「${parent.title || parent.name}」之下（park）`, icon: "arrow-down", onSelect: () => park(t) }] : []),
      { label: t.owner === "other" ? "收起视图（进程继续运行）" : "关闭 pane…", danger: t.owner !== "other", onSelect: () => closePane(paneId, anchor) },
    ]);
  }
  function splitDir(paneId, dir) {
    const loc = HC.locate(paneId);
    const t = HC.term(HC.leaves(loc.tb.layout).find((l) => l.id === paneId).term);
    if (!live(HC.mach(t.machine))) { toast("目标机未连接", { tone: "danger" }); return; }
    const nt = HC.makeTerm(t.machine, "shell", t.cwd);
    loc.tb.zoom = null;
    HC.insertBeside(loc.tb, paneId, HC.newLeaf(nt.addr), dir);
    loc.tb.focus = nt.pane; R(); focusActiveTerm();
  }
  function swapNext(paneId) {
    const loc = HC.locate(paneId);
    const ls = HC.leaves(loc.tb.layout);
    const other = ls[(ls.findIndex((l) => l.id === paneId) + 1) % ls.length];
    HC.swapLeaves(loc.tb, paneId, other.id); loc.tb.focus = other.id; R();
  }
  function park(t) {
    const loc = HC.locate(t.pane);
    const was = { sp: loc.sp, place: "tab" };
    HC.removeLeaf(loc.tb, t.pane); t.pane = null;
    HC.pruneTab(loc.sp, loc.tb);
    R();
    toast(`${t.addr} 已放回「${HC.term(t.parent).title || HC.term(t.parent).name}」之下，程序继续运行`, { undo: () => { if (HC.space(was.sp.id)) { HC.openTerm(was.sp, t, "tab"); R(); } } });
  }

  /* ---------- 重命名 ---------- */
  function renameDialog(title, current, onOk, trigger) {
    const input = h("input", { class: "hu-input", value: current, "data-autofocus": "" });
    const f = Kit.field({ label: "名称", control: input, hint: "留空则恢复自动命名" });
    HC.dlg({ title, main: f, primary: { label: "重命名", onSubmit: () => { onOk(input.value.trim()); R(); } } }, trigger);
    input.select();
  }
  function renameTab(sp, id, trigger) { const tb = sp.tabs.find((t) => t.id === id); renameDialog("重命名 Tab", tb.named ? tb.name : "", (v) => { tb.named = !!v; if (v) tb.name = v; }, trigger); }
  function renameSpace(sp, trigger) { renameDialog("重命名 Space", sp.name, (v) => { if (v) sp.name = v; }, trigger); }
  function renamePane(leaf, trigger) { const t = HC.term(leaf.term); renameDialog("重命名 pane", t.pinTitle || "", (v) => { t.pinTitle = v || null; }, trigger); }

  /* ---------- 关闭：按受影响集合一次确认 ---------- */
  function affectedList(aff) {
    const row = (t, kind) => h("li", { "data-kind": kind }, h("span", null, `${HC.PROGRAMS[t.program].name} · ${t.title || t.name}`), h("small", null, `${t.addr} · ${HC.mLabel(HC.mach(t.machine))}${kind === "ctl" ? ` · 受控 Task ${t.run.task}` : kind === "obs" ? " · 观察者" : t.status === "working" ? " · 运行中" : t.status === "blocked" ? " · 需要处理" : ""}`));
    return h("ul", { class: "hc-affected" }, aff.kill.map((t) => row(t, t.run ? "ctl" : "")), aff.obs.map((t) => row(t, "obs")));
  }
  function confirmClose({ title, terms, note, label, trigger, run, extraAfter }) {
    const aff = HC.affected(terms);
    if (aff.direct) { run(); return; }
    const onlyObs = !aff.kill.length;
    const msg = h("div", { style: { display: "grid", gap: "10px" } },
      h("p", { class: "hc-note", style: { margin: 0 } }, onlyObs ? "这里只是观察者：只收起你的视图，进程继续在原机器上运行。" : `将终止 ${aff.kill.length} 个终端${aff.obs.length ? `，另有 ${aff.obs.length} 个只收起视图` : ""}。${aff.ctl.length ? `其中 ${aff.ctl.length} 个受 Task 控制，终止后该 Task 的回执会标为“待核对”，不会重新派发。` : ""}`),
      affectedList(aff), note ? h("p", { class: "hc-note", style: { margin: 0 } }, note) : null);
    HC.ask({ title, message: msg, confirmLabel: label || (onlyObs ? "收起视图" : "终止并关闭"), danger: !onlyObs, cancelLabel: "取消", onConfirm: () => { run(); return true; } }, trigger);
  }
  function closePane(paneId, trigger) {
    const loc = HC.locate(paneId);
    const leaf = HC.leaves(loc.tb.layout).find((l) => l.id === paneId);
    const t = HC.term(leaf.term);
    const last = HC.leaves(loc.tb.layout).length === 1;
    const lastTab = last && loc.sp.tabs.length === 1;
    const note = lastTab ? "这是该 Space 的最后一个 pane：Space 也会关闭（项目目录不受影响）。" : last ? "这是该 Tab 的最后一个 pane：Tab 也会关闭。" : "";
    if (t.owner === "other") { HC.hideView(paneId); R(); toast(`已收起视图；${t.addr} 仍在 ${HC.mLabel(HC.mach(t.machine))} 上运行`); return; }
    confirmClose({ title: `关闭 pane ${t.addr}？`, terms: [t], note, trigger, run: () => { HC.killTerm(t.addr); R(); focusActiveTerm(); toast(`已关闭 ${t.addr}`); } });
  }
  HC.closePane = closePane;
  function closeTab(sp, id, trigger) {
    const tb = sp.tabs.find((t) => t.id === id);
    confirmClose({ title: `关闭 Tab「${tabLabel(tb)}」？`, terms: HC.termsOfTab(tb), note: sp.tabs.length === 1 ? "这是最后一个 Tab：Space 也会关闭（项目目录不受影响）。" : "", trigger, label: "关闭 Tab", run: () => { HC.termsOfTab(tb).filter((t) => t.owner !== "other").forEach((t) => HC.killTerm(t.addr)); HC.termsOfTab(tb).forEach((t) => { if (t.owner === "other" && t.pane) HC.hideView(t.pane); }); R(); focusActiveTerm(); } });
  }
  function closeSpace(sp, trigger) {
    confirmClose({ title: `关闭 Space「${sp.name}」？`, terms: HC.termsOfSpace(sp), note: `项目目录 ${HC.mLabel(HC.mach(sp.machine))}:${sp.folder} 不受影响。想保留进程可改用“隐藏 Space”。`, trigger, label: "关闭 Space", run: () => { HC.termsOfSpace(sp).forEach((t) => { if (S().terms[t.addr]) { if (t.owner === "other") { t.pane = null; t.detached = true; } else HC.killTerm(t.addr); } }); if (HC.space(sp.id)) HC.dropSpace(sp); R(); focusActiveTerm(); toast(`已关闭 Space「${sp.name}」`); } });
  }

  HC.closeSpace = closeSpace; HC.closeTab = closeTab;

  /* ================= 右键菜单 ================= */
  HC.contextMenu = (el, e) => {
    const k = el.dataset.ctx;
    const a = pointAnchor(e, el);
    if (k === "space") {
      const sp = HC.space(el.dataset.id);
      const m = HC.mach(sp.machine);
      Kit.menu(a, [
        { label: "重命名…", onSelect: () => renameSpace(sp, el) },
        ...(sp.branch ? [{ label: "新建 worktree…", icon: "folder", onSelect: () => HC.worktreeDialog("new", sp, el) }, { label: "打开 worktree…", onSelect: () => HC.worktreeDialog("open", sp, el) }] : []),
        ...(sp.linkedOf ? [{ label: "删除 worktree…", danger: true, onSelect: () => HC.worktreeDialog("remove", sp, el) }] : []),
        { sep: true },
        { label: "隐藏 Space（进程继续运行）", icon: "archive", onSelect: () => { sp.hidden = true; if (S().active === sp.id) { const n = S().spaces.find((s) => !s.hidden); S().active = n ? n.id : null; } R(); toast(`已隐藏「${sp.name}」，在${HC.mLabel(m)}分组的“已隐藏”里可恢复`); } },
        { label: "关闭 Space…", danger: true, onSelect: () => closeSpace(sp, el) },
      ]);
    } else if (k === "tab") {
      const sp = HC.aSpace(), tb = sp.tabs.find((t) => t.id === el.dataset.id);
      const i = sp.tabs.indexOf(tb);
      Kit.menu(a, [
        { label: "重命名…", onSelect: () => renameTab(sp, tb.id, el) },
        { label: "新建 Tab", onSelect: () => newShell(sp, "tab") },
        { label: "收起（settle）", icon: "archive", onSelect: () => { tb.settled = true; const vis = sp.tabs.find((t) => !t.settled); sp.activeTab = vis ? vis.id : tb.id; R(); toast(`已收起 Tab「${tabLabel(tb)}」，仍在运行；有 Agent 需要处理时会自动回来`); } },
        { label: "左移", disabled: i === 0, onSelect: () => { sp.tabs.splice(i, 1); sp.tabs.splice(i - 1, 0, tb); R(); } },
        { label: "右移", disabled: i === sp.tabs.length - 1, onSelect: () => { sp.tabs.splice(i, 1); sp.tabs.splice(i + 1, 0, tb); R(); } },
        { sep: true },
        { label: "关闭 Tab…", danger: true, onSelect: () => closeTab(sp, tb.id, el) },
      ]);
    } else if (k === "pane") paneMenu(el.dataset.paneId, a);
    else if (k === "machine") machineMenu(HC.mach(el.dataset.m), a, el);
    else if (k === "agent") {
      const t = HC.term(el.dataset.a);
      Kit.menu(a, [
        { label: t.pane ? "前往 pane" : "预览（Peek）", onSelect: () => A["open-agent"]({ dataset: { a: t.addr } }) },
        { label: t.pinned ? "取消钉住" : "钉住到顶部", onSelect: () => { t.pinned = !t.pinned; R(); } },
        ...(t.pane && t.parent ? [{ label: "放回父项之下（park）", onSelect: () => park(t) }] : []),
        ...(!t.pane ? [{ label: "keep 到分栏…", onSelect: () => A["peek-keep"](el.querySelector("button") || el, { stopPropagation() {} }, t) }] : []),
        { sep: true },
        { label: "终止 " + t.addr + "…", danger: true, disabled: t.owner === "other", onSelect: () => confirmClose({ title: `终止 ${t.addr}？`, terms: [t], trigger: el, run: () => { HC.killTerm(t.addr); R(); } }) },
      ]);
    }
  };

  function newShell(sp, place) {
    const m = HC.mach(sp.machine);
    if (!live(m)) { toast(`${HC.mLabel(m)}${HC.STATE_WORD[m.state]}，无法新建终端`, { tone: "danger" }); return; }
    const t = HC.makeTerm(sp.machine, "shell", sp.folder);
    HC.openTerm(sp, t, place); R(); focusActiveTerm();
  }
  function startAgent(sp, program, opts) {
    const m = HC.mach(sp.machine);
    if (!live(m)) { toast(`${HC.mLabel(m)}${HC.STATE_WORD[m.state]}，无法启动 Agent`, { tone: "danger" }); return; }
    if (!m.clis.includes(program)) { toast(`${HC.mLabel(m)} 上没有 ${HC.PROGRAMS[program].name}。不会在本机补跑。`, { tone: "danger" }); return; }
    const t = HC.makeTerm(sp.machine, program, sp.folder, null, { status: "working", title: opts && opts.task ? opts.task.slice(0, 40) : null });
    if (opts && opts.task) t.lines.push({ t: "› " + opts.task, c: "dim" });
    HC.openTerm(sp, t, (opts && opts.place) || "tab"); R(); focusActiveTerm();
  }
  HC.startAgent = startAgent; HC.newShell = newShell;

  /* ================= “+” 新建菜单（与 herdr-app new-menu 同构） ================= */
  A["new-menu"] = (el) => {
    const sp = HC.aSpace();
    const m = HC.mach(sp.machine);
    const inst = ["claude", "codex", "pi", "gemini"].filter((p) => m.clis.includes(p));
    const not = ["claude", "codex", "pi", "gemini"].filter((p) => !m.clis.includes(p)).slice(0, 2);
    Kit.menu(el, [
      { head: `在 ${HC.mLabel(m)} 上新建` },
      { label: "终端", icon: "file", kbd: "Ctrl+Shift+T", disabled: !live(m), onSelect: () => newShell(sp, "tab") },
      { head: "启动 Agent" },
      ...inst.map((p, i) => ({ label: HC.PROGRAMS[p].name, kbd: String(i + 1), disabled: !live(m), onSelect: () => startAgent(sp, p) })),
      ...not.map((p) => ({ label: HC.PROGRAMS[p].name + "（未安装）", disabled: true })),
      ...(!inst.length ? [{ label: live(m) ? "该机器上没有可用的 Agent CLI" : "未连接，无法检查 CLI", disabled: true }] : []),
      { label: "高级启动…", disabled: !live(m) || !inst.length, onSelect: () => agentDialog(sp, el) },
      { sep: true },
      { label: "新建 Space…", kbd: "Ctrl+Shift+N", onSelect: () => HC.newSpaceDialog(sp.machine, {}, el) },
      { label: "新建 worktree…", disabled: !sp.branch, onSelect: () => HC.worktreeDialog("new", sp, el) },
      { label: "打开 worktree…", disabled: !sp.branch, onSelect: () => HC.worktreeDialog("open", sp, el) },
    ]);
  };
  function agentDialog(sp, trigger) {
    const m = HC.mach(sp.machine);
    const cli = h("select", { class: "hu-select" }, m.clis.map((p) => h("option", { value: p }, HC.PROGRAMS[p].name)));
    const tpl = h("select", { class: "hu-select" }, ["默认（不带模板）", "代码审查", "写测试", "解释这个目录"].map((x, i) => h("option", { value: i }, x)));
    const argv = h("input", { class: "hu-input hu-mono", placeholder: "例如 --model opus --permission-mode plan" });
    const task = h("textarea", { class: "hu-input", rows: 3, placeholder: "可选：首条任务，例如“梳理 spaces 侧栏的渲染顺序”", style: { height: "auto", padding: "6px 10px" } });
    const place = h("select", { class: "hu-select" }, [["tab", "新 Tab"], ["right", "当前 pane 右侧"], ["down", "当前 pane 下方"]].map(([v, l]) => h("option", { value: v }, l)));
    HC.dlg({ title: `在 ${HC.mLabel(m)} 启动 Agent`, main: [Kit.field({ label: "CLI（目标机上已安装）", control: cli }), Kit.field({ label: "官方模板", control: tpl, hint: "模板来自 hc 的 templates，只展示目标机支持的" }), Kit.field({ label: "放置位置", control: place })], advanced: [Kit.field({ label: "额外参数（argv）", control: argv }), Kit.field({ label: "首条任务", control: task })], advancedLabel: "高级参数", primary: { label: "启动", onSubmit: () => { startAgent(sp, cli.value, { task: task.value.trim() || (tpl.value !== "0" ? tpl.options[tpl.selectedIndex].text : ""), place: place.value }); } } }, trigger);
  }

  /* ================= 新建 Space ================= */
  HC.newSpaceDialog = (mId, pre, trigger) => {
    pre = pre || {};
    const msel = h("select", { class: "hu-select" }, S().machines.map((m) => h("option", { value: m.id, disabled: !live(m), selected: m.id === mId }, HC.mLabel(m) + (live(m) ? "" : `（${HC.STATE_WORD[m.state]}）`))));
    const dir = h("input", { class: "hu-input hu-mono", value: pre.folder || "", placeholder: "/path/to/project" });
    const recent = h("div", { class: "hc-recent" });
    const name = h("input", { class: "hu-input", placeholder: "留空则用目录名" });
    const launch = h("select", { class: "hu-select" });
    const fDir = Kit.field({ label: "目录（在所选机器上）", control: dir, required: true });
    const paint = () => {
      const m = HC.mach(msel.value);
      recent.replaceChildren(...m.dirs.map((d) => h("button", { type: "button", onclick: () => { dir.value = d; dir.focus(); fDir.setError(""); } }, d)));
      launch.replaceChildren(h("option", { value: "shell" }, "Shell"), ...["claude", "codex", "pi", "gemini"].map((p) => h("option", { value: p, disabled: !m.clis.includes(p) }, HC.PROGRAMS[p].name + (m.clis.includes(p) ? "" : "（未安装）"))));
      if (!dir.value || pre.folder === dir.value || dir.dataset.auto) { dir.value = pre.folder || m.dirs[0] || m.home; dir.dataset.auto = "1"; }
    };
    msel.addEventListener("change", () => { dir.dataset.auto = "1"; pre = {}; paint(); });
    dir.addEventListener("input", () => { delete dir.dataset.auto; fDir.setError(""); });
    paint();
    const api = HC.dlg({
      title: "新建 Space", wide: false,
      main: [Kit.field({ label: "机器", control: msel }), fDir, h("div", { class: "hc-pickline" }, h("div", { class: "hu-field-hint" }, "最近用过的目录"), recent), Kit.field({ label: "第一个终端", control: launch })],
      advanced: [Kit.field({ label: "Space 名称", control: name }), Kit.field({ label: "分支", control: h("input", { class: "hu-input", placeholder: "留空沿用目录当前分支", disabled: true }), hint: "新分支请用“新建 worktree”" })],
      advancedLabel: "更多选项",
      primary: { label: "新建", onSubmit: async (dlg) => {
        const m = HC.mach(msel.value);
        const path = dir.value.trim();
        if (!path) { fDir.setError("填写目录"); return false; }
        if (!live(m)) { fDir.setError(`${HC.mLabel(m)}未连接。先恢复连接，不会在本机补跑。`); return false; }
        await new Promise((r) => setTimeout(r, 450));
        if (!/^(\/|~)/.test(path)) { fDir.setError("请写绝对路径（以 / 或 ~ 开头）"); return false; }
        if (/^\/(root|etc)\b/.test(path)) { fDir.setError(`${HC.mLabel(m)}：没有权限进入 ${path}`); return false; }
        const known = m.dirs.includes(path) || path.startsWith(m.home + "/") || path === m.home || /^\/(srv|opt|var|volume1)\//.test(path);
        if (!known || /nope|missing/.test(path)) { fDir.setError(`在 ${HC.mLabel(m)} 上找不到 ${path}。目录必须存在于目标机上。`); return false; }
        const sp = HC.newSpace({ name: name.value.trim() || base(path), machine: m.id, folder: path, branch: /huhu|app|api|deploy/.test(path) ? "main" : null });
        if (!m.dirs.includes(path)) m.dirs.unshift(path);
        const t = launch.value === "shell" ? HC.makeTerm(m.id, "shell", path) : HC.makeTerm(m.id, launch.value, path, null, { status: "working" });
        HC.openTerm(sp, t, "tab");
        S().view = "work"; S().peek = null; S().folded[m.id] = false;
        R(); focusActiveTerm();
        toast(`已在 ${HC.mLabel(m)} 新建 Space「${sp.name}」`);
      } },
    }, trigger);
    return api;
  };

  /* ================= worktree ================= */
  HC.worktreeDialog = (kind, sp, trigger) => {
    const m = HC.mach(sp.machine);
    const repoSp = sp.linkedOf ? HC.space(sp.linkedOf) : sp;
    if (kind === "new") {
      const br = h("input", { class: "hu-input hu-mono", placeholder: "feat/xxx" });
      const f = Kit.field({ label: "分支名", control: br, required: true, hint: "已存在的分支会被检出，新分支从当前提交开始" });
      const path = h("div", { class: "hc-cmdline" }, h("code", null, ""));
      const upd = () => (path.firstChild.textContent = `${HC.mLabel(m)}:${repoSp.folder}/.worktrees/${(br.value || "<branch>").replace(/\//g, "-")}`);
      br.addEventListener("input", () => { f.setError(""); upd(); }); upd();
      HC.dlg({ title: `新建 worktree · ${repoSp.name}`, main: [f, h("div", { class: "hu-field" }, h("label", null, "位置"), path)], primary: { label: "创建并打开", onSubmit: async () => {
        const v = br.value.trim();
        if (!v) { f.setError("填写分支名"); return false; }
        if (S().spaces.some((s) => s.machine === m.id && s.branch === v)) { f.setError(`分支 ${v} 已在另一个 Space 中检出`); return false; }
        await new Promise((r) => setTimeout(r, 400));
        const nsp = HC.newSpace({ name: v.split("/").pop(), machine: m.id, folder: `${repoSp.folder}/.worktrees/${v.replace(/\//g, "-")}`, branch: v, linkedOf: repoSp.id });
        HC.openTerm(nsp, HC.makeTerm(m.id, "shell", nsp.folder), "tab");
        S().changes[nsp.id] = [];
        R(); focusActiveTerm(); toast(`已创建 worktree ${v}`);
      } } }, trigger);
    } else if (kind === "open") {
      const open = S().spaces.filter((s) => s.machine === m.id && s.linkedOf === repoSp.id).map((s) => s.branch);
      const all = [["fix/pane-drag", "a1c4e9d"], ["spike/herdr-sync", "e2f7b01"], ["feat/homecli", "52b07f1"]];
      const list = h("div", { class: "hc-hostlist" }, all.map(([b, c]) => h("div", { class: "hc-host" }, ic2("branch"), h("span", { class: "hc-hname hu-mono" }, b), h("span", { class: "hc-hsub" }, c + (open.includes(b) ? " · 已在 Space 中打开" : "")), h("button", { type: "button", class: "hu-btn is-sm", disabled: open.includes(b), onclick: (e) => { const nsp = HC.newSpace({ name: b.split("/").pop(), machine: m.id, folder: `${repoSp.folder}/.worktrees/${b.replace(/\//g, "-")}`, branch: b, linkedOf: repoSp.id }); HC.openTerm(nsp, HC.makeTerm(m.id, "shell", nsp.folder), "tab"); S().changes[nsp.id] = []; e.target.closest("dialog").close(); R(); focusActiveTerm(); } }, "打开"))));
      HC.dlg({ title: `打开 worktree · ${repoSp.name}`, main: [list], primary: null, cancelLabel: "关闭" }, trigger);
    } else {
      const files = S().changes[sp.id] || [];
      const un = S().unpushed[sp.id] || [];
      const terms = HC.termsOfSpace(sp);
      const ack = h("input", { type: "checkbox", class: "hu-check" });
      const dirty = files.length || un.length;
      const body = h("div", { style: { display: "grid", gap: "10px" } },
        h("p", { class: "hc-note", style: { margin: 0 } }, `将关闭 Space「${sp.name}」并删除 ${HC.mLabel(m)}:${sp.folder}。分支 ${sp.branch} 保留。`),
        files.length ? h("div", null, h("div", { class: "hc-note", "data-tone": "danger" }, `未提交的 ${files.length} 个文件将丢失：`), h("ul", { class: "hc-affected" }, files.map((f) => h("li", null, h("span", null, f.path), h("small", null, `${f.st} +${f.add} −${f.del}`))))) : null,
        un.length ? h("div", null, h("div", { class: "hc-note", "data-tone": "danger" }, `未推送的 ${un.length} 个提交只存在于这个 worktree：`), h("ul", { class: "hc-affected" }, un.map((c) => h("li", null, h("span", null, c))))) : null,
        terms.length ? h("div", { class: "hc-note" }, `其中 ${terms.length} 个终端会先终止。`) : null,
        dirty ? h("label", { class: "hu-switch-row" }, ack, "我已了解以上内容将被永久删除") : h("p", { class: "hc-note", style: { margin: 0 } }, "没有未提交或未推送的内容。"));
      HC.dlg({ title: `删除 worktree「${sp.name}」？`, main: body, danger: true, cancelLabel: "取消", primary: { label: "删除 worktree", onSubmit: (api) => { if (dirty && !ack.checked) { api.setNote("请先勾选确认", "danger"); ack.focus(); return false; } terms.forEach((t) => { if (S().terms[t.addr]) HC.killTerm(t.addr); }); if (HC.space(sp.id)) HC.dropSpace(sp); delete S().changes[sp.id]; R(); toast(`已删除 worktree ${sp.branch}（分支保留）`); } } }, trigger);
      setTimeout(() => { const c = $("dialog[open] .hu-dialog-foot .hu-btn:not(.is-primary)"); c && c.focus(); }, 0);
    }
  };
  const ic2 = (n) => { const s = h("span", { html: ic(n, 14) }); return s.firstChild; };

  /* ================= Files / Changes / 历史 ================= */
  A["panel"] = (el) => { const p = el.dataset.p; S().panel = S().panel === p ? null : p; S().files.sel = null; R(); };
  A["panel-close"] = () => { S().panel = null; R(); };
  A["files-back"] = () => { S().files.sel = null; R(); };
  A["file-dir"] = (el) => { const sp = HC.aSpace(); const k = sp.id + el.dataset.path; S().files.open[k] = !S().files.open[k]; R(); };
  A["file-open"] = (el) => { S().files.sel = { sid: HC.aSpace().id, path: el.dataset.path, kind: el.dataset.kind, size: +el.dataset.size }; R(); };
  A["change-pick"] = (el) => { S().changeSel = el.dataset.path; R(); };
  A["commit"] = (el) => {
    const sp = HC.aSpace(), m = HC.mach(sp.machine);
    const files = S().changes[sp.id] || [];
    const chk = files.map((f) => h("input", { type: "checkbox", class: "hu-check", checked: true, "aria-label": "提交 " + f.path }));
    const list = h("ul", { class: "hc-affected" }, files.map((f, i) => h("li", null, chk[i], h("span", null, f.path), h("small", null, `${f.st} +${f.add} −${f.del}`))));
    HC.dlg({ title: "提交这些文件？", main: [h("p", { class: "hc-note", style: { margin: 0 } }, `在 ${HC.mLabel(m)}:${sp.folder} 的分支 ${sp.branch} 上提交。只会提交勾选的文件：`), list, h("div", { class: "hu-field" }, h("label", null, "提交说明"), h("div", { class: "hc-cmdline" }, h("code", null, S().commitMsg)))], primary: { label: "提交", onSubmit: async (api) => {
      const picked = files.filter((_, i) => chk[i].checked);
      if (!picked.length) { api.setNote("至少选择一个文件", "danger"); return false; }
      await new Promise((r) => setTimeout(r, 500));
      if (S().commitFail) { S().commitFail = false; api.setNote("pre-commit 钩子失败：eslint 报告 2 个错误。输入已保留，可修正后重试。", "danger"); return false; }
      S().changes[sp.id] = files.filter((f) => !picked.includes(f));
      sp.ahead += 1; S().commitMsg = ""; S().changeSel = null;
      R(); toast(`已提交 ${picked.length} 个文件到 ${sp.branch}`);
    } } }, el);
  };
  A["hist-pick"] = (el) => { S().history.sel = el.dataset.key; R(); };
  A["hist-prov"] = (el) => { const l = S().history.providers; const i = l.indexOf(el.dataset.p); i < 0 ? l.push(el.dataset.p) : l.splice(i, 1); R(); };
  const histResume = (el, branch) => {
    const x = HC.HISTORY.find((y) => y.id + "@" + y.machine === el.dataset.key);
    const m = HC.mach(x.machine);
    let sp = S().spaces.find((s) => s.machine === x.machine && s.folder === x.cwd) || S().spaces.find((s) => s.machine === x.machine);
    if (!sp) { sp = HC.newSpace({ name: base(x.cwd), machine: x.machine, folder: x.cwd }); }
    const t = HC.makeTerm(x.machine, x.provider, x.cwd, null, { status: "working", title: (branch ? "分支：" : "恢复：") + x.title });
    t.lines.push({ t: `${branch ? "fork" : "resume"} ${x.id}（${HC.mLabel(m)}:${x.cwd}）`, c: "dim" });
    HC.openTerm(sp, t, "tab"); S().panel = null; R(); focusActiveTerm();
    toast(`已在 ${HC.mLabel(m)}:${x.cwd} ${branch ? "分支出新会话" : "恢复会话"}`);
  };
  A["hist-resume"] = (el) => histResume(el, false);
  A["hist-branch"] = (el) => histResume(el, true);

  /* ================= 机器 ================= */
  function machineMenu(m, anchor, trigger) {
    if (m.kind === "local") return Kit.menu(anchor, [{ label: "本机由 hc 直接管理，无需连接", disabled: true }]);
    Kit.menu(anchor, [
      { label: "重命名…", onSelect: () => renameMachine(m, trigger) },
      { label: m.state === "needs_login" ? "登录（在终端中）…" : "重新登录（在终端中）…", disabled: m.state === "connected" && false, onSelect: () => A["login-terminal"]({ dataset: { m: m.id } }) },
      { label: "更新 hc…", disabled: m.state === "offline", onSelect: () => A["update-machine"]({ dataset: { m: m.id, k: trigger && trigger.dataset.k } }) },
      { label: m.manual || m.state === "offline" ? "重新连接" : "断开连接…", onSelect: () => (m.state === "offline" ? A["retry-machine"]({ dataset: { m: m.id } }) : disconnect(m, trigger)) },
      { label: "保活设置…", onSelect: () => keepInfo(m, trigger) },
      { sep: true },
      { label: "移除机器…", danger: true, onSelect: () => removeMachine(m, trigger) },
    ]);
  }
  A["machine-menu"] = (el) => machineMenu(HC.mach(el.dataset.m), el, el);
  function renameMachine(m, trigger) {
    const input = h("input", { class: "hu-input", value: m.name });
    const f = Kit.field({ label: "新名称", control: input, hint: "只是你本地的称呼，不要求等于远端主机名；会通过 hc machine rename 修改" });
    HC.dlg({ title: `重命名机器「${m.name}」`, main: f, primary: { label: "重命名", onSubmit: () => { const v = input.value.trim(); if (!v) { f.setError("名称不能为空"); return false; } if (S().machines.some((x) => x !== m && x.name === v)) { f.setError("已有同名机器"); return false; } if (/^t\d+$/.test(v)) { f.setError("名称不能像终端 ID（如 t14）"); return false; } S().terms && Object.values(S().terms).forEach((t) => { if (t.machine === m.id) t.addr = t.addr.replace(m.name + "/", v + "/"); }); m.name = v; R(); toast(`已重命名为 ${v}`); } } }, trigger);
  }
  function disconnect(m, trigger) {
    const sps = S().spaces.filter((s) => s.machine === m.id);
    HC.ask({ title: `断开与 ${m.name} 的连接？`, message: h("div", { style: { display: "grid", gap: "8px" } }, h("p", { class: "hc-note", style: { margin: 0 } }, `断开只关闭本地连接，不会终止 ${m.name} 上的任何进程。${sps.length} 个 Space（${HC.termsOfSpace({ tabs: sps.flatMap((s) => s.tabs) }).length} 个终端）保留布局并标为“待核对”。`), h("p", { class: "hc-note", style: { margin: 0 } }, m.keep === "cannot" ? `注意：${m.name} 不能在最后一次登录结束后保活，断开后其上的 Agent 可能被服务器停止。` : "重新连接后按原身份对账，输入和启动意图不会自动重放。")), confirmLabel: "断开", cancelLabel: "取消", onConfirm: () => { m.state = "offline"; m.manual = true; m.why = "已手动断开；远程进程继续运行"; R(); toast(`已断开 ${m.name}，远程进程仍在运行`); return true; } }, trigger);
  }
  function removeMachine(m, trigger) {
    const sps = S().spaces.filter((s) => s.machine === m.id);
    HC.ask({ title: `移除机器「${m.name}」？`, danger: true, message: h("div", { style: { display: "grid", gap: "8px" } }, h("p", { class: "hc-note", style: { margin: 0 } }, `只忘记这里的连接（hc machine rm ${m.name}），不会停止 ${m.name} 上正在运行的终端。`), sps.length ? h("p", { class: "hc-note", "data-tone": "warning", style: { margin: 0 } }, `${sps.length} 个 Space 会从列表中移走：${sps.map((s) => s.name).join("、")}。重新添加同一机器后可再次看到其上的终端。`) : null), confirmLabel: "移除", cancelLabel: "取消", onConfirm: () => {
      sps.forEach((s) => { HC.termsOfSpace(s).forEach((t) => delete S().terms[t.addr]); S().spaces = S().spaces.filter((x) => x !== s); });
      S().machines = S().machines.filter((x) => x !== m);
      if (!HC.space(S().active)) { const n = S().spaces.find((s) => !s.hidden); S().active = n ? n.id : null; }
      R(); toast(`已移除 ${m.name}（远端终端不受影响）`); return true; } }, trigger);
  }
  function keepInfo(m, trigger) {
    const cmd = `sudo loginctl enable-linger -- ${m.logoutUser || "<user>"}`;
    const body = m.keep === "cannot"
      ? h("div", { style: { display: "grid", gap: "10px" } }, h("p", { class: "hc-note", style: { margin: 0 } }, `服务器会在你最后一次登录结束时结束你的程序（例如笔记本休眠时）。在 ${m.name} 上执行一次：`), h("div", { class: "hc-cmdline" }, h("code", null, cmd), h("button", { type: "button", class: "hu-btn is-sm", onclick: (e) => { try { navigator.clipboard && navigator.clipboard.writeText(cmd); } catch (x) { /* 剪贴板不可用 */ } e.target.textContent = "已复制"; } }, "复制")), h("p", { class: "hc-note", style: { margin: 0 } }, "管理员开启后，警告会自动消失。这反映登出保护，不代表重启后仍然存活。"))
      : h("p", { class: "hc-note", style: { margin: 0 } }, m.keep === "ok" ? `${m.name} 可以在你退出登录后继续运行程序。` : `暂时无法判断 ${m.name} 的保活状态（检查在后台进行，约每分钟一次，旧版 hc 或其他系统返回“未知”）。`);
    HC.dlg({ title: `${m.name}：${HC.KEEP_WORD[m.keep]}`, main: body, primary: null, cancelLabel: "关闭" }, trigger);
  }
  A["retry-machine"] = (el) => {
    const m = HC.mach(el.dataset.m);
    if (m.retrying) return;
    m.retrying = true; R();
    setTimeout(() => {
      m.retrying = false;
      m.retries = (m.retries || 0) + 1;
      if (m.id === "edge-pi" && m.retries < 2 && S().net !== "offline") { m.why = `仍然无法连接（第 ${m.retries + 1} 次重试）；下次 10 分钟后再试`; toast(`${m.name} 仍然离线`, { tone: "danger" }); }
      else if (S().net === "offline") { m.why = "本机处于离线状态；联网后会自动重连"; toast("当前没有网络，远程机器不可达", { tone: "danger" }); }
      else { m.state = "connected"; m.manual = false; const n = HC.termsOfSpace({ tabs: S().spaces.filter((s) => s.machine === m.id).flatMap((s) => s.tabs) }).length; toast(`${m.name} 已重新连接。已按原身份核对 ${n} 个终端，未重放任何输入`); }
      R();
    }, 900);
  };
  A["update-machine"] = (el) => {
    const m = HC.mach(el.dataset.m);
    const body = h("div", { style: { display: "grid", gap: "8px" } },
      h("p", { class: "hc-note", style: { margin: 0 } }, `将把 hc 0.1.22（${m.os}）复制到 ${m.target}，并重启那台机器上的 hc core。`),
      h("ul", { class: "hc-affected" }, [["当前版本", "hc " + m.hc], ["目标版本", "hc 0.1.22 · generation 1"], ["终端", "继续运行，不会被终止"], ["连接", "更新期间约 10 秒不可用，之后自动重连"]].map(([a, b]) => h("li", null, h("span", null, a), h("small", null, b)))));
    HC.dlg({ title: `更新 ${m.name} 上的 hc`, main: body, primary: { label: "更新", onSubmit: async (api) => {
      api.setNote("正在复制并重启…");
      await new Promise((r) => setTimeout(r, 1100));
      if (S().demo.updateFail) { S().demo.updateFail = false; api.setNote(`更新失败：对端磁盘空间不足（/home/ci 剩 12 MB）。已保留原版本，可清理后重试。`, "danger"); return false; }
      m.hc = "0.1.22"; m.state = "connected"; m.why = ""; R(); toast(`${m.name} 已更新到 hc 0.1.22，终端保持运行`);
    } } }, el.dataset && el.dataset.k ? { dataset: { k: el.dataset.k } } : null);
  };
  A["runtime-update"] = (el) => {
    const hcv = S().hc;
    HC.dlg({ title: "检查 hc 更新", main: h("div", { style: { display: "grid", gap: "8px" } }, h("p", { class: "hc-note", style: { margin: 0 } }, `可执行文件 hc ${hcv.version}，运行中服务 hc ${hcv.daemon}，已是官方稳定版的最新 generation。`), h("p", { class: "hc-note", style: { margin: 0 } }, "官方更新按宿主安装互斥。更新会重启本 Vault 的受管 Core；借用的外部 Core 和其他终端不受影响。")), primary: null, cancelLabel: "关闭" }, el);
  };
  A["runtime-reconnect"] = () => toast("已重连本次选定的会话（不影响其他消费者的 Core）");
  A["login-terminal"] = (el) => HC.openScriptTerminal({ kind: "login", machine: HC.mach(el.dataset.m) });
  A["goto"] = (el) => HC.palette("goto", el);
  A["palette"] = (el) => HC.palette("commands", el);
})();
