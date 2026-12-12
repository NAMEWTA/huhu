'use strict'
// 一台机器下的每个 Space 有一个主目录，可另加多个检出目录。各目录独立保存布局和历史筛选。
;(() => {
  const {
    desk,
    host,
    current,
    rootBy,
    roots,
    spaceOf,
    machineOf,
    rootTitle,
    terminalCount,
    choose,
    newMachine,
    createRoot,
    createSpace,
    norm,
  } = hc
  const online = (m) => m.online && (m.local || !offline)
  const rootLink = (r) => {
    const on = r === current()
    const count = terminalCount(r)
    const name = r.main ? r.branch || '主目录' : r.branch
    return `<div class="hc-space-row hc-root-link${active(on)}">
      <button type="button" data-a="hcRoot:${r.id}" ${on ? 'aria-current="page"' : ''} ${titleAttr(rootTitle(r) + ' · ' + r.dir)}>
        ${svg(r.branch ? 'git-branch' : 'folder', 14)}<span class="trunc fill">${e(name)}</span>
        ${count ? `<small>${count}</small>` : ''}
      </button>${I('ellipsis', name + ' 目录操作', 'spaceMenu:' + r.id, 'mini', 'data-stay')}</div>`
  }
  function spaceRow(s) {
    const open = !s.fold,
      main = s.roots[0]
    return `<div class="hc-space">
      <div class="hc-space-row">
        ${I(open ? 'chevron-down' : 'chevron-right', (open ? '收起' : '展开') + ' ' + s.name, 'hcSpaceFold:' + s.id, 'mini', `data-stay aria-expanded="${open}"`)}
        <button type="button" class="hc-project" data-a="hcRoot:${main.id}" ${titleAttr(s.name + ' · ' + main.dir)}>
          ${svg('folder', 15)}<span class="trunc">${e(s.name)}</span>
        </button>
        ${I('ellipsis', s.name + ' 的 Space 操作', 'spaceMenu:' + main.id, 'mini', 'data-stay')}
      </div>${open ? join(s.roots, rootLink) : ''}</div>`
  }
  function machineRow(m) {
    const spaces = desk().spaces.filter((s) => s.host === m.id)
    return `<section class="hc-machine">
      <div class="hc-space-row">
        <button type="button" class="hc-host-name" data-a="machineFold:${m.id}" data-stay aria-expanded="${!m.fold}">
          ${svg(m.fold ? 'chevron-right' : 'chevron-down', 14)}${svg(m.local ? 'laptop' : 'server', 15)}
          <span class="trunc">${e(m.name)}</span>${online(m) ? '' : badge('离线', 'yellow')}
        </button>
        ${I('folder-plus', '在' + m.name + '新建 Space', 'spaceNew:' + m.id, 'mini')}
      </div>
      ${m.fold ? '' : join(spaces, spaceRow) || B('新建 Space', 'spaceNew:' + m.id, 'plus', 'compact ghost')}
    </section>`
  }
  function side() {
    const x = desk(),
      count = x.sessions.filter(hc.pending).length
    return `<div class="hc-side">
      ${sideTitle('HomeCLI', I('server', '机器管理', 'machines') + I('plus', '新建会话', 'sessionNew'))}
      ${pick('全部会话', 'sessions', 'panels-top-left', false, x.sessions.length)}
      ${pick('会话历史', 'hcOpenHistory', 'history', x.open && x.tool === 'history', online(machineOf()) ? hc.listFor().all.length : '离线')}
      ${count ? pick('需要处理', 'sessions:pending', 'bell', false, count) : ''}
      <div class="hc-subtitle">工作区${I('plus', '新建 Space', 'spaceNew', 'mini')}</div>
      <div class="hc-tree-scroll" data-scroll="hc-spaces">${join(x.machines, machineRow)}</div>
      <div class="hc-tree-scroll" data-scroll="hc-agents">${hc.agentTree()}</div>
    </div>`
  }
  function switchRoot(r) {
    closeLayers()
    choose(r)
    if (section !== 'homecli') nav('homecli')
    else draw({ fresh: true })
  }
  actions.hcRoot = (id) => switchRoot(rootBy(id))
  actions.hcSwitch = (_, el) =>
    menu(
      el,
      join(roots(), (r) =>
        M(
          rootTitle(r),
          'hcRoot:' + r.id,
          r === current() ? 'check' : 'git-branch',
          machineOf(r).name,
          active(r === current()),
        ),
      ) +
        '<hr>' +
        M('新建 Space', 'spaceNew', 'folder-plus') +
        M('新建工作树', 'hcTreeNew:' + current().id, 'git-fork'),
      300,
    )
  actions.machineFold = (id) => {
    host(id).fold = !host(id).fold
    draw()
  }
  actions.hcSpaceFold = (id) => {
    const s = find(desk().spaces, id)
    s.fold = !s.fold
    draw()
  }
  const invalidPath = (f, dir, hostId, except) => {
    if (!dir.startsWith('/')) return error(f, '请填写以 / 开头的绝对路径。', 'dir')
    if (roots().some((r) => r !== except && r.dir === norm(dir) && hostId === r.host))
      return error(f, '该机器已打开这个工作目录。', 'dir')
    return true
  }
  const machineChoices = () => desk().machines.map((m) => [m.id, m.name + (!online(m) ? ' · 离线' : '')])
  actions.spaceNew = (id) => {
    const m = host(id) || machineOf()
    editor(
      '新建 Space',
      sel('机器', 'machine', machineChoices(), m.id) +
        field(
          '工作区名称',
          'name',
          '',
          'text',
          'autofocus required maxlength="64" placeholder="例如，海岸地图"',
        ) +
        field(
          '工作目录',
          'dir',
          '/demo/',
          'text',
          'required spellcheck="false"',
          '使用演示绝对路径。相同路径在不同机器上分别管理。',
        ) +
        check('将目录作为 Git 仓库，显示主分支和工作树', 'git', true),
      (v, f) => {
        if (!online(host(v.machine))) return error(f, '这台机器离线。请先在机器管理中连接。', 'machine')
        if (!invalidPath(f, v.dir.trim(), v.machine)) return false
        const r = createSpace(v.machine, v.name.trim(), v.dir, v.git ? 'main' : '')
        return () => switchRoot(r)
      },
      '创建 Space',
    )
  }
  actions.spaceMenu = (id, el) => {
    const r = rootBy(id),
      s = spaceOf(r),
      m = machineOf(r)
    const shown = r.tabs.length,
      hidden = hc.hiddenViews(r)
    menu(
      el,
      M('新建会话', 'sessionNew:' + id, 'plus', '', '', !online(m)) +
        M('会话历史', 'hcRootHistory:' + id, 'history') +
        M('复制目录路径', 'hcCopyDir:' + id, 'copy') +
        '<hr>' +
        (s.roots[0].branch ? M('新建工作树', 'hcTreeNew:' + id, 'git-fork', '', '', !online(m)) : '') +
        M('收起此目录的所有视图', 'hcFoldViews:' + id, 'panel-top-close', shown + ' 个标签', '', !shown) +
        M(
          '恢复已收起的会话',
          'hcRestoreViews:' + id,
          'panels-top-left',
          hidden.length + ' 个',
          '',
          !hidden.length || !online(m),
        ) +
        '<hr>' +
        (r.main ? M('重命名 Space', 'spaceRename:' + id, 'pencil') : '') +
        M('更改工作目录', 'hcChangeDir:' + id, 'folder-open') +
        M(
          r.main ? '移除 Space' : '移除工作树',
          'spaceRemove:' + id,
          'trash-2',
          '',
          'danger',
          r.main && desk().spaces.length === 1,
        ),
      246,
    )
  }
  actions.hcCopyDir = (id) => copy(rootBy(id).dir)
  actions.hcRootHistory = (id) => {
    switchRoot(rootBy(id))
    actions.hcOpenHistory()
  }
  actions.hcTreeNew = (id) => {
    const s = spaceOf(rootBy(id)),
      base = s.roots[0]
    editor(
      '新建 Git 工作树',
      field(
        '分支名称',
        'branch',
        '',
        'text',
        'autofocus required placeholder="feature/guide" data-live="hcBranch"',
      ) +
        field('检出目录', 'dir', base.dir + '-worktree', 'text', 'required data-live="hcDir"') +
        sel(
          '基于分支',
          'base',
          s.roots.map((r) => r.branch),
          rootBy(id).branch,
        ) +
        callout('新工作树拥有自己的终端标签和历史。这里不会创建真实目录或分支。'),
      (v, f) => {
        const branch = v.branch.trim()
        if (/[\s~^:?*[\\]|\.{2}|\/\/|^\/|\/$/.test(branch) || s.roots.some((r) => r.branch === branch))
          return error(f, '请输入有效且未使用的分支名称。', 'branch')
        if (!invalidPath(f, v.dir.trim(), s.host)) return false
        const r = createRoot(s, v.dir, branch)
        r.base = v.base
        return () => switchRoot(r)
      },
      '创建工作树',
      { key: 'hc-tree' },
    ).dataset.base = base.dir
  }
  inputs.hcBranch = (el) => {
    const path = el.form.elements.dir
    if (!path.dataset.touched)
      path.value =
        el.closest('dialog').dataset.base +
        '-' +
        (el.value.trim().split('/').filter(Boolean).at(-1) || 'worktree')
  }
  inputs.hcDir = (el) => (el.dataset.touched = 'true')
  actions.spaceRename = (id) => {
    const s = spaceOf(rootBy(id))
    promptText('重命名 Space', '名称', s.name, (v) => {
      s.name = v
    })
  }
  actions.hcChangeDir = (id) => {
    const r = rootBy(id)
    editor(
      '更改工作目录',
      field('工作目录', 'dir', r.dir, 'text', 'required autofocus') +
        callout('原目录的终端会话将移到「未归属」。历史始终跟随原机器和实际路径。'),
      (v, f) => {
        if (!invalidPath(f, v.dir.trim(), r.host, r)) return false
        if (norm(v.dir) === r.dir) return
        detach(r)
        r.dir = norm(v.dir)
        r.history = hc.historyState()
        r.review = []
        r.comments = {}
        r.folder = false
      },
      '更改目录',
    )
  }
  function detach(r) {
    for (const s of desk().sessions)
      if (s.root === r.id) {
        s.root = ''
        delete s.parked
      }
    r.tabs = []
    r.active = ''
  }
  actions.spaceRemove = (id) => {
    const r = rootBy(id),
      s = spaceOf(r),
      x = desk(),
      affected = r.main ? s.roots : [r]
    if (r.main && x.spaces.length === 1) return
    confirmAction(
      '移除「' + rootTitle(r) + '」？',
      '只移除 ' + affected.length + ' 个目录的工作区配置。运行中的终端会移到「未归属」，历史和文件均保留。',
      '移除',
      () => {
        affected.forEach(detach)
        if (r.main) remove(x.spaces, s.id)
        else remove(s.roots, r.id)
        if (!rootBy(x.root)) choose(r.main ? roots()[0] : s.roots[0])
        draw()
      },
      true,
    )
  }
  actions.hcFoldViews = (id) => {
    const r = rootBy(id)
    const activeId = r.active
    r.tabs.slice().forEach((t, i) => hc.parkTab(r, t, i, t.id === activeId))
    draw()
    toast('已收起视图，会话继续运行。', '恢复', () => {
      if (rootBy(id)) actions.hcRestoreViews(id)
    })
  }
  actions.hcRestoreViews = (id) => {
    const r = rootBy(id)
    if (!online(machineOf(r))) return actions.machines()
    hc.restoreAll(r)
    switchRoot(r)
  }
  function machineList() {
    return join(desk().machines, (m) =>
      setting(
        m.name,
        (m.local ? '本机' : '远程演示') +
          ' · ' +
          desk().spaces.filter((s) => s.host === m.id).length +
          ' 个 Space',
        badge(online(m) ? '已连接' : '离线', online(m) ? 'ok' : '') +
          (m.local ? '' : B(m.online ? '断开' : '连接', 'hcConnect:' + m.id, '', 'compact', dis(offline))) +
          I('folder-plus', '新建 Space', 'spaceNew:' + m.id, '', dis(!online(m))),
      ),
    )
  }
  actions.machines = () =>
    modal(
      '机器管理',
      `<div class="group" data-machines>${machineList()}</div>` +
        callout('仅模拟各机器的连接状态和目录隔离，无需输入地址或凭据。'),
      B('关闭', 'close') + B('添加机器', 'machineNew', 'plus', 'primary'),
      { width: 540, key: 'hc-machines' },
    )
  function paintMachines() {
    const panel = $('[data-machines]')
    if (panel) panel.innerHTML = machineList()
    draw()
  }
  actions.hcConnect = (id) => {
    if (offline) return toast('请先恢复原型连接。')
    const m = host(id)
    if (m.local) return
    m.online = !m.online
    paintMachines()
  }
  actions.machineNew = () =>
    promptText(
      '添加演示机器',
      '机器名称',
      '',
      (name, f) => {
        if (desk().machines.some((m) => m.name === name)) return error(f, '已有同名机器。', 'value')
        newMachine(name)
        return paintMachines
      },
      '添加',
      '创建后，在机器管理中连接并添加 Space。',
    )
  Object.assign(hc, { side, switchRoot, online })
})()
