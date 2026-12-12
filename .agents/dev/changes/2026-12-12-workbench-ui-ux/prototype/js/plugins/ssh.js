'use strict'

// SSH 使用连接对应的独立演示终端，断开即清除缓冲。
const makeSession = (title, kind = 'Shell') => ({
  id: uid(),
  title,
  kind,
  lines: ['模拟会话 · 输入 help 查看可用示例。'],
  connected: true,
})
const machine = () => find(d.hosts, U.ssh.host) || d.hosts[0]
function terminal(session) {
  const name = machine().title
  return `<div class="terminal" data-scroll="terminal"><span class="hint">${e(name)} · ${e(session.kind)}　/　仅本页模拟</span>
 <pre>${e(session.lines.join('\n'))}</pre><form class="cmdline" data-form="terminal"><span class="prompt">demo · ${e(name)} ❯</span>
 <input type="text" data-live="term" value="${e(session.input)}" aria-label="模拟终端输入" spellcheck="false" autocomplete="off" autocapitalize="off"></form></div>`
}
inputs.term = (el) => {
  machine().session.input = el.value
}
submits.terminal = () => {
  const s = machine().session,
    input = s.input?.trim() || ''
  if (!input) return
  const choices = {
    help: 'help　pwd　ls　date　clear　exit',
    pwd: '/demo/' + machine().title,
    ls: '地图校样.pdf     走访记录.md     手册/',
    date: today + '  ' + nowKey(),
  }
  if (input === 'exit') {
    actions.disconnect()
    return
  }
  if (input === 'clear') s.lines = []
  else
    s.lines.push(
      '❯ ' + input,
      Object.hasOwn(choices, input) ? choices[input] : '此页不会执行系统命令。输入 help 查看示例。',
    )
  s.input = ''
  draw({ focus: 'term' })
  const t = $('.terminal')
  t.scrollTop = t.scrollHeight
}

