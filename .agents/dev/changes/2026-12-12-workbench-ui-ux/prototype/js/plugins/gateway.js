'use strict'

// 网关目录、端口和本地授权。不会启动网络服务。
const scopes = { cli: 'CLI', server: '服务端', desktop: '桌面宿主' }
const toolsMap = { tools: 'Tools', resources: 'Resources', templates: 'Templates', prompts: 'Prompts' }
function isGranted(k) {
  return enabled(k) && !!d.permissions[k] && d.mcp && !offline
}
pages.gateway = () => {
  const u = U.gateway,
    scope = u.scope || 'cli',
    v = u.view || 'tools'
  const side =
    sideTitle('能力网关') +
    navRows(
      [
        ['tools', '能力目录', 'library'],
        ['sources', '外部服务', 'server'],
        ['preview', '开发者测试台', 'flask-conical'],
      ],
      ['sources', 'preview'].includes(v) ? v : 'tools',
      'gatewayTab',
    ) +
    '<hr>' +
    pick('配置端口', 'port', 'settings')
  const title = head(
    '能力网关',
    B('配置端口', 'port', 'settings-2', 'compact') + B(d.mcp ? '停止服务' : '启动服务', 'mcp', 'power', 'primary'),
  )
  const state = `<div class="panel bar"><div class="module-title">${tile('plug', d.mcp ? 'green' : '')}${label('MCP 本机入口', '127.0.0.1 · ' + d.port)}</div><div class="actions">${badge(d.mcp ? '模拟运行中' : '已关闭', d.mcp ? 'ok' : '')}${B('复制配置', 'copyGateway', 'copy', 'compact')}</div></div>`
  const sourceActions =
    B('添加服务', 'addSource', 'plus', 'compact') + B('导入 JSON', 'sourceImport', 'upload', 'compact')
  const tools = pluginIds
    .map((k) => [
      k,
      k + '.' + ({ tools: 'list', resources: 'records', prompts: 'summary', templates: 'template' }[v] || 'list'),
    ])
    .filter(([k, n]) => has(n + pluginName(k), u.q))
  const directory = `<div class="bar">${segment(toolsMap, v, 'gatewayTab', true)}${segment(scopes, scope, 'gatewayScope')}</div>
 <small>${e(scopes[scope])} · ${tools.filter(([k]) => isGranted(k)).length} 个已授权 / ${tools.length} 个匹配。这里仅模拟访问判断。</small>
 <div class="filterbar">${search('搜索能力或来源', 'search', u.q)}${B('批量授权', 'batchPermit', 'shield-check', 'compact')}${B('导出', 'exportPermissions', 'download', 'compact')}</div>
 <div class="group">${join(tools, ([k, name]) => row(name, pluginName(k), 'toolDetails:' + k, modules[k][1], false, badge(!enabled(k) ? '插件已停用' : !d.permissions[k] ? '未授权' : isGranted(k) ? '可用' : '服务未启动', isGranted(k) ? 'ok' : ''))) || empty('search', '没有匹配项')}</div>`
  const sources = sectionBlock(
    '外部服务',
    join(d.connections, (x, i) =>
      setting(x.name, '未连接 · ' + x.url, I('trash-2', '删除服务', 'delSource:' + i)),
    ) || callout('尚未添加外部服务，本页不会连接网络。'),
    sourceActions,
  )
  const tester = `<form class="panel stack" data-form="checkGate">${sel(
    '能力',
    'plugin',
    pluginIds.map((k) => [k, k + '.list']),
  )}${field('参数（JSON）', 'args', '{}', 'area')}<div class="actions">${submit('检查权限')}${B('模拟读取', 'testRead', 'play')}</div><div id="gateResult" role="status"></div></form>`
  return layout(side, title + state + (v === 'sources' ? sources : v === 'preview' ? tester : directory + sources))
}
actions.gatewayTab = (k) => {
  view.view = k
  view.q = ''
  draw()
}
actions.gatewayScope = (k) => {
  view.scope = k
  draw()
}
actions.port = () =>
  editor(
    '配置本机端口',
    field(
      '端口',
      'port',
      d.port,
      'number',
      'required min="1" max="65535" step="1"',
      '取值范围 1–65535。只修改本页展示的值。',
    ),
    (v) => {
      d.port = +v.port
    },
  )
