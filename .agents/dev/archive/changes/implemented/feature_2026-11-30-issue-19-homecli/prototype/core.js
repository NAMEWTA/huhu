/* 状态访问、布局树操作、关闭影响范围、动作分发。所有按钮都走 ACT，改完状态后 render()。 */
(function () {
  const HC = (window.HC = window.HC || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  Object.assign(HC, { $, $$, esc });

  /* ---------- 图标 ---------- */
  const P = {
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    server: '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevd: '<path d="m6 9 6 6 6-6"/>', chevr: '<path d="m9 6 6 6-6 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    branch: '<circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="8" r="2"/><path d="M6 8v8M18 10c0 5-8 3-12 6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    splitr: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
    splitd: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 12h18"/>',
    zoom: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    unzoom: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    pin: '<path d="M12 17v5M9 3h6l-1 6 3 3H7l3-3z"/>',
    pinoff: '<path d="M12 17v5M9 3h6l-1 6 3 3H7l3-3z"/><path d="M4 4l16 16"/>',
    spinner: '<path d="M12 3a9 9 0 1 0 9 9"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    ccheck: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    cx: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
    terminal: '<path d="m5 8 4 4-4 4M12 16h7"/>',
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.01"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    cmd: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>',
    back: '<path d="M15 6 9 12l6 6"/>',
    circle: '<circle cx="12" cy="12" r="8"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  };
  const ic = (n, s) => `<svg class="hc-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${s ? ` style="width:${s}px;height:${s}px"` : ""}>${P[n] || ""}</svg>`;
  HC.ic = ic;

  /* ---------- 状态访问 ---------- */
  const S = () => HC.S;
  HC.mach = (id) => S().machines.find((m) => m.id === id);
  HC.space = (id) => S().spaces.find((s) => s.id === id);
  HC.aSpace = () => HC.space(S().active);
  HC.aTab = () => { const sp = HC.aSpace(); return sp && sp.tabs.find((t) => t.id === sp.activeTab); };
  HC.term = (addr) => S().terms[addr];
  HC.mLabel = (m) => (m && m.kind === "local" ? "本机" : m ? m.name : "?");
  HC.leaves = function leaves(n) { return n.t === "pane" ? [n] : [...leaves(n.a), ...leaves(n.b)]; };
  HC.locate = (paneId) => {
    for (const sp of S().spaces) for (const tb of sp.tabs) if (HC.leaves(tb.layout).some((l) => l.id === paneId)) return { sp, tb };
    return null;
  };
  HC.locateTerm = (addr) => { const t = HC.term(addr); return t && t.pane ? HC.locate(t.pane) : null; };
  HC.isConnected = (mId) => { const m = HC.mach(mId); return m && m.state === "connected" && S().net !== "cut:" + mId; };
  HC.children = (addr) => Object.values(S().terms).filter((t) => t.parent === addr);
  HC.descendants = (addr) => HC.children(addr).flatMap((c) => [c, ...HC.descendants(c.addr)]);
  HC.agents = () => Object.values(S().terms).filter((t) => HC.PROGRAMS[t.program].agent);
  HC.isAgent = (t) => HC.PROGRAMS[t.program].agent;
  HC.termSpace = (t) => {
    let cur = t, guard = 0;
    while (cur && guard++ < 9) { const loc = cur.pane && HC.locate(cur.pane); if (loc) return loc.sp; cur = cur.parent && HC.term(cur.parent); }
    return null;
  };
  HC.settledTerm = (t) => { const loc = t.pane && HC.locate(t.pane); return !!(loc && loc.tb.settled); };
  HC.duration = (ms) => { const m = Math.floor(ms / 60000); if (m < 1) return "<1分"; if (m < 60) return m + "分"; const h = Math.floor(m / 60); return h < 24 ? h + "时" : Math.floor(h / 24) + "天"; };
  HC.nid = (p) => p + (++S().fid);

  /* ---------- 布局树 ---------- */
  function removeLeaf(tab, paneId) {
    const rec = (n) => {
      if (n.t === "pane") return n.id === paneId ? null : n;
      const a = rec(n.a), b = rec(n.b);
      if (!a) return b;
      if (!b) return a;
      n.a = a; n.b = b;
      return n;
    };
    tab.layout = rec(tab.layout);
    if (tab.zoom === paneId) tab.zoom = null;
    if (tab.focus === paneId) tab.focus = tab.layout ? HC.leaves(tab.layout)[0].id : null;
  }
  function insertBeside(tab, targetId, leaf, zone) {
    const dir = zone === "left" || zone === "right" ? "row" : "col";
    const first = zone === "left" || zone === "up";
    const rec = (n) => {
      if (n.t === "pane") return n.id !== targetId ? n : { t: "split", dir, r: 0.5, a: first ? leaf : n, b: first ? n : leaf };
      n.a = rec(n.a); n.b = rec(n.b);
      return n;
    };
    tab.layout = rec(tab.layout);
  }
  function swapLeaves(tab, idA, idB) {
    const ls = HC.leaves(tab.layout);
    const a = ls.find((l) => l.id === idA), b = ls.find((l) => l.id === idB);
    if (!a || !b) return;
    [a.id, b.id] = [b.id, a.id];
    [a.term, b.term] = [b.term, a.term];
    HC.term(a.term).pane = a.id; HC.term(b.term).pane = b.id;
  }
  function newLeaf(addr) { const id = "p" + S().nextPane++; HC.term(addr).pane = id; return { t: "pane", id, term: addr }; }
  Object.assign(HC, { removeLeaf, insertBeside, swapLeaves, newLeaf });

  /* 在同一个 Tab 里移动 pane：zone 为 left/right/up/down 或 center（交换） */
  HC.movePane = (tab, srcId, targetId, zone) => {
    if (srcId === targetId) return;
    if (zone === "center") { swapLeaves(tab, srcId, targetId); return; }
    const src = HC.leaves(tab.layout).find((l) => l.id === srcId);
    const leaf = { t: "pane", id: src.id, term: src.term };
    removeLeaf(tab, srcId);
    insertBeside(tab, targetId, leaf, zone);
    tab.focus = srcId;
  };

  /* 新建一个终端（Shell 或 Agent） */
  HC.makeTerm = (machine, program, cwd, name, extra) => {
    const m = HC.mach(machine);
    const addr = HC.addr(machine);
    const pr = HC.PROGRAMS[program];
    const lines = program === "shell" ? [{ t: `${cwd} $ `, c: "dim" }] : [{ t: `$ ${pr.run.join(" ")}`, c: "cmd" }, { t: `${pr.name} 已在 ${HC.mLabel(m)}:${cwd} 启动`, c: "dim" }];
    const t = Object.assign({ addr, machine, program, name: name || (program === "shell" ? "shell" : pr.name), cwd, status: program === "shell" ? "idle" : "idle", parent: null, owner: "me", pinned: false, since: Date.now(), lines, buf: "", pane: null }, extra || {});
    S().terms[addr] = t;
    return t;
  };

  /* 在目标 Space 新开 Tab 或在指定 pane 旁分栏 */
  HC.openTerm = (sp, term, place, anchorPaneId) => {
    const leaf = newLeaf(term.addr);
    if (place === "tab" || !sp.tabs.length) {
      const tb = { id: "tb" + S().nextTab++, name: String(sp.tabs.length + 1), layout: leaf, zoom: null, settled: false, focus: leaf.id };
      sp.tabs.push(tb); sp.activeTab = tb.id;
    } else {
      const tb = sp.tabs.find((t) => t.id === sp.activeTab);
      const target = anchorPaneId || tb.focus || HC.leaves(tb.layout)[0].id;
      insertBeside(tb, target, leaf, place);
      tb.zoom = null; tb.focus = leaf.id;
    }
    S().active = sp.id;
    S().focusPane = leaf.id;
    return leaf;
  };

  HC.newSpace = (o) => {
    const sp = Object.assign({ id: "s" + S().nextSpace++, tabs: [], activeTab: null, hidden: false, ahead: 0, behind: 0, branch: null, linkedOf: null, color: ((S().nextSpace - 1) % 6) + 1 }, o);
    S().spaces.push(sp);
    return sp;
  };

  HC.focusPane = (paneId) => {
    const loc = HC.locate(paneId);
    if (!loc) return;
    const { sp, tb } = loc;
    S().view = "work";
    S().active = sp.id; sp.activeTab = tb.id; tb.settled = false; tb.focus = paneId; S().focusPane = paneId;
    S().peek = null;
  };

  /* ---------- 关闭影响范围 ---------- */
  const busy = (t) => t.status === "working" || t.status === "blocked" || HC.isAgent(t) || !!t.run || HC.children(t.addr).length > 0;
  /* terms: 要关闭的 pane 所对应的终端 */
  HC.affected = (terms) => {
    const kill = [], obs = [], seen = new Set();
    const add = (t) => { if (seen.has(t.addr)) return; seen.add(t.addr); if (t.owner === "other") obs.push(t); else kill.push(t); HC.children(t.addr).forEach(add); };
    terms.forEach(add);
    return { kill, obs, ctl: kill.filter((t) => t.run), direct: !kill.some(busy) && obs.length === 0 };
  };
  HC.termsOfTab = (tb) => HC.leaves(tb.layout).map((l) => HC.term(l.term));
  HC.termsOfSpace = (sp) => sp.tabs.flatMap(HC.termsOfTab);

  HC.killTerm = (addr) => {
    const t = HC.term(addr);
    if (!t) return;
    HC.children(addr).forEach((c) => HC.killTerm(c.addr));
    if (t.pane) { const loc = HC.locate(t.pane); if (loc) { removeLeaf(loc.tb, t.pane); HC.pruneTab(loc.sp, loc.tb); } }
    delete S().terms[addr];
    if (S().peek === addr) S().peek = null;
  };
  HC.pruneTab = (sp, tb) => {
    if (tb.layout) return;
    const i = sp.tabs.indexOf(tb);
    sp.tabs.splice(i, 1);
    if (sp.activeTab === tb.id) sp.activeTab = sp.tabs.length ? sp.tabs[Math.min(i, sp.tabs.length - 1)].id : null;
    if (!sp.tabs.length) HC.dropSpace(sp);
  };
  HC.dropSpace = (sp) => {
    S().spaces = S().spaces.filter((s) => s !== sp);
    S().spaces.filter((s) => s.linkedOf === sp.id).forEach((s) => (s.linkedOf = null));
    if (S().active === sp.id) { const next = S().spaces.find((s) => !s.hidden && s.machine === sp.machine) || S().spaces.find((s) => !s.hidden); S().active = next ? next.id : null; }
  };
  /* “收起视图”：观察者只关闭自己的 pane，进程继续在原机器上运行 */
  HC.hideView = (paneId) => {
    const loc = HC.locate(paneId);
    if (!loc) return;
    const t = HC.term(loc.tb.layout && HC.leaves(loc.tb.layout).find((l) => l.id === paneId).term);
    removeLeaf(loc.tb, paneId);
    if (t) { t.pane = null; t.detached = true; }
    HC.pruneTab(loc.sp, loc.tb);
  };

  /* ---------- 渲染与焦点保持 ---------- */
  HC.render = () => {
    const root = $("#hc");
    if (!root) return;
    const ae = document.activeElement;
    const key = ae && ae.dataset && ae.dataset.k;
    const sel = ae && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null;
    const scrolls = {};
    $$("[data-scroll]", root).forEach((e) => (scrolls[e.dataset.scroll] = e.scrollTop));
    root.innerHTML = HC.V.app();
    $$("[data-scroll]", root).forEach((e) => { if (scrolls[e.dataset.scroll] != null) e.scrollTop = scrolls[e.dataset.scroll]; });
    $$(".hc-term", root).forEach((e) => { if (!(e.dataset.scroll in scrolls)) e.scrollTop = e.scrollHeight; });
    if (key) {
      const el = root.querySelector(`[data-k="${CSS.escape(key)}"]`);
      if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* 类型不支持选区 */ } }
    }
    HC.renderDemo && HC.renderDemo();
  };
  HC.paintTerm = (addr) => {
    $$(`.hc-term[data-term="${CSS.escape(addr)}"]`).forEach((el) => {
      el.innerHTML = HC.V.termBody(HC.term(addr), el.closest(".hc-pane")?.dataset.focused === "true");
      el.scrollTop = el.scrollHeight;
    });
  };

  /* ---------- 动作分发 ---------- */
  HC.ACT = {};
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el || !el.closest("#hc")) return;
    const fn = HC.ACT[el.dataset.act];
    if (fn) { fn(el, e); }
  });
  document.addEventListener("contextmenu", (e) => {
    const el = e.target.closest("[data-ctx]");
    if (!el || !el.closest("#hc")) return;
    e.preventDefault();
    HC.contextMenu && HC.contextMenu(el, e);
  });
  document.addEventListener("dblclick", (e) => {
    const el = e.target.closest("[data-dbl]");
    if (el && el.closest("#hc")) HC.ACT[el.dataset.dbl] && HC.ACT[el.dataset.dbl](el, e);
  });
  document.addEventListener("keydown", (e) => {
    const el = e.target.closest && e.target.closest("[data-keyact]");
    if (el && (e.key === "Enter" || e.key === " ") && e.target === el) { e.preventDefault(); HC.ACT[el.dataset.keyact](el, e); }
  });
})();
