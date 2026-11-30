/* 审核队列：后台候选 → 接纳 / 修改后接纳 / 拒绝；冲突、重复、隔离分别处理；批量。 */
(function () {
  'use strict';
  const M = window.M; const h = M.h; const K = window.Kit;

  function flagBadges(c) {
    const out = [];
    if (c.flags.includes('conflict')) out.push(M.badge('冲突', 'warning'));
    if (c.flags.includes('replaces')) out.push(M.badge('拟替换', 'warning'));
    if (c.flags.includes('duplicate')) out.push(M.badge('重复'));
    if (c.flags.includes('injection')) out.push(M.badge('已隔离', 'danger'));
    if (c.by === 'harness_delegated') out.push(M.badge('外部 Harness', 'info'));
    return out;
  }
  const kindOf = (c) => (c.flags.includes('injection') ? 'quarantine' : c.flags.includes('conflict') || c.flags.includes('replaces') ? 'conflict' : c.flags.includes('duplicate') ? 'duplicate' : 'plain');

  M.viewReview = function viewReview() {
    const u = M.S.ui; const F = u.candFilters;
    const pend = M.pending().filter((c) => (!F.machines.length || F.machines.includes(c.origin.machine)) && (!F.providers.length || F.providers.includes(c.origin.provider)) && (!F.kinds.length || F.kinds.includes(kindOf(c))));
    const all = M.pending();
    const wrap = h('div', { class: 'mem-listwrap has-detail' });
    const main = h('div', { class: 'mem-main' });
    const bar = h('div', { class: 'hu-toolbar mem-toolbar' });
    const start = h('div', { class: 'hu-toolbar-start' });
    const mk = (label, key, options) => { const host = h('span', { class: 'hu-ms' }); K.multiSelect(host, { label, options, value: F[key], onChange: (v) => { F[key] = v; M.render(); } }); return host; };
    start.append(
      h('div', { class: 'hu-segmented', role: 'group', 'aria-label': '队列视图' }, [['pending', `待审 ${all.length}`], ['rejected', `已拒绝 ${M.S.rejected.length}`]].map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String((u.reviewView || 'pending') === id), 'data-fk': 'rv-' + id, onclick: () => { u.reviewView = id; M.render(); } }, t))),
      mk('来源机器', 'machines', Object.values(M.S.machines).map((m) => ({ value: m.id, label: m.name, count: all.filter((c) => c.origin.machine === m.id).length }))),
      mk('Provider', 'providers', ['Codex', 'Claude Code', 'Pi'].map((p) => ({ value: p, label: p, count: all.filter((c) => c.origin.provider === p).length }))),
      mk('类型', 'kinds', [['plain', '普通'], ['conflict', '冲突/替换'], ['duplicate', '重复'], ['quarantine', '已隔离']].map(([value, label]) => ({ value, label }))));
    const end = h('div', { class: 'hu-toolbar-end' });
    const sel = [...u.selCandSet].filter((id) => pend.some((c) => c.id === id));
    if (sel.length && (u.reviewView || 'pending') === 'pending') {
      const plain = sel.filter((id) => { const c = M.candById(id); return !c.flags.some((f) => ['conflict', 'replaces', 'injection'].includes(f)); });
      end.append(h('div', { class: 'hu-bulkbar', role: 'group', 'aria-label': '批量操作' }, h('span', null, `已选 ${sel.length}`),
        M.btn(`接纳所选（${plain.length}）`, { sm: true, write: true, title: plain.length < sel.length ? '冲突、替换与已隔离的候选需逐条处理，不会被批量接纳' : '', onclick: () => batch('accept', plain, sel.length - plain.length) }),
        M.btn('拒绝所选', { sm: true, write: true, onclick: () => batch('reject', sel, 0) }),
        M.btn('取消选择', { sm: true, ghost: true, onclick: () => { u.selCandSet.clear(); M.render(); } })));
    }
    bar.append(start, end); main.append(bar);
    const body = h('div', { class: 'hu-page-body is-flush mem-scroll', 'data-scroll': 'cands' });
    if ((u.reviewView || 'pending') === 'rejected') body.append(rejectedTable());
    else if (!all.length) body.append(M.empty('circleCheck', '审核队列已清空', M.S.plan.deleted ? '整理计划已删除，不会再产生新候选。' : '下次整理会把新候选放到这里；也可以在自动化中心“立即整理”。', M.btn('去自动化中心', { onClick: null, onclick: () => M.go('automations') })));
    else {
      const allBox = h('input', { type: 'checkbox', class: 'hu-check', 'aria-label': '全选当前列表', checked: pend.length && sel.length === pend.length, onchange: (e) => { pend.forEach((c) => (e.target.checked ? u.selCandSet.add(c.id) : u.selCandSet.delete(c.id))); M.render(); } });
      body.append(M.table({ label: '候选列表', density: 'standard', cols: 'minmax(0,1fr) 64px 150px 112px', head: ['候选内容', '类型', '来源', '标记'], check: { all: allBox },
        rows: pend.map((c) => ({ key: c.id, selected: u.selCand === c.id, fk: 'crow-' + c.id, onClick: () => { u.selCand = c.id; M.render(); }, check: { checked: u.selCandSet.has(c.id), label: '选择 ' + c.id, onChange: (v) => { if (v) u.selCandSet.add(c.id); else u.selCandSet.delete(c.id); M.render(); } },
          cells: [c.statement, M.typeBadge(c.type), h('span', { class: 'hu-ellip' }, `${M.machineName(c.origin.machine)} · ${c.origin.provider}`), h('span', { class: 'mem-inline' }, flagBadges(c))] })), emptyText: '没有符合筛选的候选' }));
      if (!pend.length) body.append(M.empty('filter', '没有符合筛选的候选', '清除工具栏中的筛选。'));
    }
    main.append(body); wrap.append(main);
    wrap.append(candDetail(pend));
    return wrap;
  };

  function rejectedTable() {
    const rows = M.S.rejected.map((r) => ({ key: r.id, cells: [r.statement, h('span', { class: 'mem-muted hu-mono' }, r.fingerprint), M.fmtDT(r.at), M.btn('撤销拒绝', { sm: true, write: true, onclick: () => { M.undoReject(r.id); M.toast('已撤销拒绝，候选回到待审', { duration: 2200 }); M.render(); } })] }));
    return rows.length ? M.table({ label: '已拒绝', density: 'standard', cols: 'minmax(0,1fr) 96px 130px 96px', head: ['候选内容', '抑制指纹', '拒绝时间', ''], endCols: [3], rows }) : M.empty('ban', '没有被拒绝的候选', '拒绝时可选择阻止同源重复提案；被抑制的指纹会列在这里，随时可撤销。');
  }

  function batch(kind, ids, skipped) {
    if (!ids.length) { M.toast('所选候选都需要逐条处理（冲突、替换或已隔离）', { tone: 'danger' }); return; }
    if (kind === 'accept') {
      let ok = 0; ids.forEach((id) => { try { M.acceptCandidate(id); ok += 1; } catch (e) { /* 跳过 */ } });
      M.S.ui.selCandSet.clear(); M.S.ui.selCand = M.nextPending(); M.toast(`已接纳 ${ok} 条${skipped ? `；${skipped} 条需逐条处理，已保留在队列` : ''}`, { duration: 3200 }); M.render();
    } else {
      const sup = { v: true };
      K.dialog({ title: `拒绝 ${ids.length} 条候选`, main: [h('p', { class: 'mem-p' }, '被拒绝的候选不会写入记忆。'), h('label', { class: 'hu-switch-row' }, h('input', { type: 'checkbox', class: 'hu-check', checked: true, onchange: (e) => { sup.v = e.target.checked; } }), h('span', null, '阻止同源重复提案（记录抑制指纹）'))], primary: { label: '拒绝', onSubmit: async () => { ids.forEach((id) => M.rejectCandidate(id, sup.v)); M.S.ui.selCandSet.clear(); M.S.ui.selCand = M.nextPending(); M.toast(`已拒绝 ${ids.length} 条`, { duration: 2400 }); M.render(); } }, danger: true });
    }
  }

  function rejectDialog(c) {
    const sup = { v: true };
    K.dialog({ title: '拒绝这条候选？', main: [h('p', { class: 'mem-p' }, `“${c.statement}”`), h('label', { class: 'hu-switch-row' }, h('input', { type: 'checkbox', class: 'hu-check', checked: true, onchange: (e) => { sup.v = e.target.checked; } }), h('span', null, '阻止同源重复提案（以后同样的内容不再反复出现）'))], danger: true, primary: { label: '拒绝', onSubmit: async () => { M.rejectCandidate(c.id, sup.v); M.S.ui.selCand = M.nextPending(c.id); M.toast('已拒绝', { undo: () => { M.undoReject(c.id); M.render(); }, duration: 5000 }); M.render(); } } });
  }

  function candDetail(list) {
    const u = M.S.ui;
    const side = h('aside', { class: 'mem-detail', 'aria-label': '候选详情' });
    if ((u.reviewView || 'pending') === 'rejected') return side.appendChild(M.empty('ban', '已拒绝', '这些候选不会再被提案。')) && side;
    const c = M.candById(u.selCand);
    if (!c || c.status !== 'pending' || !M.inScope(c.scope)) { side.append(M.empty('check', '选择一条候选', '右侧依次显示来源原句、候选内容与和现有记忆的差异。')); return side; }
    const srcRow = M.S.sources.find((x) => x.machine === c.origin.machine && x.provider === c.origin.provider && x.profile === c.origin.profile);
    const ev = Object.assign({ kind: 'session', id: c.id, eventId: 'evt_' + M.hash(c.id).slice(0, 4), available: M.S.machines[c.origin.machine].online, retained: !!(srcRow && srcRow.retain) }, c.origin);
    const online = M.S.machines[c.origin.machine].online;
    const inj = c.flags.includes('injection');
    const tgt = c.conflictWith ? M.memById(c.conflictWith) : c.replaces ? M.memById(c.replaces) : c.duplicateOf ? M.memById(c.duplicateOf) : null;
    const choice = { v: 'supersede' };
    side.append(
      h('div', { class: 'mem-steps3' },
        h('div', { class: 'mem-step3' }, h('div', { class: 'mem-step3-h' }, h('span', { class: 'mem-n' }, '1'), '原句'), M.evidenceCard(ev, { compact: true })),
        h('div', { class: 'mem-step3' }, h('div', { class: 'mem-step3-h' }, h('span', { class: 'mem-n' }, '2'), '候选'), h('p', { class: 'mem-cand' }, c.statement), h('div', { class: 'mem-inline' }, M.typeBadge(c.type), M.scopeTags(c.scope), M.badge(`不确定性：${c.uncertainty}`), flagBadges(c)), c.note ? h('div', { class: 'mem-muted' }, c.note) : null, h('div', { class: 'mem-muted' }, `事实键：${c.key || '—'} · 提取者：${c.by === 'harness_delegated' ? '外部 Harness（委派）' : '整理计划'} · 抑制指纹 ${c.fingerprint}`)),
        tgt ? h('div', { class: 'mem-step3' }, h('div', { class: 'mem-step3-h' }, h('span', { class: 'mem-n' }, '3'), c.duplicateOf ? '与现有记忆相同' : '与现有记忆的差异'),
          h('div', { class: 'mem-diff2' }, h('div', null, h('div', { class: 'mem-muted' }, `现有 ${tgt.id} r${M.cur(tgt).rev}`), h('p', { class: 'mem-old' }, M.cur(tgt).statement), h('div', { class: 'mem-muted' }, `有效 ${M.fmtRange(M.cur(tgt).validFrom, M.cur(tgt).validTo)}`)), h('div', null, h('div', { class: 'mem-muted' }, '候选'), h('p', { class: 'mem-new' }, c.statement), h('div', { class: 'mem-muted' }, `获知 ${M.fmtDT(c.origin.at)}`)))) : null),
      !online ? M.alert('warning', `来源机器 ${M.machineName(c.origin.machine)} 当前离线：原句来自已留存的片段，原会话暂不可打开。`) : null,
      inj ? M.alert('danger', '命中注入/外泄模式扫描：已隔离，不能接纳。可以拒绝（并记录抑制指纹），原因已写入审计。') : null,
      c.conflictWith ? h('div', { class: 'mem-resolve' }, h('div', { class: 'mem-sec-title' }, '裁决方式'), h('div', { class: 'hu-radio-row mem-radio-col', 'aria-label': '裁决方式' }, [['supersede', '更正为新版本：旧记忆自候选时间起失效（保留历史）'], ['narrow', '缩小范围并存：新记忆仅适用于国内线路等不同范围'], ['dispute', '保留争议：两条都标为争议，检索并列返回']].map(([v, t], i) => h('label', null, h('input', { type: 'radio', name: 'cres', value: v, checked: i === 0, onchange: () => { choice.v = v; } }), t)))) : null,
      c.replaces ? M.alert('info', `接纳后 ${c.replaces} 的旧版本自 2026-12-01 起失效；确认前旧版本继续生效。`) : null,
      c.duplicateOf ? M.alert('info', '接纳只会去重：把这次原句并入已有记忆的来源，不新增记忆，也不累加独立根证据。') : null,
      h('div', { class: 'mem-detail-actions is-sticky' },
        M.btn(c.duplicateOf ? '接纳（去重）' : c.conflictWith ? '应用裁决并接纳' : '接纳', { primary: true, icon: 'check', write: true, disabled: inj, hint: inj ? '已隔离的候选不能接纳' : '', fk: 'c-accept', onclick: () => doAccept(c, c.conflictWith ? choice.v : undefined) }),
        M.btn('修改后接纳…', { write: true, disabled: inj, fk: 'c-edit', onclick: () => M.dlgEditAccept(c.id) }),
        M.btn('拒绝…', { danger: true, write: true, fk: 'c-reject', onclick: () => rejectDialog(c) })));
    return side;
  }

  function doAccept(c, choice) {
    try {
      const r = M.acceptCandidate(c.id, null, choice);
      const next = M.nextPending(c.id); M.S.ui.selCand = next;
      M.toast(r.dedup ? `已去重并入 ${r.mem.id}` : `已接纳 → ${r.mem.id}`, { duration: 2800 });
      M.render();
    } catch (e) { M.toast(e.message, { tone: 'danger' }); }
  }
})();
