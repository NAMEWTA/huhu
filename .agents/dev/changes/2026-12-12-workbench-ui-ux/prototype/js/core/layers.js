'use strict'

// 模态层、锚点菜单与控件事件。关闭最上层后才将焦点还给调用者。
const layers = []
const topDialog = () => layers.at(-1)
let pop = null,
  popAnchor = null,
  tipTimer,
  tip
function hideTip() {
  clearTimeout(tipTimer)
  tip?.remove()
  tip = null
}
function restoreTrigger(el, id) {
  const parent = topDialog() || app
  const target = el?.isConnected && !el.disabled ? el : findControl(id, parent)
  if (target) focusEl(target)
  else focusEl($('[autofocus],button:not(:disabled),#main', parent))
}
function closeMenu(focus = true) {
  if (!pop) return
  const el = pop,
    prev = popAnchor
  pop = null
  popAnchor = null
  if (el.matches?.(':defined') && el.hidePopover)
    try {
      el.hidePopover()
    } catch {}
  el.remove()
  if (prev) {
    prev.setAttribute('aria-expanded', 'false')
    if (focus) restoreTrigger(prev, inputId(prev))
  }
}
function inside() {
  const r = device.getBoundingClientRect()
  return {
    left: r.left + 8,
    top: r.top + 8,
    right: r.right - 8,
    bottom: r.bottom - 8,
    width: r.width - 16,
    height: r.height - 16,
  }
}
function menu(anchor, html, width = 228, xy) {
  closeMenu(false)
  hideTip()
  if (!anchor?.isConnected) anchor = findControl(inputId(anchor), topDialog() || app) || $('#main')
  const el = document.createElement('div')
  el.className = 'menu'
  el.setAttribute('role', 'menu')
  el.style.width = width + 'px'
  el.setAttribute('aria-label', anchor?.getAttribute('aria-label') || anchor?.textContent.trim() || '操作')
  el.innerHTML = html
  if (el.showPopover) el.setAttribute('popover', 'manual')
  ;(topDialog() || document.body).append(el)
  if (el.showPopover) el.showPopover()
  pop = el
  popAnchor = anchor
  anchor?.setAttribute('aria-expanded', 'true')
  const r = xy || anchor.getBoundingClientRect(),
    v = inside(),
    box = el.getBoundingClientRect()
  let x = r.left,
    y = r.bottom + 5
  if (x + box.width > v.right) x = r.right - box.width
  if (y + box.height > v.bottom && r.top - box.height >= v.top) y = r.top - box.height - 5
  el.style.left = Math.max(v.left, Math.min(x, v.right - box.width)) + 'px'
  el.style.top = Math.max(v.top, Math.min(y, v.bottom - box.height)) + 'px'
  focusEl($('.menuitem.on:not(:disabled),.menuitem:not(:disabled),input', el))
  return el
}
function closeDialog(dialog = topDialog(), restore = true) {
  if (!dialog || !layers.includes(dialog)) return
  if (pop) closeMenu(false)
  while (topDialog() && dialog !== topDialog()) closeDialog(topDialog(), false)
  layers.pop()
  dialog.close()
  dialog.remove()
  dialog.config.cleanup?.()
  if (restore) restoreTrigger(dialog.origin, dialog.originId)
}
function dismiss(dialog = topDialog()) {
  if (!dialog) return
  if (dialog.config.exit && dialog.config.exit(dialog) === false) return
  closeDialog(dialog)
}
function closeLayers() {
  closeMenu(false)
  hideTip()
  while (topDialog()) closeDialog(topDialog(), false)
}
function modal(title, body, footer = '', cfg = {}) {
  if (section === 'safe') actions.svMask()
  closeMenu()
  hideTip()
  const dlg = document.createElement('dialog')
  dlg.origin = document.activeElement
  dlg.originId = inputId(dlg.origin)
  dlg.config = cfg
  const id = 'layer-' + uid()
  dlg.className = cfg.cls ? 'dialog-' + cfg.cls : ''
  dlg.setAttribute('aria-labelledby', id)
  dlg.dataset.layer = cfg.key || title
  if (cfg.width) dlg.style.setProperty('--width', cfg.width + 'px')
  const hdr = `<div class="dialog-title"><h2 id="${id}">${e(title)}</h2>${cfg.header || ''}${I('x', '关闭', 'close')}</div>`
  const content = `<div class="dialog-body">${body}<p class="dialog-error" role="alert"></p></div><div class="dialog-footer">${footer}</div>`
  dlg.innerHTML = hdr + (cfg.submit ? `<form autocomplete="off" method="dialog">${content}</form>` : content)
  if (cfg.submit)
    $('form', dlg).onsubmit = (event) => {
      event.preventDefault()
      const form = event.currentTarget
      for (const field of $$('[required]', form))
        if (field.type !== 'checkbox' && field.type !== 'radio' && !field.value.trim()) {
          error(form, '请填写这一项。', field.name)
          return
        }
      cfg.submit(formData(form), form, dlg, event.submitter)
    }
  dlg.addEventListener('cancel', (ev) => {
    ev.preventDefault()
    if (pop) closeMenu()
    else if (!composing) dismiss(dlg)
  })
  let outside = false
  const isOuter = (ev) => {
    const r = dlg.getBoundingClientRect()
    return (
      ev.target === dlg &&
      (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom)
    )
  }
  dlg.addEventListener('pointerdown', (ev) => {
    outside = isOuter(ev)
  })
  dlg.addEventListener('click', (ev) => {
    if (outside && isOuter(ev) && !cfg.fixed && topDialog() === dlg) dismiss(dlg)
    outside = false
  })
  document.body.append(dlg)
  layers.push(dlg)
  dlg.showModal()
  const first =
    $('[autofocus]', dlg) ||
    $('.dialog-body input:not(:disabled),.dialog-body textarea,.dialog-body select', dlg) ||
    $('.dialog-footer button:not(:disabled)', dlg) ||
    $('button', dlg)
  focusEl(first)
  return dlg
}
function editor(title, content, save, ok = '保存', cfg = {}) {
  return modal(
    title,
    `<div class="stack">${content}</div>`,
    (cfg.left || '') +
      B(cfg.cancel || '取消', 'close') +
      submit(ok, 'primary', cfg.icon || '', cfg.submitAttrs || ''),
    {
      ...cfg,
      submit: (v, f, dialog, button) => {
        const result = save(v, f, dialog, button)
        if (result === false) return
        closeDialog(dialog)
        if (typeof result === 'function') result()
        else draw()
      },
    },
  )
}
let confirmSeq = 0
function confirmAction(title, content, ok, fn, danger = false, cancel = '取消') {
  const id = 'confirm' + ++confirmSeq
  const dlg = modal(
    title,
    `<p>${e(content)}</p>`,
    B(cancel, 'close', '', '', 'autofocus') + B(ok, id, '', danger ? 'destructive' : 'primary'),
    { width: 430, cleanup: () => delete actions[id] },
  )
  actions[id] = () => {
    closeDialog(dlg)
    fn()
  }
  return dlg
}
function promptText(title, fieldLabel, value, save, ok = '保存', hint = '') {
  return editor(
    title,
    field(fieldLabel, 'value', value, 'text', 'required autofocus maxlength="120"', hint),
    (v, f) => save(v.value.trim(), f),
    ok,
    { width: 410 },
  )
}
let composing = false
document.addEventListener('compositionstart', () => (composing = true))
document.addEventListener('compositionend', (ev) => {
  composing = false
  if (ev.target.dataset.live) fire(ev.target.dataset.live, ev.target, inputs)
})
document.addEventListener(
  'pointerdown',
  (ev) => {
    hideTip()
    if (pop && !pop.contains(ev.target) && !popAnchor?.contains(ev.target)) closeMenu(false)
  },
  true,
)
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]')
  if (!el || el.disabled || ev.defaultPrevented) return
  if (el.tagName === 'A' && (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey)) return
  ev.preventDefault()
  if (pop && popAnchor === el) {
    closeMenu()
    return
  }
  if (pop) closeMenu()
  const drawer = el.closest('.dialog-drawer')
  if (drawer && el.dataset.a !== 'close' && !el.hasAttribute('data-stay')) closeDialog(drawer)
  trigger(el.dataset.a, el)
})
document.addEventListener('submit', (ev) => {
  ev.preventDefault()
  if (composing || !ev.target.dataset.form) return
  const form = ev.target
  const fn = submits[form.dataset.form]
  if (fn) fn(formData(form), form, ev.submitter)
  else throw Error('提交动作缺失 ' + form.dataset.form)
})
document.addEventListener('input', (ev) => {
  const el = ev.target
  if (composing || ev.isComposing) return
  if (el.hasAttribute('aria-invalid')) {
    el.removeAttribute('aria-invalid')
    const er = el.form && $('.dialog-error', el.form)
    if (er) er.textContent = ''
  }
  fire(el.dataset.live, el, inputs)
})
document.addEventListener('change', (ev) => fire(ev.target.dataset.change, ev.target, changes))
document.addEventListener('keydown', (ev) => {
  if (ev.isComposing || composing || ev.keyCode === 229) return
  if (pop) {
    if (ev.key === 'Escape' || ev.key === 'Tab') {
      ev.preventDefault()
      closeMenu()
      return
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(ev.key)) {
      ev.preventDefault()
      const buttons = $$('.menuitem:not(:disabled)', pop)
      const i = buttons.indexOf(document.activeElement),
        n = buttons.length
      const b =
        buttons[
          ev.key === 'Home' ? 0 : ev.key === 'End' ? n - 1 : (i + (ev.key === 'ArrowUp' ? -1 : 1) + n) % n
        ]
      b?.focus()
      return
    }
  }
  if (!pop && ['ArrowLeft', 'ArrowRight'].includes(ev.key) && ev.target.closest('.segment,.tabs')) {
    const btns = $$('button:not(:disabled)', ev.target.parentElement)
    const next =
      btns[(btns.indexOf(ev.target) + (ev.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]
    ev.preventDefault()
    next?.focus()
    next?.click()
    return
  }
})
document.addEventListener('pointerover', (ev) => {
  const button = ev.target.closest('.rail button,.tab-extra button')
  if (!button || button.contains(ev.relatedTarget) || ev.pointerType === 'touch') return
  hideTip()
  tipTimer = setTimeout(() => {
    if (!button.isConnected || !button.matches(':hover') || topDialog() || pop) return
    tip = document.createElement('div')
    tip.id = 'tooltip'
    tip.textContent = button.getAttribute('aria-label')
    document.body.append(tip)
    const r = button.getBoundingClientRect(),
      rail = button.closest('.rail')
    tip.style.left = (rail ? r.right + 10 : Math.max(4, r.right - tip.offsetWidth)) + 'px'
    tip.style.top = (rail ? r.top + (r.height - tip.offsetHeight) / 2 : r.bottom + 7) + 'px'
  }, 280)
})
document.addEventListener('pointerout', (ev) => {
  if (ev.target.closest('.rail button,.tab-extra button')) hideTip()
})
actions.close = () => dismiss()
actions.sub = (key) => {
  view.view = key
  view.q = ''
  view.id = ''
  draw({ fresh: true })
}
inputs.search = (el) => {
  view.q = el.value
  draw()
}
