'use strict'

// 仅评审工具。快捷键与入口都可用鼠标操作，目录与全文使用相同的 #场景名。
function guide() {
  if (topDialog()?.config.key === 'guide') return
  const first = catalog.get(S.scene) || catalog.get(section) || scenes[0]
  let group = first.group
  const order = [
    'home',
    'safe',
    'homecli',
    ...Object.keys(areas).filter((x) => !['home', 'safe', 'homecli'].includes(x)),
  ]
  const highlights = [
    ['versioning-git', '提交图谱', 'git-branch'],
    ['homecli-commits', '工作区变更', 'file-diff'],
    ['ssh-session', '终端与文件', 'square-terminal'],
    ['notes-person', '档案目录', 'folder-open'],
    ['settings', '主题配色', 'palette'],
    ['home-quick', '快捷操作', 'plus'],
    ['health-report', '诊断分支', 'activity'],
    ['theme-claude-dark', '暗色工作台', 'moon'],
    ['safe-multi', '账号切换', 'shield-check'],
    ['homecli-agents', 'Agent 树', 'bot'],
    ['homecli-history', '会话历史', 'history'],
    ['phone-quick', '触屏操作', 'smartphone'],
  ]
  const tools = `<div class="review-toolbar"><select aria-label="外观主题" data-change="review:theme">${opts(themes, pref.theme)}</select><select aria-label="明暗模式" data-change="review:mode">${opts(modes, pref.mode)}</select><select aria-label="交互密度" data-change="review:density">${opts(densities, pref.density)}</select>${B(measuring ? '关闭量尺' : '量尺寸', 'meter', 'ruler', 'compact')}${B(compare ? '退出对照' : '尺寸对照', 'compare', 'columns-2', 'compact')}</div>`
  const dlg = modal(
    '场景与原型工具',
    tools +
      search('搜索页面、操作或场景名', 'guide', '', 'autofocus') +
      `<div class="review-grid"><nav id="sceneGroups" class="scroll" aria-label="场景分组"></nav><div class="scroll results" id="sceneResults"></div></div>`,
    `<small id="reviewCount"></small><div class="actions">${B('重置数据', 'reset', 'rotate-ccw', 'compact')}${B(offline ? '恢复连接' : '模拟断连', 'offline', 'wifi-off', 'compact ghost')}${B('使用说明', 'reviewHelp', 'circle-help', 'compact')}</div>`,
    { width: 790, cls: 'guide', key: 'guide' },
  )
  const input = $('[data-live=guide]', dlg)
  function render() {
    const query = input.value.trim(),
      results = $('#sceneResults', dlg),
      groups = $('#sceneGroups', dlg)
    const list = scenes.filter((x) => !query || has(x.key + ' ' + x.area + ' ' + x.title + ' ' + x.path, query))
    const visible = query ? list : list.filter((x) => x.group === group)
    groups.innerHTML = join(order, (k) => {
      const count = list.filter((x) => x.group === k).length
      return count
        ? pick(
            areas[k],
            'guideGroup:' + k,
            modules[k]?.[1] ||
              {
                phone: 'smartphone',
                window: 'monitor',
                web: 'globe',
                font: 'type',
                theme: 'palette',
                density: 'sliders-horizontal',
                start: 'folder-open',
                empty: 'folder',
              }[k],
            !query && group === k,
            count,
          )
        : ''
    })
    results.innerHTML =
      join(
        visible,
        (r) =>
          `<a class="line ${active(r.key === S.scene)}" data-a="scene:${r.key}" href="#${r.key}" title="${e(r.focus)}"><span class="fill">${label((query ? r.area + ' · ' : '') + r.title, r.path, true)}</span>${svg('chevron-right', 14)}</a>`,
      ) || empty('search', '没有匹配的场景', '可尝试搜索「添加卡片」或「报表」。', B('清除搜索', 'guideClear'))
    if (!query && group === 'home') {
      results.insertAdjacentHTML(
        'afterbegin',
        '<div class="review-shortcuts"><strong>P7 更新</strong>' +
          join(
            highlights,
            ([key, text, g]) =>
              '<a class="btn compact" href="#' +
              key +
              '" data-a="scene:' +
              key +
              '" title="' +
              e(catalog.get(key).title) +
              '">' +
              svg(g, 14) +
              e(text) +
              '</a>',
          ) +
          '</div>',
      )
    }
    $('#reviewCount', dlg).textContent =
      (query ? list.length + ' 个匹配 · ' : '') + scenes.length + ' 个场景 · ' + order.length + ' 组'
    results.scrollTop = 0
  }
  actions.guideGroup = (k) => {
    group = k
    input.value = ''
    render()
    focusEl(findControl('guideGroup:' + k, dlg))
  }
  actions.guideClear = () => {
    input.value = ''
    render()
    input.focus()
  }
  inputs.guide = render
  dlg.addEventListener('keydown', (ev) => {
    if (ev.isComposing || composing) return
    const options = $$('#sceneResults a', dlg)
    if (ev.key === 'Enter' && ev.target === input) {
      ev.preventDefault()
      options[0]?.click()
    }
    if (['ArrowDown', 'ArrowUp'].includes(ev.key) && (ev.target === input || options.includes(ev.target))) {
      ev.preventDefault()
      const i = options.indexOf(ev.target)
      if (i === 0 && ev.key === 'ArrowUp') input.focus()
      else options[(i + (ev.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus()
    }
  })
  render()
  $('#sceneGroups .on')?.scrollIntoView({ block: 'nearest' })
  $('#sceneResults .on')?.scrollIntoView({ block: 'nearest' })
}
actions.guide = guide
changes.review = (el, k) => {
  pref[k] = el.value
  draw()
}
actions.reset = () =>
  confirmAction(
    '重置本页演示数据？',
    '清空这一页新增的模拟记录、布局和外观变化，回到山海工作室。',
    '重置',
    () => {
      closeLayers()
      clearToast()
      clearTimeout(healthTimer)
      resetAll()
      hideMeter()
      storeLocation('home', true)
      draw({ fresh: true })
      toast('已恢复初始演示资料')
    },
    true,
  )
actions.offline = () => {
  offline = !offline
  if (topDialog()?.config.key === 'guide') closeDialog()
  draw()
  toast(offline ? '已模拟断开连接，草稿保留在本页' : '模拟连接已恢复')
}
actions.reviewHelp = () =>
  modal(
    '使用说明',
    `<div class="stack">
 ${callout('Huhu P7 · 本地原型，所有数据仅在此页面内。请使用虚构信息。刷新或重置可还原初始内容。', 'info')}
 <h3>建议先试</h3><p>工作台 → 自定义 → 添加卡片 → 参数。也可以从收件箱把一条记录转为任务，再去工作台核对。</p>
 ${facts([
   ['Ctrl + Alt + 0', '场景目录'],
   ['Ctrl + Alt + 9', '开启或关闭量尺，指向控件或用 Tab 定位'],
   ['Ctrl + Alt + 8', '切换控件大小、标题及欢迎区留白对照'],
   ['Ctrl + K', '命令面板'],
   ['Alt + K', 'HomeCLI 工作区命令'],
   ['Alt + H', 'HomeCLI 会话历史'],
   ['Ctrl + Shift + N', '快速捕获'],
   ['Esc', '关闭最上层或返回'],
 ])}
 <p class="sub">对照模式只展示主要尺寸变化。手机尺寸受实际可用空间限制。远程连接、发送、执行与存储均为本页模拟，不访问真实服务。浏览器若拦截快捷键，可使用顶栏操作。</p></div>`,
    B('返回', 'close', '', 'primary'),
  )
actions.compare = () => {
  if (topDialog()?.config.key === 'guide') closeDialog()
  compare = !compare
  setLook()
  draw()
  toast(compare ? '控件与留白对照 · 再次切换可返回设计稿' : '已回到 P7 设计尺寸')
}
const meter = $('#meter')
function hideMeter() {
  if (meter.hidePopover)
    try {
      meter.hidePopover()
    } catch {}
  meter.hidden = true
}
function measure(el) {
  if (!measuring || !el || !(el instanceof Element)) return
  const target = el.closest(
    'button,a,input,textarea,select,.widget,.dialog-title,.metric,.task-row,h1,h2,.panel,.record,.page-head,.welcome,.side,.top,.tabsbar,.rail,.group,dialog',
  )
  if (!target) {
    hideMeter()
    return
  }
  const r = target.getBoundingClientRect(),
    style = getComputedStyle(target)
  if (r.width === 0 || r.height === 0) return
  const round = (x) => Math.round(x * 10) / 10
  meter.hidden = false
  Object.assign(meter.style, {
    left: r.left + 'px',
    top: r.top + 'px',
    width: r.width + 'px',
    height: r.height + 'px',
    borderRadius: style.borderRadius,
  })
  meter.innerHTML = '<span></span>'
  const b = meter.firstElementChild
  b.textContent = `${round(r.width)} × ${round(r.height)} px   r ${style.borderTopLeftRadius}\n字号 ${style.fontSize} / ${style.lineHeight}\n内距 ${style.padding}`
  b.style.left = Math.max(-r.left + 6, Math.min(0, innerWidth - r.left - 221)) + 'px'
  b.style.top = (r.bottom + 90 < innerHeight ? r.height + 6 : r.top >= 90 ? -85 : 4) + 'px'
  if (meter.showPopover && !meter.matches(':popover-open'))
    try {
      meter.showPopover()
    } catch {}
}
if (meter.showPopover) {
  meter.setAttribute('popover', 'manual')
  meter.style.cssText =
    'margin:0;inset:auto;position:fixed;background:none;padding:0;border:none;overflow:visible'
}
actions.meter = () => {
  if (topDialog()?.config.key === 'guide') closeDialog()
  measuring = !measuring
  root.dataset.measure = String(measuring)
  hideMeter()
  toast(
    measuring ? '指向控件或按 Tab 查看尺寸' : '量尺已关闭',
    measuring ? '关闭量尺' : '',
    measuring ? actions.meter : null,
    measuring ? 1000000 : 2500,
  )
}
document.addEventListener('pointermove', (ev) => {
  if (measuring) measure(ev.target)
})
document.addEventListener('focusin', (ev) => {
  if (measuring) measure(ev.target)
})
document.addEventListener(
  'scroll',
  () => {
    if (measuring) hideMeter()
  },
  true,
)
document.addEventListener('keydown', (ev) => {
  if (ev.isComposing || composing || ev.defaultPrevented) return
  const key = ev.key.toLowerCase(),
    mod = ev.ctrlKey || ev.metaKey
  if (mod && ev.altKey && ['0', '8', '9'].includes(key)) {
    ev.preventDefault()
    trigger({ 0: 'guide', 8: 'compare', 9: 'meter' }[key])
    return
  }
  if (topDialog() || pop) return
  if (ev.target.dataset.live === 'term' || ev.target.dataset.live?.startsWith('hcInput:')) return
  if (mod && key === 'k') {
    ev.preventDefault()
    actions.command()
    return
  }
  if (mod && ev.shiftKey && key === 'n') {
    ev.preventDefault()
    actions.capture()
    return
  }
  if (mod && key === 's') {
    if (section === 'notes' && view.id) {
      ev.preventDefault()
      actions.noteSave()
    }
    if (section === 'home' && view.draft) {
      ev.preventDefault()
      actions.boardSave()
    }
    return
  }
  if (key === 'f8') {
    ev.preventDefault()
    focusEl($('#feedback button'))
    return
  }
  if (key === 'escape') {
    if (measuring) {
      actions.meter()
      return
    }
    if (S.focus) {
      actions.focus()
      return
    }
    if (section === 'notes' && view.pdfFind) {
      actions.pdfFind()
      return
    }
    if (section === 'home' && view.draft) {
      actions.boardCancel()
      return
    }
    const exit = {
      tasks: 'taskClose',
      inbox: 'captureClose',
      plugins: 'pluginClose',
      automations: 'jobClose',
      safe: 'safeClose',
    }
    if (view.id && exit[section]) trigger(exit[section])
  }
  if (key === '/' && !mod && !ev.altKey && !ev.target.matches('input,textarea,select,[contenteditable]')) {
    ev.preventDefault()
    guide()
  }
})
window.addEventListener('hashchange', () => {
  const next = location.hash.slice(1) || 'home'
  if (catalog.has(next)) showScene(next, false)
  else showScene('home', false)
})
