'use strict'

// 知识库：资源树和文档标签保留独立选择，正文仅在保存后更新列表。
const docsMenu = { all: '文件', favorites: '星标', daily: '日记', tags: '标签', archives: '档案' }
function noteTree(u) {
  const v = u.view || 'all'
  const files = d.notes.filter(
    (n) =>
      !n.trashed &&
      has(n.title + ' ' + n.body + ' ' + n.folder + ' ' + n.tag, u.q) &&
      (v !== 'favorites' || n.star) &&
      (v !== 'daily' || n.folder === '工作日志'),
  )
  const file = (n) =>
    `<div class="flex tight" data-note="${n.id}">${pick(n.title + '.' + n.kind, 'noteOpen:' + n.id, n.star ? 'star' : n.kind === 'json' ? 'file-json' : n.kind === 'pdf' ? 'file' : 'file-text', n.id === u.id)}${I('ellipsis', '文档菜单 ' + n.title, 'docMenu:' + n.id, 'mini')}</div>`
  const groups = v === 'tags' ? [...new Set(files.map((n) => n.tag || '无标签'))] : d.dirs
  let tree = ''
  if (v === 'archives' || v === 'directory')
    tree = pick('通讯录', 'archiveDirectory', 'contact', v === 'directory', d.persons.length)
  else if (['favorites', 'daily'].includes(v)) tree = join(files, file)
  else
    tree = join(groups, (name, i) => {
      const list = files.filter((n) => (v === 'tags' ? (n.tag || '无标签') === name : n.folder === name))
      if (u.q && !list.length) return ''
      const key = 'fold' + v + i,
        fold = u[key] && !u.q
      return `<div>${pick(name, 'foldDir:' + key, v === 'tags' ? 'tag' : fold ? 'folder' : 'folder-open', false, list.length, 'aria-expanded="' + !fold + '"')}${!fold ? `<div style="padding-left:12px" class="plain-list">${join(list, file)}</div>` : ''}</div>`
    })
  return (
    sideTitle(
      '知识库',
      I('file-plus', '新建笔记', 'noteNew') +
        I('folder-plus', '新建文件夹', 'dirNew') +
        I('ellipsis', '知识库操作', 'noteMore'),
    ) +
    search('搜索文件和内容', 'search', u.q) +
    `<div class="notes-nav">${segment(docsMenu, v === 'directory' ? 'archives' : v, 'docSection', false, '资料分类')}</div>
 <div class="plain-list">${tree || empty('search', '没有匹配的资料')}</div>`
  )
}
function notesPanel(u) {
  const tab = u.area || 'all'
  const active = segment({ all: '全部资料', wiki: 'Wiki', memory: '记忆' }, tab, 'noteArea', true)
  const actions = I('panel-left', '收起导航', 'subnav', 'desktop-only') + active
  const opened = (u.opened || []).map((id) => find(d.notes, id)).filter(Boolean)
  const tabs = opened.length
    ? `<div class="docbar scroll-x" style="flex-wrap:nowrap">${join(opened, (n) => `<div class="tabpill ${activeClass(n.id === u.id)}"><button class="label flex" data-a="noteOpen:${n.id}">${svg('file-text')}<span class="trunc" style="max-width:160px">${e(n.title)}</span>${d.editor[n.id] ? '·' : ''}</button>${I('x', '关闭 ' + n.title, 'noteClose:' + n.id, 'mini')}</div>`)}</div>`
    : ''
  const current = find(d.notes, u.id)
  const header = `<div class="docbar">${actions}<div class="grow"></div>${I('files', '从模板新建', 'noteTemplate')}${I('plus', '新建笔记', 'noteNew')}</div>`
  if (tab !== 'all') return header + knowledgeSection(tab)
  if (u.view === 'archives' || u.view === 'directory') return header + archives(u)
  if (!current)
    return (
      header +
      `<div class="scroll grow stack">${empty('notebook-pen', '从一篇笔记开始', '选择左侧文件或新建笔记，继续上一次的工作。', `<div class="actions">${B('查看文件', 'subnav', 'folder', 'touch-only')}${B('新建笔记', 'noteNew', 'plus', 'primary')}${B('从模板新建', 'noteTemplate', 'files')}</div>`)}</div>`
    )
  return header + tabs + (current.kind === 'md' ? noteEditor(current, u) : viewer(current, u))
}
function activeClass(b) {
  return b ? 'on' : ''
}
pages.notes = () => layout(noteTree(U.notes), notesPanel(U.notes), '', 264, true)
function noteEditor(n, u) {
  const data = d.editor[n.id] || n,
    mode = u.mode || 'edit'
  const toolbar = `<div class="docbar">${segment({ edit: '编辑', read: '阅读', source: '源码' }, mode, 'noteMode', false, '编辑模式')}<div class="grow"></div>
 ${I('star', n.star ? '取消星标' : '添加星标', 'noteStar:' + n.id, n.star ? 'on' : '', press(!!n.star))}
 ${I('search', '查找文字', 'findNote')}${I('ellipsis', '文档菜单', 'docMenu:' + n.id)}${B('保存', 'noteSave', 'check', 'compact primary', dis(!d.editor[n.id]))}</div>`
  const fmt =
    mode === 'edit'
      ? `<div class="doc-tools">${join(
          [
            ['heading', '标题', 'heading'],
            ['bold', '加粗', 'bold'],
            ['italic', '斜体', 'italic'],
            ['list', '项目符号', 'list'],
            ['square-check', '待办', 'task'],
            ['code', '代码', 'code'],
            ['link', '插入链接', 'link'],
            ['quote', '引用', 'quote'],
          ],
          ([g, n, k]) => I(g, n, 'format:' + k, 'mini'),
        )}
 <div class="grow"></div>${B('批注', 'annotate', 'message-square', 'mini ghost')}${B('属性', 'properties', 'sliders-horizontal', 'mini ghost')}</div>`
      : ''
  const title =
    mode === 'read'
      ? `<h1>${e(data.title)}</h1>`
      : `<input type="text" class="doc-title" data-live="noteTitle" value="${e(data.title)}" aria-label="笔记标题" required>`
  const body =
    mode === 'read'
      ? `<article class="rendered">${markdown(data.body)}</article>`
      : `<textarea spellcheck="false" class="doc-body ${mode === 'source' ? 'source' : ''}" data-live="noteBody" placeholder="开始写作…" aria-label="笔记正文">${e(data.body)}</textarea>`
  return (
    toolbar +
    fmt +
    `<div class="grow scroll" data-scroll="doc"><div class="doc-canvas" style="--editor-fz:${Number(d.prefs.editorSize) || 16}px">
 ${title}<div class="doc-meta wrap">${e(n.folder)} / ${e(n.date)} ${badge('#' + n.tag, 'blue')}${n.source ? B('查看来源', 'captureOpen:' + n.source, 'inbox', 'mini ghost') : ''}</div>
 ${body}
 ${
   n.comments.length
     ? sectionBlock(
         '批注',
         join(n.comments, (x) => `<p class="setting">${e(x)}</p>`),
       )
     : ''
 }</div></div>
 <div class="footer-inline"><span id="docstate">${d.editor[n.id] ? '有未保存的修改' : '已保存'}</span><span class="grow"></span><span id="doclen">${data.body.length} 字符</span>${B('反向链接', 'backlinks', 'link', 'mini ghost')}</div>`
  )
}
function markdown(txt) {
  return txt
    .split('\n')
    .map((line) => {
      const safe = e(line)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/\x60(.+?)\x60/g, '<code>$1</code>')
      if (/^#{1,3} /.test(line)) return '<h2>' + safe.replace(/^#{1,3} /, '') + '</h2>'
      if (/^- /.test(line)) return '<p>·　' + safe.slice(2) + '</p>'
      return '<p>' + safe + '</p>'
    })
    .join('')
}
function switchDocument(id) {
  const u = U.notes
  if (!find(d.notes, id)) {
    toast('笔记已删除')
    return
  }
  const go = () =>
    nav('notes', (v) => {
      v.id = id
      v.area = 'all'
      v.mode = d.prefs.editMode || 'edit'
      v.opened = [...new Set([...(v.opened || []), id])]
      if (['archives', 'directory'].includes(v.view)) v.view = 'all'
    })
  if (section === 'notes' && u.id !== id) guardNote(go)
  else go()
}
actions.noteOpen = (id) => switchDocument(id)
actions.allNotes = () => nav('notes', (u) => Object.assign(u, { q: '', view: 'all', area: 'all' }))
actions.noteClose = (id) => {
  const go = () => {
    view.opened = (view.opened || []).filter((x) => x !== id)
    if (view.id === id) view.id = view.opened.at(-1) || ''
    draw()
  }
  guardNote(go, id)
}
actions.docSection = (k) =>
  guardNote(() => {
    Object.assign(view, { area: 'all', view: k, q: '', id: k === 'archives' ? '' : view.id })
    draw()
  })
