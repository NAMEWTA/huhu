/* 会话区：页签、逐跳进度、工作区（终端分栏 + 右侧面板）。 */
(function () {
  const { esc, icon, $, $$, node } = U;
  H.acts = H.acts || {};

  /* ---------- 页签（只有存在连接才出现） ---------- */
  H.tabsHtml = function () {
    if (!H.sessions.length) return '';
    const bad = (s) => ['failed', 'cancelled'].includes(s.status);
    return `<div class="ssh-tabs" role="tablist" aria-label="已打开的连接">${H.sessions.map((s) => {
      const sel = H.ui.view === 'session' && H.ui.activeSessionId === s.id;
      const eff = s.kind === 'files' ? (H.sessions.find((x) => x.id === s.parent)?.status || 'failed') : s.status;
      const st = eff === 'connecting' ? 'busy' : eff === 'ready' ? 'on' : eff === 'lost' ? 'lost' : 'bad';
      return `<div class="ssh-tab ${sel ? 'is-active' : ''}">
        <button type="button" role="tab" id="tab-${s.id}" aria-selected="${sel}" tabindex="${sel || (!H.ui.activeSessionId && s === H.sessions[0]) ? 0 : -1}" data-act="tab" data-id="${s.id}" data-fk="tab-${s.id}">
          <span class="ssh-dot is-${st}" aria-hidden="true"></span><span class="ssh-tab-name">${esc(s.label)}</span>
          <span class="ssh-tab-state">${{ connecting: '连接中', ready: '', lost: '已断开', failed: '失败', cancelled: '已取消' }[eff]}</span></button>
        <button type="button" class="ssh-tab-x" data-act="tab-close" data-id="${s.id}" aria-label="关闭 ${esc(s.label)}">${icon('x', 13)}</button></div>`;
    }).join('')}</div>`;
  };
  H.acts.tab = (b) => H.focusSession(b.dataset.id);
  H.acts['tab-close'] = (b) => { U.rememberFocus(b); H.closeSession(H.sessions.find((s) => s.id === b.dataset.id)); };

  /* ---------- 逐跳进度 ---------- */
  H.attemptHtml = function (s) {
    const target = s.hops[s.hops.length - 1];
    const stIcon = (h) => ({ ready: icon('check', 15), closed: icon('check', 15), fail: icon('x', 15), blocked: icon('alert', 15), cancelled: icon('x', 15), wait: '<span class="ssh-hop-idle"></span>' }[h.state] || icon('refresh', 15, 'hu-spin'));
    const tone = (h) => (['ready', 'closed'].includes(h.state) ? 'ok' : ['fail', 'blocked', 'cancelled'].includes(h.state) ? 'bad' : ['trust', 'kbi', 'secret'].includes(h.state) ? 'warn' : '');
    return `<div class="ssh-attempt">
      <div class="ssh-attempt-card hu-card">
        <div class="hu-card-head"><div><h2>${s.status === 'connecting' ? '正在连接 ' : s.status === 'failed' ? '连接失败 · ' : s.status === 'cancelled' ? '已取消 · ' : ''}${esc(s.label)}</h2>
          <p class="ssh-sub">${esc(['Engine', ...(s.chain || []).map((c) => c.name)].join(' → '))} · 尝试 #${s.attempt}</p></div>
          <div class="ssh-attempt-actions">${s.status === 'connecting' ? `<button type="button" class="hu-btn" data-act="att-cancel" data-fk="att-cancel">取消连接</button>` : `<button type="button" class="hu-btn is-primary" data-act="att-retry" data-fk="att-retry">${s.status === 'cancelled' ? '重新连接' : '重试'}</button><button type="button" class="hu-btn is-ghost" data-act="att-edit" data-fk="att-edit">编辑路由…</button>`}</div></div>
        <ol class="ssh-hops" aria-label="逐跳进度">${s.hops.map((h, i) => `<li class="ssh-hopstate is-${tone(h)} ${h.state === 'fail' || h.state === 'blocked' ? 'is-fail' : ''}" data-state="${h.state}">
          <span class="ssh-hop-n">${stIcon(h)}</span>
          <div><b>${esc(h.name)}</b> <span class="ssh-mono ssh-faint">${esc(h.addr)}</span>${i === s.hops.length - 1 ? ' <span class="hu-badge">目标</span>' : `<span class="hu-tag">第 ${i + 1} 跳</span>`}
          <div class="ssh-hopstate-t">${H.HOP_LABEL[h.state]}${h.detail ? ' · ' + esc(h.detail) : ''}</div></div></li>`).join('')}</ol>
        ${s.error ? `<div class="hu-banner hu-banner-danger ssh-banner" role="alert">${icon('alert')}<span><b>${esc(s.hops[s.error.hop]?.name || '路由')}：</b>${esc(s.error.text)}${s.error.kind === 'authfail' ? ' 你可以编辑主机并替换口令，然后重试。' : s.error.kind === 'offline' ? ' 请修复网络，或在“编辑路由”中换一条链；不会自动直连。' : ''}</span></div>` : ''}
        ${s.error?.kind === 'changed' ? `<button type="button" class="hu-btn is-sm" data-act="att-fp" data-fk="att-fp">查看原/新指纹</button>` : ''}
        <details class="ssh-log" ${s.status === 'connecting' ? '' : 'open'}><summary>连接日志（${s.log.length}）</summary><ol>${s.log.map((l) => `<li class="${l.tone}"><time>${l.t}</time> ${esc(l.text)}</li>`).join('')}</ol></details>
      </div></div>`;
  };
  H.renderAttempt = (s) => { if (H.ui.view === 'session' && H.ui.activeSessionId === s.id) H.render(); };
  H.acts['att-cancel'] = () => H.cancelAttempt(H.activeSession());
  H.acts['att-retry'] = () => H.retryAttempt(H.activeSession());
  H.acts['att-edit'] = (b) => { U.rememberFocus(b); H.openHostEditor(H.activeSession().hostId); };
  H.acts['att-fp'] = () => { const s = H.activeSession(); const c = s.chain[s.error.hop]; U.dialog({ title: `${c.name} 的指纹对比`, main: node(`<div class="ssh-trust"><div class="ssh-fp"><small>已记录（原）</small><code>${esc(s.error.oldFp)}</code></div><div class="ssh-fp is-new"><small>这次收到（新）</small><code>${esc(s.error.newFp)}</code></div></div>`), primary: { label: '关闭' }, noCancel: true }); };

  /* ---------- 工作区 ---------- */
  H.newPane = function (s, first) {
    const n = ++s.paneSeq; const host = H.host(s.hostId);
    const pane = { id: 'p' + n, n, cwd: host ? `/home/${host.user}` : '/', input: '', lines: [] };
    if (first) pane.lines.push({ cls: 'sys', text: `Linux ${host?.name || 'host'} 6.1.0-18-amd64 #1 SMP x86_64` }, { cls: 'sys', text: `上次登录：2026-11-29 22:03，来自 ${s.chain?.[Math.max(0, s.chain.length - 2)]?.address || 'Engine'}` });
    s.panes.push(pane); s.focusPane = pane.id; return pane;
  };
  H.focusPane = (s, id) => { s.focusPane = id; const el = document.querySelector(`[data-pane="${id}"] .ssh-term-input`); if (el) el.focus(); };
  const prompt = (s, p) => { const h = H.host(s.hostId); return `${h.user}@${h.name}:${p.cwd === `/home/${h.user}` ? '~' : p.cwd}$`; };

  H.workHtml = function (s) {
    const h = H.host(s.hostId); const r = Object.values(s.runs).filter((x) => x.state === 'listening').length;
    const lost = s.status === 'lost';
    const chain = ['Engine', ...s.chain.map((c) => c.name)];
    const panes = s.panes;
    const ordered = panes;
    return `<div class="ssh-work" data-files="${s.filesOpen ? 'open' : 'closed'}" style="--panel-w:${s.panelW}px">
      <div class="ssh-session-bar">
        <div class="ssh-session-id"><span class="ssh-dot is-${lost ? 'lost' : 'on'}"></span><b>${esc(h.name)}</b><span class="ssh-mono ssh-faint">${esc(H.hostLabel(h))}</span>
          <span class="hu-badge ${lost ? 'ssh-badge-bad' : 'ssh-badge-ok'}">${lost ? '已断开' : '已连接'}</span></div>
        <ol class="ssh-crumb" aria-label="完整链：${esc(chain.join(' 到 '))}">${chain.map((n, i) => `<li ${i === chain.length - 1 ? 'aria-current="true"' : ''}>${esc(n)}</li>`).join('')}</ol>
        <div class="ssh-leases" title="终端、文件、隧道各自持有租约；关闭一个终端只释放它自己">终端 ${panes.length} · 文件 ${s.leases.files} · 隧道 ${r}</div>
        <div class="ssh-session-actions">
          <button type="button" class="hu-btn is-sm" data-act="split-menu" data-fk="split-menu" aria-haspopup="menu">${icon('split', 14)} 分栏</button>
          <button type="button" class="hu-btn is-sm ${s.filesOpen ? '' : 'is-ghost'}" data-act="panel-toggle" data-fk="panel-toggle" aria-pressed="${s.filesOpen}" aria-label="${s.filesOpen ? '收起右侧面板' : '展开右侧面板'}">${icon('panelR', 14)} 面板</button>
          <button type="button" class="hu-btn is-sm is-ghost" data-act="disconnect" data-fk="disconnect">${icon('unplug', 14)} 断开</button></div></div>
      ${lost ? `<div class="hu-banner hu-banner-danger ssh-banner ssh-lostbar" role="alert">${icon('alert')}<span><b>连接在 ${s.lostAt} 中断。</b>终端已停止，进行中的传输标为“中断”，隧道已停止。重新连接不会重放任何命令。</span><button type="button" class="hu-btn is-sm" data-act="reconnect" data-fk="reconnect">重新连接</button></div>` : ''}
      <div class="ssh-work-body">
        <div class="ssh-termwrap">${panes.length ? `<div class="ssh-panes" data-n="${panes.length}" data-orient="${s.orient}" ${s.maxPane ? `data-max="${s.maxPane}"` : ''}>${ordered.map((p, i) => paneHtml(s, p, i)).join('')}</div>`
        : `<div class="hu-empty ssh-empty"><div class="ssh-empty-ic">${icon('terminal', 26)}</div><p>没有终端了，连接和右侧文件、隧道仍然保留。</p><button type="button" class="hu-btn is-primary" data-act="pane-new" data-fk="pane-new">打开新终端</button></div>`}</div>
        <aside class="ssh-panel" aria-label="文件与隧道">
          <div class="ssh-panel-resize" role="separator" aria-orientation="vertical" aria-label="调整面板宽度" aria-valuemin="280" aria-valuemax="640" aria-valuenow="${s.panelW}" tabindex="0" data-resize></div>
          <div class="ssh-panel-head"><div class="ssh-ptabs" role="tablist" aria-label="面板">
            <button type="button" role="tab" id="ptab-files" aria-selected="${s.panelTab === 'files'}" data-act="ptab" data-t="files" data-fk="ptab-files">文件</button>
            <button type="button" role="tab" id="ptab-tun" aria-selected="${s.panelTab === 'tunnels'}" data-act="ptab" data-t="tunnels" data-fk="ptab-tunnels">隧道${r ? ` <span class="hu-badge">${r}</span>` : ''}</button></div>
            <button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="panel-toggle" aria-label="收起面板">${icon('x', 14)}</button></div>
          <div class="ssh-panel-body" role="tabpanel" aria-labelledby="ptab-${s.panelTab === 'files' ? 'files' : 'tun'}">${s.panelTab === 'files' ? H.filesHtml(s) : H.tunnelsHtml(s)}</div>
        </aside></div></div>`;
  };
  function paneHtml(s, p, i) {
    const f = s.focusPane === p.id;
    const hidden = s.maxPane && s.maxPane !== p.id;
    return `<section class="ssh-pane ${f ? 'is-focus' : ''}" data-pane="${p.id}" style="--i:${i}" ${hidden ? 'hidden' : ''} aria-label="终端 ${p.n}">
      <header class="ssh-pane-head"><span>终端 ${p.n}</span><span class="ssh-mono ssh-faint">${esc(p.cwd)}</span>
        <span class="ssh-pane-actions">
          ${s.panes.length > 1 ? `<button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="pane-swap" data-p="${p.id}" aria-label="终端 ${p.n} 与下一格交换" title="与下一格交换">${icon('swap', 14)}</button>` : ''}
          <button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="pane-max" data-p="${p.id}" aria-pressed="${s.maxPane === p.id}" aria-label="${s.maxPane === p.id ? '还原' : '最大化'}终端 ${p.n}" title="${s.maxPane === p.id ? '还原' : '最大化'}">${icon('max', 14)}</button>
          <button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="pane-close" data-p="${p.id}" aria-label="关闭终端 ${p.n}" title="关闭这个终端">${icon('x', 14)}</button></span></header>
      <div class="ssh-term" data-term="${p.id}"><div class="ssh-term-lines">${termLines(p)}</div>
        <label class="ssh-term-prompt"><span>${esc(prompt(s, p))}</span><input class="ssh-term-input" data-fk="pane-${p.id}" data-input="${p.id}" value="${esc(p.input)}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="终端 ${p.n} 输入" ${s.status === 'lost' ? 'disabled' : ''}></label></div></section>`;
  }
  const termLines = (p) => p.lines.map((l) => `<div class="ssh-tl ${l.cls || ''}">${esc(l.text) || '&nbsp;'}</div>`).join('');

  /* 终端命令：只是演示，不执行任何东西 */
  function runCmd(s, p, raw) {
    const h = H.host(s.hostId); const cmd = raw.trim(); p.lines.push({ cls: 'cmd', text: `${prompt(s, p)} ${raw}` });
    if (!cmd) return;
    const [c, ...args] = cmd.split(/\s+/); const out = (t, cls) => p.lines.push({ cls, text: t });
    const ls = () => { const list = H.data.fs[p.cwd] || []; return (s.showHidden || true ? list : list).filter((e) => args.includes('-a') || !e.name.startsWith('.')); };
    switch (c) {
      case 'help': out('可用命令：ls [-a]、cd、pwd、cat、whoami、hostname、uptime、df、top、echo、clear、exit'); break;
      case 'ls': ls().forEach((e) => out(`${e.type === 'd' ? e.name + '/' : e.name}`)); break;
      case 'pwd': out(p.cwd); break;
      case 'whoami': out(h.user); break;
      case 'hostname': out(h.name); break;
      case 'uptime': out(' 10:42:07 up 41 days,  3:12,  2 users,  load average: 0.31, 0.27, 0.22'); break;
      case 'date': out('2026年 11月 30日 星期一 10:42:07 CST'); break;
      case 'df': out('Filesystem      Size  Used Avail Use% Mounted on'); out('/dev/nvme0n1p2  1.8T  912G  797G  54% /'); break;
      case 'echo': out(args.join(' ')); break;
      case 'top': out('top - 10:42:09 up 41 days, load average: 0.31, 0.27, 0.22'); out('  PID USER   %CPU %MEM COMMAND'); out(' 2211 postgres 3.0  8.1 postgres: checkpointer'); out(' 1043 root     0.3  0.4 sshd'); out('（演示：真实 vim/top 的 PTY 行为在实现阶段验证）', 'sys'); break;
      case 'clear': p.lines = []; break;
      case 'cd': {
        const t = args[0] || `/home/${h.user}`; const base = t.startsWith('/') ? t : (t === '..' ? p.cwd.split('/').slice(0, -1).join('/') || '/' : (p.cwd === '/' ? '' : p.cwd) + '/' + t.replace(/^~\/?/, ''));
        const abs = t === '~' ? `/home/${h.user}` : base;
        if (H.data.fs[abs]) { p.cwd = abs; if (s.panes[0] === p) s.cwd = abs; } else out(`bash: cd: ${t}: No such file or directory`, 'err'); break;
      }
      case 'cat': { const path = (args[0] || '').startsWith('/') ? args[0] : (p.cwd === '/' ? '' : p.cwd) + '/' + args[0]; const t = H.data.fileText[path]; if (t) t.split('\n').forEach((l) => out(l)); else out(`cat: ${args[0] || ''}: No such file or directory`, 'err'); break; }
      case 'exit': H.closePane(s, p.id); return 'closed';
      default: out(`bash: ${c}: command not found`, 'err');
    }
  }

  H.closePane = function (s, id) {
    const p = s.panes.find((x) => x.id === id); if (!p) return;
    s.panes = s.panes.filter((x) => x.id !== id); if (s.maxPane === id) s.maxPane = null;
    if (s.focusPane === id) s.focusPane = s.panes[0]?.id || null;
    H.render();
    U.toast(`已关闭终端 ${p.n}。同一连接上的文件与隧道不受影响`);
    if (s.focusPane) H.focusPane(s, s.focusPane); else U.restoreFocus('pane-new') || document.querySelector('[data-fk="pane-new"]')?.focus();
  };

  Object.assign(H.acts, {
    'pane-new': () => { const s = H.activeSession(); const p = H.newPane(s); H.render(); H.focusPane(s, p.id); },
    'pane-close': (b) => H.closePane(H.activeSession(), b.dataset.p),
    'pane-max': (b) => { const s = H.activeSession(); U.rememberFocus(b); s.maxPane = s.maxPane === b.dataset.p ? null : b.dataset.p; s.focusPane = b.dataset.p; H.render(); document.querySelector(`[data-act="pane-max"][data-p="${b.dataset.p}"]`)?.focus(); },
    'pane-swap': (b) => { const s = H.activeSession(); const i = s.panes.findIndex((p) => p.id === b.dataset.p); const j = (i + 1) % s.panes.length; [s.panes[i], s.panes[j]] = [s.panes[j], s.panes[i]]; H.render(); document.querySelector(`[data-act="pane-swap"][data-p="${b.dataset.p}"]`)?.focus(); U.toast(`终端 ${s.panes[i].n} 与终端 ${s.panes[j].n} 已交换位置，运行状态保持`); },
    'panel-toggle': (b) => { const s = H.activeSession(); s.filesOpen = !s.filesOpen; H.render(); U.restoreFocus('panel-toggle'); document.querySelector('[data-fk="panel-toggle"]')?.focus(); },
    ptab: (b) => { const s = H.activeSession(); s.panelTab = b.dataset.t; H.render(); document.getElementById(b.dataset.t === 'files' ? 'ptab-files' : 'ptab-tun')?.focus(); },
    disconnect: (b) => { U.rememberFocus(b); H.closeSession(H.activeSession()); },
    reconnect: () => H.reconnect(H.activeSession()),
    'split-menu': (b) => {
      const s = H.activeSession(); const can = s.panes.length < 6;
      U.menu(b, [
        { label: '向右拆分（新终端）', disabled: !can, onSelect: () => { s.orient = 'cols'; H.newPane(s); H.render(); H.focusPane(s, s.focusPane); } },
        { label: '向下拆分（新终端）', disabled: !can, onSelect: () => { s.orient = 'rows'; H.newPane(s); H.render(); H.focusPane(s, s.focusPane); } },
        { label: '切换分栏方向', disabled: s.panes.length < 2, onSelect: () => { s.orient = s.orient === 'cols' ? 'rows' : 'cols'; H.render(); document.querySelector('[data-fk="split-menu"]')?.focus(); } },
        { label: '还原最大化', disabled: !s.maxPane, onSelect: () => { s.maxPane = null; H.render(); } },
      ]);
    },
  });

  /* 终端输入、面板宽度（指针 + 键盘） */
  document.addEventListener('keydown', (e) => {
    const inp = e.target.closest?.('[data-input]');
    if (inp) {
      const s = H.activeSession(); const p = s?.panes.find((x) => x.id === inp.dataset.input); if (!p) return;
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault(); const v = inp.value; p.input = ''; const r = runCmd(s, p, v);
        if (r === 'closed') return;
        const box = document.querySelector(`[data-term="${p.id}"]`); const lines = box.querySelector('.ssh-term-lines');
        lines.innerHTML = termLines(p); inp.value = ''; box.previousElementSibling.querySelector('.ssh-mono').textContent = p.cwd; box.querySelector('.ssh-term-prompt span').textContent = prompt(s, p); box.scrollTop = box.scrollHeight;
      } else if (e.key === 'c' && e.ctrlKey) { e.preventDefault(); p.lines.push({ cls: 'cmd', text: `${prompt(s, p)} ${inp.value}^C` }); p.input = ''; inp.value = ''; document.querySelector(`[data-term="${p.id}"] .ssh-term-lines`).innerHTML = termLines(p); }
      else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); p.lines = []; document.querySelector(`[data-term="${p.id}"] .ssh-term-lines`).innerHTML = ''; }
      return;
    }
    const sep = e.target.closest?.('[data-resize]');
    if (sep && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault(); const s = H.activeSession();
      s.panelW = Math.max(280, Math.min(640, e.key === 'Home' ? 640 : e.key === 'End' ? 280 : s.panelW + (e.key === 'ArrowLeft' ? 24 : -24)));
      sep.setAttribute('aria-valuenow', s.panelW); sep.closest('.ssh-work').style.setProperty('--panel-w', s.panelW + 'px');
    }
    if (e.target.closest?.('.ssh-tabs [role=tab]') && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const tabs = $$('.ssh-tabs [role=tab]'); const i = tabs.indexOf(e.target.closest('[role=tab]')); const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]; n.focus();
    }
    if (e.key === 'Escape' && H.activeSession()?.maxPane && !document.querySelector('dialog[open]')) { const s = H.activeSession(); s.maxPane = null; H.render(); }
  });
  document.addEventListener('input', (e) => { const inp = e.target.closest?.('[data-input]'); if (inp) { const p = H.activeSession()?.panes.find((x) => x.id === inp.dataset.input); if (p) p.input = inp.value; } });
  document.addEventListener('focusin', (e) => { const pane = e.target.closest?.('[data-pane]'); const s = H.activeSession(); if (pane && s && s.focusPane !== pane.dataset.pane) { s.focusPane = pane.dataset.pane; $$('.ssh-pane').forEach((x) => x.classList.toggle('is-focus', x === pane)); } });
  document.addEventListener('click', (e) => { const t = e.target.closest?.('.ssh-term'); if (t && !e.target.closest('input') && !window.getSelection().toString()) t.querySelector('.ssh-term-input')?.focus(); });
  document.addEventListener('pointerdown', (e) => {
    const sep = e.target.closest?.('[data-resize]'); if (!sep) return;
    const s = H.activeSession(); const startX = e.clientX; const startW = s.panelW; sep.setPointerCapture(e.pointerId);
    const mv = (ev) => { s.panelW = Math.max(280, Math.min(640, startW + (startX - ev.clientX))); sep.closest('.ssh-work').style.setProperty('--panel-w', s.panelW + 'px'); sep.setAttribute('aria-valuenow', s.panelW); };
    const up = () => { sep.removeEventListener('pointermove', mv); sep.removeEventListener('pointerup', up); };
    sep.addEventListener('pointermove', mv); sep.addEventListener('pointerup', up);
  });
})();
