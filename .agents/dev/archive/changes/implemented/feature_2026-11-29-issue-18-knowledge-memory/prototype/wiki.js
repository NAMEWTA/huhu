/* Wiki：首页（_index）、页面（Current picture / 结论→来源→历史 / 人工与生成 / override 三方 diff）、构建状态（manifest、四阶段）、增量重编预览。 */
(function () {
  'use strict';
  const M = window.M; const h = M.h; const K = window.Kit;

  const TYPES = [['entity', '实体', 'entities'], ['topic', '主题', 'topics'], ['relation', '关系', 'relations'], ['metric', '指标', 'metrics'], ['open_question', '未解问题', 'open_questions']];
  const WST = { fresh: ['最新', 'success'], stale: ['待更新', 'warning'], blocked: ['已封禁', 'danger'], conflict: ['有冲突待审', 'danger'] };
  const BST = { success: ['成功', 'success'], partial: ['部分覆盖 · partial', 'warning'], noop: ['无变化', null], failed: ['失败', 'danger'], cancelled: ['已取消', 'warning'], running: ['构建中', 'accent'] };

  /** 构建说明；partial 时追加缺失范围与最后成功版本。 */
  M.buildNote = (b) => {
    if (M.buildState(b) !== 'partial') return b.note;
    const miss = [...b.manifest.failed, ...b.manifest.skipped].map((x) => x.path.split('/').pop()).join('、');
    const ls = M.lastSuccess();
    return `${b.note}；缺失范围：${miss}；最后成功版本：${ls ? M.fmtDT(ls.at) : '无'}`;
  };

  M.wikiText = (text) => text.split(/\[\[(.+?)\]\]/).map((t, i) => {
    if (!(i % 2)) return t;
    const p = M.S.wiki.find((w) => w.title === t || (w.aliases || []).includes(t));
    return p ? h('button', { type: 'button', class: 'mem-wikilink', title: `打开 ${p.path}`, onclick: () => { M.S.ui.selWiki = p.id; M.S.ui.wikiView = 'page'; M.render(); } }, t) : h('span', { class: 'mem-redlink', title: '红链：没有对应页面，这是一个知识缺口，不会自动造页' }, t);
  });

  M.viewWiki = function viewWiki() {
    const u = M.S.ui; const S = M.S;
    const wrap = h('div', { class: 'hu-page mem-page' });
    const originals = S.notes.filter((n) => n.admitted).length;
    if (S.flags.noMaterials) { wrap.append(M.empty('file', '没有可编译的资料', '这个 Vault 里还没有纳入 Wiki 的笔记或附件。先在“来源”里选择目录并开启 Wiki 用途。', M.btn('去来源设置', { onclick: () => { u.mode = 'memory'; u.memTab = 'sources'; M.render(); } }))); return wrap; }
    if (S.flags.wikiNever) { wrap.append(M.empty('wiki', 'Wiki 还没有生成', `原件都在（${originals} 个文件），只是还没有编译成 Wiki 页面。生成不会修改任何原文件。`, M.btn(S.running ? '构建中…' : '立即生成', { primary: true, write: true, disabled: !!S.running, fk: 'wiki-gen', onclick: async () => { S.flags.wikiNever = false; u.wikiView = 'build'; await M.runBuild('manual'); } }))); return wrap; }
    const cnt = M.wikiCounts(); const last = M.lastSuccess(); const latest = S.builds[0];
    wrap.append(h('div', { class: 'hu-toolbar mem-toolbar' },
      h('div', { class: 'hu-toolbar-start' }, h('strong', null, 'Wiki'),
        h('span', { class: 'mem-muted' }, `${S.wiki.length} 页`), cnt.stale ? M.badge(`${cnt.stale} 页待更新`, 'warning') : null, M.coverageLabel() ? M.badge(M.coverageLabel(), 'warning', '输入覆盖不完整：见“构建状态”里的缺失范围') : null, M.wikiAllCurrent() ? M.badge('全部最新', 'success') : null, cnt.conflict ? M.badge(`${cnt.conflict} 冲突`, 'danger') : null, cnt.gaps ? M.badge(`${cnt.gaps} 缺口`) : null,
        h('span', { class: 'mem-muted' }, `最后成功构建 ${last ? M.fmtDT(last.at) : '—'}`), latest && latest !== last ? M.badge(`最近尝试：${BST[M.buildState(latest)][0]}`, BST[M.buildState(latest)][1]) : null),
      h('div', { class: 'hu-toolbar-end' }, M.btn('更新预览…', { icon: 'layers', write: true, fk: 'wiki-preview', title: '只重编受影响的页面；人工块逐字保留', onclick: () => M.dlgWikiPreview() }), M.btn(S.running ? '构建中…' : '立即更新', { primary: true, icon: 'refresh', write: true, disabled: !!S.running, fk: 'wiki-now', onclick: updateNow }))));
    if (u.wikiError) wrap.append(h('div', { class: 'mem-pad' }, M.alert('danger', u.wikiError, M.btn('重试', { sm: true, onclick: updateNow }))));
    if (!S.flags.modelConfigured) wrap.append(h('div', { class: 'mem-pad' }, M.alert('warning', 'blocked:model-unconfigured：尚未配置模型，Wiki 无法更新；原件与已发布页面仍可阅读，搜索回退到当前原文。')));
    const nav = h('nav', { class: 'mem-wikinav', 'aria-label': 'Wiki 导航' },
      navItem('home', '首页 _index', 'home'), navItem('build', '构建状态', 'refresh', S.running ? M.badge('构建中', 'accent') : null),
      TYPES.map(([t, label]) => { const list = S.wiki.filter((w) => w.type === t); if (!list.length) return null; return h('div', { class: 'mem-wikigroup' }, h('div', { class: 'mem-wikigroup-h' }, `${label} · ${list.length}`), list.map((p) => { const [st, tone] = WST[p.status]; return h('button', { type: 'button', class: 'mem-wikinav-item', 'aria-current': u.wikiView === 'page' && u.selWiki === p.id ? 'page' : null, 'data-fk': 'wp-' + p.id, onclick: () => { u.selWiki = p.id; u.wikiView = 'page'; M.render(); } }, h('span', { class: 'hu-ellip' }, p.title), p.status === 'fresh' ? null : M.badge(st, tone)); })); }));
    const main = u.wikiView === 'build' ? buildView() : u.wikiView === 'page' ? pageView(S.wiki.find((w) => w.id === u.selWiki) || S.wiki[0]) : homeView();
    wrap.append(h('div', { class: 'mem-wikiwrap' }, nav, main));
    return wrap;
  };
  function navItem(id, label, ic, extra) { const u = M.S.ui; return h('button', { type: 'button', class: 'mem-wikinav-item', 'aria-current': u.wikiView === id ? 'page' : null, 'data-fk': 'wv-' + id, onclick: () => { u.wikiView = id; M.render(); } }, h('span', { class: 'mem-inline' }, M.icon(ic, 14), label), extra); }
  async function updateNow() { M.S.ui.wikiView = 'build'; M.S.ui.wikiError = null; await M.runBuild('manual'); const b = M.S.builds[0]; if (b.status === 'failed' && M.S.flags.modelConfigured) M.toast('更新失败：待处理页面已保留，可重试', { tone: 'danger', duration: 3000 }); else if (M.buildState(b) === 'partial') M.toast(`部分覆盖：已发布 ${b.published} 个页面，${b.manifest.failed.length} 个输入失败、${b.manifest.skipped.length} 个被跳过`, { duration: 3600 }); else if (b.status === 'success') M.toast(`已发布 ${b.published} 个页面`, { duration: 2600 }); else if (b.status === 'noop') M.toast('无变化（no-op）', { duration: 2200 }); }

  /* ---------- 首页 ---------- */
  function homeView() {
    const S = M.S; const cnt = M.wikiCounts(); const last = M.lastSuccess();
    const stat = (label, v, tone) => h('div', { class: 'hu-card mem-stat' }, h('div', { class: 'hu-stat' }, h('div', { class: 'hu-stat-label' }, label), h('div', { class: 'hu-stat-value', style: tone ? `color:var(--${tone}-text)` : '' }, String(v))));
    const gaps = S.wiki.filter((w) => w.gap); const red = [];
    S.wiki.forEach((w) => w.blocks.forEach((b) => (b.text.match(/\[\[(.+?)\]\]/g) || []).forEach((m) => { const t = m.slice(2, -2); if (!S.wiki.some((x) => x.title === t || (x.aliases || []).includes(t))) red.push({ t, w }); })));
    const first = S.wiki.find((w) => w.type === 'entity');
    return h('div', { class: 'mem-wikipage', 'data-scroll': 'wikihome' },
      h('div', { class: 'mem-detail-head' }, h('div', { class: 'mem-inline' }, M.badge('_index.md', 'accent'), M.badge('受管 · 只读')), h('h2', { class: 'mem-detail-title' }, 'Wiki 首页'), h('div', { class: 'mem-muted' }, '短而有用的路由页：从这里读起，再展开需要的页面，不把整库塞进上下文。')),
      h('div', { class: 'mem-stats' }, stat('页面', S.wiki.length), stat('待更新', cnt.stale, cnt.stale ? 'warning' : null), stat('冲突', cnt.conflict, cnt.conflict ? 'danger' : null), stat('知识缺口', cnt.gaps + red.length), stat('输入覆盖', M.coverageLabel() ? M.coverageLabel().replace('部分覆盖 · ', '部分 · ') : '完整', M.coverageLabel() ? 'warning' : null)),
      h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-body mem-stack' }, h('strong', null, '从哪里开始'), h('p', { class: 'mem-p' }, '先读实体页 ', first ? M.wikiText(`[[${first.title}]]`) : '—', ' 了解项目全貌，再按主题进入 ', M.wikiText('[[桌面框架]]'), '、', M.wikiText('[[发布与打包]]'), '。需要原句时点结论后的来源，打开准确的原文修订。'))),
      h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-body mem-stack' }, h('strong', null, '最近更新'),
        last ? h('div', { class: 'mem-inline' }, M.badge('最后成功', 'success'), h('span', null, `${M.fmtDT(last.at)} · ${M.buildNote(last)}`)) : h('span', { class: 'mem-muted' }, '还没有完整成功的构建'),
        S.builds[0] !== last ? h('div', { class: 'mem-inline' }, M.badge('最近尝试', BST[M.buildState(S.builds[0])][1]), h('span', null, `${M.fmtDT(S.builds[0].at)} · ${BST[M.buildState(S.builds[0])][0]} · ${M.buildNote(S.builds[0])}`)) : null,
        h('div', null, M.btn('查看构建', { sm: true, onclick: () => { S.ui.wikiView = 'build'; S.ui.selBuild = S.builds[0].id; M.render(); } })))),
      ...TYPES.map(([t, label, dir]) => { const list = S.wiki.filter((w) => w.type === t); return M.section(`${label}（${dir}/）`, list.length ? M.table({ label, density: 'compact', cols: 'minmax(0,1fr) 96px 120px', head: ['页面', '状态', '最近检查'], rows: list.map((p) => ({ key: p.id, onClick: () => { S.ui.selWiki = p.id; S.ui.wikiView = 'page'; M.render(); }, cells: [p.title, M.badge(WST[p.status][0], WST[p.status][1]), h('span', { class: 'mem-muted' }, M.fmtDT(p.checked))] })) }) : h('div', { class: 'mem-muted' }, t === 'relation' ? '还没有关系页：关系按来源分片生成，当前集合没有足够的跨实体证据。' : '没有页面')); }),
      M.section('未解问题与缺口', gaps.length || red.length ? h('ul', { class: 'mem-ul' }, gaps.map((w) => h('li', null, h('button', { type: 'button', class: 'mem-wikilink', onclick: () => { S.ui.selWiki = w.id; S.ui.wikiView = 'page'; M.render(); } }, w.title), `：${w.gap}`)), red.map((r) => h('li', null, h('span', { class: 'mem-redlink' }, r.t), `：红链，出现在《${r.w.title}》，还没有对应页面（不会自动造页）`))) : h('div', { class: 'mem-muted' }, '没有记录的缺口。')));
  }

  /* ---------- 页面 ---------- */
  function pageView(w) {
    const S = M.S; const u = S.ui; const [st, tone] = WST[w.status];
    const plan = M.wikiPlan().find((p) => p.page.id === w.id);
    const typeLabel = TYPES.find((t) => t[0] === w.type)[1];
    const stale = w.status !== 'fresh';
    const body = h('div', { class: 'mem-wikipage', 'data-scroll': 'wiki' },
      h('div', { class: 'mem-detail-head' }, h('div', { class: 'mem-inline' }, M.badge(typeLabel, 'info'), M.badge(st, tone), M.coverageLabel() ? M.badge('编译集合部分覆盖', 'warning', '构建时有输入失败或被跳过；页面只基于已处理的输入') : null, M.badge(`pageRevision r${w.rev}`)), h('h2', { class: 'mem-detail-title' }, w.title), h('div', { class: 'mem-muted hu-mono' }, `${w.path} · ${w.generator} · inputHash ${w.inputHash} · 生成 ${M.fmtDT(w.generatedAt)}`), w.aliases ? h('div', { class: 'mem-muted' }, `别名：${w.aliases.join('、')}（别名按类型与证据登记，不按相似拼写合并）`) : null),
      stale ? M.alert(w.status === 'blocked' ? 'danger' : 'warning', h('div', { class: 'mem-stack' }, h('div', null, h('strong', null, w.status === 'blocked' ? '部分结论已封禁：' : w.status === 'conflict' ? '人工改动与新来源冲突：' : '原件在，这页待更新：'), '下面的结论还没有核对最新来源，不会作为当前结论返回给 Agent。'), h('ul', { class: 'mem-ul' }, w.reasons.map((r) => h('li', null, r))), h('div', { class: 'mem-muted' }, `最近检查 ${M.fmtDT(w.checked)} · 最后成功发布 ${M.fmtDT(w.generatedAt)}`)),
        h('span', { class: 'mem-row-actions' }, M.btn('立即更新', { primary: true, sm: true, write: true, disabled: !!S.running, onclick: updateNow }), M.btn('更新预览…', { sm: true, write: true, onclick: () => M.dlgWikiPreview() }))) : null,
      w.gap ? M.alert('info', h('span', null, h('strong', null, '知识缺口：'), w.gap, '。已确认范围内没有找到这类材料，不等于世界上不存在。')) : null,
      w.blocks.map((b) => block(w, b, plan.changes.find((c) => c.block === b))),
      h('div', { class: 'mem-row-actions' }, M.btn('版本比较', { sm: true, icon: 'history', onclick: () => versionDiff(w) })));
    return body;
  }
  function citeBtn(r, dead) {
    const p = M.parseRef(r); const st = M.refState(r);
    const label = p.kind === 'src' ? `原文 ${p.path.split('/').pop().replace(/\.md$/, '')}@r${p.rev}` : r;
    const cur = p.kind === 'src' ? (M.noteByPath(p.path) || {}).rev : (M.memById(p.id) ? M.cur(M.memById(p.id)).rev : null);
    return h('button', { type: 'button', class: 'mem-cite', disabled: st.s === 'gone', title: st.s === 'gone' ? st.why : p.kind === 'src' ? `打开原文 ${p.path} 的 r${p.rev}（当前 r${cur}）` : `打开 ${p.id}`, onclick: () => { if (p.kind === 'src') { M.openNoteAt(p.path); M.toast(`已打开原文：引用的是 r${p.rev}，当前是 r${cur}`, { duration: 2600 }); } else M.openMemory(p.id, 'evidence'); } }, M.icon('link', 11), label, st.s === 'stale' ? h('span', { class: 'mem-cite-stale' }, `→ r${cur}`) : null);
  }
  function history(b) {
    const items = [];
    b.refs.forEach((r) => { const p = M.parseRef(r); if (p.kind !== 'mem') return; const m = M.memById(p.id); if (!m) return; m.revisions.forEach((v) => items.push(h('li', null, h('span', { class: 'hu-mono' }, `${m.id}@r${v.rev}`), `：${v.statement}`, h('span', { class: 'mem-muted' }, ` 有效 ${M.fmtRange(v.validFrom, v.validTo)}`)))); });
    b.refs.forEach((r) => { const p = M.parseRef(r); if (p.kind === 'src') items.push(h('li', null, h('span', { class: 'hu-mono' }, `${p.path}@r${p.rev}`), h('span', { class: 'mem-muted' }, ` 引用的原文修订；当前 r${(M.noteByPath(p.path) || {}).rev || '—'}`))); });
    return items;
  }
  function block(w, b, ch) {
    const human = b.kind === 'human'; const summary = b.role === 'summary';
    const dead = b.state === 'retracted' || b.state === 'revoked';
    const editable = M.canWrite();
    const el = h('div', { class: 'mem-block' + (human ? ' is-human' : '') + (dead ? ' is-dead' : '') + (summary ? ' is-summary' : ''), 'data-kind': b.kind },
      h('div', { class: 'mem-block-tag' }, summary ? [M.icon('sparkles', 12), 'Current picture'] : human ? [M.icon('lock', 12), '人工块'] : b.override ? [M.icon('edit', 12), '人工改动'] : [M.icon('sparkles', 12), '生成']),
      h('div', { class: 'mem-block-main' }, h('p', { class: 'mem-p' }, M.wikiText(b.text)),
        h('div', { class: 'mem-inline' }, b.refs.map((r) => citeBtn(r)), b.state === 'disputed' ? M.badge('矛盾', 'warning') : null, b.state === 'revoked' ? M.badge('来源已撤销 · 失效', 'warning') : null, b.state === 'retracted' ? M.badge('来源已遗忘 · 已撤回', 'danger') : null, b.override ? M.badge('override · 机器区被人工改过', 'warning') : null, human ? h('span', { class: 'mem-muted' }, `${b.author} · ${M.fmtDT(b.editedAt)} · 重编时逐字保留`) : null),
        b.refs.length ? h('details', { class: 'mem-why' }, h('summary', null, '来源与历史'), h('ul', { class: 'mem-ul' }, history(b))) : null,
        ch && ch.kind === 'conflict' ? h('div', { class: 'mem-three' }, h('div', null, h('div', { class: 'mem-muted' }, 'base（上次生成）'), h('p', { class: 'mem-old' }, ch.base)), h('div', null, h('div', { class: 'mem-muted' }, '人工（当前）'), h('p', { class: 'mem-p mem-human' }, ch.human)), h('div', null, h('div', { class: 'mem-muted' }, '新生成'), h('p', { class: 'mem-new' }, ch.after))) : null,
        !dead && editable ? h('div', { class: 'mem-row-actions' }, M.btn(human ? '编辑' : '编辑（形成 override）', { sm: true, ghost: true, icon: 'edit', onclick: () => editBlock(w, b) })) : null));
    return el;
  }
  function editBlock(w, b) {
    const ta = M.textarea({ rows: 4, value: b.text });
    K.dialog({ title: b.kind === 'human' ? '编辑人工块' : '编辑生成块', main: [b.kind === 'human' ? null : M.alert('info', '修改机器区会形成 override：下次更新遇到新来源时，会并排显示 base / 人工 / 新生成，由你取舍，不会被静默覆盖。'), M.formField('内容', ta, { required: true })], primary: { label: '保存', onSubmit: async () => { const t = ta.value.trim(); if (!t) return false; if (b.kind === 'human') { b.text = t; b.editedAt = M.NOW; } else M.overrideBlock(w.id, b.id, t); M.toast('已保存', { duration: 1800 }); M.render(); } } });
  }
  function versionDiff(w) {
    const hist = w.history || [];
    if (!hist.length) { K.dialog({ title: `版本比较 · ${w.title}`, main: M.empty('history', '还没有可比较的历史版本', '页面发布新版本后，这里会显示与上一版的差异。回滚是新的发布，不直接覆盖当前文件。'), primary: null }); return; }
    const prev = hist[hist.length - 1]; const lines = []; const before = prev.blocks.map((b) => b.text); const after = w.blocks.map((b) => b.text);
    before.forEach((t) => lines.push([after.includes(t) ? 'same' : 'del', t])); after.forEach((t) => { if (!before.includes(t)) lines.push(['add', t]); });
    K.dialog({ title: `版本比较 · ${w.title}`, wide: true, main: [h('div', { class: 'mem-muted' }, `r${prev.rev} → r${w.rev}`), ...lines.map(([k, t]) => h('div', { class: 'mem-diff-line is-' + k }, h('span', { class: 'mem-diff-mark' }, k === 'add' ? '+' : k === 'del' ? '−' : ' '), t))], primary: null });
  }

  /* ---------- 构建状态 ---------- */
  function buildView() {
    const S = M.S; const u = S.ui; const last = M.lastSuccess(); const b = S.builds.find((x) => x.id === u.selBuild) || S.builds[0];
    const stepIco = (s) => (s === 'done' ? M.icon('check', 13) : s === 'failed' ? M.icon('x', 13) : s === 'running' ? h('span', { class: 'hu-spin mem-spinner' }) : s === 'skipped' ? M.icon('chevron', 12) : h('span', { class: 'mem-dot' }));
    const run = S.running ? S.builds.find((x) => x.id === S.running) : null;
    return h('div', { class: 'mem-wikipage', 'data-scroll': 'build' },
      h('div', { class: 'mem-detail-head' }, h('div', { class: 'mem-inline' }, M.badge('compile', 'accent'), M.badge(`collection ${S.scopes[0].id}`)), h('h2', { class: 'mem-detail-title' }, '构建状态'), h('div', { class: 'mem-muted' }, '“最后成功构建”与“最近尝试”分开：失败的尝试不会改写已发布页面，也不会被当成完整成功。')),
      h('div', { class: 'mem-stats' },
        h('div', { class: 'hu-card mem-stat' }, h('div', { class: 'hu-stat' }, h('div', { class: 'hu-stat-label' }, '最后成功构建'), h('div', { class: 'mem-stat-line' }, last ? M.fmtDT(last.at) : '—'), h('div', { class: 'mem-muted' }, last ? M.buildNote(last) : '还没有覆盖完整的成功构建'))),
        h('div', { class: 'hu-card mem-stat' }, h('div', { class: 'hu-stat' }, h('div', { class: 'hu-stat-label' }, '最近尝试'), h('div', { class: 'mem-inline' }, M.badge(BST[M.buildState(S.builds[0])][0], BST[M.buildState(S.builds[0])][1]), h('span', { class: 'mem-stat-line' }, M.fmtDT(S.builds[0].at))), h('div', { class: 'mem-muted' }, M.buildNote(S.builds[0]))))),
      run ? M.alert('info', h('span', null, '构建中：', M.STAGES[Math.max(0, run.stages.findIndex((s) => s === 'running'))] || '准备'), M.btn('取消', { sm: true, onclick: () => { run.cancel = true; } })) : null,
      b ? h('div', { class: 'hu-card' }, h('div', { class: 'hu-card-body mem-stack' },
        h('div', { class: 'mem-inline' }, M.badge(BST[M.buildState(b)][0], BST[M.buildState(b)][1]), M.badge(b.kind === 'manual' ? '手动' : '计划'), h('span', { class: 'mem-muted hu-mono' }, `${b.id} · ${b.occ} · ${M.fmtDT(b.at)}`)),
        h('p', { class: 'mem-p' }, M.buildNote(b) || '构建进行中…'),
        M.buildState(b) === 'partial' ? M.alert('warning', h('span', null, h('strong', null, '这次构建只覆盖了部分输入：'), `${b.manifest.failed.length} 个失败、${b.manifest.skipped.length} 个跳过（见下方 manifest）。已发布 ${b.published} 个页面，缺失范围里的内容没有进入 Wiki；最后成功构建是 ${last ? M.fmtDT(last.at) : '—'}。`)) : null,
        h('ol', { class: 'mem-steps mem-stages', 'aria-label': '构建阶段' }, [['Plan', 'done'], ...M.STAGES.map((t, i) => [t, b.stages[i]]), ['Validate / Publish', b.status === 'success' ? 'done' : b.status === 'running' ? 'pending' : 'skipped']].map(([t, s]) => h('li', { 'data-state': s }, h('span', { class: 'mem-step-ico' }, stepIco(s)), h('span', { class: 'hu-grow' }, t), h('span', { class: 'mem-muted' }, { done: '完成', running: '进行中', pending: '等待', skipped: '未执行', failed: '失败' }[s])))),
        h('div', { class: 'mem-manifest' }, [['expected', '期望'], ['processed', '已处理'], ['failed', '失败'], ['skipped', '跳过']].map(([k, t]) => h('div', { class: 'mem-mcell' }, h('div', { class: 'mem-muted' }, t), h('div', { class: 'mem-mnum' }, String(Array.isArray(b.manifest[k]) ? b.manifest[k].length : b.manifest[k]))))),
        [...b.manifest.failed.map((x) => [x, '失败']), ...b.manifest.skipped.map((x) => [x, '跳过'])].length ? M.table({ label: 'manifest 明细', density: 'compact', cols: '56px minmax(0,1fr) minmax(0,1.2fr)', head: ['状态', '输入', '原因'], rows: [...b.manifest.failed.map((x) => [x, '失败']), ...b.manifest.skipped.map((x) => [x, '跳过'])].map(([x, t], i) => ({ key: x.path + i, cells: [M.badge(t, t === '失败' ? 'danger' : null), h('span', { class: 'hu-mono' }, x.path), x.reason] })) }) : h('div', { class: 'mem-muted' }, 'manifest：没有失败或跳过的输入。'),
        h('div', { class: 'mem-inline' }, h('span', { class: 'mem-muted' }, `费用：${b.cost.tokens} tokens · ¥${b.cost.yuan}`), M.btn('在自动化中心查看 occurrence', { sm: true, icon: 'external', onclick: () => { u.autoFocus = 'wiki'; M.go('automations'); } })))) : null,
      M.section('构建历史', M.table({ label: '构建历史', density: 'compact', cols: '130px 70px 90px minmax(0,1fr)', head: ['时间', '类型', '结果', '说明'], rows: S.builds.map((x) => ({ key: x.id, selected: x.id === b.id, onClick: () => { u.selBuild = x.id; M.render(); }, cells: [M.fmtDT(x.at), x.kind === 'manual' ? '手动' : '计划', M.badge(BST[M.buildState(x)][0], BST[M.buildState(x)][1]), h('span', { class: 'hu-ellip' }, x.note)] })) })));
  }

  /* ---------- 更新预览（含三方冲突取舍）---------- */
  M.dlgWikiPreview = function dlgWikiPreview() {
    if (!M.canWrite()) { M.toast(M.writeBlockReason(), { tone: 'danger' }); return; }
    if (!M.S.flags.modelConfigured) { M.toast('blocked:model-unconfigured · 尚未配置模型，无法更新 Wiki', { tone: 'danger' }); return; }
    const plan = M.wikiPlan(); const dirty = plan.filter((p) => p.dirty); const decisions = {};
    const body = plan.map((p) => {
      const head = h('div', { class: 'mem-wp-head' }, h('strong', null, p.page.title), M.badge(p.dirty ? '受影响' : '输入未变 · no-op', p.dirty ? 'warning' : null), h('span', { class: 'mem-muted hu-mono' }, `${p.page.path} · r${p.page.rev}`));
      if (!p.dirty) return h('div', { class: 'mem-wp' }, head);
      return h('div', { class: 'mem-wp' }, head, p.changes.map((c) => {
        if (c.kind === 'keep-human') return h('div', { class: 'mem-diff-line is-keep' }, M.icon('lock', 13), h('span', null, '人工块保留：'), h('span', { class: 'mem-muted' }, c.block.text.slice(0, 48) + '…'));
        if (c.kind === 'same' || c.kind === 'override-keep') return h('div', { class: 'mem-diff-line is-same' }, M.icon('check', 13), h('span', { class: 'mem-muted' }, c.kind === 'same' ? '输入未变，保持原样' : '人工改动保留（来源未变）'));
        if (c.kind === 'conflict') { decisions[c.block.id + p.page.id] = 'human'; return h('div', { class: 'mem-diff-block' }, h('div', { class: 'mem-muted' }, '三方比较：你改过机器区，来源也变了'), h('div', { class: 'mem-three' }, h('div', null, h('div', { class: 'mem-muted' }, 'base'), h('p', { class: 'mem-old' }, c.base)), h('div', null, h('div', { class: 'mem-muted' }, '人工'), h('p', { class: 'mem-p mem-human' }, c.human)), h('div', null, h('div', { class: 'mem-muted' }, '新生成'), h('p', { class: 'mem-new' }, c.after))), h('div', { class: 'hu-radio-row' }, h('label', null, h('input', { type: 'radio', name: 'ov-' + p.page.id + c.block.id, checked: true, onchange: () => { decisions[c.block.id + p.page.id] = 'human'; } }), '保留我的改动'), h('label', null, h('input', { type: 'radio', name: 'ov-' + p.page.id + c.block.id, onchange: () => { decisions[c.block.id + p.page.id] = 'new'; } }), '采用新生成')));
        }
        return h('div', { class: 'mem-diff-block' }, h('div', { class: 'mem-diff-line is-del' }, h('span', { class: 'mem-diff-mark' }, '−'), c.before.replace(/\[\[|\]\]/g, '')), c.after ? h('div', { class: 'mem-diff-line is-add' }, h('span', { class: 'mem-diff-mark' }, '+'), c.after, h('span', { class: 'mem-muted hu-mono' }, ` ${c.newRefs.join(' ')}`)) : h('div', { class: 'mem-diff-line is-note' }, c.kind === 'revoked' ? '来源已撤销：该结论将移除' : '来源已遗忘/删除/被取代：该结论将被撤回（先阻断，再重编）'));
      }));
    });
    K.dialog({
      title: 'Wiki 增量重编预览', xl: true,
      main: [M.alert(dirty.length ? 'info' : 'success', dirty.length ? `${plan.length} 个页面中 ${dirty.length} 个受影响，只重编受影响的结论；人工块逐字保留。发布前重核输入 hash、来源存活与前继版本。` : '没有受影响的页面：输入未变，不会产生新版本（no-op）。'), ...body],
      foot: h('span', null, M.S.faults.compileFailOnce ? '演示：本次发布将模拟失败一次' : '发布是新版本事件，可在版本比较中查看'),
      primary: dirty.length ? { label: `发布 ${dirty.length} 个页面`, onSubmit: async (api) => {
        await M.sleep(500);
        if (M.S.faults.compileFailOnce) { M.S.faults.compileFailOnce = false; api.setNote('生成失败：模型端点超时。待处理列表已保留，可重试。', 'danger'); M.S.ui.wikiError = '上次更新失败：模型端点超时，待处理页面已保留。'; M.render(); return false; }
        dirty.forEach((p) => { const d = {}; p.changes.forEach((c) => { if (c.kind === 'conflict') d[c.block.id] = decisions[c.block.id + p.page.id]; }); M.publishWiki(p.page.id, d); });
        M.S.ui.wikiError = null; M.toast(`已发布 ${dirty.length} 个页面`, { duration: 2600 }); M.render();
      } } : null,
    });
  };
})();
