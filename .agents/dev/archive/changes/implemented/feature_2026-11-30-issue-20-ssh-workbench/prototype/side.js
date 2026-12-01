/* 侧栏（只有主机目录）、主机页、顶层渲染、状态栏、命令面板。 */
(function () {
  const { esc, icon, $, $$, node } = U;
  const A = H.acts;

  /* ---------- 侧栏：搜索、最近、分组 ---------- */
  function hostRow(h, key) {
    const st = H.hostDot(h); const sel = key !== '-r' && H.ui.selectedHostId === h.id && H.ui.view === 'host';
    const sess = H.hostSession(h.id);
    return `<li class="ssh-hostrow ${sel ? 'is-selected' : ''} ${key !== '-r' && sess && H.ui.activeSessionId === sess.id && H.ui.view === 'session' ? 'is-open' : ''}">
      <button type="button" class="ssh-hostbtn" data-act="side-host" data-id="${h.id}" data-fk="side-host-${h.id}${key || ''}" data-ctx="${h.id}" aria-current="${sel ? 'true' : 'false'}">
        <span class="ssh-dot is-${st}" aria-hidden="true"></span><span class="ssh-hostname hu-ellip">${esc(h.name)}</span><span class="ssh-hostaddr hu-ellip">${esc(h.address)}</span>
        <span class="ssh-sr">${{ on: '已连接', busy: '连接中', off: '不可达', idle: '' }[st]}${h.jump ? '，经跳板' : ''}</span></button>
      <button type="button" class="hu-btn is-icon is-ghost is-sm ssh-rowgo" data-act="host-connect" data-id="${h.id}" aria-label="连接 ${esc(h.name)}" title="连接">${icon('play', 13)}</button></li>`;
  }
  H.sideHtml = function () {
    const q = H.ui.query.trim().toLowerCase();
    const hosts = H.data.hosts.concat(H.sessions.map((s) => s.tempHost).filter(Boolean));
    const match = (h) => !q || [h.name, h.address, h.user, h.note, h.folder].some((x) => (x || '').toLowerCase().includes(q));
    const folders = [...new Set(hosts.map((h) => h.folder))];
    const recent = H.recent.map((id) => H.host(id)).filter(Boolean).filter(match);
    const grp = (name, list, key) => {
      const closed = H.ui.closedFolders[name] && !q;
      return `<li class="ssh-group"><button type="button" class="ssh-grouphead" data-act="side-folder" data-f="${esc(name)}" aria-expanded="${!closed}" data-fk="side-folder-${esc(name)}">${icon(closed ? 'chevR' : 'chevD', 13)}<span>${esc(name)}</span><span class="ssh-count">${list.length}</span></button>
        ${closed ? '' : `<ul class="ssh-grouplist">${list.map((h) => hostRow(h, key)).join('')}</ul>`}</li>`;
    };
    const groups = folders.map((f) => [f, hosts.filter((h) => h.folder === f).filter(match)]).filter(([, l]) => l.length);
    return `<div class="ssh-side-head"><h2>远程连接</h2><div class="ssh-side-tools">
        <button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="quick" data-fk="side-quick" aria-label="快速连接" title="快速连接">${icon('zap', 15)}</button>
        <button type="button" class="hu-btn is-icon is-sm is-primary" data-act="host-new" data-fk="side-new" aria-label="新建主机" title="新建主机">${icon('plus', 15)}</button></div></div>
      <div class="hu-search ssh-search"><span class="ssh-search-ic">${icon('search', 14)}</span><input class="hu-input" type="search" data-search placeholder="搜索主机、地址、备注" aria-label="搜索主机" value="${esc(H.ui.query)}" autocomplete="off"></div>
      <nav class="ssh-tree" aria-label="主机目录"><ul>
        ${!q && recent.length ? `<li class="ssh-group"><div class="ssh-grouphead is-static">${icon('clock', 13)}<span>最近</span></div><ul class="ssh-grouplist">${recent.map((h) => hostRow(h, '-r')).join('')}</ul></li>` : ''}
        ${groups.map(([f, l]) => grp(f, l, '')).join('')}
      </ul>${groups.length ? '' : `<div class="hu-empty ssh-empty-side"><p class="hu-empty-title">${q ? '没有匹配的主机' : '还没有主机'}</p><p class="hu-empty-text">${q ? '换个关键词，或清除搜索。' : '新建一台主机，或用快速连接。'}</p>${q ? `<button type="button" class="hu-btn is-sm" data-act="search-clear">清除搜索</button>` : `<button type="button" class="hu-btn is-sm is-primary" data-act="host-new">新建主机</button>`}</div>`}</nav>
      <div class="ssh-side-foot"><button type="button" class="ssh-navbtn ${H.ui.view === 'settings' ? 'is-active' : ''}" data-act="settings" data-fk="side-settings">${icon('gear', 15)}<span>设置</span></button>
        <button type="button" class="ssh-navbtn" data-act="palette" data-fk="side-palette">${icon('cmd', 15)}<span>命令</span><kbd class="hu-kbd">Ctrl K</kbd></button></div>`;
  };

  document.addEventListener('input', (e) => {
    if (e.target.matches?.('[data-search]')) { H.ui.query = e.target.value; const pos = e.target.selectionStart; H.renderSide(); const i = $('[data-search]'); i.focus(); i.setSelectionRange(pos, pos); }
  });
  document.addEventListener('contextmenu', (e) => {
    const b = e.target.closest?.('[data-ctx]'); if (!b) return; e.preventDefault();
    const h = H.host(b.dataset.ctx);
    U.menu(b, [{ label: '连接', onSelect: () => H.connect(h.id) }, { label: '编辑…', onSelect: () => H.openHostEditor(h.id) }, { label: '复制主机', onSelect: () => dupHost(h) }, { sep: true }, { label: '删除…', danger: true, onSelect: () => delHost(h) }]);
  });
  function dupHost(h) { const c = { ...h, id: H.id('h'), name: h.name + ' 副本', rev: 1, secret: h.secret === 'saved' ? 'missing' : h.secret }; H.data.hosts.push(c); H.ui.selectedHostId = c.id; H.render(); U.toast(`已复制为 ${c.name}（口令不复制，需要重新设置）`); }
  function delHost(h) {
    const deps = H.dependents(h.id);
    Kit.confirm({ title: `删除主机 ${h.name}？`, message: node(`<div><p>只删除保存的主机配置，不影响远端。</p>${deps.length ? `<div class="hu-banner hu-banner-warning ssh-banner">${icon('alert')}<span>${deps.map((d) => esc(d.name)).join('、')} 经过这台主机。删除后它们的链会因“缺失的跳板”被拒绝，需要先改路由。</span></div>` : ''}</div>`), confirmLabel: '删除', danger: true,
      onConfirm: () => { const i = H.data.hosts.indexOf(h); H.data.hosts.splice(i, 1); deps.forEach((d) => { d.jump = null; }); if (H.ui.selectedHostId === h.id) H.ui.selectedHostId = H.data.hosts[0]?.id || null; H.render(); U.toast(`已删除 ${h.name}`, { undo: () => { H.data.hosts.splice(i, 0, h); H.render(); } }); } });
  }
  Object.assign(A, {
    'side-host': (b) => { H.ui.sideOpen = false; const id = b.dataset.id; const s = H.hostSession(id); H.ui.selectedHostId = id; if (s) { H.ui.view = 'session'; H.ui.activeSessionId = s.id; } else H.ui.view = 'host'; H.render(); U.restoreFocus('side-host-' + id + (b.dataset.fk.endsWith('-r') ? '-r' : '')); },
    'side-folder': (b) => { const f = b.dataset.f; H.ui.closedFolders[f] = !H.ui.closedFolders[f]; H.renderSide(); U.restoreFocus('side-folder-' + f); },
    'host-connect': (b) => H.connect(b.dataset.id),
    'host-new': (b) => { U.rememberFocus(b); H.openHostEditor(null); },
    'host-edit': (b) => { U.rememberFocus(b); H.openHostEditor(b.dataset.id); },
    quick: (b) => { U.rememberFocus(b); H.openQuickConnect(); },
    'search-clear': () => { H.ui.query = ''; H.renderSide(); $('[data-search]').focus(); },
    settings: () => H.openSettings(H.ui.settingsPage),
    palette: (b) => { U.rememberFocus(b); H.openPalette(); },
    'host-menu': (b) => { const h = H.host(b.dataset.id); U.menu(b, [{ label: '复制主机', onSelect: () => dupHost(h) }, { sep: true }, { label: '删除…', danger: true, onSelect: () => delHost(h) }]); },
  });

  /* ---------- 主机页 ---------- */
  H.hostPageHtml = function () {
    const h = H.host(H.ui.selectedHostId);
    if (!h) return `<div class="hu-page"><div class="hu-empty"><span class="hu-empty-icon">${icon('server', 20)}</span><p class="hu-empty-title">还没有主机</p><p class="hu-empty-text">新建一台主机，或用快速连接试连。</p><button type="button" class="hu-btn is-primary" data-act="host-new" data-fk="empty-new">${icon('plus', 14)} 新建主机</button></div></div>`;
    const r = H.route(h.id); const imp = H.impact(h.id);
    const sess = H.hostSession(h.id);
    const logs = H.sessionLog.filter((l) => l.host === h.name);
    const row = (k, v) => `<div class="ssh-kv"><dt>${k}</dt><dd>${v}</dd></div>`;
    return `<div class="hu-page ssh-hostpage">
      <header class="hu-page-head"><div><h1 class="hu-page-title">${esc(h.name)} <span class="hu-badge" data-tone="${h.status === 'offline' ? 'danger' : sess ? 'success' : ''}">${h.status === 'offline' ? '不可达' : sess ? '已连接' : '未连接'}</span></h1>
        <p class="hu-page-sub hu-mono">${esc(H.hostLabel(h))}</p></div>
        <div class="hu-page-actions"><button type="button" class="hu-btn" data-act="host-edit" data-id="${h.id}" data-fk="hp-edit">${icon('edit', 14)} 编辑</button>
          <button type="button" class="hu-btn is-icon is-ghost" data-act="host-menu" data-id="${h.id}" aria-haspopup="menu" aria-label="更多操作" data-fk="hp-more">${icon('more', 15)}</button>
          <button type="button" class="hu-btn is-primary" data-act="host-connect" data-id="${h.id}" data-fk="hp-connect">${icon('play', 14)} ${sess ? '切换到连接' : '连接'}</button></div></header>
      <div class="hu-page-body ssh-hostbody">
        <div class="hu-card-grid ssh-hostgrid">
          <section class="hu-card"><div class="hu-card-head"><h2 class="hu-card-title">连接信息</h2></div><div class="hu-card-body"><dl class="ssh-kvs">
            ${row('地址', `<span class="hu-mono">${esc(h.address)}</span>`)}${row('端口', h.port)}${row('用户名', esc(h.user))}${row('认证', `${H.authLabel(h)} · ${H.secretLabel(h)}`)}${row('分组', esc(h.folder))}${row('版本', 'r' + h.rev)}${row('备注', esc(h.note || '—'))}</dl></div></section>
          <section class="hu-card"><div class="hu-card-head"><h2 class="hu-card-title">路由</h2><span class="hu-end"><button type="button" class="hu-btn is-sm is-ghost" data-act="host-edit" data-id="${h.id}" data-fk="hp-route">编辑路由</button></span></div><div class="hu-card-body">
            ${r.error ? `<div class="hu-banner hu-banner-danger ssh-banner" role="alert">${icon('alert')}<span>${esc(r.error.text)}</span></div>` : ''}
            <ol class="ssh-chain is-readonly" aria-label="完整链"><li class="ssh-hop is-engine"><span class="ssh-hop-dot"></span><div class="ssh-hop-body"><b>Engine</b><small>本机</small></div></li>
            ${r.chain.map((c) => { const shared = c.id !== h.id ? H.dependents(c.id).filter((d) => d.id !== h.id).length : 0; return `<li class="ssh-hop ${c.id === h.id ? 'is-target' : ''}"><span class="ssh-hop-dot"></span><div class="ssh-hop-body"><b>${esc(c.name)}</b><small>${esc(H.hostLabel(c))}</small><span class="ssh-hop-tags">${c.id === h.id ? '<span class="hu-badge">目标</span>' : ''}${shared ? `<span class="hu-badge" data-tone="warning">共用 · 还有 ${shared} 台</span>` : ''}</span></div></li>`; }).join('')}</ol>
            ${imp.hosts.length ? `<p class="ssh-hint">${icon('info', 13)} ${esc(h.name)} 同时是 ${imp.hosts.map((d) => esc(d.name)).join('、')} 的跳板；修改它会先列出受影响范围。</p>` : ''}</div></section>
          <section class="hu-card ssh-span2"><div class="hu-card-head"><h2 class="hu-card-title">隧道规则</h2></div><div class="hu-card-body">${H.tunnelRulesHtml(h, sess && sess.status === 'ready' ? sess : null)}</div></section>
          <section class="hu-card ssh-span2"><div class="hu-card-head"><h2 class="hu-card-title">最近会话</h2></div><div class="hu-card-body">${logs.length ? `<ul class="ssh-loglist">${logs.map((l) => `<li class="${l.tone}"><time>${esc(l.t)}</time> ${esc(l.text)}</li>`).join('')}</ul>` : '<p class="ssh-hint">还没有记录。</p>'}</div></section>
        </div></div></div>`;
  };

  /* ---------- 顶层渲染 ---------- */
  H.renderSide = function () { const el = $('#side'); const act = document.activeElement; const fk = act?.closest?.('[data-fk]')?.dataset.fk; el.innerHTML = H.sideHtml(); if (fk && el.contains(act)) U.restoreFocus(fk); };
  H.render = function () {
    const act = document.activeElement; const inDialog = act?.closest?.('dialog');
    const fk = !inDialog ? act?.closest?.('[data-fk]')?.dataset.fk : null;
    const scrolls = $$('.ssh-files-scroll, .ssh-panel-body, .hu-page-body').map((e) => e.scrollTop);
    H.renderSide();
    const s = H.activeSession(); const main = $('#main');
    let body;
    if (H.ui.view === 'settings') body = H.settingsHtml();
    else if (H.ui.view === 'session' && s) body = s.kind === 'files' ? H.standaloneHtml(s) : (s.status === 'ready' || s.status === 'lost') ? H.workHtml(s) : H.attemptHtml(s);
    else body = H.hostPageHtml();
    main.innerHTML = `<div class="ssh-sidetoggle"><button type="button" class="hu-btn is-sm" data-act="side-open" aria-label="主机目录" aria-expanded="${H.ui.sideOpen}">${icon('list', 14)} 主机目录</button></div>${H.tabsHtml()}<div class="ssh-content">${body}</div>`;
    $('#ssh').dataset.sideOpen = H.ui.sideOpen;
    $$('.ssh-files-scroll, .ssh-panel-body, .hu-page-body').forEach((e, i) => { if (scrolls[i]) e.scrollTop = scrolls[i]; });
    $$('.ssh-term').forEach((t) => { t.scrollTop = t.scrollHeight; });
    if (fk) U.restoreFocus(fk);
    H.renderStatus();
  };
  document.addEventListener('click', (e) => { if (H.ui.sideOpen && !e.target.closest('#side') && !e.target.closest('[data-act=side-open]')) { H.ui.sideOpen = false; $('#ssh').dataset.sideOpen = 'false'; } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && H.ui.sideOpen && !document.querySelector('dialog[open]')) { H.ui.sideOpen = false; $('#ssh').dataset.sideOpen = 'false'; $('[data-act=side-open]')?.focus(); } });
  A['side-open'] = () => { H.ui.sideOpen = !H.ui.sideOpen; $('#ssh').dataset.sideOpen = H.ui.sideOpen; };
  H.renderStatus = function () {
    const act = H.activeTransfers(); const live = H.sessions.filter((s) => !s.kind && s.status === 'ready').length;
    $('#status').innerHTML = `<span><span class="ssh-dot is-on"></span> 引擎就绪</span><span>${live} 个连接</span>
      <button type="button" class="ssh-statbtn" data-act="tc-open" data-fk="stat-tc">${icon('upload', 13)} 传输 ${act ? `${act} 进行中` : '空闲'}</button>
      <span title="仅本次输入的口令，连接结束即释放">内存中的临时口令：${H.tempSecrets}</span><span class="ssh-grow"></span><span>${H.data.hosts.length} 台主机</span>`;
  };
  H.openSettings = function (page) { H.ui.view = 'settings'; if (page) H.ui.settingsPage = page; H.render(); U.restoreFocus('set-' + H.ui.settingsPage); };

  /* ---------- 命令面板：每个功能只有一个入口，工具都在这里 ---------- */
  H.openPalette = function () {
    const cmds = [
      ['快速连接', '输入 user@host', 'zap', () => H.openQuickConnect()], ['新建主机', '', 'plus', () => H.openHostEditor(null)], ['导入主机', '粘贴 ssh config', 'download', () => H.openSettings('import')],
      ['传输中心', '上传与下载', 'upload', () => H.openTransferCenter()], ['设置 · 授权', 'CLI / MCP 的使用权与管理权', 'shield', () => H.openSettings('grants')], ['设置 · 已知主机', 'Known Hosts', 'eye', () => H.openSettings('known')],
      ['设置 · 跳板路由', '链与共用节点', 'network', () => H.openSettings('routes')], ['设置 · 密钥', '', 'key', () => H.openSettings('keys')], ['设置 · 会话日志', '', 'clock', () => H.openSettings('log')], ['设置 · 快捷命令', '', 'terminal', () => H.openSettings('snippets')],
      ...H.data.hosts.map((h) => [`连接 ${h.name}`, H.hostLabel(h), 'play', () => H.connect(h.id)]),
    ];
    const main = node(`<div class="ssh-palette"><input class="hu-input" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-label="输入命令或主机名" placeholder="输入命令或主机名…" autocomplete="off"><ul id="pal-list" role="listbox" aria-label="命令"></ul></div>`);
    const input = $('input', main); const list = $('ul', main); let idx = 0; let shown = cmds;
    const paint = () => { list.innerHTML = shown.map((c, i) => `<li role="option" id="pal-${i}" aria-selected="${i === idx}" data-i="${i}">${icon(c[2], 15)}<span>${esc(c[0])}</span><small>${esc(c[1])}</small></li>`).join('') || '<li class="ssh-hint">没有匹配的命令</li>'; input.setAttribute('aria-activedescendant', shown.length ? 'pal-' + idx : ''); $(`#pal-${idx}`, list)?.scrollIntoView({ block: 'nearest' }); };
    input.addEventListener('input', () => { const q = input.value.toLowerCase(); shown = cmds.filter((c) => (c[0] + c[1]).toLowerCase().includes(q)); idx = 0; paint(); });
    let dlg;
    const run = (i) => { const c = shown[i]; if (!c) return; dlg.close('x'); setTimeout(c[3], 0); };
    input.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(idx + 1, shown.length - 1); paint(); } else if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(idx - 1, 0); paint(); } else if (e.key === 'Enter') { e.preventDefault(); run(idx); } });
    list.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) run(Number(li.dataset.i)); });
    paint();
    dlg = U.dialog({ title: '命令', main, primary: null, cancelLabel: '关闭', fallbackFocus: () => $('[data-fk="side-palette"]')?.focus() });
    input.focus();
  };
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('dialog[open]')) { U.rememberFocus(); H.openPalette(); } } });
})();
