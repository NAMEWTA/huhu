'use strict'

// 工作台卡片和模块共用记录。底层数据与布局草稿相互独立。
const cardTypes = {
  metrics: ['概览', 'panels-top-left', '汇总待办、笔记、收件和计划。', '系统', 6, 1],
  tasks: ['我的任务', 'list-todo', '展开查看待办，按今天或全部筛选。', '任务', 3, 3, true],
  notes: ['最近笔记', 'notebook-pen', '从最新修改的几篇笔记继续写作。', '知识库', 3, 3, true],
  focus: ['专注', 'timer', '为下一段工作留出连续的时间。', '系统', 3, 2, true],
  habits: ['今日习惯', 'circle-check', '记录每日小事与今日进度。', '系统', 3, 2],
  activity: ['最近活动', 'activity', '按时间回看当前资料库中的变更。', '系统', 3, 2],
  inbox: ['待整理收件', 'inbox', '查看最近收集、尚未整理的条目。', '收件箱', 3, 2],
  ledger: ['本月收支', 'wallet', '快速阅读演示账本的月度摘要。', '账本', 3, 2],
  mail: ['未读邮件', 'mail', '查看未读来信并进入联系人对话。', '邮件', 3, 2],
  automations: ['已启用计划', 'workflow', '查看日程及运行开关。', '自动化', 3, 2],
}
const dashboard = () => U.home.draft || d.board
const cardBy = (id) => find(dashboard(), id)
const boardDirty = () => U.home.draft && JSON.stringify(U.home.draft) !== JSON.stringify(d.board)
const newCard = (type) => {
  const [title, , , , w, h] = cardTypes[type]
  return { id: uid(), type, title, w, h, ...(type === 'focus' ? { minutes: 25 } : {}) }
}
const clockFor = (c) =>
  (d.clocks[c.id] ??= { ...emptyClock(), total: (c.minutes || 25) * 60, left: (c.minutes || 25) * 60 })
const formatTime = (secs) =>
  String(Math.floor(secs / 60)).padStart(2, '0') + '<span>:</span>' + String(secs % 60).padStart(2, '0')
const cardFoot = (text, a) => `<button class="card-foot" data-a="${a}">${e(text)}${svg('arrow-right')}</button>`
const cardHead = (c, tools = '', info = '') =>
  `<header class="card-head"><h2>${svg(cardTypes[c.type][1])}${e(c.title)}</h2>${info}<div class="actions">${tools}</div></header>`
