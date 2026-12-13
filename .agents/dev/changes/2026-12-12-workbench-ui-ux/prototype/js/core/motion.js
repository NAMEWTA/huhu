'use strict'

// 只跟踪原型里的可见标记。业务提交、焦点和离开保护不等待动画。
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const canMove = () => root.dataset.reduce !== 'true' && !reducedMotion.matches && !!Element.prototype.animate
const motionStyle = getComputedStyle(root)
const motionNumber = (name) => parseFloat(motionStyle.getPropertyValue('--motion-' + name))
const easing = (name) => motionStyle.getPropertyValue('--ease-' + name).trim()
const effects = new Set()
function trackEffect(effect) {
  effects.add(effect)
  const clear = () => effects.delete(effect)
  effect.finished.then(clear, clear)
  return effect
}
function playMotion(node, frames, time = 'enter', curve = 'out', extra = {}) {
  if (!node || !canMove()) return
  return trackEffect(node.animate(frames, {
    duration: typeof time === 'number' ? time : motionNumber(time),
    easing: curve === 'linear' ? curve : easing(curve),
    ...extra,
  }))
}
function stopMotion() {
  for (const effect of effects) effect.cancel()
  effects.clear()
  $('#motion-overlay').replaceChildren()
  clearLight()
}
function showChange(node, offset = '0, 5px', delay = 0) {
  playMotion(node, [
    { opacity: .35, transform: 'translate(' + offset + ')' },
    { opacity: 1, transform: 'none' },
  ], 'enter', 'out', { delay, fill: 'backwards' })
}

// draw 会重建外壳。只读旧选择块的当前可见坐标，快速换项能从移动途中接续。
function selectionPositions() {
  const map = new Map()
  for (const mark of $$('.selection-mark', app)) {
    const parent = mark.parentElement
    const rect = mark.getBoundingClientRect()
    if (!rect.width) continue
    const key = parent.dataset.rail ? 'rail' : section + '/' + parent.parentElement.dataset.switch
    map.set(key, { mark, rect, group: mark.closest('.rail-group')?.dataset.scroll, id: inputId(parent) })
  }
  return map
}
function beforeMotion(opt) {
  clearLight()
  $('#motion-overlay').replaceChildren()
  const main = $('#main', app)
  if (!canMove() || !main) return
  return {
    page: main.dataset.page,
    selection: selectionPositions(),
    counts: new Map($$('[data-count]', main).map((el) => [el.dataset.count, el.textContent])),
    detail: $('.detail', main)?.dataset.target,
    history: $('.hc-detail', main)?.dataset.scroll,
    agentStates: new Map($$('.hc-agent-row', main).map((row) => [row.dataset.branch, row.dataset.state])),
    health: $('.check-tree', main)?.dataset.phase,
    waitHeight: $('.check-wait', main)?.getBoundingClientRect().height || 0,
    rows: opt.agentFold && new Map($$('.hc-agent-row', main).map((el) => [el.dataset.branch, el.getBoundingClientRect().top])),
  }
}
function afterMotion(old, opt) {
  const main = $('#main', app)
  if (!canMove() || !main) return
  if (old) {
    for (const [key, { mark, rect, group, id }] of selectionPositions()) {
      const from = old.selection.get(key)
      if (!from || from.id === id || (key !== 'rail' && old.page !== section)) continue
      const dx = from.rect.x - rect.x, dy = from.rect.y - rect.y
      // 相隔很远的图标之间没有可经过的连续轨道。
      if (from.group !== group || Math.abs(dy) > rect.height * 4 || Math.abs(dx) > 360) {
        showChange(mark, '0, ' + Math.sign(dy) * 6 + 'px')
        continue
      }
      mark.style.transformOrigin = 'left center'
      playMotion(mark, [
        { transform: `translate(${dx}px, ${dy}px) scaleX(${from.rect.width / rect.width})` },
        { transform: 'none' },
      ], 'move')
    }
  }
  for (const row of $$('.hc-agent-row', main)) {
    if (old?.agentStates.get(row.dataset.branch) !== row.dataset.state) row.classList.add('arrived')
  }
  if (!old || old.page !== section) {
    if (old) showChange(main.firstElementChild, '0, 4px')
    return
  }
  for (const el of $$('[data-count]', main)) {
    const value = old.counts.get(el.dataset.count)
    if (value !== undefined && value !== el.textContent) showChange(el, '0, 6px')
  }
  const detail = $('.detail', main)
  if (detail && old.detail !== detail.dataset.target) showChange(detail, '12px, 0')
  if (!detail && old.detail && narrow()) showChange($('.page-body', main), '-12px, 0')
  const historyDetail = $('.hc-detail', main)
  if (historyDetail && historyDetail.dataset.scroll !== old.history) showChange(historyDetail, '12px, 0')
  if (!historyDetail && old.history) showChange($('.hc-hist-top', main), '-8px, 0')
  if (opt.task) {
    for (const btn of $$('.check-task', main)) {
      if (btn.dataset.a === 'taskToggle:' + opt.task) btn.classList.add('mark-change')
    }
  }
  if (opt.habit) findControl('habit:' + opt.habit)?.closest('.habit')?.classList.add('mark-change')
  const tree = $('.check-tree', main)
  const phaseChanged = tree && old.health !== tree.dataset.phase
  if (phaseChanged) {
    tree.classList.add('arrived')
    const cells = $$('.check-wait', tree)
    const height = cells[0]?.getBoundingClientRect().height || 0
    if (height !== old.waitHeight) {
      for (const cell of cells)
        playMotion(cell, [{ height: old.waitHeight + 'px' }, { height: height + 'px' }], 'move')
    }
    $$('.branch-result', tree).forEach((el, index) => showChange(el, '0, 4px', motionNumber('stagger') * index))
    showChange($('.health-state', tree))
  }
  if (opt.agentFold) {
    const branches = $$('[data-branch]', main)
    const positions = branches.map((el) => el.getBoundingClientRect().top)
    branches.forEach((el, index) => {
      const y = old.rows.get(el.dataset.branch)
      if (y === undefined) showChange(el, '0, -6px')
      else if (Math.abs(y - positions[index]) > 1)
        playMotion(el, [{ transform: 'translateY(' + (y - positions[index]) + 'px)' }, { transform: 'none' }], 'move')
    })
  }
}

