'use strict'

// 自动化。计划、触发记录、执行结果分开保存，均不运行真实作业。
const jobViews = [
  ['plans', '计划目录', 'calendar-check'],
  ['history', '触发记录', 'history'],
  ['results', '运行结果', 'list-checks'],
]
const jobStatus = (j) => (!j.enabled ? '已停用' : d.paused ? '全局暂停' : j.built ? '内置计划' : '已安排')
pages.automations = () => {
  const u = U.automations,
    v = u.view || 'plans',
    cur = find(d.jobs, u.id)
  const side =
    sideTitle('自动化') +
    navRows(jobViews, v, 'jobsTab') +
    '<hr>' +
    pick(d.paused ? '恢复自动运行' : '暂停自动运行', 'jobPause', d.paused ? 'play' : 'pause')
  const bar = head(
    jobViews.find((x) => x[0] === v)?.[1] || '自动化',
    B('筛选计划', 'jobFilter', 'list-filter', 'compact' + active(!!u.filter)) +
      B('新建计划', 'jobNew', 'plus', 'primary'),
  )
  const matches = d.jobs.filter(
    (j) => has(j.title + j.kind, u.q) && (!u.filter || (u.filter === 'on') === j.enabled),
  )
  const all = d.runs.filter((r) => (!u.plan || u.plan === r.plan) && has(r.title, u.q))
  const p = Math.min(Math.floor(Math.max(all.length - 1, 0) / 8), u.p || 0)
  const list =
    v === 'plans'
      ? table(
          ['计划', '触发方式', '状态', '操作'],
          matches.map((j) => [
            `<button class="pick" data-a="jobDetail:${j.id}">${label(j.title, j.kind)}</button>`,
            e(j.schedule),
            badge(jobStatus(j), j.enabled && !d.paused ? 'ok' : ''),
            I('ellipsis', '更多操作 ' + j.title, 'jobMenu:' + j.id),
          ]),
          '没有匹配的计划',
        )
      : table(
          ['名称', '时间', v === 'history' ? '触发方式' : '结果', '操作'],
          all
            .slice(p * 8, p * 8 + 8)
            .map((r) => [
              e(r.title),
              e(r.time),
              v === 'history' ? '手动触发' : badge(r.status, r.ok ? 'ok' : 'yellow'),
              B('查看', 'runDetail:' + r.id, '', 'mini'),
            ]),
          v === 'history' ? '还没有触发记录' : '还没有执行结果',
        )
  const controls = `<div class="filterbar">${search(v === 'plans' ? '搜索计划' : '搜索记录', 'search', u.q)}${v === 'plans' ? B(d.paused ? '恢复自动运行' : '暂停自动运行', 'jobPause', d.paused ? 'play' : 'pause', 'compact') : `<select data-change="planFilter" aria-label="筛选来源计划" style="width:auto">${opts([['', '全部计划'], ...d.jobs.map((x) => [x.id, x.title])], u.plan)}</select>`}</div>`
  const detail =
    cur && v === 'plans'
      ? detailPanel(
          '计划详情',
          `<h1>${e(cur.title)}</h1>${facts([
            ['动作', cur.kind],
            ['周期', cur.schedule],
            ['状态', jobStatus(cur)],
            ['下次执行', !d.paused && cur.enabled ? cur.schedule : '未安排'],
          ])}<p>${e(cur.body)}</p><div class="actions">${B('执行一次', 'runJob:' + cur.id, 'play', 'primary')}${B(cur.enabled ? '停用' : '启用', 'toggleJob:' + cur.id)}${B('触发记录', 'historyFor:' + cur.id, 'history')}</div>
 ${cur.built ? B('进入任务', 'nav:tasks', 'arrow-up-right', 'ghost') : B('编辑计划', 'jobEdit:' + cur.id, 'pencil')}`,
          'jobClose',
          I('ellipsis', '更多计划操作', 'jobMenu:' + cur.id),
        )
      : ''
  const footer =
    v !== 'plans'
      ? `<div class="bar"><small>第 ${p + 1} 页 · 共 ${all.length} 条</small><div class="actions">${B('上一页', 'jobPage:' + (p - 1), '', 'compact', dis(p === 0))}${B('下一页', 'jobPage:' + (p + 1), '', 'compact', dis((p + 1) * 8 >= all.length))}</div></div>`
      : ''
  return dual(
    side,
    bar + (d.paused ? callout('所有自动触发均已暂停。仍可查看历史记录。', 'warn') : '') + controls + list + footer,
    detail,
  )
}
actions.jobPage = (p) => {
  view.p = +p
  draw()
}
changes.planFilter = (el) => {
  view.plan = el.value
  view.p = 0
  draw()
}
actions.jobsTab = (k) => {
  Object.assign(view, { view: k, id: '', p: 0, q: '', plan: '' })
  draw()
}
actions.jobClose = () => {
  view.id = ''
  draw()
}
actions.jobDetail = (id) =>
  nav('automations', (u) => {
    u.id = id
    u.view = 'plans'
  })
actions.jobFilter = () =>
  editor(
    '筛选计划',
    field('搜索计划', 'q', view.q, 'search') +
      sel('启停状态', 'filter', { '': '全部', on: '已启用', off: '已停用' }, view.filter),
    (v) => {
      Object.assign(view, v, { view: 'plans' })
    },
    '应用',
  )
