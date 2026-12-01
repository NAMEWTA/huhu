/* 带作用域的检索：先按主体/作用域/用途确定候选集合，再在集合内分别做词法与（模拟）向量召回，用 RRF 按名次融合。 */
(function () {
  'use strict';
  const M = window.M;

  const SYN = [
    ['桌面框架', '桌面端', '桌面', 'electron', 'qt6', 'qt', 'react', 'utilityprocess'],
    ['打包', '安装包', 'nsis', '构建', 'dmg', 'appimage', '公证', '发布'],
    ['静态资源', 'cloudflare', 'oss', 'cdn', '托管', '备案'],
    ['测试', 'e2e', 'playwright', 'xvfb'],
    ['中文', '回答', '结论', '依据'],
    ['提交', 'commit', 'feat', 'fix'],
    ['依赖', 'pnpm', 'node_modules', 'eperm'],
  ];

  function terms(q) { return q.toLowerCase().split(/\s+/).filter(Boolean); }
  function bigrams(t) { const out = []; for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2)); return out.length ? out : [t]; }
  function lex(text, ts) {
    const low = text.toLowerCase();
    const all = ts.every((t) => low.includes(t));
    return { all, hits: ts.filter((t) => low.includes(t)) };
  }
  function vec(text, ts) {
    const low = text.toLowerCase();
    const matched = [];
    for (const g of SYN) {
      const qHit = ts.find((t) => g.some((w) => w.includes(t) || t.includes(w)));
      if (!qHit) continue;
      const dHit = g.find((w) => low.includes(w) && !ts.includes(w));
      if (dHit) matched.push(`${qHit} ≈ ${dHit}`);
    }
    return matched;
  }

  M.searchPool = function searchPool(o) {
    const p = M.principal(); const S = M.S;
    const pool = [];
    const VIEW = { raw: ['note', 'session'], wiki: ['wiki'], memory: ['memory'], auto: [] };
    const allowed = VIEW[o.view || 'auto'];
    const want = (c) => !allowed.length || allowed.includes(c);
    const valid = o.time === 'valid';
    pool.staleSkipped = [];
    if (want('memory') && p.memory) {
      S.memories.forEach((m) => {
        if (m.status === 'forgotten' || !M.inScope(m.scope)) return;
        let r = M.cur(m);
        if (valid) { r = M.revAt(m, o.validAt, o.knownAt); if (!r) return; }
        else {
          if (m.status === 'superseded') return;
          if (m.status === 'disputed' && !o.includeUnconfirmed) return;
        }
        const ev = (m.sources || []).map((id) => S.evidence[id]).filter(Boolean)[0];
        pool.push({ kind: 'memory', id: m.id, title: m.id + ' · ' + M.shortTitle(r.statement), text: r.statement, rev: r.rev, mem: m, r, historical: valid && r !== M.cur(m), ev, date: r.validFrom, scope: m.scope });
      });
      if (o.includeUnconfirmed && !valid) {
        S.candidates.forEach((c) => { if (c.status === 'pending' && !c.flags.includes('injection') && M.inScope(c.scope)) pool.push({ kind: 'memory', id: c.id, title: c.id + ' · ' + M.shortTitle(c.statement), text: c.statement, rev: 0, cand: c, ev: { kind: 'session', quote: c.origin.quote, machine: c.origin.machine, provider: c.origin.provider, session: c.origin.session, at: c.origin.at, available: true }, date: M.fmtDate(c.origin.at), scope: c.scope }); });
      }
    }
    if (want('wiki') && p.memory) {
      S.wiki.forEach((w) => {
        const blocks = w.blocks.filter((b) => (b.state === 'ok' || b.state === 'disputed') && !b.refs.some((r) => M.refState(r).s === 'gone'));
        if (!blocks.length) return;
        if (!w.blocks.every((b) => b.refs.every((r) => { const q = M.parseRef(r); const m = q.kind === 'mem' && M.memById(q.id); return !m || M.inScope(m.scope); }))) return;
        const fresh = w.status === 'fresh';
        if (!fresh && o.freshness !== 'allow_stale') { pool.staleSkipped.push(w); return; }
        pool.push({ kind: 'wiki', id: w.id, title: w.title, text: blocks.map((b) => b.text).join(' '), page: w, stale: !fresh, date: M.fmtDate(w.generatedAt), scope: {} });
      });
    }
    if (want('note') && p.evidence) {
      S.notes.filter((n) => n.admitted && !n.attachment && n.parse !== 'failed' && n.parse !== 'raw-only').forEach((n) => pool.push({ kind: 'note', id: n.path, title: (n.props.find((x) => x[0] === 'title') || [0, n.path])[1], text: n.body.map((b) => b.x).join(' '), note: n, date: '2026-11-' + String(18 + n.rev), scope: {} }));
    }
    if (want('session') && p.evidence) {
      Object.values(S.evidence).forEach((e) => {
        if (e.kind !== 'session' || e.revoked || (!e.available && !e.retained)) return;
        const own = S.memories.find((m) => m.sources.includes(e.id) && m.status !== 'forgotten');
        if (own && !M.inScope(own.scope)) return;
        pool.push({ kind: 'session', id: e.id, title: `${e.provider} · ${e.session}`, text: e.quote, ev: e, date: M.fmtDate(e.at), scope: own ? own.scope : {} });
      });
    }
    const out = o.scopes && o.scopes.length ? pool.filter((d) => !Object.keys(d.scope || {}).length || o.scopes.includes(M.scopeKey(d.scope))) : pool.slice();
    out.staleSkipped = pool.staleSkipped;
    return out;
  };

  M.runSearch = function runSearch(q, o) {
    const ts = terms(q);
    const S = M.S; const pool = M.searchPool(o);
    const notice = [];
    let relaxed = false;
    let lexHits = pool.map((d) => ({ d, l: lex(d.title + ' ' + d.text, ts) })).filter((x) => x.l.all);
    if (!lexHits.length && ts.length) {
      const bg = [...new Set(ts.flatMap(bigrams))];
      const need = Math.max(2, Math.ceil(bg.length / 2));
      lexHits = ts.some((t) => t.length > 2) ? pool.map((d) => ({ d, l: { hits: bg.filter((t) => (d.title + d.text).toLowerCase().includes(t)) } })).filter((x) => x.l.hits.length >= need) : [];
      lexHits.sort((a, b) => b.l.hits.length - a.l.hits.length);
      if (lexHits.length) relaxed = true;
    } else {
      lexHits.sort((a, b) => (b.l.hits.length + b.d.text.toLowerCase().split(ts[0]).length) - (a.l.hits.length + a.d.text.toLowerCase().split(ts[0]).length));
    }
    let vecHits = [];
    const vmode = S.flags.vector;
    if (vmode === 'off') notice.push({ tone: 'info', text: '仅词法检索：未配置嵌入模型。读取与保存不受影响。' });
    else {
      vecHits = pool.map((d) => ({ d, why: vec(d.title + ' ' + d.text, ts) })).filter((x) => x.why.length);
      if (vmode === 'cosine') notice.push({ tone: 'info', text: '向量：原生扩展不可用，已在授权子集内用精确余弦计算（子集 ' + pool.length + ' 条，预算内）。' });
    }
    const K = 60; const fused = new Map();
    const add = (list, lane) => list.forEach((x, i) => { const e = fused.get(x.d) || { d: x.d, score: 0, lanes: [], reasons: [] }; e.score += 1 / (K + i + 1); if (!e.lanes.includes(lane)) e.lanes.push(lane); fused.set(x.d, e); });
    add(lexHits, 'lex'); add(vecHits, 'vec');
    lexHits.forEach((x) => { const e = fused.get(x.d); e.reasons.push(relaxed ? `放宽匹配（任一词）：${x.l.hits.join('、')}` : `词法命中：${x.l.hits.join('、')}`); e.hits = x.l.hits; });
    vecHits.forEach((x) => { const e = fused.get(x.d); e.reasons.push(`向量近邻：${x.why.slice(0, 2).join('；')}`); });
    const today = M.day(M.TODAY);
    const out = [...fused.values()].map((e) => {
      let f = 1;
      if (e.d.kind === 'session' || e.d.kind === 'note') f *= Math.pow(0.5, Math.max(0, today - M.day(e.d.date)) / 30);
      if (e.d.scope && e.d.scope.project === 'project_a') f *= 1.08;
      if (e.d.mem && e.d.mem.status === 'disputed') { f *= 0.7; }
      e.final = e.score * f; return e;
    }).sort((a, b) => b.final - a.final).slice(0, 20);
    if (S.flags.indexLag) notice.push({ tone: 'warning', text: '索引落后 2 条提交（commitSeq 120 / indexedSeq 118）。结果为 partial，已合并有界未索引增量，新写入的记忆仍可按 ID 直接读取。' });
    const kinds = (k) => out.filter((e) => e.d.kind === k).length;
    const route = { view: o.view || 'auto', lanes: [['原文', kinds('note') + kinds('session')], ['Wiki', kinds('wiki')], ['记忆', kinds('memory')]], skipped: pool.staleSkipped };
    if (pool.staleSkipped.length) notice.push({ tone: 'warning', text: `freshness=required：Wiki 页《${pool.staleSkipped.map((w) => w.title).join('》《')}》已过期（${[...new Set(pool.staleSkipped.flatMap((w) => w.reasons))].slice(0, 2).join('；')}），没有作为当前结论返回。${(o.view || 'auto') === 'auto' ? '已回到当前原文，覆盖缺口：这些页面的整理结论尚未更新。' : '请改用 auto/原文，或选择 allow_stale。'}` });
    if (!S.flags.modelConfigured) notice.push({ tone: 'info', text: '未配置模型：不做查询改写与重排，Wiki 不能重编；原文与记忆检索不受影响。' });
    if (relaxed) notice.push({ tone: 'info', text: '没有同时包含全部词的结果，已按任一词放宽重试一次（relaxed）。' });
    if (o.time === 'valid') notice.push({ tone: 'info', text: `历史查询：当时有效 ${o.validAt}，当时系统已知 ${o.knownAt}。权限、用途与删除状态仍按当前状态检查。` });
    return { hits: out, notice, relaxed, index: { commitSeq: 120, indexedSeq: S.flags.indexLag ? 118 : 120, partial: S.flags.indexLag, vector: vmode === 'off' ? 'off' : vmode === 'cosine' ? 'js' : 'sqlite-vec' }, q, ts, o: JSON.parse(JSON.stringify(o)), route };
  };
})();