const sshSections = {
  grants: '授权',
  known: '已知主机',
  routes: '跳板路由',
  keys: '密钥',
  logs: '会话日志',
  shortcuts: '快捷命令',
  tools: '监控与工作区模板',
  directory: '分组管理',
  device: '设备与连接',
}
function sshSettings(k) {
  const names = d.sshConfig[k] || []
  const rows =
    k === 'known'
      ? d.hosts.filter((x) => x.trusted).map((x) => x.title + ' · ' + x.address)
      : k === 'logs'
        ? d.hosts.flatMap((x) => x.logs)
        : names
  const tools = k === 'known' || k === 'logs' ? '' : B('新增', 'sshConfigNew:' + k, 'plus', 'primary')
  return `<div class="stack">${head('SSH 设置', B('返回主机', 'hostOverview', 'arrow-left', 'compact'))}
 <div class="wrap" aria-label="SSH 设置分类">${join(Object.entries(sshSections), ([id, n]) => B(n, 'sshSettings:' + id, '', 'compact' + active(id === k), press(id === k)))}</div>
 ${sectionBlock(sshSections[k], join(rows, (x, i) => setting(x, '本页模拟', k === 'logs' || k === 'known' ? '' : I('trash-2', '移除', 'configRemove:' + k + ':' + i))) || empty('server', '还没有' + sshSections[k] + '记录'), tools)}
 ${k === 'keys' ? callout('这里只登记示例名称，不要输入密钥材料。', 'warn') : ''}</div>`
}
pages.ssh = () => {
  const h = machine(),
    u = U.ssh
  const side =
    sideTitle('远程连接', I('plus', '新建主机', 'hostNew')) +
    B('快速连接', 'quickHost', 'zap') +
    search('搜索主机', 'search', u.q) +
    `<div class="section-title">主机目录</div>${join(
      d.hosts.filter((x) => has(x.title + x.address + x.group, u.q)),
      (x) =>
        row(
          x.title,
          x.address,
          'selectHost:' + x.id,
          'server',
          h === x,
          x.connected ? '<i class="dot good"></i>' : '',
        ),
    )}
 <div class="grow"></div>${pick('设置', 'sshSettings:grants', 'settings')}${pick('命令', 'sshPalette', 'command', false, 'Ctrl K')}${pick('传输中心', 'transfers', 'arrow-right-left', false, d.transfers.length)}`
  if (u.setting) return layout(side, sshSettings(u.setting))
  if (!h)
    return layout(
      side,
      empty(
        'server',
        '添加第一台主机',
        '这里只保存虚构的演示主机。',
        B('新建主机', 'hostNew', 'plus', 'primary'),
      ),
    )
  const header = head(
    h.title,
    (h.connected
      ? B('断开', 'disconnect', 'unplug')
      : B('连接', 'connect', 'plug', 'primary', 'aria-label="连接 ' + e(h.title) + '"')) +
      B('SFTP', 'sftp', 'folder-open') +
      B('编辑', 'hostEdit', 'pencil') +
      I('ellipsis', '更多操作', 'hostMore'),
    h.user + '@' + h.address + ':' + h.port + '　·　' + (h.connected ? '模拟会话已连接' : '未连接'),
  )
  if (h.connected && u.view !== 'overview') {
    const tabs = segment(
      { terminal: '终端', files: '文件', monitor: '监控', overview: '主机概况' },
      u.view || 'terminal',
      'hostTab',
      true,
    )
    const panel =
      u.view === 'files'
        ? sectionBlock(
            '演示文件 · /public',
            join(['路线图校样.pdf', '采访稿.md', '说明.txt'], (n, i) =>
              setting(n, '模拟目录', B('模拟传输', 'transfer:' + i, 'download', 'compact')),
            ),
            B('传输中心', 'transfers'),
          )
        : u.view === 'monitor'
          ? sectionBlock(
              '资源示例',
              setting('CPU', '模拟数据', '12%') + setting('内存', '模拟数据', '2.1 / 8 GB'),
            )
          : terminal(h.session)
    return layout(side, header + tabs + panel)
  }
  return layout(
    side,
    header +
      `<div class="two"><section class="panel stack"><h3>连接信息</h3>${facts([
        ['地址', h.address],
        ['端口', h.port],
        ['用户名', h.user],
        ['认证', '模拟身份'],
        ['分组', h.group],
        ['状态', h.trusted ? '已确认' : '未确认'],
      ])}</section>
 <section class="panel stack"><div class="bar"><h3>路由</h3>${B('编辑路由', 'sshSettings:routes', '', 'mini ghost')}</div>${row('本机', '演示起点', 'sshSettings:device', 'monitor')}${svg('arrow-down')}${row(h.title, h.address, 'hostEdit', 'server')}</section></div>` +
      sectionBlock(
        '隧道规则',
        join(h.rules, (r, i) => setting(r, '仅保留名称', I('trash-2', '移除规则', 'removeRule:' + i))) ||
          '<p class="setting sub">尚未保存转发规则</p>',
        B('新建规则', 'newRule', 'plus', 'compact'),
      ) +
      sectionBlock(
        '最近会话',
        join(h.logs, (x) => setting(x, '', '')) || '<p class="setting sub">还没有记录。</p>',
        B('传输中心', 'transfers', 'arrow-right-left', 'compact ghost'),
      ),
  )
}
actions.selectHost = (id) => {
  Object.assign(view, { host: id, setting: '', view: 'overview' })
  draw()
}
actions.hostTab = (k) => {
  view.view = k
  draw()
}
actions.sshSettings = (k) => {
  view.setting = k
  draw()
}
actions.hostOverview = () => {
  view.setting = ''
  view.view = 'overview'
  draw()
}
actions.sshConfigNew = (k) =>
  promptText(
    '新增 · ' + sshSections[k],
    '演示名称',
    '',
    (n) => {
      ;(d.sshConfig[k] ??= []).push(n)
    },
    '添加',
  )
actions.configRemove = (k, el, i) => {
  d.sshConfig[k].splice(+i, 1)
  draw()
}
actions.hostMore = (_, el) =>
  menu(
    el,
    M('编辑', 'hostEdit', 'pencil') +
      M('命令', 'sshPalette', 'command') +
      M('传输中心', 'transfers', 'arrow-right-left') +
      M('删除主机', 'removeHost', 'trash-2', '', 'danger'),
  )
actions.removeHost = () =>
  confirmAction(
    '删除「' + machine().title + '」？',
    '这将移除模拟主机和会话。',
    '删除',
    () => {
      remove(d.hosts, machine().id)
      draw()
    },
    true,
  )
