'use strict'

// 全局检索、快速捕获、通知与资料库入口。
// 工作台加号引用同一组命令，模块关闭时隐藏对应快捷入口。
const quickCommands = [
  ['快速捕获', 'capture', 'square-pen', 'inbox'],
  ['新建任务', 'taskNew', 'list-todo', 'tasks'],
  ['新建笔记', 'noteNew', 'file-plus', 'notes'],
  ['记一笔', 'entryNew', 'wallet', 'ledger'],
]
const commandEntry = ([name, action, icon, module]) => [name, action, icon, modules[module][0]]
function commandRows() {
  return [
    ...Object.entries(modules)
      .filter(([k]) => enabled(k))
      .map(([k, [n, i]]) => [n, 'nav:' + k, i, '功能']),
    ...quickCommands.slice(0, 3).map(commandEntry),
    ['写信', 'compose', 'send', '邮件'],
    ['自定义工作台', 'scene:home-edit', 'layout-grid', '工作台'],
    commandEntry(quickCommands[3]),
    ['工作台导览', 'tour:0', 'book-open', '帮助'],
    ['场景与原型工具', 'guide', 'layers', 'P7'],
    ...d.notes.map((n) => [n.title, 'noteOpen:' + n.id, 'file-text', '笔记 · ' + n.folder]),
    ...d.tasks.map((t) => [t.title, 'taskOpen:' + t.id, 'circle-check', '任务 · ' + t.folder]),
    ...d.inbox.map((x) => [x.title, 'captureOpen:' + x.id, 'inbox', '收件箱']),
  ]
}
function searchCommands(q = '') {
  const rows = commandRows().filter(([n, a, g, s]) => has(n + ' ' + s, q))
  $('#commandList').innerHTML =
    join(rows, ([n, a, g, s], i) => pick(n, a, g, false, s, 'data-result="' + i + '"')) ||
    empty('search', '未找到命令或内容', '换个关键词试试。')
  highlightResult(0)
}
function highlightResult(i) {
  const items = $$('#commandList button')
  if (!items.length) return
  const current = items[(i + items.length) % items.length]
  items.forEach((el) => el.classList.toggle('on', el === current))
  current.scrollIntoView({ block: 'nearest' })
}
actions.command = () => {
  const dialog = modal(
    '搜索与命令',
    `<div class="stack">${search('搜索功能、任务、笔记和收件', 'command', '', 'autofocus')}<div class="result-list" id="commandList"></div></div>`,
    '<small>↑ ↓ 选择　Enter 打开　Esc 关闭</small>',
    { width: 576 },
  )
  searchCommands()
  dialog.addEventListener('keydown', (ev) => {
    if (ev.isComposing || composing) return
    if (['ArrowUp', 'ArrowDown', 'Enter'].includes(ev.key) && ev.target.matches('input')) {
      ev.preventDefault()
      const el = $('#commandList .on')
      if (ev.key === 'Enter') el?.click()
      else highlightResult(Number(el?.dataset.result || 0) + (ev.key === 'ArrowUp' ? -1 : 1))
    }
  })
  dialog.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-result]')
    if (!b) return
    ev.preventDefault()
    closeDialog(dialog)
    trigger(b.dataset.a, b)
  })
}
inputs.command = (el) => searchCommands(el.value)
function addCapture(text, from = '快速捕获') {
  const [line, ...more] = text.trim().split('\n')
  const x = captureData(line, more.join('\n'), from)
  d.inbox.unshift(x)
  d.events.unshift('已收集 ' + x.title)
  return x
}
actions.capture = () => {
  if (!enabled('inbox')) {
    nav('inbox')
    return
  }
  const dlg = editor(
    '快速捕获',
    field(
      '收集到收件箱',
      'content',
      d.quick,
      'area',
      'autofocus rows="4" required data-live="capture" placeholder="记下想法、链接或待办…"',
      'Enter 收集，Shift + Enter 换行。关闭后保留草稿。',
    ),
    (v, f) => {
      if (offline) return error(f, '模拟连接已中断。关闭后重新连接，再继续收集。')
      const x = addCapture(v.content)
      d.quick = ''
      return () => {
        draw()
        toast('已收集到收件箱', '查看', () => actions.captureOpen(x.id))
      }
    },
    '收集',
    { icon: 'inbox', submitAttrs: dis(!d.quick.trim()) },
  )
  $('textarea', dlg).addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && !composing) {
      ev.preventDefault()
      if (d.quick.trim()) ev.target.form.requestSubmit()
    }
  })
}
inputs.capture = (el) => {
  d.quick = el.value
  $('.submit', el.form).disabled = !el.value.trim()
}
function alertsHtml() {
  return (
    join(d.alerts, (x) =>
      row(
        x.title,
        x.body,
        'alertOpen:' + x.id,
        modules[x.dest][1],
        false,
        x.read ? '<small>已读</small>' : '<span class="dot accent" aria-label="未读"></span>',
      ),
    ) || empty('bell', '没有通知', '新消息会显示在这里。')
  )
}
actions.alerts = () =>
  modal(
    '通知',
    `<div id="alerts" class="plain-list">${alertsHtml()}</div>`,
    B('全部已读', 'readAll', 'check-check', 'ghost', dis(!d.alerts.some((x) => !x.read))) +
      B('查看全部', 'alertAll', 'arrow-up-right'),
  )
