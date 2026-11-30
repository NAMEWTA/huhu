/* 状态、路由求解、影响面计算。所有数据只在内存里，重置即回到初始。 */
(function () {
  const H = (window.H = {});
  const MAX_HOPS = 4; // 示例上限：S0 冻结正式值前，原型用 4 跳演示“超过上限被拒绝”

  H.MAX_HOPS = MAX_HOPS;
  H.reset = function () {
    const data = HuhuData.initialData();
    H.data = data;
    H.ui = {
      view: 'host', selectedHostId: 'd', activeSessionId: null, settingsPage: 'grants',
      query: '', closedFolders: {}, sideOpen: false,
    };
    H.sessions = [];
    H.transfers = [];
    H.seq = 100;
    H.demo = { scene: 'normal', storage: 'ok', remoteChanged: false, staleC: false };
    H.recent = ['d', 't1', 'nas'];
    H.tempSecrets = 0;
    H.sessionLog = [
      { t: '2026-11-29 22:03', host: 'db-d-prod-04', text: '经 A → B → C 连接成功，用时 4.8 s', tone: 'ok' },
      { t: '2026-11-29 21:10', host: 'staging-web', text: '172.16.4.21:22 连接超时', tone: 'bad' },
      { t: '2026-11-28 17:44', host: 'ci-runner-01', text: '会话结束，持续 1 h 12 min', tone: '' },
    ];
    H.snippets = [
      { id: 's1', name: '查看磁盘', cmd: 'df -h' },
      { id: 's2', name: '最近 100 行系统日志', cmd: 'journalctl -n 100 --no-pager' },
    ];
    H.keys = [
      { id: 'k1', name: 'id_ed25519_ci', type: 'ed25519', fp: 'SHA256:9fQ…cB2', used: 'ci-runner-01' },
      { id: 'k2', name: 'id_rsa_legacy', type: 'rsa-4096', fp: 'SHA256:Lm4…xT7', used: '—' },
    ];
  };

  H.id = (p) => p + (++H.seq);
  H.host = (id) => H.data.hosts.find((h) => h.id === id) || H.sessions.map((s) => s.tempHost).find((h) => h && h.id === id) || null;

  function view(hostId, overlay) {
    const base = H.host(hostId);
    if (!base) return null;
    return overlay && overlay[hostId] ? { ...base, ...overlay[hostId] } : base;
  }

  /* 求解有序链：返回 {chain:[根…目标], error}。每台主机至多一个直接跳板。 */
  H.route = function (hostId, overlay) {
    const chain = [];
    const seen = new Set();
    let cur = view(hostId, overlay);
    while (cur) {
      if (seen.has(cur.id)) return { chain, error: { kind: 'cycle', text: `${cur.name} 已出现在链中，形成环：${[...chain.map((c) => c.name), cur.name].join(' → ')}` } };
      seen.add(cur.id);
      chain.unshift(cur);
      if (!cur.jump) break;
      const nx = view(cur.jump, overlay);
      if (!nx) return { chain, error: { kind: 'missing', text: `${cur.name} 引用的跳板主机已不存在` } };
      cur = nx;
    }
    if (chain.length - 1 > MAX_HOPS) return { chain, error: { kind: 'depth', text: `链共 ${chain.length - 1} 跳，超过上限 ${MAX_HOPS} 跳（示例值，正式上限由 S0 冻结）` } };
    return { chain, error: null };
  };
  H.chainText = (hostId, overlay) => ['Engine', ...H.route(hostId, overlay).chain.map((c) => c.name)].join(' → ');
  /* 把 hostId 当作链上节点的其他主机（不含自身） */
  H.dependents = (hostId) => H.data.hosts.filter((h) => h.id !== hostId && H.route(h.id).chain.some((c) => c.id === hostId));
  H.impact = (hostId) => {
    const hosts = H.dependents(hostId);
    const ids = new Set([hostId, ...hosts.map((h) => h.id)]);
    return {
      hosts,
      templates: H.data.templates.filter((t) => t.hosts.some((x) => ids.has(x))),
      rules: H.data.rules.filter((r) => ids.has(r.hostId)),
    };
  };
  H.hostLabel = (h) => `${h.user}@${h.address}${h.port && h.port !== 22 ? ':' + h.port : ''}`;
  H.hostSession = (hostId) => H.sessions.find((s) => s.hostId === hostId && ['connecting', 'ready', 'lost'].includes(s.status));
  H.hostDot = (h) => {
    const s = H.hostSession(h.id);
    if (s && s.status === 'ready') return 'on';
    if (s && s.status === 'connecting') return 'busy';
    if (h.status === 'offline') return 'off';
    return 'idle';
  };
  H.authLabel = (h) => ({ password: '密码', key: '密钥', agent: 'agent', cert: '证书' }[h.auth] || h.auth);
  H.secretLabel = (h) => ({ saved: '口令已保存', missing: '口令未保存', key: '使用密钥', agent: '使用 agent', once: '仅本次输入' }[h.secret] || '');

  H.reset();
})();
