'use strict'

// 任务的录入、详情、目录、依赖与撤销。
const activeTask = (t) => !t.done || t.undoUntil > Date.now()
const inFolder = (t, key) =>
  t.folder === key || (key === '山海计划' && ['步道调研', '手册编排'].includes(t.folder))
function taskRow(t) {
  const dep = find(d.tasks, t.dep),
    pending = dep && !dep.done
  return `<div class="task-row ${active(t.id === U.tasks.id)}">${taskCheck(t)}
 <button class="task-open" data-a="taskOpen:${t.id}" aria-label="打开任务 ${e(t.title)}"><span class="${t.done ? 'done' : ''}">${e(t.title)}</span>
 <small>${e(t.folder)} ${t.tag ? `<span class="tag">#${e(t.tag)}</span>` : ''}
 <span class="${!t.done && t.date && t.date < today ? 'danger' : ''}">${e(dayLabel(t.date))}</span>
 ${pending ? badge('等待前置任务', 'yellow') : ''}${t.type !== '手动' ? badge(t.type, 'violet') : ''}</small></button>
 <div class="actions">${t.done ? B('撤销', 'taskToggle:' + t.id, 'undo-2', 'mini ghost') : ''}${I('ellipsis', '任务操作 ' + t.title, 'taskMenu:' + t.id, 'compact')}</div></div>`
}
function taskDetails(t) {
  const dep = find(d.tasks, t.dep)
  return detailPanel(
    '任务详情',
    `<div class="flex">${taskCheck(t)}<h1 class="${t.done ? 'done' : ''}">${e(t.title)}</h1></div>
 <div class="actions">${badge(t.folder)}${badge(dayLabel(t.date), 'blue')}${t.tag ? badge('#' + t.tag, 'violet') : ''}${badge(t.type)}</div>
 <p class="prose">${e(t.body || '还没有任务描述。')}</p>
 ${dep ? sectionBlock('前置任务', row(dep.title, dep.done ? '已完成' : '等待完成', 'taskOpen:' + dep.id, 'git-branch')) : ''}
 ${t.reminder ? callout('提醒时间 · ' + t.reminder.replace('T', ' ')) : ''}
 ${t.type === '智能体' ? callout('未连接真实智能体。可检查配置，演示不会执行任务。', 'warn') : ''}
 ${t.source ? B('查看来源', 'captureOpen:' + t.source, 'inbox', 'ghost') : ''}
 <hr><h3>评论 · ${t.comments.length}</h3>${join(t.comments, (x) => `<p class="callout">${e(x)}</p>`)}
 <form class="form-inline" data-form="comment"><input type="text" aria-label="添加评论" name="comment" placeholder="添加评论…" data-live="comment" value="${e(t.comment)}" required>${submit('发送', 'compact')}</form>`,
    'taskClose',
    B('编辑', 'taskEdit:' + t.id, 'pencil', 'compact') +
      I('ellipsis', '更多任务操作', 'taskMenu:' + t.id, 'compact'),
  )
}
function taskList(u, items) {
  const groups =
    u.view === 'completed'
      ? [['已完成', items]]
      : u.view === 'folder'
        ? [[u.folder, items]]
        : [
            ['已逾期', items.filter((x) => x.date && x.date < today)],
            ['今天', items.filter((x) => x.date === today)],
            ['7 天内', items.filter((x) => x.date > today && x.date <= dateAt(7))],
            ['以后', items.filter((x) => !x.date || x.date > dateAt(7))],
          ]
  return items.length
    ? join(
        groups.filter(([, v]) => v.length),
        ([n, ls], i) => `<section class="tasks-group">
 <h2><button class="${n === '已逾期' ? 'danger' : ''}" aria-expanded="${!u['fold' + i]}" data-a="taskGroup:${i}">${svg(u['fold' + i] ? 'chevron-right' : 'chevron-down', 14)}${e(n)} <small>${ls.length} 项</small></button></h2>
 ${u['fold' + i] ? '' : join(ls, taskRow)}</section>`,
      )
    : empty(
        'list-todo',
        u.q || u.filter ? '没有匹配的任务' : '这里还没有任务',
        '',
        u.q || u.filter ? B('清除筛选', 'taskClear') : B('新建任务', 'taskNew', 'plus'),
      )
}
pages.tasks = () => {
  const u = U.tasks,
    v = u.view || 'upcoming',
    open = d.tasks.filter(activeTask),
    finished = d.tasks.filter((t) => t.done)
  const side =
    sideTitle('任务', I('plus', '新建任务', 'taskNew')) +
    search('搜索任务', 'search', u.q) +
    navRows(
      [
        ['upcoming', '接下来', 'list-todo', open.length],
        ['completed', '已完成', 'circle-check', finished.length],
        ['calendar', '日历', 'calendar-days'],
      ],
      v,
      'taskNav',
    ) +
    `<div class="bar section-title">文件夹${I('folder-plus', '新建文件夹', 'taskFolderNew', 'mini')}</div><div class="plain-list">${join(d.folders, (f, i) => `<div class="flex tight">${pick(f, 'taskFolder:' + i, i === 2 || i === 3 ? 'corner-down-right' : 'folder', v === 'folder' && u.folder === f, d.tasks.filter((t) => inFolder(t, f) && activeTask(t)).length, 'data-folder="' + i + '"')}${I('ellipsis', '文件夹操作 ' + f, 'folderMenu:' + i, 'mini')}</div>`)}</div>`
  const title =
    v === 'folder' ? u.folder : { upcoming: '接下来', completed: '已完成', calendar: '日历' }[v] || '接下来'
  const tools =
    B('筛选', 'taskFilter', 'list-filter', 'compact' + active(!!u.filter)) +
    B('新建任务', 'taskNew', 'plus', 'primary')
  const items = (v === 'completed' ? finished : v === 'calendar' ? d.tasks : open).filter(
    (t) =>
      (v !== 'folder' || inFolder(t, u.folder)) &&
      has(t.title + ' ' + t.body + ' ' + t.tag, u.q) &&
      (!u.filter || u.filter === t.type || (u.filter === 'today' && t.date === today)),
  )
  const quick = `<form class="quick" data-form="quickTask">${svg('plus')}<input name="title" type="text" value="${e(u.quick)}" data-live="quickTask" aria-label="快速录入" placeholder="添加任务，按 Enter 保存" required maxlength="240">
 ${B(u.target || '未分类', 'taskTarget', 'folder', 'mini ghost')}${submit('添加', 'compact primary', '', dis(!u.quick?.trim()))}</form>`
  const result =
    v === 'calendar'
      ? calendar(u.month || today.slice(0, 7), items, 'taskDay')
      : v === 'folder' && u.graph
        ? taskGraph(items)
        : taskList(u, items)
  const selected = find(d.tasks, u.id)
  return dual(
    side,
    head(title, tools) +
      (v === 'folder'
        ? segment({ list: '列表', graph: '关系图' }, u.graph ? 'graph' : 'list', 'taskMode', true)
        : '') +
      (v === 'upcoming' || v === 'folder' ? quick : '') +
      (u.q || u.filter
        ? `<div class="bar"><small>匹配 ${items.length} 项 · ${e(u.q || u.filter)}</small>${B('清除筛选', 'taskClear', '', 'mini ghost')}</div>`
        : '') +
      result,
    selected ? taskDetails(selected) : '',
    0,
    'tasks-panel',
  )
}
function taskGraph(items) {
  const node = (t) =>
    `<button class="panel" data-a="taskOpen:${t.id}"><strong>${e(t.title)}</strong><small>${e(t.folder)} · ${dayLabel(t.date)}</small></button>`
  return items.length
    ? `<div class="relation">${join(items, (x) => {
        const p = find(d.tasks, x.dep)
        return `<div class="node">${p ? node(p) + svg('arrow-right') : ''}${node(x)}</div>`
      })}</div>`
    : empty('git-branch', '当前目录没有任务')
}
actions.allTasks = () => nav('tasks', (u) => Object.assign(u, { view: 'upcoming', q: '', filter: '', id: '' }))
actions.taskOpen = (id) =>
  nav('tasks', (u) => {
    u.id = id
    u.comment = ''
  })
actions.taskClose = () => {
  const id = view.id
  view.id = ''
  draw({ focus: 'taskOpen:' + id })
}
actions.taskNav = (k) => {
  Object.assign(view, { view: k, id: '', q: '', filter: '', target: '' })
  draw({ fresh: true })
}
actions.taskFolder = (i) => {
  Object.assign(U.tasks, {
    view: 'folder',
    id: '',
    q: '',
    filter: '',
    graph: false,
    folder: d.folders[i],
    target: d.folders[i],
  })
  draw({ fresh: true })
}
actions.taskGroup = (i) => {
  view['fold' + i] = !view['fold' + i]
  draw()
}
actions.taskMode = (k) => {
  view.graph = k === 'graph'
  draw()
}
actions.taskTarget = (_, el) =>
  menu(
    el,
    join(d.folders, (name, i) =>
      M(name, 'target:' + i, 'folder', name === (U.tasks.target || '未分类') ? '当前' : ''),
    ),
  )
actions.target = (i) => {
  U.tasks.target = d.folders[i]
  draw({ focus: 'quickTask' })
}
inputs.quickTask = (el) => {
  U.tasks.quick = el.value
  $('.submit', el.form).disabled = !el.value.trim()
}
submits.quickTask = ({ title }, form) => {
  if (!title.trim()) return
  if (offline) return error(form, '模拟连接已中断，恢复后再试。', 'title')
  const t = taskData(title.trim(), U.tasks.target || '未分类')
  d.tasks.unshift(t)
  Object.assign(U.tasks, { quick: '', q: '', filter: '' })
  draw({ focus: 'quickTask' })
  toast('已添加任务', '打开', () => actions.taskOpen(t.id))
}
inputs.comment = (el) => {
  find(d.tasks, U.tasks.id).comment = el.value
}
submits.comment = ({ comment }) => {
  if (!comment.trim()) return
  const t = find(d.tasks, U.tasks.id)
  t.comments.push(comment.trim())
  t.comment = ''
  draw({ focus: 'comment' })
}
actions.taskFilter = () =>
  editor(
    '筛选任务',
    sel(
      '分类和任务',
      'filter',
      { '': '全部', today: '仅今天', 手动: '手动任务', 智能体: '智能体任务' },
      view.filter,
    ) + field('搜索标题、描述或标签', 'q', view.q, 'search'),
    (v) => {
      Object.assign(view, v)
    },
    '应用',
    { left: B('重置', 'clearTaskFilter', '', 'ghost') },
  )
actions.clearTaskFilter = () => {
  closeDialog()
  actions.taskClear()
}
actions.taskClear = () => {
  view.filter = ''
  view.q = ''
  draw()
}
actions.taskFolderNew = () =>
  promptText(
    '新建文件夹',
    '名称',
    '',
    (name, f) => {
      if (d.folders.includes(name)) return error(f, '同名文件夹已存在。', 'value')
      d.folders.push(name)
      return () => actions.taskFolder(d.folders.length - 1)
    },
    '创建',
  )
actions.folderMenu = (i, el) =>
  menu(
    el,
    M('打开文件夹', 'taskFolder:' + i, 'folder-open') +
      M('重命名', 'renameFolder:' + i, 'pencil', '', '', i === '0') +
      M('删除文件夹', 'delFolder:' + i, 'trash-2', '', 'danger', i === '0'),
  )
actions.renameFolder = (i) =>
  promptText('重命名文件夹', '名称', d.folders[i], (n, f) => {
    const prev = d.folders[i]
    if (n !== prev && d.folders.includes(n)) return error(f, '名称已存在。', 'value')
    d.folders[i] = n
    for (const t of d.tasks) if (t.folder === prev) t.folder = n
    if (view.folder === prev) view.folder = n
    if (view.target === prev) view.target = n
  })
actions.delFolder = (i) =>
  confirmAction(
    '删除「' + d.folders[i] + '」？',
    '其中的任务将移至未分类。',
    '删除',
    () => {
      const [n] = d.folders.splice(+i, 1)
      d.tasks.forEach((t) => {
        if (t.folder === n) t.folder = '未分类'
      })
      actions.taskNav('upcoming')
    },
    true,
  )
const dayTasks = (date) =>
  join(
    d.tasks.filter((x) => x.date === date),
    taskRow,
  ) || empty('calendar', '当天没有任务')
actions.taskDay = (date) => {
  const dialog = modal(date, dayTasks(date), B('新建任务', 'taskNew:' + date, 'plus', 'primary'), {
    key: 'taskDay',
  })
  dialog.dataset.day = date
}
function taskEditor(t, date = today) {
  const init = t || taskData('', U.tasks.target || '未分类', date)
  const dlg = editor(
    t ? '编辑任务' : '新建任务',
    field(
      '任务标题',
      'title',
      init.title,
      'text',
      'required autofocus maxlength="240" placeholder="需要完成什么？"',
    ) +
      `<div class="formgrid">${sel('文件夹', 'folder', d.folders, init.folder)}${field('日期', 'date', init.date, 'date')}${sel('类型', 'type', ['手动', '智能体'], init.type, 'data-change="taskType"')}${field('标签', 'tag', init.tag)}</div>
 <div id="agentConfig" class="stack" ${init.type === '手动' ? 'hidden' : ''}>${sel('执行配置', 'agent', ['本机 · 沿海步道', '本机 · Vault'], init.agent)}${callout('仅保存配置，本页不会执行真实命令。')}</div>` +
      field('描述', 'body', init.body, 'area', 'rows="3"') +
      `<div class="formgrid">${sel('前置任务', 'dep', [['', '无'], ...d.tasks.filter((x) => x !== t).map((x) => [x.id, x.title])], init.dep)}${field('提醒', 'reminder', init.reminder, 'datetime-local')}</div>`,
    (v, f) => {
      if (offline) return error(f, '尚未保存，请恢复模拟连接。')
      let prev = find(d.tasks, v.dep)
      const seen = new Set()
      while (prev) {
        if (prev === t || seen.has(prev.id)) return error(f, '任务不能相互依赖。', 'dep')
        seen.add(prev.id)
        prev = find(d.tasks, prev.dep)
      }
      Object.assign(init, v, { title: v.title.trim(), tag: v.tag.trim().replace(/^#/, '') })
      if (!t) d.tasks.unshift(init)
      return () => {
        if (topDialog() && topDialog() !== dlg) closeDialog()
        if (!t && section === 'tasks' && view.view === 'completed') view.view = 'upcoming'
        draw()
        toast(t ? '任务已更新' : '任务已创建', '打开', () => actions.taskOpen(init.id))
      }
    },
    t ? '保存' : '创建任务',
    { width: 550 },
  )
}
changes.taskType = (el) => {
  $('#agentConfig').hidden = el.value !== '智能体'
}
actions.taskNew = (date) => taskEditor(null, date || today)
actions.taskEdit = (id) => taskEditor(find(d.tasks, id))
actions.taskMenu = (id, el) =>
  menu(
    el,
    M('编辑', 'taskEdit:' + id, 'pencil') +
      M('复制任务', 'taskCopy:' + id, 'copy') +
      M('移动到', 'taskMove:' + id, 'folder') +
      '<hr>' +
      M('删除任务', 'taskDel:' + id, 'trash-2', '', 'danger'),
  )
actions.taskMove = (id) =>
  editor(
    '移动任务',
    sel('目标文件夹', 'folder', d.folders, find(d.tasks, id).folder),
    (v) => {
      find(d.tasks, id).folder = v.folder
    },
    '移动',
  )
actions.taskCopy = (id) => {
  const t = clone(find(d.tasks, id))
  t.id = uid()
  t.done = false
  t.title += ' · 副本'
  d.tasks.unshift(t)
  actions.taskOpen(t.id)
}
actions.taskDel = (id) =>
  confirmAction(
    '删除任务？',
    find(d.tasks, id).title,
    '删除',
    () => {
      remove(d.tasks, id)
      if (U.tasks.id === id) U.tasks.id = ''
      draw()
    },
    true,
  )
function toggleTask(id, immediate = false) {
  const t = find(d.tasks, id)
  if (!t) return
  t.done = !t.done
  t.undoUntil = 0
  if (t.done && !immediate) {
    t.undoUntil = Date.now() + 5000
    const key = t.undoUntil,
      owner = d
    setTimeout(() => {
      if (t.undoUntil === key) {
        t.undoUntil = 0
        if (owner === d && ['home', 'tasks'].includes(section)) draw()
      }
    }, 5020)
  }
  draw({ task: id })
  if (t.done) toast('已完成任务', '撤销', () => toggleTask(id), 5000, 'circle-check')
  else toast('任务已恢复')
}
actions.taskToggle = (id) => {
  const t = find(d.tasks, id),
    p = find(d.tasks, t.dep)
  if (!t.done && p && !p.done) {
    confirmAction('提前完成任务？', '前置任务「' + p.title + '」尚未完成。', '仍然完成', () =>
      toggleTask(id, true),
    )
    return
  }
  toggleTask(id, section === 'tasks' && view.id === id)
}

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.tasks = (k) => {
  const u = U.tasks
  if (k === 'filter') return actions.taskFilter()
  if (k === 'folder-new') return actions.taskFolderNew()
  if (k === 'create') return actions.taskNew()
  if (k === 'detail') {
    u.id = firstId(d.tasks)
    draw()
    return
  }
  if (k === 'undo') {
    const t = d.tasks.find((x) => !x.done && !x.dep)
    if (t) toggleTask(t.id)
    return
  }
  if (k === 'target') return actions.taskTarget('', anchor('taskTarget'))
  if (k === 'folder-menu') return actions.folderMenu('1', anchor('folderMenu:1'))
  if (k === 'empty') u.q = '未找到的任务名称'
  if (k === 'collapse') S.collapsed.tasks = true
  if (k === 'completed' || k === 'calendar') u.view = k
  if (k === 'graph' || k === 'folder')
    Object.assign(u, { view: 'folder', folder: '山海计划', graph: k === 'graph', target: '山海计划' })
  draw()
}