// 头像以首字为唯一可见内容。绝不复制账号表单、密码、旧详情或屏幕快照。
function flyIdentity(from, target) {
  if (!from?.width || !target || !canMove()) return
  const end = target.getBoundingClientRect(), frame = device.getBoundingClientRect()
  if (!end.width || end.bottom > frame.bottom || end.top < frame.top) return
  const ghost = document.createElement('span')
  ghost.className = 'identity-flight'
  ghost.textContent = target.textContent
  ghost.style.left = end.left - frame.left + 'px'
  ghost.style.top = end.top - frame.top + 'px'
  $('#motion-overlay').replaceChildren(ghost)
  const flight = playMotion(ghost, [
    { transform: `translate(${from.x - end.x}px, ${from.y - end.y}px) scale(${from.width / end.width})` },
    { transform: 'none' },
  ], 'flight', 'out')
  playMotion(target, [{ opacity: 0 }, { opacity: 0, offset: .8 }, { opacity: 1 }], 'flight', 'in-out')
  flight.finished.then(() => ghost.remove(), () => ghost.remove())
}

// 四项从同一个圆心分离。只拉伸背景，文字独立显现。反向播放保留中断时的进度。
function animateQuick(panel, open) {
  if (!canMove()) {
    panel.dropEffects = null
    panel.hidden = !open
    return
  }
  let group = panel.dropEffects
  if (open && (!group || group.every((effect) => effect.playState === 'idle'))) {
    const items = $$('.menuitem', panel)
    const trigger = panel.previousElementSibling.getBoundingClientRect()
    const bounds = items.map((item) => item.getBoundingClientRect())
    const gap = motionNumber('drop-gap'), time = motionNumber('drop')
    const total = time + gap * (items.length - 1)
    group = items.flatMap((item, index) => {
      const rect = bounds[index]
      const dx = trigger.left + trigger.width / 2 - rect.left - rect.width / 2
      const dy = trigger.top + trigger.height / 2 - rect.top - rect.height / 2
      const size = 15 / rect.width, height = 15 / rect.height
      const offset = (progress) => (index * gap + time * progress) / total
      const shape = $('.drop-shape', item), label = $('.drop-label', item)
      const light = motionStyle.getPropertyValue('--action-text').trim()
      const start = {
        transform: `translate(${dx}px,${dy}px) scale(${size},${height})`,
        borderRadius: '50%', backgroundColor: light, opacity: 0,
      }
      return [
        playMotion(shape, [
          { ...start, offset: 0 },
          { ...start, offset: offset(0) },
          { transform: `translate(${dx}px,${dy * .73}px) scale(${size},${height * 1.8})`,
            borderRadius: '50%', backgroundColor: light, opacity: 1, offset: offset(.18),
            easing: easing('drop-rise') },
          { transform: `translate(${dx * .9}px,-3px) scale(${size * 1.28},${height * 1.12})`,
            borderRadius: '50%', backgroundColor: light, offset: offset(.48),
            easing: easing('drop-expand') },
          { transform: 'translate(0,1px) scale(1.025,1)', borderRadius: '999px',
            backgroundColor: 'var(--drop-color)', offset: offset(.84) },
          { transform: 'none', backgroundColor: 'var(--drop-color)', opacity: 1, offset: offset(1) },
          { transform: 'none', opacity: 1, offset: 1 },
        ], total, 'linear'),
        playMotion(label, [
          { opacity: 0, offset: 0 },
          { transform: 'translateY(3px)', opacity: 0, offset: offset(.65), easing: easing('out') },
          { transform: 'none', opacity: 1, offset: offset(1) },
          { opacity: 1, offset: 1 },
        ], total, 'linear'),
      ]
    })
    panel.dropEffects = group
  } else if (group) {
    // 同帧开合时没有可倒放的时间，取消后直接隐藏。
    if (!open && group.every((effect) => !effect.currentTime)) {
      for (const effect of group) effect.cancel()
      panel.dropEffects = null
      panel.hidden = true
      return
    }
    for (const effect of group) {
      if (!open && !effect.currentTime) {
        effect.cancel()
        continue
      }
      effect.playbackRate = open ? 1 : -motionNumber('return-rate')
      effect.play()
      if (!effects.has(effect)) trackEffect(effect)
    }
  }
  if (!open) {
    const playing = group?.filter((effect) => effect.playState !== 'idle') || []
    Promise.allSettled(playing.map((effect) => effect.finished)).then(() => {
      if (!panel.inert || group !== panel.dropEffects) return
      panel.hidden = true
      panel.dropEffects = null
    })
  }
}

