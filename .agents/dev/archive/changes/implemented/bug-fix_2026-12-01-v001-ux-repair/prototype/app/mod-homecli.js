(() => {
  'use strict';
  const { $, escapeHtml: esc, normalizePath, icon, button, iconButton, field, input, dialog, error, fieldError, toast, bindActions } = App;

  const machines = { local: '本机', ubuntu26: 'ubuntu26' };
  const projectPath = '/home/wta/projects/huhu';
  const vaultPath = '/home/wta/Vault';
  const savedKey = 'huhu-v001-ux-prototype-spaces';
  const sessionSamples = [
    { id: 'ubuntu26/t23z', machine: 'ubuntu26', path: projectPath, name: 'Herdr-core workbench wave report02' },
    { id: 'local/t12a', machine: 'local', path: vaultPath, name: 'codex-ux-check' },
  ];

  function readSaved() {
    try {
      const value = JSON.parse(localStorage.getItem(savedKey) || '[]');
      return Array.isArray(value) ? value.filter((space) => typeof space?.name === 'string' && typeof space?.path === 'string') : [];
    } catch {
      return [];
    }
  }

  function writeSaved() {
    try {
      localStorage.setItem(savedKey, JSON.stringify(savedSpaces));
    } catch {
      // file:// 存储不可用时，当前页面仍保有已保存空间。
    }
  }

  const initialScreen = (session) => [
    `已附着 ${session.id} · ${session.name}`,
    `当前目录 ${session.path}`,
    '输入 help 查看模拟终端支持的命令。',
  ].join('\n') + '\n\n';

  let savedSpaces = readSaved();
  let sessions, remoteOnline, active, attached;
  function resetSession() {
    sessions = sessionSamples.map((session) => ({
      ...session, running: true, output: initialScreen(session), history: [],
    }));
    remoteOnline = true;
    active = null;
    attached = null;
  }

  function reset() {
    savedSpaces = [];
    writeSaved();
    resetSession();
  }

  function spaceList() {
    const stored = [
      { machine: 'local', name: 'Vault', path: vaultPath },
      ...savedSpaces.map((space) => ({ ...space, machine: 'ubuntu26' })),
    ];
    const keyed = new Map(stored.map((space) => [`${space.machine}:${space.path}`, { ...space, sessions: [] }]));
    for (const session of sessions.filter((item) => item.running)) {
      const key = `${session.machine}:${session.path}`;
      if (!keyed.has(key)) keyed.set(key, {
        name: session.path.split('/').at(-1) || '/', path: session.path, machine: session.machine, derived: true, sessions: [],
      });
      keyed.get(key).sessions.push(session);
    }
    return [...keyed.values()];
  }

  function currentSpace() {
    if (!active) return null;
    return spaceList().find(({ machine, path }) => machine === active.machine && path === active.path) || active;
  }

  function renderTerminal({ title, connection, prompt, output, notice = '', command = true }) {
    return `<div class="terminal">
      <div class="terminal-top inline spread"><span class="inline ellipsis">${icon('terminal', 14)} <strong class="ellipsis">${esc(title)}</strong></span>
      <span class="meta">${esc(connection)}</span></div>
      ${notice}
      <div class="terminal-screen mono">
        <pre class="terminal-output" data-terminal-output><code>${esc(output)}</code></pre>
        ${command ? `<form class="terminal-command" data-terminal-form>
          <span class="terminal-prompt" aria-hidden="true">${esc(prompt)}</span><input name="command" type="text" aria-label="终端命令" autocomplete="off" spellcheck="false">
        </form>` : ''}
      </div>
    </div>`;
  }

  function bindTerminal(scope, session, run, prompt, focus = false) {
    const form = $('[data-terminal-form]', scope);
    if (!form) return;
    const command = form.elements.command;
    const output = $('[data-terminal-output] code', scope);
    const screen = $('.terminal-screen', scope);
    let historyIndex = session.history.length;
    function scrollToPrompt() { screen.scrollTop = screen.scrollHeight; }
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const line = command.value.trim();
      if (!line) return;
      const prefix = prompt();
      session.history.push(line);
      const result = run(line);
      if (result === null) session.output = '';
      else session.output += `${prefix} ${line}\n${result ? result + '\n' : ''}`;
      historyIndex = session.history.length;
      output.textContent = session.output;
      $('.terminal-prompt', form).textContent = prompt();
      command.value = '';
      scrollToPrompt();
    });
    command.addEventListener('keydown', (event) => {
      if (!['ArrowUp', 'ArrowDown'].includes(event.key) || !session.history.length) return;
      event.preventDefault();
      const step = event.key === 'ArrowUp' ? -1 : 1;
      historyIndex = Math.min(session.history.length, Math.max(0, historyIndex + step));
      command.value = session.history[historyIndex] || '';
    });
    scrollToPrompt();
    if (focus) command.focus();
  }

  function homeCommand(session, command) {
    switch (command) {
      case 'pwd': return session.path;
      case 'ls': return session.machine === 'local' ? '收件箱/  资料/  项目/' : 'AGENTS.md  apps/  packages/  plugins/  pnpm-workspace.yaml';
      case 'git status': return session.machine === 'local' ? '当前目录没有 Git 仓库。' : '位于分支 main\n工作区干净';
      case 'help': return '可用命令：ls、pwd、git status、clear、help';
      case 'clear': return null;
      default: return `模拟终端无法识别「${command}」。输入 help 查看可用命令。`;
    }
  }

  function openSpace(space, sessionId) {
    active = space;
    const running = space.sessions || [];
    attached = running.find(({ id }) => id === sessionId) || running[0] || null;
    renderHome($('#workspace'), { focusTerminal: true });
    if (!attached || (attached.machine === 'ubuntu26' && !remoteOnline)) $('#home-heading')?.focus();
  }

  function renderHome(workspace, { focusTerminal = false } = {}) {
    const spaces = spaceList();
    const running = sessions.filter(({ running }) => running);
    const space = currentSpace();
    const offline = space?.machine === 'ubuntu26' && !remoteOnline;
    const canInput = attached?.running && !offline;
    const stateLabel = attached && !attached.running ? '进程已退出'
      : offline ? '远端已断线' : canInput ? '已附着 · 可交互输入' : '空间总览';
    const prompt = () => `wta@${machines[attached.machine]}:${attached.path.split('/').at(-1)} $`;
    const matchesCurrent = (candidate) => candidate.machine === space?.machine && candidate.path === space?.path;
    workspace.innerHTML = `<div class="home-layout" id="homecli-page">
      <aside class="home-sidebar" aria-label="homecli 工作区导航">
        <section class="home-section" aria-labelledby="home-spaces">
          <h2 id="home-spaces">Spaces</h2>
          ${Object.entries(machines).map(([key, label]) => {
            const online = key === 'local' || remoteOnline;
            return `<div class="inline machine-line">${icon('server', 14)}<span>${label}</span>
              <i class="online-dot ${online ? '' : 'offline'}" aria-hidden="true"></i><span class="sr-only">${online ? '在线' : '离线'}</span></div>
              ${spaces.filter(({ machine }) => machine === key).map((item) => `<button class="tree-entry" type="button" data-action="space" data-machine="${key}" data-path="${esc(item.path)}" aria-pressed="${matchesCurrent(item)}">
                <span class="space-letter" aria-hidden="true">${esc(item.name.slice(0, 1).toUpperCase())}</span>
                <span class="tree-details"><strong class="ellipsis">${esc(item.name)}</strong><small class="meta ellipsis" title="${esc(item.path)}">${esc(item.path)}</small></span>
                ${item.derived ? '<span class="badge success">运行中</span>' : ''}
                ${item.sessions.length ? `<span class="meta" title="${item.sessions.length} 个活跃终端">${item.sessions.length}</span>` : ''}
              </button>`).join('')}
              ${key === 'ubuntu26' ? button(icon('plus', 14) + ' 在这里新建 Space', 'data-action="new-space"', 'ghost compact') : ''}`;
          }).join('')}
        </section>
        <section class="home-section" aria-labelledby="home-agents">
          <h2 id="home-agents">Agents</h2>
          <p class="meta machine-line">运行中 ${running.length}</p>
          ${running.map((session) => {
            const owner = spaces.find((item) => item.sessions.includes(session));
            return `<button class="tree-entry" type="button" data-action="agent" data-id="${session.id}" aria-pressed="${session === attached}">
              ${icon('terminal', 14)}
              <span class="tree-details"><strong class="ellipsis" title="${esc(session.name)}">${esc(session.name)}</strong>
              <small class="meta ellipsis">${machines[session.machine]} · ${esc(owner.name)}</small></span>
              <i class="online-dot ${session.machine === 'ubuntu26' && offlineConnection() ? 'offline' : ''}" aria-hidden="true"></i>
            </button>`;
          }).join('')}
        </section>
      </aside>
      <section class="home-main" aria-labelledby="home-heading">
        <header class="home-header">
          <div class="stack" style="gap: 3px">
            <h1 id="home-heading" tabindex="-1">${space ? esc(space.name) : 'homecli'}</h1>
            ${space ? `<div class="inline wrap"><span class="badge">${machines[space.machine]}</span><span class="mono meta wrap">${esc(space.path)}</span></div>` : ''}
          </div>
          ${space ? `<div class="inline wrap">
            <span class="badge ${canInput ? 'success' : offline ? 'warning' : ''}">${stateLabel}</span>
            ${space.derived && space.sessions.length ? button('保存为常用 Space', 'data-action="save-space"', 'compact') : ''}
            ${attached ? iconButton('关闭视图（仅断开附着）', 'x', 'data-action="detach"') : ''}
          </div>` : ''}
        </header>
        ${attached ? renderTerminal({
          title: attached.name,
          connection: attached.id,
          prompt: prompt(),
          output: attached.output,
          command: canInput,
          notice: !attached.running
            ? '<div class="terminal-notice hu-banner hu-banner-warning" role="status">进程已退出</div>'
            : canInput ? '' : `<div class="terminal-notice hu-banner hu-banner-warning"><span role="status">与 ubuntu26 的连接已中断。</span>${button('重新附着', 'data-action="reattach"', 'compact')}</div>`,
        }) : `<div class="home-overview stack"><h2>${space ? '空间总览' : '运行中的终端'}</h2>
          ${space?.sessions?.length ? space.sessions.map((session) =>
            `<div>${button(icon('terminal') + ' ' + esc(session.name), `data-action="agent" data-id="${session.id}"`)}</div>`).join('')
            : `<p class="meta">${space ? '此空间暂无已附着终端。' : '从 Spaces 或 Agents 打开运行中的终端。'}</p>`}</div>`}
      </section>
    </div>`;
    if (canInput) bindTerminal(workspace, attached, (command) => homeCommand(attached, command), prompt, focusTerminal);
    bindActions($('#homecli-page', workspace), {
      space: (control) => openSpace(spaces.find(({ machine, path }) => machine === control.dataset.machine && path === control.dataset.path)),
      agent: (control) => {
        const session = running.find(({ id }) => id === control.dataset.id);
        openSpace(spaces.find((item) => item.sessions.includes(session)), session.id);
      },
      'save-space': () => {
        savedSpaces.push({ path: space.path, name: space.name });
        writeSaved();
        renderHome(workspace, { focusTerminal: true });
        toast(`「${space.name}」已保存为常用 Space`);
      },
      detach: () => {
        const stillRunning = attached.running;
        attached = null;
        if (space.derived && !space.sessions?.some(({ running }) => running)) active = null;
        renderHome(workspace);
        $('#home-heading')?.focus();
        toast(stillRunning ? '终端视图已断开附着，远端进程继续运行' : '终端视图已关闭');
      },
      reattach: () => {
        remoteOnline = true;
        renderHome(workspace, { focusTerminal: true });
        App.syncDemo();
        toast('已重新附着 ubuntu26 终端');
      },
      'new-space': () => {
        dialog({
          title: '在 ubuntu26 新建 Space', submit: '创建 Space',
          body: `${field('目录', input('path', 'required autofocus placeholder="/home/wta/projects" aria-describedby="space-error"'))}${error('space-error')}`,
          onSubmit(values, form, node) {
            const target = values.get('path').trim();
            if (!target.startsWith('/')) return fieldError(form, 'path', '请输入绝对目录路径。');
            const path = normalizePath(target);
            if (spaceList().some((item) => item.machine === 'ubuntu26' && item.path === path)) return fieldError(form, 'path', '该目录已有 Space。');
            const created = { name: path.split('/').at(-1) || '/', path };
            savedSpaces.push(created);
            writeSaved();
            node.close('save');
            openSpace({ ...created, machine: 'ubuntu26' });
            toast(`已创建「${created.name}」`);
          },
        });
      },
    });
  }

  function offlineConnection() { return !remoteOnline; }
  function simulateExit() {
    if (active?.machine !== 'ubuntu26' && sessions[0].running) {
      active = spaceList().find((space) => space.sessions.includes(sessions[0]));
      attached = sessions[0];
    }
    sessions.filter(({ machine }) => machine === 'ubuntu26').forEach((session) => {
      if (session.running) session.output += '\n[进程已退出]\n';
      session.running = false;
    });
    App.navigate('homecli', () => $('#home-heading')?.focus());
    toast('ubuntu26 的模拟终端已全部退出');
  }

  function simulateConnection() {
    remoteOnline = !remoteOnline;
    if ((!attached || attached.machine !== 'ubuntu26') && sessions[0].running) {
      active = spaceList().find((space) => space.sessions.includes(sessions[0]));
      attached = sessions[0];
    }
    App.navigate('homecli', () => {
      if (remoteOnline) $('[data-terminal-form] input')?.focus();
      else $('[data-action="reattach"]')?.focus();
    });
    toast(remoteOnline ? 'ubuntu26 已重连' : 'ubuntu26 连接已断开');
  }

  resetSession();
  App.modules.homecli = { render: renderHome, reset, simulateExit, simulateConnection, offlineConnection };
  Object.assign(App, { renderTerminal, bindTerminal });
})();
