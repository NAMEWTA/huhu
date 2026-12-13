'use strict'

// HTML 只接受模板常量和经过 e() 的文本。所有用户输入均在本页处理。
const $ = (s, scope = document) => scope.querySelector(s),
  $$ = (s, scope = document) => [...scope.querySelectorAll(s)]
const root = document.documentElement,
  canvas = $('#canvas'),
  device = document.getElementById('device'),
  app = device.querySelector(':scope > div#prototype-app')
const e = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const join = (rows, fn) => rows.map(fn).join('')
const active = (b) => (b ? ' on' : '')
const dis = (b) => (b ? ' disabled' : '')
const find = (xs, id) => xs.find((v) => v.id === String(id))
const remove = (xs, id) => {
  const index = xs.findIndex((x) => x.id === id)
  if (index >= 0) return xs.splice(index, 1)[0]
}
const has = (x, q) =>
  String(x || '')
    .toLowerCase()
    .includes((q || '').trim().toLowerCase())
const enabled = (k) => !d.disabled.includes(k)
const press = (b) => ' aria-pressed="' + Boolean(b) + '"'
const svg = (name, size) =>
  name
    ? `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${size ? ' style="width:' + size + 'px;height:' + size + 'px"' : ''}>${icons[name] || icons.circle}</svg>`
    : ''
const logo = (size = 21) =>
  `<svg aria-hidden="true" class="logo" width="${size}" height="${size}" viewBox="0 0 24 24">${mark}</svg>`
const attr = (a, extra = '') => `data-a="${e(a)}" ${extra}`
const titleAttr = (s) => `title="${e(s)}" aria-label="${e(s)}"`
const B = (text, a, g = '', cls = '', attrs = '') =>
  `<button type="button" class="btn ${cls}" ${attr(a, attrs)}>${svg(g)}${e(text)}</button>`
const I = (g, text, a, cls = '', attrs = '') =>
  `<button type="button" class="tool ${cls}" ${attr(a, attrs)} ${titleAttr(text)}>${svg(g)}</button>`
const submit = (text, cls = 'primary', g = '', attrs = '') =>
  `<button type="submit" class="btn submit ${cls}" ${attrs}>${svg(g)}${e(text)}</button>`
const badge = (text, cls = '') => `<span class="badge ${cls}">${e(text)}</span>`
const tile = (g, cls = '') => `<span class="swatch ${cls}">${svg(g)}</span>`
const label = (title, meta = '', long = false) =>
  `<span class="item-text"><strong class="${long ? 'break' : 'trunc'}">${e(title)}</strong>${meta ? `<small class="${long ? 'break' : 'trunc'}">${e(meta)}</small>` : ''}</span>`
const pick = (title, a, g = '', on = false, info = '', ex = '') =>
  `<button type="button" class="pick${active(on)}" ${attr(a, ex)} title="${e(title)}" ${on ? 'aria-current="page"' : ''}>${svg(g)}<span class="trunc">${e(title)}</span>${info !== '' ? '<small>' + e(info) + '</small>' : ''}</button>`
const row = (title, desc, a, g = '', on = false, end = '', attrs = '') =>
  `<button type="button" class="record${active(on)}" ${attr(a, attrs)} title="${e(title)}">${g ? svg(g) : ''}${label(title, desc)}${end}</button>`
const M = (text, a, g = '', hint = '', cls = '', disabled = false) =>
  `<button type="button" class="menuitem ${cls}" role="menuitem" ${attr(a)}${dis(disabled)}>${svg(g)}<span class="fill">${e(text)}</span>${hint ? `<small>${e(hint)}</small>` : ''}</button>`
const options = (x) => (Array.isArray(x) ? x.map((el) => (Array.isArray(el) ? el : [el, el])) : Object.entries(x))
const opts = (o, current = '') =>
  join(
    options(o),
    ([k, name]) =>
      `<option value="${e(k)}"${String(k) === String(current) ? ' selected' : ''}>${e(name)}</option>`,
  )
const segment = (data, k, cmd, tabs = false, name = '切换视图') =>
  `<div class="${tabs ? 'tabs' : 'segment'}" role="group" data-switch="${e(cmd)}" aria-label="${e(name)}">${join(options(data), ([key, n]) => `<button type="button" class="${active(key === k)}" ${attr(cmd + ':' + key)} ${press(key === k)}>${key === k ? '<span class="selection-mark" aria-hidden="true"></span>' : ''}${e(n)}</button>`)}</div>`
const field = (text, key, val = '', type = 'text', extra = '', hint = '') =>
  `<label class="field"><span>${e(text)}</span>${type === 'area' ? `<textarea name="${key}" ${extra}>${e(val)}</textarea>` : `<input name="${key}" type="${type}" value="${e(val)}" ${extra}>`}${hint ? `<small>${e(hint)}</small>` : ''}</label>`
const sel = (text, key, o, v = '', extra = '') =>
  `<label class="field"><span>${e(text)}</span><select name="${key}" ${extra}>${opts(o, v)}</select></label>`
const check = (text, name, yes = false, extra = '') =>
  `<label class="check"><input type="checkbox" name="${name}"${yes ? ' checked' : ''} ${extra}>${e(text)}</label>`
const toggle = (key, on, title) =>
  `<input type="checkbox" class="switch" role="switch" data-change="${e(key)}" aria-label="${e(title)}"${on ? ' checked' : ''}>`
