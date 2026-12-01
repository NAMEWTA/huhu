(() => {
  'use strict';
  const {
    $, $$, escapeHtml: esc, icon, button, iconButton, field, input, select, error, fieldError,
    dialog, popup, menuItem, bindMenus, bindActions, segment, toast,
  } = App;
  let rules, nextRuleId, period, filter, transfers, nextTransferId, timer, preset, presets, sharedTab;

  function reset() {
    clearInterval(timer);
    timer = undefined;
    rules = [
      { id: 1, name: '工作台预览', local: 5173, remote: 5173, enabled: true, auto: false, plan: 'manual' },
      { id: 2, name: '开发数据库', local: 15432, remote: 5432, enabled: false, auto: false, plan: 'manual' },
    ];
    nextRuleId = 3;
    period = '15m';
    filter = 'all';
    transfers = [
      { id: 1, name: 'workspace-assets.zip', direction: '下载', progress: 42, rate: 3, state: 'running' },
      { id: 2, name: 'theme-tokens.css', direction: '上传', progress: 100, state: 'done' },
      { id: 3, name: 'report02.log', direction: '下载', progress: 23, rate: 16, state: 'failed', reason: '远端连接中断' },
    ];
    nextTransferId = 4;
    preset = 'dev';
    presets = {
      dev: { name: '项目开发', layout: 'terminal-files', path: '/home/wta/projects/huhu', command: 'git status' },
      ops: { name: '运维巡检', layout: 'split', path: '/home/wta', command: 'pwd' },
    };
    sharedTab = 'catalog';
  }

  const rulePort = (rule) => rule.auto ? '自动端口' : `127.0.0.1:${rule.local}`;
  const rulePlanNames = { manual: '手动启动', connect: '连接时启动', workspace: '打开工作区时启动' };

  function ForwardingPanel() {
    return `<section class="ssh-panel stack">
      <header class="inline spread"><h2>端口转发</h2>${button(icon('plus', 14) + ' 新建转发', 'data-action="new-forward"', 'compact')}</header>
      <div class="ssh-rows">${rules.map((rule) => {
        const more = popup(`ssh-forward-${rule.id}`, `${rule.name}的更多操作`, (attrs) => iconButton(`操作 ${rule.name}`, 'more-v', attrs),
          menuItem('自动分配本地端口', 'forward-auto', { checked: rule.auto, attrs: `data-id="${rule.id}"` }) +
          menuItem('启动计划…', 'forward-plan', { attrs: `data-id="${rule.id}"` }) +
          menuItem('查看指纹…', 'forward-fingerprint', { attrs: `data-id="${rule.id}"` }) + '<hr>' +
          menuItem('编辑…', 'forward-edit', { attrs: `data-id="${rule.id}"` }) +
          menuItem('删除…', 'forward-delete', { attrs: `data-id="${rule.id}"` }));
        return `<article class="ssh-rule">
          <div class="stack ssh-rule-name"><strong class="ellipsis">${esc(rule.name)}</strong>
            <span class="meta mono wrap" data-rule-port="${rule.id}">${rulePort(rule)} → :${rule.remote}</span>
            ${rule.plan !== 'manual' ? `<span class="meta">${rulePlanNames[rule.plan]}</span>` : ''}</div>
          <button type="button" class="ssh-switch" role="switch" aria-checked="${rule.enabled}" aria-label="${esc(rule.name)} 启用转发"
            data-action="forward-switch" data-id="${rule.id}"><span aria-hidden="true"></span></button>
          <div>${more}</div>
        </article>`;
      }).join('') || '<p class="meta">暂无转发规则</p>'}</div>
    </section>`;
  }

  function forwardDialog(rule) {
    dialog({
      title: rule ? '编辑转发' : '新建转发',
      submit: rule ? '保存' : '创建转发',
      body: `${field('名称', input('ruleName', `value="${esc(rule?.name)}" required autofocus aria-describedby="forward-name-error"`))}
        ${error('forward-name-error')}
        <div class="card-grid">
          <div>${field('本地端口', input('localPort', `type="number" min="1" max="65535" required value="${rule?.local || ''}" aria-describedby="local-port-error"`))}${error('local-port-error')}</div>
          <div>${field('远端端口', input('remotePort', `type="number" min="1" max="65535" required value="${rule?.remote || ''}" aria-describedby="remote-port-error"`))}${error('remote-port-error')}</div>
        </div>`,
      onSubmit(values, form, node) {
        const name = values.get('ruleName').trim();
        const local = form.elements.localPort.valueAsNumber;
        const remote = form.elements.remotePort.valueAsNumber;
        if (!name) return fieldError(form, 'ruleName', '请输入转发名称。');
        if (!form.elements.localPort.validity.valid) return fieldError(form, 'localPort', '请输入 1–65535 的端口号。');
        if (!form.elements.remotePort.validity.valid) return fieldError(form, 'remotePort', '请输入 1–65535 的端口号。');
        if (!rule?.auto && rules.some((item) => item !== rule && !item.auto && item.local === local)) {
          return fieldError(form, 'localPort', '此端口已被另一条规则占用。');
        }
        if (rule) Object.assign(rule, { name, local, remote });
        else rules.push({ id: nextRuleId++, name, local, remote, enabled: false, auto: false, plan: 'manual' });
        node.close('save');
        App.ssh.renderPanel(rule ? `#ssh-forward-${rule.id}-trigger` : 'new-forward');
        toast(rule ? '已保存转发规则' : '已创建转发规则');
      },
    });
  }

  function bindForwarding(scope) {
    const getRule = (control) => rules.find(({ id }) => id === Number(control.dataset.id));
    bindActions(scope, {
      'new-forward': () => forwardDialog(),
      'forward-edit': (control) => forwardDialog(getRule(control)),
      'forward-switch': (control) => {
        const rule = getRule(control);
        rule.enabled = !rule.enabled;
        control.setAttribute('aria-checked', String(rule.enabled));
        toast(rule.enabled ? `「${rule.name}」已启用` : `「${rule.name}」已停止`);
      },
      'forward-auto': (control) => {
        const rule = getRule(control);
        if (rule.auto && rules.some((item) => item !== rule && !item.auto && item.local === rule.local)) {
          toast('原本的固定端口已被占用，请先编辑端口。');
          return;
        }
        rule.auto = !rule.auto;
        control.setAttribute('aria-checked', String(rule.auto));
        $(`[data-rule-port="${rule.id}"]`, scope).textContent = `${rulePort(rule)} → :${rule.remote}`;
        toast(rule.auto ? '已启用自动端口' : '已恢复指定端口');
      },
      'forward-plan': (control) => {
        const rule = getRule(control);
        dialog({
          title: '启动计划', submit: '保存',
          body: field('启动时机', select('plan', Object.entries(rulePlanNames), rule.plan, 'autofocus')),
          onSubmit(values, _form, node) {
            rule.plan = values.get('plan');
            node.close('save');
            App.ssh.renderPanel(`#ssh-forward-${rule.id}-trigger`);
            toast('已保存启动计划');
          },
        });
      },
      'forward-fingerprint': () => dialog({
        title: '连接指纹', body: '<p>ubuntu26 · ED25519</p><p class="mono wrap">SHA256:ctLF9PMa7Ly42XTcgaU7Ymlm2n8t2n2rIuE/example</p>',
      }),
      'forward-delete': (control) => {
        const rule = getRule(control);
        dialog({
          title: '删除转发规则？', body: `<p>${esc(rule.name)} · ${rulePort(rule)} → :${rule.remote}</p>`, submit: '删除', danger: true,
          onSubmit(_values, _form, node) {
            rules = rules.filter((item) => item !== rule);
            node.close('save');
            App.ssh.renderPanel('new-forward');
            toast('已删除转发规则');
          },
        });
      },
    });
  }

  const monitorPeriods = [['15m', '15m'], ['1h', '1h'], ['6h', '6h']];
  const samples = {
    '15m': [
      ['CPU', '18%', 'bar-chart', [13, 16, 14, 28, 25, 21, 31, 24, 17, 22, 15, 18]],
      ['内存', '6.2 / 30 GiB', 'grid', [17, 17, 18, 18, 20, 19, 21, 20, 21, 20, 21, 21]],
      ['磁盘', '63%', 'server', [61, 61, 61, 62, 62, 62, 62, 63, 63, 63, 63, 63]],
      ['网络', '2.1 MiB/s', 'arrow-up', [5, 13, 9, 28, 10, 31, 42, 18, 24, 11, 20, 22]],
    ],
    '1h': [
      ['CPU', '24%', 'bar-chart', [14, 33, 45, 38, 36, 48, 29, 35, 22, 21, 39, 24]],
      ['内存', '7.3 / 30 GiB', 'grid', [16, 20, 21, 26, 27, 28, 28, 26, 24, 23, 24, 24]],
      ['磁盘', '63%', 'server', [58, 58, 58, 59, 60, 60, 62, 62, 62, 63, 63, 63]],
      ['网络', '3.4 MiB/s', 'arrow-up', [9, 19, 31, 48, 35, 29, 24, 28, 10, 40, 35, 34]],
    ],
    '6h': [
      ['CPU', '27%', 'bar-chart', [16, 25, 52, 48, 35, 56, 42, 28, 18, 38, 27, 27]],
      ['内存', '8.0 / 30 GiB', 'grid', [18, 20, 22, 27, 33, 34, 32, 34, 27, 29, 27, 27]],
      ['磁盘', '63%', 'server', [55, 55, 57, 58, 59, 60, 60, 61, 62, 63, 63, 63]],
      ['网络', '4.8 MiB/s', 'arrow-up', [24, 33, 44, 42, 63, 58, 72, 36, 24, 35, 44, 48]],
    ],
  };

  function MonitorSidebar() {
    return `<section class="ssh-panel stack">
      <header class="page-head"><h2>资源监控</h2>${segment('采样周期', monitorPeriods, period, 'monitor-period')}</header>
      <div class="monitor-grid">${samples[period].map(([name, value, glyph, sample]) =>
        `<article class="monitor-metric surface"><p class="inline meta">${icon(glyph, 14)} ${name}</p><strong>${value}</strong>
        <div class="sample-chart" aria-hidden="true">${sample.map((point) => `<i style="--sample:${point}%"></i>`).join('')}</div></article>`).join('')}</div>
      <div>${button('详细采样', 'data-action="sample-detail"', 'compact ghost')}</div>
    </section>`;
  }

  function bindMonitor(scope) {
    bindActions(scope, {
      'monitor-period': (control) => {
        period = control.dataset.value;
        App.ssh.renderPanel(`[data-action="monitor-period"][data-value="${period}"]`);
      },
      'sample-detail': () => dialog({
        title: `详细采样 · ${period}`,
        body: `<table class="ledger-table"><thead><tr><th scope="col">指标</th><th scope="col">周期读数</th></tr></thead>
          <tbody>${samples[period].map(([name, value]) => `<tr><td>${name}</td><td>${value}</td></tr>`).join('')}</tbody></table>`,
      }),
    });
  }

  const filters = [['all', '全部'], ['active', '进行中'], ['done', '已完成'], ['failed', '失败']];
  const transferStates = { running: '进行中', paused: '已暂停', done: '已完成', failed: '失败' };
  const transferActions = {
    running: ['暂停', 'transfer-pause'], paused: ['继续', 'transfer-resume'],
    done: ['清除', 'transfer-clear'], failed: ['重试', 'transfer-resume'],
  };

  function matchingTransfers() {
    return transfers.filter(({ state }) => filter === 'all' || (filter === 'active' ? ['running', 'paused'].includes(state) : state === filter));
  }

  function TransferCenter() {
    return `<section class="ssh-panel stack" id="ssh-transfers">
      <header class="stack"><h2>传输中心</h2>${segment('传输状态', filters, filter, 'transfer-filter')}</header>
      <div class="ssh-rows">${matchingTransfers().map((item) => {
        const [label, action] = transferActions[item.state];
        const attrs = `data-id="${item.id}"`;
        const more = popup(`ssh-transfer-${item.id}`, `${item.name}的更多操作`, (extra) => iconButton(`操作 ${item.name}`, 'more-v', extra),
          menuItem('传输详情', 'transfer-detail', { attrs }) + (item.state === 'done' ? '' : menuItem('移除', 'transfer-clear', { attrs })));
        return `<article class="ssh-transfer">
          <div class="stack ssh-transfer-info">
            <span class="inline meta">${icon(item.direction === '上传' ? 'upload' : 'download', 14)}<strong class="ellipsis" title="${esc(item.name)}">${esc(item.name)}</strong></span>
            <span class="meta">${transferStates[item.state]}${item.reason ? ' · ' + esc(item.reason) : ''}</span>
          </div>
          <div class="ssh-transfer-meter"><progress max="100" value="${item.progress}" aria-label="${esc(item.name)} 进度" data-progress="${item.id}"></progress>
            <small data-percent="${item.id}">${item.progress}%</small></div>
          ${button(label, `data-action="${action}" ${attrs}`, 'compact')}
          <div>${more}</div>
        </article>`;
      }).join('') || '<p class="meta">没有符合条件的传输</p>'}</div>
    </section>`;
  }

  function tickTransfers() {
    const moving = transfers.filter(({ state }) => state === 'running');
    let completed = false;
    moving.forEach((item) => {
      item.progress = Math.min(100, item.progress + item.rate);
      if (item.progress === 100) {
        const issue = item.finish?.() || '';
        item.state = issue ? 'failed' : 'done';
        item.reason = issue;
        completed = true;
      }
    });
    if (completed) App.ssh.transferChanged();
    for (const item of moving) {
      const progress = $(`[data-progress="${item.id}"]`);
      if (!progress) continue;
      progress.value = item.progress;
      $(`[data-percent="${item.id}"]`).textContent = `${item.progress}%`;
    }
    if (!transfers.some(({ state }) => state === 'running')) {
      clearInterval(timer);
      timer = undefined;
    }
  }

  function startTransfers() {
    if (transfers.some(({ state }) => state === 'running') && timer === undefined) {
      timer = setInterval(tickTransfers, 1000);
    }
  }

  function addTransfer(name, direction, finish) {
    transfers.push({ id: nextTransferId++, name, direction, progress: 0, state: 'running', rate: 16, finish });
    startTransfers();
  }

  function bindTransfers(scope) {
    const getTransfer = (control) => transfers.find(({ id }) => id === Number(control.dataset.id));
    const refresh = (control) => App.ssh.renderPanel(
      `[data-action^="transfer-"][data-id="${control.dataset.id}"]`,
      `[data-action="transfer-filter"][data-value="${filter}"]`);
    startTransfers();
    bindActions(scope, {
      'transfer-filter': (control) => {
        filter = control.dataset.value;
        App.ssh.renderPanel(`[data-action="transfer-filter"][data-value="${filter}"]`);
      },
      'transfer-pause': (control) => {
        getTransfer(control).state = 'paused';
        refresh(control);
      },
      'transfer-resume': (control) => {
        const item = getTransfer(control);
        if (item.progress >= 100) item.progress = 0;
        item.state = 'running';
        item.reason = '';
        startTransfers();
        refresh(control);
      },
      'transfer-clear': (control) => {
        transfers = transfers.filter((item) => item !== getTransfer(control));
        App.ssh.renderPanel(`[data-action="transfer-filter"][data-value="${filter}"]`);
        toast('已移除传输记录');
      },
      'transfer-detail': (control) => {
        const item = getTransfer(control);
        dialog({ title: item.name, body: `<p>${item.direction} · ${transferStates[item.state]} · ${item.progress}%</p>
          ${item.reason ? `<p class="meta">${esc(item.reason)}</p>` : ''}` });
      },
    });
  }

  const layouts = [['terminal-files', '终端与文件抽屉'], ['split', '终端与监控'], ['terminal', '单终端']];
  function WorkspaceRunView() {
    const config = presets[preset];
    return `<section class="ssh-wide stack">
      <header class="page-head"><div><p class="breadcrumb-label">SSH <span>›</span> ubuntu26</p><h1>工作区运行配置</h1></div>
        ${button(icon('edit') + ' 编辑布局与启动项', 'data-action="workspace-edit"')}</header>
      <div>${segment('工作区预设', Object.entries(presets).map(([key, item]) => [key, item.name]), preset, 'workspace-preset')}</div>
      <section class="surface"><header class="surface-head"><h2>${config.name}</h2></header>
        <div class="surface-body stack"><dl class="ssh-properties">
          <div><dt>布局</dt><dd>${layouts.find(([key]) => key === config.layout)[1]}</dd></div>
          <div><dt>工作目录</dt><dd class="mono">${esc(config.path)}</dd></div>
          <div><dt>启动项</dt><dd class="mono">${esc(config.command || '空')}</dd></div>
        </dl><div>${button(icon('terminal') + ' 打开工作区', 'data-action="workspace-launch"', 'compact primary')}</div></div>
      </section>
    </section>`;
  }

  function bindWorkspace(scope) {
    bindActions(scope, {
      'workspace-preset': (control) => {
        preset = control.dataset.value;
        App.ssh.renderPanel(`[data-action="workspace-preset"][data-value="${preset}"]`);
      },
      'workspace-edit': () => {
        const config = presets[preset];
        dialog({
          title: '编辑布局与启动项', submit: '保存',
          body: `${field('布局', select('layout', layouts, config.layout, 'autofocus'))}
            ${field('工作目录', input('directory', `required value="${esc(config.path)}" aria-describedby="workspace-path-error"`))}
            ${error('workspace-path-error')}
            ${field('启动命令', input('command', `value="${esc(config.command)}" spellcheck="false"`))}`,
          onSubmit(values, form, node) {
            const path = values.get('directory').trim();
            if (!App.sshFiles.directory(path)) return fieldError(form, 'directory', '请选择当前工作台中可用的绝对目录。');
            Object.assign(config, { layout: values.get('layout'), path, command: values.get('command').trim() });
            node.close('save');
            App.ssh.renderPanel('workspace-edit');
            toast('已保存运行配置');
          },
        });
      },
      'workspace-launch': () => App.ssh.launchWorkspace(presets[preset]),
    });
  }

  const sharedTabs = [['catalog', '能力目录'], ['config', '客户端配置'], ['gateway', '网关活动']];
  const capabilities = [
    ['文件浏览', 'SSH / SFTP', '列出远端目录与文件属性'],
    ['端口转发', 'SSH', '维护本地端口与远端服务的映射'],
    ['传输队列', 'SSH / SFTP', '排队上传与下载任务'],
  ];
  const clientConfig = 'Host ubuntu26\n    HostName ubuntu26\n    User wta\n    ServerAliveInterval 30';
  const gatewayActivity = [
    ['15:20:01', 'SSH 会话', '连接已建立'],
    ['15:21:32', 'SFTP', '文件会话已启动'],
    ['15:22:04', '端口转发', '工作台预览已启用'],
  ];

  function SshSharedTools() {
    const catalog = `<ul class="ssh-capabilities">${capabilities.map(([name, protocol, description]) =>
      `<li class="inline spread"><div><strong>${name}</strong><p class="meta">${description}</p></div><span class="badge">${protocol}</span></li>`).join('')}</ul>`;
    const config = `<div class="surface-body stack"><pre class="mono ssh-config"><code>${clientConfig}</code></pre>
      <div>${button('复制客户端配置', 'data-action="copy-config"', 'compact')}</div></div>`;
    const gateway = `<table class="ledger-table"><thead><tr><th scope="col">时间</th><th scope="col">服务</th><th scope="col">事件</th></tr></thead>
      <tbody>${gatewayActivity.map(([time, service, event]) => `<tr><td class="mono">${time}</td><td>${service}</td><td>${event}</td></tr>`).join('')}</tbody></table>`;
    return `<section class="ssh-wide stack">
      <header class="page-head"><div><p class="breadcrumb-label">SSH <span>›</span> ubuntu26</p><h1>SSH 共享工具</h1></div></header>
      <div>${segment('共享工具页签', sharedTabs, sharedTab, 'shared-tab')}</div>
      <div class="surface">${{ catalog, config, gateway }[sharedTab]}</div>
    </section>`;
  }

  function bindSharedTools(scope) {
    bindActions(scope, {
      'shared-tab': (control) => {
        sharedTab = control.dataset.value;
        App.ssh.renderPanel(`[data-action="shared-tab"][data-value="${sharedTab}"]`);
      },
      'copy-config': async () => {
        try {
          await navigator.clipboard.writeText(clientConfig);
          toast('已复制客户端配置');
        } catch {
          const range = document.createRange();
          range.selectNodeContents($('.ssh-config code', scope));
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          toast('已选中客户端配置，请使用复制快捷键');
        }
      },
    });
  }

  reset();
  App.sshPanels = {
    reset, addTransfer,
    forwarding: { render: ForwardingPanel, bind: bindForwarding },
    monitor: { render: MonitorSidebar, bind: bindMonitor },
    transfers: { render: TransferCenter, bind: bindTransfers },
    workspace: { render: WorkspaceRunView, bind: bindWorkspace },
    shared: { render: SshSharedTools, bind: bindSharedTools },
    bind(scope, panel) {
      bindMenus(scope);
      this[panel].bind(scope);
    },
  };
})();