actions.alertOpen = (id) => {
  const item = find(d.alerts, id)
  item.read = true
  nav(item.dest)
}
actions.alertAll = () => nav('health', (u) => (u.view = 'notifications'))
actions.readAll = () => {
  d.alerts.forEach((x) => (x.read = true))
  if ($('#alerts')) {
    $('#alerts').innerHTML = alertsHtml()
    const all = findControl('readAll', topDialog())
    if (all) all.disabled = true
  }
  draw()
}
function launchPanel() {
  const recents = join([...store.values()], (x) =>
    row(
      x.name,
      '演示资料库 / ' + x.name,
      'vaultPick:' + [...store.keys()].indexOf(x.name),
      'folder',
      false,
      svg('chevron-right'),
    ),
  )
  return `<main class="launch scroll" id="main" tabindex="-1">
  <div class="launch-actions">${B('工作台导览', 'tour:0', 'book-open', 'ghost')}${B('场景', 'guide', 'layers')}</div>
  <section class="launch-card">
   <div class="stack"><div class="flex gap">${logo(39)}<h1>huhu</h1></div><h2>打开资料库</h2>
   <p class="sub">笔记、任务和工作空间保存在同一个资料库里。这里使用本页的模拟资料。</p>
   ${B('打开资料库', 'chooseVault', 'folder-open', 'primary')}
   ${B('打开示例资料库', 'sampleVault', 'book-open')}
   ${B('新建空白资料库', 'newVault', 'folder-plus')}
   ${B('导入资料包', 'importVault', 'archive', 'ghost')}</div>
   <div class="stack"><h3>最近打开</h3><div class="plain-list">${recents}</div></div>
  </section>
 </main>`
}
function changeVault(next) {
  const go = () => {
    closeLayers()
    clearToast()
    visitVault(next)
    storeLocation('home')
    draw({ fresh: true })
  }
  shouldLeave(go)
}
actions.launch = () =>
  shouldLeave(() => {
    closeLayers()
    S.launch = true
    S.scene = 'start'
    storeLocation('start')
    draw()
  })
actions.switch = () => {
  if (hostType !== 'desktop') {
    confirmAction(
      '当前资料库 · ' + d.name,
      '此视图模拟网页访问。退出后在本页重新选择演示资料库。',
      '退出网页预览',
      () => {
        hostType = 'desktop'
        deviceW = deviceH = 0
        actions.launch()
      },
    )
    return
  }
  actions.chooseVault()
}
actions.chooseVault = () => {
  modal(
    '选择资料库',
    `<div class="stack">${callout('仅切换本页内的演示资料，不读取电脑上的文件夹。')}${join([...store.keys()], (name, i) => row(name, '演示资料库 / ' + name, 'vaultPick:' + i, 'folder', !S.launch && name === d.name, svg('chevron-right')))}${!store.has('海边日记') ? row('海边日记', '空白资料库', 'emptyVault', 'folder') : ''}</div>`,
    B('取消', 'close') + B('新建空白资料库', 'newVault', 'plus', 'primary'),
  )
}
actions.vaultPick = (i) => changeVault([...store.values()][Number(i)])
actions.sampleVault = () => changeVault(store.get('山海工作室') || makeData())
actions.emptyVault = () => changeVault(store.get('海边日记') || makeData('海边日记', true))
actions.newVault = () =>
  promptText(
    '新建空白资料库',
    '资料库名称',
    '',
    (name, f) => {
      if (store.has(name)) return error(f, '该名称已存在，请换一个名称。', 'value')
      return () => changeVault(makeData(name, true))
    },
    '创建',
    '演示资料只保留到本次刷新。',
  )
actions.importVault = () =>
  editor(
    '导入资料包',
    sel('选择演示资料包', 'type', { sample: '沿海步道 · 资料包', bad: '损坏的资料包' }) +
      field('导入为', 'name', '沿海步道副本', 'text', 'required'),
    (v, f) => {
      if (v.type === 'bad') return error(f, '资料包无法读取。请选择其他文件。', 'type')
      if (store.has(v.name.trim())) return error(f, '名称已存在。', 'name')
      return () => changeVault(makeData(v.name.trim()))
    },
    '导入',
  )
actions.tour = (idx) => {
  const items = [
    [
      'folder',
      '先选一个资料库',
      '用一个文件夹收好笔记、任务与个人配置。从顶部切换资料库，工作台会更新为对应内容。',
    ],
    ['inbox', '先收集，再整理', '随手记下想法，在收件箱中将记录整理成任务、笔记或档案。'],
    ['notebook-pen', '把资料连起来', '从最近笔记继续编辑，或者在知识库里按文件夹、标签和星标找到它。'],
  ]
  const dialog = modal('工作台导览', '', '', { width: 476 })
  function show(i) {
    const [g, n, b] = items[i]
    $('.dialog-body', dialog).innerHTML =
      `<div class="stack"><div class="tour-art">${logo(48)}${svg('arrow-right', 21)}<span class="tour-icon">${svg(g)}</span></div><small>第 ${i + 1} 步，共 3 步</small><h2>${n}</h2><p>${b}</p><div class="center">${join(items, (_, k) => `<button class="tour-dot ${active(i === k)}" data-step="${k}" aria-label="转到第${k + 1}页"><span class="dot"></span></button>`)}</div></div>`
    $('.dialog-footer', dialog).innerHTML =
      B('跳过', 'close', '', 'ghost') +
      '<div class="grow"></div>' +
      `<button class="btn" data-step="${i - 1}" ${dis(i === 0)}>上一步</button>` +
      (i < 2
        ? `<button class="btn primary" data-step="${i + 1}">下一步</button>`
        : B('完成', 'close', '', 'primary'))
    dialog.onclick = (ev) => {
      const b = ev.target.closest('[data-step]')
      if (b) show(Number(b.dataset.step))
    }
    dialog.onkeydown = (ev) => {
      if (ev.key === 'ArrowLeft' && i > 0) show(i - 1)
      if (ev.key === 'ArrowRight' && i < 2) show(i + 1)
    }
    focusEl($('.primary', dialog))
  }
  show(Number(idx) || 0)
}
