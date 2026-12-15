'use strict'

// 模拟数据只驻留在当前页。条目和账号分别以 ID 定位，绝不复用上一账号的密码显示状态。
const safeDemo = 'huhu-demo-2026'
function safeLog(title) {
  d.safe.logs.unshift({ when: nowKey(), title })
}
function setupExampleSafe() {
  const s = d.safe
  if (s.password) return
  const tag = (name, color) => ({ id: uid(), name, color })
  const acc = (account, secret, phone, email, note) => ({ id: uid(), account, secret, phone, email, note })
  const [work, print, privateTag, team] = (s.tags = [
    tag('工作', 'blue'),
    tag('印刷', 'orange'),
    tag('个人', 'green'),
    tag('协作', 'purple'),
  ])
  s.password = safeDemo
  s.locked = false
  s.rows = [
    {
      id: uid(),
      title: '地图印刷',
      url: 'https://print.example.test',
      tagIds: [work.id, print.id],
      accounts: [
        acc(
          '山海工作室',
          'sample-studio-26',
          '+886 900 000 001',
          'studio@example.test',
          '工作室主账号，用于下单和确认印刷费用。',
        ),
        acc(
          '林可 · 校对',
          'sample-proof-02',
          '+886 900 000 002',
          'proof@example.test',
          '只审阅北入口和旧码头的地图校样。',
        ),
        acc('张三 · 交付', '', '', 'delivery@example.test', '通过邮箱链接登录，负责接收最终文件。'),
      ],
    },
    {
      id: uid(),
      title: '协作文档',
      url: 'https://docs.example.test/team',
      tagIds: [work.id, team.id],
      accounts: [
        acc('地图项目', 'coast-workspace', '', 'map@example.test', '沿海步道编辑组'),
        acc('走访记录', 'interviews-demo', '', 'notes@example.test', '采访纪要归档'),
      ],
    },
    {
      id: uid(),
      title: '个人相册',
      url: 'https://photos.example.test',
      tagIds: [privateTag.id],
      accounts: [acc('潮汐', 'demo-tide-14', '', 'tide@example.test', '旅行照片')],
    },
    {
      id: uid(),
      title: '工作室门禁',
      url: '',
      tagIds: [],
      accounts: [acc('访客卡', 'demo-0042', '', '', '用完请归还前台。')],
    },
  ]
  safeLog('创建 4 个虚构条目 · 7 个账号')
  actions.svTouch()
}