const search = (text, key, value = '', ex = '') =>
  `<label class="search">${svg('search', 15)}<input type="search" autocomplete="off" spellcheck="false" aria-label="${e(text)}" placeholder="${e(text)}" data-live="${e(key)}" value="${e(value)}" ${ex}></label>`
const callout = (s, cl = '') => `<p class="callout ${cl}">${e(s)}</p>`
const setting = (name, desc, tools) =>
  `<div class="setting">${label(name, desc, true)}<div class="actions">${tools}</div></div>`
const sectionBlock = (title, html, extra = '') =>
  `<section class="stack"><div class="bar"><h2>${e(title)}</h2>${extra}</div><div class="group">${html}</div></section>`
const empty = (g, title, desc = '', act = '') =>
  `<div class="empty">${tile(g)}<h2>${e(title)}</h2>${desc ? '<p>' + e(desc) + '</p>' : ''}${act}</div>`
const head = (title, tools = '', sub = '') =>
  `<header class="page-head"><div class="flex">${section !== 'home' ? I('panel-left', S.collapsed[section] ? '展开导航' : '收起导航', 'subnav', 'compact desktop-only') : ''}<div><h1>${e(title)}</h1>${sub ? `<p class="sub">${e(sub)}</p>` : ''}</div></div><div class="actions">${tools}</div></header>`
const table = (header, rows, alt = '还没有记录') =>
  rows.length
    ? `<div class="table-wrap"><table><thead><tr>${join(header, (x) => `<th scope="col">${e(x)}</th>`)}</tr></thead><tbody>${join(rows, (x) => `<tr>${join(x, (z) => `<td>${z}</td>`)}</tr>`)}</tbody></table></div>`
    : empty('inbox', alt)
const sideTitle = (name, tools = '') =>
  `<div class="bar side-head"><h2>${e(name)}</h2><div class="actions">${tools}</div></div>`
const navRows = (items, selected, cmd = 'sub') =>
  `<div class="plain-list">${join(items, ([k, n, i, inf]) => pick(n, cmd + ':' + k, i, selected === k, inf ?? ''))}</div>`
function layout(side, body, cls = '', width = 0, raw = false) {
  S.side = side
  const w = S.widths[section] || width || pref.nav
  return `<div class="split${S.collapsed[section] ? ' fold' : ''}">${side ? `<aside class="side" aria-label="${modules[section][0]}导航" style="--aside:${w}px" data-scroll="side">${side}</aside><div class="sash" role="separator" tabindex="0" aria-label="调整导航栏宽度" aria-orientation="vertical" aria-valuemin="176" aria-valuemax="440" aria-valuenow="${w}"></div>` : ''}<div class="page">${raw ? body : `<div class="page-body" data-scroll="page"><div class="sheet-inner ${cls}">${body}</div></div>`}</div></div>`
}
const formData = (f) => Object.fromEntries(new FormData(f))
const inputId = (x) => x?.dataset?.a || x?.dataset?.live || x?.dataset?.change || x?.name
const findControl = (id, parent = app) =>
  id &&
  $$('[data-a],[data-live],[data-change],[name]', parent).find(
    (x) => inputId(x) === id && x.getClientRects().length && !x.disabled,
  )
function focusEl(el, sel) {
  if (!el?.isConnected) return
  el.focus({ preventScroll: true })
  if (sel && el.setSelectionRange)
    try {
      el.setSelectionRange(...sel)
    } catch {}
}
function error(form, why, key) {
  let err = $('.dialog-error', form)
  if (!err) {
    err = document.createElement('p')
    err.className = 'dialog-error'
    err.setAttribute('role', 'alert')
    form.append(err)
  }
  err.textContent = why
  const el = key && form.elements.namedItem(key)
  if (el) {
    el.setAttribute('aria-invalid', 'true')
    el.focus()
  } else err.scrollIntoView({ block: 'nearest' })
  return false
}
function trigger(a, source = null) {
  if (!a) return
  const [id, ...args] = a.split(':')
  const fn = actions[id]
  if (fn) return fn(args[0] || '', source, args[1], args[2])
  throw Error('交互入口缺失 ' + a)
}
function fire(key, source, dict) {
  if (!key) return
  const [id, ...args] = key.split(':')
  if (dict[id]) return dict[id](source, args[0], args[1])
  throw Error('表单入口缺失 ' + key)
}
let toastTimer, toastAction
function toast(message, title = '', fn = null, ms = 4000, icon = 'info') {
  clearTimeout(toastTimer)
  toastAction = fn
  $('#feedback').innerHTML =
    `<div class="toast${icon === 'circle-check' ? ' success' : ''}">${svg(icon, 16)}<span class="break">${e(message)}</span>${title ? B(title, 'toastAction', '', 'mini') : ''}${I('x', '关闭提示', 'toastClose', 'mini')}</div>`
  toastTimer = setTimeout(clearToast, ms)
}
function clearToast() {
  clearTimeout(toastTimer)
  toastAction = null
  $('#feedback').replaceChildren()
}
actions.toastAction = () => {
  const cb = toastAction
  clearToast()
  cb?.()
}
actions.toastClose = clearToast
const announce = (text) => {
  $('#announce').textContent = text
}
function saveFile(name, text, type = 'application/json') {
  const blob = text instanceof Blob ? text : new Blob([text], { type: type + ';charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    toast('已复制到剪贴板')
  } catch {
    const dialog = modal(
      '复制内容',
      field('已选中内容，按 Ctrl + C 或 ⌘ C 复制', 'value', text, 'area', 'readonly autofocus'),
      B('完成', 'close'),
    )
    $('textarea', dialog).select()
  }
}