function dashTask(t) {
  return `<div class="home-entry">${taskCheck(t)}<button class="record-name" data-a="taskOpen:${t.id}" ${titleAttr('打开任务 ' + t.title)}><span class="trunc ${t.done ? 'done' : ''}">${e(t.title)}</span><small class="trunc">${e(t.folder)} · <span class="${t.date && t.date < today && !t.done ? 'danger' : ''}">${e(dayLabel(t.date))}</span>${t.dep ? ' · 有依赖' : ''}</small></button>${t.done ? B('撤销', 'taskToggle:' + t.id, '', 'mini ghost') : badge(t.type)}${svg('chevron-right')}</div>`
}
function dashNote(n) {
  return `<div class="home-entry note"><span class="file-emblem">${svg('file-text', 17)}</span><button class="record-name" data-a="noteOpen:${n.id}" ${titleAttr(n.title)}><span class="trunc">${e(n.title)}</span><small class="trunc">${e(n.body.replace(/\n+/g, ' ') || '空白笔记')}</small></button><small class="trunc note-dir">${e(n.folder)}<br>${e(n.date.replaceAll('-', '/'))}</small>${svg('chevron-right')}</div>`
}
function renderCard(c) {
  const u = U.home
  if (!enabled(c.type))
    return empty('blocks', c.title + '已停用', '启用对应插件后可继续使用。', B('插件中心', 'nav:plugins'))
  const pending = d.tasks.filter((t) => !t.done),
    incoming = d.inbox.filter((i) => i.state === 'pending'),
    jobs = d.jobs.filter((j) => j.enabled)
  const list = (html) => `<div class="card-list" data-scroll="card${c.id}">${html}</div>`
  if (c.type === 'metrics') {
    const values = [
      ['tasks', '待推进任务', pending.length, '项', 'hot'],
      ['notes', '知识笔记', d.notes.length, '篇', 'violet'],
      ['inbox', '等待整理', incoming.length, '条', 'green'],
      ['automations', '已启用计划', jobs.length, '个', 'blue'],
    ].filter(([k]) => enabled(k))
    return `<div class="metrics" aria-label="${e(c.title)}">${join(values, ([k, name, n, unit, cls]) => `<div class="metric"><button data-a="nav:${k}">${tile(modules[k][1], cls)}<span class="metric-value fill"><strong>${name}</strong><span class="num"><b data-count="${c.id}:${k}">${n}</b><small>${unit}</small></span></span>${svg('chevron-right')}</button></div>`) || empty('blocks', '暂无概览指标')}</div>`
  }
  if (c.type === 'tasks') {
    const f = u['scope' + c.id] || c.filter || 'all'
    const shown = d.tasks.filter(
      (t) =>
        (!t.done || t.undoUntil > Date.now()) &&
        (f === 'all' || t.date === today) &&
        (!c.folder || t.folder === c.folder),
    )
    return (
      cardHead(
        c,
        segment({ all: '全部', today: '今天' }, f, 'taskScope:' + c.id, false, '任务范围') +
          I('plus', '添加任务', 'taskNew', 'compact'),
        badge('待办 ' + pending.length),
      ) +
      list(
        join(shown.slice(0, c.count || 5), dashTask) ||
          empty(
            'list-todo',
            f === 'today' ? '今天没有待办' : '还没有任务',
            '',
            B('添加任务', 'taskNew', 'plus', 'compact'),
          ),
      ) +
      cardFoot('查看所有任务', 'allTasks')
    )
  }
  if (c.type === 'notes') {
    const notes = d.notes.filter((n) => !c.folder || n.folder === c.folder)
    return (
      cardHead(c, I('plus', '新建笔记', 'noteNew', 'compact')) +
      list(
        join(notes.slice(0, c.count || 4), dashNote) ||
          empty('notebook-pen', '写下第一篇笔记', '', B('新建笔记', 'noteNew', 'plus', 'compact')),
      ) +
      cardFoot('全部笔记', 'allNotes')
    )
  }
  if (c.type === 'focus') {
    const t = clockFor(c),
      running = !!t.end,
      started = running || t.left < t.total
    return (
      cardHead(c, `<small class="num">今日完成 ${t.count} 次</small>`) +
      `<div class="card-center"><div class="clock" role="timer" data-clock="${c.id}">${formatTime(t.left)}</div><div class="actions">${B(running ? '暂停' : started ? '继续' : '开始专注', 'timer:' + c.id, running ? 'pause' : 'play', started ? '' : 'primary')}${started ? B('重置', 'resetTimer:' + c.id, 'rotate-ccw') : ''}</div></div><div class="focus-progress" data-progress="${c.id}" style="--fraction:${1 - t.left / t.total}"></div>`
    )
  }
  if (c.type === 'habits') {
    const habits = join(
      d.habits,
      (x) =>
        `<div class="habit flex"><label class="check"><input type="checkbox" data-change="habit:${x.id}" ${x.done ? 'checked' : ''}><span class="${x.done ? 'done' : ''}">${e(x.title)}</span></label>${I('x', '移除 ' + x.title, 'habitRemove:' + x.id, 'mini')}</div>`,
    )
    return (
      cardHead(c, badge(d.habits.filter((x) => x.done).length + ' / ' + d.habits.length, 'ok')) +
      list(habits || '<small>在下方添加第一项习惯。</small>') +
      `<form class="habit-add" data-form="habit"><input type="text" name="habit" value="${e(u.habit)}" data-live="habit" aria-label="新习惯" placeholder="添加一个习惯" maxlength="80" required>${submit('添加', 'compact', 'plus', dis(!u.habit?.trim()))}</form>`
    )
  }
  if (c.type === 'inbox')
    return (
      cardHead(c) +
      list(
        join(incoming.slice(0, 4), (x) => pick(x.title, 'captureOpen:' + x.id, 'inbox')) ||
          empty('inbox', '已处理完毕'),
      ) +
      cardFoot('进入收件箱', 'nav:inbox')
    )
  if (c.type === 'mail')
    return (
      cardHead(c) +
      list(
        join(
          d.mail.filter((x) => x.unread),
          (x) => pick(x.title, 'readMail:' + x.id, 'mail'),
        ) || empty('mail', '没有未读来信'),
      ) +
      cardFoot('全部邮件', 'nav:mail')
    )
  if (c.type === 'automations')
    return (
      cardHead(c) +
      list(
        join(jobs, (x) => pick(x.title, 'jobDetail:' + x.id, 'clock', false, x.schedule)) ||
          empty('workflow', '尚无计划'),
      ) +
      cardFoot('查看计划', 'nav:automations')
    )
  if (c.type === 'ledger')
    return (
      cardHead(c) +
      list(
        join(d.books[0].entries.slice(0, 3), (x) => pick(x.title, 'nav:ledger', 'receipt', false, money(x.cents))),
      ) +
      cardFoot('查看账本', 'nav:ledger')
    )
  return (
    cardHead(c) +
    list(join(d.events.slice(0, 6), (x) => pick(x, 'nav:health', 'activity')) || empty('activity', '还没有活动'))
  )
}
function renderWidget(c, idx, shown) {
  const edit = !!U.home.draft
  const tool = (ic, name, op, off = false) => I(ic, name + ' ' + c.title, op + ':' + c.id, 'mini', dis(off))
  const controls = edit
    ? `<div class="card-controls">
 ${I('grip-vertical', '移动 ' + c.title, 'moveMenu:' + c.id, 'handle mini', 'data-grip="' + c.id + '"')}
 <strong class="trunc fill">${e(c.title)}</strong><span class="hide-phone">${c.w} × ${c.h}</span>
 ${tool('arrow-up', '上移', 'cardUp', !idx)}${tool('arrow-down', '下移', 'cardDown', idx === shown.length - 1)}
 ${tool('settings-2', '设置', 'config')}${tool('eye-off', '隐藏', 'hideCard')}${tool('ellipsis', '更多', 'cardMenu')}</div>`
    : ''
  return `<section class="widget" data-card="${c.id}" data-kind="${c.type}" aria-label="${e(c.title)}" style="--w:${c.w};--rows:${c.h}">${controls}<div class="card-core" ${edit ? 'inert' : ''}>${renderCard(c)}</div>${edit ? I('move-diagonal-2', '调整大小 ' + c.title, 'config:' + c.id, 'resize-grip', 'data-size="' + c.id + '"') : ''}</section>`
}
function quickDock() {
  const shortcuts = quickCommands.filter(([, , , key]) => enabled(key))
  if (!shortcuts.length) return ''
  return `<div class="quick-dock">
    <button class="quick-trigger" type="button" data-a="quickMenu" aria-label="快捷操作"
      aria-haspopup="menu" aria-controls="quick-options" aria-expanded="false">${svg('plus', 21)}</button>
    <div id="quick-options" class="quick-options" role="menu" aria-label="快捷操作" hidden inert>
      ${join(shortcuts, ([name, action, icon]) =>
        `<button class="menuitem" type="button" role="menuitem" data-a="${action}">
          <span class="drop-shape" aria-hidden="true"></span>
          <span class="drop-label">${svg(icon)}${e(name)}</span>
        </button>`)}
    </div>
  </div>`
}
actions.quickMenu = (_, button) => {
  hideTip()
  const panel = $('#quick-options')
  if (!panel || !button) return
  pop = panel
  popAnchor = button
  button.setAttribute('aria-expanded', 'true')
  panel.hidden = panel.inert = false
  animateQuick(panel, true)
  $('.menuitem', panel).focus()
}

