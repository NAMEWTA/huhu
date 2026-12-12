'use strict'
// 工作目录的文件、Git 提交和审阅与 Agent 会话各用独立的数据和操作。
;(() => {
  const { current, spaceOf, online, machineOf } = hc
  const commits = [
    ['修改导览图说明', 'a14c56b', 1],
    ['更新北入口集合时间', 'dd7a064', 0],
    ['初始化工作空间', '8f1d2ae', 0],
  ]
  function workspaceFiles(r) {
    if (spaceOf(r).name === 'Vault' || r.dir === '/demo/vault')
      return d.notes.map((n) => ({ name: n.title + '.' + n.kind, id: n.id }))
    if (r.dir === '/demo/coast' || r.dir === '/demo/coast-map') {
      const names = ['走访记录.md', '地图校样.pdf', '手册/图例.md', '手册/采访提纲.md']
      return names.map((name, i) => ({
        name,
        id: d.notes.find((n) => n.title === ['沿海步道调研', '路线图校样', '地图符号与印刷规格', '采访提纲'][i])
          ?.id,
      }))
    }
    return []
  }
  function changed(r) {
    if (!r.branch || !['/demo/coast', '/demo/coast-map'].includes(r.dir) || !machineOf(r).local) return []
    return changesDemo.map(([name], i) => ({ name, i })).filter((x) => r.main || x.i === 1)
  }
  function files() {
    const r = current(),
      list = workspaceFiles(r)
    const node = (f, i) =>
      pick(f.name.split('/').at(-1), 'hcFile:' + i, f.name.endsWith('.pdf') ? 'file' : 'file-text')
    return `<div class="hc-hist-top"><h2>文件</h2><div class="hc-source">${svg('folder-open', 14)}<span class="trunc fill" title="${e(r.dir)}">${e(r.dir)}</span>${I('copy', '复制目录路径', 'hcCopyDir:' + r.id, 'mini')}</div></div>
    <div class="hc-scroll hc-files file-tree">
      ${
        list.some((f) => f.name.includes('/'))
          ? pick(
              '手册',
              'filesFolder',
              r.folder ? 'folder-open' : 'folder',
              false,
              2,
              `aria-expanded="${r.folder}"`,
            ) +
            (r.folder
              ? `<div class="hc-file-nest">${join(list, (f, i) => (f.name.includes('/') ? node(f, i) : ''))}</div>`
              : '')
          : ''
      }
      ${join(list, (f, i) => (f.name.includes('/') ? '' : node(f, i))) || empty('folder', '没有示例文件', '新目录不会读取本机磁盘。')}
    </div>`
  }
  actions.filesFolder = () => {
    current().folder = !current().folder
    draw()
  }
  actions.hcFile = (i) => {
    const f = workspaceFiles(current())[i],
      n = find(d.notes, f.id),
      diff = changed(current()).find((x) => x.name === f.name)
    modal(
      f.name,
      `<p class="prose">${e(n?.body || '示例中没有此文件的内容。')}</p>` +
        (diff ? diffBlock(...changesDemo[diff.i].slice(1)) : ''),
      B('关闭', 'close') + (n ? B('在知识库打开', 'noteOpen:' + n.id, 'arrow-up-right', 'primary') : ''),
      { width: 610 },
    )
  }
  function changesPanel() {
    const r = current(),
      list = changed(r),
      log = workspaceFiles(r).length && r.branch ? commits : []
    return `<div class="hc-hist-top">
      <div class="hc-row"><h2 class="fill">Git 变更</h2>${badge(r.branch || '无仓库')}</div>
      ${segment({ work: '工作区 · ' + list.length, commits: 'Git 提交' }, r.changed, 'hcGit')}
    </div><div class="hc-scroll hc-files">
      ${
        r.changed === 'commits'
          ? join(log, ([text, sha], i) => row(text, sha, 'commitView:' + i, 'git-commit-horizontal')) ||
            empty('git-commit-horizontal', '暂无提交')
          : join(list, (x) =>
              row(x.name, '已修改', 'fileDiff:' + x.i, 'file-diff', false, badge('M', 'yellow')),
            ) || empty('file-diff', '没有待提交的变更')
      }
    </div>`
  }
  actions.hcGit = (k) => {
    current().changed = k
    draw()
  }
  actions.commitView = (i) => {
    const [name, sha, index] = commits[i]
    modal(
      name,
      facts([
        ['提交', sha],
        ['分支', current().branch],
        ['作者', '山海工作室'],
      ]) + diffBlock(...changesDemo[index].slice(1)),
      B('关闭', 'close'),
    )
  }
  function review() {
    const r = current(),
      list = changed(r)
    return `<div class="hc-hist-top">
      <div class="hc-row"><h2 class="fill">变更审阅</h2>${badge(r.review.length + ' / ' + list.length)}</div>
      ${list.length ? `<progress value="${r.review.length}" max="${list.length}" aria-label="已审阅文件数"></progress>` : ''}
    </div><div class="hc-scroll hc-files">
      ${
        join(
          list,
          ({ name, i }) => `<section class="hc-review">
        <div class="hc-row">${check(name, 'seen' + i, r.review.includes(i), 'data-change="hcSeen:' + i + '"')}
        ${I('maximize-2', '查看差异', 'fileDiff:' + i, 'mini')}</div>
        ${diffBlock(...changesDemo[i].slice(1))}
        ${B(r.comments?.[i] ? '编辑意见' : '添加意见', 'hcComment:' + i, 'message-square', 'mini ghost')}
        ${r.comments?.[i] ? `<p class="break">${e(r.comments[i])}</p>` : ''}
      </section>`,
        ) || empty('file-diff', '没有需要审阅的变更')
      }
    </div>`
  }
  changes.hcSeen = (el, i) => {
    const r = current()
    r.review = el.checked ? [...r.review, +i] : r.review.filter((id) => id !== +i)
    draw()
  }
  actions.hcComment = (i) => {
    const r = current()
    r.comments ??= {}
    editor(
      '审阅意见',
      field(
        changesDemo[i][0],
        'content',
        r.comments[i],
        'area',
        'rows="4" autofocus',
        '留空后保存可移除意见，仅在本页保留。',
      ),
      (v) => {
        r.comments[i] = v.content.trim()
      },
    )
  }
  function panel(tool) {
    if (!online(machineOf()))
      return empty('wifi-off', '机器离线', '重新连接即可查看。', B('机器管理', 'machines', 'server'))
    return { files, changes: changesPanel, review, history: hc.renderHistory }[tool]()
  }
  Object.assign(hc, { panel })
})()
