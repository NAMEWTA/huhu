'use strict'
// 标签保存递归分屏树。移动重接叶节点，居中交换两个会话，投放到边缘产生新的切分。
;(() => {
  const {
    current,
    desk,
    session,
    active: tab,
    pane,
    nodeAt,
    leaves,
    tabTitle,
    titleOf,
    icon,
    dot,
    locationOf,
    focusInput,
    choose,
    attach,
    hide,
    finish,
    online,
    machineOf,
  } = hc
  const all = () => leaves(tab()?.tree)
  function tabBar() {
    const r = current(),
      t = tab()
    return `<div class="hc-tabbar">
    ${I('panel-left', S.collapsed.homecli ? '展开工作区' : '收起工作区', 'subnav', 'compact desktop-only')}
    <div class="hc-tabs" role="group" aria-label="终端标签" data-scroll="hc-tabs-${r.id}">
    ${join(r.tabs, (tt) => {
      const p = pane(tt),
        s = session(p.sid),
        name = tabTitle(tt),
        nodes = leaves(tt.tree)
      return `<div class="hc-tab${active(tt === t)}" data-hc-tab="${tt.id}" draggable="true">
        <button class="hc-tab-btn" type="button" data-a="hcTab:${tt.id}" ${press(tt === t)} ${titleAttr(name + ' · ' + s.cwd)}>
          ${icon(s.kind, 15)}<span class="hc-tab-text trunc">${e(name)}</span>
          ${nodes.length > 1 ? badge(nodes.length) : s.state === 'waiting' ? dot('waiting') : ''}
        </button>${I('x', '关闭标签 ' + name, 'hcCloseTab:' + tt.id, 'mini')}
      </div>`
    })}
    </div>
    ${I('plus', '新建会话', 'sessionNew', 'compact') + I('chevron-down', '快速启动', 'hcLaunchMenu', 'compact') + I('ellipsis', '标签操作', 'hcTabMenu', 'compact')}
  </div>`
  }
  function tree(node, t) {
    if (node.axis) {
      return `<div class="hc-split hc-axis-${node.axis}" data-hc-split="${node.id}" style="--share:${node.ratio}%">
      ${tree(node.a, t)}
      <div class="hc-divider" data-hc-divider="${node.id}" tabindex="0" role="separator" aria-label="调整分屏比例"
        aria-valuemin="15" aria-valuemax="85" aria-valuenow="${node.ratio}" aria-orientation="${node.axis === 'x' ? 'vertical' : 'horizontal'}"></div>
      ${tree(node.b, t)}</div>`
    }
    const s = session(node.sid),
      z = !!t.zoom,
      multi = leaves(t.tree).length > 1
    return `<section class="hc-pane${t.focus === node.id ? ' is-focused' : ''}" data-hc-pane="${node.id}" data-session="${s.id}" aria-label="${e(titleOf(node))}">
    <div class="hc-pane-head" draggable="true" data-hc-header="${node.id}">
      <button type="button" data-a="hcFocus:${node.id}" ${titleAttr(titleOf(node) + ' · ' + hc.status(s))}>
        ${dot(hc.classOf(s))}<span class="trunc">${e(titleOf(node))}</span>
      </button>
      <div class="hc-pane-actions">
        ${I('columns-2', '向右分屏', 'hcLaunchMenu:right:' + node.id, 'mini hc-split-btn')}
        ${I('rows-2', '向下分屏', 'hcLaunchMenu:down:' + node.id, 'mini hc-split-btn')}
        ${multi ? I(z ? 'minimize' : 'maximize', z ? '还原分屏' : '放大窗格', 'hcZoom:' + node.id, 'mini', press(z)) : ''}
        ${I('ellipsis', '窗格操作', 'hcPaneMenu:' + node.id, 'mini')}
        ${I('x', '关闭窗格 ' + titleOf(node), 'hcClosePane:' + node.id, 'mini')}
      </div>
    </div>
    ${hc.consoleBody(s)}
  </section>`
  }
  function canvas() {
    const r = current(),
      t = tab()
    if (!online(machineOf(r)))
      return empty(
        'wifi-off',
        '工作目录暂时离线',
        '保留当前标签和输入内容。重新连接后可以继续。',
        B('机器管理', 'machines', 'server'),
      )
    if (!t) {
      const n = hc.hiddenViews(r).length
      return empty(
        'square-terminal',
        n ? '视图已收起' : '在这里开始工作',
        n ? n + ' 个会话仍在运行。' : r.dir,
        `<div class="center wrap">
      ${n ? B('恢复视图', 'hcRestoreViews:' + r.id, 'panels-top-left', 'primary') : B('新建会话', 'sessionNew', 'plus', 'primary')}
      ${B('打开 Shell', 'hcShell', 'terminal') + B('查看历史', 'hcOpenHistory', 'history')}</div>`,
      )
    }
    return `<div class="hc-canvas" data-scroll="hc-canvas-${t.id}">${tree(t.zoom ? pane(t) : t.tree, t)}</div>`
  }
  actions.hcTab = (id) => {
    const t = find(current().tabs, id)
    choose(current(), t)
    draw()
    focusInput()
  }
  actions.hcFocus = (id) => {
    const t = tab(),
      p = nodeAt(t.tree, id)
    choose(current(), t, p)
    draw()
    focusInput()
  }
  actions.hcZoom = (id) => {
    const t = tab()
    t.zoom = t.zoom ? '' : id
    actions.hcFocus(id)
  }
  actions.hcTabMenu = (id, el) => {
    const r = current(),
      t = find(r.tabs, id) || tab(),
      i = r.tabs.indexOf(t)
    menu(
      el,
      M('新建会话', 'sessionNew', 'plus') +
        M('新建 Shell', 'hcShell', 'terminal') +
        (t
          ? '<hr>' +
            M('重命名标签', 'hcTabName:' + t.id, 'pencil') +
            M('向左移动标签', 'hcTabMove:' + t.id + ':-1', 'arrow-left', '', '', i === 0) +
            M('向右移动标签', 'hcTabMove:' + t.id + ':1', 'arrow-right', '', '', i === r.tabs.length - 1) +
            M('收起标签', 'hcHideTab:' + t.id, 'panel-top-close') +
            M('关闭标签…', 'hcCloseTab:' + t.id, 'x')
          : '') +
        '<hr>' +
        M('全部会话', 'sessions', 'panels-top-left') +
        M('工作区命令', 'hcCommands', 'command', 'Alt K'),
    )
  }
  actions.hcTabName = (id) => {
    const t = find(current().tabs, id)
    editor(
      '重命名标签',
      field(
        '标签名称',
        'name',
        t.name,
        'text',
        'autofocus maxlength="100" placeholder="' + e(titleOf(pane(t))) + '"',
        '留空后跟随焦点窗格。',
      ),
      (v) => {
        t.name = v.name.trim()
      },
    )
  }
  function moveTab(id, index) {
    const r = current(),
      t = remove(r.tabs, id)
    r.tabs.splice(Math.min(r.tabs.length, Math.max(0, index)), 0, t)
    draw({ focus: 'hcTab:' + id })
  }
  actions.hcTabMove = (id, el, inc) => moveTab(id, current().tabs.findIndex((t) => t.id === id) + Number(inc))
  actions.hcPaneMenu = (id, el) => {
    const p = nodeAt(tab().tree, id),
      s = session(p.sid),
      multi = all().length > 1
    menu(
      el,
      join(Object.entries(hc.directions), ([side, name]) =>
        M(name + '…', 'hcLaunchMenu:' + side + ':' + id, 'arrow-' + side),
      ) +
        (multi
          ? M(tab().zoom ? '还原分屏' : '放大窗格', 'hcZoom:' + id, 'maximize') +
            M('移动或交换…', 'hcArrange:' + id, 'arrow-right-left') +
            M('移到新标签', 'hcSeparate:' + id, 'panels-top-left')
          : '') +
        M('重命名窗格', 'hcPaneName:' + id, 'pencil') +
        (s.kind !== 'shell'
          ? M('派发子任务', 'hcChild:' + s.id, 'workflow') + M('查看会话记录', 'hcRecordFor:' + s.id, 'history')
          : '') +
        M('清屏', 'hcClear:' + s.id, 'square', 'Ctrl L') +
        M('复制终端地址', 'hcCopyAddress:' + s.id, 'copy', hc.address(s)) +
        '<hr>' +
        M('收起视图', 'hcHide:' + s.id, 'panel-top-close') +
        M('关闭窗格…', 'hcClosePane:' + id, 'x') +
        M('结束会话…', 'endSession:' + s.id, 'power', '', 'danger'),
      238,
    )
  }
  actions.hcPaneName = (id) => {
    const p = nodeAt(tab().tree, id)
    editor(
      '重命名窗格',
      field(
        '窗格名称',
        'name',
        p.name,
        'text',
        'autofocus maxlength="100" placeholder="' + e(session(p.sid).title) + '"',
        '留空时显示会话名称。',
      ),
      (v) => {
        p.name = v.name.trim()
      },
    )
  }
  function arrange(from, to, side) {
    if (from === to) return
    const t = tab(),
      p = nodeAt(t.tree, from),
      q = nodeAt(t.tree, to)
    if (!p || !q) return
    if (side === 'swap') {
      ;[p.sid, q.sid] = [q.sid, p.sid]
      ;[p.name, q.name] = [q.name, p.name]
      choose(current(), t, q)
    } else {
      const s = session(p.sid)
      hide(s)
      attach(s, side, to)
      pane().name = p.name
    }
    draw()
    focusInput()
  }
  actions.hcArrange = (id) =>
    editor(
      '移动或交换窗格',
      sel(
        '目标窗格',
        'target',
        all()
          .filter((p) => p.id !== id)
          .map((p) => [p.id, titleOf(p)]),
      ) +
        sel('放置方式', 'side', {
          swap: '交换位置',
          left: '放到左侧',
          right: '放到右侧',
          up: '放到上方',
          down: '放到下方',
        }),
      (v) => () => arrange(id, v.target, v.side),
      '应用',
    )
  actions.hcSeparate = (id) => {
    const p = nodeAt(tab().tree, id),
      s = session(p.sid)
    hide(s)
    attach(s)
    pane().name = p.name
    draw()
    focusInput()
  }
  actions.hcHide = (id) => {
    const s = session(id)
    hc.park(s)
    draw()
    hc.refreshBrowser()
    toast('视图已收起，会话继续运行。', '重新打开', () => {
      if (session(id)) actions.hcKeep(id)
    })
  }
  actions.hcHideTab = (id) => {
    const r = current(),
      t = find(r.tabs, id)
    hc.parkTab(r, t)
    draw()
    toast('已收起标签，会话继续运行。', '全部会话', () => actions.sessions())
  }
  // 关闭视图、结束进程和历史记录是三件独立的事。只列出用户选中的叶节点。
  function closeViews(title, list, allowHide = true) {
    if (!list.length) return
    const hidden = () => {
      closeDialog()
      const loc = locationOf(list[0])
      if (loc && leaves(loc.t.tree).length === list.length) hc.parkTab(loc.r, loc.t)
      else list.forEach(hc.park)
      draw()
      hc.refreshBrowser()
    }
    const end = () => {
      closeLayers()
      for (const s of list) finish(s)
      draw()
      toast(
        '已结束 ' + list.length + ' 个会话。' + (list.some((s) => s.record) ? 'Agent 对话保留在历史中。' : ''),
      )
    }
    const dlg = modal(
      title,
      `<div class="stack">
    <p>${allowHide ? '收起后会话继续运行，可从「全部会话」找回。' : ''}结束后会清除终端缓冲和未发送的输入，保留已记录的 Agent 对话。</p>
    <div class="group">${join(list, (s) => setting(s.title, hc.address(s) + ' · ' + s.cwd, badge(hc.status(s))))}</div></div>`,
      B('取消', 'close', '', '', 'autofocus') +
        (allowHide ? '<button type="button" class="btn" data-hide>仅收起</button>' : '') +
        `<button type="button" class="btn destructive" data-end ${dis(list.some((s) => !online(hostOf(s))))}>结束${list.length > 1 ? ' ' + list.length + ' 个' : ''}会话</button>`,
      { width: 490 },
    )
    $('[data-end]', dlg).addEventListener('click', end)
    $('[data-hide]', dlg)?.addEventListener('click', hidden)
  }
  const hostOf = (s) => hc.host(s.host)
  actions.hcCloseTab = (id) =>
    closeViews(
      '关闭标签？',
      leaves(find(current().tabs, id).tree).map((p) => session(p.sid)),
    )
  actions.hcClosePane = (id) => closeViews('关闭窗格？', [session(nodeAt(tab().tree, id).sid)])
  actions.endSession = (id) => closeViews('结束会话？', [session(id)], false)

  function applyResize(el, value) {
    if (el.hasAttribute('data-hc-width')) {
      const max = Math.max(270, Math.min(600, $('.hc-board').clientWidth - 318))
      const width = Math.min(max, Math.max(270, Math.round(value)))
      const r = current()
      if (desk().tool === 'changes' && r.changed === 'commits' && r.graph?.id) r.graph.width = width
      else desk().width = width
      $('.hc-board').style.setProperty('--inspector', width + 'px')
      el.setAttribute('aria-valuemax', max)
      el.setAttribute('aria-valuenow', width)
      return
    }
    const node = nodeAt(tab().tree, el.dataset.hcDivider)
    node.ratio = Math.min(85, Math.max(15, Math.round(value)))
    el.parentElement.style.setProperty('--share', node.ratio + '%')
    el.setAttribute('aria-valuenow', node.ratio)
  }
  const grip = '[data-hc-divider],[data-hc-width]'
  document.addEventListener('pointerdown', (ev) => {
    const el = ev.target.closest(grip)
    if (!el || ev.button !== 0) return
    ev.preventDefault()
    focusEl(el)
    const box = el.parentElement.getBoundingClientRect(),
      vertical = el.getAttribute('aria-orientation') === 'vertical'
    const move = (event) => {
      const n = el.hasAttribute('data-hc-width')
        ? box.right - event.clientX
        : 100 * (vertical ? (event.clientX - box.left) / box.width : (event.clientY - box.top) / box.height)
      applyResize(el, n)
    }
    el.setPointerCapture(ev.pointerId)
    el.addEventListener('pointermove', move)
    el.addEventListener('lostpointercapture', () => el.removeEventListener('pointermove', move), { once: true })
  })
  document.addEventListener('dblclick', (ev) => {
    const el = ev.target.closest(grip)
    if (el) return applyResize(el, el.hasAttribute('data-hc-width') ? 324 : 50)
    const header = ev.target.closest('[data-hc-header]')
    if (header && all().length > 1 && !ev.target.closest('.hc-pane-actions'))
      actions.hcZoom(header.dataset.hcHeader)
  })
  document.addEventListener('keydown', (ev) => {
    if (ev.defaultPrevented || section !== 'homecli' || topDialog() || pop || ev.isComposing) return
    const el = ev.target.closest(grip)
    if (el) {
      const step = el.hasAttribute('data-hc-width') ? -8 : 5
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[ev.key]
      if (delta) {
        ev.preventDefault()
        applyResize(el, Number(el.getAttribute('aria-valuenow')) + delta * step)
      }
      return
    }
    if (ev.altKey && !ev.ctrlKey && !ev.metaKey) {
      const key = ev.key.toLowerCase()
      const commands = { k: 'hcCommands', t: 'hcShell', n: 'sessionNew', h: 'hcOpenHistory', s: 'sessions' }
      if (Object.hasOwn(commands, key)) {
        ev.preventDefault()
        trigger(commands[key])
        return
      }
      if (key === 'z' && all().length > 1) {
        ev.preventDefault()
        actions.hcZoom(tab().focus)
        return
      }
      if (/^[1-9]$/.test(key) && current().tabs[+key - 1]) {
        ev.preventDefault()
        actions.hcTab(current().tabs[+key - 1].id)
        return
      }
      if (key.startsWith('arrow') && all().length > 1 && !tab().zoom) {
        const active = $('.hc-pane.is-focused'),
          a = active.getBoundingClientRect()
        const dir = key.slice(5),
          horizontal = ['right', 'left'].includes(dir),
          sign = ['up', 'left'].includes(dir) ? -1 : 1
        const candidates = $$('.hc-pane', app)
          .filter((n) => n !== active)
          .map((n) => {
            const b = n.getBoundingClientRect(),
              dx = (b.left + b.right - a.left - a.right) / 2,
              dy = (b.top + b.bottom - a.top - a.bottom) / 2
            return {
              id: n.dataset.hcPane,
              forward: sign * (horizontal ? dx : dy),
              side: Math.abs(horizontal ? dy : dx),
            }
          })
          .filter((n) => n.forward > 1)
          .sort((a, b) => a.forward + a.side - b.forward - b.side)
        ev.preventDefault()
        if (candidates[0]) actions.hcFocus(candidates[0].id)
        return
      }
    }
    if (ev.key === 'Escape' && !ev.target.matches('input,textarea,select')) {
      if (desk().open && $('.hc-board')?.clientWidth < 690) {
        ev.preventDefault()
        actions.hcToggleTools()
      } else if (tab()?.zoom) {
        ev.preventDefault()
        actions.hcZoom(tab().focus)
      }
    }
  })
  document.addEventListener('contextmenu', (ev) => {
    const el = ev.target.closest('[data-hc-header],[data-hc-tab],[data-hc-agent],[data-hc-history]')
    if (!el) return
    ev.preventDefault()
    if (el.dataset.hcHeader) actions.hcPaneMenu(el.dataset.hcHeader, el)
    if (el.dataset.hcTab) actions.hcTabMenu(el.dataset.hcTab, el)
    if (el.dataset.hcAgent) actions.hcSessionMenu(el.dataset.hcAgent, el)
    if (el.dataset.hcHistory) actions.hcHistMenu(el.dataset.hcHistory, el)
  })
  let drag
  function resetDrag() {
    drag = null
    for (const el of $$('[data-hc-drop]')) delete el.dataset.hcDrop
  }
  document.addEventListener('dragstart', (ev) => {
    const el = ev.target.closest(
      '[draggable="true"][data-hc-tab],[draggable="true"][data-hc-header],[draggable="true"][data-hc-history]',
    )
    if (!el) return
    drag = el.dataset.hcTab
      ? { type: 'tab', id: el.dataset.hcTab }
      : el.dataset.hcHeader
        ? { type: 'pane', id: el.dataset.hcHeader }
        : { type: 'history', id: el.dataset.hcHistory }
    ev.dataTransfer.effectAllowed = drag.type === 'history' ? 'copy' : 'move'
    ev.dataTransfer.setData('text/plain', drag.type === 'history' ? hc.record(drag.id).title : 'Huhu')
  })
  document.addEventListener('dragover', (ev) => {
    if (!drag) return
    const target = ev.target.closest(
      drag.type === 'tab' ? '[data-hc-tab]' : '[data-hc-pane],.hc-tabbar,.hc-terminal-empty',
    )
    for (const el of $$('[data-hc-drop]')) if (el !== target) delete el.dataset.hcDrop
    if (!target || (drag.type === 'pane' && drag.id === target.dataset.hcPane)) return
    ev.preventDefault()
    const box = target.getBoundingClientRect(),
      x = (ev.clientX - box.left) / box.width,
      y = (ev.clientY - box.top) / box.height
    const edge = Math.min(x, 1 - x, y, 1 - y)
    const dir =
      edge > 0.27
        ? drag.type === 'pane'
          ? 'swap'
          : 'tab'
        : edge === x
          ? 'left'
          : edge === 1 - x
            ? 'right'
            : edge === y
              ? 'up'
              : 'down'
    target.dataset.hcDrop = target.dataset.hcTab ? 'move' : target.dataset.hcPane ? dir : 'tab'
    ev.dataTransfer.dropEffect = drag.type === 'history' ? 'copy' : 'move'
  })
  document.addEventListener('drop', (ev) => {
    if (!drag) return
    const { type, id } = drag,
      target = ev.target.closest('[data-hc-drop]'),
      side = target?.dataset.hcDrop
    resetDrag()
    ev.preventDefault()
    if (!target) return
    if (type === 'tab')
      return moveTab(
        id,
        current().tabs.findIndex((t) => t.id === target.dataset.hcTab),
      )
    if (type === 'pane') {
      if (side === 'tab') {
        if (all().length > 1) actions.hcSeparate(id)
      } else arrange(id, target.dataset.hcPane, side)
    } else hc.reopen(id, 'resume', side, target.dataset.hcPane)
  })
  document.addEventListener('dragend', resetDrag)
  Object.assign(hc, { tabBar, canvas, arrange })
})()
