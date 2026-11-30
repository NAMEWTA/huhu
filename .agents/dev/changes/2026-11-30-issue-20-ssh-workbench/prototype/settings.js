/* 设置页：授权（使用权 / 配置管理权）、已知主机、跳板路由、密钥、会话日志、快捷命令、导入。 */
(function () {
  const { esc, icon, $, node } = U;
  const A = H.acts;
  const PAGES = [['grants', '授权', 'shield'], ['known', '已知主机', 'eye'], ['routes', '跳板路由', 'network'], ['keys', '密钥', 'key'], ['log', '会话日志', 'clock'], ['snippets', '快捷命令', 'terminal'], ['import', '导入主机', 'download']];
  const hostNames = (ids) => ids.map((id) => H.host(id)?.name).filter(Boolean);
  let logRange = null;

  H.settingsHtml = function () {
    const p = H.ui.settingsPage;
    return `<div class="ssh-settings"><nav class="ssh-setnav" aria-label="设置分类"><h2>设置</h2>${PAGES.map(([id, t, ic]) => `<button type="button" class="ssh-navbtn ${p === id ? 'is-active' : ''}" data-act="set-nav" data-p="${id}" data-fk="set-${id}" ${p === id ? 'aria-current="page"' : ''}>${icon(ic, 15)}<span>${t}</span></button>`).join('')}</nav>
      <div class="ssh-setbody hu-page">${PAGE[p]()}</div></div>`;
  };
  A['set-nav'] = (b) => { H.ui.settingsPage = b.dataset.p; H.render(); U.restoreFocus('set-' + b.dataset.p); document.querySelector(`[data-fk="set-${b.dataset.p}"]`)?.focus(); if (b.dataset.p === 'log') mountLogRange(); };
  const head = (t, sub, actions) => `<header class="hu-page-head"><div><h1 class="hu-page-title">${t}</h1><p class="hu-page-sub">${sub}</p></div><div class="hu-page-actions">${actions || ''}</div></header>`;

  const PAGE = {
    grants() {
      const uses = H.data.grants.filter((g) => g.type === 'use'); const mgs = H.data.grants.filter((g) => g.type === 'manage');
      const subjects = [...new Set(H.data.grants.map((g) => g.subject))];
      const exp = (g) => g.exp || '长期';
      return `${head('授权', '决定 CLI、MCP 客户端和任务能对哪些 SSH 主机做什么。两类授权相互独立，都可以查看和撤销。', `<button type="button" class="hu-btn is-primary" data-act="grant-new" data-fk="grant-new">${icon('plus', 14)} 授予授权</button>`)}
      <div class="hu-page-body ssh-setcontent">
        <section class="hu-section"><h2 class="hu-section-title">使用选定主机</h2><p class="ssh-hint">可以连接、开终端、传文件和用隧道，范围限定在选中的主机（含整条路由）。</p>
        ${U.gtable({ label: '使用选定主机', density: 'standard', cols: 'minmax(150px,1fr) minmax(160px,1.4fr) 110px 90px 70px', min: '620px', head: ['主体', '可使用的主机', '授予时间', '到期', ''],
          rows: uses.length ? uses.map((g) => ({ cells: [{ cls: 'is-wrap', html: `<b>${esc(g.subject)}</b>` }, { cls: 'is-wrap', html: hostNames(g.hosts).map((n) => `<span class="hu-tag" data-c="5">${esc(n)}</span>`).join(' ') }, { cls: 'hu-muted', html: esc(g.at.slice(0, 10)) }, esc(exp(g)), { cls: 'is-end', html: `<button type="button" class="hu-btn is-sm is-ghost is-danger" data-act="grant-revoke" data-g="${g.id}" data-fk="gr-${g.id}" aria-label="撤销 ${esc(g.subject)} 的使用权">撤销</button>` }] })) : [] })}
        ${uses.length ? '' : `<div class="hu-state-row">没有使用授权。外部客户端无法连接任何主机。</div>`}</section>
        <section class="hu-section"><h2 class="hu-section-title">Vault SSH 配置管理权</h2><p class="ssh-hint">允许创建主机、修改路由与端点、管理口令状态。它不代替逐跳的指纹信任，也不开放设备文件。尚无 ID 的新对象靠这类授权判断。</p>
        ${U.gtable({ label: 'Vault SSH 配置管理权', density: 'standard', cols: 'minmax(150px,1fr) minmax(200px,1.6fr) 110px 90px 70px', min: '620px', head: ['主体', '范围', '授予时间', '到期', ''],
          rows: mgs.map((g) => ({ cells: [{ cls: 'is-wrap', html: `<b>${esc(g.subject)}</b>` }, { cls: 'is-wrap hu-muted', html: '创建 / 编辑主机、路由、凭据状态；仍受工具开放与任务委派限制' }, { cls: 'hu-muted', html: esc(g.at.slice(0, 10)) }, esc(exp(g)), { cls: 'is-end', html: `<button type="button" class="hu-btn is-sm is-ghost is-danger" data-act="grant-revoke" data-g="${g.id}" data-fk="gr-${g.id}" aria-label="撤销 ${esc(g.subject)} 的管理权">撤销</button>` }] })) })}
        ${mgs.length ? '' : `<div class="hu-state-row">没有管理授权：外部客户端只能使用已有主机，不能创建或改端点。</div>`}</section>
        <section class="hu-section"><h2 class="hu-section-title">各主体的实际权限</h2>
        ${U.gtable({ label: '各主体的实际权限', density: 'standard', cols: 'minmax(150px,1fr) 110px 110px minmax(160px,1.3fr)', min: '620px', head: ['主体', '使用的主机', '配置管理', '说明'],
          rows: subjects.map((sub) => { const u = uses.filter((g) => g.subject === sub); const m = mgs.some((g) => g.subject === sub); return { cells: [{ cls: 'is-wrap', html: `<b>${esc(sub)}</b>` }, `${new Set(u.flatMap((g) => g.hosts)).size} 台`, m ? '<span class="hu-badge" data-tone="warning">有</span>' : '无', { cls: 'is-wrap hu-muted', html: m ? '可从零建主机并改端点；新 ID 返回后同一主体可继续管理' : u.length ? '仅有使用权：不能创建主机或改端点，旧令牌不随之扩大' : '—' }] }; }) })}</section></div>`;
    },
    known() {
      return `${head('已知主机', '连接时核对的主机指纹。删除记录后，下次连接会重新询问是否信任。')}<div class="hu-page-body ssh-setcontent">
      ${U.gtable({ label: '已知主机', density: 'standard', cols: 'minmax(130px,1fr) minmax(130px,1fr) 100px minmax(200px,1.8fr) 130px 60px', min: '760px', head: ['地址', '主机', '类型', '指纹', '记录时间', ''],
        rows: H.data.knownHosts.map((k) => ({ cells: [{ cls: 'hu-mono', html: esc(k.addr) }, esc(k.host), esc(k.type), { cls: 'hu-mono hu-muted', html: esc(k.fp) }, { cls: 'hu-muted', html: esc(k.since) }, { cls: 'is-end', html: `<button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="known-del" data-k="${k.id}" data-fk="kd-${k.id}" aria-label="删除 ${esc(k.host)} 的记录">${icon('trash', 14)}</button>` }] })) })}
      ${H.data.knownHosts.length ? '' : '<div class="hu-state-row">没有记录。</div>'}</div>`;
    },
    routes() {
      return `${head('跳板路由', '每台主机最多一个直接跳板，完整链由它递归得出。修改共用节点前会先列出受影响的主机。')}<div class="hu-page-body ssh-setcontent">
      ${U.gtable({ label: '跳板路由', density: 'standard', cols: 'minmax(110px,.9fr) minmax(240px,2fr) 60px 120px 60px', min: '700px', head: ['主机', '完整链', '跳数', '被其他主机经过', ''],
        rows: H.data.hosts.map((h) => { const r = H.route(h.id); const deps = H.dependents(h.id); return { cells: [{ html: `<b>${esc(h.name)}</b>` }, { cls: 'hu-mono hu-muted is-wrap', html: esc(H.chainText(h.id)) + (r.error ? ` <span class="hu-badge" data-tone="danger">${esc(r.error.kind)}</span>` : '') }, r.chain.length - 1, deps.length ? `${deps.length} 台` : '—', { cls: 'is-end', html: `<button type="button" class="hu-btn is-sm is-ghost" data-act="host-edit" data-id="${h.id}" data-fk="rt-${h.id}">编辑</button>` }] }; }) })}</div>`;
    },
    keys() {
      return `${head('密钥', '保存在受保护存储中的私钥。主机的“认证方式”里选择它们。', `<button type="button" class="hu-btn" data-act="key-add" data-fk="key-add">${icon('plus', 14)} 添加密钥</button>`)}<div class="hu-page-body ssh-setcontent">
      ${U.gtable({ label: '密钥', density: 'standard', cols: 'minmax(140px,1fr) 100px minmax(140px,1fr) minmax(100px,1fr) 50px', min: '600px', head: ['名称', '类型', '指纹', '使用者', ''],
        rows: H.keys.map((k) => ({ cells: [{ html: `<b>${esc(k.name)}</b>` }, esc(k.type), { cls: 'hu-mono hu-muted', html: esc(k.fp) }, esc(k.used), { cls: 'is-end', html: `<button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="key-del" data-k="${k.id}" aria-label="删除 ${esc(k.name)}">${icon('trash', 14)}</button>` }] })) })}</div>`;
    },
    log() {
      const list = H.sessionLog.filter((l) => { if (!logRange?.start) return true; const d = l.t === '刚刚' ? '2026-11-30' : l.t.slice(0, 10); return d >= logRange.start && d <= (logRange.end || logRange.start); });
      return `${head('会话日志', '连接、失败与结束记录。', '<div data-log-range class="ssh-logrange"></div>')}<div class="hu-page-body ssh-setcontent">
      ${U.gtable({ label: '会话日志', density: 'standard', cols: '130px 150px minmax(200px,1fr)', min: '520px', head: ['时间', '主机', '事件'], rows: list.map((l) => ({ cells: [{ cls: 'hu-muted', html: esc(l.t) }, esc(l.host), { cls: `is-wrap ${l.tone === 'bad' ? 'ssh-err' : ''}`, html: esc(l.text) }] })) })}
      ${list.length ? '' : '<div class="hu-state-row">所选日期范围内没有记录。</div>'}</div>`;
    },
    snippets() {
      return `${head('快捷命令', '常用命令列表（演示：只管理列表，尚未接入终端发送）。', `<button type="button" class="hu-btn" data-act="snip-add" data-fk="snip-add">${icon('plus', 14)} 添加</button>`)}<div class="hu-page-body ssh-setcontent">
      ${U.gtable({ label: '快捷命令', density: 'standard', cols: 'minmax(140px,1fr) minmax(200px,2fr) 50px', min: '480px', head: ['名称', '命令', ''], rows: H.snippets.map((s) => ({ cells: [{ html: `<b>${esc(s.name)}</b>` }, { cls: 'hu-mono hu-muted', html: esc(s.cmd) }, { cls: 'is-end', html: `<button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="snip-del" data-s2="${s.id}" aria-label="删除 ${esc(s.name)}">${icon('trash', 14)}</button>` }] })) })}</div>`;
    },
    import() {
      return `${head('导入主机', '粘贴 ~/.ssh/config 的内容，识别 Host、HostName、User、Port、ProxyJump（只取第一个跳板）。')}<div class="hu-page-body ssh-setcontent"><div class="ssh-import">
      <label class="hu-label" for="imp-ta">ssh config</label><textarea id="imp-ta" class="hu-input ssh-textarea" rows="9" spellcheck="false" placeholder="Host build-box&#10;  HostName 172.16.4.40&#10;  User ci&#10;  Port 22&#10;  ProxyJump bastion-a"></textarea>
      <p class="hu-field-error" id="imp-err" hidden></p><div><button type="button" class="hu-btn is-primary" data-act="import-run" data-fk="import-run">导入</button></div></div></div>`;
    },
  };

  function mountLogRange() {
    const el = $('[data-log-range]'); if (!el || el.dataset.mounted) return; el.dataset.mounted = '1';
    Kit.dateField(el, { kind: 'range', label: '日期范围', value: logRange, presets: [{ label: '今天', range: () => ['2026-11-30', '2026-11-30'] }, { label: '近 7 天', range: () => ['2026-11-24', '2026-11-30'] }], onChange: (v) => { logRange = v && v.start ? v : null; const keep = $('[data-log-range]').closest('.ssh-setbody'); H.render(); mountLogRange(); } });
  }
  const origRender = H.render;
  H.render = function () { origRender(); if (H.ui.view === 'settings' && H.ui.settingsPage === 'log') mountLogRange(); };

  Object.assign(A, {
    'known-del': (b) => { const k = H.data.knownHosts.find((x) => x.id === b.dataset.k); U.rememberFocus(b);
      Kit.confirm({ title: `删除 ${k.host} 的记录？`, message: '下次连接这台主机时会重新询问是否信任它的指纹。', confirmLabel: '删除', danger: true, onConfirm: () => { H.data.knownHosts = H.data.knownHosts.filter((x) => x !== k); H.render(); U.toast(`已删除 ${k.host} 的记录`, { undo: () => { H.data.knownHosts.push(k); H.render(); } }); } }); },
    'key-add': (b) => { U.rememberFocus(b); const main = node('<div class="hu-field"><label for="ka-n">名称</label><input id="ka-n" class="hu-input" placeholder="例如 id_ed25519_work" autocomplete="off"><p class="hu-field-error" hidden>请填写名称</p></div>');
      U.dialog({ title: '添加密钥', main, primary: { label: '添加', onSubmit: () => { const v = $('input', main).value.trim(); if (!v) { $('.hu-field-error', main).hidden = false; $('input', main).focus(); return false; } H.keys.push({ id: H.id('k'), name: v, type: 'ed25519', fp: 'SHA256:新…' + H.seq, used: '—' }); H.render(); U.toast('已添加 ' + v); } }, fallbackFocus: () => $('[data-fk="key-add"]')?.focus() }); },
    'key-del': (b) => { const k = H.keys.find((x) => x.id === b.dataset.k); H.keys = H.keys.filter((x) => x !== k); H.render(); U.toast(`已删除 ${k.name}`, { undo: () => { H.keys.push(k); H.render(); } }); },
    'snip-add': (b) => { U.rememberFocus(b); const main = node('<div class="ssh-form-main"><div class="hu-field"><label for="sn-n">名称</label><input id="sn-n" class="hu-input" autocomplete="off"></div><div class="hu-field"><label for="sn-c">命令</label><input id="sn-c" class="hu-input hu-mono" autocomplete="off" spellcheck="false"></div></div>');
      U.dialog({ title: '添加快捷命令', main, primary: { label: '添加', onSubmit: () => { const n = $('#sn-n', main).value.trim(); const c = $('#sn-c', main).value.trim(); if (!n || !c) { U.toast('名称和命令都需要填写', { tone: 'danger' }); return false; } H.snippets.push({ id: H.id('s'), name: n, cmd: c }); H.render(); } }, fallbackFocus: () => $('[data-fk="snip-add"]')?.focus() }); },
    'snip-del': (b) => { H.snippets = H.snippets.filter((x) => x.id !== b.dataset.s2); H.render(); },
    'import-run': () => {
      const text = $('#imp-ta').value; const err = $('#imp-err'); const blocks = text.split(/^\s*Host\s+/m).slice(1); const added = [];
      blocks.forEach((blk) => { const lines = blk.split('\n'); const name = lines[0].trim(); const get = (k) => (blk.match(new RegExp('^\\s*' + k + '\\s+(\\S+)', 'mi')) || [])[1];
        if (!name || name.includes('*') || !get('HostName')) return; const pj = (get('ProxyJump') || '').split(',')[0]; const jump = H.data.hosts.find((h) => h.name === pj)?.id || null;
        const h = { id: H.id('h'), name, folder: '导入', address: get('HostName'), port: Number(get('Port') || 22), user: get('User') || 'root', auth: 'password', secret: 'missing', jump, rev: 1, fp: 'SHA256:' + btoa(name).replace(/=/g, '').padEnd(43, 'x').slice(0, 43), status: 'online', note: '从 ssh config 导入' }; H.data.hosts.push(h); added.push(h); });
      if (!added.length) { err.textContent = '没有识别到可导入的 Host（需要 Host 与 HostName）。'; err.hidden = false; $('#imp-ta').setAttribute('aria-invalid', 'true'); $('#imp-ta').focus(); return; }
      H.ui.view = 'host'; H.ui.selectedHostId = added[0].id; H.render(); U.toast(`已导入 ${added.length} 台主机，口令需要在编辑中设置`);
    },
    'grant-revoke': (b) => {
      const g = H.data.grants.find((x) => x.id === b.dataset.g); U.rememberFocus(b);
      const doIt = () => { const i = H.data.grants.indexOf(g); H.data.grants.splice(i, 1); H.render(); U.toast(`已撤销 ${g.subject} 的${g.type === 'manage' ? '配置管理权' : '使用权'}`, { undo: () => { H.data.grants.splice(i, 0, g); H.render(); } }); U.restoreFocus('grant-new'); };
      Kit.confirm({ title: `撤销 ${g.subject} 的${g.type === 'manage' ? '配置管理权' : '使用权'}？`, message: g.type === 'manage' ? '它之后不能再创建主机或修改端点；已经创建的对象不受影响。' : '它之后不能再连接这些主机。已打开的连接保持到它们结束。', confirmLabel: '撤销', danger: true, onConfirm: doIt });
    },
    'grant-new': (b) => { U.rememberFocus(b); openGrantDialog(); },
  });

  function openGrantDialog() {
    const g = { type: 'use', subject: 'Claude Code CLI', custom: '', hosts: [], exp: null };
    const main = node('<div class="ssh-form-main"></div>'); const msEl = node('<div></div>');
    let errs = {};
    const paint = () => {
      main.innerHTML = `<fieldset class="ssh-auth"><legend>授权类型</legend><div class="ssh-pw" role="radiogroup">
        <label class="ssh-radio"><input type="radio" name="gt" value="use" ${g.type === 'use' ? 'checked' : ''}><span><b>使用选定主机</b><small>连接、终端、文件和隧道，限于选中的主机</small></span></label>
        <label class="ssh-radio"><input type="radio" name="gt" value="manage" ${g.type === 'manage' ? 'checked' : ''}><span><b>Vault SSH 配置管理权</b><small>创建主机、改路由与端点；不含逐跳信任和设备文件许可</small></span></label></div></fieldset>
        <div class="hu-field"><label for="gs">主体</label><select id="gs" class="hu-select"><option ${g.subject === 'Claude Code CLI' ? 'selected' : ''}>Claude Code CLI</option><option ${g.subject.startsWith('cursor') ? 'selected' : ''}>cursor-mcp（MCP 客户端）</option><option ${g.subject.startsWith('任务') ? 'selected' : ''}>任务委派 · 夜间巡检</option><option value="__new" ${g.subject === '__new' ? 'selected' : ''}>新的 MCP 客户端…</option></select></div>
        ${g.subject === '__new' ? `<div class="hu-field"><label for="gn">客户端名称</label><input id="gn" class="hu-input" value="${esc(g.custom)}" autocomplete="off"><p class="hu-field-error" ${errs.name ? '' : 'hidden'}>${esc(errs.name || '')}</p></div>` : ''}
        ${g.type === 'use' ? `<div class="hu-field"><span class="hu-label">可使用的主机</span><div data-ms></div><p class="hu-field-error" ${errs.hosts ? '' : 'hidden'}>${esc(errs.hosts || '')}</p></div>` : '<p class="ssh-hint">管理权按整个 Vault 的 SSH 配置授予，不限定主机。仍与工具开放、任务委派和当前策略取交集。</p>'}
        <div class="hu-field"><span class="hu-label">到期日（可选）</span><div data-exp></div><p class="ssh-hint">不填表示长期有效，随时可以撤销。</p></div>`;
      if (g.type === 'use') Kit.multiSelect($('[data-ms]', main), { label: '主机', options: H.data.hosts.map((h) => ({ value: h.id, label: h.name })), value: g.hosts, onChange: (v) => { g.hosts = v; errs.hosts = ''; } });
      Kit.dateField($('[data-exp]', main), { kind: 'date', value: g.exp, label: '到期日', onChange: (v) => { g.exp = v; } });
    };
    main.addEventListener('change', (e) => { if (e.target.name === 'gt') { g.type = e.target.value; paint(); main.querySelector('[name=gt]:checked').focus(); } if (e.target.id === 'gs') { g.subject = e.target.value.startsWith('Claude') ? 'Claude Code CLI' : e.target.value.startsWith('cursor') ? 'cursor-mcp（MCP 客户端）' : e.target.value.startsWith('任务') ? '任务委派 · 夜间巡检' : '__new'; paint(); $('#gs', main).focus(); } });
    main.addEventListener('input', (e) => { if (e.target.id === 'gn') g.custom = e.target.value; });
    paint();
    U.dialog({ title: '授予授权', main, primary: { label: '授予', onSubmit: () => {
      errs = {}; if (g.subject === '__new' && !g.custom.trim()) errs.name = '请填写客户端名称'; if (g.type === 'use' && !g.hosts.length) errs.hosts = '至少选择一台主机';
      if (Object.keys(errs).length) { paint(); return false; }
      const dup = H.data.grants.find((x) => x.type === g.type && x.subject === (g.subject === '__new' ? g.custom : g.subject) && g.type === 'manage');
      if (dup) { dup.exp = g.exp; U.toast('该主体已有管理权，已更新到期日'); H.render(); return; }
      H.data.grants.push({ id: H.id('g'), subject: g.subject === '__new' ? g.custom.trim() : g.subject, kind: 'mcp', type: g.type, hosts: g.type === 'use' ? g.hosts : [], by: 'wta', at: '2026-11-30 10:50', exp: g.exp });
      H.render(); U.toast('已授予，可在下方查看和撤销');
    } }, fallbackFocus: () => $('[data-fk="grant-new"]')?.focus() });
  }
})();
