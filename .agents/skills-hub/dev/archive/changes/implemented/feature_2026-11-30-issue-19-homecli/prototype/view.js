/* 渲染：侧栏、Tab 栏、布局树、终端、辅助栏、设置页、首次准备页。输出 HTML 字符串，事件见 core.js 的 data-act。 */
(function () {
  const HC = window.HC;
  const { esc, ic } = HC;
  const V = (HC.V = {});
  const S = () => HC.S;
  const STATE_WORD = { connected: "已连接", needs_login: "需要登录", needs_update: "需要更新", offline: "离线" };
  HC.STATE_WORD = STATE_WORD;
  const KEEP_WORD = { ok: "可保活", cannot: "不能保活", unknown: "未知" };
  HC.KEEP_WORD = KEEP_WORD;
  const prog = (t) => HC.PROGRAMS[t.program];
  const tile = (t) => { const p = prog(t); return p.agent ? `<span class="hc-prog" style="background:${p.tone};color:${p.fg}" aria-hidden="true">${p.glyph}</span>` : `<span class="hc-prog" aria-hidden="true">${ic("terminal", 11)}</span>`; };
  const status = (s, compact) => (s === "working" ? `<span class="hc-st" data-s="working" role="img" aria-label="运行中">${ic("spinner", 12)}</span>` : s === "blocked" ? `<span class="hc-st ${compact ? "is-compact" : ""}" data-s="blocked" role="img" aria-label="需要处理">${compact ? "!" : "需要处理"}</span>` : `<span class="hc-st" data-s="${s}" role="img" aria-label="${s === "done" ? "已完成" : "空闲"}"></span>`);
  const termLabel = (t) => t.title || t.name;
  const tailOf = (sp) => {
    const parts = [];
    const b = sp.branch;
    if (b && b !== "main" && b !== "master" && b.toLowerCase() !== sp.name.toLowerCase() && !(sp.linkedOf && b.endsWith(sp.name))) parts.push(`<span>${esc(b)}</span>`);
    if (sp.ahead) parts.push(`<span class="hc-up" title="领先上游 ${sp.ahead} 个提交">↑${sp.ahead}</span>`);
    if (sp.behind) parts.push(`<span class="hc-down" title="落后上游 ${sp.behind} 个提交">↓${sp.behind}</span>`);
    return parts.join("");
  };
  const needsIn = (sp) => sp.tabs.some((tb) => !tb.settled && HC.termsOfTab(tb).some((t) => t.status === "blocked" || HC.descendants(t.addr).some((d) => d.status === "blocked")));

  /* ================= 侧栏 ================= */
  V.side = () => {
    const s = S();
    const col = s.collapsed;
    const brand = `<div class="hc-brand">
      <div class="hc-brand-name"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M3.5 4.2C3.5 2.9 4.4 2.5 5.4 3.3L8.7 5.7C10.8 5.1 13.2 5.1 15.3 5.7L18.6 3.3C19.6 2.5 20.5 2.9 20.5 4.2V10.1C22.2 12.2 22.5 15.4 20.8 17.8C19.1 20.2 15.9 21.4 12 21.4C8.1 21.4 4.9 20.2 3.2 17.8C1.5 15.4 1.8 12.2 3.5 10.1ZM9.2 12.6A1.3 1.3 0 1 0 6.6 12.6A1.3 1.3 0 1 0 9.2 12.6ZM17.4 12.6A1.3 1.3 0 1 0 14.8 12.6A1.3 1.3 0 1 0 17.4 12.6Z"/></svg>homecli</div>
      <button class="hc-ibtn hc-search" data-act="goto" data-k="b-search" aria-label="转到 Space、Tab 或 Agent" title="转到…（Ctrl+K）">${ic("search")}</button>
      <button class="hc-ibtn" data-act="toggle-sidebar" data-k="b-side" aria-label="${col ? "展开侧栏" : "收起侧栏"}" aria-pressed="${col}" title="${col ? "展开侧栏" : "收起侧栏"}">${ic("sidebar")}</button>
    </div>`;
    const head = `<div class="hc-sec-head"><span>Spaces</span><button class="hc-ibtn" data-act="new-space" data-k="b-newspace" aria-label="新建 Space" title="新建 Space（Ctrl+Shift+N）">${ic("plus", 14)}</button></div>`;
    const foot = `<div class="hc-foot" style="border-top:1px solid var(--line);padding:4px 8px 8px;display:grid;gap:0">
      <button class="hc-newthere" style="color:var(--muted);height:28px;${col ? "justify-content:center;padding:0" : ""}" data-act="settings" data-k="b-settings" title="设置">${ic("settings", 14)}${col ? "" : "设置"}</button>
      <button class="hc-newthere" style="height:28px;${col ? "justify-content:center;padding:0" : ""}" data-act="add-machine" data-k="b-addm" title="添加机器">${ic("plus", 14)}${col ? "" : "添加机器"}</button>
    </div>`;
    return `<aside class="hc-side" aria-label="Spaces 与 Agents">${brand}${head}<div class="hc-spaces" data-scroll="spaces" data-k="spaces">${V.spaces()}</div>${V.agents()}${foot}</aside>`;
  };

  V.spaces = () => {
    const s = S();
    const col = s.collapsed;
    return s.machines.map((m) => {
      const folded = !!s.folded[m.id];
      const ok = m.state === "connected";
      const mine = s.spaces.filter((sp) => sp.machine === m.id && !sp.hidden);
      const hidden = s.spaces.filter((sp) => sp.machine === m.id && sp.hidden);
      const lab = HC.mLabel(m);
      const stateTxt = !ok ? `<span class="hc-mstate">${STATE_WORD[m.state]}</span>` : "";
      if (col) {
        const cells = folded ? "" : mine.map((sp, i) => `<div class="hc-rail-cell"><button class="hc-rail-btn" data-act="select-space" data-id="${sp.id}" data-k="sp-${sp.id}" data-ctx="space" aria-current="${sp.id === s.active}" title="${esc(sp.name)}（${esc(lab)}）">${esc((sp.name[0] || "?").toUpperCase())}${needsIn(sp) ? '<i class="hc-need-dot"></i>' : ""}</button></div>`).join("");
        return `<div class="hc-rail-cell"><button class="hc-rail-btn" data-act="fold-machine" data-m="${m.id}" data-k="mh-${m.id}" data-ctx="machine" title="${esc(lab)} · ${STATE_WORD[m.state]}">${ic(m.kind === "local" ? "monitor" : "server", 14)}<i class="hc-badge-dot" data-on="${ok}"></i></button></div>${cells}`;
      }
      const head = `<div class="hc-mhead" data-act="fold-machine" data-m="${m.id}" data-ctx="machine"><button class="hc-mmain" data-act="fold-machine" data-m="${m.id}" data-k="mh-${m.id}" aria-expanded="${!folded}" aria-label="${esc(lab)}，${STATE_WORD[m.state]}">${ic(m.kind === "local" ? "monitor" : "server", 13)}<span class="hc-name">${esc(lab)}</span>${stateTxt}</button>
        ${m.keep === "cannot" && ok ? `<button class="hc-mwarn" data-act="keep-info" data-m="${m.id}" title="断开后 ${esc(m.name)} 上的 Agent 会停止。点击查看修复办法" aria-label="${esc(m.name)} 不能在断开后保活">${ic("alert", 13)}</button>` : ""}
        ${ok ? `<button class="hc-mplus" data-act="new-space-on" data-m="${m.id}" data-k="mp-${m.id}" aria-label="在${esc(lab)}上新建 Space" title="在${esc(lab)}上新建 Space">+</button>` : ""}
        <span class="hc-dot" data-on="${ok}" aria-hidden="true"></span>${ic(folded ? "chevr" : "chevd", 11)}
      </div>`;
      let guide = "";
      if (!folded && !ok) {
        if (m.state === "needs_login") guide = `<div class="hc-guide"><div>需要登录：在终端运行</div><code>hc machine login ${esc(m.name)}</code><div class="hc-guide-act"><button class="hu-btn is-sm" data-act="copy-login" data-m="${m.id}" data-k="gl-${m.id}">${HC.S.copied === "login-" + m.id ? "已复制" : "复制"}</button><button class="hu-btn is-sm" data-act="login-terminal" data-m="${m.id}" data-k="gt-${m.id}">在终端中登录</button></div></div>`;
        else if (m.state === "needs_update") guide = `<div class="hc-guide"><div>${esc(m.why)}</div><div class="hc-guide-act"><button class="hu-btn is-sm" data-act="update-machine" data-m="${m.id}" data-k="gu-${m.id}">更新 hc…</button></div></div>`;
        else guide = `<div class="hc-guide" data-tone="danger"><div>${esc(m.why || "连接断开")}</div><div class="hc-guide-act"><button class="hu-btn is-sm" data-act="retry-machine" data-m="${m.id}" data-k="gr-${m.id}">${m.retrying ? "重试中…" : "立即重试"}</button></div></div>`;
      }
      let body = "";
      if (!folded) {
        const rows = [];
        const draw = (sp, tree) => rows.push(V.spaceRow(sp, tree));
        mine.filter((sp) => !(sp.linkedOf && mine.some((o) => o.id === sp.linkedOf))).forEach((sp) => {
          draw(sp, false);
          mine.filter((k) => k.linkedOf === sp.id).forEach((k) => draw(k, true));
        });
        if (!rows.length) rows.push(`<button class="hc-newthere" data-act="new-space-on" data-m="${m.id}" data-k="nt-${m.id}" ${ok ? "" : 'aria-disabled="true"'}>${ic("plus", 12)}New space there</button>`.replace("New space there", "在这里新建 Space"));
        if (hidden.length) rows.push(`<button class="hc-hidden-row" data-act="toggle-hidden" data-m="${m.id}" data-k="hd-${m.id}" aria-expanded="${!!s.hiddenOpen[m.id]}">${ic(s.hiddenOpen[m.id] ? "chevd" : "chevr", 10)}已隐藏 ${hidden.length}</button>`);
        if (s.hiddenOpen[m.id]) hidden.forEach((sp) => rows.push(`<button class="hc-space is-tree" data-act="unhide-space" data-id="${sp.id}" data-k="uh-${sp.id}" title="点击恢复显示（进程一直在运行）"><span class="hc-sname" style="color:var(--muted)">${esc(sp.name)}</span><span class="hc-tail"><span>点击显示</span></span></button>`));
        body = rows.join("");
      }
      return head + guide + body;
    }).join("");
  };

  V.spaceRow = (sp, tree) => {
    const s = S();
    const cur = sp.id === s.active && s.view === "work";
    return `<button class="hc-space ${tree ? "is-tree" : ""}" draggable="true" data-act="select-space" data-id="${sp.id}" data-k="sp-${sp.id}" data-ctx="space" data-dbl="rename-space" aria-current="${cur}">
      ${tree ? `<span style="position:absolute;inset-inline-start:12px;color:var(--faint)">${ic("branch", 13)}</span>` : `<span class="hc-avatar" data-c="${sp.color}" aria-hidden="true">${esc([...sp.name][0].toUpperCase())}</span>`}
      <span class="hc-sname">${esc(sp.name)}</span>
      <span class="hc-tail">${tailOf(sp)}</span>
      ${needsIn(sp) ? '<span class="hc-need-dot" title="有 Agent 需要处理" role="img" aria-label="有 Agent 需要处理"></span>' : ""}
    </button>`;
  };

  /* ---------- Agents 区 ---------- */
  const RANK = { blocked: 4, done: 3, working: 2, idle: 1 };
  const SECTION = { 4: "需要处理", 3: "已完成", 2: "运行中", 1: "空闲" };
  const SECSTAT = { 4: "blocked", 3: "done", 2: "working" };
  V.agents = () => {
    const s = S();
    const col = s.collapsed;
    const all = HC.agents().filter((t) => !HC.settledTerm(t));
    // 子 Agent：挂在父项下；有 pane 的也显示在父项下，除非钉住
    const nested = new Set(all.filter((t) => t.parent && HC.term(t.parent) && !t.pinned).map((t) => t.addr));
    let tops = all.filter((t) => !nested.has(t.addr));
    const kidsOf = (a) => HC.children(a).filter((k) => HC.isAgent(k) || HC.children(k.addr).length || true);
    const tree = (a, lead) => kidsOf(a).flatMap((k, i, arr) => { const last = i === arr.length - 1; return [{ t: k, lines: [...lead, last ? "l" : "t"] }, ...tree(k.addr, [...lead, last ? "" : "v"])]; });
    const urgency = (t) => Math.max(RANK[t.status] || 0, ...tree(t.addr, []).map((x) => RANK[x.t.status === "done" ? "idle" : x.t.status] || 0));
    const byPri = s.agentSort === "priority";
    if (byPri) tops = [...tops].sort((a, b) => urgency(b) - urgency(a) || b.since - a.since);
    const pinned = tops.filter((t) => t.pinned), rest = tops.filter((t) => !t.pinned);
    const groups = pinned.length ? [{ id: "pinned", label: "已钉住", st: null, members: pinned }] : [];
    rest.forEach((t) => {
      const r = urgency(t) || 1;
      const id = byPri ? "sec-" + r : "sp-" + (HC.termSpace(t) || { id: "x" }).id;
      let g = groups.find((x) => x.id === id);
      if (!g) groups.push((g = { id, label: byPri ? SECTION[r] : (HC.termSpace(t) || { name: "未分组" }).name, st: byPri ? SECSTAT[r] : null, members: [] }));
      g.members.push(t);
    });
    const focused = HC.term((HC.aTab() && HC.aTab().focus && HC.aTab().layout && (HC.leaves(HC.aTab().layout).find((l) => l.id === HC.aTab().focus) || {}).term) || "");
    const row = (t, idx) => {
      const subs = tree(t.addr, []);
      const folded = s.foldedAgents[t.addr];
      const full = byPri || t.pinned;
      const sp = HC.termSpace(t);
      const mach = t.machine !== "local" ? t.machine : "";
      const name = full ? (sp ? sp.name : "") || termLabel(t) : termLabel(t);
      const detail = full ? termLabel(t) : "";
      const cur = focused && focused.addr === t.addr;
      const pinb = `<button class="hc-ag-pin" data-act="pin" data-a="${esc(t.addr)}" data-k="pin-${esc(t.addr)}" aria-label="${t.pinned ? "取消钉住" : "钉住到顶部"}" title="${t.pinned ? "取消钉住" : "钉住到顶部"}">${ic(t.pinned ? "pinoff" : "pin", 13)}</button>`;
      const fold = subs.length ? `<button class="hc-fold" data-act="fold-agent" data-a="${esc(t.addr)}" data-k="fa-${esc(t.addr)}" aria-expanded="${!folded}" aria-label="${folded ? "展开" : "折叠"}子 Agent">${ic(folded ? "chevr" : "chevd", 11)}${folded ? subs.length : ""}</button>` : "";
      let h = `<div class="hc-ag ${t.status === "idle" && !cur ? "is-idle" : ""}" data-act="open-agent" data-a="${esc(t.addr)}" data-ctx="agent" aria-current="${!!cur}"><button class="hc-ag-main" data-act="open-agent" data-a="${esc(t.addr)}" data-k="ag-${esc(t.addr)}" aria-label="${esc(termLabel(t))}，${esc(t.addr)}">${tile(t)}<span class="hc-ag-name">${esc(name)}${detail ? `<small>· ${esc(detail)}</small>` : ""}</span>${mach ? `<span class="hc-ag-mach">${esc(mach)}</span>` : ""}</button>${fold}${pinb}<span class="hc-ag-since">${HC.duration(Date.now() - t.since)}</span>${status(t.status, byPri && !t.pinned)}</div>`;
      if (!folded) subs.forEach((x) => {
        const k = x.t;
        h += `<div class="hc-ag is-sub" data-act="open-agent" data-a="${esc(k.addr)}" data-ctx="agent" aria-current="${!!(focused && focused.addr === k.addr)}"><span class="hc-lines" aria-hidden="true">${x.lines.map((l) => `<i data-k="${l}"></i>`).join("")}</span><button class="hc-ag-main" data-act="open-agent" data-a="${esc(k.addr)}" data-k="ag-${esc(k.addr)}" aria-label="${esc(termLabel(k))}，${esc(k.addr)}，子 Agent">${tile(k)}<span class="hc-ag-name">${esc(termLabel(k))}</span></button>${status(k.status === "done" ? "idle" : k.status, true)}</div>`;
      });
      return h;
    };
    if (col) return `<div class="hc-agents" style="border-top:1px solid var(--line)"><div class="hc-agents-list" style="padding:6px 0;display:grid;justify-items:center;gap:2px">${tops.map((t, i) => `<button class="hc-rail-btn" data-act="open-agent" data-a="${esc(t.addr)}" data-k="ag-${esc(t.addr)}" title="${esc(termLabel(t))}">${i + 1}${t.status === "blocked" ? '<i class="hc-need-dot"></i>' : ""}</button>`).join("")}</div></div>`;
    const list = !tops.length ? `<div class="hc-agents-empty">还没有 Agent 汇报状态。Agent 启动后会出现在这里；在 tmux 里运行的 Agent 可能不会出现。</div>` :
      groups.map((g) => {
        const open = !s.foldedAgents[g.id];
        return `<button class="hc-ag-group" data-s="${g.st || ""}" data-act="fold-agent" data-a="${g.id}" data-k="fg-${g.id}" aria-expanded="${open}"><span>${esc(g.label)}</span>${byPri || !open ? `<span style="color:var(--faint)">${g.members.length}</span>` : ""}<span class="hc-grow"></span>${open ? "" : ic("chevr", 11)}</button>${open ? g.members.map(row).join("") : ""}`;
      }).join("");
    return `<section class="hc-agents" aria-label="Agents"><div class="hc-agents-head"><span>Agents</span><button class="hc-ibtn" data-act="agents-menu" data-k="b-agmenu" aria-haspopup="menu" aria-label="排序与会话历史" title="排序与会话历史">${ic("clock", 14)}</button></div><div class="hc-agents-list" data-scroll="agents" data-k="agents">${list}</div></section>`;
  };

  /* ================= 主区 ================= */
  V.main = () => {
    const s = S();
    if (s.view === "settings") return V.settingsView();
    return V.tabbar() + `<div class="hc-body">${V.work()}${V.panel()}</div>`;
  };

  V.tabbar = () => {
    const s = S();
    const sp = HC.aSpace();
    const tabs = sp ? sp.tabs.filter((t) => !t.settled) : [];
    const settled = sp ? sp.tabs.filter((t) => t.settled) : [];
    const items = tabs.map((tb) => {
      const sel = tb.id === sp.activeTab;
      const agg = HC.termsOfTab(tb).reduce((m, t) => (RANK[t.status] > (RANK[m] || 0) ? t.status : m), null);
      const lead = HC.termsOfTab(tb).find((t) => HC.isAgent(t)) || HC.termsOfTab(tb)[0];
      const label = tb.named ? tb.name : lead && HC.isAgent(lead) ? termLabel(lead) : tb.name === "1" || /^\d+$/.test(tb.name) ? (lead ? prog(lead).name : "Shell") : tb.name;
      return `<div class="hc-tab" data-sel="${sel}" draggable="true" data-id="${tb.id}" data-ctx="tab" data-dbl="rename-tab"><button class="hc-tabmain" role="tab" tabindex="${sel ? 0 : -1}" aria-selected="${sel}" data-act="select-tab" data-id="${tb.id}" data-k="tab-${tb.id}">${lead ? tile(lead) : ""}<span class="hc-tname">${esc(label)}${tb.zoom ? " ⤢" : ""}</span>${agg === "working" ? `<span class="hc-st" data-s="working">${ic("spinner", 12)}</span>` : agg === "blocked" || agg === "done" ? `<i class="hc-tdot" data-s="${agg}"></i>` : ""}</button>${sel ? `<button class="hc-tclose" data-act="close-tab" data-id="${tb.id}" data-k="tc-${tb.id}" aria-label="关闭 Tab ${esc(label)}">${ic("x", 11)}</button>` : ""}</div>`;
    }).join("");
    const has = !!sp;
    return `<div class="hc-tabbar"><div class="hc-tabs" role="tablist" aria-label="Tab" data-k="tabs">${items}</div>
      ${settled.length ? `<button class="hc-settled" data-act="settled-menu" data-k="b-settled" aria-haspopup="menu" title="已收起的 Tab（仍在运行）">已收起 ${settled.length}</button>` : ""}
      <button class="hc-tbtn" data-act="new-menu" data-k="b-newtab" aria-haspopup="menu" aria-label="新建" title="新建 Shell / Agent / Space" ${has ? "" : "disabled"}>+</button>
      <button class="hc-panelbtn" data-act="panel" data-p="files" data-k="b-files" aria-pressed="${s.panel === "files"}" ${has ? "" : "disabled"}>${ic("file", 14)}Files</button>
      <button class="hc-panelbtn" data-act="panel" data-p="changes" data-k="b-changes" aria-pressed="${s.panel === "changes"}" ${has ? "" : "disabled"}>${ic("branch", 14)}Changes</button></div>`;
  };

  V.work = () => {
    const s = S();
    const sp = HC.aSpace();
    const tb = HC.aTab();
    if (!sp || !tb) return `<div class="hc-work"><div class="hc-empty"><div>没有打开的 Space。新建一个（<kbd>Ctrl+Shift+N</kbd>）。</div></div></div>`;
    if (tb.settled) return `<div class="hc-work"><div class="hc-empty"><div>这个 Space 的 Tab 都已收起，进程仍在运行。<button class="hu-btn is-sm" data-act="unsettle-all" data-k="unsettle">全部恢复</button></div></div></div>`;
    const node = tb.zoom ? HC.leaves(tb.layout).find((l) => l.id === tb.zoom) || tb.layout : tb.layout;
    return `<div class="hc-work"><div class="hc-layout" data-k="layout" data-tab="${tb.id}">${V.node(node, tb, [], 1)}</div>${V.peek()}</div>`;
  };

  V.node = (n, tb, path, g) => {
    const style = `style="--g:${g == null ? 1 : g}"`;
    if (n.t === "pane") return `<div class="hc-node" ${style}>${V.pane(n, tb)}</div>`;
    const key = path.join("");
    return `<div class="hc-node" ${style}><div class="hc-split" data-dir="${n.dir}" data-path="${key}">${V.node(n.a, tb, [...path, "a"], n.r)}<div class="hc-divider" role="separator" tabindex="0" aria-orientation="${n.dir === "row" ? "vertical" : "horizontal"}" aria-label="调整分栏比例" aria-valuenow="${Math.round(n.r * 100)}" aria-valuemin="15" aria-valuemax="85" data-k="dv-${key || "r"}" data-path="${key}"></div>${V.node(n.b, tb, [...path, "b"], 1 - n.r)}</div></div>`;
  };

  V.pane = (leaf, tb, opts) => {
    const t = HC.term(leaf.term);
    const focused = tb && tb.focus === leaf.id;
    const stale = HC.mach(t.machine).state !== "connected";
    const p = prog(t);
    const inPeek = opts && opts.peek;
    const cwd = t.cwd.replace(/^\/home\/(wta|ops|pi|ci|admin)/, "~");
    return `<section class="hc-pane" data-pane="${leaf.id}" data-focused="${!!focused}" aria-label="${esc(termLabel(t))}（${esc(t.addr)}）">
      <header class="hc-phead" data-pane-head="${leaf.id}" data-ctx="pane" data-pane-id="${leaf.id}">
        ${tile(t)}<span class="hc-pname">${esc(t.pinTitle || (HC.isAgent(t) ? termLabel(t) : t.name))}</span>
        <span class="hc-pcwd">${esc(t.machine !== "local" ? t.addr.split("/")[0] + ":" : "")}${esc(cwd)} · ${esc(t.addr)}</span>
        ${t.owner === "other" ? '<span class="hc-pobs" title="另一个客户端持有输入与尺寸控制，这里只能观察">观察</span>' : t.run ? `<span class="hc-pctl" title="受控于 Task ${esc(t.run.task)} · attempt ${t.run.attempt}">Task ${esc(t.run.task)}</span>` : ""}
        ${status(t.status, false)}
        <span class="hc-pbtns">
          <button class="hc-pbtn" data-act="split" data-pane="${leaf.id}" data-dir="right" data-k="ps-r-${leaf.id}" aria-label="向右分栏" title="向右分栏">${ic("splitr")}</button>
          <button class="hc-pbtn" data-act="split" data-pane="${leaf.id}" data-dir="down" data-k="ps-d-${leaf.id}" aria-label="向下分栏" title="向下分栏">${ic("splitd")}</button>
          <button class="hc-pbtn" data-act="zoom" data-pane="${leaf.id}" data-k="pz-${leaf.id}" aria-label="${tb && tb.zoom ? "取消最大化" : "最大化"}" title="${tb && tb.zoom ? "取消最大化" : "最大化"}">${ic(tb && tb.zoom ? "unzoom" : "zoom")}</button>
          <button class="hc-pbtn" data-act="pane-menu" data-pane="${leaf.id}" data-k="pm-${leaf.id}" aria-haspopup="menu" aria-label="更多操作" title="更多操作">${ic("more")}</button>
          <button class="hc-pbtn" data-act="close-pane" data-pane="${leaf.id}" data-k="px-${leaf.id}" aria-label="关闭 pane" title="关闭 pane">${ic("x")}</button>
        </span>
      </header>
      <div class="hc-term" tabindex="0" role="log" aria-label="${esc(t.addr)} 终端输出" data-k="term-${leaf.id}" data-term="${esc(t.addr)}" data-pane-body="${leaf.id}" data-masked="${!!(t.script && t.script.mask)}">${V.termBody(t, focused)}</div>
      ${stale ? `<div class="hc-stale"><strong>${esc(HC.mLabel(HC.mach(t.machine)))} ${STATE_WORD[HC.mach(t.machine).state]} · 待核对</strong><p>布局已保留。重新连接后会按原身份对账，输入和启动意图不会自动重放。</p><button class="hu-btn is-sm" data-act="retry-machine" data-m="${t.machine}" data-k="st-${leaf.id}">重新连接</button></div>` : ""}
    </section>`;
  };

  V.termBody = (t, focused) => {
    const lines = t.lines.map((l) => `<div class="l-${l.c || ""}">${esc(l.t) || "&nbsp;"}</div>`).join("");
    const live = !HC.mach(t.machine) || HC.mach(t.machine).state === "connected";
    const typable = live && t.owner !== "other";
    const prompt = t.script ? "" : HC.isAgent(t) ? "› " : "$ ";
    const shown = t.script && t.script.mask ? "•".repeat(t.buf.length) : t.buf;
    return lines + (typable && (focused || t.buf) ? `<div class="hc-input"><span class="l-dim">${esc(prompt)}</span><span class="hc-typed">${esc(shown)}</span></div>` : "");
  };

  /* Peek：未入正式分栏的终端，叠在当前 Tab 上预览 */
  V.peek = () => {
    const s = S();
    if (!s.peek) return "";
    const t = HC.term(s.peek);
    if (!t) return "";
    const parent = t.parent && HC.term(t.parent);
    const sp = HC.keepSpaceFor(t);
    const home = !!t.pane;
    const word = { working: "运行中", blocked: "需要处理", done: "已完成", idle: "空闲" }[t.status];
    return `<div class="hc-peek" role="region" aria-label="临时预览 ${esc(t.addr)}"><div class="hc-peek-bar">${tile(t)}<b>${esc(termLabel(t))}</b><span class="hc-faint">${esc(t.addr)}</span>${status(t.status, false).replace("需要处理", word)}${parent ? `<span class="hc-faint">来自 ${esc(termLabel(parent))}</span>` : ""}<span class="hc-grow"></span>
      <button class="hc-textbtn" data-act="peek-keep" data-a="${esc(t.addr)}" data-k="pk-keep" aria-haspopup="menu" ${sp || home ? "" : 'disabled title="目标机上没有可放置的 Space"'}>${home ? "↗ 前往" : "↗ keep 到分栏"}</button>
      <button class="hc-textbtn" data-act="peek-close" data-k="pk-close" aria-label="关闭预览">✕</button></div>
      <div style="flex:1;min-height:0;display:flex">${V.pane({ id: "peek-" + t.addr, term: t.addr }, null, { peek: true })}</div></div>`;
  };

  /* ================= 辅助栏 ================= */
  V.panel = () => {
    const s = S();
    if (!s.panel || !HC.aSpace()) return "";
    const sp = HC.aSpace();
    const m = HC.mach(sp.machine);
    const where = `<div class="hc-panel-where">${ic(m.kind === "local" ? "monitor" : "server", 12)}<span>${esc(HC.mLabel(m))}:${esc(sp.folder)}</span></div>`;
    const close = `<button class="hc-ibtn" data-act="panel-close" data-k="pn-close" aria-label="关闭辅助栏">${ic("x", 14)}</button>`;
    if (s.panel === "files") return `<aside class="hc-panel" aria-label="Files"><div class="hc-panel-head">${s.files.sel ? `<button class="hc-ibtn" data-act="files-back" data-k="pn-back" aria-label="返回文件树">${ic("back", 14)}</button>` : ""}<span class="hc-grow">Files</span>${close}</div>${where}${V.files(sp, m)}</aside>`;
    if (s.panel === "changes") return `<aside class="hc-panel" aria-label="Changes"><div class="hc-panel-head"><span class="hc-grow">Changes</span><span class="hu-badge">${(s.changes[sp.id] || []).length} 个文件</span>${close}</div>${where}${V.changes(sp, m)}</aside>`;
    return `<aside class="hc-panel" aria-label="会话历史"><div class="hc-panel-head"><span class="hc-grow">会话历史</span>${close}</div>${V.history()}</aside>`;
  };

  V.files = (sp, m) => {
    const s = S();
    if (m.state !== "connected") return `<div class="hc-panel-body"><div class="hc-panel-note">${esc(HC.mLabel(m))} ${STATE_WORD[m.state]}，无法读取文件。恢复连接后重试。</div></div>`;
    const tree = HC.FILES[m.id + ":" + sp.folder];
    if (!tree) return `<div class="hc-panel-body"><div class="hc-panel-note">此目录在 ${esc(HC.mLabel(m))} 上没有可列出的内容。</div></div>`;
    if (s.files.sel && s.files.sel.sid === sp.id) {
      const f = s.files.sel;
      let body;
      if (f.kind === "bin") body = `<div class="hc-panel-note">二进制文件 · 不提供文本预览（${(f.size / 1024).toFixed(0)} KB）。</div>`;
      else if (f.kind === "big") body = `<div class="hc-panel-note">文件过大（${(f.size / 1048576).toFixed(1)} MB）。只读取最后 64 KB 预览，不整文件传输。</div><pre class="hc-fpre">${esc(HC.fileText(m.id, f.path).split("\n").slice(0, 12).join("\n"))}\n…</pre>`;
      else body = `<pre class="hc-fpre">${esc(HC.fileText(m.id, f.path))}</pre>`;
      return `<div class="hc-panel-body">${body}</div>`;
    }
    const rows = [];
    const walk = (list, base, depth) => list.forEach((n) => {
      const path = base + "/" + n.name;
      const open = !!s.files.open[sp.id + path];
      rows.push(`<button class="hc-frow" style="padding-inline-start:${6 + depth * 14}px" data-act="${n.dir ? "file-dir" : "file-open"}" data-path="${esc(path)}" data-size="${n.size || 0}" data-kind="${n.kind || ""}" data-k="fr-${esc(path)}" ${n.dir ? `aria-expanded="${open}"` : ""}>${n.dir ? ic(open ? "chevd" : "chevr", 11) : '<span style="width:11px"></span>'}${ic(n.dir ? "folder" : "file", 13)}<span>${esc(n.name)}</span>${n.dir ? "" : `<span class="hc-fsize">${n.size > 1048576 ? (n.size / 1048576).toFixed(1) + " MB" : (n.size / 1024).toFixed(1) + " KB"}</span>`}</button>`);
      if (n.dir && open) walk(n.children, path, depth + 1);
    });
    walk(tree, "", 0);
    return `<div class="hc-panel-body" data-scroll="files"><div class="hc-ftree">${rows.join("")}</div><div class="hc-panel-note">每个目录最多列出 500 项，合计 5000 项；文本预览有长度上限。</div></div>`;
  };

  V.changes = (sp, m) => {
    const s = S();
    if (m.state !== "connected") return `<div class="hc-panel-body"><div class="hc-panel-note">${esc(HC.mLabel(m))} ${STATE_WORD[m.state]}，无法读取 Git 状态。</div></div>`;
    const files = s.changes[sp.id] || [];
    if (!sp.branch) return `<div class="hc-panel-body"><div class="hc-panel-note">此目录不是 Git 仓库。</div></div>`;
    const sel = files.find((f) => f.path === s.changeSel);
    const add = files.reduce((n, f) => n + f.add, 0), del = files.reduce((n, f) => n + f.del, 0);
    const list = files.length ? files.map((f) => `<button class="hc-chg" data-act="change-pick" data-path="${esc(f.path)}" data-k="cg-${esc(f.path)}" aria-selected="${f.path === s.changeSel}"><span class="hc-cs" data-s="${f.st}">${f.st}</span><span class="hc-cpath" title="${esc(f.path)}"><span style="color:var(--faint)">${esc(f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/") + 1) : "")}</span>${esc(f.path.split("/").pop())}</span>${f.add ? `<span class="hc-up">+${f.add}</span>` : ""}${f.del ? `<span class="hc-down">−${f.del}</span>` : ""}</button>`).join("") : `<div class="hc-panel-note">没有未提交的变更</div>`;
    const diff = sel ? sel.diff.map((l) => `<div class="${l[0] === "+" ? "d-add" : l[0] === "-" ? "d-del" : l[0] === "@" ? "d-hunk" : ""}">${esc(l)}</div>`).join("") : files.length ? '<div class="hc-panel-note">选择一个文件查看变更</div>' : "";
    return `<div class="hc-panel-body" style="display:flex;flex-direction:column"><div style="padding:6px;flex:none;max-height:40%;overflow:auto" data-scroll="chlist">${list}</div><div class="hc-diff" style="flex:1;min-height:60px">${diff}</div></div>
      <div class="hc-panel-note" style="border-top:1px solid var(--line);padding:6px 14px;display:flex;gap:8px"><span>分支 ${esc(sp.branch)}</span><span class="hc-up">+${add}</span><span class="hc-down">−${del}</span></div>
      <div class="hc-commit"><input class="hu-input" data-k="commit-msg" placeholder="提交说明" aria-label="提交说明" value="${esc(s.commitMsg)}" ${files.length ? "" : "disabled"}><button class="hu-btn is-primary" data-act="commit" data-k="commit-btn" ${files.length && s.commitMsg.trim() ? "" : "disabled"}>提交…</button></div>`;
  };

  V.history = () => {
    const s = S();
    const h = s.history;
    const sp = HC.aSpace();
    const q = h.q.trim().toLowerCase();
    const list = HC.HISTORY.filter((x) => (!h.providers.length || h.providers.includes(x.provider)) && (!q || (x.title + x.id + x.cwd).toLowerCase().includes(q)));
    const sel = HC.HISTORY.find((x) => x.id + "@" + x.machine === h.sel);
    const items = list.map((x) => {
      const m = HC.mach(x.machine);
      return `<button class="hc-hsess" data-act="hist-pick" data-key="${esc(x.id + "@" + x.machine)}" data-k="hs-${esc(x.id + x.machine)}" aria-selected="${x.id + "@" + x.machine === h.sel}"><span class="hc-h1">${tile({ program: x.provider })}<span class="hu-ellip" style="flex:1">${esc(x.title)}</span><span class="hu-badge" data-tone="${x.state === "exact" ? "success" : x.state === "partial" ? "warning" : "danger"}">${{ exact: "完整", partial: "部分", missing: "缺源" }[x.state]}</span></span><span class="hc-h2"><span>${esc(HC.mLabel(m))}</span><span>${esc(x.id)}</span><span>${esc(x.cwd)}</span><span>${esc(x.at)}</span></span></button>`;
    }).join("") || `<div class="hc-panel-note">没有匹配的会话</div>`;
    const chips = ["claude", "codex", "pi"].map((p) => `<button class="hu-btn is-sm" data-act="hist-prov" data-p="${p}" data-k="hp-${p}" aria-pressed="${h.providers.includes(p)}">${HC.PROGRAMS[p].name}</button>`).join("");
    const detail = sel ? `<div class="hc-hdetail"><strong style="font-size:12.5px">${esc(sel.title)}</strong><div class="hc-term" style="max-height:140px;border:1px solid var(--line);border-radius:8px">${sel.tail.length ? sel.tail.map((l) => `<div>${esc(l)}</div>`).join("") : '<div class="l-dim">没有可读取的原生记录。来源被撤销或不在授权范围内。</div>'}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="hu-btn is-primary is-sm" data-act="hist-resume" data-key="${esc(sel.id + "@" + sel.machine)}" data-k="hr-resume" ${sel.state === "missing" || HC.mach(sel.machine).state !== "connected" ? "disabled" : ""}>在原目录恢复</button><button class="hu-btn is-sm" data-act="hist-branch" data-key="${esc(sel.id + "@" + sel.machine)}" data-k="hr-branch" ${sel.state === "missing" || HC.mach(sel.machine).state !== "connected" ? "disabled" : ""}>分支为新会话</button></div>
      <span class="hc-note">${HC.mach(sel.machine).state !== "connected" ? `${esc(HC.mLabel(HC.mach(sel.machine)))}${STATE_WORD[HC.mach(sel.machine).state]}：无法恢复。` : "恢复在该会话原来的目录与机器上重新打开，不会在本机补跑。"}</span></div>` : "";
    return `<div class="hc-htools"><input class="hu-input" data-k="hist-q" placeholder="搜索会话" aria-label="搜索会话" value="${esc(h.q)}">${chips}</div><div class="hc-panel-body" data-scroll="hist">${items}</div>${detail}<div class="hc-panel-note" style="border-top:1px solid var(--line)">历史来自各 CLI 自己保存的会话记录，只读扫描；同一个原生会话 ID 在不同机器上互不相干。</div>`;
  };

  /* ================= 状态栏 ================= */
  V.status = () => {
    const s = S();
    const sp = HC.aSpace();
    const m = sp ? HC.mach(sp.machine) : HC.mach("local");
    const list = HC.agents();
    const needs = list.filter((t) => t.status === "blocked").length;
    return `<footer class="hc-status"><span>${ic(m.kind === "local" ? "monitor" : "server", 13)}${esc(HC.mLabel(m))}</span>${sp && sp.branch ? `<span>${ic("branch", 13)}${esc(sp.branch)}</span>` : ""}<span><i class="hc-dot"></i>${list.length} 个 agent${needs ? `<span class="hc-need">· ${needs} 个需要处理</span>` : ""}</span>${s.net === "offline" ? '<span class="hc-need">离线：使用已安装的 hc，远程机器暂不可达</span>' : ""}<span class="hc-grow"></span><button data-act="palette" data-k="b-palette" aria-label="命令面板">Ctrl+Shift+P  命令</button></footer>`;
  };

  V.app = () => {
    const s = S();
    if (s.phase === "gate") return V.gate();
    return `<div class="hc-app" data-collapsed="${s.collapsed}">${V.side()}<main class="hc-main">${V.main()}</main>${V.status()}</div>`;
  };

  /* ================= 设置 ================= */
  V.settingsView = () => {
    const s = S();
    const nav = ["machines:机器", "runtime:运行时 hc"].map((x) => { const [id, l] = x.split(":"); return `<button data-act="settings-section" data-sec="${id}" data-k="sn-${id}" aria-current="${s.settingsSection === id ? "page" : "false"}">${ic(id === "machines" ? "server" : "terminal", 14)}${l}</button>`; }).join("");
    let body;
    if (s.settingsSection === "machines") {
      const cols = "minmax(120px,1.1fr) minmax(130px,1.4fr) 92px 112px 84px 92px 164px";
      const rows = s.machines.map((m) => `<div class="hu-row" role="row" style="--cols:${cols}">
        <div class="hu-cell" style="font-weight:500">${ic(m.kind === "local" ? "monitor" : "server", 13)} ${esc(HC.mLabel(m))}${m.via ? ' <span class="hu-badge">--via</span>' : ""}${m.temp ? ' <span class="hu-badge">--temp</span>' : ""}</div>
        <div class="hu-cell hu-mono" title="${esc(m.target)}">${esc(m.kind === "local" ? "（此设备）" : m.target)}</div>
        <div class="hu-cell"><span class="hu-badge" data-tone="${m.state === "connected" ? "success" : m.state === "offline" ? "danger" : "warning"}">${STATE_WORD[m.state]}</span></div>
        <div class="hu-cell hu-muted">${esc(m.os)}</div><div class="hu-cell hu-muted">hc ${esc(m.hc)}</div>
        <div class="hu-cell"><span class="hu-badge" data-tone="${m.keep === "ok" ? "success" : m.keep === "cannot" ? "warning" : ""}">${KEEP_WORD[m.keep]}</span></div>
        <div class="hu-cell is-end" style="overflow:visible">${m.kind === "local" ? "" : `<button class="hu-btn is-sm is-ghost" data-act="machine-menu" data-m="${m.id}" data-k="mm-${m.id}" aria-haspopup="menu" aria-label="${esc(m.name)} 的操作">操作 ${ic("chevd", 11)}</button>`}</div></div>`).join("");
      body = `<h2>机器</h2><p>远程机器就是 HC machine，来自 <code class="hc-code">hc machine ls</code>，与 SSH 插件的主机目录无关。登录恢复、更新、重命名、移除都调用官方命令，执行前会说明目标机上会发生什么。</p>
        <div class="hu-table-wrap"><div class="hu-table" data-density="compact" role="table" style="min-width:860px"><div class="hu-thead" role="row" style="--cols:${cols}"><div>名称</div><div>目标</div><div>状态</div><div>系统</div><div>hc</div><div>保活</div><div></div></div>${rows}</div></div>
        <div><button class="hu-btn is-primary" data-act="add-machine" data-k="set-add">${ic("plus", 14)}添加机器</button></div>`;
    } else {
      const h = s.hc;
      body = `<h2>运行时 hc</h2><p>homecli 使用宿主上已安装的官方 hc；缺失时由官方用户级安装器安装。安装包不再携带 hc。</p>
        <dl class="hc-kv"><dt>可执行文件</dt><dd><code>${esc(h.source)}</code></dd><dt>可执行文件版本</dt><dd>hc ${esc(h.version)}</dd><dt>运行中服务版本</dt><dd>hc ${esc(h.daemon)}${h.daemon !== h.version ? ' <span class="hu-badge" data-tone="warning">与可执行文件不同</span>' : ""}</dd><dt>协议代次</dt><dd>generation ${h.gen}（Huhu 支持 generation 1）</dd><dt>安装来源</dt><dd>${esc(h.manager || "官方安装器（用户级）")}</dd><dt>Core</dt><dd>受管 · 本 Vault 专用 session</dd></dl>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="hu-btn" data-act="runtime-update" data-k="rt-update">检查更新…</button><button class="hu-btn" data-act="runtime-reconnect" data-k="rt-reconnect">仅重连本次会话</button></div>`;
    }
    return `<div class="hc-tabbar"><button class="hc-panelbtn" data-act="settings-back" data-k="set-back">${ic("back", 14)}返回工作台</button><span class="hc-grow" style="flex:1"></span><strong style="font-size:13px;padding-inline:8px">设置</strong></div><div class="hc-settings"><nav class="hc-set-nav" aria-label="设置分区">${nav}</nav><div class="hc-set-body">${body}</div></div>`;
  };

  /* ================= 首次准备 ================= */
  V.gate = () => {
    const s = S();
    const h = s.hc;
    const steps = [["检查宿主", 0], ["下载官方安装器", 1], ["安装到用户目录", 2], ["握手并核对版本", 3]];
    const failing = h.state === "failed" || h.state === "cancelled";
    const li = steps.map(([l, i]) => { const st = h.state === "installing" || failing ? (i < h.step ? "done" : i === h.step ? (failing ? (h.state === "cancelled" ? "idle" : "fail") : "doing") : "idle") : h.state === "ready" ? "done" : "idle"; return `<li data-s="${st}">${st === "done" ? ic("ccheck") : st === "doing" ? `<span class="hu-spin" style="display:inline-grid">${ic("spinner")}</span>` : st === "fail" ? ic("cx") : ic("circle")}${l}</li>`; }).join("");
    let title = "准备 hc", lead = "homecli 通过官方 hc 管理本机与远程机器上的终端和 Agent。首次进入需要在这台设备上安装 hc；已装且兼容的版本不会再次安装。";
    let acts = `<button class="hu-btn is-primary" data-act="gate-install" data-k="g-install">安装 hc</button>`;
    let extra = "";
    if (h.state === "installing") { acts = `<button class="hu-btn" data-act="gate-cancel" data-k="g-cancel" autofocus>取消</button>`; lead = "正在安装 hc 0.1.22（generation 1）。同一宿主用户只有一个安装进程在写入。"; }
    if (h.state === "cancelled") { title = "安装已取消"; lead = "已下载的文件保留在安装器缓存里，重试会从实际状态继续。"; acts = `<button class="hu-btn is-primary" data-act="gate-install" data-k="g-install">重试</button>`; }
    if (h.state === "failed") {
      title = "安装失败";
      const why = { net: "网络不可用：无法访问官方发布地址。可联网后重试，或手动安装 hc 后重新进入。", perm: "权限不足：无法写入 ~/.local/bin。请检查目录权限；不会使用 sudo。", lock: "另一个 Huhu 窗口（PID 4121，3 分钟前）正在安装。等它结束后重试，或确认它已中断。", managed: "检测到 hc 由 Homebrew 管理（/opt/homebrew/bin/hc，版本过旧）。请在终端运行 brew upgrade hc，由包管理器负责更新。" }[h.fail] || "未知错误";
      lead = why;
      acts = h.fail === "managed" ? `<button class="hu-btn is-primary" data-act="gate-install" data-k="g-install">我已更新，重新检测</button>` : `<button class="hu-btn is-primary" data-act="gate-install" data-k="g-install">重试</button>`;
      extra = `<details class="hu-form-advanced"><summary>详细日志</summary><pre class="hc-log">${esc(h.log.join("\n"))}</pre></details>`;
    }
    const intent = s.install.intent ? `<div class="hc-intent">${ic("download", 14)}安装完成后会继续：${esc(s.install.intent.label)}（只执行一次）</div>` : `<div class="hc-intent">${ic("download", 14)}安装完成后会继续：打开 homecli 工作台</div>`;
    return `<div class="hc-gate" role="region" aria-label="首次准备"><div class="hc-gate-card"><h1>${ic("terminal", 20)}${esc(title)}</h1><p>${esc(lead)}</p>${intent}<ul class="hc-steps">${li}</ul>${h.state === "installing" ? `<div class="hc-bar" role="progressbar" aria-valuenow="${h.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="安装进度"><i style="width:${h.pct}%"></i></div>` : ""}${extra}<div class="hc-gate-act">${acts}</div><p style="font-size:11.5px;color:var(--faint)">只读检查不会启动 Core，也不联网。安装由官方用户级安装器完成：<span class="hc-code">~/.local/bin/hc</span>，不修改系统目录。</p></div></div>`;
  };
})();
