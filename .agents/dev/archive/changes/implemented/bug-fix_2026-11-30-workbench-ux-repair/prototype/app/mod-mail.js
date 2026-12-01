/* 邮件（规格 §6，决定 U-5）：照 one-mail 邮箱工作区迁移。三栏：账户 / 会话列表 / 阅读区（IM 式会话）；写信、添加邮箱、全局搜索、发件箱。
   one-mail 的 SQL 备份导入、自动更新、AI 助手不在本次范围，不做假入口。 */
(function () {
  const { h, icon, fill } = Kit;
  const NOW = '2026-11-30 20:00';
  const PROV = { gmail: 'Gmail', outlook: 'Outlook', qq: 'QQ 邮箱', n163: '163 邮箱', custom: '自定义 IMAP' };
  const msg = (id, dir, name, email, subject, body, at) => ({ id, dir, name, email, subject, body, at });
  const seed = () => ({
    hasAccounts: true, selAcc: 'all', filter: 'all', q: '', sel: 'c1', collapsed: {}, loading: false, replyTo: null, replyAll: false, nextId: 100, syncing: {},
    accounts: [
      { id: 1, kind: 'gmail', address: 'hu.wen@gmail.com' }, { id: 2, kind: 'outlook', address: 'wen.hu@outlook.com' }, { id: 3, kind: 'custom', address: 'dev@wen-lab.example', warn: '认证失败：服务器拒绝了授权码，请重新授权。' },
    ],
    convs: [
      { id: 'c1', acc: 1, people: [{ name: 'Lin Zhao', email: 'lin.zhao@acme.dev' }], unread: 2, messages: [
        msg(1, 'in', 'Lin Zhao', 'lin.zhao@acme.dev', 'one-mail 迁移评审', '周三的评审我会带上三栏布局的对照截图。会话列表那一栏想确认一下：未读数放在头像右上角，和你给的参考一致吗？', '2026-11-28 10:12'),
        msg(2, 'out', '我', 'hu.wen@gmail.com', 'one-mail 迁移评审', '一致，照 one-mail 的来。另外中栏顶部的搜索入口保持 Ctrl K。', '2026-11-28 10:40'),
        msg(3, 'in', 'Lin Zhao', 'lin.zhao@acme.dev', 'Re: one-mail 迁移评审', '收到。还有一件事：写信面板用独立窗口还是抽屉？我倾向抽屉，因为 Huhu 是单窗口工作台。', '2026-11-30 18:05'),
        msg(4, 'in', 'Lin Zhao', 'lin.zhao@acme.dev', '周五发布窗口', '发布窗口定在周五 14:00（台北时间），请确认三个平台的安装包都已经上传。', '2026-11-30 19:30'),
      ] },
      { id: 'c2', acc: 1, people: [{ name: 'GitHub', email: 'notifications@github.com' }], unread: 1, messages: [msg(5, 'in', 'GitHub', 'notifications@github.com', '[huhu] CI 通过：界面修复原型', 'Workflow "prototype-check" 在 main 分支通过。查看详情：https://example.invalid/run/1', '2026-11-30 16:22')] },
      { id: 'c3', acc: 2, people: [{ name: 'Amy Chen', email: 'amy.chen@studio.example' }, { name: 'Ben', email: 'ben@studio.example' }], isGroup: true, unread: 0, messages: [msg(6, 'in', 'Amy Chen', 'amy.chen@studio.example', '周末聚餐', '周六晚上 7 点，信义区那家新开的店，Ben 订位。要带朋友的话提前说一声。', '2026-11-29 21:10'), msg(7, 'out', '我', 'wen.hu@outlook.com', '周末聚餐', '我可以，带一位朋友。', '2026-11-29 21:30')] },
      { id: 'c4', acc: 2, people: [{ name: '台北捷运', email: 'service@metro.example' }], unread: 0, messages: [msg(8, 'in', '台北捷运', 'service@metro.example', '电子发票通知', '您 11 月的乘车电子发票已开立，共 22 笔，合计 NT$ 396。', '2026-11-25 08:00')] },
      { id: 'c5', acc: 3, people: [{ name: 'Server Monitor', email: 'alerts@wen-lab.example' }], unread: 3, messages: [msg(9, 'in', 'Server Monitor', 'alerts@wen-lab.example', '磁盘使用率 87%', '主机 build-02 的 /var 使用率已达到 87%，建议清理旧的构建缓存。', '2026-11-30 09:00'), msg(10, 'in', 'Server Monitor', 'alerts@wen-lab.example', '磁盘使用率 91%', '主机 build-02 的 /var 使用率已达到 91%。', '2026-11-30 14:00')] },
      { id: 'c6', acc: 1, people: [{ name: '王小美', email: 'xiaomei.wang@mail.example' }], unread: 0, messages: [msg(11, 'in', '王小美', 'xiaomei.wang@mail.example', '照片', '上次拍的照片整理好了，放在共享相册里，链接稍后发你。', '2026-11-12 11:00')] },
    ],
    outbox: [{ id: 'o1', to: 'lin.zhao@acme.dev', subject: 'Re: 周五发布窗口', state: '发送失败：SMTP 连接超时', body: '已确认，三个安装包都上传完毕。' }, { id: 'o2', to: 'amy.chen@studio.example', subject: '周末聚餐', state: '等待发送', body: '谢谢订位。' }],
  });
  const rel = (at) => { const d = at.slice(0, 10), t = at.slice(11); return d === '2026-11-30' ? t : d === '2026-11-29' ? '昨天' : d.slice(5).replace('-', '/'); };
  const hue = (str) => { let n = 0; for (const c of str) n = (n * 31 + c.charCodeAt(0)) % 8; return n + 1; };
  const avatar = (name, size, group) => h('span', { class: 'hu-avatar', 'data-c': hue(name), style: { '--tag-bg': 'var(--tag-' + hue(name) + '-bg)', '--tag-fg': 'var(--tag-' + hue(name) + '-text)', width: (size || 36) + 'px', height: (size || 36) + 'px', fontSize: ((size || 36) * 0.4) + 'px' }, 'aria-hidden': 'true' }, group ? icon('users', (size || 36) * 0.5) : name.slice(0, 1).toUpperCase());
  const label = (c) => c.people.map((p) => p.name).join('、');
  const emails = (c) => c.people.map((p) => p.email).join(', ');

  function render(root, ctx) {
    const s = ctx.state, redo = ctx.rerender, acc = (id) => s.accounts.find((a) => a.id === id);
    const filt = (c) => { const last = c.messages[c.messages.length - 1].at.slice(0, 10); return s.filter === 'all' || (s.filter === 'today' && last === '2026-11-30') || (s.filter === 'week' && last >= '2026-11-24') || (s.filter === 'month' && last >= '2026-11-01') || (s.filter === 'older' && last < '2026-11-01'); };
    const list = s.hasAccounts ? s.convs.filter((c) => (s.selAcc === 'all' || c.acc === s.selAcc) && filt(c) && (!s.q || (label(c) + emails(c)).includes(s.q))).sort((a, b) => b.messages[b.messages.length - 1].at.localeCompare(a.messages[a.messages.length - 1].at)) : [];
    const cur = s.convs.find((c) => c.id === s.sel);
    const unreadOf = (id) => s.convs.filter((c) => c.acc === id).reduce((n, c) => n + c.unread, 0);

    /* ---------- 对话框 ---------- */
    function addAccount() {
      const kind = h('select', { class: 'hu-select' }, Object.entries(PROV).map(([k, l]) => h('option', { value: k }, l))), addr = h('input', { class: 'hu-input', type: 'email', placeholder: 'name@example.com', autocomplete: 'email' }), pw = h('input', { class: 'hu-input', type: 'password', placeholder: '授权码或应用专用密码', autocomplete: 'off' });
      const fAddr = Kit.field({ label: '邮箱地址', control: addr, required: true }), fPw = Kit.field({ label: '授权码', control: pw, required: true, hint: '多数邮箱需要在网页设置里生成授权码，不是登录密码。' });
      const adv = [h('div', { class: 'hu-field-row' }, Kit.field({ label: 'IMAP 服务器', control: h('input', { class: 'hu-input', placeholder: 'imap.example.com' }) }), Kit.field({ label: '端口', control: h('input', { class: 'hu-input', value: '993' }) })), h('div', { class: 'hu-field-row' }, Kit.field({ label: 'SMTP 服务器', control: h('input', { class: 'hu-input', placeholder: 'smtp.example.com' }) }), Kit.field({ label: '端口', control: h('input', { class: 'hu-input', value: '465' }) }))];
      const advHost = h('div', { hidden: true }, adv);
      const oauth = () => kind.value === 'gmail' || kind.value === 'outlook';
      const sync = () => { fPw.hidden = oauth(); advHost.hidden = kind.value !== 'custom'; api.primary.textContent = oauth() ? '使用 ' + (kind.value === 'gmail' ? 'Google' : 'Microsoft') + ' 登录' : '测试并保存'; };
      const api = Kit.dialog({ title: '添加邮箱', main: [Kit.field({ label: '邮箱类型', control: kind }), fAddr, fPw, advHost], primary: { label: '测试并保存', onSubmit: async (d) => {
        fAddr.setError(''); fPw.setError('');
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(addr.value.trim())) { fAddr.setError('请填写正确的邮箱地址'); addr.focus(); return false; }
        if (!oauth() && !pw.value) { fPw.setError('请填写授权码'); pw.focus(); return false; }
        d.setNote(oauth() ? '正在等待浏览器授权…' : '正在测试连接…');
        await new Promise((r) => setTimeout(r, 1100));
        if (App.flags.mailAuthFail) { d.setNote(''); fAddr.setError('认证失败：用户名或授权码不正确，请核对后重试。'); return false; }
        s.accounts.push({ id: s.nextId++, kind: kind.value, address: addr.value.trim() }); s.hasAccounts = true; if (!s.convs.length) s.convs = seed().convs; redo(); Kit.toast('已添加 ' + addr.value.trim() + '，正在同步…');
      } } });
      kind.addEventListener('change', sync); sync();
    }
    function compose(prefill) {
      prefill = prefill || {};
      const from = h('select', { class: 'hu-select' }, s.accounts.map((a) => h('option', { value: a.id }, a.address))), to = h('input', { class: 'hu-input', placeholder: 'name@example.com，多个用逗号分隔', value: prefill.to || '' }), cc = h('input', { class: 'hu-input', placeholder: '抄送（可选）' }), subj = h('input', { class: 'hu-input', placeholder: '主题', value: prefill.subject || '' }), body = h('textarea', { class: 'hu-input', rows: 9, placeholder: '写点什么…' }, prefill.body || '');
      const files = []; const fileRow = h('div', { class: 'mod-row', style: { flexWrap: 'wrap' } });
      const drawFiles = () => fill(fileRow, h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => { files.push('报价单-' + (files.length + 1) + '.pdf'); drawFiles(); } }, icon('paperclip', 13), '添加附件'), files.map((f, i) => h('span', { class: 'hu-chip' }, f, h('button', { type: 'button', 'aria-label': '移除 ' + f, onclick: () => { files.splice(i, 1); drawFiles(); } }, icon('x', 12))))); drawFiles();
      const fTo = Kit.field({ label: '收件人', control: to, required: true }), fSub = Kit.field({ label: '主题', control: subj });
      const dirty = () => to.value || subj.value || body.value || files.length;
      const api = Kit.dialog({ title: '写邮件', wide: true, main: [Kit.field({ label: '发件邮箱', control: from }), fTo, fSub, Kit.field({ label: '正文', control: body }), fileRow], advanced: [Kit.field({ label: '抄送', control: cc })], advancedLabel: '抄送', foot: h('button', { type: 'button', class: 'hu-btn is-ghost', onclick: () => { s.outbox.push({ id: 'o' + s.nextId++, to: to.value || '（未填写）', subject: subj.value || '（无主题）', state: '草稿', body: body.value }); api.el.dataset.saved = '1'; api.close('draft'); Kit.toast('已存为草稿，可在发件箱继续编辑'); } }, '存草稿'),
        primary: { label: '发送', onSubmit: async (d) => {
          const rec = to.value.split(/[,，;\s]+/).filter(Boolean); fTo.setError('');
          if (!rec.length) { fTo.setError('请填写收件人'); to.focus(); return false; }
          const bad = rec.find((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)); if (bad) { fTo.setError('「' + bad + '」不是有效的邮箱地址'); to.focus(); return false; }
          if (!subj.value.trim() && !body.value.trim()) { d.setNote('主题和正文都是空的，先写点内容。', 'danger'); return false; }
          d.setNote('正在发送…'); await new Promise((r) => setTimeout(r, 700));
          if (App.flags.sendFail) { d.setNote('发送失败：SMTP 连接超时。内容已保留，可以重试或存草稿。', 'danger'); return false; }
          const a = acc(+from.value); let c = s.convs.find((x) => x.people.length === 1 && x.people[0].email === rec[0] && rec.length === 1);
          const m = msg(s.nextId++, 'out', '我', a.address, subj.value || '（无主题）', body.value, NOW);
          if (c) c.messages.push(m); else { c = { id: 'n' + s.nextId++, acc: a.id, people: rec.map((e) => ({ name: e.split('@')[0], email: e })), isGroup: rec.length > 1, unread: 0, messages: [m] }; s.convs.unshift(c); }
          s.sel = c.id; s.selAcc = 'all'; s.filter = 'all'; redo(); Kit.toast('邮件已发送给 ' + rec.join('、'));
        } } });
      api.el.addEventListener('cancel', (e) => { if (dirty() && !api.el.dataset.discard) { e.preventDefault(); Kit.confirm({ title: '丢弃这封草稿？', danger: true, confirmLabel: '丢弃', cancelLabel: '继续编辑', message: '已填写的内容不会保存。', onConfirm: () => { api.el.dataset.discard = '1'; api.close('discard'); } }); } });
    }
    function search() {
      const q = h('input', { class: 'hu-input', placeholder: '搜索全部邮件：主题、正文、发件人', 'aria-label': '搜索全部邮件' }), res = h('div', { role: 'listbox', class: 'ml-results' }); let items = [], idx = 0;
      const draw = () => { const k = q.value.trim().toLowerCase(); items = k ? s.convs.flatMap((c) => c.messages.filter((m) => (m.subject + m.body + m.name + m.email).toLowerCase().includes(k)).map((m) => ({ c, m }))) : []; idx = Math.min(idx, Math.max(items.length - 1, 0));
        fill(res, !k ? h('div', { class: 'hu-state-row' }, '输入关键字，在所有邮箱里搜索') : !items.length ? h('div', { class: 'hu-state-row' }, '没有找到「' + q.value + '」') : [h('div', { class: 'hu-menu-head' }, items.length + ' 封邮件'), items.map((it, i) => h('button', { type: 'button', role: 'option', 'aria-selected': String(i === idx), class: 'ml-hit' + (i === idx ? ' is-on' : ''), onclick: () => pick(it) }, avatar(it.m.name, 28), h('div', { class: 'ml-hit-t' }, h('div', { class: 'hu-ellip' }, h('strong', null, it.m.subject), ' ', h('span', { class: 'hu-faint' }, it.m.name)), h('div', { class: 'hu-ellip hu-muted' }, it.m.body)), h('span', { class: 'hu-faint', style: { fontSize: 'var(--fs-meta)' } }, rel(it.m.at))))]); };
      const pick = (it) => { api.close(); s.selAcc = 'all'; s.filter = 'all'; s.sel = it.c.id; it.c.unread = 0; redo(); };
      q.addEventListener('input', draw); q.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(idx + 1, items.length - 1); draw(); } else if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(idx - 1, 0); draw(); } else if (e.key === 'Enter') { e.preventDefault(); if (items[idx]) pick(items[idx]); } });
      const api = Kit.dialog({ title: '全局搜索', main: [q, res], primary: null, noCancel: true }); draw();
    }
    function outbox() {
      const api = Kit.dialog({ title: '发件箱', main: h('div', { class: 'ml-outbox' }), primary: null, noCancel: true }); const box = api.el.querySelector('.ml-outbox');
      const draw = () => fill(box, s.outbox.length ? s.outbox.map((o) => h('div', { class: 'ml-ob' }, h('div', { class: 'hu-ellip' }, h('strong', null, o.subject), h('div', { class: 'hu-muted hu-ellip' }, '至 ' + o.to + ' · ' + o.body)), h('span', { class: 'hu-badge', 'data-tone': o.state.startsWith('发送失败') ? 'danger' : null }, o.state.split('：')[0]), h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => { s.outbox = s.outbox.filter((x) => x !== o); redo(); draw(); Kit.toast('已重新发送：' + o.subject); } }, o.state === '草稿' ? '继续编辑' : '重试'), h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '删除 ' + o.subject, onclick: () => { s.outbox = s.outbox.filter((x) => x !== o); redo(); draw(); } }, icon('trash', 14)))) : h('div', { class: 'hu-state-row', style: { minHeight: '120px' } }, '发件箱是空的')); draw();
    }
    function warnDialog(a) {
      Kit.confirm({ title: a.address + ' 需要处理', message: a.warn, confirmLabel: '重新授权', onConfirm: async () => { await new Promise((r) => setTimeout(r, 900)); delete a.warn; redo(); Kit.toast('已重新授权，开始同步'); } });
    }
    function sync(a) { s.syncing[a.id] = true; redo(); setTimeout(() => { delete s.syncing[a.id]; if (App.active === 'mail') App.rerender(); }, 1300); }
    function accMenu(a, btn) { Kit.menu(btn, [{ label: '同步', icon: 'refresh', onSelect: () => sync(a) }, { label: '编辑', icon: 'edit', onSelect: () => Kit.toast('编辑邮箱（沿用添加邮箱表单，原型不重复展示）') }, { sep: true }, { label: '删除邮箱', icon: 'trash', danger: true, onSelect: () => Kit.confirm({ title: '删除邮箱 ' + a.address + '？', danger: true, confirmLabel: '删除', message: '只删除本地缓存，不影响服务器上的邮件。', onConfirm: () => { s.accounts = s.accounts.filter((x) => x !== a); s.convs = s.convs.filter((c) => c.acc !== a.id); if (s.selAcc === a.id) s.selAcc = 'all'; if (!s.accounts.length) s.hasAccounts = false; redo(); Kit.toast('已删除 ' + a.address); } }) }]); }

    /* ---------- 左栏：账户 ---------- */
    const groups = {}; s.accounts.forEach((a) => { (groups[a.kind] = groups[a.kind] || []).push(a); });
    const accRow = (a) => h('div', { class: 'ml-acc' + (s.selAcc === a.id ? ' is-on' : '') },
      h('button', { type: 'button', class: 'ml-acc-main', 'aria-current': s.selAcc === a.id ? 'true' : null, onclick: () => { s.selAcc = a.id; s.sel = null; redo(); } }, h('span', { class: 'hu-ellip' }, a.address), a.warn ? icon('alert', 13) : null),
      unreadOf(a.id) ? h('span', { class: 'hu-badge', 'data-tone': 'accent' }, unreadOf(a.id)) : null,
      a.warn ? h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '处理 ' + a.address + ' 的问题', style: { color: 'var(--warning-text)' }, onclick: () => warnDialog(a) }, icon('info', 14)) : h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '同步 ' + a.address, onclick: () => sync(a) }, h('span', { class: s.syncing[a.id] ? 'hu-spin' : '' }, icon('refresh', 14))),
      h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm ml-acc-more', 'aria-label': a.address + ' 的更多操作', onclick: (e) => accMenu(a, e.currentTarget) }, icon('more', 14)));
    const left = h('aside', { class: 'ml-accounts', 'aria-label': '邮箱账户' },
      h('div', { class: 'mod-side-head' }, h('span', null, '邮箱'), h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '同步设置', title: '同步设置', onclick: () => Kit.toast('同步设置保持现有实现，不在本次范围') }, icon('settings', 14))),
      h('div', { class: 'mod-side-scroll' }, s.hasAccounts ? [
        h('div', { class: 'ml-acc' + (s.selAcc === 'all' ? ' is-on' : '') }, h('button', { type: 'button', class: 'ml-acc-main', 'aria-current': s.selAcc === 'all' ? 'true' : null, onclick: () => { s.selAcc = 'all'; s.sel = null; redo(); } }, icon('inbox', 14), '全部邮箱'), h('span', { class: 'hu-badge' }, s.convs.reduce((n, c) => n + c.unread, 0) + ' 未读')),
        ...Object.entries(groups).map(([k, as]) => [h('button', { type: 'button', class: 'ml-grp', 'aria-expanded': String(!s.collapsed[k]), onclick: () => { s.collapsed[k] = !s.collapsed[k]; redo(); } }, icon(s.collapsed[k] ? 'chevron-right' : 'chevron-down', 13), PROV[k]), ...(s.collapsed[k] ? [] : as.map(accRow))]),
      ] : h('div', { class: 'ml-acc-empty' }, h('div', { style: { fontWeight: 600, color: 'var(--text)' } }, '还没有邮箱'), h('div', null, '添加后，账户和文件夹会出现在这里。'))),
      h('div', { class: 'ml-left-foot' }, h('button', { type: 'button', class: 'hu-btn is-sm', onclick: addAccount }, icon('plus', 13), '添加邮箱'), h('button', { type: 'button', class: 'hu-btn is-sm is-ghost', onclick: outbox }, icon('send', 13), '发件箱', s.outbox.length ? h('span', { class: 'hu-badge', 'data-tone': 'danger', style: { height: '16px', padding: '0 5px' } }, s.outbox.length) : null)));

    /* ---------- 中栏：会话列表 ---------- */
    const filters = [['all', '全部'], ['today', '今天'], ['week', '本周'], ['month', '本月'], ['older', '更早']];
    const mid = h('section', { class: 'ml-list', 'aria-label': '会话列表' },
      h('div', { class: 'ml-list-head' },
        h('button', { type: 'button', class: 'ml-acc-btn hu-btn is-icon is-sm', 'aria-label': '切换邮箱', onclick: (e) => Kit.menu(e.currentTarget, [{ label: '全部邮箱', checked: s.selAcc === 'all', onSelect: () => { s.selAcc = 'all'; redo(); } }, ...s.accounts.map((a) => ({ label: a.address, checked: s.selAcc === a.id, onSelect: () => { s.selAcc = a.id; redo(); } }))]) }, icon('inbox', 14)),
        h('button', { type: 'button', class: 'ml-searchbtn', disabled: !s.hasAccounts, onclick: search }, icon('search', 14), h('span', { class: 'hu-ellip' }, '搜索全部邮件'), h('span', { class: 'hu-kbd' }, 'Ctrl K')),
        h('button', { type: 'button', class: 'hu-btn is-icon is-sm', 'aria-label': '新增', 'aria-haspopup': 'menu', onclick: (e) => Kit.menu(e.currentTarget, [{ label: '添加邮箱', icon: 'inbox', onSelect: addAccount }, { label: '写邮件', icon: 'edit', disabled: !s.hasAccounts, onSelect: () => compose() }], { align: 'end' }) }, icon('plus', 15))),
      h('div', { class: 'ml-chips', role: 'radiogroup', 'aria-label': '按时间筛选对话' }, filters.map(([k, l]) => h('label', { class: 'ml-chip' + (s.filter === k ? ' is-on' : '') }, h('input', { type: 'radio', name: 'mlf', class: 'hu-sr', checked: s.filter === k, onchange: () => { s.filter = k; redo(); } }), l))),
      h('div', { class: 'ml-rows mod-scroll', role: 'list' },
        !s.hasAccounts ? h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, icon('mail', 22)), h('div', { class: 'hu-empty-title' }, '添加第一个邮箱'), h('div', { class: 'hu-empty-text' }, '支持 Gmail、Outlook、QQ、163 和任意 IMAP 邮箱。'), h('button', { type: 'button', class: 'hu-btn is-primary', onclick: addAccount }, icon('plus', 14), '添加邮箱'))
        : s.loading ? Array.from({ length: 6 }, () => h('div', { class: 'ml-row', 'aria-hidden': 'true' }, h('span', { class: 'hu-skel', style: { width: '36px', height: '36px', borderRadius: '50%' } }), h('div', { style: { flex: 1, display: 'grid', gap: '6px' } }, h('span', { class: 'hu-skel', style: { height: '11px', width: '55%' } }), h('span', { class: 'hu-skel', style: { height: '9px', width: '80%' } }))))
        : !list.length ? h('p', { class: 'hu-state-row', style: { minHeight: '120px' } }, s.q ? '没有找到匹配的对话' : s.filter !== 'all' ? '该时间段暂无对话' : '暂无对话')
        : list.map((c) => { const last = c.messages[c.messages.length - 1]; return h('div', { class: 'ml-row' + (s.sel === c.id ? ' is-on' : ''), role: 'listitem' },
          h('button', { type: 'button', class: 'ml-row-btn', 'aria-current': s.sel === c.id ? 'true' : null, 'aria-label': emails(c), 'data-fk': 'cv-' + c.id, onclick: () => { s.sel = c.id; c.unread = 0; s.replyTo = null; redo(); } }),
          h('span', { class: 'ml-av' }, avatar(c.people[0].name, 36, c.isGroup), c.unread ? h('span', { class: 'ml-unread', 'aria-label': c.unread + ' 条未读' }, c.unread) : null),
          h('div', { class: 'ml-row-t' }, h('div', { class: 'mod-row' }, h('span', { class: 'hu-ellip', style: { fontWeight: c.unread ? 600 : 500, flex: 1 } }, label(c)), h('time', { class: 'hu-faint', style: { fontSize: 'var(--fs-meta)' }, title: last.at }, rel(last.at))), h('div', { class: 'hu-ellip hu-muted', style: { fontSize: 'var(--fs-meta)' } }, last.body))); })));

    /* ---------- 右栏：会话 ---------- */
    let sendErr = '';
    function pane() {
      if (!cur || !s.hasAccounts) return h('div', { class: 'ml-pane-empty' }, h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon', style: { width: '64px', height: '64px' } }, icon('message', 30)), h('div', { class: 'hu-empty-text' }, s.hasAccounts ? '选择一个人，继续交流' : '添加邮箱后，在这里阅读和回复邮件'), s.hasAccounts ? h('button', { type: 'button', class: 'hu-btn', onclick: () => compose() }, '发起对话') : null));
      const body = h('textarea', { class: 'hu-input ml-input', rows: 2, 'data-fk': 'ml-body', placeholder: s.replyTo ? '回复 ' + s.replyTo.name + '…' : '回复…（Ctrl+Enter 发送）', 'aria-label': '回复内容' });
      const err = h('div', { class: 'hu-alert', 'data-tone': 'danger', role: 'alert', hidden: true }, h('span', { class: 'hu-grow' }), h('button', { type: 'button', class: 'hu-btn is-sm', onclick: () => send() }, '重试'));
      let sending = false;
      const sendBtn = h('button', { type: 'button', class: 'hu-btn is-primary', onclick: () => send() }, icon('send', 14), '发送');
      async function send() {
        const t = body.value.trim(); if (!t || sending) return; sending = true; sendBtn.disabled = true; err.hidden = true;
        await new Promise((r) => setTimeout(r, 600));
        if (App.flags.sendFail) { sending = false; sendBtn.disabled = false; err.hidden = false; err.querySelector('.hu-grow').textContent = '发送失败：SMTP 连接超时。内容已保留，可以重试。'; return; }
        const a = acc(cur.acc); cur.messages.push(msg(s.nextId++, 'out', '我', a ? a.address : '', cur.messages[cur.messages.length - 1].subject.replace(/^Re: /, ''), t, NOW)); s.replyTo = null; redo(); Kit.toast('已发送');
      }
      body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });
      let lastSubj = null;
      const msgs = cur.messages.map((m) => { const out = m.dir === 'out', div = lastSubj !== m.subject ? h('div', { class: 'ml-subj' }, h('span', { class: 'ml-subj-l' }), h('span', { class: 'hu-ellip' }, m.subject || '无主题'), h('span', { class: 'ml-subj-l' })) : null; lastSubj = m.subject;
        return h('div', null, div, h('article', { class: 'ml-msg' + (out ? ' is-out' : ''), 'data-message-id': m.id }, avatar(out ? '我' : m.name, 36), h('div', { class: 'ml-msg-c' }, h('div', { class: 'ml-msg-from' }, m.name + (out ? '' : ' · ' + m.email)), h('div', { class: 'ml-bubble', tabindex: 0, 'aria-label': '邮件：' + m.subject }, h('div', { class: 'ml-bubble-t' }, m.body), h('div', { class: 'ml-bubble-f' }, h('button', { type: 'button', class: 'hu-btn is-sm is-icon', 'aria-label': '回复', title: '回复', onclick: () => { s.replyTo = m; redo(); queueMicrotask(() => { const b = document.querySelector('[data-fk=ml-body]'); if (b) b.focus(); }); } }, icon('reply', 14)), h('button', { type: 'button', class: 'hu-btn is-sm is-icon', 'aria-label': '复制邮件内容', title: '复制邮件内容', onclick: () => Kit.toast('已复制邮件内容', { duration: 1500 }) }, icon('copy', 14)), h('button', { type: 'button', class: 'hu-btn is-sm is-icon', 'aria-label': '显示原文', title: '显示原文', onclick: () => Kit.dialog({ title: '邮件原文', wide: true, main: h('pre', { class: 'hu-mono', style: { margin: 0, whiteSpace: 'pre-wrap', maxHeight: '50dvh', overflow: 'auto' } }, 'From: ' + m.name + ' <' + m.email + '>\nSubject: ' + m.subject + '\nDate: ' + m.at + '\n\n' + m.body), primary: null, noCancel: true }) }, icon('code', 14)), h('time', { class: 'hu-faint', style: { marginLeft: 'auto', fontSize: 'var(--fs-meta)' }, title: m.at }, rel(m.at))))))); });
      return h('section', { class: 'ml-pane', 'aria-label': '会话' },
        h('header', { class: 'ml-pane-head' }, h('div', { class: 'hu-ellip', style: { flex: 1, fontWeight: 600 }, title: emails(cur) }, emails(cur)), h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '查看参与者', title: '查看参与者', onclick: () => Kit.dialog({ title: '参与者', main: h('div', { style: { display: 'grid', gap: '8px' } }, cur.people.map((p) => h('div', { class: 'mod-row' }, avatar(p.name, 32), h('div', null, h('div', { style: { fontWeight: 500 } }, p.name), h('div', { class: 'hu-muted' }, p.email))))), primary: null, noCancel: true }) }, icon('users', 16))),
        h('div', { class: 'ml-scroll mod-scroll' }, h('div', { class: 'ml-scroll-in' }, msgs)),
        h('div', { class: 'ml-composer' }, err, s.replyTo ? h('div', { class: 'hu-summary' }, icon('reply', 13), h('span', { class: 'hu-ellip', style: { flex: 1 } }, '引用回复：' + s.replyTo.name + ' · ' + s.replyTo.body.slice(0, 40)), h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '取消引用', onclick: () => { s.replyTo = null; redo(); } }, icon('x', 13))) : null,
          h('div', { class: 'ml-composer-row' }, body, h('div', { class: 'ml-composer-btns' }, h('button', { type: 'button', class: 'hu-btn is-icon', 'aria-label': '更多选项', onclick: (e) => Kit.menu(e.currentTarget, [{ label: '回复全部', checked: s.replyAll, onSelect: () => { s.replyAll = !s.replyAll; redo(); } }, { label: '新话题…', icon: 'edit', onSelect: () => compose({ to: cur.people.map((p) => p.email).join(', ') }) }, { label: '在写信窗口中打开', icon: 'external', onSelect: () => compose({ to: cur.people.map((p) => p.email).join(', '), subject: 'Re: ' + cur.messages[cur.messages.length - 1].subject.replace(/^Re: /, ''), body: body.value }) }], { align: 'end' }) }, icon('more', 16)), sendBtn))));
    }
    fill(root, h('div', { class: 'ml' }, left, mid, h('div', { class: 'ml-right' }, pane())));
    const sc = root.querySelector('.ml-scroll'); if (sc) sc.scrollTop = sc.scrollHeight;
  }

  App.register({
    id: 'mail', title: '邮件', icon: 'mail', state: seed, render,
    flags: [{ key: 'mailAuthFail', label: '添加邮箱时认证失败' }, { key: 'sendFail', label: '发送失败（SMTP 超时，保留内容可重试）' }],
    steps: [
      { text: '三栏：左侧账户（按厂商分组、可折叠、未读数、同步按钮）/ 中栏会话列表（搜索入口、时间筛选、头像未读角标）/ 右栏 IM 式会话（M1）' },
      { text: '点一个会话：未读清零；悬停气泡出现 回复/复制/显示原文；底部回复框 Ctrl+Enter 发送，消息立即出现并更新列表摘要' },
      { text: '中栏“＋”→ 写邮件：收件人留空提交看错误；填好发送后会话出现在最上面。关闭有内容的草稿会先确认', run: (c) => { document.querySelector('.ml-list-head .hu-btn.is-icon[aria-label=新增]').click(); } },
      { text: '点“搜索全部邮件”（或 Ctrl K）：输入 发布 或 磁盘，方向键选择，Enter 打开所在会话' },
      { text: '场景“没有邮箱”：三栏骨架保留，中栏显示“添加第一个邮箱”；点它走添加邮箱流程（勾选“认证失败”可看错误与保留输入）' },
    ],
    scenes: [{ label: '默认', run: (c) => { Object.assign(c.state, seed()); } }, { label: '没有邮箱', run: (c) => { Object.assign(c.state, seed()); c.state.hasAccounts = false; c.state.accounts = []; c.state.convs = []; c.state.sel = null; } }, { label: '加载中', run: (c) => { c.state.loading = true; } }, { label: '恢复', run: (c) => { c.state.loading = false; } }, { label: '有问题的邮箱', run: (c) => { c.state.selAcc = 3; c.state.sel = 'c5'; } }],
  });
})();
