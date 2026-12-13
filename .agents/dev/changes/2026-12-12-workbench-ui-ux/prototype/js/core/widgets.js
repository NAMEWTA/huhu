'use strict'

// 工作台和各模块共用的日历、双栏详情、键值列表和任务勾选。
function calendar(month, items, prefix, format = (x) => x.title) {
  const [y, m] = month.split('-').map(Number),
    days = new Date(y, m, 0).getDate()
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7
  const daysHtml = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => {
    const n = i + 1 - lead
    if (n < 1 || n > days) return '<span class="day"></span>'
    const date = month + '-' + String(n).padStart(2, '0')
    const entries = items.filter((x) => x.date === date)
    return `<button class="day ${date === today ? 'today' : ''}" data-a="${prefix}:${date}" aria-label="${date}，${entries.length}条"><span>${n}</span>${join(entries.slice(0, 2), (x) => badge(format(x), x.done ? '' : 'blue'))}${entries.length > 2 ? '<small>+' + (entries.length - 2) + '</small>' : ''}</button>`
  }).join('')
  return `<div class="stack"><div class="center">${I('chevron-left', '上个月', 'month:-1')}<strong class="num">${y} 年 ${m} 月</strong>${I('chevron-right', '下个月', 'month:1')}${B('今天', 'month:0', '', 'compact ghost')}</div><div class="calendar">${join([...'一二三四五六日'], (x) => '<div class="week">' + x + '</div>')}${daysHtml}</div></div>`
}
actions.month = (step) => {
  const [y, m] = (view.month || today.slice(0, 7)).split('-').map(Number)
  view.month =
    step === '0' ? today.slice(0, 7) : new Date(Date.UTC(y, m - 1 + Number(step), 1)).toISOString().slice(0, 7)
  draw()
}
const detailPanel = (title, html, close, tools = '', cls = '') =>
  `<section class="detail ${cls}" data-target="${e(section + ':' + view.id)}"><header>${I('arrow-left', '返回列表', close, 'touch-only')}<h2>${e(title)}</h2><div class="actions">${tools}${I('x', '关闭详情', close, 'desktop-only')}</div></header><div class="scroll stack grow" data-scroll="detail">${html}</div></section>`
function dual(side, body, detail, width = 0, cls = '') {
  const content = `<div class="page-body" data-scroll="page"><div class="sheet-inner ${cls}">${body}</div></div>`
  return layout(side, detail ? `<div class="details-grid">${content}${detail}</div>` : content, '', width, true)
}

const facts = (pairs) => `<dl class="facts">${join(pairs, ([k, v]) => `<dt>${e(k)}</dt><dd>${e(v)}</dd>`)}</dl>`

function taskCheck(t) {
  const caption = (t.done ? '撤销完成 ' : '完成任务 ') + t.title
  return `<button class="check-task ${t.done ? 'checked' : ''}" data-a="taskToggle:${t.id}" ${titleAttr(caption)} ${press(t.done)}><span class="ring">${svg('check')}</span></button>`
}

// 版本历史与 HomeCLI 的演示差异。
const changesDemo = [
  ['走访记录.md', '补拍旧码头', '补拍北入口和旧码头'],
  ['手册/图例.md', '红色实线', '赭色实线'],
]
const diffBlock = (a, b) =>
  `<div class="diff">${join(a.split('\n'), (l) => `<span class="old">− ${e(l)}</span>`)}${join(b.split('\n'), (l) => `<span class="new">+ ${e(l)}</span>`)}</div>`
actions.fileDiff = (i) => {
  const [n, a, b] = changesDemo[i]
  modal(n, diffBlock(a, b), B('关闭', 'close'), { width: 620 })
}
