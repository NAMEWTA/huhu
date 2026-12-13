'use strict'

// 健康中心、系统设置与主题参数。
const healthItems = ['插件', '文件', '索引', '文件监听', 'HomeCLI', '保险箱']
function checkTree(u, state, busy, done) {
  const phase = busy ? 'running' : done ? 'result' : 'idle'
  const destinations = ['plugins', 'notes', 'notes', 'settings', 'homecli', 'safe']
  const summary = done ? '本页模拟检查完成 · ' + u.at : '运行后在这里查看各项状态。'
  const tone = busy ? 'violet' : !done ? '' : u.result.includes('连接中断') ? 'red' : 'ok'
  return `<section class="check-tree" data-phase="${phase}" aria-label="运行诊断">
    <header class="health-header">${tile('activity')}
      ${label('运行诊断', summary, true)}
      <span class="health-state badge ${tone}">${busy ? '<i class="run-ring"></i>' : ''}${e(state)}</span>
    </header>
    <ol aria-busy="${busy}">${join(healthItems, (name, i) => {
      const result = done ? u.result[i] : busy ? '检查中' : '未检查'
      const type = !done ? phase : result === '正常' ? 'pass' : result === '连接中断' ? 'fail' : 'notice'
      const icon = busy ? '<i class="run-ring"></i>' : svg({
        idle: 'circle', pass: 'circle-check', fail: 'x', notice: 'info',
      }[type], 15)
      return `<li class="check-branch" data-branch="check-${i}" data-result="${type}">
        ${icon}<strong>${name}</strong>
        <span class="branch-result">${e(result)}</span>
        ${done ? I('arrow-up-right', '前往 ' + name, 'nav:' + destinations[i]) : ''}
        <span class="check-wait">${busy ? '<span>等待本页诊断</span><i></i>' : ''}</span>
      </li>`
    })}</ol>
    <footer><small>导出只包含模拟诊断状态，不包含口令、笔记或演示邮件。</small></footer>
  </section>`
}
pages.health = () => {
  const u = U.health,
    v = u.view || 'checks'
  const side =
    sideTitle('健康中心') +
    navRows(
      [
        ['checks', '运行诊断', 'activity'],
        ['logs', '事件日志', 'scroll-text'],
        ['notifications', '通知', 'bell'],
      ],
      v,
    )
  if (v === 'logs')
    return layout(
      side,
      head('事件日志') +
        search('搜索事件', 'search', u.q) +
        `<div class="group">${
          join(
            d.events.filter((x) => has(x, u.q)),
            (x) => setting(x, '演示资料库', badge('信息', 'blue')),
          ) || empty('search', '没有事件记录')
        }</div>`,
    )
  if (v === 'notifications')
    return layout(side, head('通知', B('全部已读', 'readAll', 'check-check', 'compact')) + alertsHtml())
  const state = u.check || '尚未检查',
    busy = state === '正在检查',
    done = !!u.result
  return layout(
    side,
    head(
      '健康中心',
      B('导出诊断', 'exportHealth', 'download', 'compact', dis(!done)) +
        B(busy ? '取消检查' : '运行诊断', busy ? 'stopHealth' : 'healthRun', busy ? 'x' : 'play', 'primary'),
    ) +
      checkTree(u, state, busy, done),
    'diagnostic',
  )
}
let healthTimer
actions.healthRun = () => {
  const u = U.health
  clearTimeout(healthTimer)
  u.check = '正在检查'
  u.result = null
  draw({ focus: 'stopHealth' })
  announce(u.check)
  healthTimer = setTimeout(() => {
    if (U.health !== u) return
    u.result = offline
      ? healthItems.map(() => '连接中断')
      : ['正常', '正常', '正常', '仅演示', '未连接宿主', d.safe.locked ? '已锁定' : '正常']
    u.check = offline ? '模拟连接异常' : '模拟诊断完成'
    u.at = nowKey()
    d.events.unshift(u.check + ' · ' + u.at)
    if (section === 'health') {
      const restore = inputId(document.activeElement) === 'stopHealth'
      draw(restore ? { focus: 'healthRun' } : {})
      announce(u.check)
    }
  }, 760)
}
actions.stopHealth = () => {
  clearTimeout(healthTimer)
  U.health.check = '已取消'
  U.health.result = null
  draw({ focus: 'healthRun' })
  announce(U.health.check)
}
actions.exportHealth = () =>
  saveFile(
    'Huhu-模拟诊断.json',
    JSON.stringify(
      { time: view.at, results: Object.fromEntries(healthItems.map((n, i) => [n, view.result[i]])) },
      null,
      2,
    ),
  )

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.health = (k) => {
  if (k === 'report') actions.healthRun()
  else actions.sub(k)
}