actions.mcp = () =>
  confirmAction(
    d.mcp ? '停止服务？' : '模拟启动服务？',
    '更改本页网关状态，不会打开电脑上的端口。',
    d.mcp ? '停止服务' : '模拟启动',
    () => {
      d.mcp = !d.mcp
      draw()
    },
  )
actions.copyGateway = () => copy(JSON.stringify({ mode: 'demo', port: d.port }, null, 2))
actions.addSource = () =>
  editor(
    '添加服务',
    field('服务名称', 'name', '', 'text', 'required') +
      field('演示地址', 'url', 'https://service.example.test/', 'url', 'required') +
      callout('仅登记名称和地址，不能连接外部服务。'),
    (v) => {
      d.connections.push(v)
    },
    '添加',
  )
actions.sourceImport = () =>
  editor(
    '导入 JSON',
    field('配置', 'json', '{"name":"演示服务","url":"https://service.example.test/"}', 'area', 'required'),
    (v, f) => {
      try {
        const x = JSON.parse(v.json)
        if (!x || typeof x.name !== 'string' || typeof x.url !== 'string' || !x.name.trim()) throw Error()
        d.connections.push({ name: x.name, url: x.url })
      } catch {
        return error(f, '请输入含 name 和 url 两个文本字段的对象。', 'json')
      }
    },
    '导入',
  )
actions.delSource = (i) =>
  confirmAction(
    '删除服务？',
    d.connections[i].name,
    '删除',
    () => {
      d.connections.splice(+i, 1)
      draw()
    },
    true,
  )
actions.toolDetails = (k) => {
  const n = pluginName(k)
  modal(
    n + ' · 能力详情',
    facts([
      ['来源', n],
      ['作用域', scopes[view.scope || 'cli']],
      ['插件状态', enabled(k) ? '启用' : '停用'],
    ]) +
      `<p id="permissionStatus" class="sub" role="status">${d.permissions[k] ? '已授权' : '未授权'}</p>` +
      setting('允许模拟调用', '此处没有真实调用权限。', toggle('permit:' + k, d.permissions[k], '允许模拟调用')),
    B('完成', 'close', '', 'primary'),
  )
}
actions.batchPermit = () =>
  editor(
    '批量授权',
    join(pluginIds, (k) => check(pluginName(k), k, d.permissions[k])),
    (v) => {
      d.permissions = Object.fromEntries(pluginIds.map((k) => [k, !!v[k]]))
    },
    '应用',
  )
actions.exportPermissions = () => saveFile('演示访问配置.json', JSON.stringify(d.permissions, null, 2))
submits.checkGate = (v, f) => {
  $('#gateResult').replaceChildren()
  try {
    JSON.parse(v.args)
  } catch {
    return error(f, '参数不是有效的 JSON。', 'args')
  }
  $('#gateResult').innerHTML = callout(
    isGranted(v.plugin) ? '模拟检查通过，可读取示例。' : '当前不可用，请检查插件、服务和授权状态。',
  )
}
actions.testRead = (_, el) => {
  submits.checkGate(formData(el.form), el.form)
  if (isGranted(el.form.elements.plugin.value) && !$('[aria-invalid]', el.form))
    $('#gateResult').innerHTML = callout('模拟读取 · ' + pluginName(el.form.elements.plugin.value) + ' · 1 条示例')
}

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.gateway = (k) => {
  if (scopes[k]) view.scope = k
  if (toolsMap[k]) view.view = k
  draw()
  trigger({ config: 'port', source: 'addSource', import: 'sourceImport' }[k])
}
