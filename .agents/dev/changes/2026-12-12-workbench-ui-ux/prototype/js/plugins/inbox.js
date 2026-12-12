'use strict'

// 收件箱。归档原记录与创建档案是两个独立动作。
const queues = { pending: '待处理', done: '已整理', archived: '已归档' }
const targets = { task: '任务', note: '笔记', archive: '档案' }
function captureDetail(item) {
  const pending = item.state === 'pending',
    archived = item.state === 'archived'
  const tools =
    I('pencil', '编辑收集条目', 'captureEdit:' + item.id) + I('ellipsis', '更多操作', 'captureMenu:' + item.id)
  const target = item.target
  const task = target?.type === 'task' ? find(d.tasks, target.id) : null
  const note = target?.type === 'note' ? find(d.notes, target.id) : null
  const person = target?.type === 'archive' ? find(d.persons, target.id) : null
  const dest = task || note || person
  const result = target
    ? dest
      ? row(
          '已转为' + targets[target.type],
          dest.title,
          'captureTarget:' + item.id,
          'link',
          '',
          svg('arrow-up-right'),
        )
      : callout('关联记录已被移除，收件内容仍保留。', 'warn')
    : ''
  return detailPanel(
    '收件详情',
    `<div class="wrap">${badge(queues[item.state], pending ? 'yellow' : archived ? '' : 'ok')}<small>${e(item.from)} · ${e(item.date)}</small></div>
 <h1>${e(item.title)}</h1><p class="prose">${e(item.body || '')}</p>
 ${result}
 <div class="actions">${pending ? B('转为任务', 'convert:task:' + item.id, 'list-todo', 'primary') + B('转为笔记', 'convert:note:' + item.id, 'file-text') + B('转为档案', 'convert:archive:' + item.id, 'contact') : ''}
 ${B(archived ? '还原' : '归档', 'archiveCapture:' + item.id, archived ? 'undo-2' : 'archive')}</div><div class="grow"></div>${B('设置提醒', 'remindCapture:' + item.id, 'alarm-clock', 'ghost')}`,
    'captureClose',
    tools,
    'inbox-detail',
  )
}
pages.inbox = () => {
  const u = U.inbox,
    v = u.view || 'pending',
    sel = find(d.inbox, u.id)
  const counts = Object.fromEntries(
    Object.entries(queues).map(([key, name]) => [key, name + ' ' + d.inbox.filter((x) => x.state === key).length]),
  )
  const records = d.inbox.filter(
    (i) => i.state === v && has(i.title + ' ' + i.body, u.q) && (!u.source || i.from === u.source),
  )
  const header = head(
    '收件箱',
    B('筛选', 'inboxFilter', 'list-filter', 'compact' + active(!!u.source)) +
      B('展开完整编辑', 'captureEdit', 'square-pen', 'primary'),
  )
  const quick = `<form class="quick" data-form="inboxQuick">${svg('plus')}<input type="text" name="title" aria-label="快速收集" placeholder="收集一条想法或链接…" data-live="inboxQuick" value="${e(u.quick)}" required>${submit('收集', 'compact primary', '', dis(!u.quick?.trim()))}</form>`
  const bulk = u.selected.length
    ? `<div class="bar panel"><div class="actions">${B('全选', 'selectAllCaptures', '', 'mini ghost')}<small>已选 ${u.selected.length} 条</small></div><div class="actions">${B(v === 'archived' ? '还原' : '归档', 'batchArchive', 'archive', 'compact')}${B('删除', 'batchDelete', 'trash-2', 'compact danger')}${I('x', '取消选择', 'endBatch')}</div></div>`
    : ''
  const list = join(
    records,
    (x) => `<div class="capture-row${active(x.id === u.id)}" data-capture="${x.id}">
 <label class="check"><input type="checkbox" data-change="batch:${x.id}" aria-label="选择收集记录 ${e(x.title)}" ${u.selected.includes(x.id) ? 'checked' : ''}></label>
 ${row(x.title, x.from + ' · ' + x.date + (x.body ? ' · ' + x.body : ''), 'captureOpen:' + x.id, '', false, x.target ? svg('link') : '')}
 ${I('ellipsis', '更多操作 ' + x.title, 'captureMenu:' + x.id, 'mini')}</div>`,
  )
  const side =
    sideTitle('收件箱') +
    search('搜索收件记录', 'search', u.q) +
    navRows(
      Object.entries(queues).map(([k, n], i) => [
        k,
        n,
        ['inbox', 'circle-check', 'archive'][i],
        d.inbox.filter((x) => x.state === k).length,
      ]),
      v,
      'queue',
    ) +
    '<hr>' +
    pick('快速捕获', 'capture', 'plus', false, 'Ctrl ⇧ N')
  return dual(
    side,
    header +
      (v === 'pending' ? quick : '') +
      segment(counts, v, 'queue', true, '收件状态') +
      bulk +
      (u.q || u.source
        ? `<div class="bar">${badge('筛选 · ' + (u.q || u.source))}${B('清除筛选', 'clearInbox', '', 'compact ghost')}</div>`
        : '') +
      `<div class="inbox-list">${list || empty('inbox', '这里暂时没有记录', '', v === 'pending' ? B('快速捕获', 'capture', 'plus') : '')}</div>`,
    sel ? captureDetail(sel) : '',
  )
}
function openCapture(id) {
  const i = find(d.inbox, id)
  if (!i) {
    toast('这条收件记录已删除')
    return
  }
  if (section !== 'inbox')
    nav('inbox', (u) => Object.assign(u, { id, view: i.state, selected: [], q: '', source: '' }))
  else {
    Object.assign(view, { id, view: i.state })
    draw()
  }
}
actions.captureOpen = openCapture
actions.captureClose = () => {
  const id = view.id
  view.id = ''
  draw({ focus: 'captureOpen:' + id })
}
actions.queue = (k) => {
  Object.assign(view, { view: k, id: '', selected: [] })
  draw({ fresh: true })
}
actions.inboxFilter = () =>
  editor(
    '筛选收件记录',
    field('搜索', 'q', view.q, 'search') +
      sel('来源', 'source', [['', '全部来源'], ...new Set(d.inbox.map((x) => x.from))], view.source),
    (v) => {
      Object.assign(view, v, { selected: [], id: '' })
    },
    '应用',
  )
