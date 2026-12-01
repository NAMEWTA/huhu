/* 知识库：侧栏（文件树/标签）、顶部“全部资料 / 记忆 / Wiki”切换、文档视图（笔记属性 + 正文 + 记住所选）。 */
(function () {
  'use strict';
  const M = window.M; const h = M.h; const K = window.Kit;

  M.viewKnowledge = function viewKnowledge(root) {
    const u = M.S.ui;
    const pane = h('div', { class: 'mod-pane kn-pane' });
    pane.append(head());
    if (u.banner) pane.append(h('div', { class: 'kn-banner' }, M.alert(u.banner.tone, h('span', null, h('strong', null, u.banner.title + '：'), u.banner.text), h('span', { class: 'mem-row-actions' }, u.banner.action ? M.btn(u.banner.action.label, { sm: true, onclick: () => { const q = (M.S.quarantine || []).slice(-1)[0]; u.mode = 'memory'; u.memTab = 'list'; u.banner = null; u.memShowForgotten = true; u.forgetReport = q ? q.memId : null; u.detailOpen = true; M.render(); } }) : null, M.btn('关闭', { sm: true, ghost: true, onclick: () => { u.banner = null; M.render(); } })))));
    const body = h('div', { class: 'kn-body-host' });
    if (u.mode === 'all') body.append(viewNote());
    else if (!M.principal().memory) body.append(h('div', { class: 'hu-page' }, M.empty('lock', '没有访问记忆的权限', '当前主体未被授予知识库记忆。可见的普通笔记不受影响；这里不会显示任何记忆的标题、片段或数量。')));
    else if (!M.S.vault.enabled) body.append(h('div', { class: 'hu-page' }, M.empty('brain', '尚未启用知识库记忆', '启用后，已确认的记忆以 Markdown 保存在你的 Vault 中，可编辑、可备份。启用前会先盘点同名目录，取消不改动任何文件。', M.btn('启用记忆…', { primary: true, write: true, onclick: () => M.dlgEnable(), fk: 'enable' }))));
    else if (u.mode === 'memory') body.append(M.viewMemory());
    else body.append(M.viewWiki());
    pane.append(body);
    root.append(h('div', { class: 'mod-split kn-split', style: '--side-w:260px' }, sidebar(), pane));
  };

  /* ---------- 顶部切换 ---------- */
  function head() {
    const u = M.S.ui; const pend = M.S.vault.enabled && M.principal().memory ? M.pending().length : 0;
    const plan = M.S.plan;
    const planState = plan.deleted ? '计划已删除' : plan.paused ? '计划已暂停' : '计划运行中';
    return h('div', { class: 'kn-head' },
      M.tabs([{ id: 'all', label: '全部资料', icon: 'layers' }, { id: 'wiki', label: 'Wiki', icon: 'wiki', count: M.wikiCounts().stale || null, tone: 'accent' }, { id: 'memory', label: '记忆', icon: 'brain', count: pend || null, tone: 'accent' }], u.mode, (id, focus) => { u.mode = id; M.render(); if (focus) { const t = document.querySelector(`[data-fk="mode-${id}"]`); if (t) t.focus(); } }, '知识库视图', 'mode'),
      h('span', { class: 'hu-grow' }),
      u.mode === 'memory' && M.S.vault.enabled && M.principal().memory ? h('button', { type: 'button', class: 'kn-plan', title: '整理计划由自动化中心管理', onclick: () => { u.autoFocus = true; M.go('automations'); }, 'data-fk': 'plan-link' }, M.icon('refresh', 13), h('span', null, `整理：${planState}`), M.icon('external', 12)) : null);
  }

  /* ---------- 侧栏 ---------- */
  function sidebar() {
    const u = M.S.ui;
    const cats = [['files', '文件', 'folder'], ['starred', '星标', 'star'], ['daily', '日记', 'calendar'], ['tags', '标签', 'hash'], ['archives', '档案', 'archive']];
    const head = h('div', { class: 'mod-side-head' }, h('span', null, '文件资源管理器'),
      h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '新建笔记', title: '新建笔记（本原型不演示）', disabled: true }, M.icon('plus', 14)));
    const search = h('div', { class: 'kn-side-search' }, h('div', { class: 'hu-search' }, M.icon('search', 14), h('input', { class: 'hu-input', type: 'search', placeholder: '搜索文件名、标签…', 'aria-label': '搜索文件', value: u.treeQuery || '', 'data-fk': 'tree-q', oninput: (e) => { u.treeQuery = e.target.value; M.render(); } })));
    const catBar = h('div', { class: 'kn-cats', role: 'group', 'aria-label': '资料分类' }, cats.map(([id, t, ic]) => h('button', { type: 'button', 'aria-pressed': String(u.cat === id), 'data-fk': 'cat-' + id, onclick: () => { u.cat = id; M.render(); } }, M.icon(ic, 16), h('span', null, t))));
    const scroll = h('div', { class: 'mod-side-scroll', 'data-scroll': 'tree' });
    if (u.cat === 'files') scroll.append(...tree());
    else if (u.cat === 'tags') scroll.append(...tagsView());
    else scroll.append(h('div', { class: 'mod-note kn-side-note' }, u.cat === 'starred' ? (M.S.notes.filter((n) => n.starred).length ? M.S.notes.filter((n) => n.starred).map((n) => fileRow({ path: n.path, name: n.path.split('/').pop() }, 0)) : '还没有星标笔记') : '本原型只演示“文件”与“标签”两类，其余沿用现有知识库。'));
    return h('aside', { class: 'mod-side kn-side', 'aria-label': '知识库侧栏' }, head, search, catBar, scroll);
  }

  function tree() {
    const u = M.S.ui; const q = (u.treeQuery || '').trim().toLowerCase();
    const entries = M.allPaths().filter((e) => !q || e.path.toLowerCase().includes(q) || (M.noteByPath(e.path) && M.tagsOf(M.noteByPath(e.path)).some((t) => t.toLowerCase().includes(q))));
    const rootNode = { dirs: {}, files: [] };
    entries.forEach((e) => { const parts = e.path.split('/'); let n = rootNode; parts.slice(0, -1).forEach((p, i) => { const path = parts.slice(0, i + 1).join('/'); n = n.dirs[p] = n.dirs[p] || { name: p, path, dirs: {}, files: [] }; }); n.files.push(Object.assign({ name: parts[parts.length - 1] }, e)); });
    const out = [h('div', { class: 'kn-tree-row is-locked' }, M.icon('chevron', 12), M.icon('folder', 15), h('span', { class: 'hu-grow' }, '.agents'), M.icon('lock', 12)), h('div', { class: 'kn-tree-row is-locked' }, M.icon('chevron', 12), M.icon('folder', 15), h('span', { class: 'hu-grow' }, '.huhu'), M.icon('lock', 12))];
    const MANAGED = ['Memories', 'Evidence', 'Wiki', 'Memory', 'SkillDrafts'];
    const walk = (n, depth) => {
      Object.values(n.dirs).sort((a, b) => a.name.localeCompare(b.name, 'zh')).forEach((d) => {
        const open = u.openDirs.has(d.path) || !!q; const managed = depth === 0 && MANAGED.includes(d.name) && M.S.vault.enabled;
        out.push(h('div', { class: 'kn-tree-row' + (managed ? ' is-managed' : ''), role: 'treeitem', tabindex: '0', 'aria-expanded': String(open), 'data-fk': 'dir-' + d.path, style: `--d:${depth}`, onclick: () => { if (u.openDirs.has(d.path)) u.openDirs.delete(d.path); else u.openDirs.add(d.path); M.render(); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } } }, h('span', { class: 'kn-chev' + (open ? ' is-open' : '') }, M.icon('chevron', 12)), M.icon(open ? 'folder' : 'folder', 15), h('span', { class: 'hu-grow hu-ellip' }, d.name), managed ? h('span', { class: 'kn-lock', title: '由记忆服务维护，请勿直接改文件名或目录' }, M.icon('lock', 12)) : null));
        if (open) walk(d, depth + 1);
      });
      n.files.sort((a, b) => a.name.localeCompare(b.name, 'zh')).forEach((f) => out.push(fileRow(f, depth)));
    };
    walk(rootNode, 0);
    if (!entries.length) out.push(h('div', { class: 'mod-note kn-side-note' }, '没有匹配的文件'));
    if (M.S.quarantine && M.S.quarantine.length) out.push(...M.S.quarantine.map((qf) => h('div', { class: 'kn-tree-row is-quarantine', style: '--d:0', title: qf.reason }, M.icon('ban', 15), h('span', { class: 'hu-grow hu-ellip' }, qf.path.split('/').pop()), h('span', { class: 'hu-badge', 'data-tone': 'danger' }, '已隔离'))));
    return out;
  }

  function fileRow(f, depth) {
    const u = M.S.ui; const sel = u.mode === 'all' && u.file === f.path;
    const row = h('div', { class: 'kn-tree-row is-file' + (sel ? ' is-selected' : '') + (f.managed ? ' is-managed' : ''), role: 'treeitem', tabindex: '0', 'aria-selected': String(sel), 'data-fk': 'file-' + f.path, style: `--d:${depth}`, onclick: (e) => { if (e.target.closest('.kn-more')) return; u.file = f.path; u.mode = 'all'; u.highlight = null; M.render(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); } } },
      h('span', { class: 'kn-chev' }), M.icon('file', 15), h('span', { class: 'hu-grow hu-ellip' }, f.name.replace(/\.md$/, '')), f.flag === 'broken' ? M.badge('坏 MD', 'danger') : null, f.managed ? h('span', { class: 'kn-lock', title: '由记忆服务维护' }, M.icon('lock', 12)) : null,
      h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm kn-more', 'aria-label': '更多操作：' + f.name, onclick: (e) => fileMenu(e.currentTarget, f) }, M.icon('more', 14)));
    return row;
  }
  function fileMenu(anchor, f) {
    const items = [];
    if (!f.managed) items.push({ label: '删除…（移到系统回收站）', icon: 'trash', danger: true, disabled: !M.canWrite(), onSelect: () => confirmDelete(f.path) });
    else if (f.memId) items.push({ label: '用“遗忘”删除这条记忆…', icon: 'trash', danger: true, disabled: !M.canWrite(), onSelect: () => M.dlgForget(f.memId) }, { label: '在记忆列表中打开', icon: 'brain', onSelect: () => M.openMemory(f.memId) });
    else items.push({ label: '受管文件由记忆服务维护', disabled: true });
    K.menu(anchor, items);
  }
  function confirmDelete(path) {
    K.confirm({ title: `删除“${path.split('/').pop()}”？`, message: '将移到系统回收站。系统可能改为永久删除（例如文件过大或没有回收站），那时会先让你再确认一次。', confirmLabel: '移到回收站', danger: true, onConfirm: () => { M.deleteNote(path); M.toast('已移到系统回收站（可在“演示 · 系统回收站”里模拟还原）', { duration: 3200 }); M.render(); } });
  }

  function tagsView() {
    const u = M.S.ui;
    const tagged = M.S.notes.map((n) => ({ n, tags: M.tagsOf(n) })).filter((x) => x.tags.length);
    const all = [...new Set(tagged.flatMap((x) => x.tags))].sort((a, b) => a.localeCompare(b, 'zh'));
    if (!tagged.length) return [h('div', { class: 'hu-empty kn-side-empty' }, h('div', { class: 'hu-empty-title' }, '还没有带标签的笔记'), h('div', { class: 'hu-empty-text' }, '在笔记属性里添加 tags。正文里的 # 只是普通字符，不会成为标签。'))];
    const chips = h('div', { class: 'kn-tagbar', role: 'group', 'aria-label': '标签' }, h('button', { type: 'button', class: 'hu-chip kn-chipbtn', 'aria-pressed': String(!u.tagFilter), onclick: () => { u.tagFilter = null; M.render(); } }, '全部标签'), all.map((t) => h('button', { type: 'button', class: 'hu-chip kn-chipbtn', 'aria-pressed': String(u.tagFilter === t), onclick: () => { u.tagFilter = t; M.render(); } }, '# ' + t)));
    const rows = tagged.filter((x) => !u.tagFilter || x.tags.includes(u.tagFilter)).map(({ n, tags }) => h('div', { class: 'kn-tree-row is-file' + (u.file === n.path && u.mode === 'all' ? ' is-selected' : ''), role: 'button', tabindex: '0', style: '--d:0', onclick: () => { u.file = n.path; u.mode = 'all'; M.render(); }, onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.click(); } }, M.icon('file', 15), h('span', { class: 'hu-ellip' }, n.path.split('/').pop().replace(/\.md$/, '')), h('span', { class: 'kn-rowtags' }, tags.map((t, i) => h('span', { class: 'hu-tag', 'data-c': String(((t.length + i) % 7) + 1) }, t)))));
    return [chips, ...rows, h('div', { class: 'mod-note kn-side-note' }, '只列出 YAML tags 有值的笔记。')];
  }

  /* ---------- 文档视图 ---------- */
  function viewNote() {
    const u = M.S.ui;
    const note = u.file ? (M.noteByPath(u.file) || M.virtualNote(u.file)) : null;
    if (!note) return h('div', { class: 'hu-page' }, M.empty('file', '没有打开的文件', '从左侧文件树选择一篇笔记。'));
    const managed = !!note.managed; const mem = note.memId ? M.memById(note.memId) : null;
    const memsFrom = Object.values(M.S.evidence).filter((e) => e.kind === 'note' && e.path === note.path).map((e) => M.S.memories.find((m) => m.sources.includes(e.id) && m.status !== 'forgotten')).filter(Boolean);
    const doc = h('div', { class: 'kn-doc' });
    if (note.attachment) { /* 附件：只显示预览占位与来源侧栏 */ }
    const crumbs = note.path.split('/');
    const bar = h('div', { class: 'kn-docbar' },
      h('div', { class: 'kn-crumb' }, M.icon('file', 14), crumbs.map((c, i) => [i ? h('span', { class: 'mem-muted' }, '/') : null, h('span', { class: i === crumbs.length - 1 ? 'kn-crumb-last' : 'mem-muted' }, c)])),
      managed ? M.badge('受管文件', 'accent', '由记忆服务维护') : null,
      h('span', { class: 'hu-grow' }),
      h('div', { class: 'hu-segmented', role: 'group', 'aria-label': '编辑模式' }, [['rich', '富文本'], ['source', '源码'], ['read', '阅读']].map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String((u.fileMode || 'rich') === id), onclick: () => { u.fileMode = id; M.render(); } }, t))),
      managed || note.attachment ? null : M.btn('记住…', { icon: 'brain', write: true, fk: 'remember-btn', title: '把选中的文字（或手动输入）记成一条记忆', onclick: () => M.dlgRemember({ statement: M.lastSel && M.lastSel.path === note.path ? M.lastSel.text : '', source: { path: note.path, quote: M.lastSel && M.lastSel.path === note.path ? M.lastSel.text : '' } }) }),
      h('button', { type: 'button', class: 'hu-btn is-ghost is-icon', 'aria-label': u.inspector ? '收起检查器' : '展开检查器', 'aria-pressed': String(!!u.inspector), onclick: () => { u.inspector = !u.inspector; M.render(); } }, M.icon('panel', 16)));
    doc.append(bar);
    const scroller = h('div', { class: 'kn-docscroll', 'data-scroll': 'doc' });
    const col = h('div', { class: 'kn-col' });
    if (note.broken) col.append(M.alert('danger', h('span', null, h('strong', null, 'YAML 无法解析：'), '该文件的 frontmatter 有语法错误，已隔离，不会被接纳为记忆。请在源码模式中修复。'), M.btn('在源码中修复', { sm: true, onclick: () => { u.fileMode = 'source'; M.render(); } })));
    if (mem && mem.pendingEdit) col.append(M.alert('warning', h('span', null, h('strong', null, '文件有尚未接纳的修改：'), `${Object.keys(mem.pendingEdit).join('、')}。接纳前记忆服务仍使用 r${M.cur(mem).rev}，外部编辑不会静默提权。`), h('span', { class: 'mem-row-actions' }, M.btn('接纳为新修订', { sm: true, primary: true, write: true, onclick: () => { const c = M.cur(mem); c.supersededAt = M.NOW; mem.revisions.push(Object.assign({}, c, { rev: c.rev + 1, recordedAt: M.NOW, supersededAt: null, via: '外部编辑接纳', reason: '笔记属性修改', trimmedAt: null, validTo: null })); mem.pendingEdit = null; M.toast('已接纳为新修订', { duration: 2000 }); M.render(); } }), M.btn('放弃修改', { sm: true, onclick: () => { mem.pendingEdit = null; mem.tags = []; M.render(); } }))));
    if (note.attachment) col.append(h('div', { class: 'kn-attach' }, M.icon('file', 28), h('strong', null, note.path.split('/').pop()), h('div', { class: 'mem-muted' }, `${note.size} · 附件预览沿用现有查看器（本原型不演示），右侧显示它在知识库中的状态。`)));
    else if ((u.fileMode || 'rich') === 'source') col.append(sourceView(note));
    else {
      col.append(propPanel(note));
      col.append(h('h1', { class: 'kn-title' }, (note.props.find((p) => p[0] === 'title') || [0, note.path])[1]));
      col.append(bodyView(note));
    }
    scroller.append(col); doc.append(scroller);
    const wrap = h('div', { class: 'kn-docwrap' + (u.inspector ? ' has-inspector' : '') }, doc);
    if (u.inspector) wrap.append(inspector(note, memsFrom));
    return wrap;
  }

  function sourceView(note) {
    const yaml = ['---', ...note.props.map(([k, v]) => Array.isArray(v) ? `${k}:\n${v.map((x) => '  - ' + x).join('\n')}` : `${k}: ${v}`), '---'].join('\n');
    return h('pre', { class: 'kn-source hu-mono', tabindex: '0', 'aria-label': 'Markdown 源码' }, yaml + '\n\n' + note.body.map((b) => (b.t === 'h1' ? '# ' : b.t === 'h2' ? '## ' : b.t === 'li' ? '- ' : '') + b.x).join('\n'));
  }

  /* ---------- 笔记属性（Obsidian 式，位于正文上方）---------- */
  function propPanel(note) {
    const u = M.S.ui; const managed = !!note.managed; const editable = M.canWrite() || !managed; // 普通笔记可编辑
    const mem = note.memId ? M.memById(note.memId) : null;
    const panel = h('section', { class: 'kn-props', 'aria-label': '笔记属性' }, h('h2', { class: 'kn-props-title' }, '笔记属性'));
    const rows = h('div', { class: 'kn-prop-rows' }); panel.append(rows);
    const iconOf = (k) => (k === 'tags' ? 'tag' : k === 'title' ? 'text' : k === 'huhu' || k === 'memory' ? 'database' : 'list');
    note.props.forEach(([k, v, opt]) => {
      const ro = (opt && opt.ro) || (!M.noteByPath(note.path) && !M.canWrite()) || M.S.vault.readOnly;
      const row = h('div', { class: 'kn-prop' + (ro ? ' is-ro' : ''), 'data-key': k });
      row.append(h('div', { class: 'kn-prop-key' }, M.icon(iconOf(k), 15), h('span', null, k)));
      const val = h('div', { class: 'kn-prop-val' });
      if (k === 'tags' || Array.isArray(v)) {
        const arr = Array.isArray(v) ? v : [v];
        arr.forEach((t, i) => val.append(h('span', { class: 'hu-tag', 'data-c': String(((String(t).length + i) % 7) + 1) }, t, ro ? null : h('button', { type: 'button', 'aria-label': '移除标签 ' + t, onclick: () => { const next = arr.filter((x) => x !== t); M.setProp(note.path, k, next); M.render(); } }, M.icon('x', 10)))));
        if (!ro) val.append(h('input', { class: 'kn-prop-input is-tag', placeholder: arr.length ? '添加' : '没有值，输入后回车添加', 'aria-label': '添加标签', 'data-fk': 'tag-add', onkeydown: (e) => { if (e.key === 'Enter' && e.target.value.trim()) { e.preventDefault(); M.setProp(note.path, k, [...arr, e.target.value.trim().replace(/^#/, '')]); M.render(); } } }));
        else if (!arr.length) val.append(h('span', { class: 'mem-muted' }, '没有值'));
      } else if (ro) {
        val.append(h('span', { class: 'hu-mono kn-prop-ro' }, String(v)), h('span', { class: 'kn-prop-why' }, M.icon('lock', 12), '由记忆服务维护，只读'));
      } else {
        const show = h('button', { type: 'button', class: 'kn-prop-edit', 'data-fk': 'pv-' + k, title: '点击修改', onclick: (e) => editInline(e.currentTarget, note, k, String(v)) }, String(v) || h('span', { class: 'mem-muted' }, '没有值'));
        val.append(show);
      }
      row.append(val); rows.append(row);
    });
    if (!M.S.vault.readOnly) {
      const add = h('button', { type: 'button', class: 'kn-prop-add', 'data-fk': 'prop-add', onclick: () => addProp(panel, note) }, M.icon('plus', 14), '添加笔记属性');
      panel.append(add);
    }
    if (managed) panel.append(h('div', { class: 'kn-props-hint' }, M.icon('info', 12), 'huhu:、memory: 与治理字段只读；修改其他属性等同外部编辑，接纳前记忆服务仍使用已接纳的修订。'));
    return panel;
  }
  function editInline(btn, note, key, value) {
    const inp = h('input', { class: 'hu-input kn-prop-field', value, 'aria-label': '修改 ' + key, 'data-fk': 'pe-' + key });
    const commit = () => { const v = inp.value.trim(); if (v !== value) { M.setProp(note.path, key, v); } M.render(); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } else if (e.key === 'Escape') { e.preventDefault(); M.render(); } });
    inp.addEventListener('blur', () => setTimeout(() => { if (inp.isConnected) commit(); }, 80));
    btn.replaceWith(inp); inp.focus(); inp.select();
  }
  function addProp(panel, note) {
    if (panel.querySelector('.kn-prop-new')) return;
    const k = h('input', { class: 'hu-input kn-prop-field', placeholder: '属性名', 'aria-label': '新属性名', 'data-fk': 'np-key' }); const v = h('input', { class: 'hu-input kn-prop-field', placeholder: '值', 'aria-label': '新属性值' });
    const row = h('form', { class: 'kn-prop kn-prop-new', onsubmit: (e) => { e.preventDefault(); const key = k.value.trim(); if (!key) { k.focus(); return; } if (['huhu', 'memory'].includes(key) && note.managed) { M.toast('受管属性只读：由记忆服务维护', { tone: 'danger' }); return; } M.setProp(note.path, key, key === 'tags' ? v.value.split(/[,，\s]+/).filter(Boolean) : v.value); M.render(); } }, h('div', { class: 'kn-prop-key' }, M.icon('list', 15), k), h('div', { class: 'kn-prop-val' }, v, h('button', { class: 'hu-btn is-sm is-primary', type: 'submit' }, '添加'), h('button', { class: 'hu-btn is-sm', type: 'button', onclick: () => M.render() }, '取消')));
    panel.querySelector('.kn-prop-rows').append(row); k.focus();
    row.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); M.render(); } });
  }

  /* ---------- 正文（可选中文字发起“记住”）---------- */
  function bodyView(note) {
    const u = M.S.ui; const read = (u.fileMode) === 'read';
    const evs = Object.values(M.S.evidence).filter((e) => e.kind === 'note' && e.path === note.path);
    const remembered = (text) => evs.map((e) => ({ e, m: M.S.memories.find((m) => m.sources.includes(e.id) && m.status !== 'forgotten') })).filter((x) => x.m && text.includes(x.e.quote));
    const out = h('div', { class: 'kn-body', 'data-path': note.path, onmouseup: () => setTimeout(syncSel, 0), onkeyup: () => setTimeout(syncSel, 0) });
    let ul = null;
    const titleProp = (note.props.find((p) => p[0] === 'title') || [0, ''])[1];
    note.body.forEach((b, bi) => {
      if (bi === 0 && b.t === 'h1' && b.x === titleProp) return;
      const hits = remembered(b.x);
      const text = u.highlight && b.x.includes(u.highlight) ? [b.x.split(u.highlight)[0], h('mark', { class: 'mem-mark' }, u.highlight), b.x.split(u.highlight).slice(1).join(u.highlight)] : hits.length ? hits.flatMap(({ e }) => { const i = b.x.indexOf(e.quote); return [b.x.slice(0, i), h('span', { class: 'kn-remembered' }, e.quote), b.x.slice(i + e.quote.length)]; }) : [b.x];
      const badge = hits.length ? hits.map(({ m }) => h('button', { type: 'button', class: 'kn-remember-badge', title: `已记住为 ${m.id}，打开`, 'aria-label': `已记住为 ${m.id}`, onclick: () => M.openMemory(m.id, 'evidence') }, M.icon('brain', 12), '已记住')) : null;
      if (b.t === 'li') { if (!ul) { ul = h('ul', { class: 'kn-list' }); out.append(ul); } ul.append(h('li', null, text, badge)); return; }
      ul = null;
      out.append(h(b.t === 'h1' ? 'h2' : b.t === 'h2' ? 'h3' : 'p', { class: b.t === 'p' ? 'kn-p' : 'kn-h' }, text, badge));
    });
    if (!read && !note.managed) out.append(h('p', { class: 'kn-hint' }, '选中文字后出现“记住所选”。正文里的 # 是普通字符，标签只来自笔记属性的 tags。'));
    return out;
  }

  let selBtn = null;
  M.lastSel = null;
  function syncSel() {
    const s = window.getSelection(); const txt = s && !s.isCollapsed ? s.toString().trim() : '';
    const host = s && s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement);
    const body = host && host.closest && host.closest('.kn-body');
    if (selBtn) { selBtn.remove(); selBtn = null; }
    if (!txt || !body || body.dataset.path.startsWith('Memories/') || !M.canWrite()) { return; }
    M.lastSel = { text: txt.replace(/\s+/g, ' '), path: body.dataset.path };
    const r = s.getRangeAt(0).getBoundingClientRect();
    selBtn = h('button', { type: 'button', class: 'hu-btn is-primary is-sm kn-selbtn', style: `left:${Math.max(8, Math.min(innerWidth - 140, r.left))}px;top:${Math.max(8, r.top - 36)}px`, onmousedown: (e) => e.preventDefault(), onclick: () => { const sel = M.lastSel; selBtn.remove(); selBtn = null; M.dlgRemember({ statement: sel.text, source: { path: sel.path, quote: sel.text } }); } }, M.icon('brain', 13), '记住所选');
    document.body.append(selBtn);
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && selBtn) { selBtn.remove(); selBtn = null; } });
  document.addEventListener('scroll', () => { if (selBtn) { selBtn.remove(); selBtn = null; } }, true);

  M.scopeFor = (path) => M.S.scopes.find((s) => s.kind !== 'vault' && path.startsWith(s.label)) || M.S.scopes[0];
  M.purposeOn = (path, key) => { const v = M.S.scopes[0]; const s = M.scopeFor(path); return !!(v[key] && s[key]); };
  const COV = { 'raw-only': ['raw-only', null], 'text-ready': ['text-ready', 'info'], 'partially-parsed': ['partially-parsed', 'warning'], extracted: ['extracted', 'success'], failed: ['failed', 'danger'], unsupported: ['unsupported', null] };
  M.covBadge = (p) => M.badge(COV[p][0], COV[p][1]);
  function inspector(note, mems) {
    const u = M.S.ui; const managed = !!note.managed;
    if (managed) return h('aside', { class: 'kn-inspector', 'aria-label': '来源侧栏' }, M.section('受管文件', h('div', { class: 'mem-muted' }, '由记忆服务维护。属性中的 huhu:、memory: 与治理字段只读；改普通键等同外部编辑，走接纳 / 版本冲突流程。')));
    const real = M.noteByPath(note.path); const cites = M.pagesCiting(note.path);
    const heads = note.body.filter((b) => b.t !== 'p' && b.t !== 'li');
    const on = (key) => M.purposeOn(note.path, key);
    const row = (label, key) => h('div', { class: 'kn-purpose' }, h('span', null, label), on(key) ? M.badge('参与', 'success') : M.badge('未参与'));
    return h('aside', { class: 'kn-inspector', 'aria-label': '来源侧栏' },
      !real.admitted ? M.alert('warning', h('span', null, h('strong', null, '待重新接纳：'), '这个文件从系统回收站还原，等同外部写回。重新接纳前不参与 Wiki 与记忆。'), M.btn('重新接纳', { sm: true, primary: true, write: true, onclick: () => { real.admitted = true; M.refreshWikiStatus(); M.toast('已重新接纳', { duration: 2000 }); M.render(); } })) : null,
      M.section('当前版本', M.kv([['修订', `r${real.rev}`], ['内容 hash', M.mono(M.hash(note.path + real.rev).slice(0, 8))]])),
      M.section('参与情况', row('Wiki', 'wiki'), row('记忆提取', 'extract'), row('模型处理', 'model'), h('div', { class: 'kn-scope-from' }, `继承自 ${M.scopeFor(note.path).label}`, h('button', { type: 'button', class: 'kn-link-row', onclick: () => { u.mode = 'memory'; u.memTab = 'sources'; M.render(); } }, '在来源设置中调整'))),
      M.section('解析覆盖', h('div', { class: 'mem-inline' }, M.covBadge(real.parse)), h('div', { class: 'mem-muted' }, real.parseNote || { extracted: '正文与属性已解析，并已进入 Wiki 编译集合。', 'text-ready': '正文已可读取，尚未经 Wiki 提取。' }[real.parse] || '')),
      M.section(`被 Wiki 页引用（${cites.length}）`, cites.length ? cites.map((w) => h('button', { type: 'button', class: 'kn-link-row', onclick: () => { u.mode = 'wiki'; u.selWiki = w.id; u.wikiView = 'page'; M.render(); } }, M.icon('wiki', 14), h('span', { class: 'hu-ellip' }, w.title), w.status === 'fresh' ? null : M.badge('待更新', 'warning'))) : h('div', { class: 'mem-muted' }, '还没有 Wiki 页引用它。')),
      M.section('由本笔记产生的记忆', mems.length ? mems.map((m) => h('button', { type: 'button', class: 'kn-link-row', onclick: () => M.openMemory(m.id, 'evidence') }, M.icon('brain', 14), h('span', { class: 'hu-ellip' }, M.memTitle(m)))) : h('div', { class: 'mem-muted' }, '还没有。选中一段文字，点“记住所选”。')),
      heads.length ? M.section('大纲', heads.map((b) => h('div', { class: 'kn-outline', style: `--l:${b.t === 'h1' ? 0 : 1}` }, b.x))) : null);
  }
})();