actions.noteArea = (k) =>
  guardNote(() => {
    view.area = k
    draw()
  })
actions.foldDir = (k) => {
  view[k] = !view[k]
  draw()
}
actions.noteMode = (k) => {
  view.mode = k
  draw()
}
actions.noteStar = (id) => {
  const n = find(d.notes, id)
  n.star = !n.star
  draw()
}
function liveNote() {
  const n = find(d.notes, U.notes.id)
  if (!n) return
  const next = { title: $('[data-live=noteTitle]').value, body: $('[data-live=noteBody]').value }
  const changed = next.title !== n.title || next.body !== n.body
  if (changed) d.editor[n.id] = next
  else delete d.editor[n.id]
  $('#docstate').textContent = changed ? '有未保存的修改' : '已保存'
  $('#doclen').textContent = next.body.length + ' 字符'
  $('[data-a=noteSave]').disabled = !changed
}
inputs.noteBody = inputs.noteTitle = liveNote
function saveNote(id) {
  const draft = d.editor[id],
    n = find(d.notes, id)
  if (!draft || !n) return true
  if (
    offline ||
    !draft.title.trim() ||
    d.notes.some((x) => x !== n && x.folder === n.folder && x.title === draft.title.trim())
  ) {
    toast(offline ? '连接已中断，笔记草稿仍保留' : '标题不能为空，也不能与同目录的笔记重名')
    focusEl($('[data-live=noteTitle]'))
    return false
  }
  Object.assign(n, draft, { title: draft.title.trim(), date: today })
  delete d.editor[id]
  d.notes = [n, ...d.notes.filter((x) => x !== n)]
  d.events.unshift('保存笔记 ' + n.title)
  return true
}
actions.noteSave = () => {
  if (saveNote(U.notes.id)) {
    draw()
    toast('笔记已保存')
  }
}
function guardNote(fn, id = U.notes.id) {
  if (!d.editor[id]) {
    fn()
    return
  }
  if (d.prefs.autosave && saveNote(id)) {
    fn()
    return
  }
  const q = modal(
    '保存笔记修改？',
    `<p>「${e(d.editor[id].title || '无标题')}」有未保存的修改。</p>`,
    B('继续编辑', 'close', '', '', 'autofocus') +
      B('放弃修改', 'noteDiscard', '', 'danger') +
      B('保存并离开', 'noteLeave', '', 'primary'),
  )
  actions.noteDiscard = () => {
    delete d.editor[id]
    closeDialog(q)
    fn()
  }
  actions.noteLeave = () => {
    closeDialog(q)
    if (saveNote(id)) fn()
  }
}
beforeLeave.notes = (fn) => {
  if (!d.editor[U.notes.id]) return true
  guardNote(fn)
  return false
}
actions.format = (k) => {
  const box = $('[data-live=noteBody]')
  if (!box) return
  const [a, b] = [box.selectionStart, box.selectionEnd],
    text = box.value.slice(a, b) || '文字'
  const tick = String.fromCharCode(96)
  const [l, r] = {
    heading: ['## ', ''],
    bold: ['**', '**'],
    italic: ['*', '*'],
    list: ['- ', ''],
    task: ['- [ ] ', ''],
    code: [tick, tick],
    link: ['[[', ']]'],
    quote: ['> ', ''],
  }[k]
  box.setRangeText(l + text + r, a, b, 'end')
  focusEl(box, [a + l.length, a + l.length + text.length])
  liveNote()
}
actions.findNote = () =>
  promptText(
    '在文档中查找',
    '查找内容',
    '',
    (value, f) => {
      const n = d.editor[view.id] || find(d.notes, view.id),
        i = n.body.indexOf(value)
      if (i === -1) return error(f, '未找到该文字。', 'value')
      return () => {
        if (view.mode === 'read') view.mode = 'edit'
        draw()
        focusEl($('[data-live=noteBody]'), [i, i + value.length])
      }
    },
    '查找',
  )
