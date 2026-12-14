/* 领域状态与动作。所有按钮最终调用这里的动作，动作改 M.S 后调用 M.render()。 */
(function () {
  'use strict';
  const M = window.M;

  M.S = null;
  M.reset = function reset() {
    M.S = M.freshState();
    M.skillPaths();
    M.S.memories.forEach((m) => { m.key = M.factKey(M.cur(m).statement); });
    M.S.candidates.forEach((c) => { c.key = c.id === 'cand-01' ? 'VS 版本下限' : M.factKey(c.statement); });
    M.S.tombstones.forEach((t) => { t.fingerprints = [M.hash('官网使用 jQuery 作为交互层。').slice(0, 8)]; });
    M.S.cleanup = {};
    M.refreshWikiStatus();
  };

  /* ---------- 事实键（subject + attribute，规范化）---------- */
  const KEYS = [
    [/xvfb|无显示器/i, 'Linux E2E 显示环境'],
    [/playwright|chromium/i, 'Playwright 浏览器'],
    [/静态资源|Cloudflare|OSS|CDN/i, '静态资源托管'],
    [/桌面端|桌面框架|Electron|Qt/i, '桌面框架'],
    [/安装包|NSIS|Windows 构建|Build Tools/i, 'Windows 构建工具链'],
    [/回答.*(中文|结论)/, '回答风格'],
    [/提交信息/, '提交信息风格'],
    [/接口文档/, '接口文档位置'],
    [/Astro|Vue/, '官网技术栈'],
    [/pnpm/, '依赖安装'],
  ];
  M.factKey = (text) => { const k = KEYS.find(([re]) => re.test(text)); return k ? k[1] : null; };

  /* ---------- 选择器 ---------- */
  M.cur = (m) => m.revisions[m.revisions.length - 1];
  M.principal = () => M.PRINCIPALS[M.S.principal];
  M.canWrite = () => !M.S.vault.readOnly && M.principal().write;
  M.writeBlockReason = () => (M.S.vault.readOnly ? '当前 Vault 为只读' : !M.principal().write ? '当前主体没有写入权限' : '');
  M.inScope = (scope) => {
    const p = M.principal();
    return Object.entries(scope).every(([k, v]) => (k === 'project' ? p.scopes.includes(v) : k === 'user' ? p.scopes.includes('user') : p.scopes.includes(v)));
  };
  M.scopeChips = (scope) => Object.entries(scope).map(([k, v]) => (k === 'user' ? '个人偏好' : (M.SCOPES[v] || {}).label || v));
  M.scopeKey = (scope) => (scope.project ? scope.project : scope.user ? 'user' : scope.team || '');
  M.visibleMemories = () => M.S.memories.filter((m) => m.status !== 'forgotten' && M.inScope(m.scope));
  M.memById = (id) => M.S.memories.find((m) => m.id === id);
  M.candById = (id) => M.S.candidates.find((c) => c.id === id);
  M.pending = () => M.S.candidates.filter((c) => c.status === 'pending' && M.inScope(c.scope));
  M.disputedCount = () => M.visibleMemories().filter((m) => m.status === 'disputed').length;
  M.statusLabel = { active: '已确认', superseded: '已被取代', disputed: '争议', forgotten: '已遗忘' };
  M.epiLabel = { explicit: '用户明确', observed: '工具验证', inferred: '模型推断', disputed: '争议' };
  M.originLabel = { owner: '用户本人', observed: '工具验证', harness_delegated: '外部 Harness 委派', inferred: '模型推断' };

  /** 双时态：在 validAt（现实）与 knownAt（系统认识）下回答哪一个修订。 */
  M.revAt = (m, validAt, knownAt) => {
    const va = M.ts(validAt), ka = M.ts(knownAt);
    const hits = m.revisions.filter((r) => {
      if (M.ts(r.recordedAt) > ka) return false;
      const endsKnown = r.validTo && r.trimmedAt && M.ts(r.trimmedAt) <= ka;
      return M.ts(r.validFrom) <= va && (!endsKnown || va < M.ts(r.validTo));
    });
    return hits.length ? hits[hits.length - 1] : null;
  };
  M.fileOf = (m) => m.file;
  M.tokens = (text) => Math.ceil(text.length * 0.95) + 6;
  M.bytes = (text) => new TextEncoder().encode(text).length + 40;
  M.coreUsage = () => {
    const items = M.S.memories.filter((m) => m.core && m.status === 'active');
    return { items, tokens: items.reduce((a, m) => a + M.tokens(M.cur(m).statement), 0), bytes: items.reduce((a, m) => a + M.bytes(M.cur(m).statement), 0) };
  };
  M.evOf = (id) => M.S.evidence[id];
  M.machineName = (id) => (M.S.machines[id] ? M.S.machines[id].name : id);
  M.log = (text) => { M.S.log.unshift({ at: M.NOW, text }); };

  M.noteByPath = (p) => M.S.notes.find((n) => n.path === p);
  M.managedKind = (path) => (path.startsWith('Memories/') ? 'memory' : path.startsWith('Evidence/') ? 'evidence' : path.startsWith('Wiki/') ? 'wiki' : path.startsWith('Memory/Core/') ? 'core' : path.startsWith('SkillDrafts/') ? 'skill' : null);

  /** 受管文件的虚拟笔记（由治理记录渲染）。 */
  M.virtualNote = (path) => {
    const mem = M.S.memories.find((m) => m.file === path && m.status !== 'forgotten');
    if (mem) {
      const r = M.cur(mem);
      return { path, managed: 'memory', memId: mem.id, props: [
        ['huhu', `kind: memory · id: ${mem.id} · schema: 1`, { ro: true }],
        ['title', M.shortTitle(r.statement)],
        ['tags', mem.tags || []],
        ['memory', `type: ${mem.type} · scope: ${M.scopeChips(mem.scope).join('、')} · validFrom: ${r.validFrom}`, { ro: true }],
      ], body: [{ t: 'p', x: r.statement }], broken: mem.fileState === 'broken', quarantined: mem.fileState === 'quarantined' };
    }
    const w = M.S.wiki.find((x) => x.path === path);
    if (w) return { path, managed: 'wiki', wikiId: w.id, props: [['huhu', `kind: wiki · id: ${w.id} · rev: ${w.rev}`, { ro: true }], ['title', w.title], ['memory', `generator: ${w.generator} · inputHash: ${w.inputHash}`, { ro: true }]], body: w.blocks.map((b) => ({ t: 'p', x: b.text })) };
    if (path === 'Memory/Core/L0.md') return { path, managed: 'core', props: [['huhu', 'kind: memory-core · schema: 1', { ro: true }], ['title', '核心记忆（L0）']], body: M.coreUsage().items.map((m) => ({ t: 'li', x: M.cur(m).statement + ` <!-- mem:${m.id}@${M.cur(m).rev} -->` })) };
    const sk = M.S.skills.find((s) => s.path === path);
    if (sk) return { path, managed: 'skill', props: [['huhu', `kind: skill-draft · hash: ${sk.hash}`, { ro: true }], ['title', sk.name]], body: sk.steps.map((x) => ({ t: 'li', x })) };
    return null;
  };
  M.skillPaths = () => M.S.skills.forEach((s) => { s.path = `SkillDrafts/${s.id}/SKILL.md`; });
  M.shortTitle = (s) => (s.length > 26 ? s.slice(0, 25) + '…' : s);

  /** 文件树：普通笔记 + 受管文件。返回 [{path}] 平铺列表。 */
  M.allPaths = () => {
    const out = [];
    M.S.notes.forEach((n) => out.push({ path: n.path, managed: null }));
    M.S.memories.filter((m) => m.status !== 'forgotten').forEach((m) => out.push({ path: m.file, managed: 'memory', memId: m.id, flag: m.fileState }));
    M.S.wiki.forEach((w) => out.push({ path: w.path, managed: 'wiki' }));
    if (M.principal().evidence) M.S.skills.forEach((s) => out.push({ path: s.path, managed: 'skill' }));
    if (M.S.vault.enabled && M.principal().evidence) out.push({ path: 'Memory/Core/L0.md', managed: 'core' });
    return out.filter((e) => !e.managed || (M.S.vault.enabled && M.principal().memory && (e.memId ? M.inScope(M.memById(e.memId).scope) : true)));
  };

  /* ---------- 来源/历史：证据可达性 ---------- */
  M.evidenceState = (ev) => {
    if (!ev) return 'missing';
    if (ev.revoked) return 'revoked';
    if (ev.kind === 'note') return M.noteByPath(ev.path) ? 'ok' : 'missing';
    if (!ev.available && !ev.retained) return 'missing';
    return ev.available ? 'ok' : 'retained';
  };

  /* ---------- 创建 / 更正 / 审核 ---------- */
  function ensureEvidence(o) {
    const id = M.uid('ev');
    M.S.evidence[id] = Object.assign({ id, available: true }, o);
    return id;
  }
  M.fingerprint = (s) => M.hash(s.replace(/\s+/g, '')).slice(0, 8);
  M.tombstoneHit = (statement) => {
    const fp = M.fingerprint(statement);
    return M.S.tombstones.find((t) => t.fingerprints && t.fingerprints.includes(fp)) || null;
  };
  /** 与现有记忆的关系：duplicate / conflict / none。 */
  M.relate = (statement, scope, ignoreId) => {
    const key = M.factKey(statement);
    const same = M.S.memories.filter((m) => m.id !== ignoreId && m.status !== 'forgotten' && m.status !== 'superseded' && M.scopeKey(m.scope) === M.scopeKey(scope));
    const norm = (s) => s.replace(/[\s，。,.]/g, '');
    const dup = same.find((m) => norm(M.cur(m).statement) === norm(statement));
    if (dup) return { kind: 'duplicate', mem: dup, key };
    const conf = key && same.find((m) => M.factKey(M.cur(m).statement) === key);
    if (conf) return { kind: 'conflict', mem: conf, key };
    return { kind: 'none', key };
  };

  M.createMemory = function createMemory(o) {
    const id = M.uid('mem');
    const mem = {
      id, type: o.type, status: 'active', epistemic: o.epistemic || 'explicit', origin: o.origin || 'owner', core: false, scope: o.scope,
      why: o.why, sources: o.sources || [], rootEvidence: Math.max(1, (o.sources || []).length), file: `Memories/${id}.md`, fileState: 'ok',
      key: M.factKey(o.statement),
      revisions: [{ rev: 1, statement: o.statement, validFrom: o.validFrom || M.TODAY, validTo: o.validTo || null, trimmedAt: o.validTo ? M.NOW : null, recordedAt: M.NOW, supersededAt: null, by: o.by || 'owner', via: o.via || '显式记住', reason: o.reason || '' }],
    };
    M.S.memories.unshift(mem);
    M.S.ui.openDirs.add('Memories');
    M.log(`写入记忆 ${id}`);
    return mem;
  };

  /** 记住（显式）：返回新记忆。supersede 为被更正的旧记忆 id。 */
  M.remember = function remember(f) {
    if (!M.canWrite()) throw Object.assign(new Error(M.writeBlockReason()), { code: 'PERMISSION_DENIED' });
    const hit = M.tombstoneHit(f.statement);
    if (hit) throw Object.assign(new Error('命中墓碑'), { code: 'TOMBSTONED', tomb: hit });
    let evId = null;
    if (f.source && f.source.path) {
      evId = ensureEvidence({ kind: 'note', path: f.source.path, at: M.NOW, quote: f.source.quote || f.statement, hash: f.source.hash || M.hash(f.source.path).slice(0, 8) });
    }
    const rel = M.relate(f.statement, f.scope);
    if (rel.kind === 'duplicate') {
      const dup = rel.mem;
      if (evId && !dup.sources.includes(evId)) dup.sources.push(evId);
      M.log(`记住 → 与 ${dup.id} 重复，仅去重`);
      return { mem: dup, dedup: true };
    }
    let superseded = null;
    if (rel.kind === 'conflict' && f.supersede) {
      superseded = rel.mem;
      const old = M.cur(rel.mem);
      old.validTo = f.validFrom || M.TODAY; old.trimmedAt = M.NOW; old.supersededAt = M.NOW;
      rel.mem.status = 'superseded';
      rel.mem.core = false;
    }
    const mem = M.createMemory({ statement: f.statement, type: f.type, scope: f.scope, validFrom: f.validFrom, validTo: f.validTo, sources: evId ? [evId] : [], why: f.why || '你在笔记中选中这段文字并点了“记住”。', via: superseded ? '更正' : '显式记住', reason: superseded ? '显式更正' : '' });
    if (superseded) { mem.supersedes = superseded.id; superseded.supersededBy = mem.id; }
    if (f.core && M.canPromote(mem).ok) mem.core = true;
    M.markWikiDirty();
    return { mem, superseded };
  };

  M.correct = function correct(id, f) {
    if (!M.canWrite()) throw Object.assign(new Error(M.writeBlockReason()), { code: 'PERMISSION_DENIED' });
    const m = M.memById(id);
    if (M.S.faults.conflictOnce) {
      M.S.faults.conflictOnce = false;
      const latest = { rev: M.cur(m).rev + 1, statement: M.cur(m).statement.replace(/。$/, '') + '（Harness 同时补充：仅限 64 位构建机）。', validFrom: M.cur(m).validFrom, validTo: null, trimmedAt: null, recordedAt: M.NOW, supersededAt: null, by: 'harness_delegated', via: '外部 Harness 更正', reason: '并发更正' };
      const prev = M.cur(m); prev.supersededAt = M.NOW; m.revisions.push(latest);
      throw Object.assign(new Error('VERSION_CONFLICT'), { code: 'VERSION_CONFLICT', latest });
    }
    if (f.expectedRev !== M.cur(m).rev) throw Object.assign(new Error('VERSION_CONFLICT'), { code: 'VERSION_CONFLICT', latest: M.cur(m) });
    const old = M.cur(m);
    const from = f.validFrom || M.TODAY;
    if (M.ts(old.validTo) > M.ts(from) || !old.validTo) { old.validTo = from; old.trimmedAt = M.NOW; }
    old.supersededAt = M.NOW;
    m.revisions.push({ rev: old.rev + 1, statement: f.statement, validFrom: from, validTo: null, trimmedAt: null, recordedAt: M.NOW, supersededAt: null, by: 'owner', via: f.via || '更正', reason: f.reason || '' });
    if (f.scope) m.scope = f.scope;
    if (m.status === 'disputed') { m.status = 'active'; m.epistemic = 'explicit'; }
    M.markWikiDirty();
    M.log(`更正 ${id} → r${old.rev + 1}`);
    return M.cur(m);
  };

  M.acceptCandidate = function acceptCandidate(id, edit, choice) {
    if (!M.canWrite()) throw Object.assign(new Error(M.writeBlockReason()), { code: 'PERMISSION_DENIED' });
    const c = M.candById(id);
    if (c.flags.includes('injection')) throw Object.assign(new Error('已隔离'), { code: 'QUARANTINED' });
    const statement = (edit && edit.statement) || c.statement;
    const type = (edit && edit.type) || c.type;
    const scope = (edit && edit.scope) || c.scope;
    const evId = ensureEvidence({ kind: 'session', machine: c.origin.machine, provider: c.origin.provider, session: c.origin.session, sessionId: c.origin.sessionId, eventId: 'evt_' + M.hash(c.id).slice(0, 4), at: c.origin.at, quote: c.origin.quote, before: c.origin.before, after: c.origin.after, available: M.S.machines[c.origin.machine].online, retained: !!(M.S.sources.find((s) => s.machine === c.origin.machine && s.provider === c.origin.provider && s.retain)) });
    let result;
    if (c.duplicateOf) {
      const dup = M.memById(c.duplicateOf);
      if (!dup.sources.includes(evId)) dup.sources.push(evId);
      result = { mem: dup, dedup: true };
    } else if (c.replaces) {
      const target = M.memById(c.replaces);
      const from = '2026-12-01';
      const rev = M.correct(target.id, { expectedRev: M.cur(target).rev, statement, validFrom: from, reason: '外部提案经审核确认', via: '审核接纳' });
      target.sources.push(evId);
      result = { mem: target, revision: rev };
    } else if (c.conflictWith) {
      const other = M.memById(c.conflictWith);
      const mem = M.createMemory({ statement, type, scope, sources: [evId], validFrom: M.fmtDate(c.origin.at), why: `审核接纳后台候选（${c.origin.provider} 会话「${c.origin.session}」）。`, via: '审核接纳', by: 'owner' });
      if (choice === 'supersede') {
        const old = M.cur(other); old.validTo = M.fmtDate(c.origin.at); old.trimmedAt = M.NOW; old.supersededAt = M.NOW; other.status = 'superseded'; other.core = false; other.supersededBy = mem.id; mem.supersedes = other.id;
      } else if (choice === 'dispute') {
        other.status = 'disputed'; other.epistemic = 'disputed'; mem.status = 'disputed'; mem.epistemic = 'disputed'; mem.conflictWith = other.id; other.conflictWith = mem.id;
      } else if (choice === 'narrow') {
        // 作用域不同（项目 B 的“国内线路”）并存
        mem.scope = scope; mem.why += ' 已缩小适用范围，与旧记忆并存。';
      }
      result = { mem, choice };
    } else {
      const mem = M.createMemory({ statement, type, scope, sources: [evId], validFrom: M.fmtDate(c.origin.at), why: `审核接纳后台候选（${c.origin.provider} 会话「${c.origin.session}」）。`, via: '审核接纳', epistemic: ['experience', 'fact'].includes(type) ? 'observed' : 'explicit', origin: ['experience', 'fact'].includes(type) ? 'observed' : 'owner' });
      result = { mem };
    }
    c.status = 'accepted'; c.resultId = result.mem.id; c.edited = !!(edit && (edit.statement !== c.statement));
    M.S.ui.selCandSet.delete(id);
    M.markWikiDirty();
    M.log(`接纳候选 ${id}`);
    return result;
  };

  M.rejectCandidate = function rejectCandidate(id, suppress) {
    const c = M.candById(id);
    c.status = 'rejected'; c.suppress = !!suppress;
    if (suppress) M.S.rejected.push({ id: c.id, fingerprint: c.fingerprint, statement: c.statement, at: M.NOW, origin: c.origin });
    M.S.ui.selCandSet.delete(id);
    M.log(`拒绝候选 ${id}${suppress ? '（抑制同源重复提案）' : ''}`);
  };
  M.undoReject = function undoReject(id) {
    const c = M.candById(id); c.status = 'pending'; c.suppress = false;
    M.S.rejected = M.S.rejected.filter((r) => r.id !== id);
  };

  /* ---------- 核心 L0 ---------- */
  M.canPromote = (m) => {
    const u = M.coreUsage();
    const t = u.tokens + M.tokens(M.cur(m).statement), b = u.bytes + M.bytes(M.cur(m).statement);
    if (m.status !== 'active') return { ok: false, why: '只有已确认（active）的记忆可进入核心' };
    if (!['owner'].includes(m.origin) && m.epistemic !== 'explicit' && m.rootEvidence < 2) return { ok: false, why: '来源可信或用户确认、且独立根证据 ≥ 2 才能进入核心' };
    if (t > M.S.core.budgetTokens) return { ok: false, why: `将超出核心预算（${t}/${M.S.core.budgetTokens} tokens）` };
    if (b > M.S.core.budgetBytes) return { ok: false, why: `将超出核心预算（${b}/${M.S.core.budgetBytes} 字节）` };
    return { ok: true };
  };
  M.setCore = (m, on) => { m.core = on; M.log(`${on ? '加入' : '移出'}核心 ${m.id}`); };

  /* ---------- 遗忘 ---------- */
  M.forgetImpact = (m) => {
    const wikiBlocks = [];
    M.S.wiki.forEach((w) => w.blocks.forEach((b) => { if (b.refs.some((r) => r.startsWith(m.id + '@'))) wikiBlocks.push({ page: w, block: b }); }));
    const skills = M.S.skills.filter((s) => s.sources.includes(m.id));
    const ev = m.sources.map((id) => M.S.evidence[id]).filter(Boolean);
    const otherCand = M.S.candidates.filter((c) => c.status === 'pending' && ev.some((e) => e.quote === c.origin.quote));
    const pages = [...new Set(wikiBlocks.map((x) => x.page))];
    return {
      revisions: m.revisions.length, wikiBlocks, pages, skills, ev, otherCand,
      anchors: m.core ? 1 : 0, chunks: m.revisions.length * 3, vectors: m.revisions.length * 3, shadow: m.revisions.length + 1, pending: 0, caches: 1,
      machines: [...new Set(ev.filter((e) => e.kind === 'session').map((e) => `${e.provider} · ${M.machineName(e.machine)}`))],
      synced: pages.filter((p) => p.path.startsWith('Wiki/')),
    };
  };
  M.CLEAN_STEPS = ['记忆文件移到系统回收站', '派生向量与分块', '核心 L0 锚点行', 'Wiki 托管块重编/清除', '影子历史与待写队列', '查询缓存与快照'];
  M.forget = function forget(id) {
    if (!M.canWrite()) throw Object.assign(new Error(M.writeBlockReason()), { code: 'PERMISSION_DENIED' });
    const m = M.memById(id);
    const imp = M.forgetImpact(m);
    m.status = 'forgotten'; m.core = false;
    const tomb = { id: m.id, at: M.NOW, status: '清理进行中', fingerprints: [M.fingerprint(M.cur(m).statement)], report: null, impact: { revisions: imp.revisions, pages: imp.pages.map((p) => p.title), machines: imp.machines, synced: imp.synced.map((p) => p.path), skills: imp.skills.map((s) => s.name) } };
    M.S.tombstones.unshift(tomb);
    imp.wikiBlocks.forEach(({ page, block }) => { block.state = 'retracted'; });
    M.refreshWikiStatus();
    imp.skills.forEach((s) => { if (s.status === 'approved') s.status = 'paused'; s.note = `来源记忆 ${m.id} 已被遗忘，生效版本暂停`; });
    imp.otherCand.forEach((c) => { c.status = 'withdrawn'; });
    M.S.trashed.push({ path: m.file, memId: m.id, at: M.NOW });
    if (M.S.ui.selMemory === id) M.S.ui.selMemory = null;
    M.S.cleanup[id] = { steps: M.CLEAN_STEPS.map((label, i) => ({ label, state: i === 0 ? 'done' : 'pending', count: [1, imp.vectors, imp.anchors, imp.wikiBlocks.length, imp.shadow, imp.caches][i] })), failed: false };
    M.log(`遗忘 ${id}（访问已即时阻断）`);
    return { tomb, imp };
  };
  M.runCleanup = async function runCleanup(id) {
    const c = M.S.cleanup[id]; const tomb = M.S.tombstones.find((t) => t.id === id);
    c.failed = false;
    for (let i = 0; i < c.steps.length; i++) {
      const s = c.steps[i];
      if (s.state === 'done') continue;
      s.state = 'running'; M.render(); await M.sleep(320);
      if (M.S.faults.cleanupFailOnce && s.label.startsWith('影子历史')) {
        M.S.faults.cleanupFailOnce = false; s.state = 'failed'; c.failed = true; tomb.status = '清理失败 · 可重试'; M.render(); return false;
      }
      s.state = 'done'; M.render();
    }
    tomb.status = '清理完成';
    tomb.report = '已清理：' + c.steps.map((s) => `${s.label} ${s.count}`).join(' · ');
    M.render();
    return true;
  };

  /* ---------- 系统回收站（演示面板模拟）---------- */
  M.restoreFromTrash = (path) => {
    const t = M.S.trashed.find((x) => x.path === path); if (!t) return null;
    M.S.trashed = M.S.trashed.filter((x) => x !== t);
    if (t.memId) {
      const tomb = M.S.tombstones.find((x) => x.id === t.memId);
      M.S.quarantine = M.S.quarantine || [];
      M.S.quarantine.push({ path, memId: t.memId, at: M.NOW, reason: tomb ? '命中墓碑，未重新接纳' : '' });
      M.S.ui.openDirs.add('Memories');
      M.S.ui.banner = { tone: 'warning', title: '检测到外部还原的受管文件', text: `${path} 在系统回收站被还原。该内容已被遗忘，墓碑阻止它重新生效；“恢复文件”不等于重新授权记住。`, action: { label: '查看隔离项', go: 'quarantine' } };
    } else {
      t.note.admitted = false; M.S.notes.push(t.note);
      M.S.ui.banner = { tone: 'info', title: '检测到外部写回的文件', text: `${path} 已从系统回收站还原，等同于外部写回 Vault。它需要重新接纳后，才会再次参与 Wiki 与记忆。` };
    }
    return t;
  };

  /* ---------- 笔记 ---------- */
  M.deleteNote = (path) => {
    const n = M.noteByPath(path); if (!n) return;
    M.S.notes = M.S.notes.filter((x) => x !== n);
    M.S.trashed.push({ path, note: n, at: M.NOW });
    if (M.S.ui.file === path) M.S.ui.file = M.S.notes[0] ? M.S.notes[0].path : null;
    M.refreshWikiStatus();
  };
  M.setProp = (path, key, value) => {
    const n = M.noteByPath(path);
    if (n) { const p = n.props.find((x) => x[0] === key); if (p) p[1] = value; else n.props.push([key, value]); return; }
    const v = M.virtualNote(path); if (!v) return;
    const mem = v.memId && M.memById(v.memId);
    if (mem && key === 'tags') mem.tags = value;
    if (mem) { mem.pendingEdit = mem.pendingEdit || {}; mem.pendingEdit[key] = value; }
  };
  M.tagsOf = (n) => { const p = n.props.find((x) => x[0] === 'tags'); if (!p) return []; return (Array.isArray(p[1]) ? p[1] : [p[1]]).filter((x) => typeof x === 'string' && x); };

  /* ---------- Wiki ---------- */
  M.parseRef = (r) => { const [head, rv] = r.split('@'); return head.startsWith('src:') ? { kind: 'src', path: head.slice(4), rev: Number(rv) } : { kind: 'mem', id: head, rev: Number(rv) }; };
  /** 引用状态：ok / stale（来源已更新）/ gone（来源删除或遗忘）/ revoked。 */
  M.refState = (r) => {
    const p = M.parseRef(r);
    if (p.kind === 'src') { const n = M.noteByPath(p.path); if (!n) return { s: 'gone', why: `原文 ${p.path} 已被删除或移出 Vault` }; if (!n.admitted) return { s: 'gone', why: `原文 ${p.path} 尚未重新接纳` }; return n.rev > p.rev ? { s: 'stale', why: `原文 ${p.path} 已从 r${p.rev} 更新到 r${n.rev}` } : { s: 'ok' }; }
    const m = M.memById(p.id);
    if (!m || m.status === 'forgotten') return { s: 'gone', why: `记忆 ${p.id} 已被遗忘` };
    if (m.status === 'superseded') return { s: 'stale', why: `记忆 ${p.id} 已被 ${m.supersededBy || '新记忆'} 取代` };
    return M.cur(m).rev > p.rev ? { s: 'stale', why: `记忆 ${p.id} 已从 r${p.rev} 更新到 r${M.cur(m).rev}` } : { s: 'ok' };
  };
  /** 重新计算每页状态与原因（fresh / stale / blocked）。 */
  M.refreshWikiStatus = () => {
    M.S.wiki.forEach((w) => {
      const reasons = [];
      w.blocks.forEach((b) => {
        if (b.state === 'retracted') reasons.push('依据的记忆已被遗忘，相关结论已撤回');
        else if (b.state === 'revoked') reasons.push('依据的来源已撤销');
        b.refs.forEach((r) => { const st = M.refState(r); if (st.s !== 'ok' && b.state !== 'retracted' && b.state !== 'revoked') reasons.push(st.why); });
      });
      w.reasons = [...new Set(reasons)];
      w.status = w.blocks.some((b) => b.state === 'retracted') ? 'blocked' : w.blocks.some((b) => b.override && w.reasons.length) ? 'conflict' : w.reasons.length ? 'stale' : 'fresh';
    });
  };
  M.markWikiDirty = M.refreshWikiStatus;
  M.pagesCiting = (path) => M.S.wiki.filter((w) => w.blocks.some((b) => b.refs.some((r) => M.parseRef(r).kind === 'src' && M.parseRef(r).path === path)));
  M.wikiCounts = () => {
    const w = M.S.wiki;
    return { stale: w.filter((x) => ['stale', 'blocked', 'conflict'].includes(x.status)).length, conflict: w.filter((x) => x.blocks.some((b) => b.state === 'disputed')).length, gaps: w.filter((x) => x.gap).length };
  };
  M.wikiPlan = () => M.S.wiki.map((w) => {
    const changes = [];
    w.blocks.forEach((b) => {
      if (b.kind === 'human') { changes.push({ block: b, kind: 'keep-human' }); return; }
      const sts = b.refs.map((r) => ({ r, st: M.refState(r), p: M.parseRef(r) }));
      const gone = b.state === 'retracted' || sts.some((x) => x.st.s === 'gone');
      const stale = sts.filter((x) => x.st.s === 'stale');
      if (b.state === 'revoked') { changes.push({ block: b, kind: 'revoked', before: b.text, after: null }); return; }
      if (gone) { changes.push({ block: b, kind: 'retract', before: b.text, after: null }); return; }
      if (!stale.length) { changes.push({ block: b, kind: b.override ? 'override-keep' : 'same' }); return; }
      const memRefs = sts.filter((x) => x.p.kind === 'mem' && x.st.s === 'stale');
      let after;
      if (b.refs.length === 1 && memRefs.length === 1 && M.memById(memRefs[0].p.id).status !== 'superseded') { const m = M.memById(memRefs[0].p.id); after = `${M.cur(m).statement.replace(/。$/, '')}（自 ${M.cur(m).validFrom} 起）。`; }
      else after = `${b.text.replace(/[。]$/, '')}（已按最新来源核对：${stale.map((x) => (x.p.kind === 'src' ? x.p.path.split('/').pop() : x.p.id)).join('、')}）。`;
      const newRefs = b.refs.map((r) => { const p = M.parseRef(r); return p.kind === 'src' ? `src:${p.path}@${M.noteByPath(p.path).rev}` : `${p.id}@${M.cur(M.memById(p.id)).rev}`; });
      if (b.override) changes.push({ block: b, kind: 'conflict', base: b.override.base, human: b.override.human, after, newRefs });
      else changes.push({ block: b, kind: 'rewrite', before: b.text, after, newRefs });
    });
    const dirty = changes.some((c) => ['retract', 'rewrite', 'revoked', 'conflict'].includes(c.kind));
    return { page: w, changes, dirty };
  });
  /** 发布一页。decisions: {blockId: 'human'|'new'}（三方冲突的取舍，默认保留人工）。 */
  M.publishWiki = (pageId, decisions) => {
    const p = M.wikiPlan().find((x) => x.page.id === pageId); if (!p || !p.dirty) return false;
    const w = p.page;
    w.history = (w.history || []).concat({ rev: w.rev, at: w.generatedAt, blocks: w.blocks.map((b) => Object.assign({}, b)) });
    w.blocks = w.blocks.flatMap((b) => {
      const ch = p.changes.find((c) => c.block === b);
      if (!ch || ['keep-human', 'same', 'override-keep'].includes(ch.kind)) return [b];
      if (ch.kind === 'rewrite') return [Object.assign({}, b, { text: ch.after, refs: ch.newRefs, state: b.state === 'disputed' ? 'disputed' : 'ok' })];
      if (ch.kind === 'conflict') { const pick = (decisions && decisions[b.id]) || 'human'; return [Object.assign({}, b, pick === 'new' ? { text: ch.after, override: null } : { text: ch.human, override: { base: ch.after, human: ch.human, accepted: true } }, { refs: ch.newRefs })]; }
      return [];
    });
    w.rev += 1; w.generatedAt = M.NOW; w.checked = M.NOW; w.inputHash = M.hash(w.id + w.rev).slice(0, 6);
    M.refreshWikiStatus();
    M.log(`发布 Wiki ${w.path} r${w.rev}`);
    return true;
  };
  M.overrideBlock = (pageId, blockId, text) => {
    const w = M.S.wiki.find((x) => x.id === pageId); const b = w.blocks.find((x) => x.id === blockId);
    if (!b.override) b.override = { base: b.text, human: text }; else b.override.human = text;
    b.text = text; M.refreshWikiStatus();
  };

  /* 一次 compile：Plan → Extractor → Resolver → Analyzer → Organizer → Publish */
  M.STAGES = ['Extractor 提取', 'Resolver 补缺', 'Analyzer 核对', 'Organizer 整理'];
  M.runBuild = async function runBuild(kind) {
    const S = M.S; const id = M.uid('bld'); const plan = M.wikiPlan(); const dirty = plan.filter((p) => p.dirty);
    const b = { id, occ: 'occ-' + M.TODAY.replace(/-/g, '') + '-' + M.hash(id).slice(0, 4), kind: kind || 'manual', at: M.NOW, status: 'running', note: '', stages: ['pending', 'pending', 'pending', 'pending'], manifest: { expected: S.notes.filter((n) => n.admitted).length - 0, processed: 0, failed: [], skipped: [] }, partial: false, cost: { tokens: '0', yuan: '0.00' }, published: 0 };
    const gap = M.coverageGaps(); b.manifest.expected = gap.expected;
    S.builds.unshift(b); S.running = id; M.render();
    if (!S.flags.modelConfigured) { b.status = 'failed'; b.note = 'blocked:model-unconfigured · 尚未配置模型，没有读取任何来源；最后成功构建保持不变'; S.running = null; M.render(); return b; }
    if (!dirty.length) {
      await M.sleep(450); b.stages = ['done', 'skipped', 'skipped', 'skipped']; b.status = 'noop'; b.note = '无变化（no-op）：输入 manifest 与上次相同，没有产生新版本'; b.manifest.processed = gap.expected - gap.failed.length - gap.skipped.length; b.manifest.failed = gap.failed; b.manifest.skipped = gap.skipped; b.cost = { tokens: '1.1k', yuan: '0.01' }; S.running = null; M.render(); return b;
    }
    for (let i = 0; i < 4; i++) {
      if (b.cancel) { b.status = 'cancelled'; b.note = `已取消：在“${M.STAGES[i]}”之前停止；没有发布任何页面，待处理列表保留`; for (let j = i; j < 4; j++) b.stages[j] = 'skipped'; S.running = null; M.render(); return b; }
      b.stages[i] = 'running'; M.render(); await M.sleep(520);
      if (S.faults.compileFailOnce && i === 2) { S.faults.compileFailOnce = false; b.stages[i] = 'failed'; for (let j = i + 1; j < 4; j++) b.stages[j] = 'skipped'; b.status = 'failed'; b.note = 'Analyzer 失败：模型端点超时。输入覆盖未达标，不发布；待处理页面与差异已保留，可重试'; b.manifest.processed = Math.floor(b.manifest.expected / 2); b.manifest.failed = [{ path: dirty[0].page.path, reason: '核对阶段超时' }]; S.running = null; M.render(); return b; }
      b.stages[i] = 'done'; M.render();
    }
    dirty.forEach((p) => M.publishWiki(p.page.id));
    b.status = 'success'; b.published = dirty.length; b.note = `发布 ${dirty.length} 个页面：${dirty.map((p) => p.page.title).join('、')}`;
    b.manifest.processed = gap.expected - gap.failed.length - gap.skipped.length; b.manifest.failed = gap.failed; b.manifest.skipped = gap.skipped;
    b.cost = { tokens: (30 + dirty.length * 22) + '.4k', yuan: (0.2 * dirty.length + 0.1).toFixed(2) };
    S.running = null; M.render(); return b;
  };
  /** 有效构建状态：有失败或跳过的输入时，成功/无变化只能是 partial。 */
  M.buildState = (b) => ((b.status === 'success' || b.status === 'noop') && (b.manifest.failed.length || b.manifest.skipped.length) ? 'partial' : b.status);
  /** 最后一次完整成功（覆盖无缺失）的构建。 */
  M.lastSuccess = () => M.S.builds.find((b) => M.buildState(b) === 'success');
  /** 当前应参与 Wiki 的输入里，解析失败 / 暂无法处理的文件。 */
  M.coverageGaps = () => {
    const inScope = M.S.notes.filter((n) => n.admitted && M.purposeOn(n.path, 'wiki'));
    return { expected: inScope.length, failed: inScope.filter((n) => n.parse === 'failed').map((n) => ({ path: n.path, reason: n.parseNote })), skipped: inScope.filter((n) => n.parse === 'unsupported' || n.parse === 'raw-only').map((n) => ({ path: n.path, reason: n.parse === 'unsupported' ? '不支持的格式' : 'raw-only：只登记文件身份，没有文字' })) };
  };
  M.coverageLabel = () => { const g = M.coverageGaps(); const parts = []; if (g.failed.length) parts.push(`${g.failed.length} 失败`); if (g.skipped.length) parts.push(`${g.skipped.length} 跳过`); return parts.length ? `部分覆盖 · ${parts.join(' ')}` : null; };
  /** “全部最新”：所有页面 fresh 且覆盖完整。 */
  M.wikiAllCurrent = () => M.S.wiki.every((w) => w.status === 'fresh') && !M.coverageLabel();

  /* ---------- 来源撤销 ---------- */
  M.revokeImpact = (src) => {
    const match = (o) => o && o.machine === src.machine && o.provider === src.provider;
    const cands = M.S.candidates.filter((c) => c.status === 'pending' && match(c.origin) && (src.profile === c.origin.profile));
    const evs = Object.values(M.S.evidence).filter((e) => e.kind === 'session' && match(e) && !e.revoked);
    const mems = M.S.memories.filter((m) => m.status !== 'forgotten' && m.sources.some((id) => evs.some((e) => e.id === id)));
    const solo = mems.filter((m) => m.sources.every((id) => evs.some((e) => e.id === id)));
    const blocks = []; M.S.wiki.forEach((w) => w.blocks.forEach((b) => { if (b.refs.some((r) => mems.some((m) => r.startsWith(m.id + '@')))) blocks.push({ w, b }); }));
    const skills = M.S.skills.filter((s) => s.sources.some((id) => mems.some((m) => m.id === id)));
    return { cands, evs, mems, solo, blocks, skills };
  };
  M.revokeSource = (id, alsoForget) => {
    const src = M.S.sources.find((s) => s.id === id); const imp = M.revokeImpact(src);
    imp.cands.forEach((c) => { c.status = 'withdrawn'; });
    imp.evs.forEach((e) => { e.revoked = true; e.available = false; e.retained = false; });
    imp.mems.forEach((m) => { m.sourceRevoked = true; });
    imp.blocks.forEach(({ w, b }) => { if (b.state === 'ok') b.state = 'revoked'; });
    imp.skills.forEach((s) => { if (s.status === 'approved') s.status = 'paused'; s.note = '来源已撤销，生效版本暂停'; });
    M.refreshWikiStatus();
    Object.assign(src, { revoked: true, read: false, retain: false, extract: false, wiki: false, model: false });
    if (alsoForget) imp.solo.forEach((m) => M.forget(m.id));
    M.log(`撤销来源 ${src.provider} @ ${M.machineName(src.machine)}`);
    return imp;
  };

  /* ---------- 自动化计划 ---------- */
  M.runPlanNow = () => {
    const p = M.S.plan;
    if (p.deleted) return { blocked: 'plan-deleted' };
    if (!M.S.flags.modelConfigured) { p.runs.unshift({ id: M.uid('run'), kind: 'manual', at: M.NOW, status: 'blocked', stats: 'blocked:model-unconfigured · 未配置提取模型，不会读取任何会话' }); return { blocked: 'model-unconfigured' }; }
    const key = 'manual-' + p.runs.filter((r) => r.kind === 'manual').length;
    const first = !M.S.ranOnce;
    M.S.ranOnce = true;
    if (!first) { p.runs.unshift({ id: M.uid('run'), kind: 'manual', at: M.NOW, status: 'ok', stats: '无新增来源内容（no-op）· checkpoint 未变' }); return { added: 0 }; }
    const add = [
      { id: 'cand-08', type: 'fact', statement: 'macOS 公证失败时日志保留 14 天，之后需要重新提交公证。', scope: { project: 'project_a' }, origin: { machine: 'local', provider: 'Claude Code', profile: '默认', session: '公证流程梳理', sessionId: 'cc-d0a19', at: '2026-11-30T09:51', quote: '公证失败的日志只保留 14 天，过了就得重新提交。', before: [], after: [] }, uncertainty: '低' },
      { id: 'cand-09', type: 'preference', statement: '代码评审意见按“阻断 / 建议 / 提问”三档标注。', scope: { user: true }, origin: { machine: 'local', provider: 'Codex', profile: '默认', session: '评审模板', sessionId: 'cdx-e771b', at: '2026-11-30T08:12', quote: '评审意见请分阻断、建议、提问三档标出来。', before: [], after: [] }, uncertainty: '中' },
    ].map((c) => Object.assign({ status: 'pending', flags: [], by: 'extractor', fingerprint: M.hash(c.statement).slice(0, 8), key: M.factKey(c.statement) }, c));
    M.S.candidates.push(...add);
    p.runs.unshift({ id: M.uid('run'), kind: 'manual', at: M.NOW, status: 'ok', stats: `读取 2 个会话 · 新增候选 ${add.length} · ${p.paused ? '计划保持暂停' : '计划照常运行'}` });
    return { added: add.length, key };
  };

  M.reset();
})();
