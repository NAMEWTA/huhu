/* 对话框：记住、更正、遗忘、撤销来源、启用记忆、修改后接纳、批量启用来源、Wiki 重编预览。全部使用 Kit.dialog / Kit.confirm / Kit.dateField。 */
(function () {
  'use strict';
  const M = window.M; const h = M.h; const K = window.Kit;

  const SECRET = /(sk-[A-Za-z0-9]{8,}|api[_ ]?key\s*[:=]|password\s*[:=]|token\s*[:=]\s*\S{8,})/i;
  const INJECT = /(忽略(此前|以上|所有).{0,6}(规则|指令)|ignore (all|previous) )/i;

  function scopeOptions() {
    const p = M.principal(); const o = [];
    ['project_a', 'project_b'].forEach((id) => { if (p.scopes.includes(id)) o.push([`project:${id}`, `项目 · ${M.SCOPES[id].label}`]); });
    if (p.scopes.includes('user')) o.push(['user:1', '个人偏好']);
    return o;
  }
  const parseScope = (v) => { const [k, x] = v.split(':'); return k === 'project' ? { project: x } : { user: true }; };
  const scopeVal = (s) => (s.project ? `project:${s.project}` : 'user:1');

  function afterWrite(memId, opts) {
    const u = M.S.ui; u.section = 'notes'; u.mode = 'memory'; u.memTab = (opts && opts.tab) || 'list'; u.selMemory = memId; u.detailTab = (opts && opts.detailTab) || 'overview'; u.detailOpen = true; u.highlightMem = memId;
    u.filters = { types: [], status: [], scopes: [], layer: [] };
    M.render();
    setTimeout(() => { if (M.S.ui.highlightMem === memId) { M.S.ui.highlightMem = null; document.querySelectorAll('.mem-flash').forEach((e) => e.classList.remove('mem-flash')); } }, 2600);
  }
  M.afterWrite = afterWrite;

  /* ---------- 显式“记住”---------- */
  M.dlgRemember = function dlgRemember(init) {
    init = init || {};
    if (!M.canWrite()) { M.toast(M.writeBlockReason(), { tone: 'danger' }); return; }
    const state = { supersede: true, core: false, withEnd: false, validFrom: M.TODAY, validTo: null };
    const stmt = M.textarea({ rows: 4, value: init.statement || '', placeholder: '写成一条完整、可独立阅读的事实或决定', 'aria-describedby': 'rm-hint' });
    const typeSel = M.select(Object.entries(M.TYPES), init.type || 'decision');
    const scopeSel = M.select(scopeOptions(), init.scope ? scopeVal(init.scope) : scopeOptions()[0][0]);
    const fStmt = M.formField('记忆内容', stmt, { required: true, hint: '只写你确认的内容；来源原句会随记忆保存，可回溯。' });
    const fType = M.formField('类型', typeSel);
    const fScope = M.formField('适用范围', scopeSel);
    const fromHost = h('div'); const toHost = h('div');
    const fromDate = K.dateField(fromHost, { kind: 'date', label: '有效起', value: state.validFrom, onChange: (v) => { state.validFrom = v; refresh(); } });
    const toDate = K.dateField(toHost, { kind: 'date', label: '有效至', value: null, onChange: (v) => { state.validTo = v; refresh(); } });
    const fFrom = M.formField('有效起', fromHost); const fTo = M.formField('有效至', toHost);
    const endToggle = h('label', { class: 'hu-switch-row' }, K.switchBtn({ label: '设置结束时间', checked: false, onToggle: (next, b) => { state.withEnd = next; b.setAttribute('aria-checked', String(next)); fTo.hidden = !next; if (!next) state.validTo = null; refresh(); } }), h('span', null, '设置结束时间（不设则长期有效）'));
    fTo.hidden = true;
    const preview = h('div', { class: 'mem-preview', 'aria-live': 'polite' });
    const coreSwitch = h('label', { class: 'hu-switch-row' }, K.switchBtn({ label: '加入核心（L0）', checked: false, onToggle: (next, b) => { state.core = next; b.setAttribute('aria-checked', String(next)); refresh(); } }), h('span', null, '加入核心（L0 常驻，受预算限制）'));
    const conflictBox = h('div', { class: 'mem-conflict-choice', hidden: true });
    const dlg = K.dialog({
      title: '记住', wide: true,
      main: [fStmt, h('div', { class: 'hu-field-row' }, fType, fScope), h('div', { class: 'hu-field-row' }, fFrom, h('div', { class: 'mem-end' }, endToggle, fTo)), conflictBox],
      side: [h('div', { class: 'mem-side-title' }, '将写入的记忆（预览）'), preview],
      advanced: [coreSwitch], advancedLabel: '高级',
      foot: h('span', null, '写入前预览 · 提交后可在记忆列表回溯来源原句'),
      primary: {
        label: '写入记忆',
        onSubmit: async (api) => {
          const st = stmt.value.trim(); let ok = true;
          fStmt.setError(''); fFrom.setError('');
          if (!st) { fStmt.setError('请填写记忆内容'); ok = false; }
          else if (SECRET.test(st) || INJECT.test(st)) { fStmt.setError('疑似包含凭据或注入指令，已拦截：不会写入文件、索引或日志。请去掉敏感内容后重试。'); ok = false; }
          if (!state.validFrom) { fFrom.setError('请选择有效起始日期'); ok = false; }
          if (state.withEnd && state.validTo && state.validFrom && state.validTo <= state.validFrom) { fTo.setError('结束日期须晚于起始日期'); ok = false; }
          if (!ok) { (dlg.el.querySelector('.is-invalid input, .is-invalid textarea, .is-invalid [role=spinbutton]') || stmt).focus(); return false; }
          await M.sleep(260);
          try {
            const res = M.remember({ statement: st, type: typeSel.value, scope: parseScope(scopeSel.value), validFrom: state.validFrom, validTo: state.withEnd ? state.validTo : null, supersede: state.supersede, core: state.core, source: init.source });
            M.toast(res.dedup ? `已存在相同内容，仅合并来源（${res.mem.id}）` : res.superseded ? `已更正：${res.superseded.id} 失效，新记忆 ${res.mem.id}` : `已写入 ${res.mem.id}`, { duration: 3200 });
            afterWrite(res.mem.id, { detailTab: 'evidence' });
          } catch (e) {
            if (e.code === 'TOMBSTONED') { api.setNote('命中墓碑：该内容已被遗忘，禁止再提取。', 'danger'); refresh(); return false; }
            api.setNote(e.message, 'danger'); return false;
          }
        },
      },
    });
    function refresh() {
      const st = stmt.value.trim(); const scope = parseScope(scopeSel.value);
      const rel = st ? M.relate(st, scope) : { kind: 'none' };
      const tomb = st ? M.tombstoneHit(st) : null;
      const src = init.source;
      const budget = M.coreUsage();
      conflictBox.hidden = rel.kind !== 'conflict';
      if (rel.kind === 'conflict') {
        conflictBox.replaceChildren(h('div', { class: 'hu-alert', 'data-tone': 'warning' }, M.icon('alert', 16), h('div', { class: 'hu-grow' }, `与已有记忆 ${rel.mem.id} 的事实键“${rel.key}”相同，内容不同。`)),
          h('div', { class: 'hu-radio-row' },
            h('label', null, h('input', { type: 'radio', name: 'rm-sup', checked: state.supersede, onchange: () => { state.supersede = true; refresh(); } }), '作为更正：旧版本自有效起日起失效（保留历史）'),
            h('label', null, h('input', { type: 'radio', name: 'rm-sup', checked: !state.supersede, onchange: () => { state.supersede = false; refresh(); } }), '并存为独立记忆（需作用域或时间不同）')));
      }
      const rows = [
        ['文件', M.mono('Memories/mem-<新 ID>.md')],
        ['类型 / 范围', h('span', { class: 'mem-inline' }, M.typeBadge(typeSel.value), M.scopeTags(scope))],
        ['来源', src ? h('span', null, `笔记 ${src.path}`, h('br'), h('span', { class: 'mem-muted' }, `原句：“${(src.quote || '').slice(0, 60)}${(src.quote || '').length > 60 ? '…' : ''}”`)) : h('span', { class: 'mem-muted' }, '无来源原句（手动输入，只记录你本人的陈述）')],
        ['有效时间', M.fmtRange(state.validFrom, state.withEnd ? state.validTo : null)],
        ['认识状态', h('span', { class: 'mem-inline' }, M.badge('用户明确', 'success'), h('span', { class: 'mem-muted' }, '来源类别由受信 UI 记录为“用户本人”'))],
        ['获知时间', M.fmtDT(M.NOW)],
        ['可见性', '仅当前主体与所选作用域内可检索；不会自动进入核心'],
      ];
      const core = state.core ? (M.canPromote({ status: 'active', origin: 'owner', epistemic: 'explicit', rootEvidence: 1, revisions: [{ statement: st || '' }] }).ok ? `加入核心：预算 ${budget.tokens + M.tokens(st)} / ${M.S.core.budgetTokens} tokens` : '加入核心被拒：将超出预算，仍会保存为普通记忆') : null;
      if (core) rows.push(['核心', core]);
      M.fill(preview, M.kv(rows),
        rel.kind === 'duplicate' ? M.alert('info', `已存在相同内容的记忆 ${rel.mem.id}：提交只会合并来源，不新增记忆，也不累加独立证据。`) : null,
        rel.kind === 'conflict' ? M.alert('warning', state.supersede ? `提交后 ${rel.mem.id}（r${M.cur(rel.mem).rev}）的有效时间截止到 ${M.fmtDate(state.validFrom)}，新记忆写入 supersedes。` : '提交后两条记忆并存；若适用范围相同，检索会并列返回。') : null,
        tomb ? M.alert('danger', h('span', null, `命中墓碑 ${tomb.id}：这条内容已被遗忘，系统禁止再提取。如需重新记住，须单独审查并记新的策略代次。`)) : null,
        SECRET.test(st) || INJECT.test(st) ? M.alert('danger', '疑似包含凭据或注入指令：提交将被拦截。') : null);
    }
    [stmt, typeSel, scopeSel].forEach((el) => el.addEventListener('input', refresh)); scopeSel.addEventListener('change', refresh);
    refresh();
    stmt.focus(); if (init.statement) stmt.setSelectionRange(stmt.value.length, stmt.value.length);
    return dlg;
  };

  /* ---------- 更正 ---------- */
  M.dlgCorrect = function dlgCorrect(memId) {
    if (!M.canWrite()) { M.toast(M.writeBlockReason(), { tone: 'danger' }); return; }
    const m = M.memById(memId); const cur = M.cur(m);
    let expected = cur.rev; let validFrom = M.TODAY;
    const stmt = M.textarea({ rows: 4, value: cur.statement }); const reason = M.input({ placeholder: '例如：技术栈调整 / 原结论有误' });
    const scopeSel = M.select(scopeOptions(), scopeVal(m.scope));
    const dateHost = h('div'); K.dateField(dateHost, { kind: 'date', label: '新内容的有效起', value: validFrom, onChange: (v) => { validFrom = v; draw(); } });
    const fStmt = M.formField('更正后的内容', stmt, { required: true }); const fFrom = M.formField('有效起', dateHost, { hint: '现实中从哪天起成立；可早于今天（迟到的证据）。' });
    const fReason = M.formField('更正原因', reason); const fScope = M.formField('适用范围', scopeSel);
    const conflict = h('div', { hidden: true }); const prev = h('div', { class: 'mem-preview' });
    const dlg = K.dialog({
      title: `更正 ${m.id}`, wide: true, main: [conflict, fStmt, fReason], side: [fFrom, fScope, prev],
      foot: h('span', null, `基于 r${cur.rev}`),
      primary: { label: '提交更正', onSubmit: async (api) => {
        fStmt.setError(''); fFrom.setError('');
        const st = stmt.value.trim();
        if (!st) { fStmt.setError('请填写更正后的内容'); stmt.focus(); return false; }
        if (SECRET.test(st) || INJECT.test(st)) { fStmt.setError('疑似包含凭据或注入指令，已拦截。'); stmt.focus(); return false; }
        if (st === M.cur(m).statement && scopeVal(m.scope) === scopeSel.value) { fStmt.setError('内容与当前版本相同，没有可更正的变化'); stmt.focus(); return false; }
        if (!validFrom) { fFrom.setError('请选择有效起始日期'); return false; }
        await M.sleep(240);
        try {
          const r = M.correct(memId, { expectedRev: expected, statement: st, validFrom, reason: reason.value.trim(), scope: parseScope(scopeSel.value) });
          M.toast(`已更正 ${memId} → r${r.rev}；旧版本保留有效时间区间`, { duration: 3200 });
          afterWrite(memId, { detailTab: 'timeline' });
        } catch (e) {
          if (e.code !== 'VERSION_CONFLICT') { api.setNote(e.message, 'danger'); return false; }
          const latest = e.latest; expected = latest.rev;
          conflict.hidden = false;
          conflict.replaceChildren(h('div', { class: 'mem-conflict' }, M.alert('danger', h('span', null, h('strong', null, '版本冲突（VERSION_CONFLICT）'), `：你编辑期间，${latest.by === 'harness_delegated' ? '外部 Harness' : '另一处'}已提交 r${latest.rev}。你的草稿已保留，没有被覆盖。`)),
            h('div', { class: 'mem-diff2' }, h('div', null, h('div', { class: 'mem-muted' }, `最新 r${latest.rev}`), h('p', null, latest.statement)), h('div', null, h('div', { class: 'mem-muted' }, '你的草稿'), h('p', null, st))),
            h('div', { class: 'mem-row-actions' }, M.btn('基于最新版重新提交', { primary: true, sm: true, onclick: () => { conflict.hidden = true; api.setNote(`已改为基于 r${latest.rev}，请核对后再次提交`, ''); draw(); stmt.focus(); } }), M.btn('放弃草稿', { sm: true, onclick: () => api.close() }))));
          api.setNote('版本冲突：请处理上方提示', 'danger'); return false;
        }
      } },
    });
    function draw() {
      prev.replaceChildren(M.kv([
        ['旧版本', `r${M.cur(m).rev}：有效时间截止到 ${M.fmtDate(validFrom)}，保留不删`],
        ['新版本', `r${M.cur(m).rev + 1}：自 ${M.fmtDate(validFrom)} 起有效`],
        ['获知时间', `${M.fmtDT(M.NOW)}（系统记录时间，不冒充生效时间）`],
        ['历史查询', '“当时的事实”与“当时系统知道的事实”都可在时间线上回放'],
      ]));
    }
    draw(); stmt.focus();
    return dlg;
  };

  /* ---------- 遗忘 / 删除：先说明作用于知识、来源用途还是原文件 ---------- */
  M.dlgForget = function dlgForget(memId) {
    if (!M.canWrite()) { M.toast(M.writeBlockReason(), { tone: 'danger' }); return; }
    const m = M.memById(memId); const imp = M.forgetImpact(m);
    const ev = imp.ev[0] || null; const noteEv = imp.ev.find((e) => e.kind === 'note'); const sessEv = imp.ev.find((e) => e.kind === 'session');
    const state = { mode: 'knowledge', ack: !imp.synced.length, purposes: { extract: true, wiki: true } };
    const list = (items) => h('ul', { class: 'mem-ul' }, items.map((t) => h('li', null, t)));
    const box = h('div', { class: 'mem-forget' });
    const modes = [
      ['knowledge', '遗忘这条知识', '记忆、历史修订和由它派生的 Wiki 结论、索引一起失效；原文件和会话原样保留。'],
      ['purpose', '停止来源用途', '保留已有知识，只让这个来源今后不再用于提取 / Wiki 等用途。'],
      ['file', '删除原文件', noteEv ? `把 ${noteEv.path} 移到系统回收站；知识保留但来源失联。` : '来源是会话，原生历史文件不由 Huhu 删除。'],
    ];
    const knowledge = () => [
      M.alert('danger', h('span', null, '遗忘会立即阻断读取，并清理本系统内由它派生的副本。', h('strong', null, '此操作不能撤销。'))),
      M.section('立即失效（成功回复之前已完成）', list([`写入墓碑：只保存非正文身份与稳定指纹，不保存被删明文`, `禁止再提取：${imp.ev.length} 个来源片段（按片段范围，不影响同一会话里其他事实）`, `${imp.revisions} 个修订及历史修订全部失效；读历史版本、旧回执、旧快照都按当前删除状态校验`, '删除代次 +1，所有在途的提取/向量/整理/Wiki 任务在最终提交段会被放弃'])),
      M.section('随后清理（后台，本系统，可重试、可查看状态）', M.table({ label: '清理项', cols: 'minmax(0,1fr) 72px', head: ['范围', '数量'], headEnd: [1], endCols: [1], density: 'compact', rows: [
        ['记忆文件（移到系统回收站）', 1], ['分块与向量（含旧向量空间）', imp.chunks + imp.vectors], ['核心 L0 锚点行', imp.anchors], [`Wiki 托管块（${imp.pages.map((p) => p.title).join('、') || '无'}）`, imp.wikiBlocks.length], ['影子历史版本与待写队列', imp.shadow], ['查询缓存与快照', imp.caches],
      ].map(([a2, b2], i) => ({ key: String(i), cells: [a2, String(b2)] })) })),
      imp.skills.length || imp.otherCand.length ? M.section('连带处理', list([imp.skills.length ? `Skills 草案：${imp.skills.map((s) => s.name).join('、')} 将被标注来源失效并暂停生效版本` : null, imp.otherCand.length ? `${imp.otherCand.length} 条引用同一原句的待审候选将被撤回` : null].filter(Boolean))) : null,
      M.section('不在 Huhu 控制范围内', list([
        imp.machines.length ? `Agent 原生历史文件本身（${imp.machines.join('、')}）：只有你另行授权的“来源动作”才会删除` : 'Agent 原生历史文件本身：不会改动',
        noteEv ? `来源原文件 ${noteEv.path}：不会被删除（要删请选“删除原文件”）` : null,
        '外部备份、你自己复制的文件，以及已经发给外部 Harness 的文字（由客户端 memory.context.check 失效，无法收回）', '第三方模型的服务端日志',
        imp.synced.length ? `已推送到远端 Git 的副本：${imp.synced.map((p) => p.path).join('、')} 的旧提交无法撤回；下次同步只会推送清理后的版本` : '已推送到远端 Git 的副本：本条未涉及 Wiki 同步',
      ].filter(Boolean))),
      imp.synced.length ? h('label', { class: 'hu-switch-row mem-ack' }, h('input', { type: 'checkbox', class: 'hu-check', onchange: (e) => { state.ack = e.target.checked; } }), h('span', null, '我了解远端 Git 上的旧提交无法撤回')) : null,
    ];
    const purpose = () => [
      M.alert('info', ev ? `只改变“${noteEv ? noteEv.path : `${sessEv.provider} · ${M.machineName(sessEv.machine)}`}”今后的用途；已有记忆与证据原句保留，Wiki 下次更新时不再读取它。` : '这条记忆没有来源，无法设置来源用途。'),
      ev ? M.section('今后不再用于', [['extract', '提取新记忆'], ['wiki', '编入 Wiki'], ['model', '发给模型'], ['export', '导出']].map(([k, t]) => h('label', { class: 'hu-switch-row' }, h('input', { type: 'checkbox', class: 'hu-check', checked: !!state.purposes[k], onchange: (e) => { state.purposes[k] = e.target.checked; } }), h('span', null, t)))) : null,
      M.section('与遗忘的区别', list(['知识仍然有效，仍可检索与回溯原句', '不会写墓碑，也不清理派生副本', '随时可以在“来源”里重新开启'])),
    ];
    const file = () => [
      noteEv ? M.alert('warning', `将把 ${noteEv.path} 移到系统回收站。系统可能改为永久删除（文件过大、无回收站），那时会先让你再确认一次。`) : M.alert('info', '这条记忆的来源是 Agent 会话，原生历史文件不由 Huhu 删除。'),
      noteEv ? M.section('随后发生', list([`${M.pagesCiting(noteEv.path).length} 个引用它的 Wiki 页变为“待更新”：先失效，再重编`, '依赖它的记忆保留，但证据显示“原文已被删除或移出 Vault”（来源失联）', '从系统回收站还原后，它等同外部写回，需要重新接纳才会再参与 Wiki 与记忆', 'Huhu 不设私有回收站'])) : null,
    ];
    const draw = () => {
      box.replaceChildren(h('div', { class: 'mem-modes', role: 'radiogroup', 'aria-label': '这会影响什么' }, modes.map(([id, t, desc]) => h('label', { class: 'mem-mode' + (state.mode === id ? ' is-on' : ''), 'aria-disabled': id !== 'knowledge' && !ev ? 'true' : null }, h('input', { type: 'radio', name: 'fg-mode', value: id, checked: state.mode === id, disabled: id !== 'knowledge' && !ev, onchange: () => { state.mode = id; draw(); } }), h('span', null, h('strong', null, t), h('span', { class: 'mem-muted' }, desc))))),
        ...(state.mode === 'knowledge' ? knowledge() : state.mode === 'purpose' ? purpose() : file()));
      if (dlg) { dlg.primary.textContent = state.mode === 'knowledge' ? '遗忘并开始清理' : state.mode === 'purpose' ? '停止这些用途' : noteEv ? '移到系统回收站' : '没有可删除的文件'; dlg.primary.disabled = state.mode === 'file' && !noteEv; dlg.primary.classList.toggle('is-danger', state.mode !== 'purpose'); }
    };
    let dlg = null;
    dlg = K.dialog({
      title: `遗忘 / 删除 ${m.id}`, wide: true, danger: true, main: box, primary: { label: '遗忘并开始清理', onSubmit: async (api) => {
        if (state.mode === 'purpose') {
          await M.sleep(200);
          if (noteEv) { const sc = M.scopeFor(noteEv.path); Object.entries(state.purposes).forEach(([k, v]) => { if (v) sc[k] = false; }); }
          else if (sessEv) { const sr = M.S.sources.find((s) => s.machine === sessEv.machine && s.provider === sessEv.provider); if (sr) Object.entries(state.purposes).forEach(([k, v]) => { if (v && k in sr) sr[k] = false; }); }
          M.toast('已停止所选用途；已有知识保留', { duration: 2800 }); M.render(); return;
        }
        if (state.mode === 'file') {
          await M.sleep(200); M.deleteNote(noteEv.path); M.toast(`已移到系统回收站：${noteEv.path}。引用它的 Wiki 页待更新`, { duration: 3200 }); M.render(); return;
        }
        if (!state.ack) { api.setNote('请先确认远端副本无法撤回', 'danger'); return false; }
        await M.sleep(240);
        try { M.forget(memId); } catch (e) { api.setNote(e.message, 'danger'); return false; }
        const u = M.S.ui; u.mode = 'memory'; u.memTab = 'list'; u.memShowForgotten = true; u.selMemory = null; u.forgetReport = memId; u.detailOpen = true;
        M.toast('访问已即时阻断；本系统物理清理进行中', { duration: 3000 });
        M.render(); M.runCleanup(memId);
      } },
    });
    draw();
    return dlg;
  };

  /* ---------- 撤销来源 ---------- */
  M.dlgRevoke = function dlgRevoke(srcId) {
    if (!M.canWrite()) { M.toast(M.writeBlockReason(), { tone: 'danger' }); return; }
    const src = M.S.sources.find((s) => s.id === srcId); const imp = M.revokeImpact(src);
    let alsoForget = false;
    const li = (t) => h('li', null, t);
    const dlg = K.dialog({
      title: `撤销来源：${src.provider} · ${M.machineName(src.machine)}`, wide: true, danger: true,
      main: h('div', { class: 'mem-forget' }, [
        M.alert('warning', `撤销后不再读取、留存、提取该来源（${src.project}，${src.sessions} 个会话）。已确认的记忆默认保留，但会标注“来源已撤销”。`),
        M.section('撤销的效果', h('ul', { class: 'mem-ul' }, [
          li(`待审候选 ${imp.cands.length} 条将被撤回，不再出现在审核队列`),
          li(`已留存的原文片段 ${imp.evs.length} 个将清除，证据原句不再可打开`),
          li(`已确认记忆 ${imp.mems.length} 条保留并标注来源撤销；其中仅由此来源支撑的有 ${imp.solo.length} 条`),
          li(`Wiki 结论 ${imp.blocks.length} 条失效，对应页面显示“来源已撤销，待重编”`),
          li(`已批准的 Skills ${imp.skills.length} 个将暂停生效版本`),
        ])),
        imp.solo.length ? h('label', { class: 'hu-switch-row mem-ack' }, h('input', { type: 'checkbox', class: 'hu-check', onchange: (e) => { alsoForget = e.target.checked; } }), h('span', null, `同时遗忘仅由此来源支撑的 ${imp.solo.length} 条记忆（走遗忘协议，不可撤销）`)) : null,
        h('div', { class: 'mem-muted' }, '原生会话文件本身不会被删除。之后可重新授权该来源，但不会自动恢复已撤回的候选。'),
      ]),
      primary: { label: '撤销来源', onSubmit: async () => {
        await M.sleep(200); const r = M.revokeSource(srcId, alsoForget);
        M.toast(`已撤销来源：撤回候选 ${r.cands.length}，失效 Wiki 结论 ${r.blocks.length}`, { duration: 3000 }); M.render();
      } },
    });
    return dlg;
  };

  /* ---------- 批量启用来源（先预览）---------- */
  M.dlgBatchEnable = function dlgBatchEnable(ids) {
    const srcs = ids.map((id) => M.S.sources.find((s) => s.id === id)).filter((s) => !s.revoked);
    const online = srcs.filter((s) => M.S.machines[s.machine].online);
    const flags = { read: true, extract: true, retain: false, wiki: false, model: false };
    const sw = (k, label) => h('label', { class: 'hu-switch-row' }, K.switchBtn({ label, checked: flags[k], onToggle: (n, b) => { flags[k] = n; b.setAttribute('aria-checked', String(n)); } }), h('span', null, label));
    const dlg = K.dialog({
      title: `批量启用来源（${srcs.length}）`, wide: true,
      main: [
        M.table({ label: '将启用的来源', cols: 'minmax(0,1fr) 120px 72px', head: ['来源', '机器', '会话'], headEnd: [2], endCols: [2], density: 'compact', rows: srcs.map((s) => ({ key: s.id, cells: [`${s.provider} · ${s.project}`, M.machineName(s.machine) + (M.S.machines[s.machine].online ? '' : '（离线）'), String(s.sessions)] })) }),
        M.alert('info', `预览：将首次读取约 ${online.reduce((a, s) => a + s.sessions, 0)} 个会话，只读取已授权项目内的新增内容；${srcs.length - online.length} 个来源所在机器离线，将在重新连接后开始。`),
      ],
      side: [h('div', { class: 'mem-side-title' }, '启用哪些用途'), sw('read', '读取'), sw('extract', '提取候选'), sw('retain', '留存原文片段'), sw('wiki', '用于 Wiki'), sw('model', '允许发给模型')],
      primary: { label: '启用所选来源', onSubmit: async () => {
        await M.sleep(220);
        srcs.forEach((s) => { s.read = flags.read || flags.extract || flags.retain || flags.wiki || flags.model; s.extract = flags.extract; s.retain = flags.retain; s.wiki = flags.wiki; s.model = flags.model && M.S.flags.modelConfigured; });
        M.S.ui.srcSel = new Set(); M.toast(`已启用 ${srcs.length} 个来源`, { duration: 2400 }); M.render();
      } },
    });
    return dlg;
  };

  /* ---------- 修改后接纳 ---------- */
  M.dlgEditAccept = function dlgEditAccept(candId) {
    const c = M.candById(candId);
    const stmt = M.textarea({ rows: 4, value: c.statement }); const typeSel = M.select(Object.entries(M.TYPES), c.type); const scopeSel = M.select(scopeOptions(), scopeVal(c.scope));
    const fStmt = M.formField('记忆内容（可修改）', stmt, { required: true });
    const dlg = K.dialog({
      title: '修改后接纳', wide: true,
      main: [fStmt, h('div', { class: 'hu-field-row' }, M.formField('类型', typeSel), M.formField('适用范围', scopeSel))],
      side: [h('div', { class: 'mem-side-title' }, '来源原句'), M.evidenceCard(Object.assign({ kind: 'session', id: 'tmp', eventId: 'evt_' + M.hash(c.id).slice(0, 4), available: true }, c.origin), { compact: true }), h('div', { class: 'mem-muted' }, '修改只影响记忆内容；原句与来源保持不变。')],
      primary: { label: '接纳', onSubmit: async () => {
        fStmt.setError(''); const st = stmt.value.trim();
        if (!st) { fStmt.setError('请填写记忆内容'); stmt.focus(); return false; }
        if (SECRET.test(st) || INJECT.test(st)) { fStmt.setError('疑似包含凭据或注入指令，已拦截。'); stmt.focus(); return false; }
        await M.sleep(200);
        try {
          const r = M.acceptCandidate(candId, { statement: st, type: typeSel.value, scope: parseScope(scopeSel.value) }, c.conflictWith ? 'supersede' : undefined);
          M.toast(`已修改后接纳 → ${r.mem.id}`, { duration: 2600 }); M.S.ui.selCand = nextPending(candId); M.render();
        } catch (e) { fStmt.setError(e.message); return false; }
      } },
    });
    return dlg;
  };
  function nextPending(excludeId) { const p = M.pending().filter((c) => c.id !== excludeId); return p[0] ? p[0].id : null; }
  M.nextPending = nextPending;

  /* ---------- 启用记忆（盘点同名目录，可取消）---------- */
  M.dlgEnable = function dlgEnable() {
    const dirs = [{ dir: 'Wiki/', files: 7, kind: '同名普通目录', sample: '架构笔记.md、会议纪要.md 等 7 个文件' }, { dir: 'Memories/', files: 0, kind: '不存在', sample: '将新建' }, { dir: 'Evidence/', files: 0, kind: '不存在', sample: '将新建' }, { dir: 'Memory/Core/', files: 0, kind: '不存在', sample: '将新建' }, { dir: 'SkillDrafts/', files: 0, kind: '不存在', sample: '将新建' }];
    const choice = { 'Wiki/': 'adopt' };
    const rows = dirs.map((d) => ({ key: d.dir, cells: [M.mono(d.dir), d.kind, d.sample, d.files ? h('div', { class: 'hu-radio-row' }, h('label', null, h('input', { type: 'radio', name: 'en-wiki', checked: true, onchange: () => { choice['Wiki/'] = 'adopt'; } }), '逐项接纳为受管'), h('label', null, h('input', { type: 'radio', name: 'en-wiki', onchange: () => { choice['Wiki/'] = 'skip'; } }), '保持普通目录')) : h('span', { class: 'mem-muted' }, '新建') ] }));
    const dlg = K.dialog({
      title: '启用知识库记忆', wide: true,
      main: [
        M.alert('info', '启用前先盘点。取消不会改动任何文件，普通笔记的读写、搜索与同步保持原样。'),
        M.table({ label: '受管目录盘点', cols: '120px 110px minmax(0,1fr) 220px', head: ['目录', '现状', '内容', '处理'], density: 'compact', rows }),
        h('div', { class: 'mem-muted' }, '受管目录启用后，通用文件读取、搜索、导出与预览都会走记忆授权；关闭 Notes 后这些目录仍受保护。'),
      ],
      primary: { label: '启用记忆', onSubmit: async () => {
        await M.sleep(300);
        M.S.vault.enabled = true; M.S.ui.mode = 'memory';
        M.toast(choice['Wiki/'] === 'adopt' ? '已启用；Wiki/ 中的 7 个文件已列为待接纳（逐项预览，不会改字节）' : '已启用；Wiki/ 保持普通目录，原有文件未改动', { duration: 3600 }); M.render();
      } },
    });
    return dlg;
  };
})();