pages.home = () => {
  const edit = !!U.home.draft
  const title = edit ? '自定义工作台' : '从这里继续今天的工作'
  const buttons = edit
    ? B('取消', 'boardCancel') + B('保存布局', 'boardSave', 'check', 'primary', dis(!boardDirty()))
    : B('自定义', 'boardEdit', 'layout-grid', '', 'data-testid="home-customize"') +
      B('新建', 'allNotes', 'plus', 'primary', 'title="前往知识库新建"' + dis(!enabled('notes')))
  const welcome =
    d.welcome && !edit
      ? `<section class="welcome">${logo(25)}<div class="flex fill"><strong>欢迎使用 huhu</strong><span class="copy">继续整理「${e(d.name)}」，或打开一个工作空间。</span></div>${enabled('homecli') ? B('打开 HomeCLI', 'nav:homecli', 'square-terminal', 'compact') : ''}${I('x', '关闭欢迎卡片', 'dismissWelcome', 'mini')}</section>`
      : ''
  const tools = edit
    ? `<div class="hu-dashboard-toolbar">
 ${B('添加卡片', 'catalog', 'plus', 'compact')}${B('隐藏的卡片 ' + dashboard().filter((x) => x.hidden).length, 'catalogHidden', 'eye-off', 'compact ghost')}
 <div class="grow"></div>${B('备份布局', 'boardExport', 'download', 'compact ghost')}${B('恢复布局备份', 'backup', 'upload', 'compact ghost')}${B('恢复默认布局', 'boardReset', 'rotate-ccw', 'compact ghost')}</div>`
    : ''
  const shown = dashboard().filter((c) => !c.hidden)
  return `<div class="hu-home-content" data-scroll="dashboard">${head(title, buttons)}${welcome}${tools}
 <div class="dashboard">${shown.length ? `<div class="board ${edit ? 'edit' : ''}">${join(shown, renderWidget)}</div>` : empty('layout-grid', '还没有显示的卡片', '从卡片目录添加，或恢复之前隐藏的卡片。', B('添加卡片', 'catalog', 'plus'))}</div></div>${edit || S.focus || narrow() ? '' : quickDock()}`
}
actions.dismissWelcome = () => {
  d.welcome = false
  draw()
  toast('已关闭欢迎卡片', '撤销', () => {
    d.welcome = true
    draw()
  })
}
actions.taskScope = (id, el, val) => {
  U.home['scope' + id] = val
  draw()
}
actions.timer = (id) => {
  const c = cardBy(id),
    t = clockFor(c)
  if (t.end) {
    t.left = Math.max(1, Math.ceil((t.end - Date.now()) / 1000))
    t.end = 0
  } else t.end = Date.now() + t.left * 1000
  draw()
}
actions.resetTimer = (id) =>
  confirmAction('重置专注时间？', '这段未完成的计时将清零，今日完成次数不变。', '重置', () => {
    const t = clockFor(cardBy(id))
    t.end = 0
    t.left = t.total
    draw()
  })
