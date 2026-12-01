/* 扩展与网关（规格 §8，决定 C-4）：发现外部扩展卡片（参考 MCPHub MarketServerCard）；能力目录一张表（搜索、来源/状态多选筛选、行内开关立即生效并演示失败回滚、勾选批量、批量策略进“更多”并有影响预览、SSH 主机授权独立分区）。 */
(function () {
  const { h, icon, fill } = Kit;
  const SRC = ['内置', 'SSH', '扩展', '外部 MCP'];
  const cap = (id, src, desc, on, ro) => ({ id, src, desc, on, ro: !!ro });
  const seed = () => ({
    tab: 'gateway', q: '', cats: [], sel: new Set(), srcF: [], stF: [], installing: {}, hosts: [{ id: 1, name: 'build-02', addr: 'wen@10.0.4.12:22', on: true }, { id: 2, name: 'nas-home', addr: 'admin@192.168.1.20:2222', on: false }], loadingCat: false,
    exts: [
      { id: 'daily', name: '每日回顾', ver: 'v1.0.0', pub: 'HUHU 示例', desc: '汇总未完成任务和笔记数量，生成一篇「每日回顾」笔记。', cats: ['回顾', '任务', '笔记'], perms: ['tasks.read', 'notes.read', 'notes.write'], installed: false },
      { id: 'export', name: '便携导出', ver: 'v1.0.0', pub: 'HUHU 示例', desc: '把全部笔记合并成一个 Markdown 文件，由桌面端弹出保存对话框。', cats: ['导出', 'Markdown'], perms: ['notes.read'], installed: true },
      { id: 'clip', name: '快速剪藏', ver: 'v1.0.0', pub: 'HUHU 示例', desc: '一键把想法或剪贴内容收集到收件箱，来源记为 plugin:quick-clip。', cats: ['收集', '收件箱'], perms: ['inbox.write'], installed: false },
      { id: 'ssh-doctor', name: 'SSH 巡检', ver: 'v0.4.2', pub: 'wen-lab', desc: '定时登录已授权主机，检查磁盘、负载和失败的 systemd 服务，把结果写进日记。', cats: ['运维', '巡检'], perms: ['ssh.exec', 'notes.write', 'automations.read'], installed: false },
      { id: 'ledger-sync', name: '账本对账助手', ver: 'v0.9.1', pub: 'community', desc: '读取银行导出的 CSV，匹配账本流水并标记已平账，剩余差异列成待办。', cats: ['账本', '对账'], perms: ['ledger.query', 'ledger.write', 'tasks.write'], installed: false },
      { id: 'mail-rules', name: '邮件规则', ver: 'v1.2.0', pub: 'community', desc: '按发件人和主题自动归档、打标签；只读取邮件头，不上传正文。', cats: ['邮件'], perms: ['mail.read'], installed: false },
    ],
    caps: [
      cap('notes.search', '内置', '按文件名、内容和 YAML 标签搜索笔记', true, true), cap('notes.read', '内置', '读取笔记正文与笔记属性', true, true), cap('notes.write', '内置', '创建或修改笔记（删除交给系统回收站）', false), cap('notes.delete', '内置', '把笔记移到系统回收站，返回实际去向', false),
      cap('tasks.list', '内置', '列出任务与状态', true, true), cap('tasks.create', '内置', '新建任务，可指定 Agent 与工作区', true), cap('inbox.capture', '内置', '把文字快速收集到收件箱', true), cap('ledger.query', '内置', '查询账本流水与报表', true, true), cap('ledger.write', '内置', '记一笔、修改或删除流水', false),
      cap('ssh.exec', 'SSH', '在已授权主机上执行命令（受白名单约束）', false), cap('ssh.upload', 'SSH', '上传文件到已授权主机', false), cap('ssh.download', 'SSH', '从已授权主机下载文件', false), cap('ssh.hosts', 'SSH', '列出已授权主机的名称与状态', true, true),
      cap('daily-review.run', '扩展', '运行“便携导出”之外的每日回顾扩展', false), cap('quick-clip.save', '扩展', '把剪贴内容保存到收件箱', true),
      cap('github.search_issues', '外部 MCP', '在 GitHub 上搜索 Issue 与 PR', true, true), cap('github.create_issue', '外部 MCP', '创建 Issue（需要令牌）', false), cap('filesystem.read_file', '外部 MCP', '读取允许目录内的文件', true, true), cap('filesystem.write_file', '外部 MCP', '写入允许目录内的文件', false), cap('fetch.get', '外部 MCP', '抓取网页并转成 Markdown', true, true), cap('browser.click', '外部 MCP', '在受控浏览器中点击元素', false),
    ],
  });
  const pill = (c) => h('span', { class: 'hu-badge', 'data-tone': c.src === 'SSH' ? 'warning' : c.src === '扩展' ? 'accent' : c.src === '外部 MCP' ? 'info' : null }, c.src);

  function render(root, ctx) {
    const s = ctx.state, redo = ctx.rerender;
    const tabs = h('div', { class: 'hu-segmented', role: 'tablist', 'aria-label': '扩展与网关' }, [['discover', '发现扩展', 'package'], ['gateway', '能力目录', 'shield']].map(([k, l, ic]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(s.tab === k), onclick: () => { s.tab = k; redo(); } }, icon(ic, 14), l)));
    const head = (title, sub, extra) => h('header', { class: 'hu-page-head' }, h('div', null, h('h1', { class: 'hu-page-title' }, title), h('p', { class: 'hu-page-sub' }, sub)), h('div', { class: 'hu-page-actions' }, tabs, extra));

    /* ---------- 发现外部扩展 ---------- */
    function install(e) {
      const checks = e.perms.map((p) => h('li', { class: 'mod-row' }, icon('check', 14), h('code', { class: 'ex-perm' }, p)));
      Kit.dialog({ title: '安装「' + e.name + '」', main: [h('p', { class: 'hu-muted', style: { margin: 0 } }, '扩展在独立进程里运行，只能通过你授权的权限调用 Huhu。它请求以下权限：'), h('ul', { style: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '6px' } }, checks), h('p', { class: 'mod-note', style: { margin: 0 } }, '卸载时默认保留它的数据。')],
        primary: { label: '安装并授权', onSubmit: async (d) => { s.installing[e.id] = true; d.setNote('正在下载并校验签名…'); await new Promise((r) => setTimeout(r, 900)); delete s.installing[e.id]; if (App.flags.installFail) { d.setNote('安装失败：签名校验未通过，没有改动任何内容。', 'danger'); return false; } e.installed = true; redo(); Kit.toast('已安装「' + e.name + '」，权限已授予'); } } });
    }
    function discover() {
      const cats = [...new Set(s.exts.flatMap((e) => e.cats))], list = s.exts.filter((e) => (!s.q || (e.name + e.desc + e.pub).includes(s.q)) && (!s.cats.length || e.cats.some((c) => s.cats.includes(c))));
      const msC = h('div');
      const card = (e) => h('article', { class: 'hu-card ex-card' },
        h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title hu-ellip' }, e.name), h('span', { class: 'hu-badge' }, e.ver)),
        h('div', { class: 'hu-card-body ex-card-body' }, h('div', { class: 'hu-card-meta' }, e.pub), h('p', { class: 'ex-desc' }, e.desc),
          h('div', { class: 'ex-tags', 'aria-label': '分类' }, e.cats.map((c, i) => h('span', { class: 'hu-tag', 'data-c': (c.length % 8) + 1 }, c))),
          h('div', { class: 'ex-tags', 'aria-label': '权限' }, h('span', { class: 'ex-permlabel' }, '权限'), e.perms.map((p) => h('code', { class: 'ex-perm' }, p)))),
        h('div', { class: 'hu-card-foot' }, h('span', { class: 'hu-end' }, e.installed ? h('button', { type: 'button', class: 'hu-badge ex-installed', 'data-tone': 'success', 'aria-haspopup': 'menu', onclick: (ev) => Kit.menu(ev.currentTarget, [{ label: '卸载（保留数据）', icon: 'trash', danger: true, onSelect: () => Kit.confirm({ title: '卸载「' + e.name + '」？', danger: true, confirmLabel: '卸载', message: '默认保留它的数据，重新安装后可继续使用。', onConfirm: () => { e.installed = false; redo(); Kit.toast('已卸载「' + e.name + '」'); } }) }], { align: 'end' }) }, icon('check', 12), '已安装') : h('button', { type: 'button', class: 'hu-btn is-primary is-sm', disabled: s.installing[e.id], onclick: () => install(e) }, '安装'))));
      const body = s.loadingCat ? h('div', { class: 'hu-card-grid' }, Array.from({ length: 3 }, () => h('div', { class: 'hu-card', style: { height: '190px', padding: '16px', gap: '10px' }, 'aria-hidden': 'true' }, h('span', { class: 'hu-skel', style: { height: '14px', width: '50%' } }), h('span', { class: 'hu-skel', style: { height: '10px', width: '30%' } }), h('span', { class: 'hu-skel', style: { height: '36px' } }))))
        : list.length ? h('div', { class: 'hu-card-grid' }, list.map(card)) : h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, icon('puzzle', 22)), h('div', { class: 'hu-empty-title' }, '没有符合条件的扩展'), h('button', { type: 'button', class: 'hu-btn', onclick: () => { s.q = ''; s.cats = []; redo(); } }, '清除筛选'));
      fill(root, h('div', { class: 'hu-page' }, head('扩展与网关', '发现外部扩展：在独立进程里运行，只能通过你授权的权限调用 HUHU 的能力；卸载默认保留数据。'),
        h('div', { class: 'hu-toolbar' }, h('div', { class: 'hu-toolbar-start' }, h('span', { class: 'hu-search' }, icon('search', 14), h('input', { class: 'hu-input', 'data-fk': 'ex-q', placeholder: '搜索扩展…', 'aria-label': '搜索扩展', value: s.q, oninput: (e) => { s.q = e.target.value; redo(); } })), msC), h('div', { class: 'hu-toolbar-end' }, h('span', { class: 'mod-note' }, list.length + ' 个扩展'))),
        h('div', { class: 'hu-page-body' }, body)));
      Kit.multiSelect(msC, { label: '分类', options: cats.map((c) => ({ value: c, label: c })), value: s.cats, onChange: (v) => { s.cats = v; redo(); } });
    }

    /* ---------- 能力目录 ---------- */
    const anyHost = () => s.hosts.some((x) => x.on);
    function flip(c, to, btn) {
      if (btn) { btn.classList.add('is-busy'); btn.disabled = true; }
      setTimeout(() => {
        if (App.flags.switchFail) { redo(); Kit.toast('开放 ' + c.id + ' 失败：网关 revision 冲突，已恢复原状', { tone: 'danger' }); App.flags.switchFail = false; App.refreshDemo(); return; }
        c.on = to; redo(); Kit.toast((to ? '已开放 ' : '已关闭 ') + c.id, { duration: 1600 });
      }, 650);
    }
    function preview(title, changes, apply) {
      const open = changes.filter((x) => x.to), close = changes.filter((x) => !x.to);
      const t = h('div', { class: 'hu-table', 'data-density': 'compact', style: { '--cols': 'minmax(0,1fr) 80px 80px', maxHeight: '260px', overflow: 'auto' } }, h('div', { class: 'hu-thead' }, h('div', null, '能力'), h('div', null, '当前'), h('div', null, '之后')), changes.length ? changes.map((x) => h('div', { class: 'hu-row' }, h('div', { class: 'hu-cell hu-mono' }, x.c.id), h('div', { class: 'hu-cell is-muted' }, x.c.on ? '开放' : '关闭'), h('div', { class: 'hu-cell', style: { color: x.to ? 'var(--success-text)' : 'var(--danger-text)', fontWeight: 500 } }, x.to ? '开放' : '关闭'))) : h('div', { class: 'hu-state-row' }, '没有需要改变的能力'));
      Kit.dialog({ title: '影响预览：' + title, wide: true, main: [h('div', { class: 'mod-row' }, h('span', { class: 'hu-badge', 'data-tone': 'success' }, '将开放 ' + open.length), h('span', { class: 'hu-badge', 'data-tone': 'danger' }, '将关闭 ' + close.length), h('span', { class: 'hu-badge' }, '不变 ' + (s.caps.length - changes.length))), h('div', { class: 'hu-table-wrap' }, t)],
        primary: { label: changes.length ? '应用策略' : '知道了', onSubmit: async (d) => { if (!changes.length) return true; d.setNote('正在按 revision 提交…'); await new Promise((r) => setTimeout(r, 700)); if (App.flags.revConflict) { App.flags.revConflict = false; App.refreshDemo(); d.setNote('网关已被另一处修改（revision 12 → 13），请取消后重新预览。', 'danger'); return false; } apply(); redo(); Kit.toast('已应用策略：' + title + '（' + changes.length + ' 项）'); } } });
    }
    const POLICIES = [
      { label: '开放全部「内置」能力', run: () => s.caps.filter((c) => c.src === '内置' && !c.on).map((c) => ({ c, to: true })) },
      { label: '仅开放只读能力', run: () => s.caps.filter((c) => c.on !== c.ro).map((c) => ({ c, to: c.ro })) },
      { label: '关闭全部「SSH」能力', run: () => s.caps.filter((c) => c.src === 'SSH' && c.on).map((c) => ({ c, to: false })) },
      { label: '关闭全部能力', run: () => s.caps.filter((c) => c.on).map((c) => ({ c, to: false })) },
    ];
    function gateway() {
      const match = (c) => (!s.q || (c.id + c.desc).includes(s.q)) && (!s.srcF.length || s.srcF.includes(c.src)) && (!s.stF.length || s.stF.includes(c.on ? 'on' : 'off'));
      const list = s.caps.filter(match), sel = list.filter((c) => s.sel.has(c.id)), msS = h('div'), msT = h('div');
      const bulk = (to) => { const old = sel.map((c) => [c, c.on]); sel.forEach((c) => { c.on = to; }); s.sel = new Set(); redo(); Kit.toast((to ? '已开放 ' : '已关闭 ') + old.length + ' 项', { undo: () => { old.forEach(([c, v]) => { c.on = v; }); redo(); } }); };
      const t = h('div', { class: 'hu-table', 'data-density': 'standard', role: 'table', 'aria-label': '能力目录', style: { '--cols': '24px minmax(0,1.1fr) 92px minmax(0,1.7fr) 56px', '--min': '720px' } });
      t.append(h('div', { class: 'hu-thead', role: 'row' }, h('div', { class: 'hu-row-check' }, h('input', { type: 'checkbox', class: 'hu-check', 'aria-label': '全选当前列表', checked: list.length > 0 && sel.length === list.length, onchange: (e) => { s.sel = e.target.checked ? new Set(list.map((c) => c.id)) : new Set(); redo(); } })), h('div', null, '能力名称'), h('div', null, '来源'), h('div', null, '说明'), h('div', { class: 'hu-cell is-end' }, '开放')));
      list.forEach((c) => t.append(h('div', { class: 'hu-row' + (s.sel.has(c.id) ? ' is-selected' : ''), role: 'row' },
        h('div', { class: 'hu-row-check' }, h('input', { type: 'checkbox', class: 'hu-check', 'aria-label': '选择 ' + c.id, checked: s.sel.has(c.id), onchange: (e) => { e.target.checked ? s.sel.add(c.id) : s.sel.delete(c.id); redo(); } })),
        h('div', { class: 'hu-cell hu-mono', title: c.id }, c.id), h('div', { class: 'hu-cell' }, pill(c)), h('div', { class: 'hu-cell is-muted', title: c.desc }, c.desc, c.src === 'SSH' && !anyHost() && c.on ? h('span', { class: 'hu-badge', 'data-tone': 'warning', style: { marginLeft: '6px' } }, '无授权主机') : null),
        h('div', { class: 'hu-cell is-end' }, Kit.switchBtn({ label: (c.on ? '关闭 ' : '开放 ') + c.id, checked: c.on, onToggle: (v, b) => { b.setAttribute('aria-checked', String(v)); flip(c, v, b); } })))));
      if (s.loadingCat) { t.querySelectorAll('.hu-row').forEach((r) => r.remove()); for (let i = 0; i < 5; i++) t.append(h('div', { class: 'hu-row', 'aria-hidden': 'true' }, h('span'), h('span', { class: 'hu-skel', style: { height: '12px', width: '70%' } }), h('span', { class: 'hu-skel', style: { height: '16px', width: '60px' } }), h('span', { class: 'hu-skel', style: { height: '12px', width: '80%' } }), h('span'))); }
      else if (!list.length) t.append(h('div', { class: 'hu-state-row', style: { minHeight: '140px', flexDirection: 'column' } }, h('div', { class: 'hu-empty-title' }, s.caps.length ? '没有符合条件的能力' : '来源尚无已发现的能力'), h('button', { type: 'button', class: 'hu-btn', onclick: () => { if (s.caps.length) { s.q = ''; s.srcF = []; s.stF = []; } redo(); } }, s.caps.length ? '清除筛选' : '检查来源目录')));
      const hostsCard = h('section', { class: 'hu-card', 'aria-label': 'SSH 主机授权' }, h('div', { class: 'hu-card-head' }, h('h3', { class: 'hu-card-title' }, '允许外部工具访问的 SSH 主机'), h('span', { class: 'hu-badge', 'data-tone': anyHost() ? 'success' : 'warning' }, '已授权 ' + s.hosts.filter((x) => x.on).length + ' 台'), h('span', { class: 'hu-end hu-card-meta' }, '来源为 SSH 的能力只会作用在这里授权的主机上')),
        h('div', { class: 'hu-card-body' }, s.hosts.length ? h('ul', { class: 'lg-list' }, s.hosts.map((x) => h('li', null, icon('server', 15), h('span', { style: { fontWeight: 500 } }, x.name), h('span', { class: 'hu-muted hu-mono hu-ellip' }, x.addr), h('span', { class: 'hu-end', style: { marginLeft: 'auto' } }, Kit.switchBtn({ label: (x.on ? '取消授权 ' : '授权 ') + x.name, checked: x.on, onToggle: (v, b) => { b.setAttribute('aria-checked', String(v)); x.on = v; redo(); Kit.toast((v ? '已授权 ' : '已取消授权 ') + x.name, { duration: 1600 }); } }))))) : h('div', { class: 'hu-empty', style: { minHeight: '90px', padding: '12px' } }, h('div', { class: 'hu-empty-text' }, '没有已保存的 SSH 主机。先在 SSH 模块里添加主机。'))));
      fill(root, h('div', { class: 'hu-page' }, head('扩展与网关', '能力目录：每一行是一个外部工具能调用的 HUHU 能力，点开关立即开放或关闭。'),
        h('div', { class: 'hu-toolbar' }, h('div', { class: 'hu-toolbar-start' }, h('span', { class: 'hu-search' }, icon('search', 14), h('input', { class: 'hu-input', 'data-fk': 'gw-q', placeholder: '搜索能力名称或说明…', 'aria-label': '搜索能力', value: s.q, oninput: (e) => { s.q = e.target.value; redo(); } })), msS, msT,
          sel.length ? h('div', { class: 'hu-bulkbar', role: 'status' }, '已选 ' + sel.length + ' 项', h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => bulk(true) }, '开放所选'), h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => bulk(false) }, '关闭所选'), h('button', { type: 'button', class: 'hu-btn is-sm is-ghost', onclick: () => { s.sel = new Set(); redo(); } }, '取消选择')) : null),
          h('div', { class: 'hu-toolbar-end' }, h('span', { class: 'mod-note' }, s.caps.filter((c) => c.on).length + ' / ' + s.caps.length + ' 已开放'), h('button', { type: 'button', class: 'hu-btn', 'aria-haspopup': 'menu', onclick: (e) => Kit.menu(e.currentTarget, [{ head: '批量策略（先预览影响）' }, ...POLICIES.map((p) => ({ label: p.label, icon: 'sliders', onSelect: () => { const ch = p.run(); preview(p.label, ch, () => ch.forEach((x) => { x.c.on = x.to; })); } })), { sep: true }, { label: '刷新来源目录', icon: 'refresh', onSelect: () => { s.loadingCat = true; redo(); setTimeout(() => { s.loadingCat = false; if (App.active === 'extensions') App.rerender(); Kit.toast('已刷新来源目录'); }, 900); } }], { align: 'end' }) }, '更多', icon('chevron-down', 14)))),
        h('div', { class: 'hu-page-body' }, h('div', { class: 'hu-section' }, h('div', { class: 'hu-table-wrap' }, t), hostsCard))));
      Kit.multiSelect(msS, { label: '来源', options: SRC.map((x) => ({ value: x, label: x, count: s.caps.filter((c) => c.src === x).length })), value: s.srcF, onChange: (v) => { s.srcF = v; redo(); } });
      Kit.multiSelect(msT, { label: '状态', options: [{ value: 'on', label: '已开放' }, { value: 'off', label: '已关闭' }], value: s.stF, onChange: (v) => { s.stF = v; redo(); } });
    }
    (s.tab === 'discover' ? discover : gateway)();
  }

  App.register({
    id: 'extensions', title: '扩展与网关', icon: 'puzzle', state: seed, render,
    flags: [{ key: 'switchFail', label: '下一次开关失败（演示回滚）' }, { key: 'revConflict', label: '批量策略提交遇到 revision 冲突' }, { key: 'installFail', label: '安装扩展失败' }],
    steps: [
      { text: '“发现扩展”：卡片有内边距；标题行是名称+版本，下面是发布者、两行描述、分类标签与“权限”行（代码样式）、右下角安装按钮或“已安装”（X1）', run: (c) => { c.state.tab = 'discover'; c.rerender(); } },
      { text: '“能力目录”是一张表：用“来源”“状态”多选筛选，已选项变成标签可单独移除；点行末开关立即开放/关闭（G1）', run: (c) => { c.state.tab = 'gateway'; c.rerender(); } },
      { text: '勾选演示区“下一次开关失败”再点一个开关：先转圈，失败后恢复原状并提示' },
      { text: '勾选多行：工具栏原位出现“开放所选 / 关闭所选 / 取消选择”；“更多”里是批量策略，点开先看影响预览' },
      { text: '“允许外部工具访问的 SSH 主机”是独立分区；把主机都取消授权，SSH 能力行会出现“无授权主机”提示' },
    ],
    scenes: [{ label: '能力目录', run: (c) => { c.state.tab = 'gateway'; } }, { label: '发现扩展', run: (c) => { c.state.tab = 'discover'; } }, { label: '没有主机/能力', run: (c) => { c.state.tab = 'gateway'; c.state.hosts = []; c.state.caps = []; } }, { label: '加载中', run: (c) => { c.state.loadingCat = true; } }, { label: '恢复', run: (c) => { Object.assign(c.state, seed()); } }],
  });
})();