actions.annotate = () =>
  promptText(
    '添加批注',
    '批注内容',
    '',
    (txt) => {
      find(d.notes, view.id).comments.push(txt)
    },
    '添加',
  )
actions.properties = () => {
  const n = find(d.notes, U.notes.id)
  editor(
    '笔记属性',
    sel('文件夹', 'folder', d.dirs, n.folder) + field('标签', 'tag', n.tag, 'text', 'required'),
    (v) => {
      Object.assign(n, v)
    },
  )
}
actions.backlinks = () => {
  const n = find(d.notes, view.id),
    links = d.notes.filter((x) => x !== n && x.body.includes(n.title))
  modal(
    '反向链接',
    join(links, (x) => pick(x.title, 'noteOpen:' + x.id, 'file-text')) ||
      empty('link', '尚无反向链接', '可在其他文档输入 [[' + n.title + ']]。'),
    B('关闭', 'close'),
  )
}
actions.noteNew = (template) => {
  const seed = {
    daily: ['日记 · ' + today, '## 今天\n\n## 明天\n', '工作日志'],
    meeting: ['走访会议记录', '## 参与者\n\n## 结论\n\n## 后续事项\n', '项目'],
    blank: ['', '', '项目'],
  }[template] || ['', '', '项目']
  editor(
    '新建笔记',
    field('标题', 'title', seed[0], 'text', 'autofocus required maxlength="160"') +
      sel('文件夹', 'folder', d.dirs, seed[2]) +
      field('正文', 'body', seed[1], 'area', 'rows="4"'),
    (v, f) => {
      if (d.notes.some((x) => x.title === v.title.trim() && x.folder === v.folder))
        return error(f, '该目录已有同名笔记。', 'title')
      const item = noteData(v.title.trim(), v.body, v.folder)
      d.notes.unshift(item)
      return () => switchDocument(item.id)
    },
    '创建笔记',
  )
}
actions.dirNew = () =>
  promptText(
    '新建文件夹',
    '文件夹名称',
    '',
    (val, f) => {
      if (d.dirs.includes(val)) return error(f, '同名文件夹已存在。', 'value')
      d.dirs.unshift(val)
      U.notes.view = 'all'
    },
    '创建',
  )
