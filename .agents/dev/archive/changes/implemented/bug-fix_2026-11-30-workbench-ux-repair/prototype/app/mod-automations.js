/* 自动化（规格 §7，F2）：三区表单（做什么 / 何时 + 一句话摘要 / 高级默认收起），自定义才出现 cron；规则列表。
   同一表单也用于 Tasks 的提醒计划与 Inbox 的定时（工具栏“从模板新建”）。 */
(function () {
  const { h, icon, fill } = Kit;
  const ACTIONS = { note: ['创建笔记', 'file-text'], agent: ['运行 Agent 任务', 'sparkle'], remind: ['发送提醒', 'bell'], webhook: ['调用 Webhook', 'link'] };
  const FREQ = [['minutes', '每 N 分钟'], ['daily', '每天'], ['weekly', '每周几'], ['custom', '自定义 cron']];
  const WD = ['一', '二', '三', '四', '五', '六', '日'];
  const seed = () => ({ nextId: 10, rules: [
    { id: 1, name: '每日回顾', action: 'note', freq: 'daily', time: '09:00', n: 30, days: [0, 1, 2, 3, 4], cron: '', tz: 'Asia/Taipei', grace: 10, conc: 1, w1: '', w2: '', on: true, last: '今天 09:00 · 成功', d: { folder: '日记', title: '{{date}} 回顾', body: '昨天完成了什么？' } },
    { id: 2, name: '周五发布检查', action: 'agent', freq: 'weekly', time: '13:30', n: 30, days: [4], cron: '', tz: 'Asia/Taipei', grace: 5, conc: 1, w1: '09:00', w2: '18:00', on: true, last: '11/27 13:30 · 成功', d: { ws: 'huhu-main', cli: 'Claude Code', model: 'Sonnet 5.5', prompt: '检查三个平台安装包是否齐全，输出缺失项。' } },
    { id: 3, name: '喝水提醒', action: 'remind', freq: 'minutes', time: '09:00', n: 90, days: [], cron: '', tz: 'Asia/Taipei', grace: 5, conc: 1, w1: '', w2: '', on: false, last: '—', d: { text: '起来喝杯水', channel: '系统通知' } },
    { id: 4, name: '周报推送', action: 'webhook', freq: 'custom', time: '09:00', n: 30, days: [], cron: '0 18 * * 5', tz: 'Asia/Taipei', grace: 5, conc: 1, w1: '', w2: '', on: true, last: '11/27 18:00 · 失败（HTTP 502）', d: { url: 'https://hooks.example.com/weekly', method: 'POST', body: '{"text":"周报"}' } },
  ] });
  const cronOk = (c) => /^\s*(\S+\s+){4}\S+\s*$/.test(c || '');
  function cronText(c) {
    const p = c.trim().split(/\s+/); if (p.length !== 5) return '';
    const [m, hh, dom, mon, dow] = p, t = /^\d+$/.test(m) && /^\d+$/.test(hh) ? Kit.pad(hh) + ':' + Kit.pad(m) : null;
    if (/^\*\/\d+$/.test(m) && hh === '*' && dom === '*' && mon === '*' && dow === '*') return '每 ' + m.slice(2) + ' 分钟';
    if (t && dom === '*' && mon === '*') { if (dow === '*') return '每天 ' + t; if (dow === '1-5') return '每个工作日 ' + t; if (/^[0-6](,[0-6])*$/.test(dow)) return '每周' + dow.split(',').map((d) => '日一二三四五六'[+d]).join('、') + ' ' + t; }
    return 'cron：' + c.trim();
  }
  function summary(r) {
    const z = '（' + r.tz + '）';
    if (r.freq === 'minutes') return '每 ' + (r.n || '?') + ' 分钟' + z;
    if (r.freq === 'daily') return '每天 ' + (r.time || '--:--') + z;
    if (r.freq === 'weekly') return r.days.length ? '每周' + r.days.slice().sort().map((d) => WD[d]).join('、') + ' ' + (r.time || '--:--') + z : '请选择星期' + z;
    return (cronOk(r.cron) ? cronText(r.cron) : '请输入 5 段 cron 表达式') + z;
  }

  function dialog(ctx, rule, preset) {
    const s = ctx.state, edit = !!rule;
    const r = rule ? JSON.parse(JSON.stringify(rule)) : { id: 0, name: '', action: (preset && preset.action) || 'note', freq: 'daily', time: '09:00', n: 30, days: [0, 1, 2, 3, 4], cron: '', tz: 'Asia/Taipei', grace: 5, conc: 1, w1: '', w2: '', on: true, last: '—', d: {} };
    if (preset && !edit) r.name = preset.name;
    const name = h('input', { class: 'hu-input', value: r.name, placeholder: '例如：每日回顾' }), fName = Kit.field({ label: '规则名称', control: name, required: true });
    const action = h('select', { class: 'hu-select', 'aria-label': '动作类型' }, Object.entries(ACTIONS).map(([k, v]) => h('option', { value: k, selected: k === r.action }, v[0])));
    const dyn = h('div', { style: { display: 'grid', gap: 'var(--space-3)' } }); let get = () => ({}), errs = () => true;
    const sel = (opts, v) => h('select', { class: 'hu-select' }, opts.map((o) => h('option', { selected: o === v }, o)));
    function drawAction() {
      const d = r.d, k = action.value;
      if (k === 'note') { const f = sel(['日记', '收件箱', '项目'], d.folder), t = h('input', { class: 'hu-input', value: d.title || '{{date}} 记录' }), b = h('textarea', { class: 'hu-input', rows: 3 }, d.body || ''); fill(dyn, Kit.field({ label: '目标文件夹', control: f }), Kit.field({ label: '标题模板', control: t, hint: '可用 {{date}}、{{time}}' }), Kit.field({ label: '正文模板', control: b })); get = () => ({ folder: f.value, title: t.value, body: b.value }); errs = () => true; }
      else if (k === 'agent') { const w = sel(['huhu-main', 'ops-playbook', 'scratch'], d.ws), c = sel(['Claude Code', 'Codex', 'Pi'], d.cli), m = sel(['Sonnet 5.5', 'GPT-5.5', 'Opus 5.5'], d.model), p = h('textarea', { class: 'hu-input', rows: 3, placeholder: '要 Agent 做什么？' }, d.prompt || ''), fp = Kit.field({ label: '任务提示', control: p, required: true }); fill(dyn, Kit.field({ label: '工作区', control: w }), h('div', { class: 'hu-field-row' }, Kit.field({ label: 'CLI', control: c }), Kit.field({ label: '模型', control: m })), fp); get = () => ({ ws: w.value, cli: c.value, model: m.value, prompt: p.value }); errs = () => { fp.setError(p.value.trim() ? '' : '请填写任务提示'); return !!p.value.trim(); }; }
      else if (k === 'remind') { const t = h('input', { class: 'hu-input', value: d.text || '', placeholder: '提醒内容' }), ft = Kit.field({ label: '提醒内容', control: t, required: true }), c = sel(['应用内', '系统通知'], d.channel); fill(dyn, ft, Kit.field({ label: '通知渠道', control: c })); get = () => ({ text: t.value, channel: c.value }); errs = () => { ft.setError(t.value.trim() ? '' : '请填写提醒内容'); return !!t.value.trim(); }; }
      else { const u = h('input', { class: 'hu-input', value: d.url || '', placeholder: 'https://…' }), fu = Kit.field({ label: 'URL', control: u, required: true }), m = sel(['POST', 'GET', 'PUT'], d.method), b = h('textarea', { class: 'hu-input', rows: 3, class2: 1 }, d.body || ''); b.className = 'hu-input hu-mono'; fill(dyn, fu, Kit.field({ label: '方法', control: m }), Kit.field({ label: '请求体', control: b })); get = () => ({ url: u.value, method: m.value, body: b.value }); errs = () => { const ok = /^https:\/\/[^\s/]+\S*$/.test(u.value.trim()); fu.setError(ok ? '' : '请填写以 https:// 开头的地址'); return ok; }; }
    }
    action.addEventListener('change', () => { r.d = {}; drawAction(); }); drawAction();

    /* 何时 */
    const freq = h('select', { class: 'hu-select', 'aria-label': '频率' }, FREQ.map(([k, l]) => h('option', { value: k, selected: k === r.freq }, l)));
    const nIn = h('input', { class: 'hu-input', type: 'number', min: 1, max: 1440, value: r.n, 'aria-label': '间隔分钟数' }), fN = Kit.field({ label: '间隔（分钟）', control: nIn });
    const tHost = h('div'); const tf = Kit.dateField(tHost, { kind: 'time', label: '时刻', value: r.time || null, onChange: (v) => { r.time = v || ''; upd(); } }), fT = Kit.field({ label: '时刻', control: tHost });
    const dayRow = h('div', { class: 'hu-segmented', role: 'group', 'aria-label': '星期', style: { flexWrap: 'wrap' } }, WD.map((w, i) => h('button', { type: 'button', 'aria-pressed': String(r.days.includes(i)), 'aria-label': '周' + w, onclick: (e) => { r.days = r.days.includes(i) ? r.days.filter((x) => x !== i) : [...r.days, i]; e.currentTarget.setAttribute('aria-pressed', String(r.days.includes(i))); upd(); } }, w)));
    const fD = Kit.field({ label: '星期', control: dayRow });
    const cron = h('input', { class: 'hu-input hu-mono', value: r.cron, placeholder: '分 时 日 月 周，例如 0 9 * * 1-5', 'aria-label': 'cron 表达式' }), fC = Kit.field({ label: 'cron 表达式', control: cron, hint: '5 段：分 时 日 月 周' });
    const sumEl = h('span', { class: 'hu-grow', 'aria-live': 'polite' }), tzSel = h('select', { class: 'hu-select', 'aria-label': '时区', hidden: true }, ['Asia/Taipei', 'Asia/Shanghai', 'UTC', 'America/New_York'].map((z) => h('option', { selected: z === r.tz }, z)));
    const sumBox = h('div', { class: 'hu-summary' }, icon('clock', 14), sumEl, h('button', { type: 'button', class: 'hu-btn is-sm is-ghost', onclick: () => { tzSel.hidden = !tzSel.hidden; if (!tzSel.hidden) tzSel.focus(); } }, '修改时区'));
    function upd() { r.freq = freq.value; r.n = +nIn.value; r.cron = cron.value; r.tz = tzSel.value; fN.hidden = r.freq !== 'minutes'; fT.hidden = !(r.freq === 'daily' || r.freq === 'weekly'); fD.hidden = r.freq !== 'weekly'; fC.hidden = r.freq !== 'custom'; sumEl.textContent = summary(r); }
    [freq, nIn, cron, tzSel].forEach((e) => e.addEventListener('input', upd)); tzSel.addEventListener('change', () => { upd(); tzSel.hidden = true; }); upd();
    const wFrom = h('div'), wTo = h('div'); const w1 = Kit.dateField(wFrom, { kind: 'time', label: '派遣窗口开始', value: r.w1 || null, inline: true }), w2 = Kit.dateField(wTo, { kind: 'time', label: '派遣窗口结束', value: r.w2 || null, inline: true });
    const grace = h('input', { class: 'hu-input', type: 'number', min: 0, value: r.grace }), conc = h('input', { class: 'hu-input', type: 'number', min: 1, value: r.conc });
    Kit.dialog({ title: edit ? '编辑自动化' : '新建自动化', wide: true,
      main: [h('h2', { class: 'hu-section-title' }, '做什么'), fName, Kit.field({ label: '动作类型', control: action }), dyn],
      side: [h('h2', { class: 'hu-section-title' }, '何时'), Kit.field({ label: '频率', control: freq }), fN, fT, fD, fC, tzSel, sumBox],
      advanced: [Kit.field({ label: '错过后的宽限（分钟）', control: grace, hint: '超过宽限的触发会被跳过' }), Kit.field({ label: '并发上限', control: conc }), h('div', { class: 'hu-field' }, h('div', { class: 'hu-label' }, '派遣窗口（可选）'), h('div', { class: 'mod-row' }, wFrom, '—', wTo))], advancedTwoCol: true, advancedLabel: '高级（错过宽限、并发、派遣窗口）',
      primary: { label: edit ? '保存' : '创建规则', onSubmit: () => {
        let ok = true; fName.setError(''); fN.setError(''); fD.setError(''); fC.setError('');
        if (!name.value.trim()) { fName.setError('请填写规则名称'); ok = false; }
        if (!errs()) ok = false;
        if (r.freq === 'minutes' && !(r.n >= 1)) { fN.setError('间隔至少 1 分钟'); ok = false; }
        if (r.freq === 'weekly' && !r.days.length) { fD.setError('至少选择一天'); ok = false; }
        if (r.freq === 'custom' && !cronOk(r.cron)) { fC.setError('cron 需要 5 段：分 时 日 月 周'); ok = false; }
        if ((r.freq === 'daily' || r.freq === 'weekly') && !r.time) { fT.setError('请填写时刻'); ok = false; }
        if (!ok) return false;
        const v = Object.assign(r, { name: name.value.trim(), action: action.value, d: get(), grace: +grace.value, conc: +conc.value, w1: w1.value || '', w2: w2.value || '' });
        if (edit) Object.assign(rule, v); else { v.id = s.nextId++; s.rules.unshift(v); }
        ctx.rerender(); Kit.toast((edit ? '已保存「' : '已创建「') + v.name + '」· ' + summary(v));
      } } });
  }

  function render(root, ctx) {
    const s = ctx.state, redo = ctx.rerender;
    const t = h('div', { class: 'hu-table', 'data-density': 'standard', role: 'table', 'aria-label': '自动化规则', style: { '--cols': 'minmax(0,1.1fr) minmax(0,1.3fr) 140px minmax(0,1fr) 44px 88px', '--min': '820px' } });
    t.append(h('div', { class: 'hu-thead' }, h('div', null, '规则'), h('div', null, '何时'), h('div', null, '动作'), h('div', null, '上次运行'), h('div', null, '启用'), h('div')));
    s.rules.forEach((r) => t.append(h('div', { class: 'hu-row' + (r.on ? '' : ' is-off'), role: 'row' },
      h('div', { class: 'hu-cell' }, h('button', { type: 'button', class: 'tk-title', onclick: () => dialog(ctx, r) }, r.name)), h('div', { class: 'hu-cell is-muted', title: summary(r) }, summary(r)),
      h('div', { class: 'hu-cell' }, h('span', { class: 'hu-badge' }, icon(ACTIONS[r.action][1], 12), ACTIONS[r.action][0])), h('div', { class: 'hu-cell ' + (r.last.includes('失败') ? '' : 'is-muted'), style: r.last.includes('失败') ? { color: 'var(--danger-text)' } : null, title: r.last }, r.last),
      Kit.switchBtn({ label: (r.on ? '停用 ' : '启用 ') + r.name, checked: r.on, onToggle: (v) => { r.on = v; redo(); Kit.toast(r.name + (v ? ' 已启用' : ' 已停用')); } }),
      h('div', { class: 'hu-row-actions' }, h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '立即运行 ' + r.name, title: '立即运行', onclick: () => { r.last = '刚刚 · 成功（手动）'; redo(); Kit.toast('已触发「' + r.name + '」'); } }, icon('play', 13)), h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '删除 ' + r.name, onclick: () => Kit.confirm({ title: '删除自动化「' + r.name + '」？', danger: true, confirmLabel: '删除', message: '规则及其运行历史会被删除。', onConfirm: () => { s.rules = s.rules.filter((x) => x !== r); redo(); Kit.toast('已删除「' + r.name + '」'); } }) }, icon('trash', 13))))));
    const body = s.rules.length ? h('div', { class: 'hu-page-body' }, h('div', { class: 'hu-table-wrap' }, t)) : h('div', { class: 'hu-page-body is-center' }, h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, icon('bolt', 22)), h('div', { class: 'hu-empty-title' }, '还没有自动化'), h('div', { class: 'hu-empty-text' }, '让 Huhu 定时创建笔记、提醒你，或派 Agent 去做事。'), h('button', { type: 'button', class: 'hu-btn is-primary', onclick: () => dialog(ctx) }, icon('plus', 14), '新建自动化')));
    fill(root, h('div', { class: 'hu-page' },
      h('header', { class: 'hu-page-head' }, h('div', null, h('h1', { class: 'hu-page-title' }, '自动化'), h('p', { class: 'hu-page-sub' }, s.rules.length + ' 条规则 · ' + s.rules.filter((r) => r.on).length + ' 条已启用')), h('div', { class: 'hu-page-actions' },
        h('button', { type: 'button', class: 'hu-btn', 'aria-haspopup': 'menu', onclick: (e) => Kit.menu(e.currentTarget, [{ head: '同一表单，预设不同动作' }, { label: '任务提醒计划', icon: 'check-square', onSelect: () => dialog(ctx, null, { action: 'remind', name: '任务提醒' }) }, { label: '收件箱定时整理', icon: 'inbox', onSelect: () => dialog(ctx, null, { action: 'note', name: '收件箱整理' }) }], { align: 'end' }) }, '从模板新建', icon('chevron-down', 14)),
        h('button', { type: 'button', class: 'hu-btn is-primary', onclick: () => dialog(ctx) }, icon('plus', 14), '新建自动化'))),
      body));
  }
  App.register({
    id: 'automations', title: '自动化', icon: 'bolt', state: seed, render,
    steps: [
      { text: '点“新建自动化”：对话框一屏两栏——左“做什么”，右“何时”，没有 cron 原文和 20 多个字段堆成一列（F2）', run: (c) => dialog(c) },
      { text: '把频率改成“每周几”选星期，再改成“自定义 cron”：只有这时才出现 cron 输入；下方始终有一句话摘要，如“每天 09:00（Asia/Taipei）”' },
      { text: '“高级”默认收起：错过宽限、并发上限、派遣窗口；点“修改时区”在摘要旁就地改' },
      { text: '列表里点启用开关立即生效；“从模板新建”演示 Tasks 提醒计划、Inbox 定时用的是同一表单' },
    ],
    scenes: [{ label: '默认规则', run: (c) => { Object.assign(c.state, seed()); } }, { label: '空列表', run: (c) => { c.state.rules = []; } }],
  });
})();
