'use strict'

// 布局草稿与离开保护
function startEdit() {
  U.home.draft ??= clone(d.board)
}
function saveBoard() {
  if (offline) {
    confirmAction('布局尚未保存', '当前模拟连接已中断，修改保留在草稿里。', '重新连接', () => {
      offline = false
      draw()
      toast('已恢复连接，请重新保存')
    })
    return false
  }
  if (!U.home.draft) return true
  d.board = clone(U.home.draft)
  for (const c of d.board)
    if (c.type === 'focus' && d.clocks[c.id] && d.clocks[c.id].total !== c.minutes * 60) delete d.clocks[c.id]
  U.home.draft = null
  d.events.unshift('保存工作台布局')
  return true
}
beforeLeave.home = (fn) => {
  if (!boardDirty()) {
    U.home.draft = null
    return true
  }
  const dlg = modal(
    '保存工作台布局的修改？',
    '<p>还有未保存的卡片更改。放弃后，布局会回到本次编辑前的状态。</p>',
    B('继续编辑', 'close', '', '', 'autofocus') +
      B('放弃并离开', 'boardAbandon', '', 'danger') +
      B('保存并离开', 'boardGo', '', 'primary'),
    { key: 'leave', width: 490 },
  )
  actions.boardAbandon = () => {
    U.home.draft = null
    closeDialog(dlg)
    fn()
  }
  actions.boardGo = () => {
    closeDialog(dlg)
    if (saveBoard()) fn()
  }
  return false
}
actions.boardEdit = () => {
  startEdit()
  draw({ focus: 'catalog' })
}
actions.boardCancel = () => {
  U.home.draft = null
  draw({ focus: 'boardEdit' })
}
actions.boardSave = () => {
  if (saveBoard()) {
    draw({ focus: 'boardEdit' })
    toast('布局已保存')
  }
}
actions.boardReset = () =>
  confirmAction(
    '恢复默认布局？',
    '把默认卡片放入当前草稿。保存布局后生效，取消本轮编辑可撤回。',
    '恢复默认布局',
    () => {
      U.home.draft = defaultBoard()
      draw()
    },
  )
actions.boardExport = () =>
  saveFile('工作台布局.json', JSON.stringify({ format: 'huhu-p2', cards: dashboard() }, null, 2))
function checkedLayout(input) {
  const raw = JSON.parse(input)
  if (raw.format !== 'huhu-p2' || !Array.isArray(raw.cards) || !raw.cards.length || raw.cards.length > 36)
    throw Error('布局文件无效')
  const kinds = new Set()
  return raw.cards.map((c) => {
    if (
      !c ||
      typeof c.type !== 'string' ||
      !Object.hasOwn(cardTypes, c.type) ||
      typeof c.title !== 'string' ||
      !c.title.trim() ||
      c.title.length > 80 ||
      (!cardTypes[c.type][6] && kinds.has(c.type))
    )
      throw Error('卡片定义无效')
    if (!Number.isInteger(c.w) || c.w < 2 || c.w > 6 || !Number.isInteger(c.h) || c.h < 1 || c.h > 6)
      throw Error('卡片尺寸无效')
    kinds.add(c.type)
    const next = { ...newCard(c.type), title: c.title, w: c.w, h: c.h }
    if (c.hidden) next.hidden = true
    if (typeof c.folder === 'string') next.folder = c.folder
    if (c.filter === 'today' || c.filter === 'all') next.filter = c.filter
    if (Number.isInteger(c.count) && c.count >= 1 && c.count <= 12) next.count = c.count
    if (c.type === 'focus' && Number.isInteger(c.minutes) && c.minutes >= 1 && c.minutes <= 120)
      next.minutes = c.minutes
    return next
  })
}
actions.backup = (bad) => {
  let parsed
  const dlg = editor(
    '恢复布局备份',
    `<p class="sub">只读取你选择的演示布局。检查下方预览，再将它放入当前草稿。</p>
 <label class="field">布局备份文件（JSON）<input type="file" name="file" accept=".json,application/json"></label>
 <div class="actions">${B('使用样例', 'sampleBoard', '', 'compact')}${B('损坏样例', 'badBoard', '', 'compact')}</div><div id="layoutPreview"></div>`,
    () => {
      if (!parsed) return false
      U.home.draft = parsed
    },
    '恢复到草稿',
    { submitAttrs: 'disabled' },
  )
  const f = $('form', dlg)
  const read = (text) => {
    parsed = null
    $('.submit', f).disabled = true
    try {
      parsed = checkedLayout(text)
    } catch {}
    const preview = $('#layoutPreview', f)
    if (!parsed) {
      preview.innerHTML = callout('无法读取备份。请选用本原型导出的有效 JSON 文件，当前草稿未变。', 'error')
      return
    }
    preview.innerHTML = `<p class="sub">当前 ${dashboard().length} 张 → 备份 ${parsed.length} 张</p><div class="plain-list">${join(parsed, (c) => `<div class="between"><span class="trunc">${e(c.title)}</span><small>${c.hidden ? '隐藏' : c.w + ' × ' + c.h}</small></div>`)}</div>`
    $('.submit', f).disabled = false
  }
  f.elements.file.onchange = async (ev) => {
    const file = ev.target.files[0]
    if (file) {
      try {
        read(file.size > 200000 ? '' : await file.text())
      } catch {
        read('')
      }
    }
  }
  actions.sampleBoard = () => read(JSON.stringify({ format: 'huhu-p2', cards: defaultBoard().slice(0, 4) }))
  actions.badBoard = () => read('{bad')
  if (bad === 'invalid') read('')
}
actions.hideCard = (id) => {
  cardBy(id).hidden = true
  draw({ focus: 'catalogHidden' })
}
actions.cardMenu = (id, el) =>
  menu(
    el,
    M('设置', 'config:' + id, 'settings-2') +
      M('复制卡片', 'cardCopy:' + id, 'copy', '', '', !cardTypes[cardBy(id).type][6]) +
      M('隐藏', 'hideCard:' + id, 'eye-off') +
      M('移除卡片', 'cardDelete:' + id, 'trash-2', '', 'danger'),
  )