function editHost(mode = 'new') {
  const item =
    mode === 'edit'
      ? machine()
      : {
          id: uid(),
          title: '',
          user: 'demo',
          address: '',
          port: '22',
          group: '未分组',
          trusted: false,
          connected: false,
          rules: [],
          logs: [],
        }
  editor(
    mode === 'edit' ? '编辑主机' : mode === 'quick' ? '快速连接' : '新建主机',
    callout('仅模拟地址和会话。请使用虚构主机，不要输入真实密码。') +
      field('主机名称', 'title', item.title, 'text', 'required autofocus') +
      field('地址', 'address', item.address, 'text', 'required placeholder="demo.example.test"') +
      `<div class="formgrid">${field('端口', 'port', item.port, 'number', 'required min="1" max="65535"')}${field('用户名', 'user', item.user, 'text', 'required')}</div>` +
      field('分组', 'group', item.group),
    (v) => {
      if (item.address !== v.address || item.port !== v.port) {
        item.trusted = false
        item.connected = false
      }
      Object.assign(item, v)
      if (mode !== 'edit') d.hosts.push(item)
      return () => {
        actions.selectHost(item.id)
        if (mode === 'quick') actions.connect()
      }
    },
    mode === 'quick' ? '继续' : '保存',
  )
}
actions.hostNew = () => editHost()
actions.hostEdit = () => editHost('edit')
actions.quickHost = () => editHost('quick')
actions.connect = (type = 'terminal') => {
  const h = machine()
  if (!h) return actions.hostNew()
  const start = () => {
    if (offline) {
      toast('连接中断，请先恢复模拟连接')
      return
    }
    h.trusted = true
    h.connected = true
    h.session ??= makeSession(h.title, 'SSH')
    h.logs.unshift(nowKey() + ' · ' + h.title + ' · 模拟连接')
    view.view = type === 'files' ? 'files' : 'terminal'
    draw({ focus: 'term' })
  }
  if (h.trusted) {
    start()
    return
  }
  const dlg = modal(
    '首次连接确认',
    `<div class="stack"><p>请核对演示主机的身份。</p>${facts([
      ['主机', h.title],
      ['目标', h.user + '@' + h.address + ':' + h.port],
      ['示例指纹', 'DEMO · A2 11 C4 97 E0 32 4B 76'],
    ])}${callout('信任只保留在当前页面，不建立真实连接。', 'warn')}</div>`,
    B('取消', 'close', '', '', 'autofocus') + B('信任并连接', 'trust', '', 'primary'),
  )
  actions.trust = () => {
    closeDialog(dlg)
    start()
  }
}
actions.sftp = () => {
  if (machine().connected) actions.hostTab('files')
  else actions.connect('files')
}
actions.disconnect = () => {
  const h = machine()
  h.connected = false
  h.logs.unshift(nowKey() + ' · 已断开')
  h.session = null
  view.view = 'overview'
  draw()
}
actions.newRule = () =>
  promptText(
    '新建规则',
    '演示规则名称',
    '',
    (n) => {
      machine().rules.push(n)
    },
    '保存',
    '仅呈现规则清单，不建立实际隧道。',
  )
actions.removeRule = (i) => {
  machine().rules.splice(Number(i), 1)
  draw()
}
actions.sshPalette = () =>
  modal(
    '主机命令',
    navRows(
      [
        ['quickHost', '快速连接', 'zap'],
        ['hostNew', '新建主机', 'server'],
        ['transfers', '传输中心', 'folder'],
        ['newRule', '新建规则', 'plus'],
      ],
      '',
      'hostAction',
    ),
  )
actions.hostAction = (k) => {
  closeDialog()
  trigger(k)
}
actions.transfer = (i) =>
  confirmAction('模拟传输文件？', '来源为资料站演示目录，目标为本页工作区。', '开始', () => {
    d.transfers.unshift({
      name: ['路线图校样.pdf', '采访稿.md', '说明.txt'][i],
      state: offline ? '失败' : '模拟完成',
    })
    actions.transfers()
  })
actions.transfers = () =>
  modal(
    '传输中心',
    join(d.transfers, (x, i) =>
      setting(
        x.name,
        '演示目录 → 本页工作区',
        x.state === '失败' ? B('重试', 'tryTransfer:' + i) : badge(x.state, 'ok'),
      ),
    ) || empty('arrow-right-left', '没有传输任务', '在 SFTP 文件列表中选择模拟传输。'),
    B('关闭', 'close'),
  )
actions.tryTransfer = (i) => {
  if (!offline) d.transfers[i].state = '模拟完成'
  closeDialog()
  actions.transfers()
}

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.ssh = (k) => {
  if (k.startsWith('settings-')) {
    actions.sshSettings(k.slice(9))
    return
  }
  if (!machine()) return actions.hostNew()
  if (k === 'host-more') return actions.hostMore('', anchor('hostMore'))
  if (k === 'trust' || k === 'session') {
    const h = machine()
    if (k === 'trust') h.trusted = false
    if (k === 'session') h.trusted = true
    h.connected = false
    draw()
    actions.connect()
    return
  }
  trigger(
    {
      quick: 'quickHost',
      create: 'hostNew',
      transfer: 'transfers',
      rule: 'newRule',
      edit: 'hostEdit',
      palette: 'sshPalette',
    }[k],
  )
}
