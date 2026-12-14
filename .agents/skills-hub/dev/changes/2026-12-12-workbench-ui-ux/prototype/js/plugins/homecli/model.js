'use strict'

// 四份独立的状态：机器和检出目录、终端会话、视图树、按原生 ID 保存的对话。
// 收起视图只修改树。结束进程清理会话。两者都不会删除历史。
const hc = (() => {
  const providers = { codex: 'Codex', claude: 'Claude Code', pi: 'Pi', agy: 'Antigravity', shell: 'Shell' }
  const agents = Object.keys(providers).filter((k) => k !== 'shell')
  const states = { working: '工作中', waiting: '等待输入', done: '已完成', idle: '空闲', offline: '离线' }
  const directions = { left: '向左分屏', right: '向右分屏', up: '向上分屏', down: '向下分屏' }
  const icon = (kind, size = 16) =>
    kind === 'shell'
      ? svg('square-terminal', size)
      : `<img class="hc-provider hc-${kind}" alt="" width="${size}" height="${size}" draggable="false" src="assets/agents/${kind}.svg">`
  const dot = (status) => `<i class="hc-dot hc-${status}" ${titleAttr(states[status] || status)}></i>`
  const desk = () => d.desk || seed()
  const host = (id) => find(desk().machines, id)
  const roots = () => desk().spaces.flatMap((s) => s.roots)
  const rootBy = (id) => find(roots(), id)
  const current = () => rootBy(desk().root) || roots()[0]
  const spaceOf = (r = current()) => find(desk().spaces, r.space)
  const machineOf = (r = current()) => host(r.host)
  const rootTitle = (r) => spaceOf(r).name + (r.main ? '' : ' / ' + r.branch)
  const active = (r = current()) => find(r.tabs, r.active) || r.tabs[0]
  const session = (id) => find(desk().sessions, id)
  const record = (id) => find(desk().records, id)
  const live = (h) => desk().sessions.find((s) => s.record === h.id)
  const pending = (s) => s.state === 'waiting' || (s.state === 'done' && !s.seen)
  const terminalCount = (r) => desk().sessions.filter((s) => s.root === r.id).length
  const time = () => desk().clock++
  const when = (ts) => {
    const date = new Date(Date.parse(today + 'T00:00:00Z') + ts * 60000)
    const stamp = date.toISOString()
    return (stamp.slice(0, 10) === today ? '今天' : stamp.slice(5, 10)) + ' ' + stamp.slice(11, 16)
  }
  const norm = (path) => {
    const parts = []
    for (const seg of path.trim().split('/')) {
      if (seg === '..') parts.pop()
      else if (seg && seg !== '.') parts.push(seg)
    }
    return '/' + parts.join('/')
  }
  const under = (cwd, base) => cwd === base || cwd.startsWith(base === '/' ? '/' : base + '/')
  // 同名项目、相同路径的另一台机器、相同前缀的兄弟目录都不会混入。
  const owning = (hostId, cwd) =>
    roots()
      .filter((r) => r.host === hostId && under(cwd, r.dir))
      .sort((a, b) => b.dir.length - a.dir.length)[0]
  const belongs = (h, r) => h.host === r.host && owning(h.host, h.cwd)?.id === r.id
  function historyState() {
    return {
      scope: 'workspace',
      q: '',
      providers: agents.slice(),
      sort: 'updated',
      group: 'date',
      pinned: false,
      empty: false,
      limit: 12,
      detail: '',
      folded: [],
      full: false,
    }
  }
  function createRoot(space, dir, branch, main = false) {
    const r = {
      id: uid(),
      space: space.id,
      host: space.host,
      dir: norm(dir),
      branch,
      main,
      tabs: [],
      active: '',
      history: historyState(),
      folder: false,
      changed: 'work',
      review: [],
    }
    space.roots.push(r)
    return r
  }
  function createSpace(hostId, name, dir, branch = 'main') {
    const space = { id: uid(), host: hostId, name, roots: [], pins: [], fold: false }
    desk().spaces.push(space)
    return createRoot(space, dir, branch, true)
  }
  function newMachine(name, online = false, local = false) {
    const machine = { id: uid(), name, online, local, fold: false }
    desk().machines.push(machine)
    return machine
  }
  const logPath = (h) => {
    const at = '/demo/home/'
    switch (h.kind) {
      case 'claude':
        return at + '.claude/projects/' + h.cwd.replaceAll('/', '-') + '/' + h.uuid + '.jsonl'
      case 'codex':
        return (
          at +
          '.codex/sessions/' +
          new Date(Date.parse(today + 'T00:00:00Z') + h.created * 60000)
            .toISOString()
            .slice(0, 10)
            .replaceAll('-', '/') +
          '/rollout-' +
          h.uuid +
          '.jsonl'
        )
      case 'pi':
        return at + '.pi/agent/sessions/--' + h.cwd.slice(1).replaceAll('/', '-') + '--/' + h.uuid + '.jsonl'
      case 'agy':
        return at + '.gemini/antigravity-cli/brain/' + h.uuid + '/transcript_full.jsonl'
    }
  }
  const resumeCommand = (h) =>
    ({
      codex: 'codex resume ' + h.uuid,
      claude: 'claude --resume ' + h.uuid,
      pi: 'pi --session "' + logPath(h) + '"',
      agy: 'agy --conversation ' + h.uuid,
    })[h.kind]
  function createRecord(r, kind, title, turns = [], extra = {}) {
    const id = uid(),
      now = time()
    const h = {
      id,
      uuid: 'a37e1b52-8fe9-4ca1-b529-' + id.padStart(12, '0'),
      host: r.host,
      cwd: r.dir,
      branch: r.branch,
      kind,
      title,
      model: { codex: 'GPT-6.2 Sol', claude: 'Sonnet', pi: '默认模型', agy: '默认模型' }[kind],
      created: now,
      updated: now,
      turns: turns.map((t, i) => (Array.isArray(t) ? t.slice() : [i % 2 ? 'reply' : 'ask', t])),
      ...extra,
    }
    desk().records.push(h)
    return h
  }
  function writeLine(s, role, text) {
    const line = [role, text]
    s.lines.push(line)
    const h = record(s.record)
    if (h && ['ask', 'reply', 'tool'].includes(role)) {
      h.turns.push(line.slice())
      h.updated = time()
    }
  }
  function launch(r, kind, title, opts = {}) {
    const cwd = opts.cwd || r.dir
    const h =
      opts.from ||
      (kind === 'shell'
        ? null
        : createRecord(r, kind, title, [], { cwd, ...(opts.model ? { model: opts.model } : {}) }))
    const s = {
      id: uid(),
      root: r.id,
      host: r.host,
      title,
      kind,
      cwd,
      model: h?.model || '',
      record: h?.id || '',
      input: '',
      lines: h ? h.turns.map((t) => t.slice()) : [],
      state: opts.state || 'idle',
      seen: false,
      parent: opts.parent || '',
      effort: opts.effort || '',
      fast: !!opts.fast,
      commands: [],
      cursor: 0,
      waiting: opts.waiting || '',
      draft: '',
    }
    if (kind === 'shell') writeLine(s, 'meta', '本页模拟 Shell · 输入 help 查看命令')
    if (opts.prompt) {
      writeLine(s, 'ask', opts.prompt)
      s.state = 'working'
    }
    desk().sessions.push(s)
    return s
  }
  // 每个叶节点只持有一个会话引用，同一会话至多有一个已停靠视图。
  const leaf = (s) => ({ id: uid(), sid: s.id, name: '' })
  const leaves = (node) => (!node ? [] : node.axis ? [...leaves(node.a), ...leaves(node.b)] : [node])
  function nodeAt(tree, id) {
    if (!tree || tree.id === id) return tree
    if (tree.axis) return nodeAt(tree.a, id) || nodeAt(tree.b, id)
  }
  const pane = (t = active()) => t && (nodeAt(t.tree, t.focus) || leaves(t.tree)[0])
  const focused = (r = current()) => active(r) && session(pane(active(r))?.sid)
  const titleOf = (p) => p.name || session(p.sid)?.title || '终端'
  const tabTitle = (t) => t.name || titleOf(pane(t))
  function locationOf(s) {
    const r = rootBy(s.root)
    if (r)
      for (const t of r.tabs) {
        const p = leaves(t.tree).find((n) => n.sid === s.id)
        if (p) return { r, t, p }
      }
    return null
  }
  function replace(tree, id, value) {
    if (tree.id === id) return value
    if (tree.axis) {
      tree.a = replace(tree.a, id, value)
      tree.b = replace(tree.b, id, value)
      if (!tree.a || !tree.b) return tree.a || tree.b
    }
    return tree
  }
  function choose(r, t = active(r), p = pane(t)) {
    const x = desk()
    x.root = r.id
    if (t) {
      r.active = t.id
      if (p) {
        t.focus = p.id
        if (t.zoom) t.zoom = p.id
        const s = session(p.sid)
        if (s) s.seen = true
      }
    }
    machineOf(r).fold = false
    spaceOf(r).fold = false
  }
  function attach(s, where = 'tab', target = '') {
    const r = rootBy(s.root)
    if (!r) return
    const loc = locationOf(s)
    if (loc) return choose(loc.r, loc.t, loc.p)
    delete s.parked
    let t = active(r)
    const p = leaf(s),
      anchor = t && (nodeAt(t.tree, target) || pane(t))
    if (!anchor || where === 'tab') {
      t = { id: uid(), tree: p, focus: p.id, zoom: '', name: '' }
      r.tabs.push(t)
    } else {
      const first = where === 'left' || where === 'up'
      const pair = {
        id: uid(),
        axis: where === 'left' || where === 'right' ? 'x' : 'y',
        ratio: 50,
        a: first ? p : anchor,
        b: first ? anchor : p,
      }
      t.tree = replace(t.tree, anchor.id, pair)
      t.zoom = ''
    }
    choose(r, t, p)
    return t
  }
  function hideTab(r, t) {
    const i = r.tabs.indexOf(t)
    remove(r.tabs, t.id)
    if (r.active === t.id) r.active = r.tabs[Math.max(0, i - 1)]?.id || ''
  }
  function hide(s) {
    const loc = locationOf(s)
    if (!loc) return
    const { r, t, p } = loc
    t.tree = replace(t.tree, p.id, null)
    if (!t.tree) return hideTab(r, t)
    if (t.focus === p.id) t.focus = leaves(t.tree)[0].id
    t.zoom = ''
  }
  // 收起的是一棵树。保留原顺序、比例与焦点，恢复时剔除已经结束或在别处打开的叶节点。
  function parkTab(r, t, index = r.tabs.indexOf(t), wasActive = r.active === t.id) {
    const parked = { tab: t, index, wasActive }
    for (const node of leaves(t.tree)) session(node.sid).parked = parked
    hideTab(r, t)
  }
  function park(s) {
    const loc = locationOf(s)
    if (!loc) return
    const { r, t, p } = loc
    if (!t.tree.axis) return parkTab(r, t)
    const parentOf = (node) => {
      if (!node.axis) return null
      if (node.a === p || node.b === p) return node
      return parentOf(node.a) || parentOf(node.b)
    }
    const parent = parentOf(t.tree)
    const sibling = parent.a === p ? parent.b : parent.a
    s.parked = { tabId: t.id, node: p, parent: { ...parent }, sibling: sibling.id, first: parent.a === p }
    hide(s)
  }
  const hiddenViews = (r) => desk().sessions.filter((s) => s.root === r.id && s.parked && !locationOf(s))
  function restore(s) {
    const r = rootBy(s.root),
      saved = s.parked
    if (!r || !saved || locationOf(s)) return attach(s)
    if (saved.tab) {
      const t = saved.tab
      for (const p of leaves(t.tree)) {
        const found = session(p.sid)
        if (found?.parked !== saved || found.root !== r.id || locationOf(found))
          t.tree = replace(t.tree, p.id, null)
        else delete found.parked
      }
      if (!t.tree) return attach(s)
      if (!nodeAt(t.tree, t.focus)) {
        t.focus = leaves(t.tree)[0].id
        t.zoom = ''
      }
      r.tabs.splice(Math.min(saved.index, r.tabs.length), 0, t)
      choose(r, t)
      return t
    }
    const t = find(r.tabs, saved.tabId)
    const other = t && nodeAt(t.tree, saved.sibling)
    delete s.parked
    if (!other) {
      const fallback = attach(s)
      pane(fallback).name = saved.node.name
      return fallback
    }
    const pair = saved.parent
    pair.a = saved.first ? saved.node : other
    pair.b = saved.first ? other : saved.node
    t.tree = replace(t.tree, other.id, pair)
    t.zoom = ''
    choose(r, t, saved.node)
    return t
  }
  function restoreAll(r) {
    const items = hiddenViews(r).sort((a, b) => (a.parked.index ?? Infinity) - (b.parked.index ?? Infinity))
    const activeId = items.find((s) => s.parked.wasActive)?.parked.tab.id
    for (const s of items) if (s.parked) restore(s)
    choose(r, find(r.tabs, activeId) || active(r))
  }
  function finish(s) {
    hide(s)
    for (const child of desk().sessions) if (child.parent === s.id) child.parent = ''
    remove(desk().sessions, s.id)
  }
  function focusInput() {
    const s = focused()
    if (!s) return
    focusEl(findControl('hcInput:' + s.id))
    const log = $(`[data-hc-log="${s.id}"]`, app)
    if (log && s.scrollAt == null) log.scrollTop = log.scrollHeight
  }
  function reveal(s) {
    if (!machineOf(current()).online && s?.host === current().host) return
    closeLayers()
    if (narrow() || $('.hc-board')?.clientWidth < 690) desk().open = false
    if (section !== 'homecli') nav('homecli')
    else draw()
    focusInput()
  }

  function seed() {
    const x = (d.desk = {
      machines: [],
      spaces: [],
      sessions: [],
      records: [],
      root: '',
      clock: 942,
      tool: 'history',
      open: !narrow() && Math.min(deviceW || innerWidth, innerWidth) >= 1024,
      width: 324,
      agentFold: false,
      agentFilter: 'all',
      agentCollapsed: [],
      browser: { group: 'space', status: 'all', q: '' },
    })
    const local = newMachine('本机', true, true),
      remote = newMachine('工作室 Linux', true)
    const coast = createSpace(local.id, '沿海步道', '/demo/coast')
    const map = createRoot(spaceOf(coast), '/demo/coast-map', 'feature/map')
    const vault = createSpace(local.id, 'Vault', '/demo/vault')
    const remoteRoot = createSpace(remote.id, '预览站', '/demo/coast')
    remoteRoot.demoPreview = true
    const sample = (r, kind, title, age, lines, meta = {}) =>
      createRecord(r, kind, title, lines, { created: 940 - age - 22, updated: 940 - age, ...meta })
    const lead = sample(coast, 'codex', '整理步道导览', 3, [
      '按走访记录整理北入口到旧码头的路线，保留原来的地图编号。',
      '我先比对图例和两次走访记录，再标出需要核实的路段。',
      ['tool', '读取  走访记录.md   手册/图例.md'],
      ['tool', '比对  6 个路标  ·  发现 2 处差异'],
      ['reply', '北入口集合点已经一致。正在整理旧码头的绕行提示。'],
    ])
    const ll = launch(coast, 'codex', lead.title, { from: lead, state: 'working', effort: 'high' })
    attach(ll)
    const mainTab = active()
    const child = sample(
      coast,
      'pi',
      '核对地图编号',
      6,
      ['请只核对图例和路线标号。', '入口编号一致，码头栈道还差一个方向箭头。'],
      { cwd: coast.dir + '/manual' },
    )
    const worker = launch(coast, 'pi', child.title, { from: child, parent: ll.id, state: 'done' })
    ll.lines.splice(3, 0, ['meta', '已派发子任务  ·  t' + worker.id + '  核对地图编号'])
    const waiting = sample(
      coast,
      'claude',
      '审阅地图校样',
      9,
      ['查找地图和手册里互相冲突的颜色说明。', '旧码头的图例有两种颜色。要统一采用新版的赭色吗？'],
      { cwd: coast.dir + '/manual', model: 'Opus' },
    )
    const proof = launch(coast, 'claude', waiting.title, {
      from: waiting,
      state: 'waiting',
      waiting: '统一使用新版赭色图例？',
    })
    attach(proof)
    const shell = launch(coast, 'shell', 'Shell')
    writeLine(shell, 'cmd', 'pwd')
    writeLine(shell, 'out', coast.dir)
    writeLine(shell, 'cmd', 'ls')
    writeLine(shell, 'out', '手册/   走访记录.md   地图校样.pdf')
    attach(shell)
    const pin = sample(coast, 'claude', '北入口无障碍路线', 93, [
      '请从北入口出发，找出推婴儿车也能到达旧码头的路线。',
      '主路中段有台阶。我会检查靠海侧的木栈道和坡道。',
      ['tool', '读取  走访记录.md'],
      ['reply', '可走东侧缓坡，经观景台到旧码头。全程约 1.6 公里。'],
      ['ask', '把饮水点和休息长椅也补上。'],
      ['reply', '已在观景台前标出饮水点和两处长椅。下一步可补充坡度。'],
    ])
    spaceOf(coast).pins.push(pin.id)
    sample(
      coast,
      'codex',
      '裁切印刷出血线',
      228,
      ['留出 3 毫米出血线。', '新版的尺寸已记录，等待印刷组确认。'],
      { branch: 'fix/print' },
    )
    sample(
      coast,
      'pi',
      '采访目录重排',
      1450,
      ['按日期重排走访笔记。', '已按月份和走访点整理，保留原文件名。'],
      { cwd: coast.dir + '/notes' },
    )
    sample(coast, 'agy', '图标导出设置', 1490, ['核对图标的导出倍率。', '建议额外提供 2 倍尺寸。'])
    sample(coast, 'codex', '旧码头补拍计划', 2410, ['整理待补拍的角度。', '还需要北侧坡道的全景。'], {
      partial: true,
    })
    sample(coast, 'claude', '十二月散步手册', 3826, ['列出手册缺失的章节。', '缺少交通和行前准备两节。'])
    sample(coast, 'pi', '归档的访谈摘录', 3880, ['提取旧港口的访谈摘录。', '保留了两段原句。'], {
      unavailable: '原始会话文件已移走。可查看已索引的内容或复制首条指令。',
    })
    sample(coast, 'codex', '', 3930, [])
    const story = sample(map, 'codex', '预览新地图分支', 28, [
      '复核交互地图的缩放。',
      '第三级缩放下路标已分开显示。',
    ])
    attach(launch(map, 'codex', story.title, { from: story, state: 'idle' }))
    sample(map, 'claude', '地图图层顺序', 558, ['隐藏支线时保留步道边界。', '地形在下，路线和路标在上。'])
    const notes = sample(vault, 'pi', '索引工作室笔记', 55, [
      '检查断开的双向链接。',
      '发现三条指向归档笔记的链接。',
    ])
    attach(launch(vault, 'pi', notes.title, { from: notes, state: 'done' }))
    sample(vault, 'codex', '回顾本月任务', 1230, ['汇总已经完成的工作。', '更新了两份手册。'])
    const preview = sample(remoteRoot, 'claude', '预览站校对', 35, [
      '核对远端预览里的地图日期。',
      '页脚更新于本月 9 日。',
    ])
    attach(launch(remoteRoot, 'claude', preview.title, { from: preview, state: 'working' }))
    sample(remoteRoot, 'pi', '远端缓存清单', 1445, ['列出预览资源。', '地图和图标均已列入。'])
    // 用一个尚未被索引的原生记录演示“刷新”。重复刷新不重复加入。
    const external = sample(coast, 'codex', '站外会话 · 实地走访补记', 1, [
      '补充旧码头的无障碍入口。',
      '东侧缓坡经过第二处饮水点，建议在转角增设路标。',
    ])
    x.unindexed = [remove(x.records, external.id)]
    const unassigned = launch(vault, 'shell', '临时 Shell', { cwd: '/demo' })
    unassigned.root = ''
    choose(coast, mainTab)
    return x
  }
  return {
    providers,
    agents,
    states,
    directions,
    icon,
    dot,
    desk,
    host,
    roots,
    rootBy,
    current,
    spaceOf,
    machineOf,
    rootTitle,
    active,
    session,
    record,
    live,
    pending,
    terminalCount,
    when,
    norm,
    under,
    owning,
    belongs,
    historyState,
    createRoot,
    createSpace,
    newMachine,
    logPath,
    resumeCommand,
    createRecord,
    writeLine,
    launch,
    leaves,
    nodeAt,
    pane,
    focused,
    titleOf,
    tabTitle,
    locationOf,
    choose,
    attach,
    parkTab,
    park,
    restore,
    restoreAll,
    hiddenViews,
    hide,
    finish,
    focusInput,
    reveal,
  }
})()
