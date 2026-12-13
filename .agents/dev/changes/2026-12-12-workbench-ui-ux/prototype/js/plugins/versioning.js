'use strict'

const versionViews = [
  ['file', '文件历史', 'history'],
  ['git', 'Git', 'git-branch'],
  ['sync', '同步', 'refresh-cw'],
]
const versionFile = () => find(d.notes, U.versioning.file) || d.notes[0]
function addVersion(name, n = versionFile()) {
  const x = { id: uid(), name, file: n.id, body: n.body, time: nowKey() }
  d.versions.unshift(x)
  Object.assign(U.versioning, { id: x.id, file: n.id, name: '', previous: false })
  return x
}
pages.versioning = () => {
  const u = U.versioning,
    v = u.view || 'file',
    n = versionFile()
  const side = sideTitle('版本与同步') + navRows(versionViews, v, 'versionNav')
  const heading = head(
    versionViews.find((x) => x[0] === v)[1],
    v === 'file' && n ? B('编辑当前文件', 'noteOpen:' + n.id, 'pencil', 'compact') : '',
  )
  let body = ''
  if (v === 'file' && n) {
    const history = d.versions.filter((x) => x.file === n.id),
      x = find(history, u.id) || history[0],
      earlier = history[history.indexOf(x) + 1]
    const prev = u.previous && earlier
    body =
      sel(
        '当前文件',
        'file',
        d.notes.map((o) => [o.id, o.folder + ' / ' + o.title + '.' + o.kind]),
        n.id,
        'data-change="versionFile"',
      ) +
      `<form class="quick" data-form="saveVersion"><input type="text" name="version" data-live="version" value="${e(u.name)}" placeholder="版本名称" aria-label="版本名称" required>${submit('保存当前版本', 'primary', 'save', dis(!u.name?.trim()))}</form>
  ${
    history.length
      ? `<div class="group">${join(history, (i) => row(i.name, i.time, 'versionPick:' + i.id, 'history', i.id === x.id))}</div>
   <div class="bar"><div class="actions">${B('与当前内容', 'previous:no', '', 'compact' + active(!prev))}${B('与前一版', 'previous:yes', '', 'compact' + active(!!prev), dis(!earlier))}</div>${B('恢复到此版本', 'restoreVersion:' + x.id, 'rotate-ccw', 'compact')}</div>
   <small>${e(prev ? earlier.name : x.name)} → ${e(prev ? x.name : '当前内容')}</small>
   ${(prev ? earlier.body === x.body : x.body === n.body) ? callout('正文相同，没有内容差异。') + `<pre class="text-code">${e(x.body)}</pre>` : diffBlock(prev ? earlier.body : x.body, prev ? x.body : n.body)}`
      : empty('history', '这个文件还没有历史版本', '输入名称后保存，之后可以比较和恢复正文。')
  }`
  } else if (v === 'file')
    body = empty('history', '请先创建笔记', '版本历史跟随单个文件。', B('新建笔记', 'noteNew', 'plus'))
  if (v === 'git')
    body = `<div class="bar">${badge('演示仓库 · ' + d.branch, 'blue')}${B('切换分支', 'branch', 'git-branch', 'compact')}</div>
  ${search('筛选变更', 'search', u.q)}
  ${sectionBlock(
    '工作区',
    join(changesDemo, ([name], i) =>
      d.git.some((x) => x.branch === d.branch && x.indices.includes(i)) || !has(name, u.q)
        ? ''
        : gitGraph.workFile(i, B(d.staged.includes(i) ? '取消暂存' : '暂存', 'stage:' + i, '', 'compact')),
    ) || callout('没有匹配的变更。'),
  )}
  <form class="quick" data-form="commit"><input type="text" name="message" placeholder="提交说明" aria-label="提交说明" value="${e(u.message)}" data-live="commit" required>${submit('模拟提交', 'primary', 'git-commit-horizontal', dis(!d.staged.length))}</form>
  ${gitGraph.render()}<small>此页使用演示数据，所有操作都留在当前页面。</small>`
  if (v === 'sync')
    body =
      sectionBlock(
        '同步目标',
        setting('远端', d.sync.name || '尚未设置', B('配置', 'syncConfig')) +
          setting(
            '连接状态',
            d.sync.result || '尚未检查',
            B('检查连接', 'syncTest', 'refresh-cw', 'compact', dis(!d.sync.name)),
          ),
      ) +
      gitGraph.render() +
      callout('此原型不与外部仓库通信，检查结果仅供演示。')
  return layout(side, heading + body, v === 'file' ? 'readable' : '')
}
actions.versionNav = (k) => {
  view.view = k
  view.q = ''
  draw({ fresh: true })
}
changes.versionFile = (el) => {
  Object.assign(view, { file: el.value, id: '', previous: false, name: '' })
  draw()
}
inputs.version = (el) => {
  view.name = el.value
  $('.submit', el.form).disabled = !el.value.trim()
}
submits.saveVersion = ({ version }, f) => {
  if (!version.trim()) return
  if (offline) return error(f, '模拟连接已断开。', 'version')
  addVersion(version.trim())
  draw()
  toast('版本已保存')
}
actions.versionPick = (id) => {
  view.id = id
  view.previous = false
  draw()
}
actions.previous = (k) => {
  view.previous = k === 'yes'
  draw()
}
actions.restoreVersion = (id) => {
  const x = find(d.versions, id),
    n = versionFile()
  confirmAction(
    '恢复「' + n.title + '」？',
    '将先保留当前正文，再恢复版本「' + x.name + '」。',
    '恢复',
    () => {
      addVersion('恢复前 · ' + nowKey())
      n.body = x.body
      view.id = x.id
      draw()
      toast('已恢复笔记内容')
    },
  )
}
actions.branch = () =>
  editor(
    '切换演示分支',
    sel('分支', 'branch', ['main', 'review/notes'], d.branch),
    (v) => {
      if (d.branch === v.branch) return
      const drafts = (d.gitDrafts ??= {})
      drafts[d.branch] = { staged: d.staged, message: view.message }
      d.branch = v.branch
      d.graph = {}
      d.staged = drafts[v.branch]?.staged || []
      view.message = drafts[v.branch]?.message || ''
    },
    '切换',
  )
inputs.commit = (el) => {
  view.message = el.value
}
actions.stage = (i) => {
  d.staged = d.staged.includes(+i) ? d.staged.filter((j) => j !== +i) : [...d.staged, +i]
  draw()
}
submits.commit = ({ message }) => {
  if (!message.trim() || !d.staged.length) return
  gitGraph.commit(message.trim())
}
actions.syncConfig = () =>
  editor(
    '同步配置',
    field('目标名称', 'name', d.sync.name || '演示远端', 'text', 'required') +
      sel('模式', 'mode', ['只读检查', '双向演示'], d.sync.mode),
    (v) => {
      d.sync = v
    },
  )
actions.syncTest = () => {
  d.sync.result = '离线原型 · 远端不可用'
  draw()
}

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.versioning = (k) => {
  if (k === 'git' || k === 'sync') d.graph = {}
  if (k === 'diff') {
    if (versionFile()) addVersion('校对前')
    draw()
  } else actions.versionNav(k)
}