actions.clearInbox = () => {
  view.q = ''
  view.source = ''
  view.selected = []
  draw()
}
inputs.inboxQuick = (el) => {
  view.quick = el.value
  $('.submit', el.form).disabled = !el.value.trim()
}
submits.inboxQuick = ({ title }, form) => {
  if (!title.trim()) return
  if (offline) return error(form, '连接已中断，请恢复后重试。', 'title')
  addCapture(title)
  Object.assign(view, { q: '', quick: '', source: '', id: '' })
  draw({ focus: 'inboxQuick' })
  toast('已添加到待处理')
}
actions.captureEdit = (id) => {
  const x = find(d.inbox, id)
  editor(
    id ? '编辑收集条目' : '完整编辑',
    field('标题', 'title', x?.title, 'text', 'required autofocus maxlength="240"') +
      field('内容', 'body', x?.body, 'area', 'rows="6"') +
      sel('来源', 'from', ['快速捕获', '剪贴板', '手机', '邮件'], x?.from),
    (v, f) => {
      if (offline) return error(f, '模拟连接已断开，请重试。')
      const next = x || captureData('')
      Object.assign(next, v, { title: v.title.trim() })
      if (!x) d.inbox.unshift(next)
      return () => openCapture(next.id)
    },
    x ? '保存' : '收集',
  )
}
actions.captureMenu = (id, el) => {
  const x = find(d.inbox, id)
  menu(
    el,
    M('编辑收集条目', 'captureEdit:' + id, 'pencil') +
      (x.state === 'pending'
        ? join(Object.entries(targets), ([k, n]) => M('转为' + n, 'convert:' + k + ':' + id, 'arrow-up-right'))
        : '') +
      M(x.state === 'archived' ? '还原' : '归档', 'archiveCapture:' + id, 'archive') +
      '<hr>' +
      M('删除记录', 'deleteCapture:' + id, 'trash-2', '', 'danger'),
  )
}
actions.convert = (type, el, id) => {
  const x = find(d.inbox, id)
  if (!x || x.state !== 'pending') return
  const blocked = !enabled(type === 'task' ? 'tasks' : 'notes')
  const extra =
    type === 'task'
      ? sel('任务文件夹', 'folder', d.folders) + field('到期日期', 'date', today, 'date')
      : type === 'note'
        ? sel('保存到', 'folder', d.dirs)
        : sel('档案分类', 'folder', ['通讯录']) + field('电子邮箱', 'email', '', 'email')
  editor(
    '转为' + targets[type],
    callout('来源 · ' + x.title) +
      field(type === 'archive' ? '姓名' : '标题', 'title', x.title, 'text', 'required autofocus') +
      extra +
      field('内容', 'body', x.body, 'area') +
      (blocked ? callout('请先启用目标插件。', 'warn') : ''),
    (v, f) => {
      if (blocked || offline) return error(f, '暂时不能创建，请检查插件状态和模拟连接。')
      if (x.target) return error(f, '这条记录已经存在整理结果。')
      let target
      if (type === 'task') {
        target = taskData(v.title, v.folder, v.date, v.body, { source: x.id })
        d.tasks.unshift(target)
      }
      if (type === 'note') {
        target = noteData(v.title, v.body, v.folder, { source: x.id })
        d.notes.unshift(target)
      }
      if (type === 'archive') {
        target = { id: uid(), title: v.title, body: v.body, email: v.email, source: x.id }
        d.persons.unshift(target)
      }
      x.target = { id: target.id, type }
      x.state = 'done'
      return () => {
        Object.assign(U.inbox, { q: '', source: '', selected: [] })
        openCapture(id)
        toast('已转为' + targets[type], '查看', () => actions.captureTarget(id))
      }
    },
    '转为' + targets[type],
    { submitAttrs: dis(blocked) },
  )
}
actions.captureTarget = (id) => {
  const t = find(d.inbox, id)?.target
  if (t) trigger({ task: 'taskOpen', note: 'noteOpen', archive: 'person' }[t.type] + ':' + t.id)
}
actions.remindCapture = (id) => actions.jobNew('', null, find(d.inbox, id).title)
changes.batch = (el, id) => {
  view.selected = el.checked ? [...new Set([...view.selected, id])] : view.selected.filter((i) => i !== id)
  draw()
}
actions.selectAllCaptures = () => {
  view.selected = $$('[data-capture]').map((el) => el.dataset.capture)
  draw()
}
actions.endBatch = () => {
  view.selected = []
  draw()
}
function archiveMany(ids) {
  const items = ids.map((id) => find(d.inbox, id)).filter(Boolean),
    prev = items.map((x) => x.state),
    restore = prev[0] === 'archived'
  items.forEach((x) => (x.state = restore ? (x.target ? 'done' : 'pending') : 'archived'))
  Object.assign(view, { selected: [], id: '' })
  draw()
  toast(restore ? '已还原记录' : '已归档 ' + items.length + ' 条记录', '撤销', () => {
    items.forEach((x, i) => (x.state = prev[i]))
    draw()
  })
}
actions.archiveCapture = (id) => archiveMany([id])
actions.batchArchive = () => archiveMany(view.selected)
function deleteCaptures(ids) {
  confirmAction(
    '删除 ' + ids.length + ' 条收件记录？',
    '删除后无法恢复，已经转换的目标内容仍保留。',
    '删除',
    () => {
      d.inbox = d.inbox.filter((x) => !ids.includes(x.id))
      Object.assign(view, { selected: [], id: '' })
      draw()
    },
    true,
  )
}
actions.batchDelete = () => deleteCaptures(view.selected)
actions.deleteCapture = (id) => deleteCaptures([id])

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.inbox = (k) => {
  const item = d.inbox.find((x) => x.state === 'pending')
  if (k === 'filter') return actions.inboxFilter()
  if (k === 'create') return actions.captureEdit('')
  if (k === 'organized' || k === 'archived') return actions.queue(k === 'organized' ? 'done' : 'archived')
  if (!item) return
  if (k === 'bulk') {
    view.selected = [item.id]
    draw()
    return
  }
  openCapture(item.id)
  if (k === 'edit') actions.captureEdit(item.id)
  if (targets[k]) actions.convert(k, null, item.id)
}
