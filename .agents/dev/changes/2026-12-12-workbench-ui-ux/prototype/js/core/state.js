'use strict'

// 操作只影响当前文档的内存。模拟资料在切换模块时共享，刷新可重置。
const modules = {
  home: ['工作台', 'layout-dashboard'],
  notes: ['知识库', 'notebook-pen'],
  tasks: ['任务', 'list-todo'],
  inbox: ['收件箱', 'inbox'],
  ledger: ['账本', 'wallet'],
  mail: ['邮件', 'mail'],
  homecli: ['HomeCLI', 'square-terminal'],
  ssh: ['远程连接', 'server'],
  automations: ['自动化', 'workflow'],
  plugins: ['插件中心', 'blocks'],
  gateway: ['能力网关', 'plug'],
  safe: ['保险箱', 'shield-check'],
  versioning: ['版本历史', 'history'],
  health: ['健康中心', 'activity'],
  settings: ['设置', 'settings'],
}
const pluginIds = [
  'notes',
  'tasks',
  'inbox',
  'ledger',
  'mail',
  'homecli',
  'ssh',
  'automations',
  'safe',
  'versioning',
]
const themes = { claude: 'Claude', apple: 'Apple', notion: 'Notion', vercel: 'Vercel' }
const modes = { system: '跟随系统', light: '浅色', dark: '深色' }
const densities = { default: '默认', compact: '紧凑', touch: '触摸' }
const defaults = () => ({
  theme: 'claude',
  mode: 'light',
  density: 'default',
  font: 14,
  nav: 220,
  motion: 'system',
})
const nowKey = () =>
  new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
const today = '2026-12-12'
const dateAt = (offset = 0) => new Date(Date.UTC(2026, 11, 12 + offset)).toISOString().slice(0, 10)
const dayLabel = (x) =>
  x === today
    ? '今天'
    : x === dateAt(1)
      ? '明天'
      : x === dateAt(-1)
        ? '昨天'
        : x
          ? x.slice(5).replace('-', '月') + '日'
          : '无日期'
let seq = 1000
const uid = () => String(++seq)
const clone = (x) => structuredClone(x)
const emptyClock = () => ({ left: 1500, end: 0, count: 0, total: 1500 })
const defaultBoard = () => [
  { id: 'm', type: 'metrics', title: '概览', w: 6, h: 1 },
  { id: 't', type: 'tasks', title: '我的任务', w: 3, h: 3 },
  { id: 'n', type: 'notes', title: '最近笔记', w: 3, h: 3 },
  { id: 'f', type: 'focus', title: '一段专注时间', w: 3, h: 2, minutes: 25 },
  { id: 'h', type: 'habits', title: '今日习惯', w: 3, h: 2 },
]
function taskData(title, folder = '未分类', date = today, body = '', extra = {}) {
  return { id: uid(), title, folder, date, body, tag: '', type: '手动', done: false, comments: [], ...extra }
}
function noteData(title, body = '', folder = '项目', extra = {}) {
  return { id: uid(), title, body, folder, date: today, tag: '步道', kind: 'md', comments: [], ...extra }
}
function captureData(title, body = '', from = '快速捕获') {
  return { id: uid(), title, body, from, state: 'pending', date: today + ' · ' + nowKey() }
}
function makeBook(name = '工作室收支', sample = false) {
  return {
    id: uid(),
    name,
    currency: 'CNY',
    journal: '',
    order: ['trend', 'accounts', 'records', 'budgets', 'recurring', 'loan'],
    accounts: [{ id: uid(), name: '日常账户', balance: 0 }],
    categories: ['印刷', '交通', '采购', '工作收入', '餐饮', '其他'],
    budgets: [],
    recurring: [],
    entries: sample
      ? [
          ['海报校样', -18500, 0, '印刷'],
          ['地铁', -650, -1, '交通'],
          ['走访交通', -12600, -2, '交通'],
          ['摄影服务', 428000, -3, '工作收入'],
          ['资料印刷', -8640, -4, '印刷'],
          ['底片冲洗', -9000, -5, '采购'],
          ['十一月摄影服务', 410000, -25, '工作收入'],
          ['打印', -4800, -34, '印刷'],
          ['底片', -13800, -60, '采购'],
        ].map(([title, cents, n, category]) => ({
          id: uid(),
          title,
          cents,
          date: dateAt(n),
          category,
          account: '日常账户',
          body: '',
        }))
      : [],
  }
}

