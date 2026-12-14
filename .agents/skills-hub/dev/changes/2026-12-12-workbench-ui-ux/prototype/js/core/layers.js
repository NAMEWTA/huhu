'use strict'

// 模态层、锚点菜单与控件事件。关闭最上层后才将焦点还给调用者。
const layers = []
const topDialog = () => layers.at(-1)
let pop = null,
  popAnchor = null,
  tipTimer,
  tipOrigin
const tip = $('#tooltip')
function hideTip() {
  clearTimeout(tipTimer)
  tip.hidden = true
  tipOrigin = null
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
  if (el.id === 'quick-options') {
    el.inert = true
    animateQuick(el, false)
  } else {
    el.hidePopover?.()
    el.remove()
  }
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
  const left = parseFloat(el.style.left), top = parseFloat(el.style.top)
  el.style.transformOrigin = `${Math.max(0, Math.min(r.left + (r.width || 0) / 2 - left, box.width))}px ${top >= r.bottom ? 0 : box.height}px`
  playMotion(el, [{ transform: 'scale(.93)', opacity: .2 }, { transform: 'none', opacity: 1 }])
  focusEl($('.menuitem.on:not(:disabled)', el) || $('.menuitem:not(:disabled),input', el))
  if (el.contains(document.activeElement)) document.activeElement.scrollIntoView({ block: 'nearest' })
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
const tipTarget = '.rail button, .tab-extra button, .quick-trigger'
function showTip(button) {
  if (!button.isConnected || pop || topDialog()) return
  const r = button.getBoundingClientRect(), bounds = inside()
  const rail = button.closest('.rail')
  tipOrigin = button
  button.removeAttribute('title')
  tip.textContent = button.getAttribute('aria-label')
  tip.hidden = false
  const x = rail ? r.right + 9 : r.right - tip.offsetWidth
  const y = rail ? r.top + (r.height - tip.offsetHeight) / 2 :
    r.bottom + 7 + tip.offsetHeight <= bounds.bottom ? r.bottom + 7 : r.top - tip.offsetHeight - 7
  tip.dataset.side = rail ? 'right' : y < r.top ? 'above' : 'below'
  tip.style.left = Math.max(bounds.left, Math.min(x, bounds.right - tip.offsetWidth)) + 'px'
  tip.style.top = Math.max(bounds.top, Math.min(y, bounds.bottom - tip.offsetHeight)) + 'px'
}
document.addEventListener('pointerover', (ev) => {
  const button = ev.target.closest(tipTarget)
  if (!button || button.contains(ev.relatedTarget) || ev.pointerType === 'touch') return
  hideTip()
  tipTimer = setTimeout(() => {
    if (button.matches(':hover')) showTip(button)
  }, 280)
})
document.addEventListener('pointerout', (ev) => {
  const button = ev.target.closest(tipTarget)
  if (!button || button.contains(ev.relatedTarget) || ev.relatedTarget === tip) return
  if (tipOrigin !== document.activeElement) hideTip()
})
tip.addEventListener('pointerleave', (ev) => {
  if (tipOrigin !== document.activeElement && !tipOrigin?.contains(ev.relatedTarget)) hideTip()
})
document.addEventListener('focusin', (ev) => {
  hideTip()
  if (ev.target.matches(tipTarget) && ev.target.matches(':focus-visible')) showTip(ev.target)
})
document.addEventListener('focusout', (ev) => {
  if (tipOrigin === ev.target) hideTip()
})
document.addEventListener('scroll', hideTip, true)
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && !tip.hidden && !composing) {
    ev.preventDefault()
    hideTip()
  }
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