actions.noteTemplate = () => {
  const dlg = modal(
    '从模板新建',
    row('每日记录', '今天与明天的工作安排', 'template:daily', 'calendar') +
      row('走访会议记录', '参与者、结论与后续事项', 'template:meeting', 'notebook-pen'),
  )
  actions.template = (k) => {
    closeDialog(dlg)
    actions.noteNew(k)
  }
}
actions.noteMore = (_, el) =>
  menu(
    el,
    M('从模板新建', 'noteTemplate', 'files') +
      M('导入 Markdown', 'importNote', 'upload') +
      M('新建文件夹', 'dirNew', 'folder-plus') +
      M('档案', 'docSection:archives', 'archive'),
  )
actions.importNote = () => {
  let input = ''
  const dlg = editor(
    '导入 Markdown',
    '<label class="field">本地演示文件<input type="file" accept=".md,.txt" name="file" required></label>' +
      callout('只读入你选择的文本文件，刷新页面后清空。'),
    (v, f) => {
      if (!input || !f.elements.file.files[0]) return error(f, '请选择 1 MB 内的非空文本文件。')
      const n = noteData(f.elements.file.files[0].name.replace(/\.(md|txt)$/i, ''), input)
      d.notes.unshift(n)
      return () => switchDocument(n.id)
    },
    '导入',
  )
  $('input', dlg).onchange = async (ev) => {
    const file = ev.target.files[0]
    input = ''
    if (file && file.size < 1048576)
      try {
        input = await file.text()
      } catch {
        error($('form', dlg), '读取失败，请重新选择。')
      }
  }
}
actions.docMenu = (id, el, xy) => {
  const n = find(d.notes, id)
  menu(
    el,
    M('打开', 'noteOpen:' + id, 'file') +
      M(n.star ? '取消星标' : '添加星标', 'noteStar:' + id, 'star') +
      M('重命名', 'docRename:' + id, 'pencil') +
      M('版本历史', 'docVersion:' + id, 'history') +
      M('删除', 'docDelete:' + id, 'trash-2', '', 'danger'),
    208,
    xy,
  )
}
document.addEventListener('contextmenu', (ev) => {
  const node = ev.target.closest('[data-note]')
  if (!node) return
  ev.preventDefault()
  actions.docMenu(node.dataset.note, $('button', node), {
    left: ev.clientX,
    right: ev.clientX,
    top: ev.clientY,
    bottom: ev.clientY,
  })
})
actions.docRename = (id) =>
  promptText('重命名', '文档名称', find(d.notes, id).title, (v, f) => {
    const n = find(d.notes, id)
    if (d.notes.some((x) => x !== n && x.title === v && x.folder === n.folder))
      return error(f, '这个名称已被使用。', 'value')
    n.title = v
    if (d.editor[id]) d.editor[id].title = v
  })
