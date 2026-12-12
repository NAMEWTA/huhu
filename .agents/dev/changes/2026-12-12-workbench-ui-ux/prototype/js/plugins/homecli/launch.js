'use strict'
// 启动器只写入演示模型。新标签默认沿用焦点终端的目录，换工作树则重新取目标目录。
;(() => {
  const {
    providers,
    icon,
    rootBy,
    roots,
    rootTitle,
    current,
    focused,
    online,
    machineOf,
    active: tab,
    launch,
    attach,
    reveal,
    desk,
  } = hc
  const modelNames = {
    claude: ['Fable', 'Opus', 'Sonnet', 'Haiku'],
    codex: [
      'GPT-6.2 Sol',
      'GPT-6.2 Astra',
      'GPT-6.1 Terra',
      'GPT-6.1 Sol',
      'GPT-6 Astra',
      'GPT-6 Sol',
      'GPT-6 Luna',
      'GPT-5.6 Sol',
      'GPT-5.6 Terra',
      'GPT-5.6 Luna',
    ],
  }
  const shortcuts = {
    review: ['审阅当前改动', '只审阅当前工作区的变更，列出风险和建议。'],
    plan: ['制定计划', '先梳理目标和依赖，给出分步计划。'],
    notes: ['整理记录', '从目录里的走访记录提取要点和待确认的事项。'],
  }
  function effort(kind, model) {
    const opts = ['默认', 'low', 'medium', 'high', 'xhigh', 'max']
    if (kind === 'codex' && !model.endsWith('Luna')) opts.push('ultra')
    return (
      (model === 'Haiku' ? '' : sel('推理强度', 'effort', opts)) +
      (kind === 'codex' || model === 'Opus' ? check('快速模式', 'fast') : '')
    )
  }
  function settings(kind) {
    if (kind === 'shell') return callout('使用目标机默认 Shell。输入 help 查看本页可用命令。')
    const model = modelNames[kind]?.[0] || ''
    const models = modelNames[kind]
      ? sel('模型', 'model', modelNames[kind], model, 'data-change="hcModel"')
      : kind === 'agy'
        ? field('模型', 'model', '', 'text', 'placeholder="目标机默认模型"')
        : ''
    return `<div class="stack">
    ${sel('会话模板', 'template', [['', '不使用模板'], ...Object.entries(shortcuts).map(([k, v]) => [k, v[0]])], '', 'data-change="hcTemplate"')}
    ${field('首条指令', 'prompt', '', 'area', 'rows="2" placeholder="可留空，启动后再输入"')}
    <details class="hc-options"><summary>启动选项</summary><div class="stack">
      ${models}<div class="hc-pair" data-effort>${kind === 'pi' ? '' : effort(kind, model)}</div>
      ${sel('启动环境', 'env', ['默认', '工作室 · 演示环境', '干净环境'])}
      ${field('追加参数', 'extras', '', 'area', 'rows="2" placeholder="每行一项，最多 32 项"')}
    </div></details>
  </div>`
  }
  function destination(r, where) {
    return sel('打开位置', 'where', tab(r) ? { tab: '新标签', ...hc.directions } : { tab: '新标签' }, where)
  }
  function defaultDir(r) {
    const cwd = focused(r)?.cwd
    return r.main && cwd && hc.owning(r.host, cwd) === r ? cwd : r.dir
  }
  function launchForm(r, where = 'tab', kind = desk().defaultAgent || 'codex', target = '') {
    const content = `<div class="hc-launch">
    ${sel(
      '目标工作树',
      'root',
      roots().map((root) => [root.id, machineOf(root).name + ' / ' + rootTitle(root)]),
      r.id,
      'data-change="hcTarget"',
    )}
    ${field('工作目录', 'cwd', defaultDir(r), 'text', 'required spellcheck="false"' + (r.main ? '' : ' readonly'), r.main ? '默认沿用此工作区中焦点终端的目录。' : '新标签从选定工作树的根目录启动。')}
    <fieldset class="hc-programs"><legend>程序</legend><div>
      ${join(Object.entries(providers), ([key, name]) => `<label><input type="radio" name="kind" value="${key}" data-change="hcKind" ${kind === key ? 'checked' : ''}>${icon(key, 18)}<span>${e(name)}</span></label>`)}
    </div></fieldset>
    <div class="hc-pair">${field('会话名称（可选）', 'name', '', 'text', 'maxlength="100" placeholder="默认使用程序名称"')}<div data-destination>${destination(r, where)}</div></div>
    <div data-hc-opts>${settings(kind)}</div>
    <small>仅在本页模拟终端，不连接模型、文件系统或远程机器。</small>
  </div>`
    editor(
      '新建会话',
      content,
      (v, f) => {
        const root = rootBy(v.root)
        if (!online(machineOf(root))) return error(f, '该机器离线，请先连接。', 'root')
        if (!v.cwd.trim().startsWith('/')) return error(f, '使用以 / 开头的绝对工作目录。', 'cwd')
        const cwd = hc.norm(v.cwd)
        const owner = hc.owning(root.host, cwd)
        if (!owner) return error(f, '启动目录需在目标工作区内。可先新建 Space。', 'cwd')
        if (!root.main && cwd !== root.dir) return error(f, '启动目录与所选工作树不一致。', 'cwd')
        if (owner !== root) return error(f, '该目录属于「' + rootTitle(owner) + '」，请切换目标工作树。', 'cwd')
        const args = v.extras?.split('\n').filter(Boolean) || []
        if (args.length > 32 || args.some((a) => a.length > 1024)) {
          $('details', f).open = true
          return error(f, '追加参数最多 32 项，每项最多 1024 个字符。', 'extras')
        }
        const name = v.name.trim() || providers[v.kind]
        const s = launch(root, v.kind, name, {
          cwd,
          model: v.model?.trim(),
          effort: v.effort === '默认' ? '' : v.effort,
          fast: v.fast,
          prompt: v.prompt?.trim(),
        })
        if (v.env && v.env !== '默认') hc.writeLine(s, 'meta', '启动环境 · ' + v.env)
        if (args.length) hc.writeLine(s, 'meta', '追加参数 · ' + args.join(' '))
        attach(s, v.where, root === r ? target : '')
        return () => reveal(s)
      },
      '启动会话',
      { key: 'hc-launch', width: 570, icon: 'play' },
    )
  }
  changes.hcTarget = (el) => {
    const r = rootBy(el.value),
      f = el.form
    f.elements.cwd.value = defaultDir(r)
    f.elements.cwd.readOnly = !r.main
    $('small', f.elements.cwd.closest('.field')).textContent = r.main
      ? '默认沿用此工作区中焦点终端的目录。'
      : '新标签从选定工作树的根目录启动。'
    $('[data-destination]', f).innerHTML = destination(r, f.elements.where.value)
  }
  changes.hcKind = (el) => {
    if (!el.checked) return
    const target = $('[data-hc-opts]', el.form)
    const prompt = el.form.elements.prompt?.value
    target.innerHTML = settings(el.value)
    if (prompt && el.form.elements.prompt) el.form.elements.prompt.value = prompt
  }
  changes.hcModel = (el) =>
    ($('[data-effort]', el.form).innerHTML = effort(el.form.elements.kind.value, el.value))
  changes.hcTemplate = (el) => {
    const f = el.form,
      template = shortcuts[el.value]
    if (!template) {
      f.elements.prompt.value = ''
      return
    }
    if (!f.elements.name.value || Object.values(shortcuts).some((x) => x[0] === f.elements.name.value))
      f.elements.name.value = template[0]
    f.elements.prompt.value = template[1]
  }
  actions.sessionNew = (id, el, where, target) => launchForm(rootBy(id) || current(), where, undefined, target)
  actions.hcShell = (dir, el, target) => {
    const r = current()
    if (!online(machineOf())) return actions.machines()
    const s = launch(r, 'shell', 'Shell', { cwd: defaultDir(r) })
    attach(s, dir || 'tab', target)
    reveal(s)
  }
  actions.hcProgram = (kind, el, where, target) => launchForm(current(), where, kind, target)
  function launchMenu(el, where = 'tab', target = '') {
    const m = menu(
      el,
      join(
        Object.entries(providers),
        ([key, name]) =>
          `<button type="button" class="menuitem" role="menuitem" data-a="${key === 'shell' ? 'hcShell:' + where + ':' + target : 'hcProgram:' + key + ':' + where + ':' + target}">${icon(key)}<span class="fill">${e(name)}</span></button>`,
      ) +
        '<hr>' +
        M('新建会话…', 'sessionNew:' + current().id + ':' + where + ':' + target, 'settings-2') +
        M('运行中的会话', 'sessions', 'terminal') +
        M('从历史恢复', 'hcOpenHistory', 'history'),
      218,
    )
    return m
  }
  actions.hcLaunchMenu = (where, el, target) => launchMenu(el, where || 'tab', target)
  Object.assign(hc, { launchForm, launchMenu })
})()
