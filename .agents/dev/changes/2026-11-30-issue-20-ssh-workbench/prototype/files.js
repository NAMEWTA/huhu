/* 文件面板、独立文件视图、传输（冲突/暂停/恢复/重试/断线）、文本编辑与保存冲突。 */
(function () {
  const { esc, icon, $, $$, node, fmtSize, fmtRate } = U;
  const CAPS = { sftp: true, atomic: false, resume: true };
  const TEXT_EXT = /\.(conf|md|txt|sh|json|log|yml|yaml|ini|env|bashrc)$/i;
  const isText = (path, name) => !!H.data.fileText[path] || TEXT_EXT.test(name);
  const conn = (f) => (f.kind === 'files' ? H.sessions.find((x) => x.id === f.parent) : f);
  const join = (a, b) => (a === '/' ? '' : a) + '/' + b;
  const ctx = (b) => H.sessions.find((s) => s.id === b.dataset.s);
  const entriesOf = (f) => {
    let list = [...(H.data.fs[f.cwd] || [])];
    if (!f.showHidden) list = list.filter((e) => !e.name.startsWith('.'));
    const { key, dir } = f.sort;
    list.sort((a, b) => (a.type === 'd') !== (b.type === 'd') ? (a.type === 'd' ? -1 : 1) : (key === 'size' ? a.size - b.size : key === 'mtime' ? a.mtime.localeCompare(b.mtime) : key === 'perm' ? a.perm.localeCompare(b.perm) : a.name.localeCompare(b.name, 'zh')) * dir);
    return list;
  };

  /* ---------- 面板 / 独立视图 ---------- */
  H.filesHtml = function (f) {
    const c = conn(f); const dead = !c || c.status !== 'ready'; const wide = f.kind === 'files';
    const list = entriesOf(f); const sel = new Set(f.selected);
    const segs = f.cwd.split('/').filter(Boolean);
    const crumb = [`<li><button type="button" class="ssh-crumb-btn" data-act="f-cd" data-s="${f.id}" data-path="/" aria-label="根目录">/</button></li>`]
      .concat(segs.map((sg, i) => `<li><button type="button" class="ssh-crumb-btn" data-act="f-cd" data-s="${f.id}" data-path="/${segs.slice(0, i + 1).join('/')}" ${i === segs.length - 1 ? 'aria-current="page"' : ''}>${esc(sg)}</button></li>`)).join('');
    const th = (k, t, cls) => ({ cls: cls || '', attrs: `aria-sort="${f.sort.key === k ? (f.sort.dir > 0 ? 'ascending' : 'descending') : 'none'}"`, html: `<button type="button" class="ssh-sortbtn" data-act="f-sort" data-s="${f.id}" data-k="${k}">${t}${f.sort.key === k ? icon('chevD', 12, f.sort.dir > 0 ? '' : 'ssh-flip') : ''}</button>` });
    const trs = [...H.transfers].filter((t) => t.connId === c?.id).slice(-3).reverse();
    const rows = [];
    if (f.cwd !== '/') rows.push({ cells: ['', { html: `<button type="button" class="ssh-fname" data-act="f-cd" data-s="${f.id}" data-path="${esc(f.cwd.split('/').slice(0, -1).join('/') || '/')}" data-fk="fn-up-${f.id}">${icon('folder', 15)}<span>..</span><small class="hu-faint">上一级</small></button>` }, '', '', '', ''] });
    list.forEach((e) => {
      const path = join(f.cwd, e.name); const hasDraft = c && c.drafts && c.drafts[path] !== undefined;
      rows.push({ cls: sel.has(e.name) ? 'is-selected' : '', attrs: `data-name="${esc(e.name)}"`, cells: [
        { cls: 'hu-row-check', html: `<input type="checkbox" class="hu-check" data-act="f-sel" data-s="${f.id}" data-n="${esc(e.name)}" aria-label="选择 ${esc(e.name)}" ${sel.has(e.name) ? 'checked' : ''}>` },
        { html: `<button type="button" class="ssh-fname" data-act="f-open" data-s="${f.id}" data-n="${esc(e.name)}" data-fk="fn-${f.id}-${esc(e.name)}" ${e.type === 'l' ? `title="${esc(e.name)} ${esc(e.extra)}"` : ''}>${icon(e.type === 'd' ? 'folder' : e.type === 'l' ? 'link' : 'file', 15)}<span class="hu-ellip">${esc(e.name)}</span></button>${e.type === 'l' && wide ? `<small class="hu-faint hu-ellip">${esc(e.extra)}</small>` : ''}${hasDraft ? '<span class="hu-badge" data-tone="warning">有草稿</span>' : ''}` },
        { cls: 'is-num', html: e.type === 'd' ? '—' : fmtSize(e.size) },
        { cls: 'is-num hu-muted', html: esc(e.mtime.slice(5)) },
        { cls: 'hu-mono hu-muted', html: esc(e.perm) },
        { cls: 'is-end', html: `<span class="hu-row-actions">${e.type !== 'd' ? `<button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="f-dl" data-s="${f.id}" data-n="${esc(e.name)}" aria-label="下载 ${esc(e.name)}">${icon('download', 14)}</button>` : ''}
          <button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="f-rename" data-s="${f.id}" data-n="${esc(e.name)}" aria-label="重命名 ${esc(e.name)}">${icon('edit', 14)}</button>
          <button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="f-del" data-s="${f.id}" data-n="${esc(e.name)}" aria-label="删除 ${esc(e.name)}">${icon('trash', 14)}</button></span>` },
      ] });
    });
    const pick = (a) => (wide ? a : [a[0], a[1], a[2], a[5]]);
    rows.forEach((r) => { r.cells = pick(r.cells); });
    const table = U.gtable({ label: `${f.cwd} 的内容，共 ${list.length} 项`, density: 'compact', cls: 'ssh-ftable', cols: wide ? '26px minmax(160px,1fr) 80px 100px 100px 90px' : '26px minmax(90px,1fr) 64px 84px', min: wide ? '620px' : '',
      head: pick([{ cls: 'hu-row-check', html: `<input type="checkbox" class="hu-check" data-act="f-all" data-s="${f.id}" aria-label="全选" ${list.length && list.every((e) => sel.has(e.name)) ? 'checked' : ''}>` }, th('name', '名称'), th('size', '大小', 'is-num'), th('mtime', '修改时间', 'is-num'), th('perm', '权限'), '']), rows });
    return `<div class="ssh-files ${f.kind === 'files' ? 'is-standalone' : ''}" data-fid="${f.id}">
      ${dead ? `<div class="hu-banner hu-banner-danger ssh-banner" role="alert">${icon('alert')}<span>这个文件视图固定的连接${c ? '已断开' : '已关闭'}。只读显示最后一次的目录，传输已中断。</span></div>` : ''}
      <div class="ssh-files-bar">
        <ol class="ssh-pathcrumb" aria-label="路径">${crumb}</ol>
        <div class="ssh-files-tools">
          <button type="button" class="hu-btn is-sm" data-act="f-up" data-s="${f.id}" data-fk="f-up-${f.id}" ${dead ? 'disabled' : ''}>${icon('upload', 14)} 上传</button>
          <button type="button" class="hu-btn is-sm is-ghost" data-act="f-mkdir" data-s="${f.id}" data-fk="f-mkdir-${f.id}" ${dead ? 'disabled' : ''}>${icon('plus', 14)} 新建文件夹</button>
          <button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="f-refresh" data-s="${f.id}" aria-label="刷新">${icon('refresh', 14)}</button>
          ${f.kind === 'files' ? '' : `<button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="f-pin" data-s="${f.id}" data-fk="f-pin-${f.id}" aria-label="在新页签打开独立文件视图" title="独立文件视图（固定到这条连接）">${icon('panelR', 14)}</button>`}
          <label class="hu-switch-row"><button type="button" class="hu-switch" role="switch" aria-checked="${f.showHidden}" data-act="f-hidden" data-s="${f.id}" data-fk="f-hidden-${f.id}"></button>隐藏文件</label></div></div>
      ${sel.size ? `<div class="hu-bulkbar" role="toolbar" aria-label="批量操作"><b>已选 ${sel.size} 项</b>
        <button type="button" class="hu-btn is-sm" data-act="f-dl-sel" data-s="${f.id}">${icon('download', 14)} 下载</button>
        <button type="button" class="hu-btn is-sm is-danger" data-act="f-del-sel" data-s="${f.id}">${icon('trash', 14)} 删除</button>
        <button type="button" class="hu-btn is-sm is-ghost" data-act="f-clear" data-s="${f.id}">清除选择</button></div>` : ''}
      <div class="ssh-files-scroll" data-drop="${f.id}">${table}
        ${list.length === 0 ? `<div class="hu-empty"><p class="hu-empty-title">这个目录是空的</p><button type="button" class="hu-btn is-sm" data-act="f-up" data-s="${f.id}">上传文件</button></div>` : ''}</div>
      <div class="ssh-files-foot"><span class="ssh-caps" title="服务器能力：决定覆盖与恢复的方式">${icon('info', 13)} SFTP 子系统 ✓ · 原子替换 ✗ · 续传 ✓</span>
        <button type="button" class="hu-btn is-sm is-ghost" data-act="tc-open" data-fk="tc-open-${f.id}">传输中心${H.activeTransfers() ? ` · ${H.activeTransfers()} 进行中` : ''}</button></div>
      ${trs.length ? `<ul class="ssh-minitr" aria-label="最近传输">${trs.map((t) => `<li data-trid="${t.id}"><span class="hu-ellip">${icon(t.dir === 'up' ? 'upload' : 'download', 13)} ${esc(t.name)}</span><progress max="100" value="${H.pct(t)}" aria-label="${esc(t.name)} 进度"></progress><small>${H.trState(t)}</small></li>`).join('')}</ul>` : ''}
      <input type="file" multiple hidden data-file-input="${f.id}"></div>`;
  };
  H.pct = (t) => (t.size ? Math.min(100, Math.round((t.done / t.size) * 100)) : 100);
  H.trState = (t) => ({ running: `${H.pct(t)}% · ${fmtRate(t.rate)}`, paused: `已暂停 ${H.pct(t)}%`, done: '完成', failed: '失败', interrupted: '中断', queued: '排队', skipped: '已跳过' }[t.state]);
  H.activeTransfers = () => H.transfers.filter((t) => ['running', 'queued', 'paused'].includes(t.state)).length;

  H.standaloneHtml = function (f) {
    const c = conn(f);
    return `<div class="ssh-standalone"><div class="ssh-standalone-head"><div><h2>${esc(f.label)}</h2><p class="ssh-sub">固定到 ${c ? esc(c.label) : '已关闭的连接'}${c ? ' 的连接 · ' + esc(H.chainText(c.hostId)) : ''}。切换页签或工作区不会改变这里的传输目标。</p></div></div>${H.filesHtml(f)}</div>`;
  };

  /* ---------- 操作 ---------- */
  const A = H.acts;
  const rerender = (focus) => { H.render(); if (focus) { U.restoreFocus(focus); } };
  Object.assign(A, {
    'f-cd': (b) => { const f = ctx(b); f.cwd = b.dataset.path; f.selected = []; if (f.kind !== 'files') f.panes?.[0] && 0; H.render(); },
    'f-sort': (b) => { const f = ctx(b); const k = b.dataset.k; f.sort = { key: k, dir: f.sort.key === k ? -f.sort.dir : 1 }; H.render(); document.querySelector(`[data-act="f-sort"][data-k="${k}"][data-s="${f.id}"]`)?.focus(); },
    'f-hidden': (b) => { const f = ctx(b); f.showHidden = !f.showHidden; H.render(); document.querySelector(`[data-act="f-hidden"][data-s="${f.id}"]`)?.focus(); },
    'f-refresh': (b) => { U.toast('目录已刷新'); },
    'f-sel': (b) => { const f = ctx(b); const n = b.dataset.n; f.selected = b.checked ? [...new Set([...f.selected, n])] : f.selected.filter((x) => x !== n); H.render(); document.querySelector(`[data-act="f-sel"][data-n="${CSS.escape(n)}"]`)?.focus(); },
    'f-all': (b) => { const f = ctx(b); f.selected = b.checked ? entriesOf(f).map((e) => e.name) : []; H.render(); document.querySelector(`[data-act="f-all"][data-s="${f.id}"]`)?.focus(); },
    'f-clear': (b) => { const f = ctx(b); f.selected = []; H.render(); },
    'f-open': (b) => {
      const f = ctx(b); const name = b.dataset.n; const e = (H.data.fs[f.cwd] || []).find((x) => x.name === name); const path = join(f.cwd, name);
      if (e.type === 'd') { f.cwd = path; f.selected = []; H.render(); document.querySelector('.ssh-fname')?.focus(); }
      else if (isText(path, name) && e.size < 1048576) openEditor(f, path, e);
      else if (e.type === 'l') U.toast(`符号链接 ${name} ${e.extra}`);
      else U.toast(`${name} 不是可编辑的文本（${fmtSize(e.size)}），请使用下载`);
    },
    'f-up': (b) => { U.rememberFocus(b); const f = ctx(b); const inp = document.querySelector(`[data-file-input="${f.id}"]`); inp.click(); },
    'f-pin': (b) => {
      const c = ctx(b); const exist = H.sessions.find((x) => x.kind === 'files' && x.parent === c.id);
      if (exist) return H.focusSession(exist.id);
      const f = { id: H.id('f'), kind: 'files', parent: c.id, hostId: c.hostId, label: '文件 · ' + c.label, status: 'ready', cwd: c.cwd, showHidden: c.showHidden, sort: { ...c.sort }, selected: [] };
      H.sessions.push(f); H.ui.activeSessionId = f.id; H.ui.view = 'session'; H.render(); document.querySelector('.ssh-fname')?.focus();
    },
    'f-dl': (b) => { const f = ctx(b); startDownloads(f, [b.dataset.n]); },
    'f-dl-sel': (b) => { const f = ctx(b); startDownloads(f, f.selected); f.selected = []; H.render(); },
    'f-del': (b) => confirmDelete(ctx(b), [b.dataset.n], b),
    'f-del-sel': (b) => confirmDelete(ctx(b), [...ctx(b).selected], b),
    'f-rename': (b) => promptName(ctx(b), '重命名', b.dataset.n, (v) => {
      const list = H.data.fs[ctx(b).cwd]; const e = list.find((x) => x.name === b.dataset.n); e.name = v; ctx(b).selected = []; H.render(); U.toast(`已重命名为 ${v}`);
    }, b),
    'f-mkdir': (b) => promptName(ctx(b), '新建文件夹', '', (v) => {
      const f = ctx(b); H.data.fs[f.cwd].push({ name: v, type: 'd', size: 0, mtime: '2026-11-30 10:45', perm: 'drwxr-xr-x', extra: '' }); H.data.fs[join(f.cwd, v)] = []; H.render(); U.toast(`已创建 ${v}`);
    }, b),
    'tc-open': () => H.openTransferCenter(),
  });
  document.addEventListener('change', (e) => {
    const inp = e.target.closest?.('[data-file-input]'); if (!inp) return;
    const f = H.sessions.find((s) => s.id === inp.dataset.fileInput);
    const files = [...inp.files].map((x) => ({ name: x.name, size: x.size })); inp.value = '';
    if (files.length) H.startUploads(f, files);
  });
  ['dragover', 'drop'].forEach((ev) => document.addEventListener(ev, (e) => {
    const z = e.target.closest?.('[data-drop]'); if (!z) return; e.preventDefault();
    z.classList.toggle('is-over', ev === 'dragover');
    if (ev === 'drop') { z.classList.remove('is-over'); const f = H.sessions.find((s) => s.id === z.dataset.drop); const files = [...(e.dataTransfer?.files || [])].map((x) => ({ name: x.name, size: x.size })); if (files.length) H.startUploads(f, files); }
  }));
  document.addEventListener('dragleave', (e) => e.target.closest?.('[data-drop]')?.classList.remove('is-over'));

  function confirmDelete(f, names, trigger) {
    U.rememberFocus(trigger);
    const main = node(`<div><p>将从 ${esc(conn(f).label)} 的 <span class="hu-mono">${esc(f.cwd)}</span> 永久删除以下 ${names.length} 项，不经过回收站。</p><ul class="ssh-list">${names.slice(0, 6).map((n) => `<li>${esc(n)}</li>`).join('')}${names.length > 6 ? `<li>…另外 ${names.length - 6} 项</li>` : ''}</ul></div>`);
    Kit.confirm({ title: `删除 ${names.length} 项？`, message: main, confirmLabel: '删除', danger: true, onConfirm: () => {
      H.data.fs[f.cwd] = H.data.fs[f.cwd].filter((e) => !names.includes(e.name)); f.selected = []; H.render(); U.toast(`已删除 ${names.length} 项`);
    }, onClose: () => queueMicrotask(() => { if (!document.activeElement || document.activeElement === document.body) document.querySelector('.ssh-fname')?.focus(); }) });
  }
  function promptName(f, title, initial, apply, trigger) {
    U.rememberFocus(trigger);
    const main = node(`<div class="hu-field"><label for="nm-in">名称</label><input id="nm-in" class="hu-input" value="${esc(initial)}" autocomplete="off" spellcheck="false"><p class="hu-field-error" id="nm-err" hidden></p></div>`);
    U.dialog({ title, main, primary: { label: '确定', onSubmit: () => {
      const v = $('#nm-in', main).value.trim(); const err = $('#nm-err', main);
      const bad = !v ? '名称不能为空' : /\//.test(v) ? '名称不能包含 /' : (H.data.fs[f.cwd] || []).some((e) => e.name === v && v !== initial) ? `“${v}”已存在` : '';
      if (bad) { err.textContent = bad; err.hidden = false; $('#nm-in', main).setAttribute('aria-invalid', 'true'); $('#nm-in', main).focus(); return false; }
      apply(v);
    } }, fallbackFocus: () => document.querySelector('.ssh-fname')?.focus() });
    setTimeout(() => { const i = $('#nm-in'); i?.focus(); i?.select(); }, 30);
  }

  /* ---------- 传输 ---------- */
  function mkTransfer(f, o) {
    const c = conn(f);
    const t = { id: H.id('t'), connId: c.id, sessionId: c.id, host: c.label, rate: 0, done: 0, state: 'running', err: '', ...o };
    t.rate = Math.max(300 * 1024, Math.min(38 * 1024 * 1024, t.size / 9)) * (0.85 + (H.seq % 7) / 20);
    H.transfers.push(t); return t;
  }
  H.startUploads = async function (f, files) {
    const c = conn(f); if (!c || c.status !== 'ready') return U.toast('连接不可用，无法上传');
    let all = null; const total = files.length;
    for (let i = 0; i < files.length; i++) {
      const file = { ...files[i] }; const exists = (H.data.fs[f.cwd] || []).find((e) => e.name === file.name);
      let action = 'new';
      if (exists) {
        action = all || await askConflict(file, exists, total - i, f);
        if (action && action.all) { all = action.action; action = action.action; }
        if (action === 'cancel') { U.toast(`已取消，其余 ${total - i} 项未上传`); break; }
        if (action === 'skip') { H.transfers.push({ id: H.id('t'), connId: c.id, sessionId: c.id, host: c.label, name: file.name, dir: 'up', size: file.size, done: 0, rate: 0, state: 'skipped', err: '', src: '本机', dst: f.cwd }); continue; }
        if (action === 'keep') file.name = uniqueName(f.cwd, file.name);
      }
      mkTransfer(f, { name: file.name, dir: 'up', size: file.size, src: `本机/${files[i].name}`, dst: join(f.cwd, file.name), cwd: f.cwd, overwrite: action === 'overwrite', part: action === 'overwrite' && !CAPS.atomic ? `.${file.name}.huhu-part` : '' });
    }
    H.render(); H.ensureTicker(); H.renderStatus();
  };
  function uniqueName(cwd, name) {
    const m = name.match(/^(.*?)(\.[^.]+)?$/); let n = 1; let cand;
    do { cand = `${m[1]} (${n++})${m[2] || ''}`; } while ((H.data.fs[cwd] || []).some((e) => e.name === cand));
    return cand;
  }
  function askConflict(file, exists, remaining, f) {
    return new Promise((resolve) => {
      let decided = false; const done = (v) => { if (!decided) { decided = true; resolve(v); } };
      const main = node(`<div><p>目标目录 <span class="ssh-mono">${esc(f.cwd)}</span> 中已有同名文件 <b>${esc(file.name)}</b>。</p>
        ${U.gtable({ label: '同名文件对比', cols: '90px 90px 1fr', head: ['', '大小', '修改时间'], rows: [{ cells: ['远端已有', fmtSize(exists.size), exists.mtime] }, { cells: ['要上传的', fmtSize(file.size), '刚刚'] }] })}
        ${CAPS.atomic ? '' : `<p class="ssh-hint">${icon('info', 14)} 此服务器不支持原子替换：覆盖时先写入临时文件，校验完成后才发布，期间目标仍是旧内容。</p>`}
        ${remaining > 1 ? `<label class="ssh-check"><input type="checkbox" id="cf-all"> 对剩余 ${remaining} 项同名冲突都这样处理</label>` : ''}</div>`);
      const pick = (action) => (d) => { done({ action, all: !!$('#cf-all', main)?.checked }); d.close('x'); };
      U.dialog({ title: '同名文件', main, primary: { label: '覆盖', onSubmit: () => { done({ action: 'overwrite', all: !!$('#cf-all', main)?.checked }); } },
        extra: [{ label: '跳过', ghost: true, onClick: pick('skip') }, { label: '保留两者', ghost: true, onClick: pick('keep') }],
        onClose: () => done('cancel'), fallbackFocus: () => document.querySelector('.ssh-fname')?.focus() });
    }).then((r) => (typeof r === 'string' ? r : r));
  }
  function startDownloads(f, names) {
    const c = conn(f); if (!c || c.status !== 'ready') return U.toast('连接不可用，无法下载');
    names.forEach((n) => { const e = H.data.fs[f.cwd].find((x) => x.name === n); if (e.type === 'd') return; mkTransfer(f, { name: n, dir: 'down', size: e.size, src: join(f.cwd, n), dst: `本机/Downloads/${n}`, cwd: f.cwd, failAt: n.startsWith('pg_dump') ? 0.4 : 0 }); });
    H.render(); H.ensureTicker(); H.renderStatus(); U.toast(`已加入 ${names.length} 个下载，可在传输中心查看`);
  }

  let ticker = null;
  H.ensureTicker = function () {
    if (ticker) return;
    ticker = setInterval(() => {
      let changed = false; let live = false;
      H.transfers.forEach((t) => {
        if (t.state !== 'running') return; live = true;
        t.done = Math.min(t.size, t.done + t.rate * 0.25);
        if (t.failAt && !t.failedOnce && t.done >= t.size * t.failAt) { t.state = 'failed'; t.failedOnce = true; t.err = 'SFTP 读取被拒绝：权限 -rw-r-----，属组 dbbackup（第 ' + fmtSize(t.done) + ' 字节处）'; changed = true; return; }
        if (t.done >= t.size) { t.state = 'done'; t.done = t.size; t.part = ''; changed = true; finish(t); }
      });
      $$('[data-trid]').forEach((li) => { const t = H.transfers.find((x) => x.id === li.dataset.trid); if (!t) return; const p = li.querySelector('progress'); if (p) p.value = H.pct(t); const sm = li.querySelector('small'); if (sm) sm.textContent = H.trState(t); });
      $$('[data-tcrow]').forEach((tr) => { const t = H.transfers.find((x) => x.id === tr.dataset.tcrow); if (!t) return; const p = tr.querySelector('progress'); if (p) p.value = H.pct(t); const sm = tr.querySelector('[data-tr-state]'); if (sm) sm.textContent = H.trState(t); const sp = tr.querySelector('[data-tr-done]'); if (sp) sp.textContent = `${fmtSize(t.done)} / ${fmtSize(t.size)}`; });
      if (changed) { H.render(); H.refreshTC(); H.renderStatus(); }
      if (!live) { clearInterval(ticker); ticker = null; }
    }, 250);
  };
  function finish(t) {
    if (t.dir === 'up' && t.cwd && H.data.fs[t.cwd]) {
      const list = H.data.fs[t.cwd]; const i = list.findIndex((e) => e.name === t.name);
      const entry = { name: t.name, type: 'f', size: t.size, mtime: '2026-11-30 10:46', perm: '-rw-r--r--', extra: '' };
      if (i >= 0) list[i] = entry; else list.push(entry);
    }
  }
  Object.assign(A, {
    'tr-pause': (b) => { const t = H.transfers.find((x) => x.id === b.dataset.t); t.state = 'paused'; H.render(); H.refreshTC(); U.restoreFocus('trb-' + t.id); },
    'tr-resume': (b) => { const t = H.transfers.find((x) => x.id === b.dataset.t); t.state = 'running'; H.ensureTicker(); H.render(); H.refreshTC(); U.restoreFocus('trb-' + t.id); },
    'tr-retry': (b) => {
      const t = H.transfers.find((x) => x.id === b.dataset.t); const c = H.sessions.find((x) => x.id === t.connId);
      if (!c || c.status !== 'ready') { U.toast('连接仍是断开状态，请先重新连接'); return; }
      const from = CAPS.resume ? Math.round(t.done / t.size * 100) : 0;
      t.checkNote = CAPS.resume ? `已复核源文件未变化、部分目标 ${fmtSize(t.done)} 完整，从 ${from}% 续传` : '服务器不支持续传，将从头开始';
      if (!CAPS.resume) t.done = 0; t.state = 'running'; t.err = ''; H.ensureTicker(); H.render(); H.refreshTC(); U.restoreFocus('trb-' + t.id);
    },
    'tr-remove': (b) => { H.transfers = H.transfers.filter((x) => x.id !== b.dataset.t); H.render(); H.refreshTC(); H.renderStatus(); },
  });

  /* ---------- 传输中心 ---------- */
  let tcMain = null; let tcFilter = [];
  H.refreshTC = function () { if (tcMain?.isConnected) renderTC(); };
  function renderTC() {
    const list = H.transfers.filter((t) => !tcFilter.length || tcFilter.includes(t.state)); const n = H.transfers.length;
    tcMain.querySelector('[data-tc-body]').innerHTML = n === 0 ? `<div class="hu-empty"><span class="hu-empty-icon">${icon('upload', 20)}</span><p class="hu-empty-title">还没有传输</p><p class="hu-empty-text">从文件面板上传或下载后会出现在这里。</p></div>`
      : U.gtable({ label: '传输列表', density: 'standard', cols: 'minmax(150px,1.1fr) minmax(170px,1.4fr) 130px minmax(100px,.9fr) 118px', min: '',
        head: ['文件', '来源 → 目标', '进度', '状态', ''],
        rows: list.map((t) => ({ attrs: `data-tcrow="${t.id}"`, cells: [
          { cls: 'hu-cell is-wrap', html: `<div class="ssh-stack"><b class="hu-ellip">${icon(t.dir === 'up' ? 'upload' : 'download', 13)} ${esc(t.name)}</b><small class="hu-faint">${esc(t.host)}${t.part ? ' · 临时文件 ' + esc(t.part) : ''}</small></div>` },
          { cls: 'hu-mono hu-muted is-wrap', html: `${esc(t.src)} → ${esc(t.dst)}` },
          { cls: 'is-wrap', html: `<div class="ssh-stack"><progress max="100" value="${H.pct(t)}" aria-label="${esc(t.name)} 进度"></progress><small class="hu-faint" data-tr-done>${fmtSize(t.done)} / ${fmtSize(t.size)}</small></div>` },
          { cls: 'is-wrap', html: `<div class="ssh-stack"><span data-tr-state>${H.trState(t)}</span>${t.err ? `<small class="ssh-err">${esc(t.err)}</small>` : ''}${t.checkNote ? `<small class="hu-faint">${esc(t.checkNote)}</small>` : ''}</div>` },
          { cls: 'is-end', html: `<span class="ssh-rowbtns">
            ${t.state === 'running' ? `<button type="button" class="hu-btn is-sm" data-act="tr-pause" data-t="${t.id}" data-fk="trb-${t.id}">暂停</button>` : ''}
            ${t.state === 'paused' ? `<button type="button" class="hu-btn is-sm" data-act="tr-resume" data-t="${t.id}" data-fk="trb-${t.id}">恢复</button>` : ''}
            ${['failed', 'interrupted'].includes(t.state) ? `<button type="button" class="hu-btn is-sm is-primary" data-act="tr-retry" data-t="${t.id}" data-fk="trb-${t.id}">重试</button>` : ''}
            ${['done', 'skipped', 'failed', 'interrupted'].includes(t.state) ? `<button type="button" class="hu-btn is-icon is-ghost is-sm" data-act="tr-remove" data-t="${t.id}" aria-label="移除 ${esc(t.name)}">${icon('x', 14)}</button>` : ''}</span>` },
        ] })) }) + (list.length === 0 ? '<p class="ssh-hint">没有符合筛选条件的传输。</p>' : '');
  }
  H.openTransferCenter = function (trigger) {
    U.rememberFocus(trigger);
    tcMain = node(`<div class="ssh-tc"><div class="ssh-tc-bar" data-tc-filter></div><p class="ssh-hint">${icon('info', 14)} 关闭面板或这个窗口不会停止传输。覆盖时先写入临时文件，校验完成后才发布；服务器不支持原子替换，两步之间远端被改会提示冲突。断线时进行中的传输标记为“中断”，重试前会复核源文件和部分目标。</p><div data-tc-body></div></div>`);
    Kit.multiSelect($('[data-tc-filter]', tcMain), { label: '状态', options: [['running', '进行中'], ['paused', '已暂停'], ['failed', '失败'], ['interrupted', '中断'], ['done', '完成'], ['skipped', '已跳过']].map(([value, label]) => ({ value, label })), value: tcFilter, onChange: (v) => { tcFilter = v; renderTC(); } });
    renderTC();
    U.dialog({ title: '传输中心', main: tcMain, xl: true, primary: { label: '完成' }, noCancel: true, fallbackFocus: () => document.querySelector('[data-fk^="tc-open"]')?.focus() });
  };

  /* ---------- 文本编辑与保存冲突 ---------- */
  function openEditor(f, path, e) {
    const c = conn(f); const draft = c.drafts[path]; const base = H.data.fileText[path] ?? `# ${e.name}\n（演示文本）\n`;
    let version = e.mtime; const main = node(`<div class="ssh-editor"><div class="ssh-editor-meta"><span class="ssh-mono">${esc(path)}</span><span class="ssh-faint">版本 ${esc(version)} · ${esc(e.perm)} · ${fmtSize(e.size)}</span></div>
      ${draft !== undefined ? `<div class="hu-banner hu-banner-warning ssh-banner" role="status">${icon('info')}<span>已恢复上次未保存的草稿。</span></div>` : ''}
      <div data-conflict></div><label class="ssh-sr" for="ed-ta">${esc(e.name)} 的内容</label><textarea id="ed-ta" class="hu-input ssh-textarea" spellcheck="false">${esc(draft ?? base)}</textarea></div>`);
    const ta = $('#ed-ta', main);
    const save = (how) => {
      H.data.fileText[path] = ta.value; e.size = new Blob([ta.value]).size; e.mtime = '2026-11-30 10:47'; delete c.drafts[path];
      U.toast(`已保存 ${e.name}${how === 'overwrite' ? '（覆盖了远端的较新版本）' : ''}`); H.render();
    };
    const dlg = U.dialog({ title: `编辑 ${e.name}`, main, wide: true, primary: { label: '保存', onSubmit: (ev, d) => {
      if (H.demo.remoteChanged) {
        H.demo.remoteChanged = false; c.drafts[path] = ta.value; H.render(); H.syncDemo?.();
        const box = $('[data-conflict]', main);
        box.innerHTML = `<div class="hu-banner hu-banner-danger ssh-banner" role="alert">${icon('alert')}<span><b>保存冲突：</b>远端文件在你编辑期间被修改（版本 ${esc(version)} → 2026-11-30 10:46，修改者 root）。你的草稿已保留，没有写入。
          <span class="ssh-inline-actions"><button type="button" class="hu-btn is-sm" data-c="overwrite">覆盖远端</button><button type="button" class="hu-btn is-sm" data-c="copy">另存为副本</button><button type="button" class="hu-btn is-sm is-ghost" data-c="keep">保留草稿并关闭</button></span></span></div>`;
        box.querySelector('[data-c="overwrite"]').addEventListener('click', () => { save('overwrite'); d.close('ok'); });
        box.querySelector('[data-c="copy"]').addEventListener('click', () => { const n = uniqueName(f.cwd, e.name); H.data.fs[f.cwd].push({ ...e, name: n, size: new Blob([ta.value]).size }); delete c.drafts[path]; H.render(); U.toast(`已另存为 ${n}`); d.close('ok'); });
        box.querySelector('[data-c="keep"]').addEventListener('click', () => { U.toast('草稿已保留，文件列表中标有“有草稿”'); d.close('x'); });
        box.querySelector('[data-c="overwrite"]').focus();
        return false;
      }
      save();
    } }, onClose: () => { if (ta.value !== (H.data.fileText[path] ?? base) && c.drafts[path] === undefined) { c.drafts[path] = ta.value; H.render(); } }, fallbackFocus: () => document.querySelector('.ssh-fname')?.focus() });
    ta.focus();
  }
})();