setInterval(() => {
  for (const [id, t] of Object.entries(d.clocks)) {
    if (!t.end) continue
    const n = Math.max(0, Math.ceil((t.end - Date.now()) / 1000))
    if (n === t.left) continue
    t.left = n
    if (!n) {
      t.count++
      t.end = 0
      t.left = t.total
      if (section === 'home') draw()
      toast('完成一段专注时间')
      continue
    }
    const display = $('[data-clock="' + id + '"]')
    if (display) {
      display.innerHTML = formatTime(n)
      $('[data-progress="' + id + '"]').style.setProperty('--fraction', 1 - n / t.total)
    }
  }
}, 500)
changes.habit = (el, id) => {
  find(d.habits, id).done = el.checked
  draw({ habit: id })
}
inputs.habit = (el) => {
  U.home.habit = el.value
  $('.submit', el.form).disabled = !el.value.trim()
}
submits.habit = ({ habit }) => {
  if (!habit.trim()) return
  d.habits.push({ id: uid(), title: habit.trim(), done: false })
  U.home.habit = ''
  draw({ focus: 'habit' })
  const l = $('[data-kind="habits"] .card-list')
  if (l) l.scrollTop = l.scrollHeight
}
actions.habitRemove = (id) => {
  const index = d.habits.findIndex((x) => x.id === id),
    h = remove(d.habits, id)
  draw()
  toast('已移除「' + h.title + '」', '撤销', () => {
    d.habits.splice(index, 0, h)
    draw()
  })
}

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.home = (k) => {
  const cmd = {
    quick: 'quickMenu',
    switch: 'switch',
    notifications: 'alerts',
    command: 'command',
    capture: 'capture',
    'open-tab': 'openTab',
    focus: 'focus',
    edit: 'boardEdit',
    return: 'dismissWelcome',
  }
  if (k === 'return') return
  if (cmd[k]) {
    trigger(cmd[k], anchor(cmd[k]))
    return
  }
  if (k === 'keyboard' || k === 'hover') {
    const el = anchor(k === 'keyboard' ? 'boardEdit' : 'allNotes')
    focusEl(el)
    el.classList.add(k === 'keyboard' ? 'demo-focus' : 'demo-hover')
    el.addEventListener('blur', () => el.classList.remove('demo-focus', 'demo-hover'), { once: true })
    return
  }
  const task = d.board.find((x) => x.type === 'tasks' && !x.hidden)
  const focus = d.board.find((x) => x.type === 'focus' && !x.hidden)
  if (k === 'today' && task) {
    U.home['scope' + task.id] = 'today'
    draw()
    return
  }
  if (k === 'habits') {
    $('[data-kind=habits]')?.scrollIntoView({ block: 'center' })
    return
  }
  if (['timer', 'pause', 'reset-timer'].includes(k) && focus) {
    const c = clockFor(focus)
    c.left = c.total - 8
    c.end = k === 'timer' ? Date.now() + c.left * 1000 : 0
    draw()
    $('[data-kind=focus]').scrollIntoView({ block: 'nearest' })
    if (k === 'reset-timer') actions.resetTimer(focus.id)
    return
  }
  startEdit()
  if (['backup', 'invalid', 'reset'].includes(k)) {
    draw()
    if (k === 'reset') actions.boardReset()
    else actions.backup(k)
    return
  }
  if (['hidden', 'catalog-restore', 'leave'].includes(k) && task) cardBy(task.id).hidden = true
  draw()
  if (k === 'config' && task) {
    focusEl(anchor('config:' + task.id))
    actions.config(task.id)
    return
  }
  if (k === 'leave') {
    nav('notes')
    return
  }
  if (['catalog', 'input', 'catalog-filter', 'catalog-empty', 'params', 'catalog-restore'].includes(k))
    openCatalog(
      { input: '任务', 'catalog-filter': '专注', 'catalog-empty': '未安装的卡片名称', 'catalog-restore': '任务' }[
        k
      ] || '',
      k === 'params' ? 'focus' : '',
    )
}
