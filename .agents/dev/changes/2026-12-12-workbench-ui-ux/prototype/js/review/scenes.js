'use strict'

// 场景是可编辑界面与弹层的直接入口。共享跨模块数据，不把目录当成产品页面。
const anchor = (cmd) => findControl(cmd) || $('.top-right .btn') || $('#main')
const firstId = (xs) => xs[0]?.id
function showScene(key, historyUpdate = true) {
  const route = catalog.get(key) || catalog.get('home')
  // 场景跳转也要经过当前表单的离开保护。继续编辑时保留原始界面和地址。
  const protectedDialog = [...layers].reverse().find((dialog) => dialog.config.exit)
  if (protectedDialog) {
    while (topDialog() !== protectedDialog) closeDialog(topDialog(), false)
    const proceed = () => showScene(route.key)
    if (protectedDialog.config.exit(protectedDialog, proceed) === false) {
      if (!historyUpdate) storeLocation(S.scene || section, true)
      return
    }
    closeDialog(protectedDialog, false)
  }
  const group = route.group,
    suffix = route.key.slice(group.length + 1)
  function open() {
    closeLayers()
    clearToast()
    if (group === 'empty') {
      visitVault(store.get('海边日记') || makeData('海边日记', true))
    } else if (d.empty && group !== 'start' && route.key !== 'home') {
      visitVault(store.get('山海工作室') || makeData())
    }
    S.launch = group === 'start'
    S.focus = false
    S.rail = true
    hostType = ['web', 'phone'].includes(group) ? group : 'desktop'
    if (group === 'window' || group === 'phone') {
      const sizes = {
        320: 640,
        390: 844,
        768: 1024,
        800: 680,
        819: 680,
        820: 680,
        1024: 768,
        1280: 800,
        1440: 900,
      }
      deviceW = Number(suffix) || 390
      deviceH = sizes[deviceW]
    } else deviceW = deviceH = 0
    if (group === 'theme') {
      const [theme, mode] = suffix.split('-')
      Object.assign(pref, { theme, mode })
    }
    if (group === 'font') pref.font = parseInt(suffix, 10)
    if (group === 'density') Object.assign(pref, { density: suffix, motion: 'reduce' })
    const phoneFrame = group === 'phone'
    const base = phoneFrame
      ? {
          'task-detail': 'tasks',
          'settings-nav': 'settings',
          'safe-accounts': 'safe',
          'safe-detail': 'safe',
          'homecli-history': 'homecli',
          'homecli-agents': 'homecli',
          'homecli-detail': 'homecli',
        }[suffix] || suffix
      : group === 'web' && suffix === 'tasks'
        ? 'tasks'
        : group
    const target = Object.hasOwn(modules, base) ? base : 'home'
    const requested = target
    section = enabled(target) ? target : 'plugins'
    if (!S.tabs.includes(section)) S.tabs.push(section)
    view = U[section]
    Object.assign(view, { id: '', q: '', view: '', selected: [] })
    S.collapsed[section] = false
    S.scene = route.key
    if (historyUpdate) storeLocation(route.key)
    else if (location.hash && location.hash !== '#' + route.key) storeLocation(route.key, true)
    if (section !== requested) {
      view.id = requested
      draw()
      toast(pluginName(requested) + '已停用。可从详情重新启用。')
      return
    }
    if (section === 'home') Object.assign(U.home, { draft: null })
    if (section === 'notes') Object.assign(U.notes, { area: 'all', mode: 'edit', pdfFind: false })
    if (section === 'tasks') Object.assign(U.tasks, { filter: '', graph: false })
    if (section === 'inbox') U.inbox.source = ''
    if (section === 'mail') {
      U.mail.address = ''
      U.mail.contact = contacts()[0]
    }
    if (section === 'ledger') {
      U.ledger.account = ''
      U.ledger.month = '2026-12'
    }
    if (section === 'ssh') U.ssh.setting = ''
    if (section === 'plugins') U.plugins.filter = ''
    if (section === 'automations') U.automations.plan = ''
    if (section === 'health') {
      clearTimeout(healthTimer)
      view.check = ''
      view.result = null
    }
    if (section === 'safe') {
      if (suffix && (group === 'safe' || suffix.startsWith('safe-')) && !d.safe.password) setupExampleSafe()
      Object.assign(view, { shown: false, aid: '', filters: [], step: 'entries', pendingScene: '' })
    }
    if (group === 'home' && suffix === 'return') d.welcome = false
    if (group === 'home' && !suffix) d.welcome = true
    draw({ fresh: true })
    if (group === 'start' && suffix) {
      actions.tour(['tour', 'tour-inbox', 'tour-notes'].indexOf(suffix))
      return
    }
    if (group === 'empty' && suffix === 'edit') {
      actions.boardEdit()
      return
    }
    if (group === 'font' && suffix === '18-catalog') {
      openCatalog()
      return
    }
    if (group === 'web' && suffix === 'tasks') {
      U.tasks.quick = '从网页记录今天的日程'
      draw({ focus: 'quickTask' })
      return
    }
    if (group === 'phone') {
      if (suffix.startsWith('safe-')) sceneHooks.safe(suffix.slice(5))
      else if (suffix.startsWith('homecli-'))
        sceneHooks.homecli(suffix === 'homecli-detail' ? 'history-detail' : suffix.slice(8))
      else if (suffix === 'homecli') sceneHooks.homecli('terminal')
      else if (suffix === 'drawer') actions.navigation()
      else if (suffix === 'tour') actions.tour(0)
      else if (suffix === 'task-detail' && d.tasks.length) {
        view.id = firstId(d.tasks)
        draw()
      } else if (suffix === 'settings-nav') actions.subnav()
      else if (['quick', 'edit', 'catalog', 'params', 'notifications'].includes(suffix)) sceneHooks.home(suffix)
      return
    }
    if (group === 'home' && suffix === 'new') {
      nav('notes', (u) => Object.assign(u, { q: '', view: 'all', area: 'all' }), false)
      S.scene = route.key
      return
    }
    if (suffix && sceneHooks[group]) sceneHooks[group](suffix)
  }
  if (
    !historyUpdate &&
    location.hash &&
    S.scene &&
    S.scene !== route.key &&
    ((section === 'home' && boardDirty()) || (section === 'notes' && d.editor[U.notes.id]))
  )
    storeLocation(S.scene, true)
  if (section === 'safe' && (group === 'safe' || (group === 'phone' && suffix.startsWith('safe')))) open()
  else shouldLeave(open)
}
actions.scene = (key) => showScene(key)
