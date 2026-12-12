'use strict'
// 原型以虚构的 CLI 记录模拟按目标机读取、解析和索引。此处没有文件、网络或 Git 读取。
;(() => {
  const {
    desk,
    host,
    online,
    spaceOf,
    owning,
    current,
    belongs,
    record,
    live,
    providers,
    agents,
    icon,
    when,
    rootTitle,
    logPath,
    resumeCommand,
    locationOf,
  } = hc
  const optionsFor = () => current().history
  const scopes = { workspace: '工作目录', project: '项目', all: '整台机器' }
  const groups = { date: '日期', project: '项目', folder: '目录', agent: 'Agent', none: '不分组' }
  const owner = (h) => owning(h.host, h.cwd)
  const pinList = (h) => (owner(h) ? spaceOf(owner(h)) : spaceOf()).pins
  const pinned = (h) => pinList(h).includes(h.id)
  const first = (h) => h.turns.find((t) => t[0] === 'ask')?.[1] || ''
  const title = (h) => h.title || first(h) || '未命名会话'
  const count = (h) => h.turns.filter((t) => t[0] !== 'tool').length
  function inScope(h, r, scope) {
    if (h.host !== r.host) return false
    if (scope === 'all') return true
    if (scope === 'project') return owner(h)?.space === r.space
    return belongs(h, r)
  }
  function listFor(r = current()) {
    const u = r.history
    const all = desk().records.filter((h) => inScope(h, r, u.scope))
    const matches = all.filter(
      (h) =>
        u.providers.includes(h.kind) &&
        (!u.pinned || pinned(h)) &&
        (!u.empty || count(h)) &&
        has(
          [h.title, h.cwd, h.branch, h.model, providers[h.kind], h.uuid, ...h.turns.map((t) => t[1])].join(' '),
          u.q,
        ),
    )
    matches.sort((a, b) => Number(pinned(b)) - Number(pinned(a)) || b[u.sort] - a[u.sort])
    return { all, matches }
  }
  function groupTitle(h, u) {
    if (pinned(h)) return '已固定'
    switch (u.group) {
      case 'project':
        return owner(h) ? spaceOf(owner(h)).name : '未归属'
      case 'folder':
        return h.cwd
      case 'agent':
        return providers[h.kind]
      case 'date':
        return when(h[u.sort]).split(' ')[0]
      default:
        return '全部记录'
    }
  }
  function resolve(h, mode) {
    if (!online(host(h.host))) return '原机器离线，重新连接后再继续。'
    if (!owner(h)) return '原目录未绑定，请先打开工作目录。'
    if (live(h)) return '该会话正在运行，先定位原终端。结束后可以从历史创建分支。'
    if (h.unavailable) return h.unavailable
    if (!count(h)) return '还没有可恢复的对话。'
    if (mode === 'fork' && h.kind === 'agy') return '此 Agent 仅支持恢复原会话。'
    return ''
  }
  function verb(h) {
    const s = live(h)
    if (!s) return '在原目录恢复'
    return locationOf(s) ? '定位终端' : s.parked ? '恢复视图' : s.root ? '保留为标签' : '归入工作区'
  }
  function item(h) {
    const s = live(h),
      pin = pinned(h),
      u = optionsFor()
    const excerpt = (u.q && h.turns.find((t) => has(t[1], u.q))?.[1]) || first(h) || '没有记录消息'
    const meta = h.branch || h.cwd.split('/').pop() || '/'
    const blocked = resolve(h, 'resume')
    return `<article class="hc-hist-row" data-hc-history="${h.id}" draggable="${!blocked && !s}">
    <button class="hc-hist-hit" type="button" data-a="hcHist:${h.id}" ${titleAttr(title(h) + ' · ' + h.cwd)}>
      <span class="hc-hist-title">${icon(h.kind, 16)}<strong class="trunc fill">${e(title(h))}</strong>${pin ? svg('pin', 12) : ''}</span>
      <span class="hc-hist-excerpt">${e(excerpt)}</span>
      <span class="hc-meta">${s ? hc.dot(hc.classOf(s)) : ''}<span class="trunc">${e(s ? hc.status(s) : providers[h.kind])}</span>
        ${h.unavailable ? badge('缺失', 'yellow') : h.partial ? badge('部分', 'yellow') : ''}<span class="trunc fill">${e(meta)}</span>
        <time>${e(when(h[u.sort]).replace('今天 ', ''))}</time></span>
    </button>
    ${I('ellipsis', '会话操作 ' + title(h), 'hcHistMenu:' + h.id, 'mini')}
  </article>`
  }
  function list() {
    const r = current(),
      u = optionsFor(),
      { all, matches } = listFor(r)
    const shown = matches.slice(0, u.limit),
      sections = new Map()
    for (const h of shown) {
      const key = groupTitle(h, u)
      if (!sections.has(key)) sections.set(key, [])
      sections.get(key).push(h)
    }
    const heading =
      u.scope === 'workspace'
        ? host(r.host).name + ' · ' + r.dir
        : u.scope === 'project'
          ? host(r.host).name + ' · ' + spaceOf().name + ' · ' + spaceOf().roots.length + ' 个工作目录'
          : host(r.host).name
    const filtered =
      u.providers.length !== agents.length || u.pinned || u.empty || u.group !== 'date' || u.sort !== 'updated'
    return `<div class="hc-hist-top">
    <div class="hc-row"><h2 class="fill">会话历史 <small aria-live="polite">${shown.length} / ${all.length}</small></h2>
      ${I('info', '历史从哪里来', 'hcHistHelp', 'mini') + I('refresh-cw', '重新读取此范围', 'hcRefresh', 'mini')}</div>
    ${segment(scopes, u.scope, 'hcScope', false, '查找历史的范围')}
    <div class="hc-source">${svg(u.scope === 'all' ? 'server' : 'folder-open', 13)}<span class="trunc" title="${e(heading)}">${e(heading)}</span></div>
    <div class="hc-row">${search('搜索会话、路径、分支或对话', 'hcFindHistory', u.q) + I('sliders-horizontal', '显示与筛选', 'hcFilterHistory', '' + active(filtered), press(filtered))}</div>
    ${filtered ? `<div class="hc-row"><small class="trunc fill">${e(u.providers.length + ' 种 Agent · ' + groups[u.group] + (u.pinned ? ' · 仅固定' : '') + (u.empty ? ' · 隐藏空白' : ''))}</small>${B('重置', 'hcResetHistory', '', 'mini ghost')}</div>` : ''}
  </div>
  <div class="hc-scroll" data-scroll="hc-hist-${r.id}-${u.scope}">
    ${
      join([...sections], ([name, rows], i) => {
        const folded = u.folded.includes(name)
        return `<section class="hc-hist-section"><button type="button" data-a="hcGroupFold:${i}" data-group-title="${e(name)}" aria-expanded="${!folded}" class="hc-hist-group">
        ${svg(folded ? 'chevron-right' : 'chevron-down', 13)}<span class="trunc">${e(name)}</span> ${rows.length}</button>
        ${folded ? '' : join(rows, item)}</section>`
      }) ||
      empty(
        'history',
        all.length ? '没有匹配的会话' : '这个范围内暂无记录',
        all.length ? '调整关键词或恢复默认筛选。' : 'Agent 的对话记录会显示在这里。',
        all.length ? B('清除筛选', 'hcResetHistory') : B('新建会话', 'sessionNew', 'plus'),
      )
    }
    ${matches.length > u.limit ? B('再显示 ' + Math.min(12, matches.length - u.limit) + ' 条', 'hcMore', '', 'ghost compact hc-more') : ''}
  </div>`
  }
  function turn([role, text], kind) {
    const sender = role === 'ask' ? '你' : role === 'tool' ? '工具' : providers[kind]
    return `<div class="hc-turn hc-turn-${role}"><small>${e(sender)}</small><p>${e(text)}</p></div>`
  }
  function detail(h) {
    const s = live(h),
      pin = pinned(h),
      u = optionsFor(),
      why = resolve(h, 'resume'),
      noFork = resolve(h, 'fork')
    const remaining = h.turns.slice(h.turns[0]?.[0] === 'ask' ? 1 : 0)
    const trail = u.full ? remaining : remaining.slice(-3)
    return `<div class="hc-history-head hc-row">
    ${I('arrow-left', '返回会话历史', 'hcHistBack')}<h2 class="fill">会话详情</h2>
    ${I(pin ? 'pin-off' : 'pin', pin ? '取消固定' : '固定会话', 'hcPin:' + h.id, '', press(pin))}
    ${I('ellipsis', '会话操作', 'hcHistMenu:' + h.id)}
  </div>
  <div class="hc-scroll hc-detail" data-scroll="hc-history-detail-${h.id}">
    <div class="hc-row">${icon(h.kind, 18)}<strong class="break fill">${e(title(h))}</strong></div>
    <div class="actions">${badge(providers[h.kind])}${badge(h.unavailable ? '来源缺失' : h.partial ? '部分' : '完整', h.partial || h.unavailable ? 'yellow' : 'ok')}${s ? badge(hc.status(s), 'blue') : ''}</div>
    ${facts([
      ['机器', host(h.host).name],
      ['目录', h.cwd],
      ['分支', h.branch || '无'],
      ['模型', h.model],
      ['消息', count(h) + ' 条 · ' + when(h.updated)],
    ])}
    ${h.parent ? `<div class="hc-origin">分支来自 ${B(title(record(h.parent)), 'hcHist:' + h.parent, 'git-fork', 'mini ghost')}</div>` : ''}
    ${h.partial ? callout('只能读取部分对话，原始会话仍可用。', 'warn') : ''}
    <section class="hc-first"><div class="hc-row"><h3 class="fill">首条指令</h3>
      ${I('copy', '复制完整首条指令', 'hcHistCopy:' + h.id + ':prompt', 'mini', dis(!first(h)))}</div>
      <p>${e(first(h) || '尚无首条指令')}</p>
    </section>
    <div class="hc-row"><h3 class="fill">${u.full ? '后续对话' : '最近对话'}</h3>
      ${remaining.length > 3 ? B(u.full ? '收起' : '显示全部', 'hcAllTurns', '', 'ghost mini') : ''}</div>
    ${join(trail, (t) => turn(t, h.kind)) || '<small>尚无后续消息</small>'}
    ${B('查看原始记录', 'hcRaw:' + h.id, 'file-json', 'compact ghost')}
  </div>
  <div class="hc-resume">
    ${why && !s ? callout(why, 'warn') : noFork ? `<small>${e(noFork)}</small>` : ''}
    <div class="actions">${
      !owner(h) && !s
        ? B('打开工作目录', 'hcOpenCwd:' + h.id, 'folder-open', 'primary compact')
        : B(verb(h), 'hcResume:' + h.id, s ? 'target' : 'play', 'primary compact', dis(!s && why))
    }
      ${B('分支为新会话', 'hcFork:' + h.id, 'git-fork', 'compact', dis(noFork))}
    </div>
  </div>`
  }
  function renderHistory() {
    const r = current(),
      h = record(r.history.detail)
    if (!online(host(r.host)))
      return empty(
        'wifi-off',
        '目标机离线',
        '重新连接后再查看该机器上的历史。',
        B('机器管理', 'machines', 'server'),
      )
    return h && h.host === r.host ? detail(h) : list()
  }
  function resetWindow() {
    const u = optionsFor()
    u.limit = 12
    u.folded = []
    u.detail = ''
    draw()
    const panel = $('.hc-inspect .hc-scroll')
    if (panel) panel.scrollTop = 0
  }
  actions.hcOpenHistory = () => {
    closeLayers()
    optionsFor().detail = ''
    hc.openTool('history')
  }
  actions.hcScope = (k) => {
    optionsFor().scope = k
    resetWindow()
  }
  actions.hcGroupFold = (_, btn) => {
    const u = optionsFor(),
      k = btn.dataset.groupTitle
    u.folded = u.folded.includes(k) ? u.folded.filter((t) => t !== k) : [...u.folded, k]
    draw()
  }
  actions.hcResetHistory = () => {
    const r = current()
    r.history = { ...hc.historyState(), scope: r.history.scope }
    resetWindow()
  }
  inputs.hcFindHistory = (el) => {
    optionsFor().q = el.value
    resetWindow()
  }
  actions.hcMore = () => {
    optionsFor().limit += 12
    draw()
  }
  actions.hcRefresh = () => {
    const u = optionsFor()
    const staged = desk().unindexed
    const added = staged.filter((h) => inScope(h, current(), u.scope) && u.providers.includes(h.kind))
    for (const row of added) {
      desk().records.push(row)
      remove(staged, row.id)
    }
    resetWindow()
    toast('已整理 ' + listFor().all.length + ' 条模拟记录，新增 ' + added.length + ' 条。')
  }
  actions.hcHistHelp = () =>
    modal(
      '历史从哪里来',
      `<div class="stack">
    <p>正式产品按目标机器读取各 Agent 自己记录的会话。工作目录包含当前目录和子目录，项目包含同一 Space 的各工作树，整台机器包含其他项目。</p>
    <p>标签关闭后，已有对话仍可从原目录恢复。Shell 输入只保留在终端缓冲中，Git 提交单独列在「变更」里。</p>
    ${callout('本页只读虚构资料。首次在本机主目录刷新，可发现一条来自外部 Codex 的模拟会话，不会读取你的设备。', 'info')}
  </div>`,
      B('知道了', 'close'),
    )

  actions.hcFilterHistory = () => {
    const u = optionsFor()
    editor(
      '显示与筛选',
      `<div class="hc-row"><h3 class="fill">Agent</h3>
      ${B('全选', 'hcPickAll:all', '', 'mini ghost') + B('清空', 'hcPickAll:none', '', 'mini ghost')}</div>
    <div class="hc-pair">${join(agents, (k) => `<label class="check"><input type="checkbox" name="agent" value="${k}" ${u.providers.includes(k) ? 'checked' : ''}>${icon(k)}${providers[k]}</label>`)}</div>
    <div class="hc-pair">${sel('按时间排序', 'sort', { updated: '最近更新', created: '最近创建' }, u.sort) + sel('分组', 'group', groups, u.group)}</div>
    ${check('隐藏没有消息的会话', 'empty', u.empty) + check('仅显示固定的会话', 'pinned', u.pinned)}`,
      (v, f) => {
        Object.assign(u, {
          providers: new FormData(f).getAll('agent'),
          sort: v.sort,
          group: v.group,
          empty: !!v.empty,
          pinned: !!v.pinned,
        })
        return resetWindow
      },
      '应用筛选',
      { width: 438 },
    )
  }
  actions.hcPickAll = (mode, el) => {
    for (const input of $$('input[name="agent"]', el.form)) input.checked = mode === 'all'
  }
  actions.hcHist = (id) => {
    const u = optionsFor()
    u.detail = id
    u.full = false
    draw({ focus: 'hcHistBack' })
  }
  actions.hcHistBack = () => {
    const u = optionsFor(),
      id = u.detail
    u.detail = ''
    draw({ focus: 'hcHist:' + id })
    const prior = findControl('hcHist:' + id)
    if (prior) prior.scrollIntoView({ block: 'nearest' })
    else focusEl(findControl('hcFindHistory'))
  }
  actions.hcAllTurns = () => {
    const u = optionsFor()
    u.full = !u.full
    draw()
  }
  actions.hcRecordFor = (id) => {
    const s = hc.session(id),
      h = record(s.record)
    if (!h) return
    const r = owner(h) || hc.roots().find((x) => x.host === s.host)
    if (!r) return actions.hcOpenCwd(h.id)
    hc.switchRoot(r)
    if (!belongs(h, r)) r.history.scope = 'all'
    hc.openTool('history')
    actions.hcHist(h.id)
  }
  actions.hcPin = (id) => {
    const h = record(id),
      list = pinList(h),
      was = pinned(h)
    if (was) list.splice(list.indexOf(id), 1)
    else list.push(id)
    draw()
    toast(was ? '已取消固定' : '已在所属 Space 固定')
  }
  actions.hcHistMenu = (id, el) => {
    const h = record(id)
    menu(
      el,
      M('查看会话详情', 'hcHist:' + id, 'message-square') +
        M(verb(h), 'hcResume:' + id, 'play', '', '', !live(h) && !!resolve(h, 'resume')) +
        M('分支为新会话', 'hcFork:' + id, 'git-fork', '', '', !!resolve(h, 'fork')) +
        M(pinned(h) ? '取消固定' : '固定到顶部', 'hcPin:' + id, pinned(h) ? 'pin-off' : 'pin') +
        '<hr>' +
        M('复制首条指令', 'hcHistCopy:' + id + ':prompt', 'copy', '', '', !first(h)) +
        M('复制恢复命令', 'hcHistCopy:' + id + ':command', 'terminal', '', '', !!resolve(h, 'resume')) +
        M('复制会话 ID', 'hcHistCopy:' + id + ':id', 'clipboard-copy') +
        M('复制日志路径', 'hcHistCopy:' + id + ':log', 'file') +
        M('查看原始记录', 'hcRaw:' + id, 'file-json') +
        M('定位日志文件', 'hcLog:' + id, 'folder-tree') +
        M('打开工作目录', 'hcOpenCwd:' + id, 'folder-open'),
      224,
    )
  }
  actions.hcHistCopy = (id, el, k) => {
    const h = record(id)
    copy({ id: h.uuid, log: logPath(h), command: resumeCommand(h), cwd: h.cwd, prompt: first(h) }[k])
  }
  actions.hcRaw = (id) => {
    const h = record(id)
    const lines = [
      { session: h.uuid, cwd: h.cwd, branch: h.branch, provider: h.kind, model: h.model },
      ...h.turns.map(([role, text]) => ({ role, text })),
    ]
    modal(
      '原始会话记录 · 模拟',
      `<div class="hc-log-path">${e(logPath(h))}</div><pre class="hc-raw">${e(lines.map((l) => JSON.stringify(l)).join('\n'))}</pre>`,
      B('复制路径', 'hcHistCopy:' + id + ':log', 'copy') + B('关闭', 'close'),
      { width: 660 },
    )
  }
  actions.hcLog = (id) =>
    modal(
      '日志位置',
      `<p class="hc-log-path">${e(logPath(record(id)))}</p>` + callout('示例路径，不会访问文件管理器。'),
      B('复制路径', 'hcHistCopy:' + id + ':log', 'copy') + B('查看记录', 'hcRaw:' + id, 'file-json', 'primary'),
    )
  actions.hcOpenCwd = (id) => {
    const h = record(id),
      r = owner(h)
    if (!online(host(h.host))) return actions.machines()
    if (r && r.dir === h.cwd) {
      hc.switchRoot(r)
      hc.openTool('history')
      actions.hcResetHistory()
      actions.hcScope('workspace')
      return
    }
    const label = h.cwd.split('/').filter(Boolean).at(-1) || '根目录'
    editor(
      '将工作目录打开为 Space',
      field('工作区名称', 'name', label, 'text', 'required autofocus') +
        facts([
          ['机器', host(h.host).name],
          ['工作目录', h.cwd],
        ]) +
        callout('只绑定本页的演示路径。后续记录按最长匹配的目录归类。'),
      (v) => () => {
        const r2 = hc.createSpace(h.host, v.name.trim(), h.cwd, h.branch)
        hc.switchRoot(r2)
        hc.openTool('history')
      },
      '打开目录',
    )
  }
  function reopen(id, mode = 'resume', side = 'tab', target = '') {
    const h = record(id),
      s = live(h),
      fork = mode === 'fork'
    if (!online(host(h.host))) return actions.machines()
    if (s && !fork) {
      if (!s.root) return actions.hcAssign(s.id)
      if (!locationOf(s)) {
        if (s.parked) hc.restore(s)
        else hc.attach(s, side, target)
      }
      actions.hcVisit(s.id)
      return
    }
    const reason = resolve(h, mode)
    if (reason) return toast(reason)
    const r = owner(h),
      machine = host(h.host)
    const cwd = fork && h.kind === 'pi' && machine.local ? r.dir : h.cwd
    const locations = hc.active(r) ? { tab: '新标签', ...hc.directions } : { tab: '新标签' }
    const anchor = r === current() ? target : ''
    const anchorPane = hc.active(r) && (hc.nodeAt(hc.active(r).tree, anchor) || hc.pane(hc.active(r)))
    editor(
      fork ? '创建会话分支' : '恢复原会话',
      `<div class="hc-row">${icon(h.kind, 21)}${label(title(h), providers[h.kind] + ' · ' + h.model, true)}</div>` +
        facts([
          ['原机器', machine.name],
          ['工作区', rootTitle(r)],
          ['运行目录', cwd],
          ['会话 ID', h.uuid],
        ]) +
        (fork ? field('分支名称', 'name', title(h) + ' · 分支', 'text', 'required maxlength="150"') : '') +
        sel('打开位置', 'where', locations, side, '') +
        (anchorPane ? `<small>分屏以「${e(hc.titleOf(anchorPane))}」为参照。</small>` : '') +
        callout(
          fork
            ? '复制当前对话到一个新 ID，原会话及其后续记录保持独立。'
            : '在原机器和目录以相同 ID 继续，后续对话追加到这条历史。',
        ),
      (v, f) => {
        if (!online(machine) || owner(h) !== r || resolve(h, mode))
          return error(f, '来源已变化，返回列表刷新后再试。')
        if (!fork && live(h)) return () => actions.hcVisit(live(h).id)
        const linked = fork
          ? hc.createRecord(r, h.kind, v.name.trim(), h.turns, {
              model: h.model,
              cwd,
              parent: h.id,
              branch: h.branch,
            })
          : h
        const terminal = hc.launch(r, h.kind, title(linked), { from: linked, cwd })
        hc.writeLine(
          terminal,
          'meta',
          fork ? '从「' + title(h) + '」创建分支' : '在原目录恢复 · ' + h.uuid.slice(-6),
        )
        hc.attach(terminal, v.where, anchor)
        r.history.detail = linked.id
        r.history.full = false
        return () => hc.reveal(terminal)
      },
      fork ? '创建分支' : '恢复会话',
      { width: 495, icon: fork ? 'git-fork' : 'play' },
    )
  }
  actions.hcResume = (id) => reopen(id)
  actions.hcFork = (id) => reopen(id, 'fork')
  Object.assign(hc, { renderHistory, listFor, reopen })
})()
