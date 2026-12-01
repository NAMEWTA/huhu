(() => {
  'use strict';
  const {
    $, $$, escapeHtml: esc, icon, button, iconButton, segment, bindActions, renderTerminal, bindTerminal,
    sshFiles, sshPanels, toast,
  } = App;
  const views = [
    ['connection', '连接工作区'], ['files', '独立文件页签'], ['workspace', '工作区运行配置'], ['shared', 'SSH 共享工具'],
  ];
  const drawerTabs = [['files', '文件'], ['forwarding', '隧道'], ['monitor', '监控'], ['transfers', '传输']];
  let currentView, drawer, drawerOpen, terminal;

  function reset() {
    sshFiles.reset();
    sshPanels.reset();
    currentView = 'connection';
    drawer = 'files';
    drawerOpen = true;
    terminal = {
      cwd: sshFiles.project, history: [],
      output: '连接已建立 · ubuntu26\n当前目录 /home/wta/projects/huhu\n输入 help 查看模拟 SSH 命令。\n\n',
    };
  }

  function prompt() {
    const home = terminal.cwd === sshFiles.home ? '~' : terminal.cwd.split('/').at(-1) || '/';
    return `wta@ubuntu26:${home} $`;
  }

  function followDirectory(path) {
    terminal.cwd = path;
    const label = $('.ssh-connection .terminal-prompt');
    if (label) label.textContent = prompt();
  }

  function sshCommand(line) {
    if (line === 'clear') return null;
    if (line === 'pwd') return terminal.cwd;
    if (line === 'ls') return sshFiles.ls(terminal.cwd).join('  ');
    if (line === 'git status') return terminal.cwd === sshFiles.project ? '位于分支 main\n工作区干净' : '当前目录没有 Git 仓库。';
    if (line === 'help') return '可用命令：ls、pwd、cd、git status、clear、help';
    if (line === 'cd' || line.startsWith('cd ')) {
      const destination = line.slice(2).trim();
      const next = sshFiles.normalize(!destination || destination === '~' ? sshFiles.home : destination, terminal.cwd);
      if (!sshFiles.directory(next)) return `目录不存在：${next}`;
      terminal.cwd = next;
      if (sshFiles.follow) {
        sshFiles.navigate(next, { terminal: true });
        renderPanel();
      }
      return '';
    }
    return `模拟 SSH 终端无法识别「${line}」。输入 help 查看可用命令。`;
  }

  function renderSsh(workspace) {
    workspace.innerHTML = `<section class="ssh-workbench" id="ssh-page" aria-label="SSH 工作台">
      <header class="ssh-head">
        <div class="inline ssh-host"><span class="host-icon">${icon('terminal', 17)}</span>
          <div><h1>ubuntu26</h1><p class="meta"><i class="online-dot"></i> 已连接 <span class="ssh-ip">· wta@ubuntu26:22</span></p></div>
        </div>
        ${segment('SSH 工作台页签', views, currentView, 'ssh-view')}
        ${currentView === 'connection' ? iconButton(drawerOpen ? '收起面板' : '打开面板', 'panel-left',
          `data-action="toggle-drawer" aria-expanded="${drawerOpen}" aria-controls="ssh-drawer"`) : ''}
      </header>
      ${currentView === 'connection' ? `<div class="ssh-connection ${drawerOpen ? '' : 'drawer-closed'}">
        <div class="ssh-terminal-host">${renderTerminal({ title: 'SSH 终端', connection: 'wta@ubuntu26', prompt: prompt(), output: terminal.output })}</div>
        <aside class="ssh-drawer" id="ssh-drawer" aria-label="SSH 面板" ${drawerOpen ? '' : 'hidden'}>
          <header class="ssh-drawer-tabs">${segment('面板页签', drawerTabs, drawer, 'ssh-drawer-tab')}</header>
          <div id="ssh-panel-content" class="ssh-panel-content"></div>
        </aside>
      </div>` : `<div id="ssh-panel-content" class="ssh-panel-content ${currentView === 'files' ? 'ssh-standalone' : 'ssh-settings'}"></div>`}
    </section>`;
    const page = $('#ssh-page', workspace);
    if (currentView === 'connection') bindTerminal($('.ssh-terminal-host', page), terminal, sshCommand, prompt);
    renderPanel();
    bindActions(page, {
      'ssh-view': (control) => setView(control.dataset.value),
      'ssh-drawer-tab': (control) => {
        drawer = control.dataset.value;
        $$('[data-action="ssh-drawer-tab"]', page).forEach((item) => item.setAttribute('aria-pressed', String(item === control)));
        renderPanel();
      },
      'toggle-drawer': () => {
        drawerOpen = !drawerOpen;
        renderSsh(workspace);
        $('[data-action="toggle-drawer"]', workspace).focus();
      },
    });
  }

  function focusControl(value) {
    if (!value) return;
    const selector = value.startsWith('#') || value.startsWith('[') ? value : `[data-action="${value}"]`;
    const control = $(selector, $('#ssh-page'));
    if (!control || control.disabled) return false;
    control.focus({ preventScroll: true });
    if (control.name === 'address') control.select();
    return true;
  }

  function panelKey() {
    return currentView === 'connection' ? drawer : currentView;
  }

  function renderPanel(focus, fallback) {
    const content = $('#ssh-panel-content');
    if (!content || currentView === 'connection' && !drawerOpen) return;
    const panel = panelKey();
    if (panel === 'files') {
      const fileScroll = $('.ssh-file-scroll', content)?.scrollTop || 0;
      content.innerHTML = sshFiles.render();
      sshFiles.bind($('#ssh-files-panel', content));
      $('.ssh-file-scroll', content).scrollTop = fileScroll;
    } else {
      content.innerHTML = sshPanels[panel].render();
      sshPanels.bind(content.firstElementChild, panel);
    }
    if (focus && !focusControl(focus)) focusControl(fallback);
  }

  function setView(view) {
    currentView = view;
    const workspace = $('#workspace');
    renderSsh(workspace);
    focusControl(`[data-action="ssh-view"][data-value="${view}"]`);
  }

  function transferChanged() {
    if (App.route !== 'ssh') return;
    const panel = panelKey();
    if (panel === 'files') sshFiles.updateRows();
    else if (panel === 'transfers') {
      const focus = document.activeElement;
      const filter = $('[data-action="transfer-filter"][aria-pressed="true"]');
      const action = focus?.dataset.action;
      const focusSelector = focus?.dataset.id
        ? `[data-action^="transfer-"][data-id="${focus.dataset.id}"]`
        : focus?.id ? `#${focus.id}` : action === 'transfer-filter'
          ? `[data-action="transfer-filter"][data-value="${focus.dataset.value}"]` : '';
      renderPanel(focusSelector, filter && `[data-action="transfer-filter"][data-value="${filter.dataset.value}"]`);
    }
  }

  function launchWorkspace(config) {
    if (!sshFiles.directory(config.path)) {
      toast('此预设的工作目录已不存在，请编辑运行配置。');
      return;
    }
    terminal.cwd = config.path;
    sshFiles.navigate(config.path, { terminal: true });
    drawerOpen = config.layout !== 'terminal';
    drawer = config.layout === 'split' ? 'monitor' : 'files';
    if (config.command) {
      const prefix = prompt();
      terminal.history.push(config.command);
      const result = sshCommand(config.command);
      terminal.output = result === null ? '' : `${terminal.output}${prefix} ${config.command}\n${result}\n`;
    }
    setView('connection');
    $('.ssh-terminal-host input')?.focus();
    toast(`已打开「${config.name}」工作区`);
  }

  reset();
  App.modules.ssh = { render: renderSsh, reset };
  App.ssh = {
    view: () => currentView, setView, renderPanel, followDirectory, launchWorkspace, transferChanged,
    addTransfer: sshPanels.addTransfer,
  };
})();