// 共享光源只照亮靠近指针的卡片边缘，静止时没有帧循环。
let lightFrame = 0
let lit = new Set()
function clearLight() {
  cancelAnimationFrame(lightFrame)
  lightFrame = 0
  for (const tile of lit) tile.removeAttribute('data-lit')
  lit.clear()
}
document.addEventListener('pointermove', (event) => {
  const grid = event.target.closest('.board:not(.edit), .catalog-grid')
  if (!grid || event.pointerType === 'touch' || !canMove() || event.buttons || pop) {
    if (lightFrame || lit.size) clearLight()
    return
  }
  const { clientX: x, clientY: y } = event
  cancelAnimationFrame(lightFrame)
  lightFrame = requestAnimationFrame(() => {
    lightFrame = 0
    if (!grid.isConnected) return
    const candidates = [...grid.children].map((el) => [el, el.getBoundingClientRect()])
    const next = new Set()
    for (const [el, r] of candidates) {
      if (x < r.left - 90 || x > r.right + 90 || y < r.top - 90 || y > r.bottom + 90) continue
      if (Math.min(Math.abs(x - r.left), Math.abs(x - r.right), Math.abs(y - r.top), Math.abs(y - r.bottom)) > 90) continue
      el.style.setProperty('--light-x', x - r.x + 'px')
      el.style.setProperty('--light-y', y - r.y + 'px')
      el.dataset.lit = ''
      next.add(el)
    }
    for (const el of lit) if (!next.has(el)) el.removeAttribute('data-lit')
    lit = next
  })
})
document.addEventListener('pointerleave', clearLight)
document.addEventListener('scroll', clearLight, true)
window.addEventListener('blur', clearLight)