actions.cardCopy = (id) => {
  const c = cardBy(id)
  U.home.draft.push({ ...clone(c), title: c.title + ' · 副本', id: uid() })
  draw()
}
actions.cardDelete = (id) =>
  confirmAction(
    '移除「' + cardBy(id).title + '」？',
    '从布局草稿移除这张卡片，不删除它展示的记录。',
    '移除',
    () => {
      remove(U.home.draft, id)
      draw()
    },
    true,
  )
function moveCard(id, amount, resize = false, vertical = false) {
  const arr = U.home.draft,
    c = cardBy(id)
  if (resize) {
    if (vertical) c.h = Math.max(c.type === 'metrics' ? 1 : 2, Math.min(6, c.h + amount))
    else c.w = Math.min(6, Math.max(2, c.w + amount))
  } else {
    const shown = arr.filter((x) => !x.hidden),
      next = shown[shown.indexOf(c) + amount]
    if (!next) return
    const a = arr.indexOf(c),
      b = arr.indexOf(next)
    arr.splice(a, 1)
    arr.splice(b, 0, c)
  }
  draw({ focus: 'moveMenu:' + id })
  $('[data-card="' + id + '"]').scrollIntoView({ block: 'nearest' })
  announce(c.title + '，位置 ' + (arr.indexOf(c) + 1) + '，' + c.w + ' 列 ' + c.h + ' 行')
}
actions.cardUp = (id) => moveCard(id, -1)
actions.cardDown = (id) => moveCard(id, 1)
actions.moveMenu = (id, el) =>
  menu(
    el,
    M('上移', 'cardUp:' + id, 'arrow-up') +
      M('下移', 'cardDown:' + id, 'arrow-down') +
      M('调整卡片尺寸', 'config:' + id, 'maximize-2'),
  )
