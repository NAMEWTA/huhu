/* Agent 接入：展示 MCP / CLI 入口、当前开放能力、最小用例（describe → search → read → 打开证据）与连接/权限/范围诊断。不改写外部客户端配置。 */
(function () {
  'use strict';
  const M = window.M; const h = M.h; const K = window.Kit;

  const CAPS = [
    ['knowledge.describe', '读取', '低', true], ['knowledge.search', '读取', '低', true], ['knowledge.read', '读取', '低', true], ['knowledge.context', '读取', '低', true],
    ['memory.search', '读取', '低', true], ['memory.read', '读取', '低', true], ['memory.remember', '写入', '中', false], ['memory.forget', '管理', '高', false],
    ['wiki.search', '读取', '低', true], ['wiki.read', '读取', '低', true], ['wiki.compile', '构建', '中', false],
  ];
  M.caps = () => { const S = M.S; if (!S.caps) S.caps = CAPS.map(([name, kind, risk, open]) => ({ name, kind, risk, open })); return S.caps; };

  M.viewAgent = function viewAgent() {
    const S = M.S; const u = S.ui; const caps = M.caps(); u.agentOut = u.agentOut || {};
    const p = M.principal();
    const cmd = (t) => h('pre', { class: 'mem-cmd hu-mono', tabindex: '0' }, t);
    const step = (n, title, cmdText, run, out) => h('li', { class: 'mem-ustep' }, h('div', { class: 'mem-ustep-h' }, h('span', { class: 'mem-n' }, String(n)), h('strong', null, title), h('span', { class: 'hu-grow' }), M.btn('试运行', { sm: true, icon: 'play', fk: 'ag-run-' + n, onclick: run })), cmd(cmdText), out ? h('pre', { class: 'mem-out hu-mono', 'aria-label': `步骤 ${n} 结果` }, out) : null);
    const body = h('div', { class: 'hu-page-body mem-scroll', 'data-scroll': 'agent' },
      M.alert('info', '这里只展示现有 MCP / CLI 配置入口与当前状态，不会改写外部客户端的配置。能力的开放与凭据在“设置 · 能力目录”里管理。'),
      h('div', { class: 'mem-gap' }),
      h('div', { class: 'mem-cards2' },
        h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, 'MCP'), h('span', { class: 'hu-end' }, M.badge('服务已开启', 'success'))), h('div', { class: 'hu-card-body mem-stack' }, M.kv([['端点', M.mono('http://127.0.0.1:47831/mcp')], ['凭据', '2 个客户端'], ['资源', M.mono('huhu://knowledge/index · huhu://memory/core')], ['提示词', M.mono('knowledge-bootstrap · memory-bootstrap')]]), M.table({ label: 'MCP 客户端', density: 'compact', cols: 'minmax(0,1fr) 110px', head: ['客户端', '最近使用'], rows: [['Claude Code · build-linux', '今天 09:12'], ['Codex · 本机', '昨天 22:40']].map(([a, b], i) => ({ key: String(i), cells: [a, b] })) }))),
        h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, 'CLI'), h('span', { class: 'hu-end' }, M.badge('独立于 MCP 开关', 'info'))), h('div', { class: 'hu-card-body mem-stack' }, cmd('huhu capabilities list --vault "$HUHU_VAULT_PATH" --json'), cmd('huhu call knowledge.describe --vault "$HUHU_VAULT_PATH" --json'), h('div', { class: 'mem-muted' }, 'CLI 与 MCP 共用同一套 schema、权限与回执；没有模型配置时，原文检索与读取仍可完成。')))),
      M.section('当前开放的能力', M.table({ label: '能力', density: 'compact', cols: 'minmax(0,1fr) 72px 56px 72px', head: ['能力', '类型', '风险', '开放'], rows: caps.map((c) => ({ key: c.name, cells: [M.mono(c.name), c.kind, M.badge(c.risk, c.risk === '高' ? 'danger' : c.risk === '中' ? 'warning' : null), K.switchBtn({ label: `开放 ${c.name}`, checked: c.open, disabled: !M.canWrite() || c.risk === '高', onToggle: (n, b) => { b.classList.add('is-busy'); setTimeout(() => { c.open = n; M.render(); }, 220); } })] })) }), h('div', { class: 'mem-muted' }, '高风险能力（遗忘、策略修改）单独开放，这里不提供开关。')),
      M.section('最小用例：describe → search → read → 打开证据', h('ol', { class: 'mem-ul mem-usteps' },
        step(1, '发现真实能力与获准范围', 'huhu call knowledge.describe --json', () => run(1), u.agentOut[1]),
        step(2, '有预算地搜索（原文 / Wiki / 记忆）', 'huhu call knowledge.search --input \'{"query":"桌面","view":"auto","limit":3}\' --json', () => run(2), u.agentOut[2]),
        step(3, '读取命中页', 'huhu call knowledge.read --input \'{"id":"<上一步第 1 条>"}\' --json', () => run(3), u.agentOut[3]),
        step(4, '打开准确来源', 'huhu call knowledge.read --input \'{"ref":"<引用>","evidence":true}\' --json', () => run(4), u.agentOut[4]))),
      M.section('连接、权限与范围诊断', h('div', { class: 'mem-row-actions' }, M.btn('运行诊断', { primary: true, icon: 'shield', fk: 'ag-diag', onclick: () => { u.agentDiag = diagnose(); M.render(); } })), u.agentDiag ? M.table({ label: '诊断结果', density: 'compact', cols: '120px 72px minmax(0,1fr)', head: ['检查项', '结果', '说明'], rows: u.agentDiag.map(([a, s, t], i) => ({ key: String(i), cells: [a, M.badge({ ok: '正常', warn: '注意', fail: '失败' }[s], { ok: 'success', warn: 'warning', fail: 'danger' }[s]), h('span', { class: 'hu-ellip' }, t)] })) }) : h('div', { class: 'mem-muted' }, '点击后逐项检查：服务、凭据、工具开放、主体范围、用途授权、索引与模型。')));
    return h('div', { class: 'mem-listwrap' }, h('div', { class: 'mem-main' }, body));
  };

  function run(n) {
    const S = M.S; const u = S.ui; const caps = M.caps(); const p = M.principal();
    if (n === 1) u.agentOut[1] = JSON.stringify({ vault: S.vault.name, readOnly: S.vault.readOnly, scopes: p.scopes.map((id) => (id === 'user' ? '个人偏好' : M.SCOPES[id].label)), views: ['auto', 'raw', 'wiki', 'memory'], tools: caps.filter((c) => c.open).map((c) => c.name), freshness: ['required', 'allow_stale'], budget: { limit: 20, maxChars: 8000 }, model: S.flags.modelConfigured ? 'configured' : 'unconfigured', hint: '先 search，再 read；需要原句时打开 evidence' }, null, 1);
    if (n === 2) {
      if (!caps.find((c) => c.name === 'knowledge.search').open) { u.agentOut[2] = 'PLUGIN_DISABLED：knowledge.search 未开放。请在能力目录中开放后重试。'; M.render(); return; }
      const r = M.runSearch('桌面', Object.assign({}, S.ui.searchOpts, { view: 'auto' })); u.agentRun = r;
      u.agentOut[2] = JSON.stringify({ route: r.route.lanes.map(([t, c]) => `${t}:${c}`), hits: r.hits.slice(0, 3).map((e) => ({ id: e.d.id, kind: e.d.kind, title: e.d.title, lanes: e.lanes, freshness: e.d.stale ? 'stale' : 'fresh' })), index: r.index, relaxed: r.relaxed }, null, 1);
    }
    if (n === 3) { const r = u.agentRun; if (!r || !r.hits.length) { u.agentOut[3] = '先运行步骤 2。'; M.render(); return; } const d = r.hits[0].d; u.agentOut[3] = JSON.stringify({ id: d.id, kind: d.kind, title: d.title, text: d.text.slice(0, 120), revision: d.rev || (d.page && d.page.rev) || (d.note && d.note.rev) || null, refs: d.page ? d.page.blocks.flatMap((b) => b.refs).slice(0, 3) : undefined }, null, 1); }
    if (n === 4) {
      const r = u.agentRun; const d = r && r.hits.map((e) => e.d).find((x) => x.ev || x.mem); if (!d) { u.agentOut[4] = '先运行步骤 2、3，并选取带证据的命中。'; M.render(); return; }
      const ev = d.ev || M.evOf((d.mem.sources || [])[0]); if (!ev) { u.agentOut[4] = '这条命中没有来源原句。'; M.render(); return; }
      u.agentOut[4] = `已打开：${ev.kind === 'note' ? ev.path : `${ev.provider} · ${ev.session} · ${ev.eventId}`}`; M.render(); K.dialog({ title: '证据原句（打开准确来源）', main: M.evidenceCard(ev), primary: null }); return;
    }
    M.render();
  }
  function diagnose() {
    const S = M.S; const p = M.principal(); const caps = M.caps(); const open = caps.filter((c) => c.open).length; const stale = S.wiki.filter((w) => w.status !== 'fresh').length;
    return [
      ['MCP 服务', 'ok', '已开启，端点可达（127.0.0.1:47831）'], ['凭据', 'ok', '2 个客户端凭据有效，未过期'],
      ['工具开放', open ? (open < 8 ? 'warn' : 'ok') : 'fail', `${open}/${caps.length} 个能力已开放${caps.find((c) => c.name === 'knowledge.search' && !c.open) ? '；knowledge.search 未开放' : ''}`],
      ['主体与范围', p.scopes.length ? 'ok' : 'fail', p.scopes.length ? `当前主体可用范围：${p.scopes.map((id) => (id === 'user' ? '个人偏好' : M.SCOPES[id].label)).join('、')}（工具开放、主体、用途取交集）` : '当前主体没有任何记忆范围，所有读取会返回“不存在或无权访问”'],
      ['用途授权', S.scopes[0].export ? 'ok' : 'warn', `recall / extract / wiki 已开；export ${S.scopes[0].export ? '已开' : '关闭（外部导出会被拒绝）'}`],
      ['索引', S.flags.indexLag ? 'warn' : 'ok', S.flags.indexLag ? '落后 2 条提交，检索为 partial' : 'commitSeq = indexedSeq'],
      ['模型', S.flags.modelConfigured ? 'ok' : 'warn', S.flags.modelConfigured ? '已配置' : '未配置：Wiki 不能更新，搜索回退到原文；describe / search / read 仍可完成'],
      ['Wiki 新鲜度', stale ? 'warn' : 'ok', stale ? `${stale} 页待更新：freshness=required 时不会作为当前结论返回` : '全部页面最新'],
    ];
  }
})();
