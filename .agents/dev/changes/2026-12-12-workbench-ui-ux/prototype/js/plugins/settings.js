'use strict'

// 外观与功能偏好，只在当前演示页中生效。
const settingsNav = [
  ['appearance', '外观', 'palette'],
  ['vault', '当前资料库', 'folder'],
  ['editor', '编辑器', 'notebook-pen'],
  ['date-time', '日期与时间', 'clock'],
  ['shortcuts', '快捷键', 'keyboard'],
  ['host-access', '网页与远程访问', 'globe'],
  ['data', '数据与存储', 'database'],
  ['about', '关于', 'info'],
  ['safe', '保险箱', 'lock'],
  ['versioning', '版本与同步', 'history'],
  ['ssh', 'SSH 设置', 'server'],
  ['homecli', '智能体', 'terminal'],
  ['automations', '自动化', 'workflow'],
]
function rangeSetting(name, key, min, max, val) {
  return `<div class="flex"><input type="range" aria-label="${name}" min="${min}" max="${max}" value="${val}" data-live="prefRange:${key}" data-change="prefRange:${key}"><span class="num">${val}px</span></div>`
}
function appearance() {
  const palettes = {
    claude: ['#fcfcfa', '#efede8', '#282725', '#b65d40'],
    apple: ['#f7f9fb', '#e7ecf3', '#2a303a', '#0860cd'],
    notion: ['#fff', '#f2f1ef', '#282522', '#7453b2'],
    vercel: ['#161616', '#282828', '#fff', '#eee'],
  }
  const previews = join(Object.entries(themes), ([k, name]) => {
    const [bg, rail, fg, ink] = palettes[k]
    return `<button type="button" class="theme-card ${active(pref.theme === k)}" data-a="theme:${k}" ${press(pref.theme === k)} style="--sample-bg:${bg};--sample-rail:${rail};--sample-fg:${fg};--sample-primary:${ink}">
   <span class="sample"><span><i></i><i></i><i></i></span><span><i></i><i></i><i></i><b></b></span></span><span class="between" style="width:100%">${name}${pref.theme === k ? svg('check') : ''}</span>
  </button>`
  })
  return (
    sectionBlock(
      '颜色模式',
      setting(
        '外观模式',
        '面板、菜单与编辑区域同步切换。',
        segment(modes, pref.mode, 'mode', false, '颜色模式'),
      ),
    ) +
    `<section class="stack"><h2>使用主题</h2><div class="four">${previews}</div></section>` +
    sectionBlock(
      '字体与密度',
      setting(
        '界面密度',
        '调整控件与列表的点击范围。',
        segment(densities, pref.density, 'density', false, '界面密度'),
      ) +
        setting('界面字号', '从 12 到 18 px。', rangeSetting('界面字号', 'font', 12, 18, pref.font)) +
        setting(
          '动效',
          '系统要求减少动效时，始终减少。',
          segment({ system: '跟随系统', full: '标准', reduce: '减少' }, pref.motion, 'motion', false, '动效'),
        ) +
        setting(
          '导航栏宽度',
          '模块二级导航的默认宽度。',
          rangeSetting('导航栏宽度', 'nav', 176, 320, pref.nav),
        ),
    ) +
    `<div class="actions">${B('恢复默认外观', 'resetLook', 'rotate-ccw', 'compact')}${B('查看工作台', 'home', 'arrow-up-right', 'compact ghost')}</div>`
  )
}
const settingToggle = (name, desc, k, def = false) =>
  setting(name, desc, toggle('setting:' + k, d.prefs[k] ?? def, name))