actions.config = (id) => {
  const c = cardBy(id),
    isTask = c.type === 'tasks',
    isNotes = c.type === 'notes',
    isFocus = c.type === 'focus'
  const dims =
    sel('宽度（列）', 'w', [2, 3, 4, 5, 6], c.w) +
    sel('高度（行）', 'h', c.type === 'metrics' ? [1, 2, 3, 4, 5, 6] : [2, 3, 4, 5, 6], c.h)
  const dlg = modal(
    '设置卡片 · ' + c.title,
    `<div class="stack">
 ${field('卡片标题', 'title', c.title, 'text', 'required maxlength="80" autofocus')}
 <div class="formgrid">${dims}</div>
 ${isTask ? sel('默认范围', 'filter', { all: '全部', today: '今天' }, c.filter || 'all') : ''}
 ${isTask || isNotes ? sel('文件夹', 'folder', [['', '全部文件夹'], ...(isTask ? d.folders : d.dirs)], c.folder) + field('显示条数', 'count', c.count || (isTask ? 5 : 4), 'number', 'min="1" max="12" required') : ''}
 ${isFocus ? field('每次专注（分钟）', 'minutes', c.minutes || 25, 'number', 'min="1" max="120" required') : ''}
 <small>更改会保留在布局草稿中。保存布局后生效。</small></div>`,
    B('恢复推荐尺寸', 'recommend', '', 'ghost') + '<span class="grow"></span>' + submit('完成'),
    {
      submit: () => closeDialog(dlg),
      exit: () => f.reportValidity(),
    },
  )
  const f = $('form', dlg),
    original = clone(c)
  function sync() {
    const v = formData(f)
    f.elements.title.setCustomValidity(v.title.trim() ? '' : '请填写卡片标题。')
    if (!f.checkValidity()) return
    for (const [k, value] of Object.entries(v)) {
      const item = ['w', 'h', 'minutes', 'count'].includes(k) ? Number(value) : value.trim()
      if (
        !(k in original) &&
        ((k === 'folder' && !value) ||
          (k === 'filter' && item === 'all') ||
          (k === 'count' && item === (isTask ? 5 : 4)))
      )
        delete c[k]
      else c[k] = item
    }
    if (isTask && c.filter !== original.filter) delete U.home['scope' + id]
    draw()
  }
  f.oninput = sync
  actions.recommend = () => {
    f.elements.w.value = cardTypes[c.type][4]
    f.elements.h.value = cardTypes[c.type][5]
    sync()
  }
}
function openCatalog(query = '', flip = '', onlyHidden = false) {
  startEdit()
  if (!$('.hu-dashboard-toolbar')) draw()
  const sources = [...new Set(Object.values(cardTypes).map((c) => c[3]))]
  const dlg = modal(
    '添加卡片',
    `<div class="catalog-filters">${search('搜索卡片', 'catalogQuery', query, 'autofocus')}<select aria-label="卡片来源" data-change="catalogSource">${opts([['', '所有来源'], ['hidden', '已隐藏'], ...sources], onlyHidden ? 'hidden' : '')}</select></div><div id="catalogList" class="catalog-grid"></div>`,
    '<small id="catalogCount"></small><div class="grow"></div>' + B('完成', 'close', '', 'primary'),
    { width: 780, cls: 'catalog' },
  )
  const queryEl = $('input', dlg),
    scope = $('select', dlg),
    grid = $('#catalogList', dlg)
  let turned = flip
  function render() {
    const list = []
    for (const [k, [name, g, text, source, w, h, multi]] of Object.entries(cardTypes)) {
      const all = dashboard().filter((c) => c.type === k),
        hidden = all.filter((c) => c.hidden)
      const common = name + source + text
      if (
        (scope.value && scope.value !== 'hidden' && scope.value !== source) ||
        (!has(common, queryEl.value) && !all.some((c) => has(c.title, queryEl.value)))
      )
        continue
      if (scope.value !== 'hidden' && (!hidden.length || multi))
        list.push([k, null, all.filter((c) => !c.hidden).length])
      for (const x of hidden) list.push([k, x, 0])
    }
    grid.innerHTML =
      join(list, ([k, c, n]) => {
        const [t, g, desc, src, w, h, multi] = cardTypes[k],
          name = c?.title || t,
          uid = c?.id || k,
          back = turned === uid
        const add = c ? '恢复' : n ? (multi ? '再添加一个' : '已添加') : '添加'
        const option =
          k === 'focus'
            ? '时长、标题与尺寸'
            : k === 'tasks'
              ? '文件夹、范围和显示条数'
              : k === 'notes'
                ? '文件夹和显示条数'
                : '标题与卡片尺寸'
        const disabled = (n && !multi) || !enabled(k)
        return `<article class="catalog-item">
   <div class="flip ${back ? 'back' : ''}">
   <button type="button" class="flip-face" data-a="flip:${uid}" aria-label="查看 ${e(name)} 的参数" ${back ? 'inert' : ''}><span class="flex">${tile(g, 'hot')}${e(name)}</span><span class="sub">${e(desc)}</span><small>${e(src)} · ${w} × ${h}</small></button>
   <button type="button" class="flip-face reverse" data-a="flip:${uid}" aria-label="返回 ${e(name)} 正面" ${back ? '' : 'inert'}><strong>${e(name)} · 参数</strong><span class="sub">${option}</span><small>${multi ? '可添加多个' : '单实例'} · 推荐 ${w} × ${h}</small></button></div>
   <div class="card-tail">${B(back ? '返回' : '参数', 'flip:' + uid, 'rotate-ccw', 'mini ghost')}${B(!enabled(k) ? '插件已停用' : add, 'addCard:' + k + ':' + (c?.id || ''), disabled ? '' : 'plus', 'compact', dis(disabled))}</div></article>`
      }) ||
      `<div class="wide">${empty('search', '没有匹配的卡片', '调整名称或来源后再试。', B('清除筛选', 'clearCatalog', '', 'compact'))}</div>`
    $('#catalogCount').textContent = list.length + ' 张卡片'
  }
  actions.flip = (id, el) => {
    if (getSelection()?.toString() && el.contains(getSelection().anchorNode)) return
    const target = el.closest('.catalog-item'),
      face = $('.flip', target)
    const after = !face.classList.contains('back')
    turned = after ? id : ''
    face.classList.toggle('back', after)
    const sides = $$('.flip-face', face)
    sides[0].inert = after
    sides[1].inert = !after
    const btn = $('.card-tail button', target)
    btn.innerHTML = svg('rotate-ccw') + (after ? '返回' : '参数')
    focusEl(el === btn ? btn : sides[Number(after)])
  }
  actions.clearCatalog = () => {
    queryEl.value = ''
    scope.value = ''
    render()
    queryEl.focus()
  }
  actions.addCard = (k, el, id) => {
    const c = id ? cardBy(id) : newCard(k)
    if (id) delete c.hidden
    else U.home.draft.push(c)
    closeDialog(dlg)
    draw({ focus: 'moveMenu:' + c.id })
    $('[data-card="' + c.id + '"]').scrollIntoView({ block: 'nearest' })
    toast('已' + (id ? '恢复' : '添加') + '「' + c.title + '」')
  }
  inputs.catalogQuery = changes.catalogSource = render
  render()
  if (flip) $('.flip.back')?.scrollIntoView({ block: 'nearest' })
}
actions.catalog = () => openCatalog()
actions.catalogHidden = () => openCatalog('', '', true)
// 支持鼠标、长按和键盘移动。手势没有提交时，Esc 保留原顺序。
let gesture = null,
  suppress = false
