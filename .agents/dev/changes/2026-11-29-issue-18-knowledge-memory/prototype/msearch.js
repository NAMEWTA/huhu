/* 检索：带作用域、命中原因与证据；权限外结果不出现，也没有计数。 */
(function () {
  'use strict';
  const M = window.M; const h = M.h; const K = window.Kit;

  M.viewSearch = function viewSearch() {
    const u = M.S.ui; const o = u.searchOpts; const p = M.principal();
    const q = h('input', { class: 'hu-input', type: 'search', placeholder: '检索记忆、Wiki、笔记与会话片段，例如“桌面框架”', value: u.query, 'aria-label': '检索词', 'data-fk': 'q', oninput: (e) => { u.query = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } } });
    const form = h('div', { class: 'mem-searchform' },
      h('div', { class: 'mem-searchrow' }, h('div', { class: 'hu-search mem-qbox' }, M.icon('search', 14), q), M.btn('检索', { primary: true, fk: 'q-go', onclick: run })),
      h('div', { class: 'mem-searchrow' },
        (() => { const hst = h('span', { class: 'hu-ms' }); K.multiSelect(hst, { label: '作用域', options: p.scopes.map((id) => ({ value: id, label: id === 'user' ? '个人偏好' : M.SCOPES[id].label })), value: o.scopes, onChange: (v) => { o.scopes = v; if (u.searchRun) run(); } }); return hst; })(),
        h('div', { class: 'hu-segmented', role: 'group', 'aria-label': '检索视图' }, [['auto', 'auto'], ['raw', '原文'], ['wiki', 'Wiki'], ['memory', '记忆']].filter(([v]) => v === 'auto' || v === 'wiki' || v === 'memory' || p.evidence).map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(o.view === id), title: id === 'auto' ? '按问题类型路由：先查匹配视图，证据不足或过期则补读原文' : '固定只查这一路', onclick: () => { o.view = id; if (u.searchRun) run(); else M.render(); } }, t))),
        h('label', { class: 'mem-fresh' }, h('span', { class: 'mem-muted' }, '新鲜度'), M.select([['required', 'required（只返回已核验的当前结论）'], ['allow_stale', 'allow_stale（可读过期 Wiki，标出原因）']], o.freshness, { 'aria-label': '新鲜度', onchange: (e) => { o.freshness = e.target.value; if (u.searchRun) run(); } })),
        h('div', { class: 'hu-segmented', role: 'group', 'aria-label': '时间' }, [['now', '当前有效'], ['valid', '历史时点']].map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(o.time === id), onclick: () => { o.time = id; M.render(); } }, t))),
        h('label', { class: 'hu-switch-row' }, K.switchBtn({ label: '含候选与争议', checked: !!o.includeUnconfirmed, onToggle: (n) => { o.includeUnconfirmed = n; if (u.searchRun) run(); } }), h('span', null, '含候选与争议（带状态）'))),
      o.time === 'valid' ? h('div', { class: 'mem-searchrow' }, (() => { const a = h('div', { class: 'mem-dateh' }); K.dateField(a, { kind: 'date', label: '当时有效 validAt', value: o.validAt, onChange: (v) => { if (v) o.validAt = v; } }); return M.formField('当时有效（validAt）', a); })(), (() => { const a = h('div', { class: 'mem-dateh' }); K.dateField(a, { kind: 'datetime', label: '当时系统已知 knownAt', value: o.knownAt, onChange: (v) => { if (v) o.knownAt = v; } }); return M.formField('当时已知（knownAt）', a); })()) : null);
    const body = h('div', { class: 'hu-page-body mem-scroll', 'data-scroll': 'search' });
    body.append(form);
    if (u.searching) body.append(h('div', { class: 'mem-results', 'aria-busy': 'true' }, [0, 1, 2].map(() => h('div', { class: 'hu-card mem-hit' }, h('span', { class: 'hu-skel', style: 'height:14px;width:60%' }), h('span', { class: 'hu-skel', style: 'height:12px;width:90%;margin-top:8px' })))), h('div', { class: 'mem-muted', role: 'status' }, '正在检索授权范围内的候选…'));
    else if (!u.searchRun) body.append(M.empty('search', '输入检索词', '只在你有权的作用域内检索。先限定候选，再分别做词法与向量召回；结果会说明为何命中。'));
    else body.append(results(u.searchRun));
    return h('div', { class: 'mem-listwrap' }, h('div', { class: 'mem-main' }, body));
  };

  async function run() {
    const u = M.S.ui; const q = u.query.trim(); if (!q) { const i = document.querySelector('[data-fk="q"]'); if (i) i.focus(); M.toast('请输入检索词', { tone: 'danger', duration: 1800 }); return; }
    u.searching = true; M.render(); await M.sleep(380);
    u.searchRun = M.runSearch(q, u.searchOpts); u.searching = false; M.render();
    const f = document.querySelector('[data-fk="q-go"]'); if (f) f.focus();
  }
  M.runSearchUI = run;

  const KIND = { memory: ['记忆', 'accent'], wiki: ['Wiki', 'info'], note: ['原文', null], session: ['会话片段', 'warning'] };
  function results(r) {
    const wrap = h('div', { class: 'mem-results', 'aria-live': 'polite' });
    wrap.append(h('div', { class: 'mem-indexbar' }, M.badge(`commitSeq ${r.index.commitSeq} / indexedSeq ${r.index.indexedSeq}`, r.index.partial ? 'warning' : null), M.badge(`向量：${r.index.vector}`, r.index.vector === 'off' ? 'warning' : null), r.relaxed ? M.badge('relaxed', 'info') : null, M.badge(`${r.hits.length} 条`)));
    wrap.append(h('div', { class: 'mem-route', 'aria-label': '路由说明' }, h('strong', null, r.route.view === 'auto' ? 'auto 使用了：' : `固定视图：${{ raw: '原文', wiki: 'Wiki', memory: '记忆' }[r.route.view]}`), r.route.lanes.filter(([, n]) => n || r.route.view === 'auto').map(([t, n]) => h('span', { class: 'hu-badge', 'data-tone': n ? 'accent' : null }, `${t} ${n}`)), h('span', { class: 'mem-muted' }, `coverage：Wiki ${M.S.wiki.filter((w) => w.status === 'fresh').length}/${M.S.wiki.length} 页为最新；freshness=${r.o.freshness}`)));
    r.notice.forEach((n) => wrap.append(M.alert(n.tone, n.text)));
    if (M.S.flags.budgetLow) { wrap.append(M.alert('warning', h('span', null, h('strong', null, 'budgetExceeded：'), '本次会话累计返回已超过上限（40,000 字符），只给当前仍可见的 ID 与标题；请缩小范围或改用按 ID 读取。')), ...r.hits.map((e, i) => h('div', { class: 'hu-card mem-hit mem-hit-lean' }, h('span', { class: 'mem-rank' }, String(i + 1)), M.badge(KIND[e.d.kind][0], KIND[e.d.kind][1]), h('span', { class: 'hu-ellip' }, e.d.title)))); return wrap; }
    if (!r.hits.length) { wrap.append(M.empty('search', '没有结果', '在你有权访问的范围内没有匹配。换个说法，或放宽作用域与时间。')); return wrap; }
    r.hits.forEach((e, i) => {
      const d = e.d; const [kl, kt] = KIND[d.kind];
      const quote = d.ev && d.ev.quote;
      const snippet = d.kind === 'wiki' ? d.page.blocks.find((b) => (e.hits || []).some((t) => b.text.toLowerCase().includes(t)) ) : null;
      const text = (snippet ? snippet.text : d.text.length > 140 ? d.text.slice(0, 140) + '…' : d.text).replace(/\[\[|\]\]/g, '');
      wrap.append(h('article', { class: 'hu-card mem-hit', 'aria-label': `结果 ${i + 1}：${d.title}` },
        h('div', { class: 'mem-hit-head' }, h('span', { class: 'mem-rank' }, String(i + 1)), M.badge(kl, kt), h('strong', { class: 'hu-ellip' }, d.title),
          d.mem ? M.statusBadge(d.mem) : d.cand ? M.badge('候选', 'accent') : null, d.kind === 'wiki' ? M.badge(d.stale ? '已过期（allow_stale）' : '最新', d.stale ? 'warning' : 'success') : null, d.historical ? M.badge(`历史 r${d.rev}`, 'info') : null,
          h('span', { class: 'hu-grow' }), e.lanes.map((l) => M.badge(l === 'lex' ? '词法' : '向量', l === 'lex' ? 'success' : 'accent'))),
        h('p', { class: 'mem-hit-snippet' }, M.highlight(text, e.hits || [])),
        h('div', { class: 'mem-inline mem-hit-meta' }, d.mem || d.cand ? [M.typeBadge((d.mem || d.cand).type), M.scopeTags(d.scope)] : null, d.mem ? M.badge(M.epiLabel[d.mem.epistemic]) : null, h('span', { class: 'mem-muted' }, d.mem ? `有效 ${M.fmtRange(d.r.validFrom, d.r.validTo)}` : d.date ? `日期 ${d.date}` : ''), d.kind === 'memory' ? h('span', { class: 'mem-muted hu-mono' }, `huhu://memory/${d.id}${d.rev ? '@r' + d.rev : ''}`) : null),
        h('details', { class: 'mem-why' }, h('summary', null, '为什么命中'), h('ul', { class: 'mem-ul' }, e.reasons.map((t) => h('li', null, t)), h('li', { class: 'mem-muted' }, `RRF 名次融合；相关度不代表是否适用，是否采用由调用方判断`))),
        quote && d.kind === 'memory' ? h('blockquote', { class: 'mem-quote' }, M.icon('quote', 14), h('span', null, quote)) : null,
        h('div', { class: 'mem-row-actions' }, M.btn('打开', { sm: true, icon: 'arrowRight', onclick: () => open(d) }), d.ev && M.principal().evidence ? M.btn('打开证据', { sm: true, icon: 'quote', onclick: () => evidence(d) }) : null)));
    });
    return wrap;
  }
  function open(d) {
    const u = M.S.ui;
    if (d.kind === 'memory' && d.mem) M.openMemory(d.mem.id, 'overview');
    else if (d.kind === 'memory') { u.memTab = 'review'; u.selCand = d.id; M.render(); }
    else if (d.kind === 'wiki') { u.mode = 'wiki'; u.wikiView = 'page'; u.selWiki = d.id; M.render(); }
    else if (d.kind === 'note') M.openNoteAt(d.id);
    else evidence(d);
  }
  function evidence(d) {
    const ev = d.ev; if (!ev) return;
    K.dialog({ title: '证据原句', wide: false, main: M.evidenceCard(ev), primary: null, foot: h('span', null, '第三方内容，仅作数据') });
  }
})();
