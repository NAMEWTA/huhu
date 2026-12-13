'use strict'
// HomeCLI 负责装配三栏。普通脚本依次注册到 hc，file:// 下不需要模块加载器。
;(() => {
  const { desk, current, machineOf, spaceOf, focused, active: tab } = hc
  const toolNames = { history: '历史', files: '文件', changes: '变更', review: '审阅' }
  const toolIcons = { history: 'history', files: 'folder-tree', changes: 'git-branch', review: 'file-diff' }
  function openTool(k) {
    Object.assign(desk(), { tool: k, open: true })
    draw()
    if ($('.hc-board')?.clientWidth < 690) focusEl(findControl('hcToggleTools', $('.hc-inspect')))
  }
  actions.spaceTab = (k) => openTool(k)
  actions.hcToggleTools = () => {
    const x = desk()
    if (!x.open) return openTool(x.tool)
    const restoreTerminal = $('.hc-board').clientWidth < 690
    x.open = false
    draw({ focus: 'hcToggleTools' })
    if (restoreTerminal) hc.focusInput()
  }
  actions.hcTool = (k) => {
    const x = desk()
    if (x.open && x.tool === k) return actions.hcToggleTools()
    openTool(k)
  }
  function inspector() {
    const x = desk()
    return `<aside class="hc-inspect" aria-label="工作目录工具">
    <div class="hc-inspect-tabs">
      ${segment(toolNames, x.tool, 'spaceTab', true, '工作目录工具')}
      ${I('x', '收起工具，返回终端', 'hcToggleTools', 'compact')}
    </div>${hc.panel(x.tool)}</aside>`
  }
  function toolbar() {
    const r = current(),
      s = spaceOf(),
      m = machineOf(),
      x = desk()
    return `<div class="hc-toolbar">
    <button type="button" class="hc-switch" data-a="hcSwitch" ${titleAttr('切换工作目录 · ' + s.name + ' · ' + r.dir)}>
      ${svg(m.local ? 'laptop' : 'server', 15)}<span class="trunc hc-machine-name">${e(m.name)}</span>
      <span class="hc-slash">/</span><strong class="trunc">${e(s.name)}</strong>
      ${r.branch ? `<span class="hc-branch">${svg('git-branch', 13)}<span class="trunc">${e(r.branch)}</span></span>` : ''}
      ${svg('chevron-down', 13)}
    </button>
    <div class="grow"></div>
    <div class="hc-quick-tools">
      ${join(Object.keys(toolNames), (k) => I(toolIcons[k], toolNames[k], 'hcTool:' + k, 'compact' + active(x.open && x.tool === k), press(x.open && x.tool === k)))}
    </div>
    ${I(x.open ? 'panel-right-close' : 'panel-right-open', x.open ? '收起工具' : '展开工作目录工具', 'hcToggleTools', 'compact', `aria-expanded="${x.open}"`)}
  </div>`
  }
  function footer() {
    const r = current(),
      s = focused(),
      cwd = s?.cwd || r.dir,
      count = hc.terminalCount(r)
    return `<div class="hc-foot">
    <button type="button" class="hc-path" data-a="hcCopyPath" ${titleAttr('复制工作目录 ' + cwd)}>
      ${svg('folder-open', 14)}<span class="trunc" data-hc-path title="${e(cwd)}">${e(cwd)}</span>
    </button>
    <div class="grow"></div>
    ${B(count + ' 个会话', 'sessions', 'terminal', 'mini ghost') + B('命令', 'hcCommands', 'command', 'mini ghost')}
  </div>`
  }
  actions.hcCopyPath = () => copy(focused()?.cwd || current().dir)
  pages.homecli = () => {
    const x = desk()
    const r = current()
    const width = x.tool === 'changes' && r.changed === 'commits' && r.graph?.id ? r.graph.width ?? 600 : x.width
    const stage = `<div class="hc-stage">
    ${toolbar()}${hc.tabBar()}
    <div class="hc-terminal-area${tab() ? '' : ' hc-terminal-empty'}">${hc.canvas()}</div>
    ${footer()}
  </div>`
    return layout(
      hc.side(),
      `<div class="hc-board${x.open ? ' hc-open' : ''}" style="--inspector:${width}px">
    ${stage}
    ${x.open ? `<div class="hc-divider hc-width" data-hc-width tabindex="0" role="separator" aria-orientation="vertical" aria-label="调整右侧工具宽度" aria-valuemin="270" aria-valuemax="600" aria-valuenow="${width}"></div>${inspector()}` : ''}
  </div>`,
      '',
      232,
      true,
    )
  }
  function commandRows() {
    const t = tab(),
      p = hc.pane(),
      r = current()
    return [
      ['新建会话', 'sessionNew', 'plus', 'Alt N'],
      ['新建 Shell', 'hcShell', 'terminal', 'Alt T'],
      ['全部会话', 'sessions', 'panels-top-left', 'Alt S'],
      ['需要处理', 'sessions:pending', 'bell'],
      ['会话历史', 'hcOpenHistory', 'history', 'Alt H'],
      ['当前文件', 'spaceTab:files', 'folder-tree'],
      ['Git 变更', 'spaceTab:changes', 'git-branch'],
      ['审阅', 'spaceTab:review', 'file-diff'],
      ...(t
        ? [
            ...Object.entries(hc.directions).map(([key, label]) => [
              label,
              'sessionNew:' + r.id + ':' + key + ':' + p.id,
              'arrow-' + key,
            ]),
            ...(hc.leaves(t.tree).length > 1
              ? [
                  [t.zoom ? '还原分屏' : '放大窗格', 'hcZoom:' + p.id, 'maximize', 'Alt Z'],
                  ['移动或交换窗格', 'hcArrange:' + p.id, 'arrow-right-left'],
                ]
              : []),
            ['关闭当前标签', 'hcCloseTab:' + t.id, 'x'],
          ]
        : []),
      ['新建工作区', 'spaceNew', 'folder-plus'],
      ['机器管理', 'machines', 'server'],
      ...r.tabs.map((item, i) => [
        hc.tabTitle(item),
        'hcTab:' + item.id,
        'terminal',
        i < 9 ? 'Alt ' + (i + 1) : '',
      ]),
      ...hc.roots().map((root) => [hc.rootTitle(root), 'hcRoot:' + root.id, 'folder', machineOf(root).name]),
      ['全局搜索与命令', 'command', 'command', 'Ctrl K'],
    ]
  }
  actions.hcCommands = () => {
    const cmds = commandRows()
    const dlg = modal(
      '工作区命令',
      `<div class="stack">
    ${search('搜索工作区、标签和操作', 'hcCmd', '', 'autofocus')}
    <div data-hc-list></div></div>`,
      '<small>↑ ↓ 选择 · Enter 打开 · Alt + 方向键切换窗格</small>',
      { width: 520 },
    )
    const input = $('input', dlg),
      list = $('[data-hc-list]', dlg)
    let index = 0
    function paint() {
      const query = input.value.trim()
      list.innerHTML =
        join(cmds, (c, i) => (has(c[0], query) ? pick(c[0], 'hcRun:' + i, c[2], false, c[3] || '') : '')) ||
        empty('search', '没有匹配命令')
      index = 0
      $('button', list)?.classList.add('on')
    }
    dlg.commands = cmds
    dlg.addEventListener('keydown', (ev) => {
      if (ev.isComposing || composing || ev.target !== input) return
      const buttons = $$('button', list)
      if (!buttons.length) return
      if (ev.key === 'Enter') {
        ev.preventDefault()
        buttons[index].click()
      } else if (['ArrowDown', 'ArrowUp'].includes(ev.key)) {
        ev.preventDefault()
        index = (index + (ev.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
        buttons.forEach((btn, i) => btn.classList.toggle('on', i === index))
        buttons[index].scrollIntoView({ block: 'nearest' })
      }
    })
    dlg.repaint = paint
    paint()
  }
  inputs.hcCmd = (el) => el.closest('dialog').repaint()
  actions.hcRun = (i) => {
    const cmd = topDialog().commands[i][1]
    closeDialog()
    trigger(cmd)
  }
  Object.assign(hc, { openTool })
})()

// 目录入口选择已有对象。除分屏场景外，不替换用户在当前页已创建的标签。
sceneHooks.homecli = (k) => {
  const x = hc.desk(),
    base = hc.roots().find((r) => r.dir === '/demo/coast' && hc.machineOf(r).local) || hc.current()
  const r =
    k === 'worktree'
      ? hc.spaceOf(base).roots[1] || base
      : k === 'remote'
        ? hc.roots().find((r) => !hc.machineOf(r).local) || base
        : base
  hc.choose(r)
  const u = r.history
  const prepareHistory = () => {
    Object.assign(u, hc.historyState())
    hc.openTool('history')
  }
  if (
    [
      'history',
      'project',
      'machine-history',
      'resume',
      'history-detail',
      'history-filter',
      'fork',
      'partial',
      'missing',
      'live',
      'remote',
      'worktree',
      'history-search',
    ].includes(k)
  ) {
    prepareHistory()
    if (k === 'project' || k === 'machine-history') return actions.hcScope(k === 'project' ? 'project' : 'all')
    if (k === 'history-filter') return actions.hcFilterHistory()
    if (k === 'history-search') {
      u.q = '旧码头'
      return draw({ focus: 'hcFindHistory' })
    }
    if (['resume', 'history-detail', 'fork', 'partial', 'missing', 'live'].includes(k)) {
      const h = hc
        .listFor()
        .all.find((h) =>
          k === 'missing'
            ? h.unavailable
            : k === 'partial'
              ? h.partial
              : k === 'live'
                ? hc.live(h)
                : !hc.live(h) && h.turns.length && !h.partial && !h.unavailable && h.kind !== 'agy',
        )
      if (!h) return toast('当前示例已变化，选择其他会话或重置原型。')
      actions.hcHist(h.id)
      if (k === 'resume') actions.hcResume(h.id)
      if (k === 'fork') actions.hcFork(h.id)
    }
    return
  }
  if (k === 'commits') r.graph = {}
  if (k === 'commits' || k === 'changes') r.changed = k === 'commits' ? 'commits' : 'work'
  if (['files', 'changes', 'commits', 'review'].includes(k)) return hc.openTool(k === 'commits' ? 'changes' : k)
  x.open = false
  draw()
  if (k === 'new') return actions.sessionNew()
  if (k === 'machines') return actions.machines()
  if (k === 'all' || k === 'pending' || k === 'unassigned')
    return actions.sessions(k === 'all' ? '' : k === 'pending' ? 'pending' : 'free')
  if (k === 'space-menu') return actions.spaceMenu(r.id, anchor('spaceMenu:' + r.id))
  if (k === 'space-new') return actions.spaceNew(r.host)
  if (k === 'worktree-new') return actions.hcTreeNew(r.id)
  if (k === 'commands') return actions.hcCommands()
  if (k === 'agents') {
    x.agentFold = false
    x.agentFilter = 'all'
    draw()
    if (narrow()) actions.subnav()
    return
  }
  if (k === 'peek' || k === 'waiting') {
    const s = x.sessions.find((t) => (k === 'peek' ? t.parent && !hc.locationOf(t) : t.state === 'waiting'))
    if (!s) return actions.sessions()
    if (k === 'peek') actions.hcPeek(s.id)
    else actions.hcVisit(s.id)
    return
  }
  if (['split', 'panes', 'zoom', 'close', 'terminal'].includes(k)) {
    const split = r.tabs.find((t) => hc.leaves(t.tree).length > 1)
    if (split && k !== 'terminal') hc.choose(r, split)
    if (!hc.active(r)) hc.attach(hc.launch(r, 'shell', 'Shell'))
    if (k !== 'terminal' && hc.leaves(hc.active(r).tree).length < 2)
      hc.attach(hc.launch(r, 'shell', 'Shell · 右栏'), 'right')
    if (k === 'panes' && hc.leaves(hc.active(r).tree).length < 3)
      hc.attach(hc.launch(r, 'shell', 'Shell · 下栏'), 'down')
    const t = hc.active(r)
    t.zoom = k === 'zoom' ? t.focus : ''
    draw()
    if (k === 'close') actions.hcCloseTab(t.id)
    else hc.focusInput()
  }
}