document.addEventListener('pointerdown', (ev) => {
  const el = ev.target.closest('[data-grip],[data-size]')
  if (!el || ev.button !== 0) return
  const w = el.closest('.widget'),
    id = w.dataset.card,
    c = cardBy(id)
  const g = (gesture = {
    id,
    c,
    w,
    el,
    x: ev.clientX,
    y: ev.clientY,
    resize: !!el.dataset.size,
    start: Date.now(),
    touch: ev.pointerType === 'touch',
    pointer: ev.pointerId,
    board: $('.board'),
    drag: false,
  })
  el.setPointerCapture(ev.pointerId)
  g.origin = clone(c)
})
document.addEventListener('pointermove', (ev) => {
  const g = gesture
  if (!g || ev.pointerId !== g.pointer) return
  const dx = ev.clientX - g.x,
    dy = ev.clientY - g.y
  if ((!g.drag && Math.hypot(dx, dy) < 6) || (g.touch && Date.now() - g.start < 270)) return
  g.drag = true
  g.w.classList.add('dragged')
  const scroller = $('.hu-home-content')
  const bounds = scroller.getBoundingClientRect()
  if (ev.clientY > bounds.bottom - 46) scroller.scrollTop += 13
  if (ev.clientY < bounds.top + 44) scroller.scrollTop -= 13
  if (g.resize) {
    g.width = Math.min(6, Math.max(2, g.origin.w + Math.round(dx / ((g.board.offsetWidth + 12) / 6))))
    g.height = Math.min(6, Math.max(g.c.type === 'metrics' ? 1 : 2, g.origin.h + Math.round(dy / 112)))
    g.w.style.setProperty('--w', g.width)
    g.w.style.setProperty('--rows', g.height)
  } else {
    g.target?.classList.remove('drop')
    g.target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.widget')
    if (g.target !== g.w) g.target?.classList.add('drop')
  }
})
function endGesture(cancel = false) {
  const g = gesture
  if (!g) return
  gesture = null
  if (!g.drag) return
  g.w.classList.remove('dragged')
  g.target?.classList.remove('drop')
  suppress = true
  setTimeout(() => (suppress = false), 30)
  if (!cancel) {
    if (g.resize) {
      g.c.w = g.width
      g.c.h = g.height
    } else if (g.target && g.target !== g.w) {
      const a = U.home.draft,
        i = a.indexOf(g.c),
        j = a.indexOf(cardBy(g.target.dataset.card))
      a.splice(i, 1)
      a.splice(j, 0, g.c)
    }
  }
  draw({ focus: 'moveMenu:' + g.id })
}
document.addEventListener('pointerup', () => endGesture())
document.addEventListener('pointercancel', () => endGesture(true))
document.addEventListener(
  'click',
  (ev) => {
    if (suppress) {
      ev.stopImmediatePropagation()
      ev.preventDefault()
    }
  },
  true,
)
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && gesture) {
    ev.preventDefault()
    endGesture(true)
    return
  }
  const id = ev.target.dataset.grip || ev.target.dataset.size
  if (!id || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) return
  ev.preventDefault()
  moveCard(
    id,
    ['ArrowLeft', 'ArrowUp'].includes(ev.key) ? -1 : 1,
    ev.shiftKey || !!ev.target.dataset.size,
    ['ArrowUp', 'ArrowDown'].includes(ev.key),
  )
})
