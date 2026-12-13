'use strict'

// 视口、外壳与模块导航。切换页面从同一份资料读取，不访问桌面宿主。
const darkSystem = matchMedia('(prefers-color-scheme:dark)'),
  coarse = matchMedia('(pointer:coarse)')
const narrow = () => document.body.dataset.narrow === 'true'
const phone = () => document.body.dataset.phone === 'true'
const themeMode = () => (pref.mode === 'system' ? (darkSystem.matches ? 'dark' : 'light') : pref.mode)
const toneIcon = () => (themeMode() === 'dark' ? 'sun' : 'moon')
function setLook() {
  const w = Math.min(deviceW || innerWidth, innerWidth),
    fit = !!deviceW
  const bar = $('#sizeBar')
  bar.hidden = !fit
  const fullH = window.innerHeight
  const h = Math.max(160, Math.min(deviceH || fullH, fullH - (fit ? 44 : 0)))
  document.body.dataset.narrow = String(w <= 820)
  document.body.dataset.phone = String(w <= 560)
  Object.assign(root.dataset, {
    theme: pref.theme,
    mode: themeMode(),
    density: pref.density,
    touch: String(pref.density === 'touch' || coarse.matches || hostType === 'phone'),
    reduce: String(reducedMotion.matches || pref.motion === 'reduce'),
    compare: String(compare),
    measure: String(measuring),
    short: String(h < 410),
    sized: String(fit),
  })
  if (root.dataset.reduce === 'true') stopMotion()
  const css = {
    '--vw': w + 'px',
    '--vh': h + 'px',
    '--fz': pref.font + 'px',
    '--nav': pref.nav + 'px',
    '--inset': fit ? '34px' : '0px',
  }
  for (const [name, v] of Object.entries(css)) root.style.setProperty(name, v)
  if (fit)
    bar.innerHTML = `<span class="num">${w} × ${h}</span>${w !== deviceW || h !== deviceH ? ' <span class="desktop-only">可用区域</span>' : ''}${B('场景', 'guide', 'layers', 'mini ghost')}${B('实际窗口', 'unsize', 'maximize-2', 'mini')}`
}
actions.unsize = () => {
  deviceW = deviceH = 0
  hostType = 'desktop'
  draw()
}
function resizeShell() {
  const prev = narrow(),
    old = phone()
  setLook()
  hideTip()
  clearLight()
  closeMenu(false)
  if (prev !== narrow() || old !== phone()) draw()
}
window.addEventListener('resize', resizeShell)
reducedMotion.addEventListener('change', setLook)
darkSystem.addEventListener('change', () => {
  if (pref.mode !== 'system') return
  setLook()
  // 只更新图形，保留打开的菜单及键盘焦点。
  const toggle = $('[data-a="tone"]', app)
  if (toggle) toggle.innerHTML = svg(toneIcon())
})
coarse.addEventListener('change', resizeShell)
function storeLocation(key, replace = false) {
  if (location.hash === '#' + key) return
  try {
    history[replace ? 'replaceState' : 'pushState']({ scene: key }, '', '#' + key)
  } catch {
    location.hash = key
  }
}
function shouldLeave(fn) {
  if (beforeLeave[section]?.(fn) === false) return
  fn()
}
function nav(id, setup, log = true) {
  if (!modules[id]) return
  if (!enabled(id)) {
    confirmAction(
      modules[id][0] + '已停用',
      '请前往插件中心检查运行条件，启用后即可使用此模块。',
      '去插件中心',
      () =>
        nav('plugins', (u) => {
          u.id = id
          u.view = 'installed'
        }),
    )
    return
  }
  const go = () => {
    closeLayers()
    if (!S.tabs.includes(id)) S.tabs.push(id)
    section = id
    view = U[id]
    S.launch = false
    S.scene = id
    setup?.(view)
    if (log) storeLocation(id)
    draw({ fresh: true })
    focusEl($('#main'))
  }
  if (id !== section) shouldLeave(go)
  else go()
}
actions.nav = (k) => nav(k)
actions.home = () => nav('home')
function moduleRail() {
  // 主功能和系统入口按原顺序分组，隐藏插件时不留空位。
  const ids = Object.keys(modules).filter(enabled)
  const render = (key) => {
    const [name, icon] = modules[key]
    const current = section === key
    const unread = key === 'mail' && d.mail.filter((item) => item.unread).length
    const hint = unread ? name + ' · ' + unread + ' 封未读' : name
    return `<button type="button" class="tool${active(current)}" data-a="nav:${key}" data-rail="${key}"
      aria-label="${e(hint)}" ${current ? 'aria-current="page"' : ''}>
      ${current ? '<span class="selection-mark" aria-hidden="true"></span>' : ''}${svg(key === 'home' ? 'home' : icon)}${unread ? '<span class="rail-dot" aria-hidden="true"></span>' : ''}
    </button>`
  }
  const split = ids.indexOf('plugins')
  return `<nav class="rail" aria-label="工作台功能栏">
    <button type="button" class="rail-logo" data-a="appMenu" aria-label="Huhu 应用菜单" aria-haspopup="menu">${logo(20)}</button>
    <div class="rail-group" data-scroll="rail">${join(ids.slice(0, split), render)}</div>
    <div class="rail-group rail-system" data-scroll="system">${join(ids.slice(split), render)}</div>
  </nav>`
}
function header() {
  const item = modules[section],
    count = d.alerts.filter((a) => !a.read).length
  const theme = I(toneIcon(), '切换明暗主题', 'tone')
  const bell = I('bell', '通知 · ' + count + ' 条未读', 'alerts', count ? 'notification' : '')
  const quick = I('square-pen', '快速捕获', 'capture')
  const search = `<button class="btn ghost" data-a="command" aria-label="搜索与命令">${svg('search')}<span class="search-key">搜索</span><kbd class="search-key">Ctrl K</kbd></button>`
  const guide = `<div class="review-link"><button type="button" class="btn ghost" data-a="guide" aria-label="场景与原型工具">${svg('layers')}<span class="hide-phone">场景</span></button></div>`
  const top = `<header class="top">
  <div class="flex tight">${I('panel-left', '工作台导航', 'navigation', '', 'aria-expanded="' + Boolean(!narrow() && S.rail) + '"')}
   <button type="button" class="brand flex" data-a="appMenu" aria-label="Huhu 应用菜单" aria-haspopup="menu">${S.rail && !narrow() ? '' : logo(20)}huhu</button>
   <small class="extended">模拟资料</small>
  </div>
  <button type="button" class="vault flex" data-a="switch" aria-label="${hostType === 'desktop' ? '切换资料库' : '当前资料库'}">${svg('folder-closed')}<span class="trunc">${e(d.name)}</span>${svg('chevron-down')}</button>
  <div class="flex top-right">${search}<span class="extended">${quick}</span>${guide}</div>
 </header>`
  const breadcrumbs = narrow() || offline || S.multi || pref.density === 'touch'
  const actionsRight = `<div class="flex tight tab-extra">${theme}${bell}</div>`
  const tabs = `<div class="tabsbar">
 <nav class="tablist${S.multi ? ' multi' : ''}" data-scroll="tabs" aria-label="打开的标签">${join(
   S.tabs,
   (k) => {
     const [name, g] = modules[k],
       pinned = S.pin.includes(k)
     return `<div class="tabpill${active(k === section)}" data-tab="${k}"><button class="flex label" data-a="nav:${k}" ${k === section ? 'aria-current="page"' : ''}>${svg(pinned ? 'pin' : g)}${name}${k === 'home' && U.home.draft ? ' ·' : ''}</button>${pinned ? I('more-horizontal', '标签选项 ' + name, 'tabMenu:' + k, 'mini') : I('x', '关闭' + name + '标签', 'tabClose:' + k, 'mini')}</div>`
   },
 )}</nav>
 ${I('plus', '打开功能标签', 'openTab', 'compact')}${I('chevrons-up-down', '标签排列', 'tabArrange', 'compact')}
 <div class="grow"></div>${I('maximize', '专注模式', 'focus', 'compact desktop-only')}${!breadcrumbs ? actionsRight : ''}
 </div>`
  const crumb = breadcrumbs
    ? `<div class="breadcrumb">${section !== 'home' && S.side ? I('panel-left', '展开' + item[0] + '导航', 'subnav', 'compact') : ''}<strong class="trunc">${item[0]}</strong><div class="grow"></div>${narrow() ? quick : ''}${theme}${bell}</div>`
    : ''
  const bottom = narrow() && section === 'home' && !U.home.draft && !S.focus && quickDock()
  const rail = S.rail && !narrow() ? moduleRail() : ''
  const notice = offline
    ? `<div class="bar offline">模拟连接已中断，草稿保留在此页。${B('重新连接', 'offline', 'refresh-cw', 'compact')}</div>`
    : ''
  const status = `<footer class="status">
  <button data-a="nav:health"><span class="dot ${offline ? 'warn' : 'good'}"></span>${offline ? '连接中断' : '就绪'}</button>
  <button data-a="guide">${svg('layers')}P7 · 模拟数据</button>
  ${compare ? B('退出尺寸对照', 'compare', '', 'mini') : ''}
  <div class="grow"></div><button data-a="nav:plugins">${svg('blocks')}${pluginIds.filter(enabled).length} 个插件</button>
  <button data-a="nav:gateway">${svg('plug')}MCP ${d.mcp ? '已启用' : '已关闭'}</button>
  <button data-a="command">${svg('command')}命令面板</button>
 </footer>`
  return {
    top, rail, tabs, notice,
    crumb: bottom ? '' : crumb,
    status: bottom ? `<footer class="mobile-tools">${crumb}${bottom}</footer>` : status,
  }
}
function draw(opt = {}) {
  if (d.desk && $('#main[data-page="homecli"]', app)) hc.beforeDraw()
  if (pop?.id === 'quick-options') closeMenu(false)
  const prior = beforeMotion(opt)
  const old = document.activeElement,
    key = inputId(old),
    pos = old && 'selectionStart' in old ? [old.selectionStart, old.selectionEnd] : null
  const scrolls = new Map(
    $$('[data-scroll]', app).map((el) => [el.dataset.scroll, [el.scrollLeft, el.scrollTop]]),
  )
  setLook()
  hideTip()
  const item = modules[section]
  document.title = (S.launch ? '打开资料库' : item[0]) + ' · ' + d.name + ' · Huhu 原型'
  S.side = ''
  const content = S.launch ? launchPanel() : pages[section]()
  if (S.launch) app.innerHTML = content
  else {
    const { top, rail, tabs, crumb, notice, status } = header()
    app.innerHTML = `<div class="product">${S.focus ? '' : rail}
      <div class="workspace">${S.focus ? '' : top + tabs + crumb}${notice}
        <main id="main" tabindex="-1" data-page="${section}">${content}</main>
        ${S.focus ? I('minimize', '退出专注模式', 'focus', 'backFocus') : status}
      </div></div>`
  }
  for (const node of $$('[data-scroll]', app)) {
    const p = scrolls.get(node.dataset.scroll)
    if (p && (!opt.fresh || ['tabs', 'rail', 'system'].includes(node.dataset.scroll))) node.scrollTo(...p)
  }
  if (section === 'homecli' && !S.launch) hc.afterDraw()
  const drawer = topDialog()
  if (drawer?.config.key === 'subnav' && S.side) {
    const body = $('.dialog-body', drawer),
      offset = body.scrollTop
    body.innerHTML = S.side
    body.scrollTop = offset
    if (key && !opt.fresh) focusEl(findControl(key, drawer), pos)
  }
  if (drawer?.config.key === 'taskDay') {
    const date = drawer.dataset.day
    $('.dialog-body', drawer).innerHTML = dayTasks(date)
    if (key) focusEl(findControl(key, drawer))
  }
  if (!drawer && !pop) {
    if (opt.focus) focusEl(findControl(opt.focus))
    else if (key && old?.closest('[data-switch]')) {
      const selected = findControl(key)
      focusEl(selected)
      selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    } else if (key && !opt.fresh) focusEl(findControl(key), pos)
  }
  if (opt.fresh) {
    for (const t of $$('.tabpill.on,.rail .on', app)) t.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  afterMotion(prior, opt)
}
actions.tone = () => {
  pref.mode = themeMode() === 'light' ? 'dark' : 'light'
  draw()
}
actions.focus = () => {
  S.focus = !S.focus
  draw()
}
actions.navigation = () => {
  if (!narrow()) {
    S.rail = !S.rail
    draw()
    return
  }
  modal(
    '功能导航',
    `<div class="drawer-links">${join(
      Object.entries(modules).filter(([k]) => enabled(k)),
      ([k, [n, i]]) => pick(n, 'nav:' + k, i, k === section),
    )}<hr>${pick('工作台导览', 'tour:0', 'book-open')}${pick('场景与原型工具', 'guide', 'layers')}${pick('重置模拟数据', 'reset', 'rotate-ccw')}</div>`,
    '',
    { cls: 'drawer' },
  )
}
actions.subnav = () => {
  if (!S.side) {
    actions.navigation()
    return
  }
  if (narrow()) {
    modal(modules[section][0], S.side, '', { cls: 'drawer', key: 'subnav' })
    return
  }
  S.collapsed[section] = !S.collapsed[section]
  draw()
}
function moduleMenu() {
  return join(
    Object.entries(modules).filter(([id]) => enabled(id)),
    ([id, [n, i]]) => M(n, 'nav:' + id, i, S.tabs.includes(id) ? '已打开' : ''),
  )
}
actions.openTab = (_, el) => menu(el, moduleMenu())
actions.appMenu = (_, el) =>
  menu(
    el,
    M('工作台', 'nav:home', 'layout-dashboard') +
      M('选择资料库', 'launch', 'folder-open') +
      M('快速捕获', 'capture', 'square-pen', 'Ctrl ⇧ N') +
      M('工作台导览', 'tour:0', 'book-open') +
      '<hr>' +
      M('场景与原型工具', 'guide', 'layers') +
      M('重置模拟数据', 'reset', 'rotate-ccw'),
  )
actions.tabArrange = (_, el) =>
  menu(
    el,
    M(S.multi ? '单行排列' : '多行排列', 'multi', 'rows-3') +
      M('关闭其他标签', 'tabOthers', 'x') +
      '<hr>' +
      join(S.tabs, (k) => M(modules[k][0], 'tabMenu:' + k, modules[k][1], '更多')),
  )
actions.tabMenu = (k, el) =>
  menu(
    el?.isConnected ? el : $('.tabpill.on'),
    M(S.pin.includes(k) ? '取消固定' : '固定标签', 'tabPin:' + k, 'pin') +
      M('向左移动', 'tabMove:' + k + ':-1', 'arrow-left', '', '', !S.tabs.indexOf(k)) +
      M('向右移动', 'tabMove:' + k + ':1', 'arrow-right', '', '', S.tabs.indexOf(k) === S.tabs.length - 1) +
      M('关闭标签', 'tabClose:' + k, 'x', '', '', S.pin.includes(k)),
  )
actions.multi = () => {
  S.multi = !S.multi
  draw()
}
actions.tabPin = (k) => {
  S.pin = S.pin.includes(k) ? S.pin.filter((x) => x !== k) : [...S.pin, k]
  S.tabs.sort((a, b) => Number(S.pin.includes(b)) - Number(S.pin.includes(a)))
  draw()
}
actions.tabMove = (k, el, inc) => {
  const i = S.tabs.indexOf(k)
  S.tabs.splice(i, 1)
  S.tabs.splice(i + Number(inc), 0, k)
  draw()
}
actions.tabOthers = () => {
  S.tabs = S.tabs.filter((k) => k === section || S.pin.includes(k))
  draw()
}
actions.tabClose = (k) => {
  const i = S.tabs.indexOf(k)
  if (S.pin.includes(k) || i < 0) return
  if (k !== section) {
    S.tabs.splice(i, 1)
    draw()
    return
  }
  if (S.tabs.length === 1 && k === 'home') {
    actions.openTab('', findControl('openTab'))
    return
  }
  const dest = S.tabs[i - 1] || S.tabs[i + 1] || 'home'
  nav(dest, () => {
    S.tabs = S.tabs.filter((x) => x !== k)
  })
}
document.addEventListener('contextmenu', (ev) => {
  const t = ev.target.closest('[data-tab]')
  if (t) {
    ev.preventDefault()
    actions.tabMenu(t.dataset.tab, t)
  }
})
function changeWidth(x) {
  const next = Math.max(176, Math.min(440, Math.round(x)))
  S.widths[section] = next
  $('.side')?.style.setProperty('--aside', next + 'px')
  $('.sash')?.setAttribute('aria-valuenow', next)
}
document.addEventListener('pointerdown', (ev) => {
  const sash = ev.target.closest('.sash')
  if (!sash || ev.button !== 0) return
  const start = $('.side').getBoundingClientRect().left
  sash.classList.add('drag')
  sash.setPointerCapture(ev.pointerId)
  sash.onpointermove = (e) => changeWidth(e.clientX - start)
  sash.onlostpointercapture = () => {
    sash.classList.remove('drag')
    sash.onpointermove = null
  }
})
document.addEventListener('dblclick', (ev) => {
  if (ev.target.closest('.sash')) {
    delete S.widths[section]
    draw()
  }
})
document.addEventListener('keydown', (ev) => {
  if (ev.target.closest('.sash') && ['ArrowLeft', 'ArrowRight'].includes(ev.key)) {
    ev.preventDefault()
    changeWidth($('.side').offsetWidth + (ev.key === 'ArrowLeft' ? -8 : 8))
  }
})
