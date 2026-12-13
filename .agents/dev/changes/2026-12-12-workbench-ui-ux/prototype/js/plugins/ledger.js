'use strict'

// 账本。一笔流水只写一次。摘要、报表和日历读取同一组整数分值。
const ledgerNav = [
  ['overview', '收支总览', 'layout-dashboard'],
  ['records', '流水', 'list'],
  ['accounts', '账户', 'wallet'],
  ['budgets', '预算', 'chart-pie'],
  ['recurring', '固定收支与贷款', 'repeat'],
  ['calendar', '日历', 'calendar-days'],
  ['reports', '报表', 'chart-no-axes-combined'],
  ['books', '账本设置', 'settings-2'],
  ['backups', '导入与恢复', 'archive-restore'],
]
const book = () => find(d.books, U.ledger.book) || d.books[0]
const money = (value, currency = book().currency) =>
  currency + ' ' + (value / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const sum = (xs) => xs.reduce((s, x) => s + x.cents, 0)
const totalFor = (xs, positive) => sum(xs.filter((x) => x.cents !== 0 && x.cents > 0 === positive && !x.to))
const cents = (x) => Math.round(Number(x) * 100)
const balance = (a, b) =>
  a.balance + sum(b.entries.filter((x) => x.account === a.name)) - sum(b.entries.filter((x) => x.to === a.name))
const entryRow = (x) =>
  row(
    x.title,
    x.date + ' · ' + x.category + ' · ' + x.account + (x.to ? ' → ' + x.to : ''),
    'entryEdit:' + x.id,
    x.to ? 'arrow-right-left' : x.cents > 0 ? 'arrow-down-left' : 'arrow-up-right',
    false,
    `<span class="amount ${x.cents > 0 ? 'good' : ''}">${e(money(x.cents))}</span>`,
  )
function trend(b, month) {
  const [y, m] = month.split('-').map(Number)
  const list = Array.from({ length: 6 }, (_, i) => {
    const k = new Date(Date.UTC(y, m + i - 6, 1)).toISOString().slice(0, 7),
      xs = b.entries.filter((x) => x.date.startsWith(k))
    return [k, totalFor(xs, true), Math.abs(totalFor(xs, false))]
  })
  const mx = Math.max(1, ...list.flatMap((x) => x.slice(1)))
  return `<div class="panel stack"><div class="bar"><h3>近六个月收支</h3><div class="actions">${badge('收入', 'ok')}${badge('支出', 'hot')}</div></div>
 <div class="trend">${join(list, ([k, a, z]) => `<button class="trend-col" data-a="period:${k}" title="${k}　收入 ${money(a)}　支出 ${money(z)}"><span class="bar-pair"><i style="height:${Math.max((a / mx) * 100, 2)}%"></i><i style="height:${Math.max((z / mx) * 100, 2)}%"></i></span><small>${k.slice(5)}月</small></button>`)}</div></div>`
}
const bookLabels = {
  trend: '收支趋势',
  accounts: '账户余额',
  records: '最近流水',
  budgets: '当月预算',
  recurring: '固定收支下一期',
  loan: '贷款补记',
}
function budgetBars(xs, b) {
  return (
    join(b.budgets, (o) => {
      const used = Math.abs(
        totalFor(
          xs.filter((x) => x.category === o.category),
          false,
        ),
      )
      return `<div class="stack" style="padding:14px"><div class="bar"><strong>${e(o.category)}</strong><small>${e(money(used))} / ${e(money(o.amount))}</small>${I('pencil', '修改预算', 'budgetNew:' + o.id)}</div><progress max="${o.amount}" value="${used}"></progress></div>`
    }) || '<p class="setting sub">本月暂无预算。</p>'
  )
}
function ledgerOverview(xs, b, m) {
  const cards = {
    trend: trend(b, m),
    accounts: sectionBlock(
      '账户余额',
      join(b.accounts, (a) => setting(a.name, '', `<strong class="amount">${e(money(balance(a, b)))}</strong>`)),
      B('管理账户', 'sub:accounts', '', 'mini ghost'),
    ),
    records: sectionBlock(
      '最近流水',
      join(xs.slice(0, 5), entryRow) || '<p class="setting sub">本月没有流水。</p>',
      B('全部流水', 'sub:records', '', 'mini ghost'),
    ),
    budgets: sectionBlock('当月预算', budgetBars(xs, b), B('查看预算', 'sub:budgets', '', 'mini ghost')),
    recurring: sectionBlock(
      '固定收支下一期',
      join(b.recurring.slice(0, 2), (x) => row(x.title, x.date, 'recurringNew:' + x.id, 'repeat')) ||
        '<p class="setting sub">暂无已排定的下一期。</p>',
      B('查看固定收支', 'sub:recurring', '', 'mini ghost'),
    ),
    loan: sectionBlock(
      '贷款补记',
      '<p class="setting sub">' + (b.recurring.filter((x) => x.kind === '贷款').length || '暂无') + ' 笔贷款</p>',
      B('查看贷款', 'sub:recurring', '', 'mini ghost'),
    ),
  }
  return `<div class="two ledger-cards">${join(b.order, (k) => cards[k])}</div>`
}
pages.ledger = () => {
  const u = U.ledger,
    v = u.view || 'overview',
    b = book(),
    m = u.month || '2026-12'
  const side =
    sideTitle('账本', I('plus', '新建账本', 'bookNew')) +
    `<select aria-label="当前账本" data-change="book">${opts(
      d.books.map((b) => [b.id, b.name]),
      b.id,
    )}</select>` +
    navRows(ledgerNav, v) +
    '<hr>' +
    pick('财务笔记', 'journal', 'notebook-pen')
  const entries = b.entries.filter((x) => x.date.startsWith(m)).sort((a, b) => b.date.localeCompare(a.date))
  const income = totalFor(entries, true),
    expense = -totalFor(entries, false)
  const sums = `<div class="four summary">${join(
    [
      ['本月收入', income, 'good'],
      ['本月支出', expense, ''],
      ['本月结余', income - expense, ''],
      ['账户总额', b.accounts.reduce((s, a) => s + balance(a, b), 0), ''],
    ],
    ([title, val, c], i) => {
      const [amount, fraction] = money(val).slice(b.currency.length + 1).split('.')
      return `<button class="panel stack" data-a="sub:records"><small>${title}</small>
        <strong class="num ${c}" data-count="book-${i}"><span>${e(b.currency)}</span> ${e(amount)}<span class="fraction">.${e(fraction)}</span></strong></button>`
    },
  )}</div>`
  const accounts = join(b.accounts, (a) =>
    row(
      a.name,
      '查看账户流水',
      'byAccount:' + a.id,
      'wallet',
      false,
      `<strong class="num">${money(balance(a, b))}</strong>`,
    ),
  )
  const tools =
    v === 'overview'
      ? I('sliders-horizontal', '调整总览卡片', 'arrange') + I('notebook-pen', '财务笔记', 'journal')
      : v === 'records'
        ? B('导入账单', 'entryImport', 'upload')
        : v === 'accounts'
          ? B('新增账户', 'accountNew', 'plus')
          : v === 'budgets'
            ? B('新增预算', 'budgetNew', 'plus')
            : v === 'recurring'
              ? B('新建固定收支', 'recurringNew', 'plus')
              : ''
  const bar = head(
    ledgerNav.find((x) => x[0] === v)?.[1] || '账本',
    tools + B('记一笔', 'entryNew', 'plus', 'primary'),
    b.name,
  )
  const periods = `<div class="bar"><div class="flex">${I('chevron-left', '上个月', 'month:-1')}<strong class="num">${m}</strong>${I('chevron-right', '下个月', 'month:1')}${B('本月', 'month:0', '', 'mini ghost')}</div><small>${entries.length} 笔流水</small></div>`
  let body = ''
  switch (v) {
    case 'overview':
      body = periods + sums + ledgerOverview(entries, b, m)
      break
    case 'records':
      body =
        periods +
        `<div class="filterbar">${search('搜索流水', 'search', u.q)}<select style="width:auto" aria-label="筛选账户" data-change="ledgerAccount">${opts([['', '全部账户'], ...b.accounts.map((x) => [x.name, x.name])], u.account)}</select></div><div class="group">${
          join(
            entries.filter(
              (x) =>
                (!u.account || x.account === u.account || x.to === u.account) &&
                has(x.title + x.category + x.body, u.q),
            ),
            entryRow,
          ) || empty('receipt', '当前没有匹配的流水')
        }</div>`
      break
    case 'accounts':
      body =
        sectionBlock('账户', accounts) +
        sectionBlock(
          '收支字典',
          `<div class="wrap" style="padding:14px">${join(b.categories, (x) => badge(x))}</div>`,
          B('新增字典条目', 'dictionaryNew', 'plus', 'compact'),
        )
      break
    case 'budgets':
      body = periods + `<div class="group">${budgetBars(entries, b)}</div>`
      break
    case 'recurring':
      body = sectionBlock(
        '固定收支与贷款',
        join(b.recurring, (x) =>
          row(x.title, x.kind + ' · ' + x.date, 'recurringNew:' + x.id, 'repeat', false, badge(money(x.amount))),
        ) || empty('repeat', '尚未安排固定收支', '添加房租、订阅或贷款记录。'),
      )
      break
    case 'calendar':
      body = calendar(m, entries, 'ledgerDay', (x) => money(x.cents).split(' ')[1])
      break
    case 'reports':
      body =
        periods +
        sums +
        trend(b, m) +
        sectionBlock(
          '分类支出',
          join(b.categories, (k) =>
            setting(
              k,
              '',
              `<strong class="num">${money(
                -totalFor(
                  entries.filter((x) => x.category === k),
                  false,
                ),
              )}</strong>`,
            ),
          ),
        )
      break
    case 'books':
      body = sectionBlock(
        '全部账本',
        join(d.books, (b) => row(b.name, b.currency, 'bookEdit:' + b.id, 'wallet', false, svg('pencil'))),
        B('新建账本', 'bookNew', 'plus', 'compact'),
      )
      break
    case 'backups':
      body = sectionBlock(
        '导入与恢复',
        setting('导入账单', '在确认前预览演示流水。', B('导入账单', 'entryImport')) +
          setting('备份当前账本', '在本页保留一份快照。刷新后清空。', B('备份', 'bookBackup')) +
          setting(
            '恢复备份',
            u.backup ? '已备份 ' + u.backup.name : '本次会话没有备份。',
            B('恢复', 'bookRestore', '', '', dis(!u.backup || u.backup.id !== b.id)),
          ),
      )
      break
  }
  return layout(side, bar + body)
}
actions.period = (m) => {
  view.month = m
  view.view = 'records'
  draw()
}
changes.book = (el) => {
  Object.assign(view, { book: el.value, q: '', account: '', view: 'overview' })
  draw()
}
changes.ledgerAccount = (el) => {
  view.account = el.value
  draw()
}
actions.byAccount = (id) => {
  view.account = find(book().accounts, id).name
  view.view = 'records'
  draw()
}
actions.bookNew = () => actions.bookEdit('')
actions.bookEdit = (id) => {
  const b = find(d.books, id)
  editor(
    b ? '账本设置' : '新建账本',
    field('名称', 'name', b?.name, 'text', 'required autofocus') +
      sel('本位币', 'currency', ['CNY', 'TWD', 'USD', 'EUR'], b?.currency, b ? 'disabled' : ''),
    (v, f) => {
      if (d.books.some((x) => x !== b && x.name === v.name.trim())) return error(f, '已有同名账本。', 'name')
      const x = b || makeBook(v.name)
      Object.assign(x, v)
      if (!b) d.books.push(x)
      Object.assign(U.ledger, { book: x.id, view: 'overview', account: '', q: '' })
    },
    b ? '保存' : '创建',
  )
}
function entryEditor(x, date = today) {
  const b = book(),
    editing = !!x,
    accounts = b.accounts.map((x) => x.name)
  x = x || { id: uid(), date, account: accounts[0], kind: '支出', title: '', body: '' }
  const type = x.to ? '转账' : x.cents > 0 ? '收入' : '支出'
  const form =
    sel('交易类型', 'kind', ['支出', '收入', '转账'], type, 'data-change="entryType"') +
    field('事项', 'title', x.title, 'text', 'required autofocus') +
    `<div class="formgrid">${field('金额 · ' + b.currency, 'amount', x.cents ? Math.abs(x.cents / 100).toFixed(2) : '', 'number', 'min="0.01" max="999999999.99" step="0.01" placeholder="0.00" required')}
 ${field('业务日期', 'date', x.date, 'date', 'required')}
 ${sel('资金账户', 'account', accounts, x.account)}${sel('分类', 'category', b.categories, x.category)}</div>
 <div id="transfer" class="stack" ${type === '转账' ? '' : 'hidden'}>${sel('转入账户', 'to', accounts, x.to || accounts[1])}${accounts.length < 2 ? callout('请先在账户页面新增一个不同的账户。', 'warn') + B('新增账户', 'accountNew', 'plus', 'compact') : ''}</div>` +
    field('对方', 'other', x.other) +
    field('备注', 'body', x.body, 'area') +
    field('凭证名称', 'receipt', x.receipt, 'text', 'placeholder="例：印刷收据.pdf"')
  editor(
    editing ? '编辑流水' : '记一笔',
    form,
    (v, f) => {
      if (offline) return error(f, '模拟连接中断，内容尚未保存。')
      if (v.kind === '转账' && v.account === v.to) return error(f, '转入与转出账户应当不同。', 'to')
      if (!editing) b.entries.unshift(x)
      Object.assign(x, v, {
        cents: cents(v.amount) * (v.kind === '收入' ? 1 : -1),
        to: v.kind === '转账' ? v.to : '',
        title: v.title.trim(),
      })
      U.ledger.month = v.date.slice(0, 7)
      U.ledger.account = ''
      U.ledger.q = ''
      return () => {
        if (topDialog()) closeDialog()
        draw()
        toast('已记录 ' + v.title, '查看流水', () => nav('ledger', (u) => (u.view = 'records')))
      }
    },
    '保存',
    {
      width: 520,
      left: editing
        ? B('删除', 'entryDelete:' + x.id, 'trash-2', 'ghost danger') + '<div class="grow"></div>'
        : '',
    },
  )
}
changes.entryType = (el) => {
  $('#transfer').hidden = el.value !== '转账'
}
actions.entryNew = (date) => entryEditor(null, date || today)
actions.entryEdit = (id) => entryEditor(find(book().entries, id))
actions.entryDelete = (id) =>
  confirmAction(
    '删除流水？',
    find(book().entries, id).title,
    '删除',
    () => {
      remove(book().entries, id)
      closeDialog()
      draw()
    },
    true,
  )
actions.ledgerDay = (date) =>
  modal(
    date,
    join(
      book().entries.filter((x) => x.date === date),
      entryRow,
    ) || empty('calendar', '当天没有流水'),
    B('记一笔', 'entryNew:' + date, 'plus', 'primary'),
  )
actions.accountNew = () =>
  editor(
    '新增账户',
    field('账户名称', 'name', '', 'text', 'required') +
      field('期初余额', 'initial', '0.00', 'number', 'step="0.01" required'),
    (v, f) => {
      if (book().accounts.some((a) => a.name === v.name)) return error(f, '已有这个账户。', 'name')
      book().accounts.push({ id: uid(), name: v.name, balance: cents(v.initial) })
      return () => {
        if ($('#transfer'))
          for (const el of $$('[name=account],[name=to]', topDialog()))
            el.add(new Option(v.name, v.name, false, el.name === 'to'))
        draw()
      }
    },
    '添加',
  )
actions.dictionaryNew = () =>
  promptText(
    '新增字典条目',
    '分类名称',
    '',
    (v, f) => {
      if (book().categories.includes(v)) return error(f, '该分类已存在。', 'value')
      book().categories.push(v)
    },
    '添加',
  )
actions.budgetNew = (id) => {
  const b = book(),
    item = find(b.budgets, id)
  editor(
    id ? '修改预算' : '新增预算',
    sel('分类', 'category', b.categories, item?.category) +
      field('每月额度', 'amount', item ? item.amount / 100 : '', 'number', 'min="0.01" step="0.01" required'),
    (v, f) => {
      if (b.budgets.some((x) => x !== item && x.category === v.category))
        return error(f, '已为此分类设置预算。', 'category')
      const x = item || { id: uid() }
      Object.assign(x, v, { amount: cents(v.amount) })
      if (!item) b.budgets.push(x)
    },
  )
}
actions.recurringNew = (id) => {
  const r = find(book().recurring, id)
  editor(
    id ? '修改固定收支' : '新建固定收支',
    field('名称', 'title', r?.title, 'text', 'required') +
      sel('类型', 'kind', ['支出', '收入', '贷款'], r?.kind) +
      field('金额', 'amount', r ? r.amount / 100 : '', 'number', 'min="0.01" step="0.01" required') +
      field('下次日期', 'date', r?.date || today, 'date', 'required') +
      sel('周期', 'cycle', ['每月', '每周', '每年'], r?.cycle),
    (v) => {
      const x = r || { id: uid() }
      Object.assign(x, v, { amount: cents(v.amount) })
      if (!r) book().recurring.push(x)
    },
  )
}
actions.journal = () =>
  editor('财务笔记', field('账本 · ' + book().name, 'body', book().journal, 'area', 'rows="8"'), (v) => {
    book().journal = v.body
  })
actions.arrange = () => {
  let order = [...book().order]
  const dlg = editor('调整总览卡片', '<div id="arrange"></div>', () => {
    book().order = order
  })
  function refresh() {
    $('#arrange', dlg).innerHTML = join(order, (k, i) =>
      setting(
        bookLabels[k],
        '',
        I('arrow-up', '上移 ' + bookLabels[k], 'arr:' + i + ':-1', '', dis(!i)) +
          I('arrow-down', '下移 ' + bookLabels[k], 'arr:' + i + ':1', '', dis(i === order.length - 1)),
      ),
    )
  }
  actions.arr = (i, el, n) => {
    order.splice(+i + Number(n), 0, order.splice(+i, 1)[0])
    refresh()
  }
  refresh()
}
actions.entryImport = () =>
  editor(
    '导入账单',
    callout('每行填写日期、事项、金额，逗号分隔。负数表示支出。') +
      field('预览账单', 'text', today + ',入场券,-35.00', 'area', 'required'),
    (v, f) => {
      const rows = v.text
        .trim()
        .split('\n')
        .map((row) => row.split(/[,，]/).map((x) => x.trim()))
      if (
        !rows.every(
          ([date, n, amt]) =>
            /^\d{4}-\d{2}-\d{2}$/.test(date) && n && /^-?\d+(\.\d{1,2})?$/.test(amt) && +amt !== 0,
        )
      )
        return error(f, '请检查日期、事项和金额。', 'text')
      return () =>
        confirmAction(
          '导入 ' + rows.length + ' 条流水？',
          '目标账本为「' + book().name + '」。',
          '确认导入',
          () => {
            rows.forEach(([date, title, amount]) =>
              book().entries.unshift({
                id: uid(),
                date,
                title,
                cents: cents(amount),
                account: book().accounts[0].name,
                category: '其他',
                body: '',
              }),
            )
            view.month = rows[0][0].slice(0, 7)
            view.view = 'records'
            draw()
          },
        )
    },
    '检查账单',
  )
actions.bookBackup = () => {
  view.backup = clone(book())
  draw()
  toast('已在本页生成账本快照')
}
actions.bookRestore = () =>
  confirmAction(
    '恢复账本备份？',
    '将以备份中的 ' + view.backup.entries.length + ' 条流水覆盖此演示账本。',
    '恢复',
    () => {
      Object.assign(book(), clone(view.backup))
      draw()
      toast('账本已恢复')
    },
    true,
  )

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.ledger = (k) => {
  const sub = {
    'account-new': 'accounts',
    'dictionary-new': 'accounts',
    'budget-new': 'budgets',
    'recurring-new': 'recurring',
    import: 'records',
  }
  view.view = sub[k] || ledgerNav.find((x) => x[0] === k)?.[0] || 'overview'
  draw()
  trigger(
    {
      create: 'entryNew',
      'new-book': 'bookNew',
      arrange: 'arrange',
      journal: 'journal',
      'account-new': 'accountNew',
      'dictionary-new': 'dictionaryNew',
      'budget-new': 'budgetNew',
      'recurring-new': 'recurringNew',
      import: 'entryImport',
    }[k],
  )
}
