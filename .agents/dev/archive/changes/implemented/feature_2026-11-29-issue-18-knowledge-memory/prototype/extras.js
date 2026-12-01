/* Skills 草案、自动化中心入口（示意）。 */
(function () {
  'use strict';
  const M = window.M; const h = M.h; const K = window.Kit;

  /* ---------- Skills 草案 ---------- */
  const SST = { draft: ['草案', null], approved: ['已批准生效', 'success'], changed: ['内容已变 · 待批准', 'warning'], paused: ['已暂停', 'danger'] };
  M.viewSkills = function viewSkills() {
    const u = M.S.ui; const list = M.S.skills; const sk = list.find((s) => s.id === u.selSkill) || list[0];
    const wrap = h('div', { class: 'mem-listwrap has-detail' });
    const main = h('div', { class: 'mem-main' }, h('div', { class: 'hu-toolbar mem-toolbar' }, h('div', { class: 'hu-toolbar-start' }, h('span', { class: 'mem-muted' }, '草案放在 SkillDrafts/，不会进入外部 Harness 的自动加载路径；批准只固定内容 hash，脚本不会自动运行，也不安装 Hook。'))),
      h('div', { class: 'hu-page-body is-flush mem-scroll', 'data-scroll': 'skills' }, M.table({ label: 'Skills 草案', density: 'standard', cols: 'minmax(0,1fr) 140px 150px', head: ['名称', '状态', '生效 hash'], rows: list.map((s) => { const [t, tone] = SST[s.status]; return { key: s.id, selected: sk.id === s.id, fk: 'sk-' + s.id, onClick: () => { u.selSkill = s.id; M.render(); }, cells: [h('span', null, s.name, h('span', { class: 'mem-muted' }, ` · v${s.version}`)), M.badge(t, tone), h('span', { class: 'hu-mono mem-muted hu-ellip' }, s.approvedHash || '—')] }; }) })));
    wrap.append(main, skillDetail(sk));
    return wrap;
  };
  function skillDetail(s) {
    const [t, tone] = SST[s.status]; const eff = s.approvedHash;
    const needAck = !s.sensitive.ok && !s.ack;
    const side = h('aside', { class: 'mem-detail', 'aria-label': 'Skill 详情' },
      h('div', { class: 'mem-detail-head' }, h('div', { class: 'mem-inline' }, M.badge(t, tone), M.badge(`v${s.version}`)), h('h2', { class: 'mem-detail-title' }, s.name), h('div', { class: 'mem-muted hu-mono' }, `草案 hash ${s.hash}`)),
      s.note ? M.alert('warning', s.note) : null,
      s.status === 'changed' ? M.alert('warning', h('span', null, '仓库里的 SKILL.md 已被修改（新 hash ', M.mono(s.changedHash), '）。生效版本仍是 ', M.mono(eff), '，不会被偷换；新内容需要单独批准。')) : null,
      h('div', { class: 'mem-detail-actions' },
        s.status === 'draft' || s.status === 'paused' ? M.btn('批准这个 hash…', { primary: true, icon: 'check', write: true, fk: 'sk-approve', disabled: s.status === 'paused', hint: s.status === 'paused' ? '来源已失效，需先重新审查来源' : '', onclick: () => approve(s, s.hash) }) : null,
        s.status === 'changed' ? M.btn('批准新 hash…', { primary: true, write: true, onclick: () => approve(s, s.changedHash) }) : null,
        s.status === 'approved' || s.status === 'changed' ? M.btn('撤销生效', { danger: true, write: true, onclick: () => { s.status = 'draft'; s.approvedHash = null; s.changedHash = null; M.toast('已撤销生效，回到草案', { duration: 2200 }); M.render(); } }) : null,
        s.status === 'approved' ? M.btn('模拟：Git 中修改了 SKILL.md', { sm: true, ghost: true, title: '演示：外部修改文件不会改变生效版本', onclick: () => { s.changedHash = 'sha256:' + M.hash(s.id + 'x') + '…e04'; s.status = 'changed'; M.render(); } }) : null),
      M.section('适用场景', h('p', { class: 'mem-p' }, s.scene)), M.section('前提环境', h('p', { class: 'mem-p' }, s.env)),
      M.section('步骤', h('ol', { class: 'mem-ol' }, s.steps.map((x) => h('li', null, x)))),
      M.kv([['验证方式', s.verify], ['成功判据', s.success], ['失败案例', s.failure], ['成功运行', `${s.runs} 次独立验证`]]),
      M.section('来源', h('div', { class: 'mem-inline' }, s.sources.map((id) => { const m = M.memById(id); return h('button', { type: 'button', class: 'mem-cite', disabled: !m || m.status === 'forgotten', onclick: () => M.openMemory(id) }, M.icon('link', 11), id); }))),
      M.section('审查项', M.kv([['敏感信息', h('span', { class: 'mem-inline' }, M.badge(s.sensitive.ok ? '通过' : '需确认', s.sensitive.ok ? 'success' : 'warning'), s.sensitive.text)], ['许可证', s.license]]),
        !s.sensitive.ok ? h('label', { class: 'hu-switch-row mem-ack' }, h('input', { type: 'checkbox', class: 'hu-check', checked: !!s.ack, onchange: (e) => { s.ack = e.target.checked; M.render(); } }), h('span', null, '我已核对脱敏位置')) : null),
      M.section('Diff', h('div', { class: 'mem-diffbox hu-mono' }, s.diffLines.map((l) => h('div', null, l)))));
    if (needAck) side.querySelector('[data-fk="sk-approve"]') && side.querySelector('[data-fk="sk-approve"]').setAttribute('disabled', '');
    return side;
  }
  function approve(s, hash) {
    if (!s.sensitive.ok && !s.ack) { M.toast('请先确认敏感信息检查：勾选“我已核对脱敏位置”', { tone: 'danger' }); return; }
    K.confirm({ title: '批准这个内容 hash？', message: h('div', { class: 'mem-stack' }, h('p', { class: 'mem-p' }, '批准只对下面这个内容 hash 生效。之后文件被修改，需要重新批准，生效版本不会被替换。'), h('div', { class: 'hu-mono mem-hashbox' }, hash), h('p', { class: 'mem-muted' }, '批准不会运行任何脚本，也不会安装 Harness Hook。')), confirmLabel: '批准', onConfirm: () => { s.status = 'approved'; s.approvedHash = hash; s.changedHash = null; s.note = null; M.toast('已批准，生效 hash 已固定', { duration: 2600 }); M.render(); } });
  }

  /* ---------- 自动化中心（示意）---------- */
  const BSTAT = { success: '成功', partial: '部分覆盖', noop: '无变化', failed: '失败', cancelled: '已取消', running: '构建中' };
  M.viewAutomations = function viewAutomations(root) {
    const u = M.S.ui; const p = M.S.plan;
    const page = h('div', { class: 'hu-page' });
    page.append(h('div', { class: 'hu-page-head' }, h('div', null, h('h1', { class: 'hu-page-title' }, '自动化中心'), h('p', { class: 'hu-page-sub' }, '示意：自动化中心由界面修复 Change 负责。这里只演示知识库记忆整理计划的入口与手动发生。')), h('div', { class: 'hu-page-actions' }, M.btn('返回知识库', { icon: 'arrowLeft', fk: 'back-kb', onclick: () => { u.section = 'notes'; u.mode = 'memory'; M.render(); } }))));
    const body = h('div', { class: 'hu-page-body', 'data-scroll': 'auto' });
    if (u.autoNote) body.append(M.alert('success', u.autoNote.text, u.autoNote.go ? M.btn('去审核队列', { sm: true, onclick: () => { u.section = 'notes'; u.mode = 'memory'; u.memTab = 'review'; u.autoNote = null; M.render(); } }) : null), h('div', { class: 'mem-gap' }));
    if (p.deleted) body.append(M.empty('refresh', '记忆整理计划已删除', '删除后，重启、启用或缺配置恢复都不会自动重建；知识库的显式读写不受影响。', M.btn('重新创建计划', { primary: true, onclick: () => { p.deleted = false; p.paused = false; M.render(); } })));
    else {
      const stat = p.paused ? ['已暂停', 'warning'] : ['运行中', 'success'];
      const p2 = M.S.plan2; const stat2 = p2.paused ? ['已暂停', 'warning'] : ['运行中', 'success'];
      const planRow = (pl, st, focus, name, run) => ({ key: pl.id, selected: focus, cells: [h('span', { class: 'mem-src' }, h('strong', null, pl.name), h('span', { class: 'mem-muted hu-mono' }, `planId ${pl.id}`)), M.badge('notes'), pl.schedule, M.badge(st[0], st[1]),
        h('span', { class: 'mem-row-actions' }, M.btn(pl.paused ? '恢复' : '暂停', { sm: true, icon: pl.paused ? 'play' : 'pause', onclick: () => { pl.paused = !pl.paused; M.render(); } }), M.btn(name, { sm: true, icon: 'bolt', primary: true, title: '暂停时也可手动执行一次，计划保持暂停', fk: pl === p ? 'run-now' : 'run-now-wiki', disabled: pl === p2 && !!M.S.running, onclick: run }), pl === p ? M.btn('删除', { sm: true, danger: true, onclick: () => K.confirm({ title: '删除整理计划？', message: '删除后不会自动重建，已有记忆保留。', danger: true, confirmLabel: '删除计划', onConfirm: () => { p.deleted = true; M.render(); } }) }) : null)] });
      body.append(M.section('计划', M.table({ label: '计划', density: 'standard', cols: 'minmax(0,1fr) 72px 190px 84px 280px', head: ['名称', '来源', '周期', '状态', '操作'], endCols: [4], headEnd: [4],
        rows: [planRow(p, stat, u.autoFocus === true, '立即整理', runNow), planRow(p2, stat2, u.autoFocus === 'wiki', '立即更新', async () => { await M.runBuild('manual'); const b = M.S.builds[0]; u.autoNote = { text: `Wiki 更新手动发生 ${b.occ}：${BSTAT[M.buildState(b)]}。${M.buildNote(b)}`, wiki: true }; M.render(); })] })));
      if (p.paused || p2.paused) body.append(h('div', { class: 'mem-gap' }), M.alert('info', '计划已暂停：不再自动发生；手动执行仍可创建一次发生，计划保持暂停。'));
      body.append(M.section('运行记录 · 知识库记忆整理', M.table({ label: '记忆整理运行记录', density: 'compact', cols: '150px 72px 120px minmax(0,1fr)', head: ['时间', '类型', '结果', '说明'], rows: p.runs.map((r) => ({ key: r.id, cells: [M.fmtDT(r.at), M.badge(r.kind === 'manual' ? '手动' : '计划', r.kind === 'manual' ? 'accent' : null), M.badge({ ok: '成功', failed: '失败 · 重试中', blocked: '已阻止' }[r.status], { ok: 'success', failed: 'danger', blocked: 'warning' }[r.status]), h('span', { class: 'hu-ellip' }, r.stats)] })) })),
        M.section('运行记录 · Wiki 更新（occurrence / 费用）', M.table({ label: 'Wiki 更新运行记录', density: 'compact', cols: '130px 150px 70px 90px 100px minmax(0,1fr)', head: ['时间', 'occurrence', '类型', '结果', '费用', '说明'], rows: M.S.builds.map((b) => ({ key: b.id, cells: [M.fmtDT(b.at), h('span', { class: 'hu-mono' }, b.occ), M.badge(b.kind === 'manual' ? '手动' : '计划', b.kind === 'manual' ? 'accent' : null), M.badge(BSTAT[M.buildState(b)], { success: 'success', partial: 'warning', noop: null, failed: 'danger', cancelled: 'warning', running: 'accent' }[M.buildState(b)]), `${b.cost.tokens} · ¥${b.cost.yuan}`, h('span', { class: 'hu-ellip' }, M.buildNote(b))] })) }), h('div', { class: 'mem-row-actions' }, M.btn('在知识库查看构建详情', { sm: true, icon: 'arrowLeft', onclick: () => { u.section = 'notes'; u.mode = 'wiki'; u.wikiView = 'build'; M.render(); } }))));
    }
    page.append(body); root.append(page);
    if (u.autoFocus) { const w = u.autoFocus === 'wiki'; u.autoFocus = false; setTimeout(() => { const b = document.querySelector(w ? '[data-fk="run-now-wiki"]' : '[data-fk="run-now"]'); if (b) b.focus(); }, 30); }
  };
  async function runNow(e) {
    const u = M.S.ui; const btn = e.currentTarget; btn.disabled = true; await M.sleep(420);
    const r = M.runPlanNow();
    if (r.blocked) { M.toast(r.blocked === 'model-unconfigured' ? 'blocked:model-unconfigured：未配置提取模型，没有读取任何会话' : '计划已删除', { tone: 'danger' }); u.autoNote = null; }
    else u.autoNote = r.added ? { text: `已创建一次手动发生：新增 ${r.added} 条候选${M.S.plan.paused ? '（计划保持暂停）' : ''}。`, go: true } : { text: '手动发生完成：没有新增来源内容（no-op）。' };
    M.render();
  }
})();
