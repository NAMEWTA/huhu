'use strict'

// 邮件只生成内存中的信件和投递状态。任何地址均不发出网络请求。
const contacts = () => [...new Set(d.mail.map((x) => x.contact))]
pages.mail = () => {
  const u = U.mail,
    v = u.view || 'conversations'
  const current = u.contact || contacts()[0]
  const people = contacts().filter((c) =>
    has(
      c +
        ' ' +
        d.mail
          .filter((x) => x.contact === c)
          .map((x) => x.from + x.title)
          .join(' '),
      u.q,
    ),
  )
  const side =
    sideTitle(
      '邮件',
      I('refresh-cw', '刷新邮件', 'mailRefresh') +
        I('search', '搜索邮件', 'mailSearch') +
        I('settings', '邮件设置', 'mailSettings'),
    ) +
    `<div class="actions">${B('写信', 'compose', 'square-pen', 'primary')}${B('草稿', 'mailBox:drafts', '', 'compact' + active(v === 'drafts'))}${B('发件箱', 'mailBox:outbox', '', 'compact' + active(v === 'outbox'))}</div>
 <div class="flex"><select data-change="address" aria-label="选择邮箱">${opts([['', '全部邮箱'], ...d.addresses], u.address)}</select>${I('plus', '添加邮箱', 'mailAccount')}</div>
 ${search('按联系人筛选', 'search', u.q)}<div class="plain-list">${
   join(u.address && u.address !== d.addresses[0] ? [] : people, (c) => {
     const msgs = d.mail.filter((m) => m.contact === c),
       msg = msgs[0],
       unread = msgs.filter((x) => x.unread).length
     return `<button class="mail-row ${active(current === c && v === 'conversations')}" data-a="contact:${msg.id}"><span class="mail-avatar">${e(c.charAt(0))}</span><span class="item-text"><span class="bar"><strong class="trunc">${e(c)}</strong><small>${e(msg.time)}</small></span><span class="trunc">${e(msg.title)}</span><small class="between">${msgs.length} 封邮件 · 收件箱 ${unread ? badge(unread + ' 封未读', 'hot') : ''}</small></span></button>`
   }) || empty('mail', '没有匹配的会话')
 }</div>`
  let content = ''
  if (v === 'drafts' || v === 'outbox') {
    const list = d[v],
      drafts = v === 'drafts'
    content = `<div class="page-body"><div class="sheet-inner readable">${head(drafts ? '草稿' : '发件箱', B('写信', 'compose', 'square-pen', 'primary'))}
  <div class="group">${join(list, (x) => row(x.title || '无主题', x.to || '未填写收件人', (drafts ? 'compose:' : 'sent:') + x.id, drafts ? 'file-text' : 'send', false, badge(x.state || '草稿', x.state === '模拟投递完成' ? 'ok' : ''))) || empty('mail', drafts ? '没有已保存的草稿' : '还没有发出的邮件')}</div>
  ${B('回到会话', 'mailBox:conversations', 'arrow-left', 'ghost')}</div></div>`
  } else {
    const msgs = d.mail.filter((x) => x.contact === current).reverse()
    content =
      msgs.length && (!u.address || u.address === d.addresses[0])
        ? `<div class="docbar">${I('panel-left', '收起导航', 'subnav', 'desktop-only')}<div class="fill">${label(current, msgs[0].from)}</div>${I('copy', '复制地址', 'mailCopy')}${I('search', '搜索邮件', 'mailSearch', 'touch-only')}${B('写信', 'compose', 'square-pen', 'compact')}</div>
  <div class="timeline" data-scroll="timeline"><small class="center">往来 · ${msgs.length} 封邮件</small>
   ${join(
     msgs,
     (
       m,
     ) => `<article class="bubble stack ${m.sent ? 'sent' : ''}"><div class="bar"><div class="flex fill"><span class="mail-avatar">${e(m.sent ? '我' : m.contact[0])}</span><span class="trunc sub">${e(m.sent ? '我' : m.from)}</span></div>
   <small>${e(m.time)}</small>${I('ellipsis', '邮件操作 ' + m.title, 'mailMore:' + m.id, 'mini')}</div>
   <button class="subject" data-a="readMail:${m.id}">${e(m.title || '无主题')} ${m.unread ? badge('未读', 'hot') : ''}</button>
   ${u.id === m.id ? `<p class="prose">${e(m.body)}</p>${m.attachment ? B(m.attachment, 'attachment', 'paperclip', 'compact') : ''}<div class="actions">${B('回复', 'reply:' + m.id, 'reply', 'compact')}${B(m.unread ? '标为已读' : '标为未读', 'unread:' + m.id, 'mail', 'compact ghost')}${B('收起', 'foldMail', '', 'compact ghost')}</div>` : d.prefs.preview === false ? '' : `<button class="mail-preview" data-a="readMail:${m.id}">${e(m.body)}</button>`}</article>`,
   )}
  </div><div class="footer-inline">${B('回复', 'reply:' + msgs.at(-1).id, 'reply', 'compact')}<div class="grow"></div>仅本页模拟</div>`
        : empty(
            'mail',
            d.addresses.length ? '还没有邮件' : '添加邮箱开始使用',
            '使用虚构地址体验会话和草稿。',
            B('添加邮箱', 'mailAccount', 'plus'),
          )
  }
  return layout(side, content, '', 300, true)
}
actions.mailBox = (k) => {
  Object.assign(U.mail, { view: k, id: '' })
  draw()
}
actions.contact = (id) => {
  const m = find(d.mail, id)
  Object.assign(U.mail, { view: 'conversations', contact: m.contact, id: '', address: '' })
  draw({ fresh: true })
}
actions.readMail = (id) => {
  const m = find(d.mail, id)
  if (!m) return
  if (d.prefs.autoRead !== false) m.unread = false
  nav('mail', (u) => Object.assign(u, { id, view: 'conversations', contact: m.contact, address: '' }))
  $('[data-a="readMail:' + id + '"]')?.scrollIntoView({ block: 'nearest' })
}
actions.foldMail = () => {
  view.id = ''
  draw()
}
actions.mailCopy = () => copy(d.mail.find((x) => x.contact === (view.contact || contacts()[0])).from)
actions.attachment = () => {
  const x = d.notes.find((n) => n.kind === 'pdf')
  if (x) switchDocument(x.id)
  else toast('附件已不在演示资料中')
}
actions.mailMore = (id, el) =>
  menu(
    el,
    M('回复', 'reply:' + id, 'reply') +
      M(find(d.mail, id).unread ? '标为已读' : '标为未读', 'unread:' + id, 'mail') +
      M('复制地址', 'mailCopy', 'copy'),
  )
