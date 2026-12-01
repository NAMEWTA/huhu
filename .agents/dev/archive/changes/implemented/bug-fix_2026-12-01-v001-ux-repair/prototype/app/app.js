(() => {
  'use strict';
  const { root, $, $$, icon, iconButton, button, field, select, bindActions, clearToast, toast } = App;

  const modules = {
    chrome: { label: '桌面界面', walk: '窗控遮罩与选择框', icon: 'panel-left' },
    timezone: { label: '日期与时间', walk: '全局时区、规则与账本', icon: 'clock' },
    tasks: { label: '任务', walk: '状态菜单与新建任务', icon: 'check-square' },
    homecli: { label: 'homecli', walk: 'Space 发现与 Agent 终端', icon: 'terminal' },
    ssh: { label: 'SSH', walk: '文件抽屉与相邻面板', icon: 'server' },
  };

  let onNavigate;
  let maximized = false;
  const workspace = $('#workspace');

  function renderRoute() {
    const hash = location.hash.slice(1);
    const route = Object.hasOwn(modules, hash) ? hash : 'chrome';
    App.route = route;
    const section = modules[route];
    document.title = `${section.label} · Huhu 界面修复原型`;
    $$('#module-tabs a, #module-rail a').forEach((link) => {
      if (link.hash === '#' + route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    $('#status-context').textContent = section.label;
    workspace.scrollTop = 0;
    App.modules[route].render(workspace);
    workspace.scrollTop = 0;
    syncDemo();
    const action = onNavigate;
    onNavigate = undefined;
    action?.();
  }

  function navigate(route, after) {
    if (location.hash === '#' + route || (!location.hash && route === 'chrome')) {
      onNavigate = after;
      renderRoute();
    } else {
      onNavigate = after;
      location.hash = route;
    }
  }

  function setWcoBefore(value) {
    root.toggleAttribute('data-wco-before', value);
    $$('[data-wco-compare]').forEach((control) => { control.checked = value; });
  }

  function demoOpen(open) {
    $('#demo').hidden = !open;
    $('#demo-toggle').setAttribute('aria-expanded', String(open));
    if (open) $('#walkthrough a')?.focus();
    else $('#demo-toggle').focus();
  }

  function syncDemo() {
    $('[name="demo-theme"]').value = root.dataset.theme;
    $('[name="demo-mode"]').value = root.dataset.mode;
    $('[name="remote-state"]').textContent = App.modules.homecli.offlineConnection() ? '模拟远端重连' : '模拟远端断线';
    $('#demo-settings [data-wco-compare]').checked = root.hasAttribute('data-wco-before');
  }

  function resetAll() {
    Object.values(App.modules).forEach((module) => module.reset?.());
    root.dataset.theme = 'claude';
    root.dataset.mode = 'light';
    root.removeAttribute('data-focus-mode');
    setWcoBefore(false);
    maximized = false;
    renderWindowControls();
    $('#tabbar-tools [data-action="focus-mode"]').setAttribute('aria-pressed', 'false');
    clearToast();
    demoOpen(false);
    navigate('chrome');
    toast('已恢复初始演示状态');
  }

  function renderWindowControls() {
    $('#window-controls').innerHTML = App.windowControls({ maximized });
  }

  function bindWindowControls() {
    renderWindowControls();
    $('#window-controls').addEventListener('click', (event) => {
      const control = event.target.closest('[data-window]');
      if (!control) return;
      if (control.dataset.window === 'maximize') {
        maximized = !maximized;
        renderWindowControls();
        $('#window-controls [data-window="maximize"]').focus();
        toast(maximized ? '窗口已模拟最大化' : '窗口已模拟还原');
      } else {
        toast(control.dataset.window === 'minimize' ? '已触发模拟最小化' : '已触发模拟关闭');
      }
    });
  }

  function start() {
    const entries = Object.entries(modules);
    $('#module-tabs').innerHTML = entries.map(([route, info]) =>
      `<a class="module-tab" href="#${route}">${icon(info.icon, 15)}${info.label}</a>`).join('');
    $('#module-rail').innerHTML = entries.map(([route, info]) =>
      `<a href="#${route}" title="${info.label}" aria-label="${info.label}">${icon(info.icon, 17)}</a>`).join('');
    $('#tabbar-tools').innerHTML = `<a class="hu-btn ghost icon" href="#timezone" aria-label="日期与时间设置" title="日期与时间设置">${icon('settings')}</a>
      ${iconButton('专注模式', 'panel-left', 'data-action="focus-mode" aria-pressed="false"')}`;
    bindActions($('#tabbar-tools'), {
      'focus-mode': (control) => control.setAttribute('aria-pressed', String(root.toggleAttribute('data-focus-mode'))),
    });
    $('#walkthrough').innerHTML = entries.map(([route, info]) =>
      `<a href="#${route}">${icon(info.icon, 14)} ${info.walk}</a>`).join('');
    $('#demo-settings').innerHTML = `<div class="demo-appearance">
      ${field('主题', select('demo-theme', [['claude', 'Claude'], ['notion', 'Notion'], ['apple', 'Apple'], ['vercel', 'Vercel']], 'claude'))}
      ${field('明暗模式', select('demo-mode', [['light', '浅色'], ['dark', '深色']], 'light'))}</div>
      <label class="checkline"><input type="checkbox" data-wco-compare>对比：修复前不透明亮框</label>
      <div class="inline wrap">
        ${button('模拟 DST 跳时', 'data-action="dst-gap"', 'compact')}
        ${button('模拟 DST 重叠', 'data-action="dst-overlap"', 'compact')}
      </div>
      <div class="stack demo-scenarios">
        ${button('模拟 ubuntu26 终端全部退出', 'data-action="home-exit"', 'compact')}
        ${button('模拟远端断线', 'data-action="home-connection" name="remote-state"', 'compact')}
      </div>
      <div>${button(icon('undo', 14) + ' 恢复初始状态', 'data-action="reset-all"', 'compact ghost')}</div>`;

    $('#demo-toggle').onclick = () => demoOpen($('#demo').hidden);
    $('#demo-close').onclick = () => demoOpen(false);
    $('#demo').addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) demoOpen(false);
    });
    $('#walkthrough').addEventListener('click', (event) => {
      const link = event.target.closest('a');
      if (!link) return;
      event.preventDefault();
      demoOpen(false);
      navigate(link.hash.slice(1), () => workspace.focus({ preventScroll: true }));
    });
    $('#demo-settings').addEventListener('change', ({ target }) => {
      if (target.name === 'demo-theme') root.dataset.theme = target.value;
      if (target.name === 'demo-mode') root.dataset.mode = target.value;
      if (target.hasAttribute('data-wco-compare')) {
        setWcoBefore(target.checked);
        navigate('chrome');
      }
    });
    bindActions($('#demo-settings'), {
      'dst-gap': () => { demoOpen(false); App.modules.timezone.setDstExample('gap'); },
      'dst-overlap': () => { demoOpen(false); App.modules.timezone.setDstExample('overlap'); },
      'home-exit': () => { demoOpen(false); App.modules.homecli.simulateExit(); },
      'home-connection': () => { demoOpen(false); App.modules.homecli.simulateConnection(); },
      'reset-all': resetAll,
    });
    bindWindowControls();
    window.addEventListener('hashchange', renderRoute);
    renderRoute();
  }

  Object.assign(App, { navigate, setWcoBefore, syncDemo });
  start();
})();
