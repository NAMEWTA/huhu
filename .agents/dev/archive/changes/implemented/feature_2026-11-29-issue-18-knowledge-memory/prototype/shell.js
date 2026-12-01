/* 工作台外壳（标题栏 + 页签 + 模块栏 + 状态栏）、知识库侧栏与顶部切换、演示面板、渲染调度。 */
(function () {
  'use strict';
  const M = window.M; const h = M.h; const K = window.Kit;
  const $ = (id) => document.getElementById(id);

  /* ---------- 渲染调度：保留焦点与滚动 ---------- */
  M.render = function render() {
    const main = $('main');
    const scrolls = [...main.querySelectorAll('[data-scroll]')].map((e) => [e.dataset.scroll, e.scrollTop]);
    const ae = document.activeElement; const fk = ae && ae.dataset && ae.dataset.fk;
    const sel = ae && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null;
    main.replaceChildren();
    drawShell();
    if (M.S.ui.section === 'automations') M.viewAutomations(main); else M.viewKnowledge(main);
    scrolls.forEach(([k, v]) => { const e = main.querySelector(`[data-scroll="${k}"]`); if (e) e.scrollTop = v; });
    if (fk) { const t = main.querySelector(`[data-fk="${fk}"]`); if (t) { t.focus({ preventScroll: true }); if (sel && t.setSelectionRange) try { t.setSelectionRange(...sel); } catch (e) { /* 非文本 */ } } }
    drawDemo();
    $('status').textContent = M.S.ui.section === 'automations' ? '自动化中心 · 就绪' : `知识库 · ${M.S.ui.mode === 'all' ? '全部资料' : M.S.ui.mode === 'memory' ? '记忆' : 'Wiki'}`;
    const r = $('status-r'); r.textContent = (M.S.vault.readOnly ? '只读 Vault · ' : '') + M.principal().label + ' · 原型 · 模拟数据，不写入真实文件';
  };

  M.go = (section) => { M.S.ui.section = section; M.render(); };
  M.openMemory = (id, tab) => { const u = M.S.ui; u.section = 'notes'; u.mode = 'memory'; u.memTab = 'list'; u.selMemory = id; u.detailOpen = true; if (tab) u.detailTab = tab; M.render(); };
  M.openNoteAt = (path, quote) => { const u = M.S.ui; u.section = 'notes'; u.mode = 'all'; u.file = path; u.highlight = quote || null; u.cat = 'files'; const parts = path.split('/'); parts.pop(); let acc = ''; parts.forEach((p) => { acc = acc ? acc + '/' + p : p; u.openDirs.add(acc); }); M.render(); setTimeout(() => { const m = document.querySelector('.mem-mark'); if (m) m.scrollIntoView({ block: 'center' }); }, 30); };

  function drawShell() {
    const u = M.S.ui;
    $('rail').replaceChildren(
      railBtn('notes', '知识库', 'book'),
      railBtn('automations', '自动化', 'refresh'),
    );
    const tabs = [['notes', '知识库', 'book'], ['automations', '自动化中心', 'refresh']].filter(([id]) => id === 'notes' || u.autoOpened || u.section === 'automations');
    $('tabs').replaceChildren(...tabs.map(([id, t, ic]) => {
      const sel = u.section === id;
      return h('div', { class: 'ws-tab', role: 'tab', 'aria-selected': String(sel), tabindex: sel ? '0' : '-1', onclick: () => M.go(id) }, M.icon(ic, 14), t);
    }));
    $('vault').replaceChildren(M.icon('folder', 14), M.S.vault.name, M.icon('chevronDown', 12));
    if (u.section === 'automations') u.autoOpened = true;
  }
  function railBtn(id, title, ic) { return h('button', { type: 'button', title, 'aria-label': title, 'aria-current': M.S.ui.section === id ? 'page' : null, onclick: () => M.go(id) }, M.icon(ic, 20)); }

  /* ---------- 演示面板 ---------- */
  const STEPS = [
    ['导航：全部资料 / 记忆 / Wiki', () => { M.S.ui.mode = 'all'; M.S.ui.section = 'notes'; M.render(); }, '顶部切换，不是新应用；文件树始终可见。'],
    ['显式“记住”：打开《发布流程》，选中一段文字', () => { M.openNoteAt('Docs/发布流程.md'); }, '选中文字出现“记住所选”；预览写入内容、来源、有效时间。'],
    ['审核队列：接纳 / 修改后接纳 / 拒绝 / 批量', () => { const u = M.S.ui; u.section = 'notes'; u.mode = 'memory'; u.memTab = 'review'; M.render(); }, '候选带来源机器、provider、会话与原句；冲突与重复单独处理。'],
    ['来源设置：四个开关与撤销来源', () => { const u = M.S.ui; u.section = 'notes'; u.mode = 'memory'; u.memTab = 'sources'; M.render(); }, '按 HC machine → provider 分组；撤销前预览效果。'],
    ['检索：带作用域的命中原因', () => { const u = M.S.ui; u.section = 'notes'; u.mode = 'memory'; u.memTab = 'search'; u.query = '桌面'; u.searchRun = M.runSearch(u.query, u.searchOpts); M.render(); }, '切换主体后权限外结果不出现，也没有计数。'],
    ['更正与时间线 / 遗忘与墓碑', () => M.openMemory('mem-dsk001', 'timeline'), '更正保留有效时间与获知时间；遗忘写明清理范围。'],
    ['Wiki：首页、页面、构建状态与增量更新', () => { const u = M.S.ui; u.section = 'notes'; u.mode = 'wiki'; u.wikiView = 'home'; M.render(); }, '原件在、Wiki 待更新；人工改动形成 override，三方比较。'],
    ['Agent 接入：describe → search → read → 证据', () => { const u = M.S.ui; u.section = 'notes'; u.mode = 'memory'; u.memTab = 'agent'; M.render(); }, '展示 MCP/CLI 入口、开放能力与诊断。'],
    ['整理计划：跳到自动化中心', () => M.go('automations'), '计划由自动化中心管理，知识库不自建调度。'],
    ['Skills 草案：按内容 hash 单独批准', () => { const u = M.S.ui; u.section = 'notes'; u.mode = 'memory'; u.memTab = 'skills'; M.render(); }, '批准绑定 hash，Git 里改文件不偷换生效版本。'],
  ];
  function drawDemo() {
    const body = $('demo-body'); const S = M.S;
    const sel = (opts, val, on, label) => { const s = h('select', { class: 'hu-select', 'aria-label': label, onchange: () => on(s.value) }, opts.map((o) => h('option', { value: o[0], selected: o[0] === val }, o[1]))); return s; };
    const flag = (label, checked, on) => h('label', { class: 'demo-flag' }, h('input', { type: 'checkbox', class: 'hu-check', checked, onchange: (e) => on(e.target.checked) }), h('span', null, label));
    const sec = (t, ...c) => h('section', null, h('h3', null, t), ...c);
    const theme = document.documentElement.dataset.theme, mode = document.documentElement.dataset.mode;
    body.replaceChildren(
      sec('外观', h('div', { class: 'demo-row' }, sel([['claude', 'Claude'], ['apple', 'Apple'], ['notion', 'Notion'], ['vercel', 'Vercel']], theme, (v) => { document.documentElement.dataset.theme = v; }, '主题'), sel([['light', '浅色'], ['dark', '深色']], mode, (v) => { document.documentElement.dataset.mode = v; }, '明暗'))),
      sec('走查步骤', h('ol', null, STEPS.map(([t, run, hint]) => h('li', null, h('button', { type: 'button', onclick: run }, t), h('div', { class: 'demo-hint' }, hint))))),
      sec('场景', h('div', { class: 'demo-row' },
        sel([['owner', '主体：本机所有者'], ['guest_a', '主体：邀请 Web · 仅项目 A'], ['guest_none', '主体：无记忆权限']], S.principal, (v) => { S.principal = v; M.S.ui.srcSel = new Set(); M.render(); }, '当前主体'),
        h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => { M.S.vault.enabled = false; M.S.ui.mode = 'memory'; M.render(); } }, '未启用记忆'),
        h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => { M.S.flags.empty = !M.S.flags.empty; M.render(); } }, M.S.flags.empty ? '恢复示例记忆' : '空记忆库'))),
      sec('演练：来源变化与空态', h('div', { class: 'demo-row' },
        h('button', { type: 'button', class: 'hu-btn is-sm', title: '原文被修改：引用它的 Wiki 页变为待更新', onclick: () => { const n = M.noteByPath('Docs/星港客户端架构.md'); n.rev += 1; n.body.push({ t: 'li', x: '2026-11-30 补充：引擎崩溃后由主进程在 3 秒内重启。' }); M.refreshWikiStatus(); M.render(); } }, '模拟：修改《星港客户端架构》原文'),
        h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => { S.flags.wikiNever = !S.flags.wikiNever; S.ui.mode = 'wiki'; M.render(); } }, S.flags.wikiNever ? '恢复已有 Wiki' : 'Wiki 未生成'),
        h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => { S.flags.noMaterials = !S.flags.noMaterials; S.ui.mode = 'wiki'; M.render(); } }, S.flags.noMaterials ? '恢复资料' : '无可编译资料'))),
      sec('状态与故障', flag('检索预算已用尽（budgetExceeded）', S.flags.budgetLow, (v) => { S.flags.budgetLow = v; M.render(); }), flag('Vault 只读', S.vault.readOnly, (v) => { S.vault.readOnly = v; M.render(); }), flag('模型未配置（blocked:model-unconfigured）', !S.flags.modelConfigured, (v) => { S.flags.modelConfigured = !v; M.render(); }), flag('索引积压（partial 检索）', S.flags.indexLag, (v) => { S.flags.indexLag = v; M.render(); }),
        sel([['cosine', '向量：精确余弦'], ['sqlite-vec', '向量：sqlite-vec'], ['off', '向量：不可用（仅词法）']], S.flags.vector, (v) => { S.flags.vector = v; M.render(); }, '向量后端'),
        flag('下次更正遇到并发提交（VERSION_CONFLICT）', S.faults.conflictOnce, (v) => { S.faults.conflictOnce = v; }), flag('下次遗忘清理在影子历史步骤失败', S.faults.cleanupFailOnce, (v) => { S.faults.cleanupFailOnce = v; }), flag('下次 Wiki 发布失败', S.faults.compileFailOnce, (v) => { S.faults.compileFailOnce = v; })),
      sec('系统回收站（模拟外部操作）', S.trashed.length ? h('div', { class: 'demo-col' }, S.trashed.map((t) => h('div', { class: 'demo-row' }, h('span', { class: 'hu-mono demo-path' }, t.path), h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => { M.restoreFromTrash(t.path); M.render(); } }, '还原')))) : h('div', { class: 'demo-hint' }, '空。删除笔记或遗忘记忆后，文件会出现在这里。')),
      h('div', { class: 'demo-row' }, h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); M.reset(); M.render(); K.toast('已重置全部演示数据', { duration: 1800 }); } }, '重置')),
    );
  }

  /* ---------- 启动 ---------- */
  M.start = function start() {
    $('palette-ico').replaceChildren(M.icon('search', 14));
    $('demo-ico').replaceChildren(M.icon('sparkles', 14));
    $('brand').addEventListener('click', () => M.go('notes'));
    $('palette').addEventListener('click', () => { const u = M.S.ui; u.section = 'notes'; u.mode = 'memory'; u.memTab = 'search'; M.render(); setTimeout(() => { const i = document.querySelector('[data-fk="q"]'); if (i) i.focus(); }, 20); });
    document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('palette').click(); } });
    $('vault').addEventListener('click', (e) => K.menu(e.currentTarget, [{ head: '切换 Vault' }, { label: '20261130', checked: true }, { label: '示例 Vault（本原型不演示）', disabled: true }]));
    const tg = $('demo-toggle'), demo = $('demo');
    tg.addEventListener('click', () => { const c = demo.toggleAttribute('data-collapsed'); tg.setAttribute('aria-expanded', String(!c)); });
    if (innerWidth < 1500 || innerHeight < 700) { demo.setAttribute('data-collapsed', ''); tg.setAttribute('aria-expanded', 'false'); }
    const q = new URLSearchParams(location.hash.slice(1));
    if (q.get('scene') === 'review') { M.S.ui.mode = 'memory'; M.S.ui.memTab = 'review'; }
    M.render();
  };
})();