;(() => {
  const colors = { blue: '蓝色', green: '绿色', orange: '橙色', purple: '紫色' }
  const names = { account: '账号', secret: '密码', phone: '手机号', email: '邮箱', note: '备注', url: '网址' }
  const u = () => U.safe
  const entry = () => find(d.safe.rows, u().id)
  const account = () => entry() && find(entry().accounts, u().aid)
  const tagOf = (id) => find(d.safe.tags, id)
  const tags = (item) => item.tagIds.map(tagOf).filter(Boolean)
  const tagHTML = (t) => `<span class="sv-tag sv-${t.color}">${e(t.name)}</span>`
  const tagList = (item) => `<span class="sv-tags">${join(tags(item), tagHTML)}</span>`
  const count = (id) => d.safe.rows.filter((x) => x.tagIds.includes(id)).length
  function match(item) {
    const { q, filters = [] } = u()
    if (filters === null ? item.tagIds.length : filters.some((id) => !item.tagIds.includes(id))) return null
    if (has([item.title, item.url, ...tags(item).map((t) => t.name)].join(' '), q)) return { item }
    for (const a of item.accounts) {
      const key = ['account', 'phone', 'email', 'note'].find((k) => has(a[k], q))
      if (key) return { item, hit: a, key }
    }
    return null
  }
  function select(item, a, step = 'accounts') {
    Object.assign(u(), {
      id: item?.id || '',
      aid: a?.id || item?.accounts[0].id || '',
      step: item ? step : 'entries',
      shown: false,
      view: 'list',
    })
  }
  function clearFilters() {
    Object.assign(u(), { filters: [], q: '', shown: false })
  }
  function updateResults() {
    const item = entry()
    if (item && !match(item)) select()
    u().shown = false
    draw()
  }
  const filterButton = (id, name, n, pressed, color = '') =>
    B(name + ' ' + n, 'safeTag:' + id, '', 'ghost mini sv-filter ' + color + active(pressed), press(pressed))
  function renderEntries() {
    const { q, filters = [] } = u(),
      { rows, tags } = d.safe
    const filtered = rows.map(match).filter(Boolean)
    return `<section class="sv-entries sv-stack" aria-label="个人条目">
    <div class="sv-pad">
      <div class="bar"><h2>个人条目 ${badge(filtered.length)}</h2>${B('新建条目', 'safeEntry', 'plus', 'primary compact')}</div>
      ${search('搜索名称、账号、标签或备注…', 'svSearch', q)}
      <div class="sv-tags" role="group" aria-label="同时包含所选标签">
        ${filterButton('all', '全部', rows.length, filters?.length === 0)}
        ${filterButton('none', '无标签', rows.filter((x) => !x.tagIds.length).length, filters === null)}
        ${join(tags, (t) => filterButton(t.id, t.name, count(t.id), filters?.includes(t.id), 'sv-' + t.color))}
      </div>
    </div>
    <div class="sv-scroll" data-scroll="sv-entries">
      ${
        join(
          filtered,
          ({
            item,
            hit,
            key,
          }) => `<button type="button" class="sv-item${active(item.id === u().id)}" data-a="safeDetail:${item.id}" ${press(item.id === u().id)}>
        <span class="sv-line">${svg(item.url ? 'globe' : 'key-round')}<strong class="trunc">${e(item.title)}</strong><small>${item.accounts.length} 个账号</small></span>
        <small class="trunc">${e(item.url || '未填网址')}</small>
        ${hit ? `<span class="sv-match trunc">${e(names[key])}匹配 · ${e(hit.account)}</span>` : ''}
        ${item.tagIds.length ? tagList(item) : ''}
      </button>`,
        ) ||
        empty(
          'key-round',
          rows.length ? '没有匹配的条目' : '还没有条目',
          rows.length ? '试试减少标签或更换关键词。' : '一个条目可保存多个账号。',
          rows.length ? B('清除筛选', 'svReset') : B('新建条目', 'safeEntry', 'plus'),
        )
      }
    </div></section>`
  }
  function valueField(k, value) {
    const secret = k === 'secret' && value
    return `<div class="sv-value"><div class="sv-plain"><small>${names[k]}</small><span class="${secret ? 'sv-secret' : ''}" ${secret ? 'data-masked-value' : ''}>${secret && !u().shown ? '••••••••••••' : e(value || '未填写')}</span></div><div class="actions">
    ${secret ? I(u().shown ? 'eye-off' : 'eye', u().shown ? '隐藏密码' : '显示密码', 'revealSafe', '', press(u().shown)) : ''}
    ${value ? I('copy', '复制' + names[k], 'copySafe:' + k) : ''}
  </div></div>`
  }
  function renderDetail(item) {
    const a = account(),
      hit = match(item)?.hit
    return `<div class="sv-inner" data-step="${u().step}">
  <section class="sv-accounts sv-stack" aria-label="条目和账号">
    <div class="sv-pad">
      <div class="sv-line">${I('arrow-left', '返回个人条目', 'svBack:entries', 'sv-entry-back')}<h2 class="break" tabindex="-1" data-sv-heading="accounts">${e(item.title)}</h2>
        ${I('pencil', '编辑条目', 'safeEntry:' + item.id)}${I('trash-2', '删除条目', 'safeDelete:' + item.id, 'danger')}</div>
      ${valueField('url', item.url)}${tagList(item)}
      <div class="bar"><h3>账号 ${badge(item.accounts.length)}</h3>${B('新增账号', 'svAccountForm', 'plus', 'compact')}</div>
    </div>
    <div class="sv-scroll" data-scroll="sv-a-${item.id}">
      ${join(
        item.accounts,
        (
          x,
          i,
        ) => `<button class="sv-item sv-line${active(x === a)}" type="button" data-a="svAccount:${x.id}" ${press(x === a)}>
        <span class="sv-person">${e([...x.account][0])}</span>${label(x.account, x.email || x.phone || '账号 ' + (i + 1))}
        ${hit === x ? badge('匹配', 'blue') : svg('chevron-right', 14)}</button>`,
      )}
    </div>
  </section>
  <section class="sv-detail sv-stack" aria-label="账号详情">
    ${
      !a
        ? empty('user', '选择一个账号')
        : `<div class="sv-pad">
      <div class="sv-line">${I('arrow-left', '返回账号列表', 'svBack:accounts', 'sv-account-back')}<h2 tabindex="-1" data-sv-heading="detail">账号详情</h2>${B('编辑账号', 'svAccountForm:' + a.id, 'pencil', 'compact') + I('trash-2', '删除账号', 'svDeleteAccount:' + a.id, 'danger')}</div>
    </div><div class="sv-scroll" data-scroll="sv-d-${a.id}"><div class="sv-record">
      <div class="sv-identity"><span class="sv-person" aria-hidden="true">${e([...a.account][0])}</span>${label(a.account, item.title + ' · 第 ' + (item.accounts.indexOf(a) + 1) + ' 个账号', true)}</div>
      ${join(['account', 'secret', 'phone', 'email', 'note'], (k) => valueField(k, a[k]))}
    </div></div>`
    }
  </section>
  </div>`
  }
  pages.safe = () => {
    const s = d.safe,
      setup = !s.password,
      locked = s.locked,
      state = u(),
      v = state.view || 'list'
    if (setup || locked)
      return `<div class="page"><div class="page-body"><div class="sheet-inner">
 <form class="secret" autocomplete="off" data-form="safeAuth">${tile('lock-keyhole', 'hot')}<h1>${setup ? '创建保险箱' : '解锁保险箱'}</h1>
 ${callout('原型仅模拟锁定，不能保护真实秘密。请只使用虚构口令与资料。', 'warn')}
 ${field('主密码', 'pass', '', 'password', 'required autocomplete="new-password" placeholder="至少 10 个字符"')}
 ${setup ? field('确认主密码', 'confirm', '', 'password', 'required autocomplete="new-password"') + check('我已了解，忘记主密码无法恢复内容。', 'ack', false, 'required') : ''}
 <p class="dialog-error" role="alert"></p>
 ${submit(setup ? '创建保险箱' : '解锁', 'primary', 'lock-keyhole')}
 ${setup || s.password === safeDemo ? B('填入演示口令', 'safeFill', '', 'ghost') : ''}${setup ? B('打开多账号示例', 'svDemo', 'layers', 'ghost') : ''}</form></div></div></div>`

    const item = entry()
    const toolbar = `<header class="sv-header"><div class="sv-line">${svg('shield-check', 18)}<h1>保险箱</h1></div>
    ${segment({ list: '个人条目', logs: '访问记录' }, v, 'safeTab', true, '保险箱视图')}
    <div class="actions">${I('tags', '管理标签', 'safeTags') + I('settings', '保险箱设置', 'svSettings') + B('锁定', 'lock', 'lock', 'compact')}</div>
  </header>`
    const body =
      v === 'logs'
        ? `<div class="page-body" data-scroll="sv-logs"><div class="sheet-inner">${sectionBlock(
            '访问记录',
            join(s.logs, (x) => setting(x.title, x.when, badge('本页'))),
          )}</div></div>`
        : `<div class="sv-layout" data-step="${item ? state.step : 'entries'}">${renderEntries()}${item ? renderDetail(item) : `<div class="sv-welcome">${empty('shield-check', '选择一个条目', '在这里查看它的账号和联系方式。')}</div>`}</div>`
    return layout('', toolbar + body + '<div class="sv-caption">仅供演示 · 请勿填写真实凭据</div>', '', 0, true)
  }
  actions.svDemo = () => {
    setupExampleSafe()
    select(d.safe.rows[0])
    draw()
  }
  actions.svMask = () => {
    if (!u()?.shown) return
    u().shown = false
    const value = $('[data-masked-value]', app)
    if (value) value.textContent = '••••••••••••'
    const btn = $('[data-a="revealSafe"]', app)
    if (btn) {
      btn.innerHTML = svg('eye')
      btn.title = '显示密码'
      btn.setAttribute('aria-label', btn.title)
      btn.setAttribute('aria-pressed', 'false')
    }
  }
  const deadlines = new WeakMap()
  function expire(s) {
    if (s.locked) return
    deadlines.delete(s)
    if (d.safe !== s) {
      s.locked = true
      s.logs.unshift({ when: nowKey(), title: '自动锁定' })
      return
    }
    lockVault('自动锁定')
    if (section === 'safe' || layers.some((layer) => layer.config.key?.startsWith('sv-'))) {
      closeLayers()
      draw()
      toast('保险箱已自动锁定。')
    } else if (section === 'settings' && U.settings.view === 'safe') draw()
  }
  actions.svTouch = () => {
    const s = d.safe
    if (s.locked) return
    const old = deadlines.get(s)
    if (old && Date.now() >= old.at) {
      expire(s)
      return
    }
    clearTimeout(old?.timer)
    const delay = s.autoLockMinutes * 60000,
      at = Date.now() + delay
    deadlines.set(s, { at, timer: setTimeout(() => expire(s), delay) })
  }
  for (const event of ['keydown', 'pointerdown', 'input']) {
    document.addEventListener(
      event,
      (ev) => {
        if (
          !d.safe.locked &&
          (ev.target.closest?.('#main[data-page="safe"]') ||
            (ev.target.closest?.('dialog') &&
              (section === 'safe' || topDialog()?.config.key?.startsWith('sv-'))))
        )
          actions.svTouch()
      },
      true,
    )
  }
  function lockVault(reason) {
    clearTimeout(deadlines.get(d.safe)?.timer)
    deadlines.delete(d.safe)
    if (d.safe.locked) return
    actions.svMask()
    select()
    clearFilters()
    d.safe.locked = true
    safeLog(reason)
  }
  beforeLeave.safe = () => {
    actions.svMask()
    if (d.safe.lockOnLeave) lockVault('离开时锁定')
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && section === 'safe') actions.svMask()
  })
  actions.lock = () => {
    lockVault('手动锁定')
    closeLayers()
    draw()
  }
  actions.svSettings = () =>
    modal(
      '保险箱设置',
      setting(
        '自动锁定',
        '长时间无操作时收起资料和未保存的表单。',
        '<select aria-label="自动锁定时间" data-change="svAuto">' +
          opts(
            [1, 5, 15, 30].map((n) => [n, n + ' 分钟']),
            d.safe.autoLockMinutes,
          ) +
          '</select>',
      ) +
        setting(
          '离开保险箱时锁定',
          '切换到其他模块后，需重新输入主密码。',
          toggle('svLockLeave', d.safe.lockOnLeave, '离开时锁定'),
        ) +
        setting('主密码', '仅用于当前页面的演示。', B('修改主密码', 'changePass', '', 'compact')) +
        (d.safe.password === safeDemo
          ? callout('示例主密码为 ' + safeDemo + '，锁定后也可以选择「填入演示口令」。')
          : ''),
      B('完成', 'close'),
      { key: 'sv-settings' },
    )
  changes.svAuto = (el) => {
    d.safe.autoLockMinutes = Number(el.value)
    actions.svTouch()
    safeLog('自动锁定时间 · ' + el.value + ' 分钟')
    draw()
  }
  changes.svLockLeave = (el) => {
    d.safe.lockOnLeave = el.checked
    safeLog(el.checked ? '已开启离开时锁定' : '已关闭离开时锁定')
  }
  actions.safeTag = (id) => {
    const filters = u().filters || []
    u().filters =
      id === 'all'
        ? []
        : id === 'none'
          ? u().filters === null
            ? []
            : null
          : filters.includes(id)
            ? filters.filter((x) => x !== id)
            : [...filters, id]
    updateResults()
  }
  inputs.svSearch = (el) => {
    u().q = el.value
    updateResults()
  }
  actions.svReset = () => {
    clearFilters()
    draw({ focus: 'svSearch' })
  }
  actions.safeTab = (k) => {
    Object.assign(u(), { view: k, shown: false })
    draw()
  }
  function showSelection(item, a, step) {
    select(item, a, step)
    draw()
    const title = $(`[data-sv-heading="${step}"]`)
    if (title?.getClientRects().length) focusEl(title)
    else focusEl(findControl('svAccount:' + u().aid))
    findControl('svAccount:' + u().aid)?.scrollIntoView({ block: 'nearest' })
  }
  actions.svBack = (step) => {
    const { id, aid } = u()
    if (step === 'entries') select()
    else select(entry(), account())
    draw({ focus: step === 'entries' ? 'safeDetail:' + id : 'svAccount:' + aid })
  }
  actions.safeClose = () => {
    if (u().view === 'logs') return actions.safeTab('list')
    if (u().shown) {
      actions.svMask()
      return
    }
    const back = findControl('svBack:accounts')
    actions.svBack(back ? 'accounts' : 'entries')
  }
  actions.safeDetail = (id) => {
    const item = find(d.safe.rows, id)
    const hit = match(item)?.hit
    showSelection(item, hit, hit ? 'detail' : 'accounts')
  }
  actions.svAccount = (id, button) => {
    const from = button?.querySelector('.sv-person')?.getBoundingClientRect()
    const changed = u().aid !== id || u().step !== 'detail'
    showSelection(entry(), find(entry().accounts, id), 'detail')
    if (changed) flyIdentity(from, $('.sv-identity .sv-person'))
  }
  actions.revealSafe = () => {
    if (d.safe.locked || !account()?.secret) return
    u().shown = !u().shown
    if (u().shown) safeLog('显示密码 · ' + entry().title)
    draw()
  }
  actions.copySafe = (k) => {
    if (d.safe.locked || !Object.hasOwn(names, k)) return
    const value = k === 'url' ? entry().url : account()?.[k]
    if (!value) return
    safeLog('复制' + names[k] + ' · ' + entry().title)
    copy(value)
  }
  actions.safeFill = (_, el) => {
    const f = el.form
    f.elements.pass.value = safeDemo
    if (f.elements.confirm) f.elements.confirm.value = safeDemo
    f.elements.pass.dispatchEvent(new Event('input', { bubbles: true }))
  }
  submits.safeAuth = (v, f) => {
    const s = d.safe
    if (!s.password) {
      if ([...v.pass].length < 10) return error(f, '主密码至少 10 个字符。', 'pass')
      if (v.pass !== v.confirm) return error(f, '两次主密码不一致。', 'confirm')
      if (!v.ack) return error(f, '请确认已了解提示。', 'ack')
      s.password = v.pass
      safeLog('完成模拟初始设置')
    } else {
      if (s.until > Date.now())
        return error(f, '请在 ' + Math.ceil((s.until - Date.now()) / 1000) + ' 秒后重试。', 'pass')
      if (v.pass !== s.password) {
        s.tries++
        safeLog('解锁未通过')
        if (s.tries >= 3) {
          s.tries = 0
          s.until = Date.now() + 10000
          return error(f, '连续输入错误，请在 10 秒后重试。', 'pass')
        }
        return error(f, '演示口令不匹配，请重试。', 'pass')
      }
    }
    s.tries = 0
    s.locked = false
    safeLog('已解锁')
    actions.svTouch()
    U.safe.shown = false
    const requested = u().pendingScene
    u().pendingScene = ''
    if (requested) return sceneHooks.safe(requested)
    draw()
  }
  actions.changePass = () => {
    const s = d.safe
    if (s.locked) {
      nav('safe')
      return
    }
    editor(
      '修改演示主密码',
      field('当前主密码', 'old', '', 'password', 'required autocomplete="off"') +
        field('新主密码', 'pass', '', 'password', 'required autocomplete="new-password"') +
        field('确认新主密码', 'confirm', '', 'password', 'required autocomplete="new-password"'),
      (v, f) => {
        if (v.old !== s.password) return error(f, '主密码不正确。', 'old')
        if ([...v.pass].length < 10) return error(f, '至少 10 个字符。', 'pass')
        if (v.pass !== v.confirm) return error(f, '两次新主密码不一致。', 'confirm')
        s.password = v.pass
        safeLog('修改主密码')
        return () => {
          if (topDialog()?.config.key === 'sv-settings') closeDialog()
          draw()
          toast('已修改演示主密码')
        }
      },
      '保存',
      { key: 'sv-pass' },
    )
  }

  // 结构编辑仅修改条目元数据。账号表单不将旧密码放进 DOM。
  function draftEditor(title, content, save, ok = '保存', width = 540) {
    const dlg = editor(title, content, save, ok, {
      width,
      cls: 'sv-edit',
      exit: (dialog, proceed) => {
        if (!dialog.hasAttribute('data-dirty')) return true
        confirmAction(
          '放弃未保存的更改？',
          '这次填写的内容将被丢弃。',
          '放弃',
          () => {
            closeDialog(dialog)
            proceed?.()
          },
          true,
          '继续编辑',
        )
        return false
      },
    })
    dlg.addEventListener('input', () => (dlg.dataset.dirty = 'true'))
    return dlg
  }
  function tagChoice(t, on) {
    return `<label class="sv-tag-choice"><input type="checkbox" value="${t.id}" name="tags" ${on ? 'checked' : ''}>${tagHTML(t)}</label>`
  }
  function accountFields(a, index = 1, batch = false) {
    const k = uid()
    return `<fieldset class="sv-form-group" data-account="${k}">
    <legend>${batch ? '账号 ' + index : '账号资料'}</legend>
    <div class="sv-pair">
      ${field('账号', 'account' + k, a?.account, 'text', 'required autocomplete="off" maxlength="200" ' + (!batch ? 'autofocus' : ''))}
      ${field('密码', 'secret' + k, '', 'password', 'autocomplete="new-password" placeholder="' + (a ? '留空保留原密码' : '选填') + '"')}
    </div>
    ${a?.secret ? check('清空密码', 'clear' + k, false, 'data-change="svClear:' + k + '"') : ''}
    <div class="sv-pair">${field('手机号', 'phone' + k, a?.phone, 'tel', 'autocomplete="off"') + field('邮箱', 'email' + k, a?.email, 'email', 'autocomplete="off"')}</div>
    ${field('备注', 'note' + k, a?.note, 'area', 'rows="2"')}
    ${batch ? B('移除此账号', 'svRemoveRow', 'minus', 'danger ghost compact', titleAttr('移除第 ' + index + ' 个账号')) : ''}
  </fieldset>`
  }
  function accountData(v, k, a) {
    return {
      id: a?.id || uid(),
      account: v['account' + k].trim(),
      phone: v['phone' + k].trim(),
      email: v['email' + k].trim(),
      note: v['note' + k].trim(),
      secret: v['clear' + k] ? '' : v['secret' + k] || a?.secret || '',
    }
  }
  changes.svClear = (el, k) => {
    const password = el.form.elements.namedItem('secret' + k)
    password.value = ''
    password.disabled = el.checked
  }
  function updateRows(f, index) {
    const list = $$('[data-account]', f)
    list.forEach((g, i) => {
      $('legend', g).textContent = '账号 ' + (i + 1)
      const btn = $('button', g)
      btn.hidden = list.length === 1
      btn.title = '移除第 ' + (i + 1) + ' 个账号'
      btn.setAttribute('aria-label', btn.title)
    })
    f.closest('dialog').dataset.dirty = 'true'
    const target = list[Math.min(index, list.length - 1)]
    $('input', target).focus()
    target.scrollIntoView({ block: 'nearest' })
  }
  actions.svAddRow = (_, el) => {
    const box = $('[data-sv-rows]', el.form)
    const index = box.children.length
    box.insertAdjacentHTML('beforeend', accountFields(null, index + 1, true))
    updateRows(el.form, index)
  }
  actions.svRemoveRow = (_, el) => {
    const f = el.form,
      row = el.closest('[data-account]'),
      list = $$('[data-account]', f)
    if (list.length < 2) return
    row.remove()
    updateRows(f, list.indexOf(row))
  }
  const warning = () => callout('仅使用虚构账号与口令。本页不会保存到磁盘。', 'warn')
  actions.safeEntry = (id) => {
    if (d.safe.locked) return
    const item = find(d.safe.rows, id)
    const dlg = draftEditor(
      item ? '编辑条目' : '新建条目',
      warning() +
        field(
          '条目名称',
          'title',
          item?.title,
          'text',
          'autofocus required maxlength="120" placeholder="例如，地图印刷"',
        ) +
        field('网址', 'url', item?.url, 'text', 'placeholder="选填，例如 print.example.test"') +
        `<fieldset class="sv-form-group"><legend>标签</legend><div class="sv-tags" data-sv-tags>
      ${join(d.safe.tags, (t) => tagChoice(t, item?.tagIds.includes(t.id)))}
    </div>${B('新增标签', 'svTagNew:inline', 'plus', 'ghost compact')}</fieldset>` +
        (item
          ? callout('这项更改对条目下的 ' + item.accounts.length + ' 个账号生效。账号资料可在右侧单独编辑。')
          : `<div data-sv-rows>${accountFields(null, 1, true)}</div>${B('新增账号', 'svAddRow', 'plus')}`),
      (v, f) => {
        let url = v.url.trim()
        if (url) {
          try {
            if (!/^[a-z][a-z\d+.-]*:/i.test(url)) url = 'https://' + url
            const parsed = new URL(url)
            if (!['https:', 'http:'].includes(parsed.protocol) || !parsed.hostname) throw Error()
          } catch {
            return error(f, '请输入有效的 HTTP 或 HTTPS 网址。', 'url')
          }
        }
        const x = item || {
          id: uid(),
          accounts: $$('[data-account]', f).map((g) => accountData(v, g.dataset.account)),
        }
        Object.assign(x, { title: v.title.trim(), url, tagIds: new FormData(f).getAll('tags') })
        if (!item) d.safe.rows.unshift(x)
        const a = item ? account() : x.accounts[0]
        safeLog((item ? '编辑条目' : '新建条目') + ' · ' + x.title)
        if (!match(x)) clearFilters()
        return () => showSelection(x, a, 'accounts')
      },
      item ? '保存更改' : '创建条目',
      590,
    )
    const removeButton = $('[data-account] button', dlg)
    if (removeButton) removeButton.hidden = true
  }
  actions.svAccountForm = (id) => {
    const item = entry()
    if (!item || d.safe.locked) return
    const a = find(item.accounts, id)
    draftEditor(
      a ? '编辑账号' : '新增账号',
      `<div class="sv-line">${tile('key-round') + label(item.title, '此条目已有 ' + item.accounts.length + ' 个账号', true)}</div>` +
        warning() +
        accountFields(a),
      (v, f) => {
        const data = accountData(v, $('[data-account]', f).dataset.account, a)
        if (a) Object.assign(a, data)
        else item.accounts.push(data)
        safeLog((a ? '编辑账号' : '新增账号') + ' · ' + item.title)
        if (!match(item)) clearFilters()
        return () => showSelection(item, a || data, 'detail')
      },
      a ? '保存更改' : '添加账号',
    )
  }
  actions.safeDelete = (id) => {
    const item = find(d.safe.rows, id)
    confirmAction(
      '删除条目「' + item.title + '」？',
      '这将一并删除条目下的 ' + item.accounts.length + ' 个账号，无法撤销。',
      '删除条目',
      () => {
        remove(d.safe.rows, id)
        safeLog('删除条目 · ' + item.title)
        select()
        draw({ focus: 'svSearch' })
      },
      true,
    )
  }
  actions.svDeleteAccount = (id) => {
    const item = entry(),
      a = find(item.accounts, id)
    if (item.accounts.length === 1) {
      confirmAction(
        '这是最后一个账号',
        '条目至少需要一个账号。要继续删除，请确认删除整个条目。',
        '删除整个条目…',
        () => actions.safeDelete(item.id),
        true,
        '保留账号',
      )
      return
    }
    confirmAction(
      '删除账号「' + a.account + '」？',
      '同一条目下的其他 ' + (item.accounts.length - 1) + ' 个账号会保留。',
      '删除账号',
      () => {
        const index = item.accounts.indexOf(a)
        remove(item.accounts, id)
        safeLog('删除账号 · ' + item.title)
        if (!match(item)) clearFilters()
        showSelection(item, item.accounts[Math.min(index, item.accounts.length - 1)], 'accounts')
      },
      true,
    )
  }

  function tagRows() {
    return (
      join(
        d.safe.tags,
        (t) => `<div class="sv-line sv-tag-admin">
    ${tagHTML(t)}<small class="fill">${count(t.id)} 个条目</small>
    ${I('pencil', '编辑标签 ' + t.name, 'svTagNew:' + t.id)}
    ${I('trash-2', '删除标签 ' + t.name, 'svDeleteTag:' + t.id, 'danger')}
  </div>`,
      ) || callout('还没有标签。')
    )
  }
  function updateTags() {
    const panel = topDialog()
    if (panel?.config.key === 'svTags') $('[data-sv-admin]', panel).innerHTML = tagRows()
    updateResults()
  }
  actions.safeTags = () =>
    modal(
      '标签管理',
      `<div data-sv-admin>${tagRows()}</div>`,
      B('完成', 'close') + B('新增标签', 'svTagNew', 'plus', 'primary'),
      { key: 'svTags' },
    )
  actions.svTagNew = (id) => {
    const inline = id === 'inline',
      initial = tagOf(id)
    draftEditor(
      initial ? '编辑标签' : '新增标签',
      field('标签名称', 'name', initial?.name, 'text', 'required autofocus maxlength="30"') +
        `<fieldset class="sv-form-group"><legend>颜色</legend><div class="sv-tags">
      ${join(Object.entries(colors), ([color, name]) => `<label class="sv-tag-choice"><input type="radio" name="color" value="${color}" ${(initial?.color || 'blue') === color ? 'checked' : ''}>${tagHTML({ color, name })}</label>`)}
    </div></fieldset>`,
      (v, f) => {
        const name = v.name.trim()
        const existing = d.safe.tags.find((t) => t !== initial && t.name.toLowerCase() === name.toLowerCase())
        if (existing && !inline) return error(f, '这个标签名称已经存在。', 'name')
        const t = initial || existing || { id: uid() }
        if (!existing) {
          Object.assign(t, { name, color: v.color })
          if (!initial) d.safe.tags.push(t)
          safeLog(initial ? '编辑标签' : '新增标签')
        }
        return () => {
          if (inline) {
            const dlg = topDialog(),
              choices = $('[data-sv-tags]', dlg)
            const checkbox = $(`input[value="${t.id}"]`, choices)
            if (checkbox) checkbox.checked = true
            else choices.insertAdjacentHTML('beforeend', tagChoice(t, true))
            dlg.dataset.dirty = 'true'
            $(`input[value="${t.id}"]`, choices).focus()
          }
          updateTags()
        }
      },
      initial ? '保存更改' : '添加标签',
      410,
    )
  }
  actions.svDeleteTag = (id) =>
    confirmAction(
      '删除标签「' + tagOf(id).name + '」？',
      '将从 ' + count(id) + ' 个条目中移除标签，保留条目和账号。',
      '删除标签',
      () => {
        remove(d.safe.tags, id)
        for (const item of d.safe.rows) item.tagIds = item.tagIds.filter((k) => k !== id)
        if (u().filters) u().filters = u().filters.filter((k) => k !== id)
        safeLog('删除标签')
        updateTags()
      },
      true,
    )

  sceneHooks.safe = (k) => {
    if (d.safe.locked) {
      if (k !== 'locked') u().pendingScene = k
      return
    }
    if (k === 'locked') return actions.lock()
    clearFilters()
    const item =
      k === 'last-account'
        ? d.safe.rows.find((x) => x.accounts.length === 1)
        : d.safe.rows.find((x) => x.accounts.length > 1) || d.safe.rows[0]
    select()
    if (!item && !['logs', 'tags', 'tag-add', 'new', 'batch'].includes(k)) {
      draw()
      toast('当前保险箱没有符合条件的条目，可新建条目或重置演示。')
      return
    }
    if (k === 'search') u().q = '旧码头'
    if (
      [
        'multi',
        'detail',
        'accounts',
        'account-new',
        'account-edit',
        'entry-edit',
        'last-account',
        'search',
      ].includes(k)
    )
      select(
        item,
        k === 'search' ? match(item)?.hit : item.accounts[1],
        k === 'accounts' ? 'accounts' : 'detail',
      )
    if (k === 'logs') u().view = 'logs'
    draw()
    if (k === 'entry-edit') actions.safeEntry(item.id)
    if (k === 'account-edit') actions.svAccountForm(u().aid)
    if (k === 'account-new') actions.svAccountForm()
    if (k === 'new' || k === 'batch') actions.safeEntry()
    if (k === 'batch') {
      const dlg = topDialog()
      const f = $('form', dlg)
      f.elements.namedItem('title').value = '沿海步道 · 图稿共享'
      f.elements.namedItem('url').value = 'art.example.test'
      actions.svAddRow('', findControl('svAddRow', dlg))
      $$('[data-account]', f).forEach((box, i) => {
        $('input[name^="account"]', box).value = ['校对组', '印务组'][i]
        $('input[name^="email"]', box).value = ['review', 'print'][i] + '@example.test'
      })
      $('.dialog-body', dlg).scrollTop = 0
      focusEl(f.elements.namedItem('title'))
    }
    if (k === 'last-account') actions.svDeleteAccount(account().id)
    if (k === 'tags' || k === 'tag-add') actions.safeTags()
    if (k === 'tag-add') actions.svTagNew()
  }
})()
