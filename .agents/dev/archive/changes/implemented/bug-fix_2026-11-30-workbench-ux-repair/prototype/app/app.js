/* 工作台外壳与演示面板。模块通过 App.register({id,title,icon,state(),render(root,ctx),steps,scenes,flags}) 接入。 */
(function (root) {
  'use strict';
  const { h, icon } = Kit;
  const App = {
    mods: {}, order: [], states: {}, flags: {}, open: [], active: null,
    vault: { name: '20261130', list: ['20261130', '示例 Vault'] }, dirty: {}, running: {}, strip: null, extraN: 0,
  };
  App.register = (m) => { App.mods[m.id] = m; App.order.push(m.id); };
  App.stateOf = (id) => App.states[id] || (App.states[id] = App.mods[id].state());
  App.status = (t) => { document.getElementById('status').textContent = t; };

  function ctxFor(m) { return { state: App.stateOf(m.id), flags: App.flags, rerender: App.rerender, app: App }; }

  App.refreshDemo = () => drawDemo();
  App.rerender = function () {
    const main = document.getElementById('main'), m = App.mods[App.active];
    if (!m) { main.replaceChildren(h('div', { class: 'mod-pane' }, h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, icon('panel-left', 22)), h('div', { class: 'hu-empty-title' }, '没有打开的功能'), h('div', { class: 'hu-empty-text' }, '从左侧模块栏打开一个功能，或重新打开全部。'), h('button', { type: 'button', class: 'hu-btn is-primary', onclick: () => App.go(App.order[0]) }, '打开 ' + App.mods[App.order[0]].title)))); return; }
    const scrolls = [...main.querySelectorAll('.hu-page-body,.mod-side-scroll,.mod-scroll,[data-scroll]')].map((e) => e.scrollTop);
    const fk = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.fk;
    main.replaceChildren();
    const pane = h('div', { class: 'mod-pane', 'data-module': m.id }); main.appendChild(pane);
    m.render(pane, ctxFor(m));
    [...main.querySelectorAll('.hu-page-body,.mod-side-scroll,.mod-scroll,[data-scroll]')].forEach((e, i) => { if (scrolls[i] != null) e.scrollTop = scrolls[i]; });
    if (fk) { const t = main.querySelector('[data-fk="' + fk + '"]'); if (t) { t.focus({ preventScroll: true }); if (t.setSelectionRange && /^(text|search|)$/.test(t.type || '') && t.tagName === 'INPUT') { const n = t.value.length; t.setSelectionRange(n, n); } } }
  };

  App.go = function (id) {
    if (!App.mods[id]) return;
    if (!App.open.includes(id)) App.open.push(id);
    App.active = id; drawShell(); App.rerender(); drawDemo();
    App.status(App.mods[id].title + ' · 就绪');
  };
  App.closeTabs = function (ids) {
    const open = App.open.slice(), ai = open.indexOf(App.active);
    App.open = open.filter((x) => !ids.includes(x));
    ids.forEach((id) => { delete App.dirty[id]; delete App.running[id]; if (App.mods[id] && App.mods[id].extra) { delete App.mods[id]; delete App.states[id]; } });
    if (!App.open.includes(App.active)) {
      let next = null; for (let i = ai - 1; i >= 0; i--) if (App.open.includes(open[i])) { next = open[i]; break; }
      if (!next) for (let i = ai + 1; i < open.length; i++) if (App.open.includes(open[i])) { next = open[i]; break; }
      App.active = next;
    }
    drawShell(); App.rerender(); drawDemo();
  };
  App.close = (id) => App.closeTabs([id]);
  App.setFlagState = function (kind, id, v) { (kind === 'dirty' ? App.dirty : App.running)[id] = v; drawShell(); drawDemo(); };
  App.openTerminal = function () {
    const id = 'term-1';
    if (!App.mods[id]) App.mods[id] = { id, extra: true, title: '终端 · build-02', icon: 'terminal', state: () => ({}), render: (root) => { root.append(h('div', { class: 'hu-page' }, h('div', { class: 'hu-page-body' }, h('pre', { class: 'hu-mono', style: { margin: 0, padding: '12px', border: '1px solid var(--line)', borderRadius: 'var(--radius-card)', background: 'var(--term-bg)', color: 'var(--term-fg)', lineHeight: 1.6 } }, 'wen@build-02:~$ ./build.sh --release\n[12:01:03] 编译 packages/ui …\n[12:01:41] 打包 Windows x64 …\n[12:02:17] 上传产物 62%▍\n（模拟终端会话：关闭这个标签会结束它）')))); } };
    if (!App.open.includes(id)) App.open.push(id);
    App.running[id] = true; App.active = id; drawShell(); App.rerender(); drawDemo();
  };
  App.openMany = function (n) {
    App.order.forEach((id) => { if (!App.open.includes(id)) App.open.push(id); });
    while (App.open.length < n) { const k = ++App.extraN, id = 'doc-' + k; App.mods[id] = { id, extra: true, title: '示例文档 ' + k + (k % 3 === 0 ? ' · 一个比较长的标题' : ''), icon: 'file-text', state: () => ({}), render: (root) => { root.append(h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, icon('file-text', 22)), h('div', { class: 'hu-empty-title' }, '演示用标签 ' + k), h('div', { class: 'hu-empty-text' }, '没有内容，只用来看标签栏的单行收起与多行换行。'))); } }; App.open.push(id); }
    drawShell(); App.rerender(); drawDemo();
  };
  App.reset = function (all) {
    if (all) { App.states = {}; App.flags = {}; App.vault.name = App.vault.list[0]; App.dirty = {}; App.running = {}; Object.keys(App.mods).forEach((k) => { if (App.mods[k].extra) { delete App.mods[k]; App.open = App.open.filter((x) => x !== k); } }); if (!App.open.length) App.open = [App.order[0]]; if (!App.mods[App.active]) App.active = App.open[0]; }
    else if (App.mods[App.active]) { delete App.states[App.active]; delete App.dirty[App.active]; delete App.running[App.active]; }
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    drawShell(); App.rerender(); drawDemo(); Kit.toast(all ? '已重置全部演示数据' : '已重置当前模块', { duration: 1800 });
  };

  function drawShell() {
    const rail = document.getElementById('rail');
    rail.replaceChildren(...App.order.map((id) => { const m = App.mods[id]; return h('button', { type: 'button', title: m.title, 'aria-label': m.title, 'aria-current': App.active === id ? 'page' : null, onclick: () => App.go(id) }, icon(m.icon, 20), App.dirty[id] ? h('span', { class: 'hu-tab-dot', style: { position: 'absolute', top: '6px', right: '6px' } }) : null); }));
    App.strip.update({ tabs: App.open.map((id) => ({ id, title: App.mods[id].title, icon: App.mods[id].icon, dirty: !!App.dirty[id], running: !!App.running[id] })), active: App.active });
    const v = document.getElementById('vault'); v.replaceChildren(icon('folder', 14), App.vault.name, icon('chevron-down', 12));
  }

  function drawDemo() {
    const body = document.getElementById('demo-body'), m = App.mods[App.active] || { id: '', title: '（无）' };
    const theme = document.documentElement.dataset.theme, mode = document.documentElement.dataset.mode;
    const sel = (opts, val, on) => { const s = h('select', { class: 'hu-select', onchange: () => on(s.value) }, opts.map((o) => h('option', { value: o[0], selected: o[0] === val }, o[1]))); return s; };
    const sec = (t, ...c) => h('section', null, h('h3', null, t), ...c);
    Kit.fill(body,
      sec('外观', h('div', { class: 'demo-row' },
        sel([['claude', 'Claude'], ['apple', 'Apple'], ['notion', 'Notion'], ['vercel', 'Vercel']], theme, (v) => { document.documentElement.dataset.theme = v; }),
        sel([['light', '浅色'], ['dark', '深色']], mode, (v) => { document.documentElement.dataset.mode = v; }))),
      m.steps ? sec('走查步骤 · ' + m.title, h('ol', null, m.steps.map((s) => h('li', null, s.run ? h('button', { type: 'button', onclick: () => { s.run(ctxFor(m)); } }, s.text) : s.text)))) : null,
      m.scenes ? sec('场景跳转', h('div', { class: 'demo-row' }, m.scenes.map((s) => h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); s.run(ctxFor(m)); App.rerender(); drawDemo(); } }, s.label)))) : null,
      m.flags ? sec('故障与权限注入', m.flags.map((f) => h('label', { class: 'demo-flag' }, h('input', { type: 'checkbox', class: 'hu-check', checked: !!App.flags[f.key], onchange: (e) => { App.flags[f.key] = e.target.checked; } }), f.label))) : null,
      sec('标签栏', h('div', { class: 'demo-row' }, h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => App.openMany(14) }, '打开很多模块（14 个标签）')), h('label', { class: 'demo-flag' }, h('input', { type: 'checkbox', class: 'hu-check', checked: !!App.dirty.knowledge, onchange: (e) => App.setFlagState('dirty', 'knowledge', e.target.checked) }), '知识库标签有未保存草稿'), h('div', { class: 'demo-row' }, h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => App.openTerminal() }, '打开一个运行中的终端标签（关闭会结束运行）'))),
      h('div', { class: 'demo-row' }, h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => App.reset(false) }, '重置当前模块'), h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => App.reset(true) }, '重置全部')));
  }

  function palette() {
    const input = h('input', { class: 'hu-input', placeholder: '输入模块名称，Enter 打开', 'aria-label': '搜索与命令' });
    const list = h('div', { role: 'listbox', style: { display: 'grid', gap: '2px' } });
    let idx = 0, items = [];
    const draw = () => { const q = input.value.trim(); items = App.order.filter((id) => App.mods[id].title.includes(q)); idx = Math.min(idx, Math.max(items.length - 1, 0));
      list.replaceChildren(...(items.length ? items.map((id, i) => h('button', { type: 'button', role: 'option', 'aria-selected': String(i === idx), class: 'hu-menu-item', style: i === idx ? { background: 'var(--muted-bg)' } : null, onclick: () => { api.close(); App.go(id); } }, icon(App.mods[id].icon), h('span', { class: 'hu-grow' }, '打开 ' + App.mods[id].title))) : [h('div', { class: 'hu-state-row' }, '没有匹配的命令')])); };
    input.addEventListener('input', draw);
    input.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(idx + 1, items.length - 1); draw(); } else if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(idx - 1, 0); draw(); } else if (e.key === 'Enter') { e.preventDefault(); if (items[idx]) { api.close(); App.go(items[idx]); } } });
    const api = Kit.dialog({ title: '搜索与命令', main: [input, list], primary: null, noCancel: true }); draw();
  }

  App.start = function () {
    App.strip = Kit.tabStrip(document.getElementById('tabs'), { label: '已打开的功能', storageKey: 'huhu-proto-tab-layout', onActivate: (id) => App.go(id), onClose: (ids) => App.closeTabs(ids), menuExtra: (t) => (t.id === 'knowledge' ? [{ label: '复制 Vault 路径', icon: 'copy', onSelect: () => Kit.toast('已复制 Vault 路径（演示）', { duration: 1500 }) }, { label: '在文件树中显示', icon: 'folder-open', onSelect: () => Kit.toast('已在文件树中显示（演示）', { duration: 1500 }) }] : []) });
    App.order.forEach((id) => App.stateOf(id));
    document.getElementById('palette-ico').replaceChildren(icon('search', 14));
    document.getElementById('demo-ico').replaceChildren(icon('sliders', 14));
    document.getElementById('brand').addEventListener('click', () => App.go(App.order[0]));
    document.getElementById('palette').addEventListener('click', palette);
    document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('dialog[open]')) palette(); } });
    document.getElementById('vault').addEventListener('click', (e) => Kit.menu(e.currentTarget, [{ head: '切换 Vault' }, ...App.vault.list.map((n) => ({ label: n, checked: n === App.vault.name, onSelect: () => { App.vault.name = n; drawShell(); App.rerender(); Kit.toast('已切换到 Vault「' + n + '」'); } })), { sep: true }, { label: '打开文件夹…', icon: 'folder-open', disabled: true }]));
    const tg = document.getElementById('demo-toggle'), demo = document.getElementById('demo');
    tg.addEventListener('click', () => { const c = demo.toggleAttribute('data-collapsed'); tg.setAttribute('aria-expanded', String(!c)); });
    demo.setAttribute('data-collapsed', ''); tg.setAttribute('aria-expanded', 'false');
    const first = (location.hash || '').slice(1);
    App.go(App.mods[first] ? first : App.order[0]);
  };
  root.App = App;
})(window);
