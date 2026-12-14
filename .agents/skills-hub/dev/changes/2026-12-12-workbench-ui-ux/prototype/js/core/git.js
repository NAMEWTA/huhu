'use strict'

// 同一提交图用于版本、同步和工作区。每个检出自己保存选中的提交和文件。
const gitGraph = (() => {
  const file = (path, before, after) => ({ path, before, after })
  const visit = '走访记录.md',
    map = '手册/图例.md',
    intro = '手册/采访提纲.md'
  const legend = '红色实线',
    meeting = '09:30 北入口集合',
    photo = '补拍旧码头'
  const note = '先征得录音同意'
  const base = [
    {
      id: 'a14c56b',
      parents: ['11e87f4'],
      title: '修改导览图说明',
      author: '林可',
      time: '今天 10:42',
      files: [
        file(map, '红线', legend),
        file(visit, '补拍码头', photo),
        { path: '地图校样.pdf', binary: true },
        { ...file('手册/送印.txt', '周五交稿', '周五送印'), oldPath: '交稿.txt' },
      ],
    },
    {
      id: '11e87f4',
      parents: ['dd7a064', 'b79c9d2'],
      title: '合并采访手册',
      author: '山海工作室',
      time: '昨天 17:20',
      files: [file(intro, null, note), file('手册/清单.txt', null, '录音笔\n备用电池')],
    },
    {
      id: 'b79c9d2',
      parents: ['2e1334c'],
      title: '整理采访清单',
      author: '林可',
      time: '昨天 16:23',
      ref: 'feat/guide',
      files: [file('手册/清单.txt', null, '录音笔\n备用电池')],
    },
    {
      id: 'dd7a064',
      parents: ['8f1d2ae'],
      title: '更新北入口集合时间',
      author: '张三',
      time: '昨天 14:08',
      files: [file('行程.md', '08:00 北入口集合', meeting), file('旧路线.txt', '南入口', null)],
    },
    {
      id: '2e1334c',
      parents: ['8f1d2ae'],
      title: '增加采访提纲',
      author: '林可',
      time: '12/10 15:21',
      files: [file(intro, null, note)],
    },
    {
      id: '8f1d2ae',
      parents: [],
      title: '初始化工作空间',
      author: '山海工作室',
      time: '12/09 10:00',
      files: [
        file(visit, null, '补拍码头'),
        file(map, null, '红线'),
        file('行程.md', null, '08:00 北入口集合'),
        file('旧路线.txt', null, '南入口'),
        file('交稿.txt', null, '周五交稿'),
      ],
    },
  ]
  const scope = () => (section === 'homecli' ? hc.current() : d)
  const state = () => (scope().graph ??= {})
  function log() {
    const repo = scope()
    if (repo !== d) {
      if (!repo.branch) return []
      if (!hc.machineOf(repo).local)
        return repo.demoPreview
          ? [
              {
                id: 'e801db9',
                title: '发布路线预览',
                author: '工作室 · 预览站',
                time: '今天 09:10',
                parents: [],
                files: [file('预览说明.md', null, '预览站\n仅开放北入口。')],
              },
            ]
          : []
      if (repo.dir === '/demo/vault')
        return [
          {
            id: '06ba951',
            title: '初始化知识库',
            author: '山海工作室',
            time: '12/09 08:00',
            parents: [],
            files: [file('项目/沿海步道调研.md', null, '沿海步道调研\n记录走访路线和采访提纲。')],
          },
        ]
      return ['/demo/coast', '/demo/coast-map'].includes(repo.dir) ? base : []
    }
    const extra =
      repo.branch === 'main'
        ? []
        : [
            {
              id: '80ae23d',
              title: '标记待校对段落',
              time: '今天 11:15',
              author: '张三',
              parents: [base[0].id],
              files: [file(intro, note, note + '\n待确认称呼')],
            },
          ]
    return [...d.git.filter((x) => x.branch === d.branch), ...extra, ...base]
  }
  // 按父引用布线。跨越中间行的边保持连续，合并线从节点分出，在共同祖先处汇入。
  function lanes(rows) {
    const lane = new Map([[rows[0].id, 0]])
    for (const x of rows)
      x.parents.forEach((id, i) => {
        if (!lane.has(id)) lane.set(id, i ? 1 : lane.get(x.id))
      })
    const edges = rows.flatMap((x, from) =>
      x.parents.map((id) => ({
        from,
        to: rows.findIndex((y) => y.id === id),
        a: lane.get(x.id),
        b: lane.get(id),
      })),
    )
    const pos = (n) => 10 + n * 15
    const width = pos(Math.max(...lane.values())) + 10
    return (x, i) => {
      const paths = edges
        .filter(({ from, to }) => from <= i && to >= i)
        .map(({ from, to, a, b }) => {
          const track = Math.max(a, b),
            start = i === from,
            end = i === to
          const x1 = pos(start ? a : track),
            x2 = pos(end ? b : track)
          return `<path class="lane-${track}" d="M${x1} ${start ? 28 : 0} C${x1} ${start ? 44 : 16} ${x2} ${end ? 12 : 40} ${x2} ${end ? 28 : 56}"/>`
        })
      return `<svg aria-hidden="true" width="${width}" viewBox="0 0 ${width} 56" preserveAspectRatio="none">
        ${paths.join('')}<circle class="lane-${lane.get(x.id)}" cx="${pos(lane.get(x.id))}" cy="28" r="4.5"/></svg>`
    }
  }
  const count = (s) => (s == null ? 0 : s.split('\n').length)
  function stats(files) {
    const sum = (key) => files.reduce((n, f) => n + count(f[key]), 0)
    return `<span class="git-stat"><span>+${sum('after')}</span> <span>−${sum('before')}</span></span>`
  }
  function preview(x, f) {
    if (f.binary)
      return `<section class="git-preview stack" aria-label="文件预览"><strong>${e(f.path)}</strong>
      ${callout('新增二进制文件，无法显示文本差异。')}</section>`
    const mode = state().mode || 'diff'
    const body =
      mode === 'file'
        ? `<pre class="text-code">${e(f.after ?? f.before)}</pre>`
        : `<div class="diff">${join(['before', 'after'], (key, i) =>
            f[key] === null
              ? ''
              : join(
                  f[key].split('\n'),
                  (l) => `<span class="${i ? 'new' : 'old'}">${i ? '+' : '−'} ${e(l)}</span>`,
                ),
          )}</div>`
    return `<section class="git-preview stack" aria-label="文件预览">
      <div class="bar"><strong class="break">${f.oldPath ? e(f.oldPath) + ' → ' : ''}${e(f.path)}</strong>${segment({ diff: '差异', file: f.after === null ? '删除前' : '文件内容' }, mode, 'gitMode')}</div>
      <small>${x.parents[0] ? '第一父提交 ' + x.parents[0] : '空树'} → ${x.id}</small>${body}</section>`
  }
  function detail(x) {
    const f = x.files[state().file || 0]
    return `<section class="git-detail stack" aria-label="提交详情">
      <div class="bar">${B('返回图谱', 'gitBack', 'arrow-left', 'compact ghost')}<code>${x.id}</code></div>
      <h3 class="break">${e(x.title)}</h3><small>${e(x.author)} · ${e(x.time)}</small>
      <div class="wrap">${x.parents.length ? '<small>父提交</small>' + join(x.parents, (id) => B(id, 'gitParent:' + id, '', 'mini')) : badge('初始提交')}</div>
      <div class="bar"><strong>变更文件 · ${x.files.length}</strong>${stats(x.files)}</div>
      <div>${join(x.files, (it, i) => {
        const [sign, action, tone] = it.oldPath
          ? ['R', '改名', 'blue']
          : it.binary || it.before === null
            ? ['A', '新增', 'ok']
            : it.after === null
              ? ['D', '删除', 'red']
              : ['M', '修改', 'yellow']
        return `<button class="git-path${active(it === f)}" data-a="gitFile:${i}" ${press(it === f)} ${titleAttr(action + ' ' + it.path)}>
          ${badge(sign, tone)}<span class="break fill">${e(it.path)}</span>${it.binary ? badge('二进制') : stats([it])}</button>`
      })}</div>${preview(x, f)}
    </section>`
  }
  function render() {
    const rows = log()
    if (!rows.length)
      return empty('git-branch', scope().branch ? '没有可展示的示例提交' : '当前目录未启用 Git')
    const selected = find(rows, state().id),
      trace = lanes(rows)
    const query = state().query?.trim()
    const hits = rows.filter((x) => has([x.title, x.id, x.author, x.ref].join(' '), query))
    return `<section class="git-graph" aria-label="Git 提交图谱">
      <div class="git-browse${selected ? ' is-open' : ''}">
        <div class="git-log"><div class="bar"><h3>提交图谱</h3>${badge(scope().branch, 'blue')}</div>
        ${search('查找提交、作者或哈希', 'gitQuery', state().query)}
        ${query ? `<div class="bar"><small role="status">${hits.length} 条匹配</small>${hits.length ? B('定位下一条', 'gitMatch', '', 'mini ghost') : ''}</div>` : ''}
        ${join(
          rows,
          (x, i) => `<button type="button" data-a="gitSelect:${x.id}" class="git-node${active(x === selected)}${query && hits.includes(x) ? ' matched' : ''}"
          ${press(x === selected)} ${titleAttr(x.title + ' · ' + x.id + ' · ' + x.files.length + ' 个文件' + (x.parents.length > 1 ? ' · 合并提交' : ''))}>
          ${trace(x, i)}${label(x.title, x.id + '  ·  ' + x.author + '  ·  ' + x.time)}
          ${i === 0 ? badge('HEAD', 'ok') : x.ref ? badge(x.ref, 'violet') : ''}</button>`,
        )}
        </div>${selected ? detail(selected) : ''}
      </div></section>`
  }
  function show(key) {
    draw({ focus: key })
    findControl(key)?.scrollIntoView({ block: 'nearest' })
  }
  inputs.gitQuery = (el) => {
    state().query = el.value
    draw()
  }
  actions.gitMatch = () => {
    const matches = $$('.git-node.matched')
    const i = matches.findIndex((node) => node.classList.contains('on'))
    matches[(i + 1) % matches.length]?.click()
  }
  actions.gitSelect = actions.gitParent = (id) => {
    Object.assign(state(), { id, file: 0, mode: 'diff' })
    show('gitBack')
    $('.git-detail')?.scrollIntoView({ block: 'nearest' })
  }
  actions.gitBack = () => {
    const { id } = state()
    delete state().id
    show('gitSelect:' + id)
  }
  actions.gitFile = (i) => {
    state().file = +i
    show('gitFile:' + i)
    $('.git-preview')?.scrollIntoView({ block: 'nearest' })
  }
  actions.gitMode = (mode) => {
    state().mode = mode
    show('gitMode:' + mode)
  }
  function commit(message) {
    const id = (0xca00000 + Number(uid())).toString(16)
    d.git.unshift({
      id,
      title: message,
      time: '今天 ' + nowKey(),
      author: '我',
      indices: [...d.staged],
      branch: d.branch,
      parents: [log()[0].id],
      files: d.staged.map((i) => file(...changesDemo[i])),
    })
    d.staged = []
    view.message = ''
    actions.gitSelect(id)
  }
  function workFile(i, tools = '') {
    const [name, before, after] = changesDemo[i]
    const staged = section === 'versioning' && d.staged.includes(i)
    const open = state().work === i
    return `<div class="git-work">
      <div class="flex">${row(
        name,
        staged ? '已暂存' : '已修改',
        'gitWork:' + i,
        'file-diff',
        open,
        stats([{ before, after }]) + svg(open ? 'chevron-up' : 'chevron-down', 14),
        'aria-expanded="' + open + '"',
      )}${tools}</div>
      ${open ? diffBlock(before, after) : ''}</div>`
  }
  actions.gitWork = (i) => {
    state().work = state().work === +i ? null : +i
    show('gitWork:' + i)
  }
  return { render, commit, workFile }
})()
