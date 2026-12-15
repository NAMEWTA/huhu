'use strict'
// 演示终端有独立输入、命令回看、滚动区和对话。所有回复和目录内容均为样例。
;(() => {
  const {
    desk,
    session,
    providers,
    writeLine,
    focusInput,
    icon,
    online,
    host,
    record,
    paintPeek,
    refreshBrowser,
    locationOf,
    choose,
  } = hc
  // 地址以输出来源的机器为基准。只把能对应到运行中终端的文本变成链接。
  function linkAddresses(text, source) {
    let html = '',
      start = 0
    for (const match of text.matchAll(/\bt(\d+)\b/g)) {
      const dest = session(match[1])
      if (!dest) continue
      const prefix = host(dest.host).name + '/'
      const qualified = text.slice(0, match.index).endsWith(prefix)
      const from = qualified ? match.index - prefix.length : match.index
      if (from < start || (!qualified && (source.host !== dest.host || text[match.index - 1] === '/'))) continue
      const end = match.index + match[0].length
      html +=
        e(text.slice(start, from)) +
        '<button class="hc-inline-addr" type="button" data-a="hcVisit:' +
        dest.id +
        '" data-peek-id="' +
        dest.id +
        '" ' +
        titleAttr('定位 ' + dest.title + ' · Ctrl 或 ⌘ 点击预览') +
        '>' +
        e(text.slice(from, end)) +
        '</button>'
      start = end
    }
    return html + e(text.slice(start))
  }
  document.addEventListener(
    'click',
    (ev) => {
      const el = ev.target.closest('[data-peek-id]')
      if (!el || !(ev.ctrlKey || ev.metaKey)) return
      ev.preventDefault()
      actions.hcPeek(el.dataset.peekId)
    },
    true,
  )
  function messages(s) {
    return join(s.lines, ([role, text]) => {
      const lead = { ask: '你', reply: providers[s.kind], cmd: '❯', tool: '↳', meta: '', out: '' }[role]
      return `<div class="hc-log-line hc-log-${role}">${lead ? `<span>${e(lead)}</span>` : ''}<div>${linkAddresses(text, s)}</div></div>`
    })
  }
  function related(s, peek) {
    const peers = desk().sessions.filter((c) => c.parent === s.id || s.parent === c.id)
    if (!peers.length || peek) return ''
    return `<div class="hc-relatives">${join(
      peers,
      (
        c,
      ) => `<button type="button" data-hc-address="${c.id}" data-a="hcPeek:${c.id}" ${titleAttr('预览 ' + c.title)}>
    ${hc.dot(hc.classOf(c))}<span>${c === session(s.parent) ? '主任务' : '子任务'}</span><code>${e(hc.address(c))}</code><span class="trunc">${e(c.title)}</span>${svg('arrow-up-right', 13)}</button>`,
    )}</div>`
  }
  function consoleBody(s, peek = false) {
    const shell = s.kind === 'shell',
      work = s.state === 'working',
      waiting = s.state === 'waiting',
      off = !online(host(s.host))
    const model = [s.model, s.effort, s.fast ? '快速' : ''].filter(Boolean).join(' · ')
    const caption = providers[s.kind] + (model ? '  /  ' + model : '')
    return `<div class="hc-console">
    <div class="hc-env">
      ${icon(s.kind, 15)}<span class="trunc" title="${e(caption)}">${e(caption)}</span>
      <span class="fill"></span><button type="button" data-a="hcCopyAddress:${s.id}" ${titleAttr('复制终端地址 ' + hc.address(s))}>${e(hc.address(s))}</button>
    </div>
    <div class="hc-stream" role="log" tabindex="0" aria-label="${e(s.title)} 输出" data-hc-log="${s.id}" data-scroll="hc-console-${s.id}">
      ${messages(s) || `<div class="hc-empty-log">${icon(s.kind, 28)}<strong>${e(providers[s.kind])} 已就绪</strong><span>输入第一条指令，开始这次模拟会话。</span></div>`}
    </div>
    ${related(s, peek)}
    ${
      off
        ? `<div class="hc-taskline">目标机离线 ${B('机器管理', 'machines', '', 'mini')}</div>`
        : waiting
          ? `<div class="hc-taskline hc-answer"><span>${e(s.waiting || '请确认是否继续。')}</span><div class="actions">
        ${B('允许', 'hcAnswer:' + s.id + ':yes', 'check', 'mini') + B('拒绝', 'hcAnswer:' + s.id + ':no', 'x', 'mini')}</div></div>`
          : work
            ? `<div class="hc-taskline">${hc.dot('working')}<span class="fill">工作中</span>${B('查看结果', 'hcResult:' + s.id, '', 'mini') + I('square', '中断生成', 'hcStop:' + s.id, 'mini')}</div>`
            : ''
    }
    <form class="hc-command" data-form="hcSend" data-sid="${s.id}">
      <span aria-hidden="true">❯</span>
      <textarea rows="1" name="input" data-live="hcInput:${s.id}" aria-label="${e(s.title)} 的输入" placeholder="${shell ? '输入命令 · help' : waiting ? '补充说明…' : '输入指令…'}" spellcheck="false" autocapitalize="off" autocomplete="off" ${dis(off)}>${e(s.input)}</textarea>
      <button class="hc-send" type="submit" ${titleAttr(shell ? '执行模拟命令' : '发送指令')} ${dis(off || !s.input.trim())}>${svg('corner-down-left', 15)}</button>
    </form>
    <div class="hc-cwd"><span class="trunc" title="${e(s.cwd)}">${e(s.cwd)}</span><span class="fill"></span><span>模拟</span></div>
  </div>`
  }
  function sync(s, focus = true) {
    draw()
    refreshBrowser()
    if (topDialog()?.config.key === 'hc-peek') paintPeek(s)
    else if (focus && !topDialog()) focusInput()
  }
  function inputSize(el) {
    el.style.height = 'auto'
    el.style.height = Math.min(112, el.scrollHeight) + 'px'
  }
  inputs.hcInput = (el, id) => {
    const s = session(id)
    s.input = el.value
    s.cursor = s.commands.length
    s.draft = s.input
    $('.hc-send', el.form).disabled = !s.input.trim()
    inputSize(el)
  }
  function runShell(s, text) {
    writeLine(s, 'cmd', text)
    const found = {
      help: 'help   pwd   ls   cd   date   clear   exit\n↑ ↓ 回看命令，Ctrl + L 清屏。',
      pwd: s.cwd,
      date: today + '  ' + nowKey(),
      ls: '手册/   走访记录.md   地图校样.pdf',
    }
    if (/^cd(?:\s|$)/.test(text)) {
      const path = text.slice(2).trim()
      s.cwd = path
        ? hc.norm(path.startsWith('/') ? path : s.cwd + '/' + path)
        : hc.rootBy(s.root)?.dir || '/demo'
      return
    }
    if (text.startsWith('echo ')) return writeLine(s, 'out', text.slice(5))
    writeLine(s, 'out', Object.hasOwn(found, text) ? found[text] : '这里只模拟内置命令。输入 help 查看列表。')
  }
  submits.hcSend = (v, f) => {
    const s = session(f.dataset.sid),
      text = v.input.trim()
    if (!s || !text || !online(host(s.host))) return
    if (text === 'exit') return actions.endSession(s.id)
    s.scrollAt = null
    s.commands.push(text)
    s.cursor = s.commands.length
    s.draft = ''
    s.input = ''
    if (text === 'clear') s.lines = []
    else if (s.kind === 'shell') runShell(s, text)
    else if (text === 'help')
      writeLine(s, 'meta', '发送任务后可查看结果或中断。输入 clear 清屏，exit 结束会话。')
    else if (['ls', 'pwd', 'date'].includes(text)) runShell(s, text)
    else {
      writeLine(s, 'ask', text)
      const h = record(s.record)
      if (h && h.turns.length === 1 && s.title === providers[s.kind]) h.title = s.title = text.slice(0, 44)
      if (s.state === 'waiting') s.waiting = ''
      if (/确认|批准|询问|approve/i.test(text)) {
        s.state = 'waiting'
        s.waiting = '是否按这条指令继续？'
        writeLine(s, 'reply', '我会等你确认后再继续。')
      } else {
        s.state = 'working'
        writeLine(s, 'tool', '检查上下文  ·  ' + s.cwd)
      }
    }
    sync(s)
  }
  actions.hcAnswer = (id, el, choice) => {
    const s = session(id)
    if (!online(host(s.host))) return
    const yes = choice === 'yes'
    writeLine(s, 'ask', yes ? '允许继续' : '拒绝本次操作')
    writeLine(s, 'reply', yes ? '已收到确认，继续整理。' : '已取消本次操作，保留当前内容。')
    s.waiting = ''
    s.state = yes ? 'working' : 'idle'
    sync(s)
  }
  actions.hcResult = (id) => {
    const s = session(id)
    const ask =
      record(s.record)
        ?.turns.filter((t) => t[0] === 'ask')
        .at(-1)?.[1] || ''
    const answer = ask.includes('地图编号')
      ? '已汇总六个路标。旧码头的绕行说明和入口编号已列入复核清单。'
      : ask === '允许继续'
        ? '已按你的确认完成本轮整理。'
        : '已整理「' + ask.slice(0, 48) + '」的上下文。可以继续补充要求，或在右侧查看完整记录。'
    writeLine(s, 'reply', answer)
    s.state = 'done'
    s.seen = hc.focused() === s || topDialog()?.dataset.sid === s.id
    sync(s)
  }
  actions.hcStop = (id) => {
    const s = session(id)
    if (!s || !online(host(s.host))) return
    writeLine(s, 'tool', '已中断本轮任务')
    s.state = 'idle'
    s.waiting = ''
    sync(s)
  }
  actions.hcClear = (id) => {
    const s = session(id)
    s.lines = []
    sync(s)
  }
  actions.hcChild = (id) => {
    const parent = session(id),
      r = hc.rootBy(parent.root)
    if (!r) return actions.hcAssign(id)
    editor(
      '派发子任务',
      sel(
        'Agent',
        'kind',
        hc.agents.map((k) => [k, providers[k]]),
        'pi',
      ) +
        field('子任务名称', 'name', '', 'text', 'required autofocus maxlength="100"') +
        field('任务说明', 'task', '', 'area', 'required'),
      (v) => {
        const child = hc.launch(r, v.kind, v.name.trim(), {
          cwd: parent.cwd,
          prompt: v.task.trim(),
          parent: id,
        })
        writeLine(parent, 'tool', '已派发子任务  ·  t' + child.id + '  ' + child.title)
        desk().agentFold = false
        desk().agentFilter = 'all'
        desk().agentCollapsed = desk().agentCollapsed.filter((k) => k !== id)
        return () => {
          draw()
          actions.hcPeek(child.id)
        }
      },
      '派发并预览',
    )
  }
  document.addEventListener('keydown', (ev) => {
    if (section !== 'homecli' || ev.defaultPrevented || ev.isComposing || composing || pop) return
    const el = ev.target
    if (!el.dataset.live?.startsWith('hcInput:')) return
    const s = session(el.form.dataset.sid)
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault()
      if (s.input.trim()) el.form.requestSubmit()
    } else if (ev.ctrlKey && ev.key.toLowerCase() === 'l') {
      ev.preventDefault()
      actions.hcClear(s.id)
    } else if (
      ev.ctrlKey &&
      ev.key.toLowerCase() === 'c' &&
      el.selectionStart === el.selectionEnd &&
      ['working', 'waiting'].includes(s.state)
    ) {
      ev.preventDefault()
      actions.hcStop(s.id)
    } else if (
      ((ev.key === 'ArrowUp' && el.selectionStart === 0) ||
        (ev.key === 'ArrowDown' && el.selectionEnd === el.value.length) ||
        (!el.value.includes('\n') && ['ArrowUp', 'ArrowDown'].includes(ev.key))) &&
      !ev.shiftKey &&
      s.commands.length
    ) {
      ev.preventDefault()
      s.cursor = Math.max(0, Math.min(s.commands.length, s.cursor + (ev.key === 'ArrowUp' ? -1 : 1)))
      el.value = s.input = s.commands[s.cursor] ?? s.draft
      $('.hc-send', el.form).disabled = !s.input.trim()
      el.setSelectionRange(el.value.length, el.value.length)
      inputSize(el)
    }
  })
  // 点击非活动窗格的输入区时只同步焦点指示，保留光标和正在输入的中文。
  function focusPane(el) {
    const box = el.closest('[data-hc-pane]')
    if (!box || topDialog() || section !== 'homecli') return
    const s = session(box.dataset.session),
      loc = locationOf(s)
    if (!loc || loc.p.id === loc.t.focus) return
    choose(loc.r, loc.t, loc.p)
    for (const node of $$('[data-hc-pane]', app)) node.classList.toggle('is-focused', node === box)
    for (const btn of $$('[data-hc-agent]', app)) {
      btn.closest('.hc-agent-row').classList.toggle('on', btn.dataset.hcAgent === s.id)
      btn.setAttribute('aria-pressed', String(btn.dataset.hcAgent === s.id))
    }
    const label = $('[data-hc-path]', app)
    if (label) {
      label.textContent = s.cwd
      label.title = s.cwd
    }
    const tab = $('.hc-tab.on .hc-tab-text', app)
    if (tab) tab.textContent = hc.tabTitle(loc.t)
  }
  document.addEventListener('focusin', (ev) => focusPane(ev.target))
  document.addEventListener('pointerdown', (ev) => focusPane(ev.target))
  function beforeDraw() {
    const positions = (desk().positions ??= new Map())
    for (const el of $$('[data-scroll^="hc-"]', app)) {
      if (!el.clientHeight) continue
      if (el.dataset.hcLog) {
        const s = session(el.dataset.hcLog)
        if (s) s.scrollAt = el.scrollHeight - el.clientHeight - el.scrollTop < 3 ? null : el.scrollTop
      } else positions.set(el.dataset.scroll, [el.scrollLeft, el.scrollTop])
    }
  }
  function afterDraw() {
    for (const el of $$('[data-live^="hcInput:"]', app)) if (el.value) inputSize(el)
    for (const el of $$('[data-scroll^="hc-"]', app)) {
      if (!el.clientHeight) continue
      if (el.dataset.hcLog) {
        const s = session(el.dataset.hcLog)
        if (s) el.scrollTop = s.scrollAt ?? el.scrollHeight
      } else {
        const position = desk().positions?.get(el.dataset.scroll)
        if (position) el.scrollTo(...position)
      }
    }
    $('.hc-tab.on', app)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  Object.assign(hc, { consoleBody, beforeDraw, afterDraw })
})()
