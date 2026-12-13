'use strict'

// 类型只定义字段，值、正文和文件按记录分开。目录导航使用 ID，改名不改变归属。
const archiveUI = (() => {
  const kinds = { text: '文本', date: '日期', url: '链接', number: '数字' }
  const typeOf = (u) => find(d.archiveTypes, u.archiveType) || d.archiveTypes[0]
  const records = (type) => d.archives.filter((r) => r.type === type.id)
  const selected = (u = U.notes) => find(records(typeOf(u)), u.record)
  const index = (r) => find(d.notes, r.id)
  const valid = (name) => !!name && !/[/\\\x00-\x1f]/.test(name) && !['.', '..'].includes(name)
  const same = (a, b) => a.normalize().toLowerCase() === b.normalize().toLowerCase()
  const browsing = (u) =>
    u.area !== 'wiki' && u.area !== 'memory' && ['archives', 'directory'].includes(u.view)
  const children = (r, parent) => [
    ...r.files.filter((x) => x.parent === parent),
    ...d.notes
      .filter((n) => n.archive === r.id && !n.index && n.parent === parent)
      .map((n) => ({ id: n.id, name: n.title + '.md', kind: 'note', parent })),
  ]
  function available(r, parent, name, except) {
    return (
      valid(name) &&
      (parent || !same(name, 'index.md')) &&
      !children(r, parent).some((f) => f.id !== except && same(f.name, name))
    )
  }
  function validNote(n, title) {
    return (
      !n.archive ||
      n.index ||
      (valid(title) && available(find(d.archives, n.archive), n.parent, title + '.md', n.id))
    )
  }
  function trail(r, parent) {
    const items = []
    for (let item = find(r.files, parent); item; item = find(r.files, item.parent)) items.unshift(item)
    return items
  }
  function path(r, parent) {
    return [index(r).folder, ...trail(r, parent).map((f) => f.name)].join('/')
  }
  function context() {
    if (section !== 'notes') return
    if (!browsing(view)) {
      const n = find(d.notes, view.id)
      if (!n?.archive || view.area !== 'all') return
      return { archive: n.archive, parent: n.parent || '', folder: n.folder, tag: '档案' }
    }
    const r = selected()
    if (r) return { archive: r.id, parent: view.subdir, folder: path(r, view.subdir), tag: '档案' }
  }
  const tree = (u) =>
    join(
      d.archiveTypes.filter((t) => has(t.title, u.q)),
      (t) => pick(t.title, 'archiveType:' + t.id, 'folder', t === typeOf(u), records(t).length),
    )
  const tools = (u) =>
    selected(u)
      ? I('file-plus', '在当前档案新建笔记', 'noteNew') +
        I('folder-plus', '在当前档案新建文件夹', 'archiveAdd:folder')
      : ''
  function breadcrumb(n) {
    const r = find(d.archives, n.archive)
    return `<div class="docbar archive-crumb">${B('返回档案 · ' + r.title, 'archiveReturn:' + n.id, 'arrow-left', 'compact ghost')}
      <small class="trunc">${e(n.folder)}</small></div>`
  }
  // 文件区复用档案的目录与子项，同一条笔记在两处都进入原有编辑会话。
  function fileTree(u, file) {
    const folder = (key, name, items) => {
      if (u.q && !items) return ''
      const open = u.q || !u[key]
      return (
        pick(
          name,
          'foldDir:' + key,
          open ? 'folder-open' : 'folder',
          false,
          '',
          'aria-expanded="' + !!open + '"',
        ) + (open ? '<div class="archive-nest">' + items + '</div>' : '')
      )
    }
    const contents = (r, parent) =>
      join(children(r, parent), (f) => {
        if (f.kind === 'folder') return folder('sub' + f.id, f.name, contents(r, f.id))
        const n = f.kind === 'note' && find(d.notes, f.id)
        if (!has(path(r, parent) + '/' + f.name + ' ' + (n?.body || f.body || ''), u.q)) return ''
        return n
          ? file(n)
          : pick(
              f.name,
              'archivePreview:' + r.id + ':' + f.id,
              f.kind === 'attachment' ? 'paperclip' : 'file',
            )
      })
    return folder(
      'archivesFold',
      'Archives',
      join(d.archiveTypes, (t) =>
        folder(
          'type' + t.id,
          t.title,
          join(records(t), (r) => {
            const n = index(r)
            const main = has(n.folder + '/index.md ' + n.body, u.q) ? file(n) : ''
            return folder('record' + r.id, r.title, main + contents(r, ''))
          }),
        ),
      ),
    )
  }
  actions.archivePreview = (record, el, id) => actions.archiveFile(id, el, record)

  function render(u) {
    const type = typeOf(u),
      r = selected(u)
    const list = records(type).filter((x) =>
      has([x.title, ...Object.values(x.values), index(x).body].join(' '), u.archiveQuery),
    )
    return `<div class="archive-browser${r ? ' has-record' : ''}">
      <section class="archive-list scroll stack" data-scroll="archive-list-${type.id}" aria-label="档案列表">
        <div class="bar"><h2>档案</h2>${B('新建类型', 'archiveSchema:new', 'plus', 'compact ghost')}</div>
        ${sel(
          '类型',
          'archiveType',
          d.archiveTypes.map((t) => [t.id, t.title]),
          type.id,
          'data-change="archiveType"',
        )}
        <div class="bar">${B('新建档案', 'archiveEdit:new', 'plus', 'compact primary')}${B('编辑字段', 'archiveSchema:edit', 'sliders-horizontal', 'compact ghost')}</div>
        ${search('搜索档案与字段', 'archiveQuery', u.archiveQuery)}
        <div>${
          join(list, (x) =>
            row(
              x.title,
              type.fields.map((f) => x.values[f.id]).find(Boolean) || index(x).body,
              'archiveOpen:' + x.id,
              'folder',
              x === r,
              svg('chevron-right', 14),
              press(x === r),
            ),
          ) || empty('folder', u.archiveQuery ? '没有匹配的档案' : '此类型还没有档案')
        }</div>
      </section>
      ${r ? detail(r, type, u.subdir) : '<div class="archive-hint">' + empty('folder-open', '选择一条档案', '查看字段、正文和目录下的文件。') + '</div>'}
    </div>`
  }
  function detail(r, type, parent) {
    const fields = type.fields.map((f) => [f.label, r.values[f.id] || '—'])
    const links = d.notes.filter((n) => n.id !== r.id && n.body.includes('[[' + r.title + ']]'))
    return `<article class="archive-record scroll stack" data-scroll="archive-record-${r.id}" aria-label="档案详情">
      <div class="bar">${B(type.title, 'archiveBack', 'arrow-left', 'compact ghost')}
        <div class="actions">${r.source ? B('查看来源', 'captureOpen:' + r.source, 'inbox', 'compact ghost') : ''}
        ${B('编辑档案', 'archiveEdit:current', 'pencil', 'compact')}</div></div>
      <div><h1 class="break">${e(r.title)}</h1><small class="break">${e(index(r).folder)}/</small></div>
      <section class="stack"><div class="bar"><h3>字段</h3>${B('编辑字段', 'archiveSchema:edit', 'sliders-horizontal', 'mini ghost')}</div>
      ${fields.length ? facts(fields) : callout('为此类型添加字段后，所有档案都可以填写。')}</section>
      <section class="stack"><div class="bar"><h3>正文</h3>${B('以 Markdown 打开', 'noteOpen:' + r.id, 'file-text', 'mini ghost')}</div>
        <div class="prose">${e(index(r).body || '暂无正文')}</div></section>
      ${shelf(r, parent)}
      ${
        links.length
          ? sectionBlock(
              '被链接',
              join(links, (n) => row(n.title, n.folder, 'noteOpen:' + n.id, 'link')),
            )
          : ''
      }
    </article>`
  }
  function shelf(r, parent) {
    const items = children(r, parent)
    const info = {
      folder: ['文件夹', 'folder'],
      note: ['笔记', 'file-text'],
      text: ['文件', 'file'],
      attachment: ['附件', 'paperclip'],
    }
    return `<section class="stack archive-shelf" aria-label="档案文件">
      <div class="bar"><h3>档案文件 · ${items.length}</h3>
        <div class="actions">${
          B('新建笔记', 'noteNew', 'file-plus', 'compact') +
          B('新建文件', 'archiveAdd:text', 'file', 'compact') +
          B('新建文件夹', 'archiveAdd:folder', 'folder-plus', 'compact') +
          B('添加附件', 'archiveAdd:attachment', 'paperclip', 'compact')
        }</div></div>
      <nav class="wrap" aria-label="当前目录">${B(r.title, 'archiveDir', 'folder-open', 'mini ghost')}
        ${join(trail(r, parent), (t) => svg('chevron-right', 13) + B(t.name, 'archiveDir:' + t.id, '', 'mini ghost'))}</nav>
      <div class="group">${
        join(items, (f) => {
          const [kind, icon] = info[f.kind]
          const cmd = f.kind === 'folder' ? 'archiveDir' : f.kind === 'note' ? 'noteOpen' : 'archiveFile'
          return `<div class="flex">${row(f.name, kind + (f.blob ? ' · ' + f.blob.size + ' B' : ''), cmd + ':' + f.id, icon)}
          ${I('ellipsis', '管理 ' + f.name, 'archiveManage:' + f.id, 'compact')}</div>`
        }) || callout('此目录为空。新建笔记或添加附件后会出现在这里。')
      }</div>
    </section>`
  }
  function locate(u, type, record = '', parent = '') {
    Object.assign(u, { view: 'directory', area: 'all', id: '', archiveType: type, record, subdir: parent })
  }
  function enter(type = typeOf(view)) {
    const previous = find(records(type), view.record)
    const first = $('.page')?.clientWidth >= 768 ? records(type)[0] : null
    locate(view, type.id, previous?.id || first?.id, previous ? view.subdir : '')
    view.archiveQuery = ''
  }
  function scene(k) {
    const type = d.archiveTypes[0]
    if (k === 'person') locate(view, type.id, records(type)[0]?.id)
    else enter(type)
    Object.assign(view, { archiveQuery: '', view: k === 'archives' ? 'archives' : 'directory' })
    draw()
  }
  actions.archiveType = (id) => {
    enter(find(d.archiveTypes, id))
    draw({ focus: 'archiveType' })
  }
  changes.archiveType = (el) => actions.archiveType(el.value)
  inputs.archiveQuery = (el) => {
    view.archiveQuery = el.value
    draw()
  }
  actions.archiveOpen = (id) => {
    const r = find(d.archives, id)
    if (!r) return toast('无法找到这条档案')
    if (section !== 'notes')
      return nav('notes', (u) => {
        locate(u, r.type, id)
        u.archiveQuery = ''
      })
    locate(view, r.type, id)
    draw({ focus: 'archiveBack' })
  }
  actions.archiveBack = () => {
    const id = view.record
    view.record = ''
    draw({ focus: 'archiveOpen:' + id })
    if (!findControl('archiveOpen:' + id)) focusEl(findControl('archiveQuery'))
  }
  actions.archiveReturn = (id) =>
    guardNote(() => {
      const n = find(d.notes, id),
        r = find(d.archives, n.archive)
      locate(view, r.type, r.id, n.parent)
      draw({ focus: 'archiveBack' })
      if (!n.index) $('.archive-shelf')?.scrollIntoView({ block: 'nearest' })
    })
  actions.archiveDir = (id) => {
    view.subdir = id
    draw()
    const nav = $('.archive-shelf nav')
    focusEl($$('button', nav).at(-1))
    nav.scrollIntoView({ block: 'nearest' })
  }
  const valuesForm = (type, values = {}) =>
    join(type.fields, (x) =>
      field(x.label, 'f_' + x.id, values[x.id], x.kind, x.kind === 'number' ? 'step="any"' : ''),
    )
  function destination() {
    return (
      sel(
        '档案类型',
        'type',
        d.archiveTypes.map((t) => [t.id, t.title]),
        '',
        'data-change="archiveTarget"',
      ) + `<div class="stack" id="targetFields">${valuesForm(d.archiveTypes[0])}</div>`
    )
  }
  changes.archiveTarget = (el) => {
    $('#targetFields', el.form).innerHTML = valuesForm(find(d.archiveTypes, el.value))
  }
  function create(v, f, existing) {
    const type = find(d.archiveTypes, v.type),
      title = v.title.trim()
    if (offline) return error(f, '连接已中断，输入仍保留。')
    if (!valid(title) || records(type).some((x) => x !== existing && same(x.title, title)))
      return error(f, '请输入有效且在类型内唯一的档案名称。', 'title')
    if (existing && d.editor[existing.id]) return error(f, '请先处理 index.md 中未保存的修改。')
    const r = existing || archiveData(d.notes, type, title, v.body)
    if (!existing) d.archives.unshift(r)
    r.title = title
    r.values = Object.fromEntries(type.fields.map((x) => [x.id, v['f_' + x.id] || '']))
    Object.assign(index(r), { folder: 'Archives/' + type.title + '/' + title, body: v.body })
    syncFolders(r)
    return r
  }
  function syncFolders(r) {
    for (const n of d.notes) if (n.archive === r.id && !n.index) n.folder = path(r, n.parent)
  }
  actions.archiveEdit = (mode) => {
    const type = typeOf(view),
      r = mode === 'new' ? null : selected()
    editor(
      r ? '编辑档案' : '在「' + type.title + '」中新建档案',
      field('档案名称', 'title', r?.title, 'text', 'required autofocus maxlength="80"') +
        valuesForm(type, r?.values) +
        field('正文 · index.md', 'body', r ? index(r).body : '', 'area', 'rows="4"'),
      (v, f) => {
        const record = create({ ...v, type: type.id }, f, r)
        if (!record) return false
        locate(view, type.id, record.id, r ? view.subdir : '')
        view.archiveQuery = ''
      },
      r ? '保存' : '创建',
    )
  }
  actions.archiveSchema = (mode) => {
    const t = mode === 'new' ? null : typeOf(view)
    const dlg = editor(
      t ? '编辑字段 · ' + t.title : '新建档案类型',
      (t
        ? callout('字段名适用于本类型的全部档案。改名会保留原值，已填写的字段需先清空再移除。')
        : field('类型名称', 'title', '', 'text', 'required autofocus maxlength="60"')) +
        '<div class="stack" id="schemaFields"></div>' +
        B('添加字段', 'archiveFieldAdd', 'plus', 'compact'),
      (v, f) => {
        if (offline) return error(f, '连接已中断，字段尚未保存。')
        const title = t?.title || v.title.trim()
        if (!t && (!valid(title) || d.archiveTypes.some((o) => same(o.title, title))))
          return error(f, '类型名称无效或已存在。', 'title')
        const fields = []
        for (const row of $$('.archive-field', f)) {
          const id = row.dataset.key,
            label = v['name_' + id].trim()
          if (!label || fields.some((x) => same(x.label, label)))
            return error(f, '字段名称不能为空或重复。', 'name_' + id)
          fields.push({ id, label, kind: $('select', row).value })
        }
        if (t) t.fields = fields
        else {
          const type = { id: uid(), title, fields }
          d.archiveTypes.push(type)
          locate(view, type.id)
          view.archiveQuery = view.q = ''
        }
      },
    )
    const add = (x = { id: uid(), label: '', kind: 'text' }) => {
      const busy = t && records(t).some((r) => r.values[x.id])
      $('#schemaFields', dlg).insertAdjacentHTML(
        'beforeend',
        `<div class="archive-field" data-key="${x.id}">${field('字段名', 'name_' + x.id, x.label, 'text', 'required maxlength="60"')}
        ${sel('类型', 'kind_' + x.id, kinds, x.kind, dis(busy))}${I('trash-2', '移除字段', 'archiveFieldRemove', 'compact', dis(busy))}</div>`,
      )
    }
    t?.fields.forEach(add)
    actions.archiveFieldAdd = () => {
      add()
      $('.archive-field:last-child input', dlg).focus()
    }
  }
  actions.archiveFieldRemove = (_, el) => {
    el.closest('.archive-field').remove()
    focusEl(findControl('archiveFieldAdd', topDialog()))
  }

  actions.archiveAdd = (kind) => {
    const r = selected(),
      parent = view.subdir,
      attach = kind === 'attachment'
    editor(
      { attachment: '添加附件', folder: '新建文件夹', text: '新建文件' }[kind],
      callout('保存到 ' + path(r, parent)) +
        (attach
          ? field(
              '选择本地文件',
              'attachment',
              '',
              'file',
              'required autofocus',
              '仅保存在本页内存，刷新后清空。',
            )
          : field(
              '名称',
              'name',
              '',
              'text',
              'required autofocus maxlength="120"',
              kind === 'text' ? '例如 事项.txt，Markdown 请用「新建笔记」。' : '',
            ) + (kind === 'text' ? field('文件内容', 'body', '', 'area', 'rows="5"') : '')),
      (v, f) => {
        const blob = attach ? f.elements.attachment.files[0] : null
        const name = attach ? blob.name : v.name.trim()
        if (offline) return error(f, '连接已中断，输入仍保留。')
        if (!available(r, parent, name) || (kind === 'text' && /\.md$/i.test(name)))
          return error(
            f,
            '请使用有效且未被占用的名称。Markdown 请用「新建笔记」。',
            attach ? 'attachment' : 'name',
          )
        r.files.push({ id: uid(), parent, name, kind, body: v.body, blob })
        return () => {
          draw()
          const key = (kind === 'folder' ? 'archiveDir:' : 'archiveFile:') + r.files.at(-1).id
          focusEl(findControl(key))
          findControl(key)?.scrollIntoView({ block: 'nearest' })
        }
      },
      attach ? '添加附件' : '创建',
    )
  }
  actions.archiveFile = (id, el, record) => {
    const r = record ? find(d.archives, record) : selected()
    const item = find(r.files, id)
    if (item.kind === 'text')
      return editor(item.name, field('文件内容', 'body', item.body, 'area', 'rows="9" autofocus'), (v, f) => {
        if (offline) return error(f, '连接已中断，输入仍保留。')
        item.body = v.body
      })
    const file = item.blob
    const dlg = modal(
      item.name,
      facts([
        ['类型', file.type || '附件'],
        ['大小', file.size + ' B'],
      ]) + '<div id="attachmentPreview" class="stack"></div>',
      B('关闭', 'close') + B('下载附件', 'archiveDownload:' + r.id + ':' + id, 'download', 'primary'),
    )
    const panel = $('#attachmentPreview', dlg)
    if (file.size <= 1048576 && (file.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(item.name))) {
      const pre = document.createElement('pre')
      pre.className = 'text-code'
      panel.append(pre)
      file
        .text()
        .then((text) => {
          pre.textContent = text
        })
        .catch(() => {
          pre.textContent = '无法预览此文件。'
        })
    } else if (/^image\/(png|jpeg|webp|gif)$/.test(file.type) && file.size <= 5242880) {
      const img = new Image()
      img.alt = item.name
      img.src = URL.createObjectURL(file)
      img.onload = img.onerror = () => URL.revokeObjectURL(img.src)
      panel.append(img)
    } else panel.innerHTML = callout('此附件不支持在页内预览，可下载后查看。')
  }
  actions.archiveDownload = (record, el, id) => {
    const item = find(find(d.archives, record).files, id)
    saveFile(item.name, item.blob)
  }
  actions.archiveManage = (id, el) => {
    const r = selected(),
      item = find(children(r, view.subdir), id)
    if (item.kind === 'note') return actions.docMenu(id, el)
    menu(
      el,
      M('重命名', 'archiveRename:' + id, 'pencil') +
        M('移除', 'archiveRemove:' + id, 'trash-2', '', 'danger'),
    )
  }
  actions.archiveRename = (id) => {
    const r = selected(),
      item = find(r.files, id)
    promptText('重命名', '名称', item.name, (name, f) => {
      if (!available(r, item.parent, name, id) || (item.kind === 'text' && /\.md$/i.test(name)))
        return error(f, '名称无效或已占用。', 'value')
      item.name = name
      syncFolders(r)
    })
  }
  actions.archiveRemove = (id) => {
    const r = selected(),
      file = find(r.files, id)
    if (children(r, id).length) return toast('请先清空这个文件夹')
    confirmAction(
      '移除「' + file.name + '」？',
      '仅从本页档案移除，不会删除本机文件。',
      '移除',
      () => {
        remove(r.files, id)
        draw()
      },
      true,
    )
  }

  return {
    enter,
    tree,
    fileTree,
    render,
    tools,
    context,
    validNote,
    browsing,
    breadcrumb,
    destination,
    create,
    scene,
  }
})()
