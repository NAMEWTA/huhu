/* 知识库（规格 §3，K1–K4）：侧栏无 Vault 块与回收站页签；删除移到系统回收站；正文上方“笔记属性”面板；标签只取 YAML tags。 */
(function () {
  const { h, icon, fill } = Kit;
  const MANAGED = ['huhu', 'memory'];
  const T = { text: ['文本', 'text'], list: ['列表', 'list'], date: ['日期', 'calendar'], number: ['数字', 'hash'], checkbox: ['复选框', 'check-square'], object: ['受管', 'lock'] };

  const seed = () => ({
    tab: 'files', q: '', sel: 'welcome', mode: 'rich', open: { '示例文件夹': true, '记忆': true }, tagSel: null, propsOpen: true, adding: false, addErr: '', srcErr: '',
    folders: ['Archives', '示例文件夹', '记忆'],
    files: [
      { id: 'welcome', name: '欢迎使用 HUHU', dir: '', star: true, fm: [['状态', '在用', 'text'], ['tags', ['入门', '示例'], 'list'], ['日期', '2026-11-29', 'date']],
        body: ['# 欢迎使用 HUHU', '这是一个示例 Vault，所有内容都是普通文件，保存在这个文件夹里。', '', '- 用 [[双链示例]] 把笔记连起来', '- 在 [[项目计划]] 里看看带待办的笔记', '- 按 Ctrl+K 打开命令面板，Ctrl+Shift+N 快速捕获想法到收件箱', '', '## 属性与标签', '顶部的“笔记属性”就是这篇笔记的 YAML 元数据：点一下值就能改，标签是 tags 数组。正文里的 #入门 #示例 只是普通文字，不会变成标签。', '', '## 文件', '文件树里能看到 Vault 的所有文件；右键或悬停可以删除，删除的文件会进入系统回收站。'] },
      { id: 'links', name: '双链示例', dir: '', fm: [['tags', ['链接'], 'list']], body: ['# 双链示例', '用 [[ ]] 引用另一篇笔记，对方会显示反向链接。'] },
      { id: 'plan', name: '项目计划', dir: '示例文件夹', fm: [['状态', '进行中', 'text'], ['tags', ['计划', '2026', '示例'], 'list'], ['优先级', 2, 'number'], ['已发布', false, 'checkbox'], ['截止', '2026-12-15', 'date']], body: ['# 项目计划', '- [ ] 完成工作台界面修复原型', '- [ ] 迁移 one-mail 邮箱工作区', '- [x] 冻结参考项目提交'] },
      { id: 'meet', name: '会议纪要 1120', dir: '示例文件夹', fm: [], body: ['# 会议纪要 1120', '决定：#发布 相关事项下周再议，这里的 #发布 不是标签。'] },
      { id: 'review', name: '2025 回顾', dir: 'Archives', fm: [['tags', ['回顾'], 'list']], body: ['# 2025 回顾', '全年做了什么，下一年想做什么。'] },
      { id: 'pref', name: '用户偏好', dir: '记忆', fm: [['huhu', { raw: '  managed: true\n  source: memory-profile' }, 'object'], ['memory', { raw: '  kind: preference\n  updated: 2026-11-28' }, 'object'], ['tags', ['记忆'], 'list']], body: ['# 用户偏好', '回复使用中文；报告先给结论。'] },
    ],
  });

  /* ----- YAML 序列化 / 解析（只支持笔记属性用到的子集） ----- */
  const fmt = (k, v, t) => (t === 'list' ? k + ':' + (v.length ? '\n' + v.map((x) => '  - ' + x).join('\n') : ' []') : t === 'object' ? k + ':\n' + v.raw : t === 'checkbox' ? k + ': ' + (v ? 'true' : 'false') : k + ': ' + v);
  const serialize = (f) => (f.fm.length ? '---\n' + f.fm.map(([k, v, t]) => fmt(k, v, t)).join('\n') + '\n---\n' : '') + f.body.join('\n');
  function parse(text) {
    const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
    if (!m) return { fm: [], body: text.split('\n') };
    const lines = m[1].split('\n'), fm = []; let i = 0;
    while (i < lines.length) {
      const km = /^([^\s:#][^:]*):\s*(.*)$/.exec(lines[i]); if (!km) { i++; continue; }
      const k = km[1].trim(), rest = km[2].trim(), blk = []; i++;
      while (i < lines.length && /^\s+/.test(lines[i])) blk.push(lines[i++]);
      if (!rest && blk.length && /^\s+-\s/.test(blk[0])) fm.push([k, blk.map((l) => l.replace(/^\s+-\s*/, '')), 'list']);
      else if (!rest && blk.length) fm.push([k, { raw: blk.join('\n') }, 'object']);
      else if (/^\[.*\]$/.test(rest)) fm.push([k, rest.slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean), 'list']);
      else if (rest === 'true' || rest === 'false') fm.push([k, rest === 'true', 'checkbox']);
      else if (/^\d{4}-\d{2}-\d{2}$/.test(rest)) fm.push([k, rest, 'date']);
      else if (/^-?\d+(\.\d+)?$/.test(rest)) fm.push([k, +rest, 'number']);
      else fm.push([k, rest.replace(/^["']|["']$/g, ''), 'text']);
    }
    return { fm, body: m[2].split('\n') };
  }
  const tagsOf = (f) => { const e = f.fm.find((x) => x[0] === 'tags'); if (!e) return []; const v = e[1]; return (Array.isArray(v) ? v : [v]).filter((x) => typeof x === 'string' && x); };
  const fileOf = (s, id) => s.files.find((f) => f.id === id);
  const pathOf = (f) => (f.dir ? f.dir + '/' : '') + f.name + '.md';
  const isManaged = (f) => f.fm.some((x) => MANAGED.includes(x[0]));

  function render(root, ctx) {
    const s = ctx.state, vault = App.vault.name;
    const cur = fileOf(s, s.sel);
    const redo = ctx.rerender;

    /* ---------- 删除（K2） ---------- */
    function remove(kind, key) {
      const label = kind === 'file' ? pathOf(fileOf(s, key)) : key + '/';
      const count = kind === 'folder' ? s.files.filter((f) => f.dir === key).length : 0;
      const doDelete = () => {
        if (kind === 'file') { s.files = s.files.filter((f) => f.id !== key); if (s.sel === key) s.sel = (s.files[0] || {}).id || null; }
        else { s.files = s.files.filter((f) => f.dir !== key); s.folders = s.folders.filter((x) => x !== key); if (!fileOf(s, s.sel)) s.sel = (s.files[0] || {}).id || null; }
        redo();
      };
      Kit.confirm({
        title: '删除「' + label + '」？', danger: true, confirmLabel: '移到回收站',
        message: h('div', { style: { display: 'grid', gap: '8px', color: 'var(--muted)', lineHeight: 1.6 } }, h('p', { style: { margin: 0 } }, '将移到系统回收站，可在系统回收站中恢复。' + (count ? '文件夹内的 ' + count + ' 篇笔记会一起移走。' : '')), h('p', { class: 'mod-note', style: { margin: 0 } }, '知识库不再自带回收站；删除后文件由操作系统接管。')),
        onConfirm: () => 'ok', onClose: (rv) => {
          if (rv !== 'ok') return;
          if (!App.flags.trashRefuse) { doDelete(); Kit.toast('已移到系统回收站：' + label); return; }
          Kit.confirm({ title: '无法放入回收站', danger: true, confirmLabel: '永久删除', message: h('div', { style: { display: 'grid', gap: '8px', lineHeight: 1.6 } }, h('p', { style: { margin: 0 } }, '系统拒绝接收这个文件（它所在的位置不支持回收站）。'), h('p', { style: { margin: 0, color: 'var(--danger-text)', fontWeight: 600 } }, '将永久删除 ' + label + '，此操作无法撤销。')),
            onConfirm: () => 'ok', onClose: (r2) => { if (r2 === 'ok') { doDelete(); Kit.toast('已永久删除：' + label, { tone: 'danger' }); } else Kit.toast('已取消，没有删除任何文件', { duration: 2500 }); } });
        },
      });
    }

    /* ---------- 侧栏 ---------- */
    const q = s.q.trim().toLowerCase();
    const match = (f) => !q || f.name.toLowerCase().includes(q) || f.body.join('\n').toLowerCase().includes(q) || tagsOf(f).some((t) => t.toLowerCase().includes(q));
    const fileRow = (f, indent) => h('div', { class: 'kn-row' + (s.sel === f.id ? ' is-sel' : ''), style: { '--indent': indent } },
      h('button', { type: 'button', class: 'kn-row-main', 'aria-current': s.sel === f.id ? 'true' : null, 'data-fk': 'f-' + f.id, onclick: () => { s.sel = f.id; s.mode = s.mode; s.adding = false; redo(); } }, icon('file-text', 14), h('span', { class: 'hu-ellip' }, f.name), f.star ? icon('star', 12) : null),
      h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm kn-row-act', 'aria-label': '删除 ' + f.name, onclick: () => remove('file', f.id) }, icon('trash', 13)));
    const folderRow = (d) => { const n = s.files.filter((f) => f.dir === d).length, open = s.open[d];
      return [h('div', { class: 'kn-row' }, h('button', { type: 'button', class: 'kn-row-main', 'aria-expanded': String(!!open), onclick: () => { s.open[d] = !open; redo(); } }, icon(open ? 'chevron-down' : 'chevron-right', 14), icon('folder', 14), h('span', { class: 'hu-ellip' }, d), h('span', { class: 'hu-count kn-cnt' }, n)),
        h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm kn-row-act', 'aria-label': '删除文件夹 ' + d, onclick: () => remove('folder', d) }, icon('trash', 13))),
        ...(open ? s.files.filter((f) => f.dir === d && match(f)).map((f) => fileRow(f, 1)) : [])]; };
    function sideList() {
      if (s.tab === 'tags') return tagsPane();
      let files = s.files.filter(match), tree;
      if (s.tab === 'starred') files = files.filter((f) => f.star);
      if (s.tab === 'archive') files = files.filter((f) => f.dir === 'Archives');
      if (s.tab === 'journal') files = files.filter((f) => /^\d{8}/.test(f.name));
      if (s.tab === 'files') {
        if (!s.files.length && !s.folders.length) return h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, icon('folder-open', 20)), h('div', { class: 'hu-empty-title' }, 'Vault 里还没有文件'), h('div', { class: 'hu-empty-text' }, '新建一篇笔记开始写。'), h('button', { type: 'button', class: 'hu-btn is-primary', onclick: newNote }, '新建笔记'));
        const locked = ['.agents', '.huhu'].map((n) => h('div', { class: 'kn-row' }, h('span', { class: 'kn-row-main', style: { color: 'var(--faint)' } }, icon('chevron-right', 14), icon('folder', 14), h('span', { class: 'hu-ellip' }, n), icon('lock', 12))));
        tree = [...(q ? [] : locked), ...s.folders.filter((d) => !q || s.files.some((f) => f.dir === d && match(f))).flatMap(folderRow), ...s.files.filter((f) => !f.dir && match(f)).map((f) => fileRow(f, 0))];
        if (q && !s.files.some(match)) return h('div', { class: 'hu-state-row' }, '没有匹配「' + s.q + '」的内容');
        return h('div', null, h('div', { class: 'mod-note', style: { padding: '2px 10px 6px' } }, s.files.length + ' 个文件 · ' + s.folders.length + ' 个文件夹'), ...tree);
      }
      if (!files.length) return h('div', { class: 'hu-empty', style: { minHeight: '160px' } }, h('div', { class: 'hu-empty-title' }, s.tab === 'starred' ? '还没有星标笔记' : s.tab === 'journal' ? '还没有日记' : '没有档案'), h('div', { class: 'hu-empty-text' }, s.tab === 'starred' ? '在笔记顶部点星标收藏。' : s.tab === 'journal' ? '日记文件名以日期开头，例如 20261130。' : '把不常用的笔记移到 Archives。'), s.tab === 'journal' ? h('button', { type: 'button', class: 'hu-btn', onclick: () => newNote(Kit.pad(new Date().getFullYear(), 4) + Kit.pad(new Date().getMonth() + 1) + Kit.pad(new Date().getDate())) }, '新建今天的日记') : null);
      return h('div', null, files.map((f) => fileRow(f, 0)));
    }
    function tagsPane() {
      const withTags = s.files.filter((f) => tagsOf(f).length && match(f)), counts = {};
      s.files.forEach((f) => tagsOf(f).forEach((t) => { counts[t] = (counts[t] || 0) + 1; }));
      const names = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
      if (!names.length) return h('div', { class: 'hu-empty', style: { minHeight: '200px' } }, h('div', { class: 'hu-empty-icon' }, icon('tag', 20)), h('div', { class: 'hu-empty-title' }, '还没有带标签的笔记'), h('div', { class: 'hu-empty-text' }, '在笔记属性里添加 tags，它们会出现在这里。正文里的 #xx 不算标签。'));
      const list = (s.tagSel ? withTags.filter((f) => tagsOf(f).includes(s.tagSel)) : withTags);
      return h('div', null,
        h('div', { class: 'kn-tagbar', role: 'group', 'aria-label': '标签' }, h('button', { type: 'button', class: 'hu-chip kn-chipbtn' + (!s.tagSel ? ' is-on' : ''), 'aria-pressed': String(!s.tagSel), onclick: () => { s.tagSel = null; redo(); } }, '全部标签 ' + Object.keys(counts).length),
          names.map((n) => h('button', { type: 'button', class: 'hu-chip kn-chipbtn' + (s.tagSel === n ? ' is-on' : ''), 'aria-pressed': String(s.tagSel === n), onclick: () => { s.tagSel = n; redo(); } }, '#' + n + ' ' + counts[n]))),
        h('div', { class: 'mod-note', style: { padding: '4px 10px' } }, (s.tagSel ? '标签「' + s.tagSel + '」· ' : '带标签的笔记 · ') + list.length + ' 篇'),
        list.length ? list.map((f) => h('div', { class: 'kn-tagfile' + (s.sel === f.id ? ' is-sel' : '') }, h('button', { type: 'button', class: 'kn-row-main', onclick: () => { s.sel = f.id; redo(); } }, icon('file-text', 14), h('span', { class: 'hu-ellip' }, f.name)), h('div', { class: 'kn-tagchips' }, tagsOf(f).map((t, i) => h('button', { type: 'button', class: 'hu-tag', 'data-c': (t.length % 8) + 1, onclick: () => { s.tagSel = t; redo(); }, title: '只看 #' + t }, t))))) : h('div', { class: 'hu-state-row' }, '没有匹配的笔记'));
    }
    function newNote(name) {
      const nm = typeof name === 'string' ? name : '未命名 ' + (s.files.filter((f) => f.name.startsWith('未命名')).length + 1);
      const id = 'n' + Date.now(); s.files.push({ id, name: nm, dir: '', fm: [], body: ['# ' + nm, ''] }); s.sel = id; s.tab = 'files'; redo(); Kit.toast('已新建「' + nm + '」');
    }
    const tabs = [['files', '文件', 'folder'], ['starred', '星标', 'star'], ['journal', '日记', 'calendar'], ['tags', '标签', 'tag'], ['archive', '档案', 'archive']];
    const side = h('aside', { class: 'mod-side kn-side', 'aria-label': '知识库侧栏' },
      h('div', { class: 'mod-side-head' }, h('span', null, '文件资源管理器'), h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '新建笔记', title: '新建笔记', onclick: newNote }, icon('file-text', 15)),
        h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '新建文件夹', title: '新建文件夹', onclick: () => { const n = '新文件夹 ' + (s.folders.length + 1); s.folders.push(n); s.open[n] = true; redo(); Kit.toast('已新建文件夹「' + n + '」'); } }, icon('folder', 15))),
      h('div', { style: { padding: '0 10px 8px' } }, h('span', { class: 'hu-search', style: { width: '100%' } }, icon('search', 14), h('input', { class: 'hu-input', 'data-fk': 'kn-q', placeholder: '搜索文件、内容或标签…', 'aria-label': '搜索', value: s.q, oninput: (e) => { s.q = e.target.value; redo(); } }))),
      h('div', { class: 'kn-tabs', role: 'tablist', 'aria-label': '分类' }, tabs.map(([k, l, ic]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(s.tab === k), 'data-fk': 'kt-' + k, onclick: () => { s.tab = k; redo(); } }, icon(ic, 16), h('span', null, l)))),
      h('div', { class: 'mod-side-scroll' }, sideList()));

    /* ---------- 笔记属性（K3） ---------- */
    const readonly = s.mode === 'read';
    function propsPanel(f) {
      const managed = isManaged(f);
      const panel = h('section', { class: 'kn-props', 'aria-label': '笔记属性' });
      const head = h('button', { type: 'button', class: 'kn-props-head', 'aria-expanded': String(s.propsOpen), onclick: () => { s.propsOpen = !s.propsOpen; redo(); } }, icon(s.propsOpen ? 'chevron-down' : 'chevron-right', 14), '笔记属性', f.fm.length ? h('span', { class: 'hu-count' }, f.fm.length) : null);
      panel.append(head);
      if (!s.propsOpen) return panel;
      if (managed) panel.append(h('div', { class: 'hu-alert', 'data-tone': 'info', style: { margin: '0 0 6px' } }, icon('lock', 14), h('span', { class: 'hu-grow' }, '这篇笔记由 Huhu 的记忆管理（#18）：huhu、memory 属性只读，其他属性可以正常修改。')));
      f.fm.forEach((p, idx) => {
        const [k, v, t] = p, locked = t === 'object' || MANAGED.includes(k) || readonly;
        const del = !locked ? h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm kn-prop-del', 'aria-label': '删除属性 ' + k, onclick: () => { f.fm.splice(idx, 1); redo(); } }, icon('x', 13)) : null;
        panel.append(h('div', { class: 'kn-prop', 'data-key': k }, h('div', { class: 'kn-prop-k' }, icon(k === 'tags' ? 'tag' : T[t][1], 15), h('span', { class: 'hu-ellip' }, k)), h('div', { class: 'kn-prop-v' }, valueEl(p, locked, idx)), del));
      });
      if (!readonly) {
        if (!s.adding) panel.append(h('button', { type: 'button', class: 'kn-add', 'data-fk': 'kn-add', onclick: () => { s.adding = true; s.addErr = ''; redo(); } }, icon('plus', 15), '添加笔记属性'));
        else panel.append(addForm(f));
      }
      return panel;
    }
    function valueEl(p, locked, idx) {
      const [k, v, t] = p, f = cur;
      if (t === 'object') return h('span', { class: 'kn-val is-locked', title: '由 Huhu 管理，只读' }, icon('lock', 12), h('code', null, '{ … }'), h('span', { class: 'mod-note' }, k === 'huhu' ? '受管元数据' : '记忆索引'));
      if (t === 'list') return h('div', { class: 'kn-list' }, v.map((x, i) => h('span', { class: 'hu-tag', 'data-c': (x.length % 8) + 1 }, x, locked ? null : h('button', { type: 'button', 'aria-label': '移除 ' + x, onclick: () => { v.splice(i, 1); redo(); } }, icon('x', 10)))),
        locked ? (v.length ? null : h('span', { class: 'kn-val is-empty' }, '没有值')) : h('input', { class: 'kn-inline', 'data-fk': 'kp-' + k, placeholder: v.length ? '添加…' : '没有值，输入后回车', 'aria-label': k + '：添加一项', onkeydown: (e) => { const val = e.target.value.trim().replace(/,$/, ''); if ((e.key === 'Enter' || e.key === ',') && val) { e.preventDefault(); if (!v.includes(val)) v.push(val); redo(); } else if (e.key === 'Backspace' && !e.target.value && v.length) { v.pop(); redo(); } }, onblur: (e) => { const val = e.target.value.trim(); if (val && !v.includes(val)) { v.push(val); redo(); } } }));
      if (t === 'checkbox') return h('input', { type: 'checkbox', class: 'hu-check', 'aria-label': k, checked: !!v, disabled: locked, onchange: (e) => { p[1] = e.target.checked; redo(); } });
      if (t === 'date') { const host = h('div', { class: 'kn-date' }); Kit.dateField(host, { kind: 'date', label: k, value: v || null, inline: true, disabled: locked, onChange: (nv) => { p[1] = nv || ''; } }); return host; }
      if (locked) return h('span', { class: 'kn-val' + (v === '' ? ' is-empty' : '') }, v === '' || v == null ? '没有值' : String(v));
      return h('button', { type: 'button', class: 'kn-val' + (v === '' ? ' is-empty' : ''), 'data-fk': 'kv-' + k, onclick: (e) => editText(e.currentTarget, p) }, v === '' || v == null ? '没有值' : String(v));
    }
    function editText(btn, p) {
      const inp = h('input', { class: 'kn-inline is-edit', type: p[2] === 'number' ? 'number' : 'text', value: p[1], 'aria-label': p[0] });
      let done = false; const commit = (save) => { if (done) return; done = true; if (save) p[1] = p[2] === 'number' ? (inp.value === '' ? '' : +inp.value) : inp.value; redo(); };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(true); else if (e.key === 'Escape') { e.stopPropagation(); commit(false); } });
      inp.addEventListener('blur', () => commit(true));
      btn.replaceWith(inp); inp.focus(); inp.select();
    }
    function addForm(f) {
      const key = h('input', { class: 'hu-input is-sm', placeholder: '属性名，例如 来源', 'aria-label': '属性名' }), type = h('select', { class: 'hu-select is-sm', 'aria-label': '类型' }, ['text', 'list', 'date', 'number', 'checkbox'].map((t) => h('option', { value: t }, T[t][0])));
      const err = h('div', { class: 'hu-field-error', role: 'alert', hidden: !s.addErr }, s.addErr);
      const go = () => { const k = key.value.trim(); if (!k) { s.addErr = '请填写属性名'; return redo(); } if (f.fm.some((x) => x[0] === k)) { s.addErr = '属性「' + k + '」已存在'; return redo(); } if (MANAGED.includes(k) && isManaged(f)) { s.addErr = '「' + k + '」由 Huhu 管理，不能手动添加'; return redo(); } const t = type.value; f.fm.push([k, t === 'list' ? [] : t === 'checkbox' ? false : t === 'number' ? '' : '', t]); s.adding = false; s.addErr = ''; redo(); };
      key.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } else if (e.key === 'Escape') { e.stopPropagation(); s.adding = false; redo(); } });
      queueMicrotask(() => key.focus());
      return h('div', { class: 'kn-addform' }, h('div', { class: 'mod-row' }, key, type, h('button', { type: 'button', class: 'hu-btn is-sm is-primary', onclick: go }, '添加'), h('button', { type: 'button', class: 'hu-btn is-sm is-ghost', onclick: () => { s.adding = false; s.addErr = ''; redo(); } }, '取消')), err);
    }

    /* ---------- 正文 ---------- */
    function bodyEl(f) {
      if (s.mode === 'source') {
        const ta = h('textarea', { class: 'hu-input kn-src', spellcheck: 'false', 'aria-label': '源码（含 YAML）', 'data-fk': 'kn-src', value: serialize(f) });
        const err = h('div', { class: 'hu-field-error', role: 'alert', hidden: !s.srcErr }, s.srcErr);
        ta.addEventListener('input', () => {
          if (!App.dirty.knowledge) App.setFlagState('dirty', 'knowledge', true);
          const r = parse(ta.value);
          const man = (x) => JSON.stringify(x.fm.filter((e) => MANAGED.includes(e[0])));
          if (isManaged(f) && man(r) !== man(f)) { err.hidden = false; err.textContent = 'huhu / memory 属性只读，这次修改没有生效。'; return; }
          err.hidden = true; f.fm = r.fm; f.body = r.body; s.srcErr = '';
        });
        return h('div', { class: 'kn-srcwrap' }, h('div', { class: 'mod-note' }, 'YAML 与正文是同一份文本：这里改了，“笔记属性”面板立即变化（切换到富文本查看）。'), ta, err);
      }
      const ed = !readonly;
      return h('article', { class: 'kn-doc' + (readonly ? ' is-read' : ''), 'aria-label': '正文' }, f.body.map((line, i) => {
        if (!line.trim()) return h('div', { class: 'kn-blank' });
        const m = /^(#{1,3} |- \[[ x]\] |- )/.exec(line), pre = m ? m[1] : '', txt = line.slice(pre.length);
        const cls = pre.startsWith('# ') ? 'kn-h1' : pre.startsWith('## ') ? 'kn-h2' : pre.startsWith('###') ? 'kn-h3' : pre.startsWith('- ') ? 'kn-li' : 'kn-p';
        const el = h('div', { class: cls, contenteditable: ed ? 'plaintext-only' : null, spellcheck: 'false', role: ed ? 'textbox' : null, 'aria-label': ed ? '第 ' + (i + 1) + ' 行' : null }, pre.startsWith('- [') ? h('span', { class: 'kn-task', 'aria-hidden': 'true' }, pre.includes('x') ? '☑' : '☐') : null, txt);
        if (ed) el.addEventListener('blur', () => { const t = el.textContent.replace(/^[☑☐]/, ''); f.body[i] = pre + t; });
        return el;
      }));
    }

    /* ---------- 主区 ---------- */
    let main;
    if (!cur) main = h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, icon('book-open', 22)), h('div', { class: 'hu-empty-title' }, s.files.length ? '选择一篇笔记' : '这个 Vault 还是空的'), h('div', { class: 'hu-empty-text' }, s.files.length ? '从左侧文件树里打开，或新建一篇。' : '新建第一篇笔记，或把文件放进 Vault 文件夹。'), h('button', { type: 'button', class: 'hu-btn is-primary', onclick: newNote }, '新建笔记'));
    else main = h('div', { class: 'hu-page' },
      h('div', { class: 'kn-head' },
        h('div', { class: 'kn-crumb hu-ellip' }, icon('folder', 14), vault, ' / ', pathOf(cur)),
        h('div', { class: 'hu-segmented', role: 'group', 'aria-label': '视图' }, [['rich', '富文本'], ['source', '源码'], ['read', '阅读']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(s.mode === k), onclick: () => { s.mode = k; s.srcErr = ''; redo(); } }, l))),
        h('button', { type: 'button', class: 'hu-btn is-ghost is-icon', 'aria-label': cur.star ? '取消星标' : '加星标', 'aria-pressed': String(!!cur.star), onclick: () => { cur.star = !cur.star; redo(); } }, icon('star', 16)),
        h('button', { type: 'button', class: 'hu-btn is-ghost is-icon', 'aria-label': '删除笔记', title: '删除（移到系统回收站）', onclick: () => remove('file', cur.id) }, icon('trash', 16))),
      h('div', { class: 'hu-page-body kn-page' }, h('div', { class: 'kn-col' }, s.mode === 'source' ? null : propsPanel(cur), bodyEl(cur))));
    fill(root, h('div', { class: 'mod-split', style: { '--side-w': '272px' } }, side, main));
  }

  App.register({
    id: 'knowledge', title: '知识库', icon: 'book-open', state: seed, render,
    flags: [{ key: 'trashRefuse', label: '系统拒收回收站（走永久删除二次确认）' }],
    steps: [
      { text: '侧栏从“文件资源管理器”开始，没有 Vault 切换块；分类页签只有 文件/星标/日记/标签/档案，没有回收站（K1、K2）' },
      { text: '看正文上方的“笔记属性”：点“状态”的值直接改；点“tags”里的 × 删一个标签、在输入框回车加一个；点“＋ 添加笔记属性”新增一行（K3）' },
      { text: '切到“源码”看 YAML 原文，改动后切回富文本，属性已更新；“用户偏好”是受管文件，huhu/memory 只读（K3）', run: (c) => { c.state.sel = 'pref'; c.state.mode = 'rich'; c.rerender(); } },
      { text: '正文里的 #入门 #示例 是普通文字；打开“标签”页签：只列出 YAML 有 tags 的文件，点标签只看该标签（K4）', run: (c) => { c.state.tab = 'tags'; c.rerender(); } },
      { text: '点垃圾桶删除：确认框写明“移到系统回收站”，确认后列表立即移除；演示区勾选“系统拒收”再删，会出现“永久删除”二次确认（K2）' },
    ],
    scenes: [
      { label: '默认 Vault', run: (c) => { Object.assign(c.state, seed()); } },
      { label: '受管文件', run: (c) => { c.state.sel = 'pref'; c.state.mode = 'rich'; } },
      { label: '标签页', run: (c) => { c.state.tab = 'tags'; c.state.tagSel = null; } },
      { label: '没有任何标签', run: (c) => { c.state.files.forEach((f) => { f.fm = f.fm.filter((x) => x[0] !== 'tags'); }); c.state.tab = 'tags'; } },
      { label: '空 Vault', run: (c) => { c.state.files = []; c.state.folders = []; c.state.sel = null; c.state.tab = 'files'; } },
    ],
  });
})();