actions.unread = (id) => {
  const m = find(d.mail, id)
  m.unread = !m.unread
  draw()
}
actions.mailRefresh = () => {
  U.mail.refresh = nowKey()
  toast(offline ? '模拟连接中断，稍后重试' : '已刷新本页会话 · ' + U.mail.refresh)
}
changes.address = (el) => {
  view.address = el.value
  view.view = 'conversations'
  draw()
}
actions.mailSearch = () => {
  modal(
    '搜索邮件',
    `<div class="stack">${search('搜索主题、内容或地址', 'findMail', '', 'autofocus')}<div id="foundMail"></div></div>`,
  )
  inputs.findMail({ value: '' })
}
inputs.findMail = (el) => {
  $('#foundMail').innerHTML =
    join(
      d.mail.filter((m) => has(m.title + m.from + m.body, el.value)),
      (m) => row(m.title, m.from, 'readMail:' + m.id, 'mail'),
    ) || empty('search', '没有匹配的邮件')
}
actions.mailAccount = () =>
  editor(
    '添加邮箱',
    callout('请使用虚构地址。本页不登录或验证真实邮箱。', 'info') +
      field('邮箱地址', 'email', '', 'email', 'placeholder="name@example.test" required') +
      field('显示名称', 'name') +
      field('IMAP 服务器', 'server', 'imap.example.test', 'text', 'required') +
      field('SMTP 服务器', 'smtp', 'smtp.example.test', 'text', 'required') +
      check('允许模拟发信', 'send', true) +
      B('测试配置', 'mailTest', 'refresh-cw', 'compact') +
      '<small id="mailStatus"></small>',
    (v, f) => {
      if (d.addresses.includes(v.email)) return error(f, '这个地址已经添加。', 'email')
      d.addresses.push(v.email)
      d.prefs['readonly' + v.email] = !v.send
      return () => {
        if (topDialog()) closeDialog()
        draw()
        toast('已添加模拟邮箱')
      }
    },
    '添加',
  )
actions.mailTest = (_, el) => {
  if (el.form.reportValidity())
    $('#mailStatus').textContent = offline ? '模拟连接中断。' : '格式检查通过，未访问真实服务器。'
}
actions.mailSettings = () =>
  editor(
    '邮件设置',
    sectionBlock(
      '演示账户',
      join(d.addresses, (x) => setting(x, d.prefs['readonly' + x] ? '只收信' : '收信与发信', badge('本地演示'))) ||
        callout('没有账户'),
      B('添加邮箱', 'mailAccount', 'plus', 'compact'),
    ) +
      check('打开邮件时标记已读', 'autoRead', d.prefs.autoRead !== false) +
      check('在时间线显示预览', 'preview', d.prefs.preview !== false),
    (v) => {
      d.prefs.autoRead = !!v.autoRead
      d.prefs.preview = !!v.preview
    },
  )
