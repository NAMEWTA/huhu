/* 工作台外壳与演示面板。模块通过 App.register({id,title,icon,state(),render(root,ctx),steps,scenes,flags}) 接入。 */
(function (root) {
  'use strict';
  const { h, icon } = Kit;
  const App = {
    mods: {}, order: [], states: {}, flags: {}, open: [], active: null,
    vault: { name: '20261130', list: ['20261130', '示例 Vault'] },
  };
  App.register = (m) => { App.mods[m.id] = m; App.order.push(m.id); };
  App.stateOf = (id) => App.states[id] || (App.states[id] = App.mods[id].state());
  App.status = (t) => { document.getElementById('status').textContent = t; };

  function ctxFor(m) { return { state: App.stateOf(m.id), flags: App.flags, rerender: App.rerender, app: App }; }

  App.refreshDemo = () => drawDemo();
  App.rerender = function () {
    const m = App.mods[App.active]; if (!m) return;
    const main = document.getElementById('main');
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
  App.close = function (id) {
    const i = App.open.indexOf(id); if (i < 0) return;
    App.open.splice(i, 1);
    if (App.active === id) { App.active = App.open[Math.max(0, i - 1)] || null; }
    if (!App.active) { App.open = [App.order[0]]; App.active = App.order[0]; }
    drawShell(); App.rerender(); drawDemo();
  };
  App.reset = function (all) {
    if (all) { App.states = {}; App.flags = {}; App.vault.name = App.vault.list[0]; }
    else { delete App.states[App.active]; }
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    drawShell(); App.rerender(); drawDemo(); Kit.toast(all ? '已重置全部演示数据' : '已重置当前模块', { duration: 1800 });
  };

  function drawShell() {
    const rail = document.getElementById('rail'), tabs = document.getElementById('tabs');
    rail.replaceChildren(...App.order.map((id) => { const m = App.mods[id]; return h('button', { type: 'button', title: m.title, 'aria-label': m.title, 'aria-current': App.active === id ? 'page' : null, onclick: () => App.go(id) }, icon(m.icon, 20)); }));
    tabs.replaceChildren(...App.open.map((id) => { const m = App.mods[id], sel = App.active === id;
      return h('div', { class: 'ws-tab', role: 'tab', 'aria-selected': String(sel), tabindex: sel ? '0' : '-1', onclick: (e) => { if (!e.target.closest('.ws-tab-x')) App.go(id); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); App.go(id); } } },
        icon(m.icon, 14), m.title,
        h('button', { type: 'button', class: 'ws-tab-x', 'aria-label': '关闭 ' + m.title, tabindex: '-1', onclick: () => App.close(id) }, icon('x', 12))); }));
    const v = document.getElementById('vault'); v.replaceChildren(icon('folder', 14), App.vault.name, icon('chevron-down', 12));
  }

  function drawDemo() {
    const body = document.getElementById('demo-body'), m = App.mods[App.active];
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
