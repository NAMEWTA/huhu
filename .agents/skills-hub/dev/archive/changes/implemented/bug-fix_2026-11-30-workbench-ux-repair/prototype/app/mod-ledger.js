/* 账本（规格 §5，决定 C-3）：左侧 9 个入口保留，页面按 HomiBook 的结构重排。每页 = 页头（账本切换 + 主操作）→ 工具栏 → 内容区。 */
(function () {
  const { h, icon, fill } = Kit;
  const NAV = [['overview', '总览', 'home'], ['records', '流水', 'list'], ['accounts', '账户', 'wallet'], ['budgets', '预算', 'target'], ['recurring', '固定收支与贷款', 'repeat'], ['calendar', '日历', 'calendar'], ['reports', '报表', 'bar-chart'], ['settings', '账本设置', 'settings'], ['import', '导入与恢复', 'download']];
  const CATS = { 支出: ['餐饮', '交通', '住房', '购物', '娱乐', '医疗', '其他'], 收入: ['工资', '奖金', '理财', '其他'] };
  const COLORS = ['var(--tag-5)', 'var(--tag-1)', 'var(--tag-3)', 'var(--tag-2)', 'var(--tag-4)', 'var(--tag-7)', 'var(--tag-8)'];
  const fmt = (n) => (n < 0 ? '−' : '') + '¥' + Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const TODAY = '2026-11-30';
  const mkRecords = () => [
    ['2026-11-30T08:20', '支出', 18, 'a3', '餐饮', '早餐铺', '豆浆油条', []], ['2026-11-29T19:10', '支出', 236.5, 'a4', '购物', '京东', '机械键盘配件', ['数码']], ['2026-11-28T12:30', '支出', 42, 'a3', '餐饮', '楼下面馆', '午餐', []],
    ['2026-11-27T09:00', '收入', 15800, 'a2', '工资', '公司', '11 月工资', []], ['2026-11-26T21:00', '支出', 68, 'a3', '娱乐', '视频会员', '', ['订阅']], ['2026-11-25T08:40', '支出', 6, 'a1', '交通', '地铁', '', []],
    ['2026-11-24T18:30', '支出', 156, 'a4', '餐饮', '海底捞', '同事聚餐', ['聚餐']], ['2026-11-22T10:00', '转账', 2000, 'a2', '', '', '储蓄卡转入支付宝', [], 'a3'], ['2026-11-20T10:00', '支出', 3200, 'a2', '住房', '房东', '11 月房租', [], null, true],
    ['2026-11-18T14:00', '支出', 89, 'a3', '医疗', '药店', '', []], ['2026-11-15T09:00', '收入', 800, 'a3', '奖金', '公司', '项目奖金', []], ['2026-11-12T16:00', '支出', 320, 'a2', '购物', '网购', '冬季外套', []], ['2026-11-08T08:10', '支出', 45, 'a1', '交通', '打车', '', []],
    ['2026-10-27T09:00', '收入', 15800, 'a2', '工资', '公司', '10 月工资', []], ['2026-10-20T10:00', '支出', 3200, 'a2', '住房', '房东', '10 月房租', [], null, true], ['2026-10-15T20:00', '支出', 560, 'a4', '购物', '', '', []], ['2026-10-10T12:00', '支出', 310, 'a3', '餐饮', '', '', []],
    ['2026-09-27T09:00', '收入', 15800, 'a2', '工资', '公司', '', []], ['2026-09-18T20:00', '支出', 880, 'a4', '购物', '', '', []], ['2026-09-05T10:00', '支出', 3200, 'a2', '住房', '房东', '', [], null, true], ['2026-08-27T09:00', '收入', 15800, 'a2', '工资', '公司', '', []], ['2026-08-12T19:00', '支出', 640, 'a3', '餐饮', '', '', []],
    ['2026-07-27T09:00', '收入', 15800, 'a2', '工资', '公司', '', []], ['2026-07-14T10:00', '支出', 1200, 'a4', '娱乐', '', '旅行', []],
  ].map((r, i) => ({ id: i + 1, date: r[0], type: r[1], amount: r[2], account: r[3], category: r[4], party: r[5], note: r[6], tags: r[7], to: r[8] || '', settled: !!r[9] }));
  const seed = () => ({
    ledgers: [{ id: 'l1', name: '家庭账本', currency: 'CNY', tz: 'Asia/Taipei' }], cur: 'l1', page: 'overview', nextId: 100,
    accounts: [{ id: 'a1', name: '现金钱包', type: '现金', opening: 800 }, { id: 'a2', name: '招商银行储蓄卡', type: '银行卡', opening: 18000 }, { id: 'a3', name: '支付宝余额', type: '电子钱包', opening: 2400 }, { id: 'a4', name: '工行信用卡', type: '信用卡', opening: 0 }],
    records: mkRecords(), budgets: [{ id: 1, category: '餐饮', amount: 1200 }, { id: 2, category: '购物', amount: 1000 }, { id: 3, category: '交通', amount: 300 }],
    recurring: [{ id: 1, name: '房租', type: '支出', amount: 3200, freq: '每月', next: '2026-12-20', on: true }, { id: 2, name: '工资', type: '收入', amount: 15800, freq: '每月', next: '2026-12-27', on: true }, { id: 3, name: '视频会员', type: '支出', amount: 68, freq: '每月', next: '2026-12-26', on: false }],
    loans: [{ id: 1, name: '公积金贷款', principal: 428000, monthly: 2860, next: '2026-12-05' }], recTab: 'fixed',
    f: { q: '', range: { start: '2026-11-01', end: '2026-11-30' }, types: [], accts: [], settled: false, cur: 'CNY' }, calMonth: '2026-11', calDay: TODAY, sel: new Set(),
  });
  const month = (r) => r.date.slice(0, 7);
  const accName = (s, id) => (s.accounts.find((a) => a.id === id) || { name: '（已删除账户）' }).name;

  /* ---------- SVG 图表 ---------- */
  function donut(items) {
    const total = items.reduce((a, b) => a + b.v, 0); let acc = 0; const R = 56, C = 2 * Math.PI * R;
    const arcs = items.map((it, i) => { const len = (it.v / total) * C, el = '<circle r="' + R + '" cx="70" cy="70" fill="none" stroke="' + COLORS[i % COLORS.length] + '" stroke-width="18" stroke-dasharray="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-acc) + '" transform="rotate(-90 70 70)"/>'; acc += len; return el; }).join('');
    return h('div', { class: 'lg-donut' }, h('div', { html: '<svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label="支出分类占比">' + arcs + '<text x="70" y="66" text-anchor="middle" fill="var(--muted)" font-size="11">支出合计</text><text x="70" y="84" text-anchor="middle" fill="var(--text)" font-size="14" font-weight="600">' + fmt(total).replace('.00', '') + '</text></svg>' }),
      h('ul', { class: 'lg-legend' }, items.map((it, i) => h('li', null, h('span', { class: 'lg-dot', style: { background: COLORS[i % COLORS.length] } }), h('span', { class: 'hu-ellip' }, it.k), h('span', { class: 'hu-num' }, Math.round(it.v / total * 100) + '%')))));
  }
  function bars(rows, w, hgt) {
    const max = Math.max(1, ...rows.flatMap((r) => [r.a, r.b])), bw = Math.min(14, (w / rows.length - 18) / 2); let g = '';
    rows.forEach((r, i) => { const x = 28 + i * ((w - 40) / rows.length), ha = r.a / max * (hgt - 40), hb = r.b / max * (hgt - 40);
      g += '<rect x="' + x + '" y="' + (hgt - 20 - ha) + '" width="' + bw + '" height="' + ha + '" rx="2" fill="var(--tag-3)"/><rect x="' + (x + bw + 3) + '" y="' + (hgt - 20 - hb) + '" width="' + bw + '" height="' + hb + '" rx="2" fill="var(--tag-2)"/><text x="' + (x + bw) + '" y="' + (hgt - 5) + '" text-anchor="middle" font-size="10" fill="var(--muted)">' + r.k + '</text>'; });
    return h('div', { html: '<svg viewBox="0 0 ' + w + ' ' + hgt + '" width="100%" height="' + hgt + '" role="img" aria-label="近六个月收支"><line x1="24" x2="' + w + '" y1="' + (hgt - 20) + '" y2="' + (hgt - 20) + '" stroke="var(--line)"/>' + g + '</svg>' });
  }
  function line(points, w, hgt) {
    const min = Math.min(...points.map((p) => p.v)), max = Math.max(...points.map((p) => p.v)), rng = max - min || 1, step = (w - 40) / Math.max(1, points.length - 1);
    const pts = points.map((p, i) => [28 + i * step, 12 + (1 - (p.v - min) / rng) * (hgt - 44)]);
    return h('div', { html: '<svg viewBox="0 0 ' + w + ' ' + hgt + '" width="100%" height="' + hgt + '" role="img" aria-label="资产净值趋势"><polyline fill="none" stroke="var(--accent-strong)" stroke-width="2" points="' + pts.map((p) => p.join(',')).join(' ') + '"/>' + pts.map((p, i) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3" fill="var(--accent-strong)"/><text x="' + p[0] + '" y="' + (hgt - 5) + '" text-anchor="middle" font-size="10" fill="var(--muted)">' + points[i].k + '</text>').join('') + '</svg>' });
  }

  function render(root, ctx) {
    const s = ctx.state, redo = ctx.rerender, led = s.ledgers.find((l) => l.id === s.cur);
    const vis = (r) => s.f.settled || !r.settled;
    const inRange = (r) => !s.f.range || (r.date.slice(0, 10) >= s.f.range.start && r.date.slice(0, 10) <= s.f.range.end);
    const bal = (a) => s.records.reduce((n, r) => n + (r.account === a.id ? (r.type === '收入' ? r.amount : -r.amount) : 0) + (r.type === '转账' && r.to === a.id ? r.amount : 0), a.opening);
    const sum = (list, t) => list.filter((r) => r.type === t).reduce((n, r) => n + r.amount, 0);

    /* ---------- 通用部件 ---------- */
    const emptyCard = (title, msg, action) => h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, title)), h('div', { class: 'hu-card-body' }, h('div', { class: 'hu-empty', style: { minHeight: '150px', padding: '16px' } }, h('div', { class: 'hu-empty-text' }, msg), action)));
    const stat = (label, value, tone) => h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-body', style: { padding: 'var(--space-3) var(--space-4)' } }, h('div', { class: 'hu-stat' }, h('span', { class: 'hu-stat-label' }, label), h('span', { class: 'hu-stat-value', style: tone ? { color: 'var(--' + tone + ')' } : null }, value))));
    function newLedger() {
      const name = h('input', { class: 'hu-input', placeholder: '例如：家庭账本' }), cur = h('select', { class: 'hu-select' }, ['CNY 人民币', 'USD 美元', 'TWD 新台币'].map((x) => h('option', null, x))), tz = h('select', { class: 'hu-select' }, ['Asia/Taipei', 'Asia/Shanghai', 'UTC'].map((x) => h('option', null, x)));
      const f = Kit.field({ label: '账本名称', control: name, required: true });
      Kit.dialog({ title: '新建账本', main: [f, h('div', { class: 'hu-field-row' }, Kit.field({ label: '币种', control: cur }), Kit.field({ label: '业务时区', control: tz }))], primary: { label: '创建账本', onSubmit: () => {
        if (!name.value.trim()) { f.setError('请填写账本名称'); name.focus(); return false; }
        const l = { id: 'l' + s.nextId++, name: name.value.trim(), currency: cur.value.slice(0, 3), tz: tz.value }; s.ledgers.push(l); s.cur = l.id; s.accounts = []; s.records = []; s.budgets = []; s.recurring = []; s.loans = []; s.page = 'overview'; redo(); Kit.toast('账本「' + l.name + '」已创建');
      } } });
    }
    function recordDialog(rec) {
      const edit = !!rec, r = rec || { type: '支出', amount: '', account: (s.accounts[0] || {}).id, to: (s.accounts[1] || {}).id, date: TODAY + 'T12:00', category: '餐饮', party: '', note: '', tags: [], settled: false };
      if (!s.accounts.length) { Kit.toast('请先在“账户”里添加账户', { tone: 'danger' }); return; }
      let type = r.type;
      const seg = h('div', { class: 'hu-segmented', role: 'group', 'aria-label': '类型' }, ['支出', '收入', '转账'].map((t) => h('button', { type: 'button', 'aria-pressed': String(type === t), onclick: () => { type = t; seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === t))); sync(); } }, t)));
      const amount = h('input', { class: 'hu-input', inputmode: 'decimal', placeholder: '0.00', value: r.amount, style: { fontSize: '18px', fontWeight: 600, height: '40px' }, 'aria-label': '金额' });
      const fAmt = Kit.field({ label: '金额', control: amount, required: true });
      const cat = h('select', { class: 'hu-select' }), fCat = Kit.field({ label: '分类', control: cat });
      const note = h('textarea', { class: 'hu-input', rows: 2, placeholder: '备注（可选）' }, r.note);
      const acc = h('select', { class: 'hu-select' }, s.accounts.map((a) => h('option', { value: a.id, selected: a.id === r.account }, a.name))), to = h('select', { class: 'hu-select' }, s.accounts.map((a) => h('option', { value: a.id, selected: a.id === r.to }, a.name)));
      const fAcc = Kit.field({ label: '账户', control: acc }), fTo = Kit.field({ label: '转入账户', control: to });
      const dHost = h('div'); const d = Kit.dateField(dHost, { kind: 'datetime', label: '日期', zone: led.tz, value: r.date });
      const party = h('input', { class: 'hu-input', value: r.party, placeholder: '商家或对方' }), tags = h('input', { class: 'hu-input', value: r.tags.join('，'), placeholder: '逗号分隔' });
      const owner = h('select', { class: 'hu-select' }, ['我', '家人'].map((x) => h('option', null, x)));
      const settled = Kit.switchBtn({ label: '已平账', checked: r.settled, onToggle: (v, b) => b.setAttribute('aria-checked', String(v)) });
      function sync() { cat.innerHTML = ''; (CATS[type] || []).forEach((c) => cat.append(h('option', { selected: c === r.category }, c))); fCat.hidden = type === '转账'; fTo.hidden = type !== '转账'; fAcc.querySelector('label').textContent = type === '转账' ? '转出账户' : '账户'; }
      sync(); amount.addEventListener('input', () => fAmt.setError(''));
      Kit.dialog({ title: edit ? '编辑流水' : '记一笔', wide: true,
        main: [seg, fAmt, fCat, Kit.field({ label: '备注', control: note })],
        side: [fAcc, fTo, Kit.field({ label: '日期', control: dHost }), Kit.field({ label: '交易方', control: party }), Kit.field({ label: '标签', control: tags })],
        advanced: [Kit.field({ label: '归属人', control: owner }), h('div', { class: 'hu-field' }, h('div', { class: 'hu-label' }, '已平账'), h('label', { class: 'hu-switch-row' }, settled, '已平账的流水默认不计入统计')), h('div', { class: 'hu-field' }, h('div', { class: 'hu-label' }, '附件'), h('button', { type: 'button', class: 'hu-btn', onclick: () => Kit.toast('原型不读取真实文件') }, icon('paperclip', 14), '添加附件'))], advancedTwoCol: true,
        primary: { label: edit ? '保存' : '保存流水', onSubmit: () => {
          const v = parseFloat(String(amount.value).replace(/,/g, ''));
          if (!(v > 0)) { fAmt.setError(amount.value ? '金额要大于 0' : '请填写金额'); amount.focus(); return false; }
          if (type === '转账' && acc.value === to.value) { fTo.setError('转入账户不能与转出账户相同'); return false; }
          if (!d.value) { Kit.toast('请填写完整日期', { tone: 'danger' }); return false; }
          const nv = { type, amount: Math.round(v * 100) / 100, account: acc.value, to: type === '转账' ? to.value : '', date: d.value, category: type === '转账' ? '' : cat.value, party: party.value, note: note.value, tags: tags.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean), settled: settled.getAttribute('aria-checked') === 'true' };
          if (edit) Object.assign(rec, nv); else { s.records.unshift(Object.assign({ id: s.nextId++ }, nv)); s.records.sort((a, b) => b.date.localeCompare(a.date)); }
          redo(); Kit.toast((edit ? '已保存：' : '已记一笔：') + (nv.category || '转账') + ' ' + fmt(nv.amount), edit ? {} : { undo: () => { s.records = s.records.filter((x) => x.date !== nv.date || x.amount !== nv.amount); redo(); } });
        } } });
    }
    function delRecords(list) { const old = s.records.slice(); s.records = s.records.filter((r) => !list.includes(r)); s.sel = new Set(); redo(); Kit.toast('已删除 ' + list.length + ' 条流水', { undo: () => { s.records = old; redo(); } }); }

    /* ---------- 各页 ---------- */
    const dateRange = (host, onChange) => Kit.dateField(host, { kind: 'range', label: '日期范围', value: s.f.range, presets: [{ label: '本月', range: () => ['2026-11-01', '2026-11-30'] }, { label: '本年', range: () => ['2026-01-01', '2026-12-31'] }, { label: '近 30 天', range: () => ['2026-11-01', '2026-11-30'] }], onChange: (v) => { s.f.range = v; onChange(); } });
    const settledSwitch = () => h('label', { class: 'hu-switch-row' }, Kit.switchBtn({ label: '包含已平账流水', checked: s.f.settled, onToggle: (v) => { s.f.settled = v; redo(); } }), '包含已平账流水');

    function pageOverview() {
      const rs = s.records.filter((r) => vis(r)), nov = rs.filter((r) => month(r) === '2026-11'), exp = nov.filter((r) => r.type === '支出');
      const cats = {}; exp.forEach((r) => { cats[r.category] = (cats[r.category] || 0) + r.amount; });
      const catItems = Object.entries(cats).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v);
      const months = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map((m) => ({ k: m.slice(5) + '月', a: sum(rs.filter((r) => month(r) === m), '收入'), b: sum(rs.filter((r) => month(r) === m), '支出') }));
      const total = s.accounts.reduce((n, a) => n + bal(a), 0);
      const noRec = !rs.length;
      const add = h('button', { type: 'button', class: 'hu-btn is-primary is-sm', onclick: () => recordDialog() }, icon('plus', 14), '记一笔');
      return [h('div', { class: 'mod-grid-4' }, stat('总资产', fmt(total)), stat('本月收入', fmt(sum(nov, '收入')), 'success-text'), stat('本月支出', fmt(sum(nov, '支出')), 'danger-text'), stat('本月净收入', fmt(sum(nov, '收入') - sum(nov, '支出')))),
        h('div', { class: 'mod-grid-2', style: { marginTop: 'var(--space-4)' } },
          noRec ? emptyCard('支出分类', '还没有流水，记一笔后这里会出现分类占比。', add) : h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, '本月支出分类')), h('div', { class: 'hu-card-body' }, catItems.length ? donut(catItems) : h('div', { class: 'hu-empty-text hu-empty' }, '本月还没有支出'))),
          noRec ? emptyCard('近六个月收支', '还没有流水，记一笔后这里会出现趋势。', null) : h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, '近六个月收支'), h('span', { class: 'hu-end hu-card-meta' }, h('span', { class: 'lg-dot', style: { background: 'var(--tag-3)' } }), '收入 ', h('span', { class: 'lg-dot', style: { background: 'var(--tag-2)' } }), '支出')), h('div', { class: 'hu-card-body' }, bars(months, 460, 190)))),
        h('div', { class: 'mod-grid-2', style: { marginTop: 'var(--space-4)' } },
          h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, '账户余额'), h('span', { class: 'hu-end' }, h('button', { type: 'button', class: 'hu-btn is-ghost is-sm', onclick: () => { s.page = 'accounts'; redo(); } }, '全部账户'))), h('div', { class: 'hu-card-body' }, s.accounts.length ? h('ul', { class: 'lg-list' }, s.accounts.map((a) => h('li', null, icon(a.type === '现金' ? 'wallet' : 'package', 15), h('span', { class: 'hu-ellip' }, a.name), h('span', { class: 'hu-badge' }, a.type), h('span', { class: 'hu-num lg-amt' }, fmt(bal(a)))))) : h('div', { class: 'hu-empty-text hu-empty', style: { minHeight: '80px' } }, '还没有账户'))),
          h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, '最近流水'), h('span', { class: 'hu-end' }, h('button', { type: 'button', class: 'hu-btn is-ghost is-sm', onclick: () => { s.page = 'records'; redo(); } }, '全部流水'))), h('div', { class: 'hu-card-body' }, rs.length ? h('ul', { class: 'lg-list' }, rs.slice(0, 5).map((r) => h('li', null, h('span', { class: 'hu-faint hu-num', style: { width: '40px', textAlign: 'left' } }, r.date.slice(5, 10).replace('-', '/')), h('span', { class: 'hu-ellip' }, r.category || '转账', r.note ? ' · ' + r.note : ''), h('span', { class: 'hu-num lg-amt', style: { color: r.type === '收入' ? 'var(--success-text)' : null } }, (r.type === '收入' ? '+' : r.type === '支出' ? '−' : '') + fmt(r.amount).replace('−', ''))))) : h('div', { class: 'hu-empty-text hu-empty', style: { minHeight: '80px' } }, '还没有流水'))))];
    }
    function pageRecords() {
      const list = s.records.filter((r) => vis(r) && inRange(r) && (!s.f.types.length || s.f.types.includes(r.type)) && (!s.f.accts.length || s.f.accts.includes(r.account)) && (!s.f.q || (r.note + r.party + r.category + r.tags.join('')).includes(s.f.q)));
      const t = h('div', { class: 'hu-table', 'data-density': 'standard', role: 'table', 'aria-label': '流水', style: { '--cols': '24px 88px 120px minmax(0,1fr) 150px 120px 64px', '--min': '780px' } });
      const sel = list.filter((r) => s.sel.has(r.id));
      t.append(h('div', { class: 'hu-thead', role: 'row' }, h('div', { class: 'hu-row-check' }, h('input', { type: 'checkbox', class: 'hu-check', 'aria-label': '全选', checked: list.length > 0 && sel.length === list.length, onchange: (e) => { s.sel = e.target.checked ? new Set(list.map((r) => r.id)) : new Set(); redo(); } })), h('div', null, '时间'), h('div', null, '分类'), h('div', null, '备注 / 交易方'), h('div', null, '账户'), h('div', { class: 'hu-cell is-num' }, '金额'), h('div')));
      let day = '';
      list.forEach((r) => {
        const d = r.date.slice(0, 10);
        if (d !== day) { day = d; const items = list.filter((x) => x.date.slice(0, 10) === d), wk = '日一二三四五六'[new Date(d + 'T00:00').getDay()]; t.append(h('div', { class: 'hu-group-row', role: 'row' }, d.slice(5).replace('-', '月') + '日 · 周' + wk, h('span', { class: 'hu-count' }, items.length + ' 笔'), h('span', { class: 'hu-end hu-count hu-num', style: { marginLeft: 'auto' } }, '支出 ' + fmt(sum(items, '支出')) + (sum(items, '收入') ? ' · 收入 ' + fmt(sum(items, '收入')) : '')))); }
        t.append(h('div', { class: 'hu-row' + (s.sel.has(r.id) ? ' is-selected' : ''), role: 'row' },
          h('div', { class: 'hu-row-check' }, h('input', { type: 'checkbox', class: 'hu-check', 'aria-label': '选择这笔流水', checked: s.sel.has(r.id), onchange: (e) => { e.target.checked ? s.sel.add(r.id) : s.sel.delete(r.id); redo(); } })),
          h('div', { class: 'hu-cell is-muted hu-num', style: { textAlign: 'left' } }, r.date.slice(11)), h('div', { class: 'hu-cell' }, r.type === '转账' ? h('span', { class: 'hu-badge', 'data-tone': 'info' }, '转账') : r.category),
          h('div', { class: 'hu-cell' }, r.note || r.party || h('span', { class: 'hu-faint' }, '—'), r.note && r.party ? h('span', { class: 'hu-faint' }, ' · ' + r.party) : null, r.tags.map((g) => h('span', { class: 'hu-tag', 'data-c': 3, style: { marginLeft: '6px' } }, g)), r.settled ? h('span', { class: 'hu-badge', style: { marginLeft: '6px' } }, '已平账') : null),
          h('div', { class: 'hu-cell is-muted' }, r.type === '转账' ? accName(s, r.account) + ' → ' + accName(s, r.to) : accName(s, r.account)),
          h('div', { class: 'hu-cell is-num', style: { color: r.type === '收入' ? 'var(--success-text)' : null, fontWeight: 500 } }, (r.type === '收入' ? '+' : r.type === '支出' ? '−' : '') + fmt(r.amount).replace('−', '')),
          h('div', { class: 'hu-row-actions' }, h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '编辑这笔流水', onclick: () => recordDialog(r) }, icon('edit', 14)), h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '删除这笔流水', onclick: () => delRecords([r]) }, icon('trash', 14)))));
      });
      if (!list.length) t.append(h('div', { class: 'hu-state-row', style: { minHeight: '160px', flexDirection: 'column' } }, h('div', { class: 'hu-empty-title' }, s.records.length ? '没有符合条件的流水' : '还没有流水'), h('div', null, s.records.length ? '换个日期范围或清除筛选试试。' : '记下第一笔收入或支出。'), h('button', { type: 'button', class: 'hu-btn is-primary', onclick: () => recordDialog() }, '记一笔')));
      return { t, bulk: sel.length ? h('div', { class: 'hu-bulkbar', role: 'status' }, '已选 ' + sel.length + ' 笔', h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => { sel.forEach((r) => { r.settled = true; }); s.sel = new Set(); redo(); Kit.toast('已标记 ' + sel.length + ' 笔为已平账'); } }, '标记已平账'), h('button', { type: 'button', class: 'hu-btn is-sm is-danger', onclick: () => delRecords(sel) }, '删除'), h('button', { type: 'button', class: 'hu-btn is-sm is-ghost', onclick: () => { s.sel = new Set(); redo(); } }, '取消选择')) : null };
    }
    function pageAccounts() {
      const t = h('div', { class: 'hu-table', 'data-density': 'standard', role: 'table', 'aria-label': '账户', style: { '--cols': 'minmax(0,1fr) 110px 140px 140px 64px', '--min': '640px' } });
      t.append(h('div', { class: 'hu-thead' }, h('div', null, '账户'), h('div', null, '类型'), h('div', { class: 'hu-cell is-num' }, '初始余额'), h('div', { class: 'hu-cell is-num' }, '当前余额'), h('div')));
      s.accounts.forEach((a) => t.append(h('div', { class: 'hu-row' }, h('div', { class: 'hu-cell' }, a.name), h('div', { class: 'hu-cell' }, h('span', { class: 'hu-badge' }, a.type)), h('div', { class: 'hu-cell is-num is-muted' }, fmt(a.opening)), h('div', { class: 'hu-cell is-num', style: { fontWeight: 500 } }, fmt(bal(a))), h('div', { class: 'hu-row-actions' }, h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '删除账户 ' + a.name, onclick: () => { if (s.records.some((r) => r.account === a.id || r.to === a.id)) { Kit.toast('「' + a.name + '」还有流水，不能删除', { tone: 'danger' }); return; } s.accounts = s.accounts.filter((x) => x !== a); redo(); } }, icon('trash', 14))))));
      if (!s.accounts.length) t.append(h('div', { class: 'hu-state-row', style: { minHeight: '140px' } }, '还没有账户'));
      return t;
    }
    function accountDialog() {
      const name = h('input', { class: 'hu-input', placeholder: '例如：招商银行储蓄卡' }), type = h('select', { class: 'hu-select' }, ['现金', '银行卡', '信用卡', '电子钱包'].map((x) => h('option', null, x))), open = h('input', { class: 'hu-input', inputmode: 'decimal', value: '0' });
      const f = Kit.field({ label: '账户名称', control: name, required: true });
      Kit.dialog({ title: '新建账户', main: [f, h('div', { class: 'hu-field-row' }, Kit.field({ label: '类型', control: type }), Kit.field({ label: '初始余额', control: open }))], primary: { label: '创建账户', onSubmit: () => { if (!name.value.trim()) { f.setError('请填写账户名称'); return false; } s.accounts.push({ id: 'a' + s.nextId++, name: name.value.trim(), type: type.value, opening: parseFloat(open.value) || 0 }); redo(); Kit.toast('账户「' + name.value.trim() + '」已创建'); } } });
    }
    function budgetDialog() {
      const cat = h('select', { class: 'hu-select' }, CATS['支出'].map((x) => h('option', null, x))), amt = h('input', { class: 'hu-input', inputmode: 'decimal', placeholder: '1000' }), rHost = h('div');
      Kit.dateField(rHost, { kind: 'range', label: '生效区间', value: { start: '2026-11-01', end: '2026-11-30' }, presets: [{ label: '本月', range: () => ['2026-11-01', '2026-11-30'] }, { label: '本年', range: () => ['2026-01-01', '2026-12-31'] }] });
      const f = Kit.field({ label: '预算金额', control: amt, required: true });
      Kit.dialog({ title: '新建预算', main: [h('div', { class: 'hu-field-row' }, Kit.field({ label: '分类', control: cat }), f), Kit.field({ label: '生效区间', control: rHost })], primary: { label: '创建预算', onSubmit: () => { const v = parseFloat(amt.value); if (!(v > 0)) { f.setError('请填写大于 0 的金额'); return false; } s.budgets.push({ id: s.nextId++, category: cat.value, amount: v }); redo(); Kit.toast('已为「' + cat.value + '」设置预算'); } } });
    }
    function pageBudgets() {
      const nov = s.records.filter((r) => month(r) === '2026-11' && r.type === '支出');
      if (!s.budgets.length) return h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, icon('target', 22)), h('div', { class: 'hu-empty-title' }, '还没有预算'), h('div', { class: 'hu-empty-text' }, '给常花钱的分类设一个月度上限。'), h('button', { type: 'button', class: 'hu-btn is-primary', onclick: budgetDialog }, '新建预算'));
      return h('div', { class: 'hu-card-grid' }, s.budgets.map((b) => { const used = nov.filter((r) => r.category === b.category).reduce((n, r) => n + r.amount, 0), pct = Math.min(100, Math.round(used / b.amount * 100)); return h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, b.category), h('span', { class: 'hu-badge', 'data-tone': used > b.amount ? 'danger' : pct > 80 ? 'warning' : 'success' }, used > b.amount ? '已超支' : pct + '%'), h('span', { class: 'hu-end' }, h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '删除 ' + b.category + ' 预算', onclick: () => { s.budgets = s.budgets.filter((x) => x !== b); redo(); } }, icon('trash', 14)))), h('div', { class: 'hu-card-body', style: { display: 'grid', gap: '8px' } }, h('div', { class: 'lg-bar', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span', { style: { width: pct + '%', background: used > b.amount ? 'var(--danger)' : 'var(--accent-strong)' } })), h('div', { class: 'mod-row hu-num', style: { justifyContent: 'space-between', color: 'var(--muted)', fontSize: 'var(--fs-meta)' } }, h('span', null, '已用 ' + fmt(used)), h('span', null, '预算 ' + fmt(b.amount))))); }));
    }
    function pageRecurring() {
      const seg = h('div', { class: 'hu-segmented', role: 'group', 'aria-label': '类别' }, [['fixed', '固定收支'], ['loan', '贷款']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(s.recTab === k), onclick: () => { s.recTab = k; redo(); } }, l)));
      const t = h('div', { class: 'hu-table', 'data-density': 'standard', role: 'table', style: { '--cols': s.recTab === 'fixed' ? 'minmax(0,1fr) 80px 120px 100px 110px 56px' : 'minmax(0,1fr) 140px 120px 110px', '--min': '640px' } });
      if (s.recTab === 'fixed') { t.append(h('div', { class: 'hu-thead' }, h('div', null, '名称'), h('div', null, '类型'), h('div', { class: 'hu-cell is-num' }, '金额'), h('div', null, '频率'), h('div', null, '下次日期'), h('div', null, '启用')));
        s.recurring.forEach((r) => t.append(h('div', { class: 'hu-row' }, h('div', { class: 'hu-cell' }, r.name), h('div', { class: 'hu-cell' }, h('span', { class: 'hu-badge', 'data-tone': r.type === '收入' ? 'success' : null }, r.type)), h('div', { class: 'hu-cell is-num' }, fmt(r.amount)), h('div', { class: 'hu-cell is-muted' }, r.freq), h('div', { class: 'hu-cell is-muted hu-num', style: { textAlign: 'left' } }, r.on ? r.next : '已停用'), Kit.switchBtn({ label: (r.on ? '停用 ' : '启用 ') + r.name, checked: r.on, onToggle: (v) => { r.on = v; redo(); } })))); if (!s.recurring.length) t.append(h('div', { class: 'hu-state-row', style: { minHeight: '120px' } }, '还没有固定收支')); }
      else { t.append(h('div', { class: 'hu-thead' }, h('div', null, '贷款'), h('div', { class: 'hu-cell is-num' }, '剩余本金'), h('div', { class: 'hu-cell is-num' }, '月供'), h('div', null, '下次还款')));
        s.loans.forEach((l) => t.append(h('div', { class: 'hu-row' }, h('div', { class: 'hu-cell' }, l.name), h('div', { class: 'hu-cell is-num' }, fmt(l.principal)), h('div', { class: 'hu-cell is-num' }, fmt(l.monthly)), h('div', { class: 'hu-cell is-muted' }, l.next)))); if (!s.loans.length) t.append(h('div', { class: 'hu-state-row', style: { minHeight: '120px' } }, '没有贷款')); }
      return { seg, t };
    }
    function recurDialog() {
      const name = h('input', { class: 'hu-input', placeholder: '例如：房租' }), amt = h('input', { class: 'hu-input', inputmode: 'decimal' }), type = h('select', { class: 'hu-select' }, ['支出', '收入'].map((x) => h('option', null, x))), freq = h('select', { class: 'hu-select' }, ['每周', '每月', '每年'].map((x) => h('option', { selected: x === '每月' }, x))), dHost = h('div');
      const d = Kit.dateField(dHost, { kind: 'date', label: '开始日期', value: '2026-12-01' }); const fn = Kit.field({ label: '名称', control: name, required: true }), fa = Kit.field({ label: '金额', control: amt, required: true });
      Kit.dialog({ title: '新建固定收支', main: [fn, h('div', { class: 'hu-field-row' }, fa, Kit.field({ label: '类型', control: type })), h('div', { class: 'hu-field-row' }, Kit.field({ label: '频率', control: freq }), Kit.field({ label: '开始日期', control: dHost }))], primary: { label: '创建', onSubmit: () => { let ok = true; if (!name.value.trim()) { fn.setError('请填写名称'); ok = false; } if (!(parseFloat(amt.value) > 0)) { fa.setError('请填写大于 0 的金额'); ok = false; } if (!ok) return false; s.recurring.push({ id: s.nextId++, name: name.value.trim(), type: type.value, amount: parseFloat(amt.value), freq: freq.value, next: d.value || '2026-12-01', on: true }); redo(); Kit.toast('已创建固定收支「' + name.value.trim() + '」'); } } });
    }
    function pageCalendar() {
      const [y, m] = s.calMonth.split('-').map(Number), first = new Date(y, m - 1, 1), lead = (first.getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
      const grid = h('div', { class: 'lg-cal', role: 'grid', 'aria-label': y + '年' + m + '月' }); '一二三四五六日'.split('').forEach((w) => grid.append(h('div', { class: 'hu-cal-dow', role: 'columnheader' }, w)));
      for (let i = 0; i < lead; i++) grid.append(h('div'));
      for (let d = 1; d <= days; d++) { const key = y + '-' + Kit.pad(m) + '-' + Kit.pad(d), rs = s.records.filter((r) => r.date.slice(0, 10) === key && vis(r)), ex = sum(rs, '支出'), inc = sum(rs, '收入'); grid.append(h('button', { type: 'button', role: 'gridcell', class: 'lg-day' + (key === s.calDay ? ' is-on' : '') + (key === TODAY ? ' is-today' : ''), 'aria-label': key + (rs.length ? '，' + rs.length + ' 笔' : ''), onclick: () => { s.calDay = key; redo(); } }, h('span', { class: 'lg-dn' }, d), ex ? h('span', { class: 'lg-ex hu-num' }, '−' + Math.round(ex)) : null, inc ? h('span', { class: 'lg-in hu-num' }, '+' + Math.round(inc)) : null)); }
      const dayRs = s.records.filter((r) => r.date.slice(0, 10) === s.calDay && vis(r));
      return h('div', { class: 'lg-calwrap' }, h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '上个月', onclick: () => { s.calMonth = new Date(y, m - 2, 1).getFullYear() + '-' + Kit.pad(new Date(y, m - 2, 1).getMonth() + 1); redo(); } }, icon('chevron-left', 16)), h('h3', { class: 'hu-card-title' }, y + '年' + m + '月'), h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '下个月', onclick: () => { const n = new Date(y, m, 1); s.calMonth = n.getFullYear() + '-' + Kit.pad(n.getMonth() + 1); redo(); } }, icon('chevron-right', 16))), h('div', { class: 'hu-card-body' }, grid)),
        h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, s.calDay.slice(5).replace('-', '月') + '日'), h('span', { class: 'hu-card-meta' }, dayRs.length + ' 笔')), h('div', { class: 'hu-card-body' }, dayRs.length ? h('ul', { class: 'lg-list' }, dayRs.map((r) => h('li', null, h('span', { class: 'hu-ellip' }, r.category || '转账', r.note ? ' · ' + r.note : ''), h('span', { class: 'hu-num lg-amt' }, (r.type === '收入' ? '+' : '−') + fmt(r.amount).replace('−', ''))))) : h('div', { class: 'hu-empty-text hu-empty', style: { minHeight: '100px' } }, '这一天没有流水'))));
    }
    function pageReports() {
      const rs = s.records.filter((r) => vis(r) && inRange(r)) , cnyOk = s.f.cur === led.currency || s.f.cur === 'CNY', list = cnyOk ? rs : [];
      const inc = sum(list, '收入'), exp = sum(list, '支出'), cats = {}; list.filter((r) => r.type === '支出').forEach((r) => { cats[r.category] = (cats[r.category] || 0) + r.amount; });
      const items = Object.entries(cats).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v);
      const byDay = {}; list.forEach((r) => { const d = r.date.slice(5, 10); byDay[d] = byDay[d] || { a: 0, b: 0 }; if (r.type === '收入') byDay[d].a += r.amount; if (r.type === '支出') byDay[d].b += r.amount; });
      const days = Object.keys(byDay).sort().slice(-10).map((k) => ({ k: k.slice(3), a: byDay[k].a, b: byDay[k].b }));
      let run = s.accounts.reduce((n, a) => n + a.opening, 0), trend = []; s.records.filter(vis).slice().sort((a, b) => a.date.localeCompare(b.date)).forEach((r) => { if (r.type === '收入') run += r.amount; if (r.type === '支出') run -= r.amount; if (inRange(r)) trend.push({ k: r.date.slice(8, 10), v: run }); }); trend = trend.slice(-8);
      const noData = !list.length;
      return [h('div', { class: 'mod-grid-3' }, stat('期间收入', fmt(inc), 'success-text'), stat('期间支出', fmt(exp), 'danger-text'), stat('期间净收入', fmt(inc - exp))),
        noData ? h('div', { class: 'hu-card', style: { marginTop: 'var(--space-4)' } }, h('div', { class: 'hu-card-body' }, h('div', { class: 'hu-empty', style: { minHeight: '220px' } }, h('div', { class: 'hu-empty-icon' }, icon('bar-chart', 22)), h('div', { class: 'hu-empty-title' }, '所选期间没有流水'), h('div', { class: 'hu-empty-text' }, cnyOk ? '换个日期范围，或勾选“包含已平账流水”。' : '该账本没有 ' + s.f.cur + ' 币种的流水。'), h('button', { type: 'button', class: 'hu-btn', onclick: () => { s.f.range = { start: '2026-01-01', end: '2026-12-31' }; s.f.cur = 'CNY'; redo(); } }, '查看全年'))))
          : h('div', { class: 'mod-grid-2', style: { marginTop: 'var(--space-4)' } }, h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, '支出分类')), h('div', { class: 'hu-card-body' }, items.length ? donut(items) : h('div', { class: 'hu-empty-text hu-empty', style: { minHeight: '120px' } }, '期间没有支出'))), h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, '账户余额变化')), h('div', { class: 'hu-card-body' }, trend.length > 1 ? line(trend, 460, 180) : h('div', { class: 'hu-empty-text hu-empty', style: { minHeight: '120px' } }, '流水不足两笔，画不出趋势'))), h('div', { class: 'hu-card', style: { gridColumn: '1 / -1' } }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, '每日收支'), h('span', { class: 'hu-end hu-card-meta' }, '最近 10 个有流水的日子')), h('div', { class: 'hu-card-body' }, days.length ? bars(days, 900, 170) : null)))];
    }
    function pageSettings() {
      const name = h('input', { class: 'hu-input', value: led.name }), cur = h('select', { class: 'hu-select', disabled: true }, h('option', null, led.currency)), tz = h('input', { class: 'hu-input', value: led.tz, disabled: true });
      return h('div', { class: 'hu-card', style: { maxWidth: '560px' } }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, '账本信息')), h('div', { class: 'hu-card-body', style: { display: 'grid', gap: '12px' } }, Kit.field({ label: '账本名称', control: name }), h('div', { class: 'hu-field-row' }, Kit.field({ label: '币种', control: cur, hint: '币种创建后不可更改' }), Kit.field({ label: '业务时区', control: tz })), h('div', { class: 'mod-row' }, h('button', { type: 'button', class: 'hu-btn is-primary', onclick: () => { led.name = name.value.trim() || led.name; redo(); Kit.toast('账本设置已保存'); } }, '保存'))),
        h('div', { class: 'hu-card-foot' }, h('span', { class: 'hu-card-meta' }, '删除账本会一并删除它的账户、流水与预算'), h('span', { class: 'hu-end' }, h('button', { type: 'button', class: 'hu-btn is-danger', onclick: () => Kit.confirm({ title: '删除账本「' + led.name + '」？', danger: true, confirmLabel: '删除账本', message: '账户、流水、预算都会被删除，无法恢复。', onConfirm: () => { s.ledgers = s.ledgers.filter((l) => l !== led); s.cur = (s.ledgers[0] || {}).id; s.page = 'overview'; redo(); Kit.toast('账本已删除'); } }) }, '删除账本'))));
    }
    function pageImport() {
      return h('div', { class: 'mod-grid-2' }, h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, '导入流水')), h('div', { class: 'hu-card-body', style: { display: 'grid', gap: '12px' } }, h('div', { class: 'hu-empty', style: { minHeight: '120px', border: '1px dashed var(--line-strong)', borderRadius: 'var(--radius-card)' } }, h('div', { class: 'hu-empty-text' }, '支持 CSV 与 HomiBook 备份（模拟）'), h('button', { type: 'button', class: 'hu-btn', onclick: () => { s.records.unshift({ id: s.nextId++, date: '2026-11-30T20:15', type: '支出', amount: 25, account: (s.accounts[0] || {}).id || 'a1', to: '', category: '餐饮', party: '导入', note: '导入的示例流水', tags: [], settled: false }); redo(); Kit.toast('已导入 1 条流水（模拟）', { undo: () => { s.records.shift(); redo(); } }); } }, icon('download', 14), '选择文件…')))), h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, '导出与恢复')), h('div', { class: 'hu-card-body', style: { display: 'grid', gap: '12px' } }, h('p', { class: 'hu-muted', style: { margin: 0 } }, '备份包含账户、流水、预算与固定收支。'), h('div', { class: 'mod-row' }, h('button', { type: 'button', class: 'hu-btn', onclick: () => Kit.toast('原型不写入真实文件') }, '导出备份'), h('button', { type: 'button', class: 'hu-btn', onclick: () => Kit.toast('原型不读取真实文件') }, '从备份恢复')))));
    }

    /* ---------- 页面组装 ---------- */
    const nav = h('nav', { class: 'mod-side lg-side', 'aria-label': '账本导航', style: { '--side-w': '200px' } }, h('div', { class: 'mod-side-head' }, h('span', null, '账本')), h('div', { class: 'mod-side-scroll' }, h('div', { class: 'mod-nav' }, NAV.map(([k, l, ic]) => h('button', { type: 'button', 'aria-current': s.page === k ? 'page' : null, onclick: () => { s.page = k; s.sel = new Set(); redo(); } }, icon(ic, 16), l)))));
    let content;
    if (!led) content = h('div', { class: 'hu-page' }, h('div', { class: 'hu-page-body is-center' }, h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, icon('wallet', 22)), h('div', { class: 'hu-empty-title' }, '还没有账本'), h('div', { class: 'hu-empty-text' }, '账本保存账户、流水、预算与报表。先创建一个。'), h('button', { type: 'button', class: 'hu-btn is-primary', onclick: newLedger }, icon('plus', 14), '新建账本'))));
    else {
      const pg = s.page, title = NAV.find((n) => n[0] === pg)[1];
      let action = null, tool = [], body, toolEnd = [];
      const dr = h('div', { style: { width: '300px' } }), rangeAfter = () => redo();
      if (pg === 'overview') { action = h('button', { type: 'button', class: 'hu-btn is-primary', onclick: () => recordDialog() }, icon('plus', 14), '记一笔'); body = pageOverview(); }
      else if (pg === 'records') { const r = pageRecords(); action = h('button', { type: 'button', class: 'hu-btn is-primary', onclick: () => recordDialog() }, icon('plus', 14), '记一笔');
        const msT = h('div'), msA = h('div'); tool = [h('span', { class: 'hu-search' }, icon('search', 14), h('input', { class: 'hu-input', 'data-fk': 'lg-q', placeholder: '搜索备注、交易方…', 'aria-label': '搜索流水', value: s.f.q, oninput: (e) => { s.f.q = e.target.value; redo(); } })), dr, msT, msA, r.bulk]; toolEnd = [settledSwitch()]; body = h('div', { class: 'hu-table-wrap' }, r.t);
        queueMicrotask(() => { Kit.multiSelect(msT, { label: '类型', options: ['支出', '收入', '转账'].map((x) => ({ value: x, label: x })), value: s.f.types, onChange: (v) => { s.f.types = v; redo(); } }); Kit.multiSelect(msA, { label: '账户', options: s.accounts.map((a) => ({ value: a.id, label: a.name })), value: s.f.accts, onChange: (v) => { s.f.accts = v; redo(); } }); }); }
      else if (pg === 'accounts') { action = h('button', { type: 'button', class: 'hu-btn is-primary', onclick: accountDialog }, icon('plus', 14), '新建账户'); body = h('div', { class: 'hu-table-wrap' }, pageAccounts()); }
      else if (pg === 'budgets') { action = h('button', { type: 'button', class: 'hu-btn is-primary', onclick: budgetDialog }, icon('plus', 14), '新建预算'); body = pageBudgets(); }
      else if (pg === 'recurring') { const r = pageRecurring(); action = h('button', { type: 'button', class: 'hu-btn is-primary', onclick: s.recTab === 'fixed' ? recurDialog : () => Kit.toast('贷款的新建表单沿用固定收支，原型不再重复展示') }, icon('plus', 14), s.recTab === 'fixed' ? '新建固定收支' : '新建贷款'); tool = [r.seg]; body = h('div', { class: 'hu-table-wrap' }, r.t); }
      else if (pg === 'calendar') { body = pageCalendar(); toolEnd = [settledSwitch()]; }
      else if (pg === 'reports') { const cur = h('select', { class: 'hu-select', 'aria-label': '报表币种', style: { width: '110px' }, onchange: (e) => { s.f.cur = e.target.value; redo(); } }, ['CNY', 'USD'].map((x) => h('option', { selected: x === s.f.cur }, x))); tool = [dr, cur]; toolEnd = [settledSwitch()]; body = pageReports(); }
      else if (pg === 'settings') body = pageSettings(); else body = pageImport();
      if (pg === 'records' || pg === 'reports') queueMicrotask(() => dateRange(dr, rangeAfter));
      const ledSel = h('select', { class: 'hu-select', 'aria-label': '当前账本', style: { width: '180px' }, onchange: (e) => { s.cur = e.target.value; s.records = s.records; redo(); } }, s.ledgers.map((l) => h('option', { value: l.id, selected: l.id === s.cur }, l.name)));
      content = h('div', { class: 'hu-page' },
        h('header', { class: 'hu-page-head' }, h('div', { class: 'mod-row' }, ledSel, h('button', { type: 'button', class: 'hu-btn', onclick: newLedger }, icon('plus', 14), '新建账本')), h('div', { class: 'hu-page-actions' }, action)),
        h('div', { class: 'hu-toolbar' }, h('div', { class: 'hu-toolbar-start' }, h('h1', { class: 'hu-page-title', style: { marginRight: '8px' } }, title), tool), toolEnd.length ? h('div', { class: 'hu-toolbar-end' }, toolEnd) : null),
        h('div', { class: 'hu-page-body' }, body));
    }
    fill(root, h('div', { class: 'mod-split', style: { '--side-w': '200px' } }, nav, content));
  }

  const go = (p) => (c) => { c.state.page = p; };
  App.register({
    id: 'ledger', title: '账本', icon: 'wallet', state: seed, render,
    steps: [
      { text: '总览：一行汇总卡（金额等宽右对齐）+ 图表卡网格；页头左侧是账本切换与“新建账本”，同一行同高（L1、L2）' },
      { text: '流水：点“记一笔”，两栏对话框一屏放下，金额留空提交看字段旁错误；保存后表格、总览汇总、账户余额同时变化', run: (c) => { c.state.page = 'records'; c.rerender(); } },
      { text: '报表：日期用区间组件，快捷项“本月 / 本年”在弹层里；“包含已平账流水”是工具栏开关；切换币种到 USD 看无数据空态', run: (c) => { c.state.page = 'reports'; c.rerender(); } },
      { text: '场景“空账本”“新账本无流水”：空态在内容区居中，图表卡显示说明而不是悬空标题' },
    ],
    scenes: [{ label: '默认', run: (c) => { Object.assign(c.state, seed()); } }, { label: '没有账本', run: (c) => { c.state.ledgers = []; c.state.cur = null; } }, { label: '新账本（无流水）', run: (c) => { Object.assign(c.state, seed()); c.state.records = []; c.state.accounts = []; c.state.budgets = []; c.state.recurring = []; c.state.loans = []; } }, { label: '流水', run: go('records') }, { label: '报表（无数据）', run: (c) => { c.state.page = 'reports'; c.state.f.cur = 'USD'; } }, { label: '日历', run: go('calendar') }],
  });
})();
