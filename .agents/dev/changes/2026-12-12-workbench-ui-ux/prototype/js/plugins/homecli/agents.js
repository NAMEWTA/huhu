'use strict'
// Agent 树和会话浏览器共享进程状态。预览不创建第二个终端。
;(() => {
  const {
    desk,
    host,
    online,
    current,
    rootBy,
    rootTitle,
    locationOf,
    icon,
    dot,
    providers,
    states,
    session,
    focused,
    pending,
    choose,
    reveal,
  } = hc
  const address = (s) => (s.host === current().host ? '' : host(s.host).name + '/') + 't' + s.id
  const status = (s) =>
    !online(host(s.host)) ? '离线' : s.state === 'done' && s.seen ? '空闲' : states[s.state]
  const classOf = (s) => (!online(host(s.host)) ? 'offline' : s.state === 'done' && s.seen ? 'idle' : s.state)
  const project = (s) => (rootBy(s.root) ? rootTitle(rootBy(s.root)) : '未归属')
  function agentTree() {
    const x = desk(),
      all = x.sessions.filter((s) => s.kind !== 'shell')
    const pendingOnly = x.agentFilter === 'pending'
    const list = all.filter(
      (s) => !pendingOnly || pending(s) || all.some((c) => c.parent === s.id && pending(c)),
    )
    function display(s, child = false) {
      const kids = list.filter((c) => c.parent === s.id),
        folded = x.agentCollapsed.includes(s.id)
      const isActive = focused() === s
      return `<div data-branch="agent-${s.id}" data-state="${classOf(s)}" class="hc-agent-row${child ? ' hc-child' : ''}${active(isActive)}">
      ${kids.length ? I(folded ? 'chevron-right' : 'chevron-down', folded ? '展开子任务' : '收起子任务', 'hcAgentFold:' + s.id, 'mini', `data-stay aria-expanded="${!folded}"`) : ''}
      <button class="hc-agent" type="button" data-a="hcVisit:${s.id}" data-hc-agent="${s.id}"
        ${titleAttr(s.title + ' · ' + project(s) + ' · ' + status(s) + ' · ' + address(s))} ${press(isActive)}>
        ${icon(s.kind)}${label(s.title, (child ? '子任务' : project(s)) + ' · ' + status(s))}${dot(classOf(s))}
      </button>${I('ellipsis', s.title + ' 的会话操作', 'hcSessionMenu:' + s.id, 'mini', 'data-stay')}
      </div>${!folded ? join(kids, (c) => display(c, true)) : ''}`
    }
    return `<div class="hc-subtitle">
    <button data-a="hcAgentsFold" data-stay aria-expanded="${!x.agentFold}">${svg(x.agentFold ? 'chevron-right' : 'chevron-down', 14)}Agents · ${list.length}</button>
    ${I('filter', pendingOnly ? '显示全部 Agent' : '仅看需要处理的 Agent', 'hcAgentFilter', 'mini' + active(pendingOnly), 'data-stay ' + press(pendingOnly))}
  </div>${
    x.agentFold
      ? ''
      : join(
          list.filter((s) => !list.some((c) => c.id === s.parent)),
          (s) => display(s),
        ) || `<small class="hc-hint">${pendingOnly ? '没有待处理任务' : '暂无运行中的 Agent'}</small>`
  }`
  }
  actions.hcAgentFold = (id) => {
    const x = desk()
    x.agentCollapsed = x.agentCollapsed.includes(id)
      ? x.agentCollapsed.filter((i) => i !== id)
      : x.agentCollapsed.concat(id)
    draw({ agentFold: true })
  }
  actions.hcAgentsFold = () => {
    desk().agentFold = !desk().agentFold
    draw({ agentFold: true })
  }
  actions.hcAgentFilter = () => {
    const x = desk()
    x.agentFilter = x.agentFilter === 'all' ? 'pending' : 'all'
    draw()
  }
  actions.hcVisit = (id) => {
    const s = session(id)
    if (!s) return
    if (!online(host(s.host))) return actions.machines()
    const loc = locationOf(s)
    if (!loc) return s.parked ? actions.hcKeep(id) : actions.hcPeek(id)
    choose(loc.r, loc.t, loc.p)
    reveal(s)
  }
  function peekBody(s) {
    return `<div class="hc-peek-top">${icon(s.kind, 18)}${label(s.title, host(s.host).name + ' / ' + project(s) + ' · ' + address(s), true)}
    ${dot(classOf(s))}<small>${status(s)}</small></div>
    <div class="hc-peek-console">${hc.consoleBody(s, true)}</div>`
  }
  function paintPeek(s) {
    const dlg = topDialog()
    if (dlg?.config.key !== 'hc-peek' || dlg.dataset.sid !== s.id) return
    const holder = $('.dialog-body', dlg)
    holder.innerHTML = peekBody(s)
    const log = $('[data-hc-log]', dlg)
    if (log) log.scrollTop = log.scrollHeight
    focusEl(findControl('hcInput:' + s.id, dlg))
  }
  actions.hcPeek = (id) => {
    const s = session(id)
    if (!s) return
    if (!online(host(s.host))) return actions.machines()
    if (topDialog()?.config.key === 'hc-peek') closeDialog()
    s.seen = true
    const exists = !!locationOf(s)
    const dlg = modal(
      '预览终端',
      peekBody(s),
      I('copy', '复制终端地址', 'hcCopyAddress:' + id) +
        B('关闭', 'close') +
        B(
          !s.root ? '归入工作区' : exists ? '定位终端' : s.parked ? '恢复视图' : '保留为标签',
          !s.root ? 'hcAssign:' + id : exists ? 'hcVisit:' + id : 'hcKeep:' + id,
          'panels-top-left',
          'primary',
        ),
      {
        key: 'hc-peek',
        width: 730,
        cls: 'hc-peek',
        cleanup: () => {
          draw()
          refreshBrowser()
        },
      },
    )
    dlg.dataset.sid = id
    paintPeek(s)
  }
  actions.hcKeep = (id) => {
    const s = session(id)
    if (!s.root) return actions.hcAssign(id)
    if (!online(host(s.host))) return actions.machines()
    hc.restore(s)
    actions.hcVisit(s.id)
  }
  actions.hcCopyAddress = (id) => copy(address(session(id)))
  actions.hcSessionMenu = (id, el) => {
    const s = session(id),
      loc = locationOf(s)
    menu(
      el,
      M('预览终端', 'hcPeek:' + id, 'eye') +
        M(
          loc ? '定位终端' : !s.root ? '归入工作区' : s.parked ? '恢复视图' : '保留为标签',
          loc ? 'hcVisit:' + id : 'hcKeep:' + id,
          'panels-top-left',
        ) +
        M('复制终端地址', 'hcCopyAddress:' + id, 'copy', address(s)) +
        (s.record ? M('查看会话记录', 'hcRecordFor:' + id, 'history') : '') +
        M('重命名会话', 'hcRenameSession:' + id, 'pencil') +
        (loc ? M('收起视图', 'hcHide:' + id, 'panel-top-close') : '') +
        '<hr>' +
        M('结束会话', 'endSession:' + id, 'power', '', 'danger', !online(host(s.host))),
    )
  }
  actions.hcRenameSession = (id) =>
    promptText('重命名会话', '会话名称', session(id).title, (v) => {
      session(id).title = v
      return () => {
        draw()
        refreshBrowser()
      }
    })
  actions.hcAssign = (id) => {
    const s = session(id),
      choices = hc.roots().filter((r) => r.host === s.host)
    if (!choices.length) return actions.spaceNew(s.host)
    editor(
      '归入工作区',
      sel(
        '目标工作目录',
        'root',
        choices.map((r) => [r.id, rootTitle(r)]),
      ) + callout('只调整终端的归属。会话仍在 ' + s.cwd + ' 运行，历史跟随实际目录。'),
      (v) => {
        hc.hide(s)
        s.root = v.root
        return () => actions.hcKeep(id)
      },
      '归入并打开',
    )
  }
  const matchStatus = (s, k) =>
    k === 'all' ||
    (k === 'pending' ? pending(s) : k === 'hidden' ? !locationOf(s) : k === 'free' ? !s.root : classOf(s) === k)
  function browserList() {
    const { group, q, status: k } = desk().browser
    const results = desk().sessions.filter(
      (s) =>
        matchStatus(s, k) &&
        has(
          [s.title, s.cwd, address(s), host(s.host).name, project(s), providers[s.kind], status(s)].join(' '),
          q,
        ),
    )
    const groups = new Map()
    for (const s of results) {
      const key =
        group === 'status'
          ? status(s)
          : group === 'machine'
            ? host(s.host).name
            : project(s) + ' · ' + host(s.host).name
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(s)
    }
    return (
      join(
        [...groups],
        ([title, list]) => `<section class="hc-browser-group">
    <h3 class="break">${e(title)} · ${list.length}</h3>
    ${join(
      list,
      (s) => `<div class="hc-browser-item">
      <button type="button" data-a="hcVisit:${s.id}" ${titleAttr(s.title + ' · ' + s.cwd)}>
        ${icon(s.kind)}${label(s.title, address(s) + ' · ' + s.cwd)}${dot(classOf(s))}
        <small>${status(s)}</small></button>
      ${!s.root ? B('归入', 'hcAssign:' + s.id, '', 'mini') : !locationOf(s) ? I('panels-top-left', s.parked ? '恢复视图' : '保留为标签', 'hcKeep:' + s.id) : ''}
      ${I('ellipsis', s.title + ' 的操作', 'hcSessionMenu:' + s.id)}
    </div>`,
    )}
  </section>`,
      ) ||
      empty(
        'terminal',
        '没有匹配的会话',
        '结束的 Agent 会话可以在所属工作区的历史中查找。',
        B('查看历史', 'hcOpenHistory', 'history'),
      )
    )
  }
  function refreshBrowser() {
    const box = $('[data-hc-browser]')
    if (box) box.innerHTML = browserList()
  }
  actions.sessions = (k) => {
    const b = desk().browser
    Object.assign(b, { q: '', status: k || 'all' })
    modal(
      '全部会话',
      `<div class="stack">
    ${search('搜索会话、目录或终端地址', 'hcFindLive', '', 'autofocus')}
    <div class="hc-pair">
      ${sel('按以下方式分组', 'group', { space: '工作区', machine: '机器', status: '状态' }, b.group, 'data-change="hcGroup"')}
      ${sel('状态', 'status', { all: '全部', pending: '需要处理', hidden: '已收起', free: '未归属', ...states }, b.status, 'data-change="hcStatus"')}
    </div><div data-hc-browser>${browserList()}</div></div>`,
      B('关闭', 'close') + B('新建会话', 'sessionNew', 'plus', 'primary'),
      { width: 620, key: 'hc-browser' },
    )
  }
  inputs.hcFindLive = (el) => {
    desk().browser.q = el.value
    refreshBrowser()
  }
  changes.hcGroup = (el) => {
    desk().browser.group = el.value
    refreshBrowser()
  }
  changes.hcStatus = (el) => {
    desk().browser.status = el.value
    refreshBrowser()
  }
  Object.assign(hc, { agentTree, status, classOf, address, paintPeek, refreshBrowser })
})()
