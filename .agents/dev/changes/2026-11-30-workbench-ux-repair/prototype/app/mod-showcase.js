/* 原语陈列（规格 §2）：骨架、卡片、表单对话框、数据表两档密度、日期四种、开关、多选筛选、toast 撤销。 */
(function () {
  const { h, icon } = Kit;
  const rows0 = () => [
    { id: 1, name: '整理 0.0.3 发布说明', group: '进行中', due: '2026-12-02', type: '人工', tag: '发布' },
    { id: 2, name: '检查 Windows 125% 缩放下的账本页', group: '进行中', due: '2026-12-01', type: 'Agent', tag: '界面' },
    { id: 3, name: '把示例 Vault 的标签改成 YAML 写法', group: '未开始', due: '', type: '人工', tag: '知识库' },
    { id: 4, name: '为网关能力目录补批量预览', group: '未开始', due: '2026-12-08', type: 'Agent', tag: '网关' },
    { id: 5, name: '回复 one-mail 迁移评审意见', group: '已完成', due: '2026-11-28', type: '人工', tag: '' },
  ];
  const state = () => ({ rows: rows0(), selected: new Set(), density: 'standard', loading: false, empty: false, sw: { a: true, b: false, c: true }, ms: { src: [], st: ['on'] }, dates: {}, collapsed: {} });

  function field(label, ctl, opts) { return Kit.field(Object.assign({ label, control: ctl }, opts)); }

  function formDialog(trigger) {
    const name = h('input', { class: 'hu-input', placeholder: '例如：整理周报' });
    const f1 = field('名称', name, { required: true });
    const body = h('textarea', { class: 'hu-input', rows: 3, placeholder: '补充说明' });
    const due = h('div'); Kit.dateField(due, { kind: 'date', label: '截止日期' });
    const proj = h('select', { class: 'hu-select' }, ['Huhu', '运维', '个人'].map((x) => h('option', null, x)));
    const type = h('select', { class: 'hu-select' }, ['个人待办', 'Agent 任务'].map((x) => h('option', null, x)));
    const adv1 = h('input', { class: 'hu-input', type: 'number', value: 5 }), adv2 = h('input', { class: 'hu-input', type: 'number', value: 2 });
    Kit.dialog({
      title: '新建任务', wide: true,
      main: [f1, field('内容', body)],
      side: [field('截止日期', due), h('div', { class: 'hu-field-row' }, field('项目', proj), field('执行方式', type))],
      advanced: [field('错过宽限（分钟）', adv1), field('并发上限', adv2)], advancedTwoCol: false,
      primary: { label: '创建', onSubmit: () => { if (!name.value.trim()) { f1.setError('名称不能为空'); name.focus(); return false; } Kit.toast('已创建「' + name.value + '」（演示）'); } },
    });
  }

  function tableBlock(ctx, density) {
    const s = ctx.state;
    const groups = ['进行中', '未开始', '已完成'];
    const t = h('div', { class: 'hu-table', 'data-density': density, role: 'table', 'aria-label': density === 'compact' ? '紧凑 32px' : '标准 36px', style: { '--cols': '24px minmax(0,1fr) 96px 64px 72px 56px', '--min': '620px' } });
    t.append(h('div', { class: 'hu-thead', role: 'row' }, h('div', { class: 'hu-row-check' }, h('input', { type: 'checkbox', class: 'hu-check', 'aria-label': '全选', checked: s.selected.size === s.rows.length && s.rows.length > 0, onchange: (e) => { s.selected = e.target.checked ? new Set(s.rows.map((r) => r.id)) : new Set(); ctx.rerender(); } })), h('div', null, '名称'), h('div', null, '截止日期'), h('div', null, '类型'), h('div', null, '标签'), h('div', null)));
    if (s.loading) { for (let i = 0; i < 3; i++) t.append(h('div', { class: 'hu-row', 'aria-hidden': 'true' }, h('span'), h('span', { class: 'hu-skel', style: { height: '12px', width: (50 + i * 15) + '%' } }), h('span', { class: 'hu-skel', style: { height: '12px' } }), h('span', { class: 'hu-skel', style: { height: '12px' } }), h('span'), h('span'))); return t; }
    if (!s.rows.length) { t.append(h('div', { class: 'hu-state-row', style: { minHeight: '96px' } }, '没有任务 · 点击「撤销全部删除」或重置演示')); return t; }
    groups.forEach((g) => {
      const list = s.rows.filter((r) => r.group === g), key = density + g;
      t.append(h('div', { class: 'hu-group-row', role: 'row' }, h('button', { type: 'button', 'aria-expanded': String(!s.collapsed[key]), onclick: () => { s.collapsed[key] = !s.collapsed[key]; ctx.rerender(); } }, icon(s.collapsed[key] ? 'chevron-right' : 'chevron-down', 14), g), h('span', { class: 'hu-count' }, list.length)));
      if (!s.collapsed[key]) list.forEach((r) => t.append(h('div', { class: 'hu-row' + (s.selected.has(r.id) ? ' is-selected' : ''), role: 'row' },
        h('div', { class: 'hu-row-check' }, h('input', { type: 'checkbox', class: 'hu-check', 'aria-label': '选择 ' + r.name, checked: s.selected.has(r.id), onchange: (e) => { e.target.checked ? s.selected.add(r.id) : s.selected.delete(r.id); ctx.rerender(); } })),
        h('div', { class: 'hu-cell', title: r.name }, r.name), h('div', { class: 'hu-cell is-muted' }, r.due), h('div', { class: 'hu-cell' }, h('span', { class: 'hu-badge', 'data-tone': r.type === 'Agent' ? 'accent' : null }, r.type)), h('div', { class: 'hu-cell' }, r.tag ? h('span', { class: 'hu-tag', 'data-c': (r.id % 8) + 1 }, r.tag) : null),
        h('div', { class: 'hu-row-actions' },
          h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '编辑 ' + r.name, onclick: () => Kit.toast('编辑「' + r.name + '」（演示）') }, icon('edit', 14)),
          h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '删除 ' + r.name, onclick: () => { const i = s.rows.indexOf(r); s.rows.splice(i, 1); s.selected.delete(r.id); ctx.rerender(); Kit.toast('已删除「' + r.name + '」', { undo: () => { s.rows.splice(i, 0, r); ctx.rerender(); } }); } }, icon('trash', 14))))));
    });
    return t;
  }

  function render(root, ctx) {
    const s = ctx.state, el = (t, a, ...c) => h(t, a, ...c);
    const demoDates = [];
    function dateCard(title, kind, o) {
      const init = o && o.value ? (typeof o.value === 'string' ? o.value : o.value.start + ' → ' + o.value.end) : ''; if (s.dates[title] == null) s.dates[title] = init;
      const out = h('div', { class: 'hu-faint', style: { fontSize: 'var(--fs-meta)' } }, '值：' + (s.dates[title] || '（空）'));
      const host = h('div');
      Kit.dateField(host, Object.assign({ kind, label: title, onChange: (v, m) => { s.dates[title] = v == null ? '' : typeof v === 'string' ? v : v.start + ' → ' + v.end; out.textContent = '值：' + (s.dates[title] || '（空）') + (m && m.disambiguation ? ' · disambiguation=' + m.disambiguation : '') + (m && m.error ? ' · 错误：' + m.error : ''); } }, o || {}));
      return h('div', { class: 'hu-field' }, h('label', null, title), host, out);
    }
    const bulk = s.selected.size ? h('div', { class: 'hu-bulkbar', role: 'status' }, '已选 ' + s.selected.size + ' 项',
      h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => { const n = s.selected.size; const old = s.rows.slice(); s.rows = s.rows.filter((r) => !s.selected.has(r.id)); s.selected = new Set(); ctx.rerender(); Kit.toast('已删除 ' + n + ' 项', { undo: () => { s.rows = old; ctx.rerender(); } }); } }, '删除所选'),
      h('button', { type: 'button', class: 'hu-btn is-sm is-ghost', onclick: () => { s.selected = new Set(); ctx.rerender(); } }, '取消选择')) : null;
    const msHost = h('div');
    const cardsRow = h('div', { class: 'hu-card-grid' },
      ['标准卡片', '带操作的卡片', '带徽标的卡片'].map((t, i) => h('article', { class: 'hu-card' },
        h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, t), i === 2 ? h('span', { class: 'hu-badge', 'data-tone': 'success' }, '已启用') : null, i === 1 ? h('span', { class: 'hu-end' }, h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '更多' }, icon('more', 16))) : null),
        h('div', { class: 'hu-card-body' }, '卡片有统一内边距：标题行 + 正文 + 底部操作行。分区标题紧挨自身内容，分区之间的间距明显大于分区内部。'),
        h('div', { class: 'hu-card-foot' }, h('span', { class: 'hu-card-meta' }, '次要信息'), h('span', { class: 'hu-end' }, h('button', { type: 'button', class: 'hu-btn is-sm' }, '操作'))))));
    root.append(h('div', { class: 'hu-page' },
      h('header', { class: 'hu-page-head' }, h('div', null, h('h1', { class: 'hu-page-title' }, '原语陈列'), h('p', { class: 'hu-page-sub' }, '规格 §2：页面骨架、卡片、表单对话框、数据表、日期与时间、开关、多选筛选、提示。其余模块只使用这里的原语。')), h('div', { class: 'hu-page-actions' }, h('button', { type: 'button', class: 'hu-btn is-primary', onclick: (e) => formDialog(e.currentTarget) }, icon('plus', 14), '新建任务（表单对话框）'))),
      h('div', { class: 'hu-toolbar' }, h('div', { class: 'hu-toolbar-start' }, h('span', { class: 'hu-search' }, icon('search', 14), h('input', { class: 'hu-input', placeholder: '搜索…', 'aria-label': '搜索' })), msHost, bulk), h('div', { class: 'hu-toolbar-end' }, h('div', { class: 'hu-segmented', role: 'group', 'aria-label': '行高' }, ['standard', 'compact'].map((d) => h('button', { type: 'button', 'aria-pressed': String(s.density === d), onclick: () => { s.density = d; ctx.rerender(); } }, d === 'standard' ? '标准 36' : '紧凑 32'))))),
      h('div', { class: 'hu-page-body' },
        h('section', { class: 'hu-section' }, h('h2', { class: 'hu-section-title' }, '卡片', h('span', { class: 'hu-section-sub' }, '标题行 + 正文 + 底部操作')), cardsRow),
        h('section', { class: 'hu-section' }, h('h2', { class: 'hu-section-title' }, '数据表', h('span', { class: 'hu-section-sub' }, '分组行跨整行 · 悬停显露操作 · 勾选后工具栏原位出现批量操作 · 删除可撤销')),
          h('div', { class: 'hu-table-wrap' }, tableBlock(ctx, s.density)),
          h('div', { class: 'mod-row' }, h('div', { class: 'hu-segmented', role: 'group', 'aria-label': '表状态' }, [['', '正常'], ['load', '加载中'], ['empty', '空']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String((s.loading ? 'load' : s.rows.length ? '' : 'empty') === k), onclick: () => { s.loading = k === 'load'; if (k === 'empty') { s.rows = []; } else if (!s.rows.length) s.rows = rows0(); ctx.rerender(); } }, l))))),
        h('section', { class: 'hu-section' }, h('h2', { class: 'hu-section-title' }, '日期与时间', h('span', { class: 'hu-section-sub' }, '分段输入（可键入、方向键增减）+ 日历按钮；周一为一周首日；Esc 关闭并回到按钮')),
          h('div', { class: 'mod-grid-3' }, dateCard('日期', 'date', { value: '2026-11-30' }), dateCard('日期时间', 'datetime', { value: '2026-12-01T09:30' }), dateCard('时刻', 'time', { value: '18:00' })),
          h('div', { class: 'mod-grid-3' }, dateCard('区间（含快捷项）', 'range', { value: { start: '2026-11-01', end: '2026-11-30' }, presets: [{ label: '本月', range: () => ['2026-11-01', '2026-11-30'] }, { label: '本年', range: () => ['2026-01-01', '2026-12-31'] }, { label: '近 7 天', range: () => ['2026-11-24', '2026-11-30'] }] }),
            dateCard('带时区：夏令时重复时刻', 'datetime', { zone: 'America/New_York', value: '2026-11-01T01:30', label: '重复时刻' }), dateCard('带时区：不存在的时刻', 'datetime', { zone: 'America/New_York', value: '2026-03-08T02:30', label: '不存在时刻' }))),
        h('section', { class: 'hu-section' }, h('h2', { class: 'hu-section-title' }, '开关 · 提示 · 按钮'),
          h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-body', style: { display: 'grid', gap: '12px' } },
            h('div', { class: 'mod-row' }, [['a', '自动同步'], ['b', '后台通知'], ['c', '失败重试']].map(([k, l]) => h('label', { class: 'hu-switch-row' }, Kit.switchBtn({ label: l, checked: s.sw[k], onToggle: (v, b) => { s.sw[k] = v; b.setAttribute('aria-checked', String(v)); Kit.toast(l + (v ? '已开启' : '已关闭'), { undo: () => { s.sw[k] = !v; b.setAttribute('aria-checked', String(!v)); } }); } }), l))),
            h('div', { class: 'mod-row' }, h('button', { type: 'button', class: 'hu-btn' }, '默认'), h('button', { type: 'button', class: 'hu-btn is-primary' }, '主要'), h('button', { type: 'button', class: 'hu-btn is-ghost' }, '幽灵'), h('button', { type: 'button', class: 'hu-btn is-danger' }, '危险'), h('button', { type: 'button', class: 'hu-btn is-icon', 'aria-label': '图标按钮' }, icon('settings')), h('button', { type: 'button', class: 'hu-btn is-sm' }, '小号'),
              h('button', { type: 'button', class: 'hu-btn', onclick: (e) => Kit.menu(e.currentTarget, [{ label: '重命名', icon: 'edit' }, { label: '复制', icon: 'copy' }, { sep: true }, { label: '删除', icon: 'trash', danger: true }]) }, '菜单', icon('chevron-down', 14)),
              h('button', { type: 'button', class: 'hu-btn', onclick: () => Kit.toast('已归档 3 项', { undo: () => Kit.toast('已撤销', { duration: 1500 }) }) }, '提示（带撤销）'),
              h('button', { type: 'button', class: 'hu-btn', onclick: () => Kit.toast('保存失败：磁盘已满', { tone: 'danger' }) }, '提示（失败）'),
              h('button', { type: 'button', class: 'hu-btn', onclick: (e) => Kit.confirm({ title: '删除「周报.md」？', message: '该文件将移到系统回收站。', confirmLabel: '移到回收站', danger: true, onConfirm: () => Kit.toast('已移到回收站') }) }, '危险确认')))),
          h('div', { class: 'hu-card' }, h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, icon('inbox', 22)), h('div', { class: 'hu-empty-title' }, '空态：一句话说明 + 主按钮'), h('div', { class: 'hu-empty-text' }, '空态在内容区剩余空间内居中，不留悬空标题。'), h('button', { type: 'button', class: 'hu-btn is-primary' }, '主操作')))))));
    Kit.multiSelect(msHost, { label: '来源', options: [{ value: 'builtin', label: '内置', count: 12 }, { value: 'ssh', label: 'SSH', count: 5 }, { value: 'ext', label: '扩展', count: 3 }], value: s.ms.src, onChange: (v) => { s.ms.src = v; } });
    ctx.msHost = msHost;
  }
  App.register({
    id: 'showcase', title: '原语陈列', icon: 'grid', state, render,
    steps: [{ text: '点击页头「新建任务」：对话框两栏，常用项一屏放下，底栏固定，“高级”默认收起；名称留空提交看字段旁错误' }, { text: '切换「标准 36 / 紧凑 32」，勾选几行看工具栏原位出现批量操作；删除一行后点 toast 的「撤销」' }, { text: '日期：Tab 到“月”，键入 12 或按 ↑↓；点日历按钮，用方向键/PageUp 移动，Esc 关闭' }, { text: '夏令时重复时刻在日历弹层里选择“较早/较晚”；不存在的时刻给出错误提示' }, { text: '「来源」多选筛选：勾选后以标签显示，可单独移除' }],
    scenes: [{ label: '表：加载中', run: (c) => { c.state.loading = true; } }, { label: '表：空', run: (c) => { c.state.loading = false; c.state.rows = []; } }, { label: '表：恢复', run: (c) => { c.state.loading = false; c.state.rows = rows0(); } }],
  });
})();
