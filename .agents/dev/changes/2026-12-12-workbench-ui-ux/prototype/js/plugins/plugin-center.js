'use strict'

// 插件与能力目录。切换仅影响当前模拟资料库的导航和页面。
const capabilityNames = {
  notes: '检索笔记与资料库文档',
  tasks: '创建、安排与跟进个人任务',
  inbox: '快速收集，转为关联记录',
  ledger: '记录账目、预算与报表',
  mail: '阅读会话与处理草稿',
  homecli: '管理工作区和终端会话',
  ssh: '管理模拟远程资料站',
  automations: '按计划整理工作和提醒',
  safe: '管理虚构凭据与访问记录',
  versioning: '查看快照与文件变化',
}
const pluginTabs = { installed: '已安装', discover: '发现插件', runtime: '运行时', permissions: '权限与依赖' }
const pluginName = (k) => modules[k][0]
function pluginDetails(k) {
  const [title, g] = modules[k]
  return detailPanel(
    '插件详情',
    `<div class="module-title">${tile(g, 'hot')}<div><h1>${title}</h1><small>huhu / ${k}</small></div></div>
 <p>${capabilityNames[k]}</p>${facts([
   ['来源', '内置插件'],
   ['目标状态', enabled(k) ? '已启用' : '已停用'],
   ['当前状态', !enabled(k) ? '未运行' : offline ? '等待连接' : '演示可用'],
   ['生效范围', d.name],
 ])}
 <div class="actions">${B(enabled(k) ? '停用插件' : '启用插件', 'pluginToggle:' + k, 'power', enabled(k) ? '' : 'primary')}${B('打开', 'nav:' + k, 'arrow-up-right', '', dis(!enabled(k)))}
 ${B(d.pinned.includes(k) ? '取消固定' : '固定', 'pluginPin:' + k, 'pin')}</div>
 ${sectionBlock('权限与依赖', setting('访问演示资料库', '仅当前页面有效。', badge('已允许', 'ok')) + setting('允许通过网关调用', '关闭后公开目录同步更新。', toggle('permit:' + k, d.permissions[k], '网关调用 ' + title)))}
 <small>插件启停及授权均为界面模拟，不影响本机安装。</small>`,
    'pluginClose',
  )
}
pages.plugins = () => {
  const v = view.view || 'installed',
    key = view.id
  const side =
    sideTitle('插件中心') +
    navRows(
      Object.entries(pluginTabs).map(([k, t], i) => [k, t, ['blocks', 'compass', 'cpu', 'shield-check'][i]]),
      v,
      'pluginsTab',
    ) +
    '<hr>' +
    pick('恢复默认配置', 'pluginDefault', 'rotate-ccw')
  const ls = pluginIds
    .filter((k) => has(k + pluginName(k), view.q) && (!view.filter || enabled(k) === (view.filter === 'on')))
    .sort((a, b) => Number(d.pinned.includes(b)) - Number(d.pinned.includes(a)))
  const tools =
    B('刷新', 'pluginRefresh', 'refresh-cw', 'compact') + I('rotate-ccw', '恢复默认配置', 'pluginDefault')
  let body = head('插件中心', tools) + segment(pluginTabs, v, 'pluginsTab', true)
  if (v === 'installed' || v === 'discover')
    body += `<div class="filterbar">${search('搜索插件名称或标识', 'search', view.q)}<select aria-label="启用状态" style="width:auto" data-change="pluginFilter">${opts({ '': '全部状态', on: '已启用', off: '已停用' }, view.filter)}</select></div>`
  if (v === 'installed')
    body += `<div class="group">${join(ls, (k) => `<button class="record ${active(k === key)}" data-a="pluginDetail:${k}">${tile(modules[k][1], d.pinned.includes(k) ? 'hot' : '')}${label(pluginName(k), capabilityNames[k])}${d.pinned.includes(k) ? svg('pin') : ''}${badge(enabled(k) ? '已启用' : '已停用', enabled(k) ? 'ok' : '')}${svg('chevron-right')}</button>`) || empty('search', '没有匹配的插件', '尝试按模块名称筛选。', B('清除筛选', 'clearPlugins'))}</div>`
  if (v === 'discover')
    body += empty(
      'compass',
      '未连接外部目录',
      '离线原型不会下载或安装外部插件。',
      B('查看已安装', 'pluginsTab:installed', '', 'compact'),
    )
  if (v === 'runtime')
    body += sectionBlock(
      '当前运行环境',
      setting('界面预览', '本地 HTML 原型', badge('运行中', 'ok')) +
        setting('本地插件', '模拟启停状态', badge(pluginIds.filter(enabled).length + ' 个启用')) +
        setting('桌面宿主', '此页面不启动外部进程', badge('未连接', 'yellow')),
    )
  if (v === 'permissions')
    body += sectionBlock(
      '网关访问权限',
      join(pluginIds, (k) =>
        setting(
          pluginName(k),
          enabled(k) ? '内置插件 · 演示授权' : '已停用，授权不生效',
          toggle('permit:' + k, d.permissions[k], '允许访问 ' + pluginName(k)),
        ),
      ),
    )
  return dual(side, body, key && v === 'installed' ? pluginDetails(key) : '')
}
actions.pluginsTab = (k) => {
  Object.assign(view, { view: k, id: '', q: '' })
  draw()
}
actions.pluginDetail = (k) => {
  view.id = k
  draw()
}
actions.pluginClose = () => {
  const k = view.id
  view.id = ''
  draw({ focus: 'pluginDetail:' + k })
}
actions.pluginDefault = () =>
  confirmAction('恢复插件默认配置？', '当前资料库的启用状态、固定顺序、授权选择将重置。', '恢复默认', () => {
    d.disabled = []
    d.pinned = []
    d.permissions = {}
    draw()
  })
actions.pluginToggle = (k) =>
  confirmAction(
    (enabled(k) ? '停用' : '启用') + pluginName(k) + '？',
    '此次更改只作用于本页资料库，已保存的模拟记录不会删除。',
    enabled(k) ? '停用' : '启用',
    () => {
      if (enabled(k)) {
        d.disabled.push(k)
        S.tabs = S.tabs.filter((x) => x !== k)
      } else d.disabled = d.disabled.filter((x) => x !== k)
      draw()
    },
  )
actions.pluginPin = (k) => {
  d.pinned = d.pinned.includes(k) ? d.pinned.filter((x) => x !== k) : [...d.pinned, k]
  draw()
}
actions.pluginRefresh = () => {
  draw()
  toast('已刷新 ' + pluginIds.length + ' 个内置插件的状态')
}
changes.pluginFilter = (el) => {
  view.filter = el.value
  draw()
}
actions.clearPlugins = () => {
  view.q = ''
  view.filter = ''
  draw()
}
changes.permit = (el, k) => {
  d.permissions[k] = el.checked
  const label = $('#permissionStatus')
  if (label) label.textContent = el.checked ? '已授权' : '未授权'
  draw()
}

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.plugins = (k) => {
  if (k === 'detail') view.id = 'tasks'
  if (['discover', 'runtime', 'permissions'].includes(k)) view.view = k
  if (k === 'filter' || k === 'empty') view.q = k === 'filter' ? '账本' : '不存在的插件'
  if (k === 'restore') return actions.pluginDefault()
  draw()
}
