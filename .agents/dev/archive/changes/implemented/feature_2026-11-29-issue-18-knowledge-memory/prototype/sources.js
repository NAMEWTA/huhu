/* 来源设置：按 HC machine → provider 列出来源，分别开关 读取 / 留存原文 / 提取 / Wiki / 模型用途；批量启用先预览；撤销来源看效果。 */
(function () {
  'use strict';
  const M = window.M; const h = M.h; const K = window.Kit;

  M.viewSources = function viewSources() {
    const u = M.S.ui; u.srcSel = u.srcSel || new Set();
    const S = M.S; const sel = [...u.srcSel];
    const bar = h('div', { class: 'hu-toolbar mem-toolbar' },
      h('div', { class: 'hu-toolbar-start' }, h('span', { class: 'mem-muted' }, `${S.sources.filter((s) => s.read).length} / ${S.sources.length} 个来源已启用读取`),
        !S.flags.modelConfigured ? M.badge('blocked:model-unconfigured', 'warning', '未配置模型：提取与“模型用途”不可用，读取与留存不受影响') : null),
      h('div', { class: 'hu-toolbar-end' }, sel.length ? h('div', { class: 'hu-bulkbar', role: 'group', 'aria-label': '批量操作' }, h('span', null, `已选 ${sel.length}`), M.btn('批量启用…', { sm: true, write: true, onclick: () => M.dlgBatchEnable(sel) }), M.btn('取消选择', { sm: true, ghost: true, onclick: () => { u.srcSel = new Set(); M.render(); } })) : null));
    const rows = [];
    Object.values(S.machines).forEach((mc) => {
      const list = S.sources.filter((s) => s.machine === mc.id);
      rows.push({ group: h('span', { class: 'mem-inline' }, M.icon('server', 14), h('span', null, mc.name), h('span', { class: 'mem-muted hu-mono' }, mc.core), M.badge(mc.online ? '在线' : '离线 · ' + mc.note, mc.online ? 'success' : 'warning'), h('span', { class: 'hu-count' }, `${list.length} 个来源`)) });
      list.forEach((s) => rows.push(row(s, mc)));
    });
    const allBox = h('input', { type: 'checkbox', class: 'hu-check', 'aria-label': '全选', checked: sel.length === S.sources.filter((s) => !s.revoked).length, onchange: (e) => { u.srcSel = new Set(e.target.checked ? S.sources.filter((s) => !s.revoked).map((s) => s.id) : []); M.render(); } });
    const body = h('div', { class: 'hu-page-body mem-scroll', 'data-scroll': 'sources' },
      M.section('资料范围与用途', h('div', { class: 'mem-muted' }, '选择整个 Vault 或某个目录，按用途分别开关。不会默认扫描整个 home；没有开启的目录只保留原文件，不参与 Wiki 与记忆。'), scopeTable(), h('div', { class: 'mem-gap' })),
      M.section('解析覆盖', coverageTable(), h('div', { class: 'mem-gap' })),
      M.section('会话来源（HC machine）', M.alert('info', h('span', null, '“机器”指 homecli 的 HC machine（及其 Core），与 SSH 插件的主机无关。读取关闭时，其余用途自动关闭；每个用途单独授权，能读取会话不等于获得永久提取许可。')),
      h('div', { class: 'mem-gap' }),
      M.table({ label: '来源设置', density: 'standard', min: 900, cols: 'minmax(0,1fr) 56px 64px 84px 56px 56px 84px 120px 32px', head: ['来源（provider · 项目）', '会话', '读取', '留存原文', '提取', 'Wiki', '模型用途', '最近内容', ''], headEnd: [], check: { all: allBox }, rows: rows.map((r) => (r.group ? r : r)) })));
    return h('div', { class: 'mem-listwrap' }, h('div', { class: 'mem-main' }, bar, body));
  };

  const PURPOSES = [['recall', 'recall'], ['extract', 'extract'], ['wiki', 'wiki'], ['model', 'model'], ['export', 'export']];
  function scopeTable() {
    const S = M.S;
    const rows = S.scopes.map((sc) => {
      const inside = sc.kind === 'vault' ? S.notes : S.notes.filter((n) => n.path.startsWith(sc.label));
      const counts = {}; inside.forEach((n) => { counts[n.parse] = (counts[n.parse] || 0) + 1; });
      const dis = !M.canWrite();
      return { key: sc.id, fk: 'scope-' + sc.id, cells: [h('span', { class: 'mem-src' }, h('span', { class: 'mem-src-main' }, M.icon(sc.kind === 'vault' ? 'database' : 'folder', 14), h('strong', null, sc.label), M.badge(sc.kind)), h('span', { class: 'mem-muted' }, `${inside.length} 个文件`)),
        ...PURPOSES.map(([k]) => { const b = K.switchBtn({ label: `${k}：${sc.label}`, checked: sc[k], disabled: dis || (k === 'model' && !S.flags.modelConfigured), onToggle: (n, btn) => togglePurpose(sc, k, n, btn) }); if (k === 'model' && !S.flags.modelConfigured) b.title = '未配置模型'; return b; }),
        h('span', { class: 'mem-inline' }, Object.entries(counts).map(([p, n]) => h('span', { class: 'mem-inline' }, M.covBadge(p), h('span', { class: 'mem-muted' }, n))))] };
    });
    return M.table({ label: '资料范围与用途', density: 'standard', min: 900, cols: 'minmax(0,1fr) 64px 64px 56px 56px 60px minmax(0,1.1fr)', head: ['范围', 'recall', 'extract', 'wiki', 'model', 'export', '解析覆盖'], rows });
  }
  async function togglePurpose(sc, key, next, btn) {
    btn.classList.add('is-busy'); await M.sleep(240); btn.classList.remove('is-busy');
    sc[key] = next;
    if (sc.kind === 'vault' && !next) M.toast(`已在整个 Vault 关闭 ${key}：目录级设置不再生效`, { duration: 2600 });
    else if (key === 'export' && next) M.toast('export：导出只投影获准内容，不含受限块', { duration: 2800 });
    else if (key === 'wiki' && !next) M.toast('已关闭 wiki：已发布的页面保留，下次更新时不再读取该范围', { duration: 2800 });
    M.render();
  }
  function coverageTable() {
    const S = M.S;
    const rows = S.notes.map((n) => { const cites = M.pagesCiting(n.path); return { key: n.path, onClick: () => { S.ui.mode = 'all'; S.ui.file = n.path; S.ui.openDirs.add(n.path.split('/')[0]); M.render(); }, fk: 'cov-' + n.path, cells: [h('span', { class: 'hu-mono' }, n.path), M.covBadge(n.parse), h('span', { class: 'mem-muted hu-ellip' }, n.parseNote || (n.parse === 'extracted' ? '已提取实体与事实' : '正文可读取')), `r${n.rev}`, cites.length ? `${cites.length} 页` : '—'] }; });
    return M.table({ label: '解析覆盖', density: 'compact', min: 860, cols: 'minmax(0,1.1fr) 140px minmax(0,1.4fr) 48px 60px', head: ['文件', '覆盖状态', '说明', '版本', '被引用'], rows });
  }

  function row(s, mc) {
    const u = M.S.ui; const ro = !M.canWrite() || s.revoked;
    const sw = (key, label, dis, why) => {
      const b = K.switchBtn({ label: `${label}：${s.provider} ${s.project}`, checked: s[key] && !s.revoked, disabled: ro || dis, onToggle: (next, btn) => toggle(s, key, next, btn) });
      if (why && dis) b.title = why;
      return b;
    };
    const noRead = !s.read;
    return {
      key: s.id, fk: 'src-' + s.id, check: { checked: u.srcSel.has(s.id), label: '选择 ' + s.provider + ' ' + s.project, onChange: (v) => { if (v) u.srcSel.add(s.id); else u.srcSel.delete(s.id); M.render(); } },
      cells: [h('span', { class: 'mem-src' }, h('span', { class: 'mem-src-main' }, h('span', { class: 'hu-ellip' }, s.project), s.revoked ? M.badge('已撤销', 'danger') : null, s.dup ? M.badge('同名会话', 'info', s.dup) : null), h('span', { class: 'mem-muted hu-ellip' }, `${s.provider} · profile ${s.profile}${s.dup ? ' · ' + s.dup : ''}`)),
        String(s.sessions), sw('read', '读取', false), sw('retain', '留存原文', noRead, '先开启读取'), sw('extract', '提取', noRead, '先开启读取'), sw('wiki', 'Wiki', noRead, '先开启读取'), sw('model', '模型用途', noRead || !M.S.flags.modelConfigured, noRead ? '先开启读取' : '未配置模型'),
        h('span', { class: 'mem-muted' }, s.last),
        h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': `更多：${s.provider} ${s.project}`, onclick: (e) => K.menu(e.currentTarget, s.revoked ? [{ label: '重新授权…', icon: 'refresh', disabled: !M.canWrite(), onSelect: () => { s.revoked = false; M.toast('已重新授权，所有用途保持关闭，需逐项开启', { duration: 2600 }); M.render(); } }] : [{ label: '撤销此来源…', icon: 'ban', danger: true, disabled: !M.canWrite(), onSelect: () => M.dlgRevoke(s.id) }]) }, M.icon('more', 14))],
    };
  }

  async function toggle(s, key, next, btn) {
    btn.classList.add('is-busy'); await M.sleep(260); btn.classList.remove('is-busy');
    s[key] = next;
    if (key === 'read' && !next) { s.retain = s.extract = s.wiki = s.model = false; M.toast('已关闭读取：其余用途一并关闭，已确认记忆保留', { duration: 2600 }); }
    else if (key === 'retain' && !next) M.toast('已关闭留存：不再新增原文片段；已留存的片段保留，撤销来源时可清除', { duration: 3000 });
    else if (key === 'model' && next) M.toast('已允许发给模型：发送前后都会复核用途与撤销状态', { duration: 3000 });
    M.render();
  }
})();
