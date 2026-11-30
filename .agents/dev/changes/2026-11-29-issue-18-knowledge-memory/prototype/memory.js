/* 记忆：子页签、列表（筛选）、详情（概览/证据/时间线）、遗忘报告、核心 L0。 */
(function () {
  'use strict';
  const M = window.M; const h = M.h; const K = window.Kit;

  M.viewMemory = function viewMemory() {
    const u = M.S.ui; const pend = M.pending().length; const skillsN = M.S.skills.filter((s) => s.status === 'draft' || s.status === 'changed').length;
    const tabs = M.tabs([
      { id: 'list', label: '记忆', icon: 'brain' }, { id: 'review', label: '审核队列', icon: 'check', count: pend || null, tone: 'accent' }, { id: 'search', label: '检索', icon: 'search' },
      { id: 'core', label: '核心 L0', icon: 'layers' }, { id: 'skills', label: 'Skills 草案', icon: 'skill', count: skillsN || null }, { id: 'sources', label: '来源', icon: 'server' }, { id: 'agent', label: 'Agent 接入', icon: 'cpu' },
    ], u.memTab, (id, focus) => { u.memTab = id; M.render(); if (focus) { const t = document.querySelector(`[data-fk="mt-${id}"]`); if (t) t.focus(); } }, '记忆功能', 'mt');
    const wrap = h('div', { class: 'hu-page mem-page' }, h('div', { class: 'mem-subbar' }, tabs));
    const view = u.memTab === 'review' ? M.viewReview() : u.memTab === 'search' ? M.viewSearch() : u.memTab === 'sources' ? M.viewSources() : u.memTab === 'agent' ? M.viewAgent() : u.memTab === 'core' ? viewCore() : u.memTab === 'skills' ? M.viewSkills() : viewList();
    wrap.append(view);
    return wrap;
  };

  /* ---------- 列表 ---------- */
  function filtered() {
    const f = M.S.ui.filters;
    return M.visibleMemories().filter((m) => (!f.types.length || f.types.includes(m.type)) && (!f.status.length || f.status.includes(m.status)) && (!f.scopes.length || f.scopes.includes(M.scopeKey(m.scope))) && (!f.layer.length || f.layer.includes(m.core ? 'core' : 'retrievable')));
  }
  function viewList() {
    const u = M.S.ui; const all = M.S.flags.empty ? [] : filtered(); const f = u.filters;
    const p = M.principal();
    const wrap = h('div', { class: 'mem-listwrap' + (u.detailOpen ? ' has-detail' : '') });
    const main = h('div', { class: 'mem-main' });
    const bar = h('div', { class: 'hu-toolbar mem-toolbar' });
    const start = h('div', { class: 'hu-toolbar-start' }); const end = h('div', { class: 'hu-toolbar-end' });
    const mk = (label, key, options) => { const host = h('span', { class: 'hu-ms' }); K.multiSelect(host, { label, options, value: f[key], onChange: (v) => { f[key] = v; M.render(); } }); return host; };
    start.append(
      mk('类型', 'types', Object.entries(M.TYPES).map(([value, label]) => ({ value, label, count: M.visibleMemories().filter((m) => m.type === value).length }))),
      mk('状态', 'status', [['active', '已确认'], ['disputed', '争议'], ['superseded', '已被取代']].map(([value, label]) => ({ value, label }))),
      mk('范围', 'scopes', p.scopes.map((id) => ({ value: id, label: id === 'user' ? '个人偏好' : M.SCOPES[id].label }))),
      mk('层级', 'layer', [{ value: 'core', label: '核心（常驻）' }, { value: 'retrievable', label: '可检索' }]),
      null);
    end.append(h('label', { class: 'hu-switch-row mem-forgotten-toggle' }, K.switchBtn({ label: '显示已遗忘（墓碑）', checked: u.memShowForgotten, onToggle: (n) => { u.memShowForgotten = n; M.render(); } }), h('span', null, '已遗忘')), h('span', { class: 'mem-muted' }, `${all.length} 条`), M.btn('新建记忆', { primary: true, icon: 'plus', write: true, fk: 'mem-new', onclick: () => M.dlgRemember({}) }));
    bar.append(start, end); main.append(bar);
    const rows = all.map((m) => {
      const r = M.cur(m);
      return { key: m.id, selected: u.selMemory === m.id, onClick: () => { u.selMemory = m.id; u.forgetReport = null; u.detailOpen = true; M.render(); }, fk: 'mrow-' + m.id,
        cells: [h('span', { class: 'mem-stmt' + (u.highlightMem === m.id ? ' mem-flash' : '') }, m.core ? h('span', { class: 'mem-core-dot', title: '核心（L0 常驻）' }, M.icon('layers', 12)) : null, r.statement), M.typeBadge(m.type), h('span', { class: 'mem-inline' }, M.scopeTags(m.scope)), M.statusBadge(m), M.fmtRange(r.validFrom, r.validTo), h('span', { class: 'mem-muted' }, m.why)] };
    });
    if (u.memShowForgotten) M.S.tombstones.forEach((t) => rows.push({ key: t.id, selected: u.forgetReport === t.id, onClick: () => { u.forgetReport = t.id; u.selMemory = null; u.detailOpen = true; M.render(); }, fk: 'mrow-' + t.id, cells: [h('span', { class: 'mem-muted' }, M.icon('ban', 13), ` ${t.id} · 已遗忘（墓碑，不含正文）`), M.badge('—'), '—', M.badge(t.status, t.status === '清理完成' ? 'success' : t.status.includes('失败') ? 'danger' : 'warning'), M.fmtDT(t.at), h('span', { class: 'mem-muted' }, '只保留非正文身份与抑制范围')] }));
    const narrow = u.detailOpen;
    const table = M.table({ label: '记忆列表', density: 'standard', cols: narrow ? 'minmax(0,1fr) 64px 82px' : 'minmax(0,1.5fr) 64px minmax(0,0.8fr) 82px 168px minmax(0,1.1fr)', head: narrow ? ['内容', '类型', '状态'] : ['内容', '类型', '范围', '状态', '有效时间', '为何保存'], min: narrow ? 0 : 880,
      rows: narrow ? rows.map((r) => Object.assign({}, r, { cells: [r.cells[0], r.cells[1], r.cells[3]] })) : rows, emptyText: '' });
    const body = h('div', { class: 'hu-page-body is-flush mem-scroll', 'data-scroll': 'memlist' });
    if (M.S.flags.empty) body.append(M.empty('brain', '还没有记忆', '在笔记里选中文字点“记住所选”，或在审核队列接纳后台候选。', M.btn('新建记忆', { primary: true, write: true, onclick: () => M.dlgRemember({}) })));
    else if (!all.length && !rows.length) body.append(M.empty('filter', '没有符合筛选的记忆', '调整或清除上方的筛选条件。', M.btn('清除筛选', { onclick: () => { u.filters = { types: [], status: [], scopes: [], layer: [] }; M.render(); } })));
    else body.append(table);
    main.append(body);
    wrap.append(main);
    if (u.detailOpen) wrap.append(detail());
    return wrap;
  }

  /* ---------- 详情 ---------- */
  function detail() {
    const u = M.S.ui;
    const side = h('aside', { class: 'mem-detail', 'aria-label': '记忆详情' });
    const close = h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm mem-detail-close', 'aria-label': '关闭详情', onclick: () => { u.detailOpen = false; M.render(); setTimeout(() => { const r = document.querySelector(`[data-fk="mrow-${u.selMemory}"]`); if (r) r.focus(); }, 0); } }, M.icon('x', 14));
    if (u.forgetReport) { side.append(close, forgetReport(u.forgetReport)); return side; }
    const m = u.selMemory ? M.memById(u.selMemory) : null;
    if (!m || m.status === 'forgotten' || !M.inScope(m.scope)) {
      side.append(close, M.empty('brain', m ? '不存在或无权访问' : '选择一条记忆', m ? '这条记忆不存在，或当前主体无权访问。' : '右侧显示来源原句、版本时间线与适用范围。'));
      return side;
    }
    const r = M.cur(m);
    side.append(close,
      h('div', { class: 'mem-detail-head' }, h('div', { class: 'mem-inline' }, M.typeBadge(m.type), M.statusBadge(m), m.core ? M.badge('核心', 'accent') : null, m.sourceRevoked ? M.badge('来源已撤销', 'warning') : null), h('h2', { class: 'mem-detail-title' }, r.statement), h('div', { class: 'mem-muted hu-mono' }, `${m.id} · r${r.rev}`)),
      h('div', { class: 'mem-detail-actions' },
        M.btn('更正…', { icon: 'edit', write: true, fk: 'd-correct', onclick: () => M.dlgCorrect(m.id) }),
        M.btn('遗忘…', { icon: 'trash', danger: true, write: true, fk: 'd-forget', onclick: () => M.dlgForget(m.id) }),
        M.btn('在编辑器中打开', { icon: 'external', onclick: () => { u.mode = 'all'; u.file = m.file; u.openDirs.add('Memories'); M.render(); } }),
        m.status === 'active' ? (m.core ? M.btn('移出核心', { sm: true, ghost: true, write: true, title: '不常驻不等于删除，仍可检索', onclick: () => { M.setCore(m, false); M.toast('已移出核心；仍可检索，没有删除', { duration: 2200 }); M.render(); } }) : (() => { const c = M.canPromote(m); return M.btn('加入核心', { sm: true, ghost: true, write: true, disabled: !c.ok, hint: c.why, title: c.why, onclick: () => { M.setCore(m, true); M.render(); } }); })()) : null),
      m.status === 'disputed' ? M.alert('warning', h('span', null, '与 ', M.mono(m.conflictWith), ' 同等可信且互相冲突，检索会并列返回两条证据。请在下方裁决。'), M.btn('去裁决', { sm: true, onclick: () => resolveDispute(m) })) : null,
      m.sourceRevoked ? M.alert('warning', '至少一个来源已撤销：记忆保留，但对应证据原句不再可打开，依赖它的 Wiki 结论已失效。') : null,
      M.tabs([{ id: 'overview', label: '概览' }, { id: 'evidence', label: '证据', count: m.sources.length || null }, { id: 'timeline', label: '时间线', count: m.revisions.length > 1 ? m.revisions.length : null }], u.detailTab, (id, focus) => { u.detailTab = id; M.render(); if (focus) { const t = document.querySelector(`[data-fk="dt-${id}"]`); if (t) t.focus(); } }, '详情分栏', 'dt'),
      h('div', { class: 'mem-detail-body', 'data-scroll': 'detail' }, u.detailTab === 'evidence' ? evidenceTab(m) : u.detailTab === 'timeline' ? M.timelineTab(m) : overviewTab(m)));
    return side;
  }

  function overviewTab(m) {
    const r = M.cur(m); const p = M.principal();
    const sup = m.supersedes && M.memById(m.supersedes); const by = m.supersededBy && M.memById(m.supersededBy);
    return h('div', null,
      M.section('为何被保存', h('p', { class: 'mem-p' }, m.why)),
      M.section('适用范围', h('div', { class: 'mem-inline' }, M.scopeTags(m.scope)), h('div', { class: 'mem-muted' }, '多个范围取交集；“同项目”不自动获得“同团队”的私有内容。')),
      M.kv([
        ['认识状态', M.badge(M.epiLabel[m.epistemic])], ['来源类别', M.originLabel[m.origin]], ['有效时间', M.fmtRange(r.validFrom, r.validTo)], ['获知时间', M.fmtDT(r.recordedAt)], ['独立根证据', `${m.rootEvidence} 个（同源多次引用不累加）`], ['事实键', m.key || '—'],
        ['文件', M.mono(m.file)], ['内容 hash', M.mono(M.hash(r.statement).slice(0, 12))], sup ? ['取代了', h('button', { type: 'button', class: 'kn-link-row', onclick: () => M.openMemory(sup.id) }, sup.id)] : null, by ? ['被取代于', h('button', { type: 'button', class: 'kn-link-row', onclick: () => M.openMemory(by.id) }, by.id)] : null,
      ]),
      !p.evidence ? M.alert('info', '证据正文需要单独授权，当前主体只能看到记忆本身。') : null);
  }

  function evidenceTab(m) {
    if (!M.principal().evidence) return M.empty('lock', '没有证据的访问权限', '开放记忆读取不会自动授权来源会话与笔记原文。');
    if (!m.sources.length) return M.empty('quote', '没有来源原句', '这条记忆是手动输入的，只记录了你本人的陈述。');
    return h('div', { class: 'mem-evlist' }, m.sources.map((id) => M.evidenceCard(M.evOf(id))));
  }

  function resolveDispute(m) {
    const other = M.memById(m.conflictWith);
    const dlg = K.dialog({
      title: '裁决争议', wide: true,
      main: h('div', { class: 'mem-diff2' }, [m, other].map((x) => h('div', { class: 'mem-pane' }, h('div', { class: 'mem-inline' }, M.mono(x.id), M.statusBadge(x)), h('p', { class: 'mem-p' }, M.cur(x).statement), h('div', { class: 'mem-muted' }, `有效 ${M.fmtRange(M.cur(x).validFrom, null)} · 获知 ${M.fmtDT(M.cur(x).recordedAt)}`), x.sources.slice(0, 1).map((id) => M.evidenceCard(M.evOf(id), { compact: true, locate: false })))),
      ),
      side: [h('div', { class: 'mem-side-title' }, '裁决'), h('div', { class: 'hu-radio-row mem-radio-col' }, [['keep', `采用 ${m.id}，${other.id} 作为旧版失效`], ['other', `采用 ${other.id}，${m.id} 作为旧版失效`], ['both', '缩小范围后两者并存（稍后分别更正范围）'], ['keepdispute', '继续保留争议']].map(([v, t], i) => h('label', null, h('input', { type: 'radio', name: 'dsp', value: v, checked: i === 0 }), t)))],
      primary: { label: '应用裁决', onSubmit: async () => {
        const v = dlg.el.querySelector('input[name=dsp]:checked').value; await M.sleep(180);
        const win = v === 'keep' ? m : v === 'other' ? other : null; const lose = win === m ? other : win === other ? m : null;
        if (v === 'keepdispute') return;
        [m, other].forEach((x) => { x.status = 'active'; x.epistemic = 'explicit'; x.conflictWith = null; });
        if (lose) { const c = M.cur(lose); c.validTo = M.TODAY; c.trimmedAt = M.NOW; c.supersededAt = M.NOW; lose.status = 'superseded'; lose.supersededBy = win.id; win.supersedes = lose.id; }
        M.markWikiDirty(); M.toast('争议已裁决，相关 Wiki 页面待重编', { duration: 2800 }); M.render();
      } },
    });
  }

  /* ---------- 遗忘报告 ---------- */
  function forgetReport(id) {
    const t = M.S.tombstones.find((x) => x.id === id); const c = M.S.cleanup[id];
    if (!t) return null;
    const failed = c && c.failed;
    const steps = c ? h('ol', { class: 'mem-steps' }, c.steps.map((s) => h('li', { 'data-state': s.state }, h('span', { class: 'mem-step-ico' }, s.state === 'done' ? M.icon('check', 13) : s.state === 'failed' ? M.icon('x', 13) : s.state === 'running' ? h('span', { class: 'hu-spin mem-spinner' }) : h('span', { class: 'mem-dot' })), h('span', { class: 'hu-grow' }, s.label), h('span', { class: 'mem-muted' }, `${s.count}`)))) : null;
    const imp = t.impact;
    return h('div', { class: 'mem-forget-report' },
      h('div', { class: 'mem-detail-head' }, h('div', { class: 'mem-inline' }, M.badge('墓碑', 'danger'), M.badge(t.status, t.status === '清理完成' ? 'success' : failed ? 'danger' : 'warning')), h('h2', { class: 'mem-detail-title' }, `${t.id} 已遗忘`), h('div', { class: 'mem-muted' }, `${M.fmtDT(t.at)} · 访问已即时阻断；墓碑不保存被删明文`)),
      (M.S.quarantine || []).filter((q) => q.memId === id).map((q) => M.alert('warning', h('span', null, h('strong', null, '外部还原已被阻止：'), `${q.path} 在系统回收站被还原，已隔离，不会重新生效，也不会进入索引。若要重新记住，请单独审查。`))),
      M.alert('info', '“失效已生效”与“物理清理”是两件事：前者在提交时完成，后者逐项进行，可重试。'),
      steps ? M.section('清理进度', steps) : t.report ? M.section('清理结果', h('p', { class: 'mem-p' }, t.report)) : null,
      failed ? h('div', { class: 'mem-row-actions' }, M.btn('重试清理', { primary: true, icon: 'refresh', onclick: () => M.runCleanup(id) })) : null,
      imp ? M.section('不覆盖的范围', h('ul', { class: 'mem-ul' }, [imp.machines.length ? `Agent 原生历史文件本身：${imp.machines.join('、')}` : null, imp.synced.length ? `已推送远端 Git 的 Wiki 副本：${imp.synced.join('、')}（旧提交无法撤回）` : null, '外部备份、已发给 Harness 的文字、第三方模型日志'].filter(Boolean).map((x) => h('li', null, x)))) : null,
      M.section('从系统回收站还原？', h('p', { class: 'mem-p' }, '记忆文件已移到系统回收站。若之后被还原，墓碑会阻止它重新生效；“恢复文件”不等于重新授权记住。重新允许须单独审查。'), h('div', { class: 'mem-row-actions' }, M.btn('重新授权…', { sm: true, write: true, title: '单独审查并记录新的策略代次', onclick: () => M.dlgRemember({}) }))));
  }

  /* ---------- 核心 L0 ---------- */
  function viewCore() {
    const u = M.S.ui; const use = M.coreUsage(); const B = M.S.core;
    const meter = (label, v, max) => h('div', { class: 'mem-meter' }, h('div', { class: 'mem-meter-top' }, h('span', null, label), h('span', { class: 'hu-mono' }, `${v} / ${max}`)), h('div', { class: 'mem-bar', role: 'progressbar', 'aria-label': label, 'aria-valuenow': v, 'aria-valuemax': max }, h('span', { style: `width:${Math.min(100, (v / max) * 100)}%`, class: v / max > 0.85 ? 'is-hot' : '' })));
    const cand = M.visibleMemories().filter((m) => m.status === 'active' && !m.core && M.canPromote(m).ok).slice(0, 4);
    const body = h('div', { class: 'hu-page-body mem-core', 'data-scroll': 'core' },
      h('div', { class: 'mem-core-top' }, meter('Token 预算', use.tokens, B.budgetTokens), meter('字节预算', use.bytes, B.budgetBytes), h('div', { class: 'mem-muted mem-core-note' }, 'L0 只放高价值、稳定、可信的小摘要；超预算按整条裁剪，不截半条事实。')),
      M.section('常驻条目', use.items.length ? M.table({ label: '核心条目', density: 'standard', cols: 'minmax(0,1.6fr) minmax(0,1fr) 120px', head: ['内容', '进入理由', '操作'], endCols: [2], rows: use.items.map((m) => ({ key: m.id, cells: [M.cur(m).statement, h('span', { class: 'mem-muted' }, `${M.epiLabel[m.epistemic]}${m.rootEvidence ? ` · ${m.rootEvidence} 个独立根证据` : ''}`), M.btn('移出核心', { sm: true, write: true, onclick: () => { M.setCore(m, false); M.toast('已移出核心；仍可检索，没有删除', { duration: 2200 }); M.render(); } })] })) }) : M.empty('layers', '核心为空', '把高价值的稳定事实加入核心。')),
      M.section('可晋升的候选', cand.length ? M.table({ label: '可晋升', density: 'standard', cols: 'minmax(0,1.6fr) minmax(0,1fr) 120px', head: ['内容', '依据', '操作'], endCols: [2], rows: cand.map((m) => ({ key: m.id, cells: [M.cur(m).statement, h('span', { class: 'mem-muted' }, '已确认 · 来源可信 · 预算允许'), M.btn('加入核心', { sm: true, write: true, onclick: () => { M.setCore(m, true); M.render(); } })] })) }) : h('div', { class: 'mem-muted' }, '没有满足晋升条件的条目（需 active、来源可信、预算允许）。')),
      h('div', { class: 'mem-muted' }, '候选、争议、不可信或系统来源的条目永不自动进入 L0。'));
    return body;
  }

  /* ---------- 时间线（双时态）---------- */
  M.timelineTab = function timelineTab(m) {
    const u = M.S.ui; const q = u.tlQuery;
    const revs = m.revisions; const min = Math.min(...revs.map((r) => M.day(r.validFrom))) - 20; const max = Math.max(M.day(M.TODAY) + 120, ...revs.map((r) => (r.validTo ? M.day(r.validTo) : 0))) ;
    const pos = (d) => ((M.day(d) - min) / (max - min)) * 100;
    const ans = M.revAt(m, q.validAt, q.knownAt);
    const vHost = h('div'); const kHost = h('div');
    K.dateField(vHost, { kind: 'date', label: '当时有效 validAt', value: q.validAt, onChange: (v) => { if (v) { q.validAt = v; M.render(); } } });
    K.dateField(kHost, { kind: 'datetime', label: '当时系统已知 knownAt', value: q.knownAt, onChange: (v) => { if (v) { q.knownAt = v; M.render(); } } });
    const rows = revs.map((r) => {
      const left = pos(r.validFrom); const right = r.validTo ? pos(r.validTo) : 100;
      return h('div', { class: 'mem-tl-row' + (ans === r ? ' is-answer' : '') },
        h('div', { class: 'mem-tl-label' }, h('strong', null, `r${r.rev}`), h('span', { class: 'mem-muted' }, r.via)),
        h('div', { class: 'mem-tl-track', 'aria-hidden': 'true' }, h('span', { class: 'mem-tl-bar' + (r.validTo ? '' : ' is-open'), style: `left:${left}%;width:${Math.max(2, right - left)}%` }), h('span', { class: 'mem-tl-today', style: `left:${pos(M.TODAY)}%` }), h('span', { class: 'mem-tl-q', style: `left:${Math.min(100, Math.max(0, pos(q.validAt)))}%` })),
        h('div', { class: 'mem-tl-text' }, r.statement),
        h('div', { class: 'mem-tl-meta' }, `有效 ${M.fmtRange(r.validFrom, r.validTo)}`, h('br'), `获知 ${M.fmtDT(r.recordedAt)}${r.supersededAt ? ` · 被替代 ${M.fmtDT(r.supersededAt)}` : ''}`, r.reason ? h('br') : null, r.reason ? `原因：${r.reason}` : null));
    });
    return h('div', null,
      M.section('时点查询', h('div', { class: 'hu-field-row' }, M.formField('当时有效（validAt）', vHost), M.formField('当时已知（knownAt）', kHost)),
        h('div', { class: 'mem-answer', role: 'status', 'aria-live': 'polite' }, ans ? [M.icon('circleCheck', 15), h('span', null, `回答：r${ans.rev} — ${ans.statement}`)] : [M.icon('info', 15), h('span', null, '该时点没有已知的有效版本。')])),
      M.section('修订时间线', h('div', { class: 'mem-tl' }, rows), h('div', { class: 'mem-muted' }, '横条 = 现实中的有效区间；竖线：今天 / 查询时点。写入时间不冒充生效时间；迟到证据生成新版本，不重写旧记录。')),
      h('div', { class: 'mem-row-actions' }, M.btn('更正…', { icon: 'edit', write: true, onclick: () => M.dlgCorrect(m.id) })));
  };
})();