const settingsContent = {
  appearance,
  vault: () =>
    sectionBlock(
      '正在使用',
      setting(d.name, '当前页面中的演示资料库', B('切换资料库', 'switch')) +
        setting('欢迎卡片', '工作台顶部的资料库提示。', toggle('welcome', d.welcome, '欢迎卡片')) +
        setting('空白资料库', '建立一份独立的空白样例。', B('新建', 'newVault')),
    ),
  editor: () =>
    sectionBlock(
      '正文设置',
      setting(
        '编辑字号',
        '笔记编辑和阅读区。',
        rangeSetting('编辑字号', 'editorSize', 13, 23, d.prefs.editorSize || 16),
      ) +
        settingToggle('自动保存', '退出当前笔记时将修改保存到演示内存。', 'autosave') +
        setting(
          '默认编辑模式',
          '打开文档时应用。',
          `<select aria-label="默认编辑模式" data-change="setting:editMode">${opts({ edit: '编辑', read: '阅读', source: '源码' }, d.prefs.editMode)}</select>`,
        ),
    ),
  'date-time': () =>
    sectionBlock(
      '当前时区',
      setting(
        '显示时区',
        '用于本页的时间示例。',
        `<select aria-label="显示时区" data-change="setting:tz">${opts(['Asia/Taipei', 'Asia/Shanghai', 'UTC'], d.prefs.tz)}</select>`,
      ) +
        setting(
          '当地时间',
          '',
          new Date().toLocaleTimeString('zh-CN', { timeZone: d.prefs.tz || 'Asia/Taipei' }),
        ) +
        setting('演示基准日', '任务日期和账本按固定样例展示。', today),
    ),
  shortcuts: () =>
    sectionBlock(
      '操作快捷键',
      join(
        [
          ['命令面板', 'Ctrl + K'],
          ['快速捕获', 'Ctrl + Shift + N'],
          ['保存笔记', 'Ctrl + S'],
          ['操作反馈', 'F8'],
          ['关闭当前层', 'Esc'],
          ['打开场景', 'Ctrl + Alt + 0'],
          ['测量控件', 'Ctrl + Alt + 9'],
        ],
        ([name, key]) => setting(name, '', '<kbd>' + key + '</kbd>'),
      ),
    ),
  'host-access': () =>
    sectionBlock(
      '网页访问',
      settingToggle('允许演示访问', '仅切换模拟状态，不启动服务。', 'webAccess', true) +
        setting(
          '网页工作台',
          '同一页保留相同的任务与笔记。',
          B('预览', 'scene:web', '', '', dis(d.prefs.webAccess === false)),
        ) +
        setting(
          '手机视口',
          '390 × 844 上限。',
          B('预览', 'scene:phone-390', '', '', dis(d.prefs.webAccess === false)),
        ),
    ),
  data: () =>
    sectionBlock(
      '临时数据',
      setting('当前模拟资料', d.tasks.length + ' 项任务 · ' + d.notes.length + ' 篇笔记', '仅本页') +
        setting('工作台布局', '下载当前模拟布局的 JSON。', B('备份布局', 'boardExport', 'download')) +
        setting('重置原型', '恢复初始资料及外观。', B('重置模拟数据', 'reset', '', 'danger')),
    ),
  about: () =>
    `<div class="panel stack"><div class="flex gap">${logo(32)}<h2>huhu · P4</h2></div><p>工作台与全模块交互原型</p>${facts(
      [
        ['资料', '山海工作室 · 虚构样例'],
        ['代码基线', '4b3e1ad5c'],
        ['运行方式', '独立 HTML · 文件内运行'],
        ['设计状态', '待评审'],
      ],
    )}${B('查看场景', 'guide', 'layers')}</div>`,
  safe: () =>
    sectionBlock(
      '保险箱',
      setting('当前状态', d.safe.locked ? '已锁定' : '已解锁', B('打开保险箱', 'nav:safe')) +
        setting(
          '锁定设置',
          d.safe.autoLockMinutes + ' 分钟无操作自动锁定',
          B('管理', 'svSettings', '', '', dis(d.safe.locked)),
        ) +
        setting('修改主密码', '解锁后可用。', B('修改', 'changePass', '', '', dis(d.safe.locked))),
    ),
  versioning: () =>
    sectionBlock(
      '版本与同步',
      setting('文件历史', d.versions.length + ' 条模拟快照', B('查看历史', 'scene:versioning')) +
        setting('同步目标', d.sync.name || '未配置', B('配置', 'syncConfig')),
    ),
  ssh: () =>
    sectionBlock(
      '远程连接',
      join(Object.entries(sshSections), ([k, n]) =>
        setting(n, '', B('管理', 'openSshSettings:' + k, 'arrow-up-right', 'compact')),
      ),
    ),
  homecli: () =>
    sectionBlock(
      '智能体',
      setting('运行环境', '未连接本机或任何远程模型。', B('工作空间', 'nav:homecli')) +
        setting(
          '默认智能体',
          '新建会话优先使用此程序。',
          '<select aria-label="默认智能体" data-change="hcDefault">' +
            opts(hc.providers, hc.desk().defaultAgent || 'codex') +
            '</select>',
        ) +
        setting('机器', '当前有 ' + hc.desk().machines.length + ' 台模拟机器。', B('机器管理', 'machines')),
    ),
  automations: () =>
    sectionBlock(
      '调度',
      setting('自动运行', d.paused ? '已暂停' : '按模拟计划运行', B(d.paused ? '恢复' : '暂停', 'jobPause')) +
        setting('计划', d.jobs.length + ' 条', B('打开计划目录', 'nav:automations')),
    ),
}
changes.hcDefault = (el) => {
  hc.desk().defaultAgent = el.value
}
pages.settings = () => {
  const u = U.settings,
    v = u.view || 'appearance'
  const side =
    sideTitle('设置') +
    search('查找设置', 'search', u.q) +
    navRows(
      settingsNav.filter(([, n]) => has(n, u.q)),
      v,
      'settingPage',
    )
  return layout(
    side,
    head(settingsNav.find((x) => x[0] === v)[1]) + settingsContent[v](),
    'readable setting-gap',
  )
}
actions.settingPage = (k) => {
  view.view = k
  draw({ fresh: true })
}
actions.openSshSettings = (k) => nav('ssh', (u) => (u.setting = k))
for (const id of ['theme', 'density', 'mode', 'motion'])
  actions[id] = (k) => {
    pref[id] = k
    draw()
  }
actions.resetLook = () => {
  pref = defaults()
  S.widths = {}
  draw()
}
changes.setting = (el, k) => {
  d.prefs[k] = el.type === 'checkbox' ? el.checked : el.value
  draw()
}
changes.welcome = (el) => {
  d.welcome = el.checked
  draw()
}
inputs.prefRange = (el, k) => {
  if (k === 'editorSize') d.prefs[k] = +el.value
  else pref[k] = +el.value
  el.nextElementSibling.textContent = el.value + 'px'
  setLook()
  if (k === 'nav') {
    S.widths = {}
    $('.side').style.setProperty('--aside', pref.nav + 'px')
  }
}
changes.prefRange = (el, k) => {
  inputs.prefRange(el, k)
  draw()
}

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.settings = (k) => actions.settingPage(k)