actions.jobMenu = (id, el) => {
  const x = find(d.jobs, id)
  menu(
    el,
    M('查看详情', 'jobDetail:' + id, 'file-text') +
      M('编辑计划', 'jobEdit:' + id, 'pencil', '', '', x.built) +
      M('执行一次', 'runJob:' + id, 'play') +
      M(x.enabled ? '停用' : '启用', 'toggleJob:' + id, x.enabled ? 'pause' : 'play') +
      M('触发记录', 'historyFor:' + id, 'history') +
      M('删除', 'jobRemove:' + id, 'trash-2', '', 'danger', x.built),
  )
}
actions.jobPause = () =>
  confirmAction(
    d.paused ? '恢复自动运行？' : '暂停自动运行？',
    d.paused ? '重新启用演示计划的调度状态。' : '已启用的计划将暂停自动触发，单项开关保持不变。',
    d.paused ? '恢复自动运行' : '暂停自动运行',
    () => {
      d.paused = !d.paused
      draw()
    },
  )
actions.toggleJob = (id) => {
  const j = find(d.jobs, id)
  confirmAction((j.enabled ? '停用' : '启用') + '计划？', j.title, j.enabled ? '停用' : '启用', () => {
    j.enabled = !j.enabled
    draw()
  })
}
actions.jobRemove = (id) =>
  confirmAction(
    '删除计划？',
    find(d.jobs, id).title + ' 的已有运行记录会保留。',
    '删除',
    () => {
      remove(d.jobs, id)
      view.id = ''
      draw()
    },
    true,
  )
actions.jobNew = (id, el, title) => {
  const j = find(d.jobs, id)
  editor(
    j ? '编辑计划' : '新建计划',
    field('计划名称', 'title', j?.title || title, 'text', 'required autofocus') +
      sel('执行动作', 'kind', ['桌面提醒', '创建任务', '整理收件'], j?.kind, 'data-change="jobKind"') +
      field('触发时间', 'schedule', j?.schedule || '每天 09:00', 'text', 'required') +
      field('内容', 'body', j?.body || title, 'area', 'required') +
      check('启用这条计划', 'enabled', j?.enabled ?? true) +
      '<p class="sub" id="jobHint">仅保留计划信息。点击“执行一次”可生成本页模拟记录。</p>',
    (v) => {
      const job = j || { id: uid() }
      Object.assign(job, v, { enabled: !!v.enabled })
      if (!j) d.jobs.unshift(job)
      return () => actions.jobDetail(job.id)
    },
    '保存计划',
  )
}
changes.jobKind = (el) => {
  $('#jobHint').textContent = {
    创建任务: '手动运行时，在本页任务列表中添加一项。',
    整理收件: '手动运行时，在本页收件箱中生成一项。',
    桌面提醒: '手动运行时，在本页通知中心生成一条提醒。',
  }[el.value]
}
actions.jobEdit = (id) => actions.jobNew(id)
actions.historyFor = (id) => {
  Object.assign(view, { view: 'history', id: '', plan: id, p: 0, q: '' })
  draw()
}
actions.runJob = (id) => {
  const job = find(d.jobs, id)
  if (!job) return toast('来源计划已移除。')
  confirmAction(
    '模拟执行一次？',
    '本次将为「' + job.title + '」生成一条演示触发记录和运行结果。',
    '执行一次',
    () => {
      const ok = !offline && !job.built
      const r = {
        id: uid(),
        plan: id,
        title: job.title,
        time: nowKey(),
        ok,
        status: ok ? '模拟完成' : offline ? '连接中断' : '缺少运行时',
      }
      if (ok && job.kind === '创建任务') d.tasks.unshift(taskData(job.title, '未分类', today, job.body))
      else if (ok && job.kind === '整理收件') addCapture(job.body, '快速捕获')
      else if (ok)
        d.alerts.unshift({ id: uid(), title: job.title, body: job.body, dest: 'automations', read: false })
      d.runs.unshift(r)
      Object.assign(view, { view: 'results', id: '', q: '', p: 0, plan: id })
      draw()
      toast(r.status, '查看', () => actions.runDetail(r.id))
    },
  )
}
actions.runDetail = (id) => {
  const r = find(d.runs, id)
  modal(
    '运行详情',
    facts([
      ['计划', r.title],
      ['编号', r.id],
      ['时间', r.time],
      ['触发', '手动'],
      ['结果', r.status],
    ]),
    B('关闭', 'close') +
      (r.ok
        ? B('查看关联计划', 'jobDetail:' + r.plan, '', 'primary', dis(!find(d.jobs, r.plan)))
        : B('重试', 'retryRun:' + id, 'refresh-cw', 'primary')),
  )
}
actions.retryRun = (id) => {
  closeDialog()
  actions.runJob(find(d.runs, id).plan)
}

// 从场景目录或网址片段直接进入对应状态。
sceneHooks.automations = (k) => {
  if (k === 'history' || k === 'results') return actions.jobsTab(k)
  if (k === 'actions' && d.jobs.length) {
    const id = firstId(d.jobs)
    actions.jobMenu(id, anchor('jobMenu:' + id))
    return
  }
  if (k === 'detail') {
    view.id = firstId(d.jobs)
    draw()
    return
  }
  trigger({ filter: 'jobFilter', create: 'jobNew', pause: 'jobPause' }[k])
}
