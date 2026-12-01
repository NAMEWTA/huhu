/* 隧道：四类规则（Local / Remote / SOCKS5 / HTTP CONNECT）。保存只写配置；启动才监听并返回实际端口。 */
(function () {
  const { esc, icon, $, node } = U;
  const MODES = { local: 'Local', remote: 'Remote', socks5: 'SOCKS5', http: 'HTTP CONNECT' };
  const BUSY_PORTS = { 8080: 'Engine 本机上的另一个进程（pid 4120）', 3306: 'Engine 本机上的 mysqld' };

  const where = (r, host) => ({
    local: `${r.bind}:${r.port || '自动'} → 经链由 ${host.name} 访问 ${r.targetHost}:${r.targetPort}`,
    remote: `${host.name} 上 ${r.bind}:${r.port || '自动'} → 经链返回，由 Engine 访问 ${r.targetHost}:${r.targetPort}`,
    socks5: `SOCKS5 ${r.bind}:${r.port || '自动'}，每个获准的 CONNECT 目标由 ${host.name} 发起`,
    http: `HTTP CONNECT 代理 ${r.bind}:${r.port || '自动'}，经 ${host.name} 建立 TCP 隧道`,
  }[r.mode]);
  const listenAt = (r) => (r.mode === 'remote' ? '监听在目标主机' : '监听在 Engine 本机');

  H.tunnelsHtml = (s) => H.tunnelRulesHtml(H.host(s.hostId), s);
  H.tunnelRulesHtml = function (host, s) {
    const rules = H.data.rules.filter((r) => r.hostId === host.id);
    const ready = s && s.status === 'ready';
    return `<div class="ssh-tunnels">
      <div class="ssh-tun-head"><p class="ssh-hint">规则保存后处于“未启动”。点击启动才会监听，并显示实际端口。默认只监听回环地址。</p>
        <button type="button" class="hu-btn is-sm" data-act="tun-new" data-h="${host.id}" data-fk="tun-new-${host.id}">${icon('plus', 14)} 新建规则</button></div>
      ${rules.length ? `<ul class="ssh-rules">${rules.map((r) => {
        const run = s?.runs[r.id] || { state: 'stopped' };
        const badge = { stopped: ['未启动', ''], starting: ['启动中…', 'info'], listening: [`已监听 ${run.bind || r.bind}:${run.port}`, 'success'], failed: ['启动失败', 'danger'] }[run.state];
        return `<li class="ssh-rule is-${run.state}" data-rule="${r.id}">
          <div class="ssh-rule-top"><b class="hu-ellip">${esc(r.name)}</b><span class="hu-tag" data-c="${{ local: 5, remote: 4, socks5: 7, http: 6 }[r.mode]}">${MODES[r.mode]}</span><span class="hu-badge" data-tone="${badge[1]}">${esc(badge[0])}</span></div>
          <p class="ssh-rule-where">${icon(r.mode === 'remote' ? 'globe' : 'network', 13)} <span><b>${esc(listenAt(r))}</b> · ${esc(where(r, host))}</span></p>
          ${run.note ? `<p class="ssh-rule-note">${icon('info', 13)} ${esc(run.note)}</p>` : ''}
          ${run.state === 'failed' ? `<div class="hu-banner hu-banner-danger ssh-banner" role="alert">${icon('alert')}<span>${esc(run.err)}${run.canAuto ? ` <button type="button" class="hu-btn is-sm" data-act="tun-auto" data-r="${r.id}" data-fk="tun-auto-${r.id}">改用自动分配端口并启动</button>` : ''}</span></div>` : ''}
          ${run.probe ? `<p class="ssh-rule-note">${icon('check', 13)} ${esc(run.probe)}</p>` : ''}
          <div class="ssh-rule-actions">
            ${run.state === 'listening' || run.state === 'starting' ? `<button type="button" class="hu-btn is-sm" data-act="tun-stop" data-r="${r.id}" data-fk="tun-run-${r.id}">${icon('stop', 13)} 停止</button><button type="button" class="hu-btn is-sm is-ghost" data-act="tun-probe" data-r="${r.id}">探测目标</button>`
              : `<button type="button" class="hu-btn is-sm is-primary" data-act="tun-start" data-r="${r.id}" data-fk="tun-run-${r.id}" ${ready ? '' : 'disabled'} ${ready ? '' : 'title="连接后才能启动"'}>${icon('play', 13)} 启动</button>`}
            <button type="button" class="hu-btn is-sm is-ghost" data-act="tun-edit" data-r="${r.id}" data-fk="tun-edit-${r.id}">编辑</button>
            <button type="button" class="hu-btn is-sm is-ghost is-danger" data-act="tun-del" data-r="${r.id}">删除</button></div></li>`;
      }).join('')}</ul>` : `<div class="hu-empty"><span class="hu-empty-icon">${icon('network', 20)}</span><p class="hu-empty-title">还没有转发规则</p><p class="hu-empty-text">新建一条规则，选择 Local、Remote、SOCKS5 或 HTTP CONNECT。</p></div>`}
      ${s ? '' : '<p class="ssh-hint">未连接：可以编辑规则，连接后才能启动。</p>'}</div>`;
  };

  const sess = () => H.activeSession() && H.activeSession().kind !== 'files' ? H.activeSession() : null;
  const rule = (id) => H.data.rules.find((r) => r.id === id);
  const sessOf = (r) => H.sessions.find((x) => x.hostId === r.hostId && x.status === 'ready' && !x.kind);
  const usedPorts = (s, exceptId) => Object.entries(s.runs).filter(([id, r]) => r.state === 'listening' && id !== exceptId && rule(id)?.mode !== 'remote').map(([, r]) => r.port);

  async function start(r, forceAuto) {
    const s = sessOf(r); if (!s) return U.toast('需要先连接这台主机');
    const host = H.host(r.hostId); if (forceAuto) r.port = 0;
    s.runs[r.id] = { state: 'starting' }; H.render(); await U.sleep(650);
    if (!H.sessions.includes(s) || s.runs[r.id]?.state !== 'starting') return;
    let fail = null; let note = '';
    if (r.mode !== 'remote' && r.port) {
      if (BUSY_PORTS[r.port]) fail = { err: `端口 ${r.port} 已被占用：${BUSY_PORTS[r.port]}。没有建立监听。`, canAuto: true };
      else if (usedPorts(s, r.id).includes(r.port)) fail = { err: `端口 ${r.port} 已被本连接上的另一条规则监听。`, canAuto: true };
      else if (r.port < 1024) fail = { err: `端口 ${r.port} 需要管理员权限，Engine 无权绑定。`, canAuto: true };
    }
    if (!fail && r.mode === 'remote') {
      if (r.port && r.port < 1024) fail = { err: `${host.name} 拒绝监听端口 ${r.port}：服务器不允许普通用户使用小于 1024 的端口（tcpip-forward 被拒绝）。`, canAuto: true };
      else if (r.bind === '0.0.0.0') note = `请求监听 0.0.0.0，服务器确认的实际地址是 127.0.0.1（sshd GatewayPorts=no）。外部网卡不会暴露这个端口。`;
    }
    if (fail) s.runs[r.id] = { state: 'failed', ...fail };
    else {
      const port = r.port || 49152 + ((r.id.length * 997 + H.seq * 31) % 8000);
      s.runs[r.id] = { state: 'listening', port, bind: r.mode === 'remote' && r.bind === '0.0.0.0' ? '127.0.0.1' : r.bind, note: note || (r.port ? '' : `已自动分配端口 ${port}`) };
    }
    H.render(); U.restoreFocus('tun-run-' + r.id);
    if (!fail) U.toast(`${r.name} 已监听 ${s.runs[r.id].bind}:${s.runs[r.id].port}`);
  }
  function stop(r, quiet) {
    const s = sessOf(r) || H.sessions.find((x) => x.runs && x.runs[r.id]);
    if (s?.runs[r.id]) { s.runs[r.id] = { state: 'stopped' }; }
    H.render(); if (!quiet) { U.toast(`${r.name} 已停止，监听与所属流已收回`); U.restoreFocus('tun-run-' + r.id); }
  }

  Object.assign(H.acts, {
    'tun-start': (b) => start(rule(b.dataset.r)),
    'tun-auto': (b) => start(rule(b.dataset.r), true),
    'tun-stop': (b) => stop(rule(b.dataset.r)),
    'tun-probe': (b) => {
      const r = rule(b.dataset.r); const s = sessOf(r); const run = s.runs[r.id];
      run.probe = r.targetHost ? `探测通过：${H.host(r.hostId).name} → ${r.targetHost}:${r.targetPort} 可达（9 ms，${U.nowStr()}）` : `已有 0 个连接经过这个代理（${U.nowStr()}）`; H.render();
    },
    'tun-new': (b) => openRuleDialog(b.dataset.h, null),
    'tun-edit': (b) => openRuleDialog(rule(b.dataset.r).hostId, rule(b.dataset.r)),
    'tun-del': (b) => {
      const r = rule(b.dataset.r); U.rememberFocus(b);
      Kit.confirm({ title: `删除规则“${r.name}”？`, message: sessOf(r)?.runs[r.id]?.state === 'listening' ? '规则正在监听，删除会先停止它。' : '只删除保存的规则配置。', confirmLabel: '删除', danger: true, onConfirm: () => {
        stop(r, true); const i = H.data.rules.indexOf(r); H.data.rules.splice(i, 1); H.render(); U.toast(`已删除 ${r.name}`, { undo: () => { H.data.rules.splice(i, 0, r); H.render(); } });
      } });
    },
  });

  function openRuleDialog(hostId, existing) {
    const host = H.host(hostId); const s = sessOf({ hostId });
    const running = existing && s?.runs[existing.id]?.state === 'listening';
    const r = existing ? { ...existing } : { id: H.id('r'), hostId, name: '', mode: 'local', bind: '127.0.0.1', port: 0, targetHost: '127.0.0.1', targetPort: 80, auto: false };
    const err = {};
    const main = node('<div class="ssh-form-main"></div>'); const side = node('<div class="ssh-form-route"></div>'); const adv = node('<div class="ssh-form-adv"></div>');
    const paint = () => {
      const dyn = r.mode === 'socks5' || r.mode === 'http';
      main.innerHTML = `${running ? `<div class="hu-banner hu-banner-warning ssh-banner" role="status">${icon('alert')}<span>这条规则正在运行。修改端点需要先停止旧实例，保存后不会自动重新启动，请显式启动。</span></div>` : ''}
        <div class="hu-field"><label for="tr-name">名称</label><input id="tr-name" class="hu-input" data-t="name" value="${esc(r.name)}" autocomplete="off" ${err.name ? 'aria-invalid="true"' : ''}><p class="hu-field-error" ${err.name ? '' : 'hidden'}>${esc(err.name || '')}</p></div>
        <div class="hu-field"><span class="hu-label" id="tr-type-l">类型</span><div class="hu-segmented ssh-modes" role="radiogroup" aria-labelledby="tr-type-l">${Object.entries(MODES).map(([k, v]) => `<button type="button" role="radio" aria-checked="${r.mode === k}" aria-pressed="${r.mode === k}" data-mode="${k}">${v}</button>`).join('')}</div></div>
        <div class="hu-field-row"><div class="hu-field"><label for="tr-bind">监听地址</label><input id="tr-bind" class="hu-input" data-t="bind" value="${esc(r.bind)}" autocomplete="off" spellcheck="false"></div>
          <div class="hu-field"><label for="tr-port">监听端口</label><input id="tr-port" class="hu-input" data-t="port" inputmode="numeric" value="${r.port || ''}" placeholder="0 = 自动分配" autocomplete="off" ${err.port ? 'aria-invalid="true"' : ''}><p class="hu-field-error" ${err.port ? '' : 'hidden'}>${esc(err.port || '')}</p></div></div>
        ${r.bind === '0.0.0.0' || r.bind === '::' ? `<div class="hu-banner hu-banner-warning ssh-banner" role="status">${icon('alert')}<span>监听 ${esc(r.bind)} 会暴露给本机以外的网络。默认应保持 127.0.0.1。</span></div>` : ''}
        ${dyn ? '<p class="ssh-hint">动态代理不需要固定目标：每个获准的 CONNECT 目标由目标主机发起。</p>' : `<div class="hu-field-row"><div class="hu-field"><label for="tr-th">目标主机</label><input id="tr-th" class="hu-input" data-t="targetHost" value="${esc(r.targetHost || '')}" autocomplete="off" spellcheck="false" ${err.th ? 'aria-invalid="true"' : ''}><p class="hu-field-error" ${err.th ? '' : 'hidden'}>${esc(err.th || '')}</p></div>
          <div class="hu-field"><label for="tr-tp">目标端口</label><input id="tr-tp" class="hu-input" data-t="targetPort" inputmode="numeric" value="${r.targetPort || ''}" autocomplete="off" ${err.tp ? 'aria-invalid="true"' : ''}><p class="hu-field-error" ${err.tp ? '' : 'hidden'}>${esc(err.tp || '')}</p></div></div>`}`;
      side.innerHTML = `<h3>监听位置</h3><div class="ssh-wherebox"><p><b>${esc(listenAt(r))}</b></p><p class="ssh-sub">${esc(where(r, host))}</p></div>
        <ul class="ssh-list"><li>保存只写配置，状态为“未启动”。</li><li>启动成功后显示实际端口；固定端口冲突或服务器拒绝时会逐条说明。</li><li>目标是否可达要靠真实流量或“探测”证明。</li></ul>`;
      adv.innerHTML = `<div class="hu-field-row"><label class="hu-switch-row" data-auto></label><div class="hu-field"><label for="tr-retry">失败后重试次数</label><input id="tr-retry" class="hu-input" value="3" inputmode="numeric" autocomplete="off"></div></div>`;
      adv.querySelector('[data-auto]').append(Kit.switchBtn({ label: '连接后自动启动', checked: r.auto, onToggle: (n, b) => { r.auto = n; b.setAttribute('aria-checked', String(n)); } }), '连接后自动启动');
    };
    main.addEventListener('input', (e) => { const k = e.target.dataset.t; if (!k) return; r[k] = k === 'port' || k === 'targetPort' ? (e.target.value === '' ? 0 : Number(e.target.value)) : e.target.value; if (k === 'bind') { side.querySelector('.ssh-sub').textContent = where(r, host); } if (['name', 'port', 'targetPort', 'targetHost'].includes(k)) { delete err[k === 'targetHost' ? 'th' : k === 'targetPort' ? 'tp' : k]; } });
    main.addEventListener('change', (e) => { if (e.target.dataset.t === 'bind') { const id = e.target.id; paint(); document.getElementById(id)?.focus(); } });
    main.addEventListener('click', (e) => { const m = e.target.closest('[data-mode]'); if (!m) return; r.mode = m.dataset.mode; paint(); main.querySelector(`[data-mode="${r.mode}"]`).focus(); });
    paint();
    const dlg = U.dialog({
      title: existing ? `编辑规则 · ${existing.name}` : `新建转发规则 · ${host.name}`, main, side, advanced: adv, advancedLabel: '高级', wide: true,
      primary: { label: running ? '停止并保存' : '保存', onSubmit: () => {
        err.name = r.name.trim() ? '' : '请给规则起个名字';
        err.port = Number.isInteger(r.port) && r.port >= 0 && r.port <= 65535 ? '' : '端口需在 0–65535 之间（0 为自动分配）';
        if (r.mode === 'local' || r.mode === 'remote') { err.th = (r.targetHost || '').trim() ? '' : '请填写目标主机'; err.tp = Number.isInteger(r.targetPort) && r.targetPort >= 1 && r.targetPort <= 65535 ? '' : '目标端口需在 1–65535 之间'; }
        if (Object.values(err).some(Boolean)) { paint(); main.querySelector('[aria-invalid="true"]')?.focus(); dlg.note('有字段需要修正', 'danger'); return false; }
        if (running) { s.runs[existing.id] = { state: 'stopped' }; }
        if (existing) Object.assign(existing, r); else H.data.rules.push(r);
        H.render(); U.toast(running ? `已停止旧实例并保存 ${r.name}，请显式启动` : `已保存 ${r.name}（未启动）`);
      } },
      fallbackFocus: () => document.querySelector('[data-fk^="tun-new"],[data-fk^="tun-edit"]')?.focus(),
    });
    return dlg;
  }
})();