// 档案记录的标识与对应 index.md 相同。正文只在笔记集合保存一次。
function archiveData(notes, type, title, body, values = {}) {
  const index = noteData('index', body, 'Archives/' + type.title + '/' + title, { tag: '档案', index: true })
  index.archive = index.id
  notes.push(index)
  return { id: index.id, type: type.id, title, values, files: [] }
}

function makeData(name = '山海工作室', empty = false) {
  const tasks = [
    ['补充北入口到旧码头沿途的无障碍设施位置与夜间照明记录', '步道调研', -1, '走访'],
    ['把采访录音整理成文字稿', '手册编排', 0, '编辑'],
    ['确认周末沿海步道的集合点', '步道调研', 0, '走访'],
    ['校对第二版路线图', '手册编排', 1, '校对'],
    ['取回冲洗好的照片', '日常', 2, '日常'],
    ['读完《看不见的城市》', '读书与写作', 5, '阅读'],
    ['整理上周的收据', '未分类', 6, '财务'],
    ['整理照片和底片编号', '步道调研', 8, '影像'],
    ['寄出工作坊邀请函', '山海计划', -2, '日常'],
  ].map(([title, folder, days, tag], i) =>
    taskData(
      title,
      folder,
      dateAt(days),
      i === 0 ? '沿无障碍坡道步行一次，标出可供休息的位置。记得带上照度计。' : '',
      { tag, done: i === 8 },
    ),
  )
  tasks[3].dep = tasks[1].id
  const notes = [
    [
      '本周回顾',
      '码头的标志已经换好。下周先确认改线时间，再把最新的分段图发给同事。\n\n## 待跟进\n- 补充北入口的导向照片\n- 和林可核对第二版图例\n- 更新走访路线',
      '工作日志',
      { tag: '日记' },
    ],
    [
      '沿海步道调研',
      '从车站到海边，第一次来的人会在哪里停下脚步？\n\n## 走访路线\n沿着旧铁道走到观景台。留意光线变化、路口的指引和视线被遮挡的地方。\n\n## 下次走访\n- 北入口的坡道\n- 旧码头照明\n- 海风与行人的动线',
      '项目',
      { star: true },
    ],
    [
      '地图符号与印刷规格',
      'A3 横版，四周出血 3 mm。核对图例的最小字号和颜色。\n\n## 导出\n印刷文件使用 CMYK 格式。',
      '参考资料',
      { tag: '印刷' },
    ],
    [
      '海岸线观察手册 · 第二版校样及逐页勘误记录',
      '第 12 页地名统一使用「渔人码头」。第 19 页调整图片注释。',
      '参考资料',
      {},
    ],
    [
      '旅行书单',
      '沿着地图，去读一座城。\n\n## 在路上\n- 《看不见的城市》 · 伊塔洛·卡尔维诺\n- 《行走的哲学》 · 弗雷德里克·格鲁\n- 《悠游度过一天》 · 亨利·梭罗\n\n## 随手记\n把途中遇见的地名，贴回自己的地图。',
      '读书与写作',
      { star: true, tag: '阅读' },
    ],
    ['十一月工作小结', '上次的采访已经整理完毕。', '工作日志', { tag: '日记' }],
    ['采访提纲', '第一眼最先看到的标志在哪里？', '项目', {}],
    ['港口旧照片', '对照现在的海岸线。', '项目', { tag: '影像' }],
    ['展架尺寸', '常规宽度 60 厘米。', '参考资料', {}],
    [
      '点位',
      '{\n  "name": "旧码头",\n  "order": 2,\n  "distance": "1.6 km"\n}',
      '参考资料',
      { kind: 'json', tag: '数据' },
    ],
    [
      '路线图校样',
      '沿海步道路线图\n北入口 · 灯塔 · 旧码头\n全程 1.6 公里。请留意潮汐。',
      '参考资料',
      { kind: 'pdf', tag: '校对' },
    ],
  ].map((parts) => noteData(...parts))
  const inbox = [
    ['周五之前确认展架尺寸', '请林可确认展架净宽，给左右各留 5 cm。', '快速捕获'],
    ['旧码头口述历史', '整理采访录音，保留原始音频文件。', '剪贴板'],
    ['联系周末工作坊的志愿者', '还有两人没有确认出席。', '邮件'],
    ['借一支录音笔', '下周三之前归还。', '快速捕获'],
    ['拍一张北入口的夜景', '等亮灯以后再去。', '手机'],
    ['把集合地点写进通知', '周末集合点在旧车站。', '手机'],
    ['上次展览的入场券', '收在透明袋里。', '手机'],
  ].map((v, i) => ({
    ...captureData(...v),
    date: '12/' + (12 - Math.floor(i / 2)) + ' · ' + (16 - i) + ':20',
    state: i === 5 ? 'done' : i === 6 ? 'archived' : 'pending',
  }))
  const jobs = ['通用提醒', '工作室日报', '扫描可派遣的 Agent 任务', '整理过期记录'].map((title, i) => ({
    id: uid(),
    title,
    enabled: i < 3,
    schedule: ['每天 09:00', '工作日 18:00', '每 15 分钟', '每周一 08:00'][i],
    kind: i === 2 ? '任务扫描' : '桌面提醒',
    body: '记得确认今天的工作安排。',
    built: i === 2,
  }))
  const mail = [
    [
      '林可',
      'ke',
      '周五的校对安排',
      '你好，\n\n周五上午十点在工作室碰面，一起核对北入口的标志和旧码头的说明。蓝色批注需要再确认一次。\n\n林可',
      false,
    ],
    ['林可', 'ke', '地图第二版校样', '这是根据上次走访修改的版本。修改意见可以直接写在图上。', true],
    ['方宁', 'fang', '周末工作坊 · 场地确认', '展架已经送到。请带上打印好的路线图。', true],
    ['青禾', 'qing', '北入口的导览照片', '今天傍晚拍了几张逆光的照片，供版式校对参考。', false],
  ].map(([contact, key, title, body, unread], i) => ({
    id: uid(),
    contact,
    from: key + '@example.test',
    title,
    body,
    unread,
    time: ['16:40', '10:28', '昨天', '12/10'][i],
    attachment: i === 1 ? '路线图校样.pdf' : '',
  }))
  const host = {
    id: uid(),
    title: '工作室 · 资料站',
    address: 'studio.example.test',
    user: 'demo',
    port: '22',
    group: '未分组',
    trusted: false,
    rules: [],
    logs: [],
    connected: false,
  }
  const contacts = { id: uid(), title: '通讯录', fields: [
    { id: 'mail', label: '电子邮箱', kind: 'text' }, { id: 'role', label: '负责事项', kind: 'text' },
    { id: 'date', label: '下次见面', kind: 'date' },
  ] }
  const archives = []
  if (!empty) {
    const contact = archiveData(notes, contacts, '张三', '印刷校对，周五在工作室碰面。\n请带上第二版地图。', {
      mail: 'zhang@example.test', role: '印刷与校对', date: '2026-12-18',
    })
    const other = archiveData(notes, contacts, '林可', '路线图设计。', { mail: 'ke@example.test', role: '设计' })
    archives.push(contact, other)
    const folder = notes.find((x) => x.id === contact.id).folder
    notes.push(noteData('校对纪要', '对齐图例和入口标注。', folder, { archive: contact.id, parent: '', tag: '校对' }))
    const proofs = { id: uid(), name: '校样', kind: 'folder', parent: '' }
    contact.files.push(proofs,
      { id: uid(), parent: '', kind: 'text', name: '送印清单.txt', body: '第二版地图\n入口折页' },
      { id: uid(), parent: proofs.id, kind: 'attachment', name: '尺寸.csv',
        blob: new File(['项目,宽度\n展架,60cm'], '尺寸.csv', { type: 'text/csv' }) })
  }
  const alerts = [
    ['地图第二版校样', '林可发来了一封新邮件', 'mail'],
    ['工作室日报', '自动化计划将在 18:00 触发', 'automations'],
    ['已保留资料库快照', '查看版本变化', 'versioning'],
  ].map(([title, body, dest], i) => ({ id: uid(), title, body, dest, read: i === 2 }))
  return {
    name,
    empty,
    welcome: true,
    board: defaultBoard(),
    clocks: {},
    habits: empty
      ? []
      : ['散步半小时', '读书二十页', '写一则观察笔记'].map((title, i) => ({ id: uid(), title, done: i === 0 })),
    tasks: empty ? [] : tasks,
    folders: ['未分类', '山海计划', '步道调研', '手册编排', '日常', '读书与写作'],
    notes: empty ? [] : notes,
    dirs: ['项目', '工作日志', '参考资料', '读书与写作'],
    archiveTypes: [contacts],
    archives,
    inbox: empty ? [] : inbox,
    books: [makeBook('工作室收支', !empty)],
    mail: empty ? [] : mail,
    addresses: empty ? [] : ['studio@example.test'],
    drafts: [],
    outbox: [],
    desk: null,
    hosts: empty ? [] : [host,
      { ...host, id: uid(), title: '工作室 · 预览站', address: 'preview.example.test', logs: [], rules: [] },
    ],
    transfers: [],
    sshConfig: {},
    jobs: empty ? [] : jobs,
    runs: [],
    paused: false,
    disabled: [],
    permissions: {},
    pinned: [],
    connections: [],
    port: 3840,
    mcp: false,
    safe: {
      password: '',
      locked: true,
      rows: [],
      tags: [],
      logs: [],
      tries: 0,
      lockOnLeave: false,
      autoLockMinutes: 5,
    },
    versions: [],
    git: [],
    staged: [],
    branch: 'main',
    alerts: empty ? [] : alerts,
    events: empty ? [] : ['打开山海工作室', '索引已更新', '载入插件配置'],
    prefs: {},
    quick: '',
    editor: {},
    sync: {},
    graph: {},
    tags: [],
  }
}
// 共用的页面和动作表。各模块直接登记渲染器、事件与场景，启动后按当前选择调用。
const pages = {},
  actions = {},
  inputs = {},
  changes = {},
  submits = {},
  sceneHooks = {},
  beforeLeave = {}
const store = new Map()
let d,
  S,
  U,
  view,
  section,
  hostType = 'desktop',
  pref,
  deviceW,
  deviceH,
  offline = false,
  compare = false,
  measuring = false
function visitVault(data) {
  d = data
  store.set(d.name, d)
  S = {
    tabs: ['home'],
    pin: [],
    collapsed: {},
    widths: {},
    focus: false,
    fold: false,
    multi: false,
    wrap: false,
    clock: 0,
    rail: true,
  }
  U = Object.fromEntries(Object.keys(modules).map((k) => [k, { q: '', view: '', id: '', selected: [] }]))
  section = 'home'
  view = U.home
}
function resetAll() {
  store.clear()
  seq = 1000
  pref = defaults()
  compare = false
  measuring = false
  offline = false
  hostType = 'desktop'
  deviceW = 0
  deviceH = 0
  visitVault(makeData())
}
resetAll()
