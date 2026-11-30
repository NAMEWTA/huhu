/* 任务（规格 §4，T1/T2/F1）：圆形勾选 + 5 秒撤销、状态图标菜单、跨整行分组、36px 行、元数据靠右；新建/编辑对话框一屏两栏。 */
(function () {
  const { h, icon, fill } = Kit;
  const GROUPS = [['doing', '进行中'], ['todo', '未开始'], ['done', '已完成']];
  const STATUS = { todo: ['未开始', 'circle-dash'], doing: ['进行中', 'circle-half'], done: ['已完成', 'circle-check'] };
  const seed = () => ({
    q: '', kinds: [], projects: [], collapsed: {}, loading: false, fresh: {}, nextId: 20,
    tasks: [
      { id: 1, title: '整理 0.0.3-rc.2 发布说明并核对三平台安装包', status: 'doing', due: '2026-12-02', kind: '人工', project: 'Huhu', tags: ['发布'], body: '核对 Windows/macOS/Linux 三个安装包的文件名与校验和。' },
      { id: 2, title: '让 Agent 迁移 one-mail 邮箱工作区的会话列表', status: 'doing', due: '2026-12-04', kind: 'Agent', project: 'Huhu', tags: ['邮件', '迁移'], workspace: 'huhu-main', cli: 'Claude Code', model: 'Sonnet 5.5', body: '' },
      { id: 3, title: '给网关能力目录补批量策略的影响预览', status: 'todo', due: '2026-12-08', kind: 'Agent', project: 'Huhu', tags: ['网关'], workspace: 'huhu-main', cli: 'Codex', model: 'GPT-5.5', body: '' },
      { id: 4, title: '123123', status: 'todo', due: '2026-11-30', kind: '人工', project: '', tags: [], body: '' },
      { id: 5, title: '把示例 Vault 的 #入门 #示例 改成 YAML tags，再检查标签视图只列有标签的文件', status: 'todo', due: '', kind: '人工', project: 'Huhu', tags: ['知识库', '示例', '入门', 'YAML'], body: '' },
      { id: 6, title: '回复评审：日期组件换成 React Aria', status: 'todo', due: '2026-12-01', kind: '人工', project: '个人', tags: [], body: '' },
      { id: 7, title: '冻结参考项目固定提交', status: 'done', due: '2026-11-28', kind: '人工', project: 'Huhu', tags: ['参考'], body: '' },
      { id: 8, title: '截取 Windows 11 125% 缩放基线截图', status: 'done', due: '', kind: '人工', project: 'Huhu', tags: [], body: '' },
    ],
  });
  const effGroup = (s, t) => (s.fresh[t.id] ? s.fresh[t.id].from : t.status);
  const find = (s, id) => s.tasks.find((t) => t.id === id);

  function taskDialog(ctx, task) {
    const s = ctx.state, edit = !!task, t = task || { title: '', body: '', status: 'todo', due: '', kind: '人工', project: 'Huhu', tags: [], workspace: 'huhu-main', cli: 'Claude Code', model: 'Sonnet 5.5', notBefore: '' };
    const title = h('input', { class: 'hu-input', value: t.title, placeholder: '要做什么？', autofocus: true });
    const fTitle = Kit.field({ label: '名称', control: title, required: true });
    const body = h('textarea', { class: 'hu-input', rows: 5, placeholder: '补充说明、验收标准…' }, t.body);
    const dueHost = h('div'); const due = Kit.dateField(dueHost, { kind: 'date', label: '截止日期', value: t.due || null });
    const sel = (opts, v) => h('select', { class: 'hu-select' }, opts.map((o) => h('option', { selected: o === v }, o)));
    const project = sel(['Huhu', '个人', '运维', '（无）'], t.project || '（无）'), kind = sel(['人工', 'Agent'], t.kind);
    kind.innerHTML = ''; [['人工', '个人待办'], ['Agent', 'Agent 任务']].forEach(([v, l]) => kind.append(h('option', { value: v, selected: v === t.kind }, l)));
    const tags = h('input', { class: 'hu-input', value: t.tags.join('，'), placeholder: '逗号分隔，例如 发布，界面' });
    const ws = sel(['huhu-main', 'ops-playbook', 'scratch'], t.workspace), cli = sel(['Claude Code', 'Codex', 'Pi'], t.cli), model = sel(['Sonnet 5.5', 'GPT-5.5', 'Opus 5.5'], t.model);
    const nbHost = h('div'); const nb = Kit.dateField(nbHost, { kind: 'datetime', label: '最早派遣时间', zone: 'Asia/Taipei', value: t.notBefore || null });
    const agent = h('div', { class: 'hu-form-side', style: { gap: 'var(--space-3)' } }, Kit.field({ label: '工作区', control: ws }), h('div', { class: 'hu-field-row' }, Kit.field({ label: 'CLI', control: cli }), Kit.field({ label: '模型', control: model })), Kit.field({ label: '最早派遣时间', control: nbHost }));
    agent.hidden = t.kind !== 'Agent';
    kind.addEventListener('change', () => { agent.hidden = kind.value !== 'Agent'; });
    title.addEventListener('input', () => fTitle.setError(''));
    Kit.dialog({
      title: edit ? '编辑任务' : '新建任务', wide: true,
      main: [fTitle, Kit.field({ label: '内容', control: body })],
      side: [Kit.field({ label: '截止日期', control: dueHost }), h('div', { class: 'hu-field-row' }, Kit.field({ label: '项目', control: project }), Kit.field({ label: '执行方式', control: kind })), Kit.field({ label: '标签', control: tags }), agent],
      primary: { label: edit ? '保存' : '创建', onSubmit: async (api) => {
        if (!title.value.trim()) { fTitle.setError('名称不能为空'); title.focus(); return false; }
        await new Promise((r) => setTimeout(r, 450));
        if (App.flags.saveFail) { App.flags.saveFail = false; App.refreshDemo(); api.setNote('保存失败：磁盘暂时不可写。已保留你填写的内容，请重试。', 'danger'); return false; }
        const v = { title: title.value.trim(), body: body.value, due: due.value || '', kind: kind.value, project: project.value === '（无）' ? '' : project.value, tags: tags.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean), workspace: ws.value, cli: cli.value, model: model.value, notBefore: nb.value || '' };
        if (edit) Object.assign(task, v); else s.tasks.unshift(Object.assign({ id: s.nextId++, status: 'todo' }, v));
        ctx.rerender(); Kit.toast((edit ? '已保存「' : '已创建「') + v.title + '」');
      } },
    });
  }

  function render(root, ctx) {
    const s = ctx.state, redo = ctx.rerender;
    const match = (t) => (!s.q || (t.title + t.tags.join(' ')).toLowerCase().includes(s.q.toLowerCase())) && (!s.kinds.length || s.kinds.includes(t.kind)) && (!s.projects.length || s.projects.includes(t.project || '（无）'));
    const total = s.tasks.length, done = s.tasks.filter((t) => t.status === 'done').length;

    function setStatus(t, st, toastIt) {
      const from = t.status; if (from === st) return;
      t.status = st;
      if (st === 'done') {
        s.fresh[t.id] = { from }; const tm = setTimeout(() => { delete s.fresh[t.id]; if (App.active === 'tasks') App.rerender(); }, 5000); s.fresh[t.id].tm = tm;
        Kit.toast('已完成「' + t.title + '」', { undo: () => { clearTimeout(s.fresh[t.id] && s.fresh[t.id].tm); delete s.fresh[t.id]; t.status = from; redo(); } });
      } else if (s.fresh[t.id]) { clearTimeout(s.fresh[t.id].tm); delete s.fresh[t.id]; }
      redo();
    }
    function del(t) {
      Kit.confirm({ title: '删除「' + t.title + '」？', danger: true, confirmLabel: '移到回收站', message: '将移到系统回收站，可在系统回收站中恢复。', onConfirm: () => { s.tasks = s.tasks.filter((x) => x !== t); redo(); Kit.toast('已移到系统回收站'); } });
    }
    function row(t) {
      const isDone = t.status === 'done';
      const meta = h('div', { class: 'tk-meta' },
        t.due ? h('span', { class: 'tk-due' + (!isDone && t.due <= '2026-11-30' ? ' is-late' : ''), title: '截止日期' }, icon('calendar', 12), t.due.slice(5).replace('-', '/')) : null,
        t.kind === 'Agent' ? h('span', { class: 'hu-badge', 'data-tone': 'accent' }, icon('sparkle', 11), 'Agent') : null,
        t.project ? h('span', { class: 'hu-badge' }, t.project) : null,
        t.tags.slice(0, 2).map((g) => h('span', { class: 'hu-tag', 'data-c': (g.length % 8) + 1 }, g)), t.tags.length > 2 ? h('span', { class: 'hu-tag', title: t.tags.slice(2).join('、') }, '+' + (t.tags.length - 2)) : null);
      return h('div', { class: 'hu-row tk-row' + (isDone ? ' is-done' : ''), role: 'row' },
        h('button', { type: 'button', role: 'checkbox', class: 'tk-check', 'aria-checked': String(isDone), 'aria-label': (isDone ? '重开 ' : '完成 ') + t.title, onclick: () => setStatus(t, isDone ? 'todo' : 'done') }, isDone ? icon('check', 12) : null),
        h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm tk-status', 'data-st': t.status, 'aria-haspopup': 'menu', 'aria-label': '状态：' + STATUS[t.status][0] + '（点击更改）', title: STATUS[t.status][0], onclick: (e) => Kit.menu(e.currentTarget, GROUPS.map(([k, l]) => ({ label: l, icon: STATUS[k][1], checked: t.status === k, onSelect: () => setStatus(t, k) }))) }, icon(STATUS[t.status][1], 16)),
        h('button', { type: 'button', class: 'tk-title hu-ellip', title: t.title, onclick: () => taskDialog(ctx, t) }, t.title),
        meta,
        h('div', { class: 'hu-row-actions' }, h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '编辑 ' + t.title, onclick: () => taskDialog(ctx, t) }, icon('edit', 14)), h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '删除 ' + t.title, onclick: () => del(t) }, icon('trash', 14))));
    }
    const table = h('div', { class: 'hu-table tk-table', 'data-density': 'standard', role: 'table', 'aria-label': '任务列表', style: { '--cols': '28px 28px minmax(0,1fr) auto 64px', '--min': '640px' } });
    if (s.loading) for (let i = 0; i < 6; i++) table.append(h('div', { class: 'hu-row tk-row', 'aria-hidden': 'true' }, h('span'), h('span', { class: 'hu-skel', style: { width: '16px', height: '16px', borderRadius: '50%' } }), h('span', { class: 'hu-skel', style: { height: '12px', width: (40 + (i * 13) % 45) + '%' } }), h('span', { class: 'hu-skel', style: { height: '12px', width: '120px' } }), h('span')));
    else if (!total) table.replaceWith(), 0;
    if (!s.loading && total) GROUPS.forEach(([k, label]) => {
      const list = s.tasks.filter((t) => effGroup(s, t) === k && match(t)), key = 'g' + k, folded = s.collapsed[key];
      table.append(h('div', { class: 'hu-group-row' + (list.length ? '' : ' is-empty'), role: 'row' }, h('button', { type: 'button', 'aria-expanded': String(!folded), disabled: !list.length, onclick: () => { s.collapsed[key] = !folded; redo(); } }, icon(folded ? 'chevron-right' : 'chevron-down', 14), label), h('span', { class: 'hu-count' }, '· ' + list.length)));
      if (!folded) list.forEach((t) => table.append(row(t)));
    });
    const matched = s.tasks.filter(match).length;
    const msK = h('div'), msP = h('div');
    const body = s.loading || total ? h('div', { class: 'hu-page-body is-flush' }, h('div', { class: 'tk-wrap' }, table, !s.loading && total && !matched ? h('div', { class: 'hu-state-row', style: { minHeight: '120px' } }, '没有符合筛选条件的任务') : null))
      : h('div', { class: 'hu-page-body is-center' }, h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, icon('check-square', 22)), h('div', { class: 'hu-empty-title' }, '还没有任务'), h('div', { class: 'hu-empty-text' }, '新建一个待办，或交给 Agent 去做。'), h('button', { type: 'button', class: 'hu-btn is-primary', onclick: () => taskDialog(ctx) }, icon('plus', 14), '新建任务')));
    fill(root, h('div', { class: 'hu-page' },
      h('header', { class: 'hu-page-head' }, h('div', null, h('h1', { class: 'hu-page-title' }, '全部任务'), h('p', { class: 'hu-page-sub' }, total + ' 件任务 · ' + done + ' 件已完成')), h('div', { class: 'hu-page-actions' }, h('button', { type: 'button', class: 'hu-btn is-primary', onclick: () => taskDialog(ctx) }, icon('plus', 14), '新建任务'))),
      h('div', { class: 'hu-toolbar' }, h('div', { class: 'hu-toolbar-start' }, h('span', { class: 'hu-search' }, icon('search', 14), h('input', { class: 'hu-input', 'data-fk': 'tk-q', placeholder: '搜索任务…', 'aria-label': '搜索任务', value: s.q, oninput: (e) => { s.q = e.target.value; redo(); } })), msK, msP),
        h('div', { class: 'hu-toolbar-end' }, h('div', { class: 'hu-segmented', role: 'group', 'aria-label': '视图' }, h('button', { type: 'button', 'aria-pressed': 'true' }, icon('list', 14), '列表'), h('button', { type: 'button', disabled: true, title: '看板与月历本次不改，保持现有实现' }, icon('grid', 14), '看板'), h('button', { type: 'button', disabled: true, title: '看板与月历本次不改，保持现有实现' }, icon('calendar', 14), '月历')))),
      body));
    Kit.multiSelect(msK, { label: '类型', options: [{ value: '人工', label: '人工' }, { value: 'Agent', label: 'Agent' }], value: s.kinds, onChange: (v) => { s.kinds = v; redo(); } });
    Kit.multiSelect(msP, { label: '项目', options: ['Huhu', '个人', '运维', '（无）'].map((x) => ({ value: x, label: x })), value: s.projects, onChange: (v) => { s.projects = v; redo(); } });
  }

  App.register({
    id: 'tasks', title: '任务', icon: 'check-square', state: seed, render,
    flags: [{ key: 'saveFail', label: '下次保存失败（保留输入，可重试）' }],
    steps: [
      { text: '点任一行最左的圆圈：一步完成，原位显示删除线，底部出现 5 秒“撤销”；5 秒后归入“已完成”（T1）' },
      { text: '点状态图标（圆圈虚线/半圆）：只有三种状态的菜单，没有原生下拉（T1）' },
      { text: '名称与日期之间不再有大片空白：元数据靠右紧排，空值不占位；分组标题与数量跨整行，空分组只占一行（T2）' },
      { text: '点“新建任务”：一屏两栏放下全部字段，不用拖滚动条；把“执行方式”改成 Agent 任务，工作区/CLI/模型/最早派遣时间才出现（F1）', run: (c) => taskDialog(c) },
      { text: '勾选演示区“下次保存失败”后保存：对话框保留输入并提示失败，再点保存成功' },
    ],
    scenes: [{ label: '默认任务', run: (c) => { Object.assign(c.state, seed()); } }, { label: '加载中', run: (c) => { c.state.loading = true; } }, { label: '空列表', run: (c) => { c.state.loading = false; c.state.tasks = []; } }, { label: '全部完成', run: (c) => { c.state.loading = false; c.state.tasks.forEach((t) => { t.status = 'done'; }); } }, { label: '恢复', run: (c) => { Object.assign(c.state, seed()); } }],
  });
})();