actions.docVersion = (id) =>
  nav('versioning', (u) => {
    u.file = id
    u.view = 'file'
    u.id = ''
  })
actions.docDelete = (id) =>
  confirmAction(
    '删除笔记？',
    find(d.notes, id).title,
    '删除',
    () => {
      remove(d.notes, id)
      delete d.editor[id]
      actions.noteClose(id)
    },
    true,
  )

function viewer(n, u) {
  if (n.kind === 'json')
    return `<div class="docbar">${svg('file-json')}${e(n.title)}.json<div class="grow"></div>${B('复制', 'copyJson', 'copy', 'compact')}</div><div class="viewer"><pre class="text-code">${e(n.body)}</pre></div>`
  const zoom = u.zoom || 100
  const find = u.pdfFind
    ? `<div class="docbar">${search('在 PDF 中查找', 'pdfQuery', u.pdfQuery, 'autofocus')}<small id="matches">${u.pdfQuery ? (has(n.body, u.pdfQuery) ? '1 处匹配' : '无匹配') : ''}</small>${I('x', '结束查找', 'pdfFind')}</div>`
    : ''
  return `<div class="docbar"><strong class="trunc fill">${e(n.title)}.pdf</strong><span class="meta">1 / 1</span>${I('search', '在 PDF 中查找', 'pdfFind')}${I('minus', '缩小', 'zoom:-10', '', '' + dis(zoom <= 60))}<span class="meta">${zoom}%</span>${I('plus', '放大', 'zoom:10', '', dis(zoom >= 200))}</div>${find}
 <div class="viewer" data-scroll="pdf"><div class="print-page" style="transform-origin:top left;transform:scale(${zoom / 100})">
 <p>山海工作室　 /　 步行调查　　VOL. 02</p><br><h1>沿海步道路线图</h1><p id="route-copy">北入口 · 灯塔 · 旧码头　　全程 1.6 公里。请留意潮汐。</p>
 <svg viewBox="0 0 440 370" style="margin-top:38px;width:100%" role="img" aria-label="步行线路示意"><rect width="440" height="370" fill="#d8e7e4"/><path d="M0 0H440V50C290 72 340 178 206 180S90 304 0 345Z" fill="#eceadd"/><path d="M20 270Q93 255 92 180T222 145Q270 139 298 70L379 37" stroke="#ac5239" stroke-width="4" stroke-linecap="round" fill="none" stroke-dasharray="9 5"/>
 ${join(
   [
     [20, 270, '北入口'],
     [222, 145, '灯塔'],
     [379, 37, '旧码头'],
   ],
   ([x, y, text]) =>
     `<circle cx="${x}" cy="${y}" r="6" fill="#ac5239"/><text x="${x - 10}" y="${y - 16}" font-size="14" fill="#253732">${text}</text>`,
 )}</svg><br><p>路线图校样　/　演示文档　　01</p></div></div>`
}
actions.copyJson = () => copy(find(d.notes, view.id).body)
actions.pdfFind = () => {
  view.pdfFind = !view.pdfFind
  view.pdfQuery = ''
  draw({ focus: 'pdfQuery' })
}
actions.zoom = (v) => {
  view.zoom = Math.max(60, Math.min(200, (view.zoom || 100) + Number(v)))
  draw()
}
inputs.pdfQuery = (el) => {
  view.pdfQuery = el.value
  const q = el.value,
    txt = '北入口 · 灯塔 · 旧码头　　全程 1.6 公里。请留意潮汐。'
  $('#matches').textContent = q ? (txt.includes(q) ? '找到 ' + (txt.split(q).length - 1) + ' 处' : '无匹配') : ''
  $('#route-copy').innerHTML = q
    ? txt
        .split(q)
        .map(e)
        .join('<mark>' + e(q) + '</mark>')
    : txt
}
function knowledgeSection(tab) {
  const wiki = tab === 'wiki'
  const list = d.notes.filter((n) => n.kind === 'md' && (wiki || n.star))
  return `<div class="page-body"><div class="sheet-inner readable"><div class="bar"><h1>${wiki ? 'Wiki' : '记忆'}</h1>${B('重建索引', 'reindex', 'refresh-cw')}</div>
 <p class="sub">${wiki ? '按主题浏览模拟资料库的知识条目。' : '从星标来源查看可追溯的摘要。'}</p>
 ${d.prefs.indexed ? callout('索引已更新 · ' + d.prefs.indexed) : ''}
 <div class="group">${join(list, (n) => row(n.title, n.body.slice(0, 60), 'noteOpen:' + n.id, wiki ? 'book-open' : 'brain', false, badge(n.folder))) || empty('book', '当前没有可用来源')}</div></div></div>`
}
actions.reindex = () => {
  d.prefs.indexed = nowKey()
  draw()
  toast('已更新本页示例索引')
}
function archives(u) {
  const dir = u.view === 'directory'
  return `<div class="page-body"><div class="sheet-inner readable">
 <div class="bar"><div class="flex">${dir ? I('arrow-left', '返回档案', 'docSection:archives') : ''}<h1>${dir ? '通讯录' : '档案'}</h1></div>${dir ? B('新增记录', 'person', 'plus', 'primary') : ''}</div>
 ${dir ? `<div class="group">${join(d.persons, (p) => row(p.title, p.email || p.body, 'person:' + p.id, 'contact', false, svg('chevron-right'))) || empty('contact', '还没有联系人')}</div>` : row('通讯录', d.persons.length + ' 条记录', 'archiveDirectory', 'contact', false, svg('chevron-right'))}
 </div></div>`
}
actions.archiveDirectory = () => {
  view.area = 'all'
  view.view = 'directory'
  view.id = ''
  draw()
}
actions.person = (id) => {
  const show = () => {
    const x = find(d.persons, id) || { id: uid() }
    const dlg = editor(
      id ? '编辑档案记录' : '新增档案记录',
      field('姓名', 'title', x.title, 'text', 'required autofocus') +
        field('电子邮箱', 'email', x.email, 'email') +
        field('备注', 'body', x.body, 'area') +
        '<div id="extraFields" class="stack"></div>' +
        B('新增字段', 'personField', 'plus', 'compact ghost'),
      (v) => {
        const fields = $$('.pair', dlg).map((el) => $$('input', el).map((i) => i.value))
        Object.assign(x, v, { fields })
        if (!id) d.persons.unshift(x)
      },
    )
    const add = (k = '', v = '') => {
      const el = document.createElement('div')
      el.className = 'formgrid pair'
      el.innerHTML = field('字段名', '', k, 'text', 'required') + field('内容', '', v)
      $('#extraFields', dlg).append(el)
    }
    ;(x.fields || []).forEach((pair) => add(...pair))
    actions.personField = () => {
      add()
      $('#extraFields .pair:last-child input').focus()
    }
  }
  if (section === 'notes') {
    show()
    return
  }
  nav('notes', (u) => {
    u.area = 'all'
    u.id = ''
    u.view = 'directory'
    queueMicrotask(show)
  })
}

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.notes = (k) => {
  const u = U.notes,
    n = d.notes.find((n) => n.title === '旅行书单') || d.notes[0]
  if (['editor', 'read', 'source'].includes(k) && n) {
    Object.assign(u, { id: n.id, mode: k === 'editor' ? 'edit' : k, opened: [n.id] })
    draw()
    return
  }
  if (['all', 'favorites', 'daily', 'tags', 'archives', 'directory', 'person'].includes(k)) {
    u.view = k === 'person' ? 'directory' : k
    draw()
    if (k === 'person') actions.person(firstId(d.persons))
    return
  }
  if (['wiki', 'memory'].includes(k)) {
    u.area = k
    draw()
    return
  }
  if (k === 'context' && n) {
    const node = anchor('docMenu:' + n.id)
    node.scrollIntoView({ block: 'nearest' })
    actions.docMenu(n.id, node)
    return
  }
  if (['json', 'pdf', 'pdf-find'].includes(k)) {
    const f = d.notes.find((x) => x.kind === (k === 'json' ? 'json' : 'pdf'))
    if (!f) return
    Object.assign(u, { id: f.id, opened: [f.id], pdfFind: k === 'pdf-find' })
    draw({ focus: 'pdfQuery' })
    return
  }
  trigger({ new: 'noteNew', 'new-folder': 'dirNew', template: 'noteTemplate' }[k])
}