function composeMail(seed = {}, draft = null) {
  if (!d.addresses.length) {
    actions.mailAccount()
    return
  }
  let dirty = false
  const value = draft || seed
  const dlg = editor(
    '写信',
    sel('发件人', 'from', d.addresses, value.from) +
      field('收件人', 'to', value.to, 'email', 'required multiple placeholder="ke@example.test" autofocus') +
      field('主题', 'title', value.title) +
      field('正文', 'body', value.body, 'area', 'rows="7" placeholder="开始写信…"') +
      `<div class="formgrid">${sel('发送方式', 'delivery', ['立即发送', '定时发送', '等待审批'], value.delivery, 'data-change="delivery"')}<div id="deliveryDate" ${value.delivery === '定时发送' ? '' : 'hidden'}>${field('计划时间', 'due', value.due, 'datetime-local')}</div></div><small>使用演示地址。只写入此 HTML 中的发件箱，不会投递到外部。</small>`,
    (v, f) => {
      if (d.prefs['readonly' + v.from]) return error(f, '这个账户仅可收信，请切换发件人。', 'from')
      if (v.delivery === '定时发送' && !v.due) return error(f, '请选择发送时间。', 'due')
      if (draft) remove(d.drafts, draft.id)
      const sent = {
        ...v,
        id: uid(),
        state:
          v.delivery === '立即发送'
            ? offline
              ? '模拟失败'
              : '模拟投递完成'
            : v.delivery === '定时发送'
              ? '等待定时'
              : '等待审批',
      }
      d.outbox.unshift(sent)
      if (sent.state === '模拟投递完成') deliver(sent)
      return () => {
        actions.mailBox('outbox')
        toast(sent.state, '查看', () => actions.sent(sent.id))
      }
    },
    '发送',
    {
      width: 630,
      icon: 'send',
      left: B('保存草稿', 'saveDraft', 'save', 'ghost') + '<div class="grow"></div>',
      exit: (_dialog, proceed) => {
        if (!dirty) return true
        const prompt = modal(
          '离开写信？',
          '<p>邮件尚未发送。你可以继续编辑、保留草稿或放弃本轮更改。</p>',
          B('继续编辑', 'close', '', '', 'autofocus') +
            B('放弃更改', 'discardMail', '', 'danger') +
            B('保留草稿', 'keepDraft', '', 'primary'),
          { width: 470, key: 'discardMail' },
        )
        actions.discardMail = () => {
          closeDialog(prompt)
          closeDialog(dlg)
          proceed?.()
        }
        actions.keepDraft = () => {
          actions.saveDraft()
          proceed?.()
        }
        return false
      },
    },
  )
  const form = $('form', dlg)
  form.addEventListener('input', () => {
    dirty = true
  })
  actions.saveDraft = () => {
    const next = draft || { id: uid() }
    Object.assign(next, formData(form))
    if (!draft) d.drafts.unshift(next)
    closeDialog(dlg)
    actions.mailBox('drafts')
    toast('草稿已保留')
  }
  return dlg
}
function deliver(sent) {
  if (sent.delivered) return
  sent.delivered = true
  const other = d.mail.find((x) => x.from === sent.to)
  d.mail.unshift({
    ...sent,
    id: uid(),
    contact: other?.contact || sent.to,
    from: sent.to,
    time: nowKey(),
    sent: true,
    unread: false,
  })
}
changes.delivery = (el) => {
  $('#deliveryDate').hidden = el.value !== '定时发送'
}
actions.compose = (id) => composeMail({}, find(d.drafts, id))
actions.reply = (id) => {
  const m = find(d.mail, id)
  composeMail({ to: m.from, title: '回复：' + m.title, body: '\n\n—— ' + m.contact + ' ——\n' + m.body })
}
actions.sent = (id) => {
  const m = find(d.outbox, id)
  modal(
    m.title || '无主题',
    `<div class="stack">${badge(m.state)}<small>收件人　${e(m.to)} ${e(m.due)}</small><p class="prose">${e(m.body)}</p></div>`,
    B('关闭', 'close') +
      (!m.delivered
        ? B(m.state === '等待审批' ? '批准模拟投递' : '重新模拟投递', 'sendAgain:' + m.id, 'send', 'primary')
        : B('查看会话', 'readMail:' + d.mail.find((x) => x.sent && x.from === m.to).id)),
  )
}
actions.sendAgain = (id) => {
  const x = find(d.outbox, id)
  if (offline) {
    $('.dialog-body', topDialog()).insertAdjacentHTML(
      'beforeend',
      callout('模拟连接已中断，请先重新连接。', 'warn'),
    )
    return
  }
  x.state = '模拟投递完成'
  deliver(x)
  closeDialog()
  draw()
}

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.mail = (k) => {
  if (k === 'contact' && d.mail.length) return actions.contact(d.mail.at(-1).id)
  if (k === 'read' && d.mail.length) {
    const x = d.mail.find((m) => m.title === '周五的校对安排') || d.mail[0]
    x.unread = false
    view.id = x.id
    view.contact = x.contact
    draw()
    return
  }
  if (k === 'discard') {
    const dlg = composeMail()
    if (!dlg) return
    const title = $('input[name=title]', dlg)
    title.value = '校样复核'
    title.dispatchEvent(new Event('input', { bubbles: true }))
    dismiss(dlg)
    return
  }
  trigger(
    {
      search: 'mailSearch',
      compose: 'compose',
      account: 'mailAccount',
      drafts: 'mailBox:drafts',
      outbox: 'mailBox:outbox',
      settings: 'mailSettings',
    }[k],
  )
}
