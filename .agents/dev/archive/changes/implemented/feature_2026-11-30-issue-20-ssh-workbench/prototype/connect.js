/* 连接 attempt：逐跳建立、首次信任/指纹变化、OTP、口令请求、取消、失败与重试。全部为模拟时序。 */
(function () {
  const { esc, icon, node, $, sleep } = U;

  const HOP_LABEL = {
    wait: '等待', dial: '连接中…', trust: '等待确认指纹', blocked: '指纹已变化，已阻断', kbi: '等待动态口令', secret: '等待口令',
    auth: '认证中…', ready: '已就绪', fail: '失败', cancelled: '已取消', closed: '已回收',
  };
  H.HOP_LABEL = HOP_LABEL;

  H.activeSession = () => H.sessions.find((s) => s.id === H.ui.activeSessionId) || null;

  H.applyScene = function (name) {
    const d = H.data; H.demo.scene = name;
    const b = H.host('b'), c = H.host('c'), dd = H.host('d');
    d.knownHosts = d.knownHosts.filter((k) => k.addr !== '10.8.0.21:22');
    b.fp = HuhuData.FP.b; c.kbi = true; c.status = 'online'; dd.badPw = false;
    const trustB = () => d.knownHosts.push({ id: 'k2', addr: '10.8.0.21:22', host: 'gateway-b', type: 'ssh-ed25519', fp: HuhuData.FP.b, since: '2026-11-18 09:13' });
    if (name === 'all-trusted') { d.knownHosts.push({ id: 'k2', addr: '10.8.0.21:22', host: 'gateway-b', type: 'ssh-ed25519', fp: HuhuData.FP.b, since: '2026-11-18 09:13' }); c.kbi = false; }
    if (name === 'b-changed') { d.knownHosts.push({ id: 'k2', addr: '10.8.0.21:22', host: 'gateway-b', type: 'ssh-ed25519', fp: HuhuData.FP.b, since: '2026-11-18 09:13' }); b.fp = HuhuData.FP.bNew; }
    if (name === 'c-offline') { c.status = 'offline'; trustB(); }
    if (name === 'd-authfail') { dd.badPw = true; trustB(); }
  };

  H.startTemp = function (th, secret) {
    th.onceSecret = secret || null;
    H.connect(th, {});
  };

  H.connect = async function (hostOrId, opts = {}) {
    const host = typeof hostOrId === 'string' ? H.host(hostOrId) : hostOrId;
    H.sessions.filter((x) => !x.kind && x.hostId === host.id && ['failed', 'cancelled'].includes(x.status)).forEach((x) => H.sessions.splice(H.sessions.indexOf(x), 1));
    const dup = H.hostSession(host.id);
    if (dup && dup.status !== 'failed' && dup.status !== 'cancelled') { H.focusSession(dup.id); U.toast(`${host.name} 已有一个连接，已切换到它`); return dup; }
    const s = {
      id: H.id('s'), hostId: host.id, tempHost: host.temp ? host : null, label: host.name, status: 'connecting', hops: [], log: [],
      onceSecret: opts.onceSecret || host.onceSecret || null, attempt: 0,
      panes: [], paneSeq: 0, orient: 'cols', focusPane: null, maxPane: null,
      filesOpen: document.documentElement.clientWidth > 1000, panelTab: 'files', panelW: 380, cwd: '/home/dbadmin', showHidden: false, sort: { key: 'name', dir: 1 }, selected: [],
      runs: {}, drafts: {}, leases: { files: 1 }, pathEdit: false,
    };
    H.sessions.push(s);
    H.ui.activeSessionId = s.id; H.ui.view = 'session'; H.ui.selectedHostId = host.temp ? H.ui.selectedHostId : host.id;
    H.render();
    runAttempt(s);
    return s;
  };
  H.focusSession = (id) => { H.ui.activeSessionId = id; H.ui.view = 'session'; H.render(); U.restoreFocus('tab-' + id); };

  const addLog = (s, text, tone) => { s.log.push({ t: U.nowStr(), text, tone: tone || '' }); };

  async function runAttempt(s) {
    const attempt = ++s.attempt; s.status = 'connecting'; s.error = null; s.cancelled = false;
    const live = () => !s.cancelled && s.attempt === attempt && H.sessions.includes(s);
    const r = H.route(s.hostId);
    if (r.error) { s.status = 'failed'; s.error = { text: r.error.text, hop: -1 }; H.render(); return; }
    s.chain = r.chain.map((c) => ({ ...c }));
    s.hops = s.chain.map((c, i) => ({ hostId: c.id, name: c.name, addr: `${c.address}:${c.port || 22}`, state: 'wait', detail: '', first: i === 0 }));
    s.log = []; addLog(s, `尝试 #${attempt}：${['Engine', ...s.chain.map((c) => c.name)].join(' → ')}`);
    H.render();
    const set = (i, state, detail) => { s.hops[i].state = state; if (detail !== undefined) s.hops[i].detail = detail; H.renderAttempt(s); };
    for (let i = 0; i < s.chain.length; i++) {
      const c = s.chain[i]; const real = H.host(c.id) || c; const last = i === s.chain.length - 1;
      set(i, 'dial', i === 0 ? 'Engine 直连' : `经 ${s.chain[i - 1].name} 打开 TCP 通道`);
      addLog(s, `${c.name}：连接 ${c.address}:${c.port || 22}${i ? '（经 ' + s.chain[i - 1].name + '）' : ''}`);
      await sleep(H.demo.fast ? 60 : 520); if (!live()) return;
      if (real.status === 'offline') {
        return fail(s, i, `${c.address}:${c.port || 22} 连接超时（ETIMEDOUT）。${i ? `已建立到 ${s.chain[i - 1].name} 的连接，但无法从它到达 ${c.name}。` : ''}没有改走直连。`, 'offline');
      }
      /* 指纹 */
      const known = H.data.knownHosts.find((k) => k.addr === `${c.address}:${c.port || 22}`);
      const presented = real.fp;
      if (!known) {
        set(i, 'trust', `未见过 ${presented.slice(0, 22)}…`);
        const v = await askTrust(s, i, c, presented); if (!live()) return;
        if (v === 'cancel') return doCancel(s, '在确认指纹时取消');
        if (v === 'reject') return fail(s, i, `你拒绝了 ${c.name} 的主机指纹，连接已停止，没有保存任何记录。`, 'rejected');
        H.data.knownHosts.push({ id: H.id('k'), addr: `${c.address}:${c.port || 22}`, host: c.name, type: 'ssh-ed25519', fp: presented, since: new Date().toISOString().slice(0, 16).replace('T', ' ') });
        addLog(s, `${c.name}：已信任指纹并写入 Known Hosts`, 'ok');
      } else if (known.fp !== presented) {
        set(i, 'blocked', '指纹与记录不一致');
        addLog(s, `${c.name}：指纹变化，已阻断`, 'bad');
        s.error = { text: `${c.name}（${c.address}）的主机指纹与记录不一致，连接已阻断，没有自动更新记录。`, hop: i, kind: 'changed', oldFp: known.fp, newFp: presented };
        s.status = 'failed'; H.render();
        showChanged(s, i, c, known.fp, presented);
        return;
      }
      /* 认证 */
      set(i, 'auth', '验证身份');
      await sleep(H.demo.fast ? 40 : 360); if (!live()) return;
      if (real.kbi) {
        let ok = false;
        for (let tries = 1; tries <= 3 && !ok; tries++) {
          set(i, 'kbi', `第 ${tries} / 3 次`);
          const v = await askOtp(s, i, c, tries); if (!live()) return;
          if (v === 'cancel') return doCancel(s, '在输入动态口令时取消');
          if (v === 'decline') return fail(s, i, `你拒绝回答 ${c.name} 的动态口令挑战。`, 'declined');
          if (v === 'expired') return fail(s, i, `${c.name} 的动态口令挑战已过期，未提交任何答案。`, 'expired');
          ok = v === '123456';
          if (!ok) { s.otpError = '动态口令不正确，请重试'; addLog(s, `${c.name}：动态口令被拒绝（第 ${tries} 次）`, 'bad'); }
        }
        s.otpError = '';
        if (!ok) return fail(s, i, `${c.name} 的动态口令连续 3 次被拒绝，连接已停止。`, 'otp');
        addLog(s, `${c.name}：动态口令通过`, 'ok');
      } else if (real.auth === 'password') {
        let pw = (real.id === s.hostId ? s.onceSecret : null) || (real.secret === 'saved' ? '(已保存)' : null);
        if (!pw) {
          set(i, 'secret', '没有可用的口令');
          const v = await askSecret(s, i, c); if (!live()) return;
          if (v === 'cancel') return doCancel(s, '在输入口令时取消');
          pw = v.value; if (c.id === s.hostId) s.onceSecret = pw; H.tempSecrets++; s.heldSecret = true; H.renderStatus();
        }
        await sleep(H.demo.fast ? 30 : 260); if (!live()) return;
        if (last && real.badPw) {
          return fail(s, i, `${c.user}@${c.address} 的密码被拒绝（已保存的口令可能过期）。没有尝试其它认证方式。`, 'authfail');
        }
      }
      set(i, 'ready', '已认证'); addLog(s, `${c.name}：就绪`, 'ok');
    }
    s.status = 'ready'; s.readyAt = Date.now();
    H.newPane(s, true);
    H.recent = [s.hostId, ...H.recent.filter((x) => x !== s.hostId)].slice(0, 3);
    H.sessionLog.unshift({ t: '刚刚', host: s.label, text: `经 ${s.chain.slice(0, -1).map((c) => c.name).join(' → ') || '直连'} 连接成功`, tone: 'ok' });
    H.render();
    U.toast(`已连接 ${s.label}`);
    queueMicrotask(() => H.focusPane(s, s.focusPane));
  }

  function fail(s, i, text, kind) {
    s.hops[i].state = 'fail'; s.hops[i].detail = text.split('。')[0];
    s.hops.slice(i + 1).forEach((h) => { h.state = 'wait'; h.detail = '未尝试'; });
    s.error = { text, hop: i, kind }; s.status = 'failed';
    addLog(s, `${s.hops[i].name}：${text}`, 'bad');
    H.sessionLog.unshift({ t: '刚刚', host: s.label, text: `${s.hops[i].name} 失败：${text.split('。')[0]}`, tone: 'bad' });
    H.render(); U.restoreFocus('att-retry');
    document.querySelector('[data-fk="att-retry"]')?.focus();
  }

  function doCancel(s, why) {
    s.cancelled = true; s.status = 'cancelled';
    const built = s.hops.map((h, i) => ({ h, i })).filter(({ h }) => h.state === 'ready');
    s.hops.forEach((h) => { if (h.state === 'ready') h.state = 'closed'; else if (h.state !== 'closed') { h.state = 'cancelled'; h.detail = h.detail || '已取消'; } });
    const order = built.reverse().map(({ h }) => h.name);
    addLog(s, `已取消（${why}）。按 D→A 逆序回收：${order.length ? order.join(' → ') : '没有已建立的跳'}，等待中的拨号已放弃`, 'bad');
    if (s.heldSecret) { H.tempSecrets = Math.max(0, H.tempSecrets - 1); s.heldSecret = false; s.onceSecret = null; addLog(s, '本次输入的口令已从内存释放'); }
    H.render(); H.renderStatus();
    document.querySelector('[data-fk="att-retry"]')?.focus();
    setTimeout(() => { if (H.sessions.includes(s) && s.status === 'cancelled') { addLog(s, `已忽略迟到的“${s.hops[Math.max(0, built.length)]?.name || '目标'} 就绪”事件：已取消的连接不会被重建`); H.renderAttempt(s); } }, 1300);
  }
  H.cancelAttempt = function (s) {
    if (s.status !== 'connecting') return;
    s.cancelled = true; s.pendingDlg?.close('cancel'); s.pendingDlg = null;
    doCancel(s, '用户取消');
  };
  H.retryAttempt = function (s) { if (['failed', 'cancelled'].includes(s.status)) { s.pendingDlg = null; runAttempt(s); } };

  /* ---------- 询问对话框 ---------- */
  function ask(s, { title, main, label, validate, extras = [], tick, focusCancel }) {
    return new Promise((resolve) => {
      let decided = false; let timer = null;
      const dlg = U.dialog({
        title, main,
        primary: { label, onSubmit: (ev, d) => { const v = validate ? validate() : true; if (v === false) return false; decided = true; clearInterval(timer); resolve(v === true ? 'ok' : v); } },
        extra: extras.map((x) => ({ label: x.label, ghost: true, onClick: (d) => { decided = true; clearInterval(timer); resolve(x.value); d.close('x'); } })),
        onClose: () => { clearInterval(timer); if (!decided) { decided = true; resolve(s.cancelled ? 'cancel' : 'cancel'); } },
        fallbackFocus: () => document.querySelector('[data-fk="att-retry"],[data-fk="att-cancel"]')?.focus(),
      });
      s.pendingDlg = dlg;
      if (focusCancel) dlg.el.querySelector('.hu-dialog-foot .hu-btn:not(.is-primary):not(.is-ghost)')?.focus();
      if (tick) timer = setInterval(() => tick(dlg, (v) => { if (!decided) { decided = true; clearInterval(timer); resolve(v); dlg.close('x'); } }), 1000);
    });
  }

  function fpBlock(label, fp, tone) { return `<div class="ssh-fp ${tone || ''}"><small>${label}</small><code>${esc(fp)}</code></div>`; }

  function askTrust(s, i, c, fp) {
    const main = node(`<div class="ssh-trust"><p>第 ${i + 1} 跳 <b>${esc(c.name)}</b>（${esc(c.address)}:${c.port || 22}）是第一次连接，请核对它的主机指纹。${i ? `这条连接是经 <b>${esc(s.chain[i - 1].name)}</b> 建立的。` : ''}</p>
      ${fpBlock('ssh-ed25519 指纹', fp)}
      <p class="ssh-hint">${icon('info', 14)} 请通过管理员或控制台等其它渠道比对指纹。确认后才会提交这一跳的口令；拒绝或取消不会保存任何记录。</p></div>`);
    return ask(s, { title: `确认 ${c.name} 的身份`, main, label: '信任并继续', focusCancel: true, extras: [{ label: '拒绝', value: 'reject' }] }).then((v) => (v === 'ok' ? 'trust' : v));
  }
  function showChanged(s, i, c, oldFp, newFp) {
    const main = node(`<div class="ssh-trust"><div class="hu-banner hu-banner-danger ssh-banner" role="alert">${icon('alert')}<span>第 ${i + 1} 跳 <b>${esc(c.name)}</b>（${esc(c.address)}:${c.port || 22}）的主机指纹与 Known Hosts 记录不一致，连接已被阻断。</span></div>
      ${fpBlock('已记录的指纹（原）', oldFp)}${fpBlock('这次收到的指纹（新）', newFp, 'is-new')}
      <p class="ssh-hint">可能是主机重装或更换了密钥，也可能是链路上有人冒充。Huhu 不会自动更新记录，也不会改走其它路径。请先向管理员核实；确认无误后到“设置 → 已知主机”中删除旧记录，再重新连接。</p></div>`);
    s.pendingDlg = U.dialog({ title: '主机指纹已变化', main, primary: { label: '知道了' }, noCancel: true, extra: [{ label: '打开已知主机', ghost: true, onClick: (d) => { d.close('x'); H.openSettings('known'); } }], fallbackFocus: () => document.querySelector('[data-fk="att-retry"]')?.focus() });
  }
  function askOtp(s, i, c, tries) {
    const main = node(`<div class="ssh-otp"><p>第 ${i + 1} 跳 <b>${esc(c.name)}</b> 要求键盘交互认证（keyboard-interactive）。服务器的提示：</p>
      <blockquote class="ssh-prompt">Verification code:</blockquote>
      <div class="hu-field"><label for="otp-in">动态口令</label><input id="otp-in" class="hu-input ssh-otp-in" type="password" inputmode="numeric" autocomplete="one-time-code" maxlength="8" ${s.otpError ? 'aria-invalid="true" aria-describedby="otp-err"' : ''}>
      <p class="hu-field-error" id="otp-err" ${s.otpError ? '' : 'hidden'}>${esc(s.otpError || '')}</p></div>
      <p class="ssh-hint" id="otp-meta">第 ${tries} / 3 次 · 挑战有效期 <b id="otp-left">60</b> 秒</p>
      <p class="ssh-hint">这个答案只发给 ${esc(c.name)}，不会广播到终端。（演示用动态口令：123456）</p></div>`);
    let left = 60;
    const p = ask(s, {
      title: `${c.name} 需要动态口令`, main, label: '提交',
      validate: () => { const v = $('#otp-in', main).value.trim(); if (!v) { const e = $('#otp-err', main); e.textContent = '请输入动态口令'; e.hidden = false; $('#otp-in', main).focus(); return false; } return v; },
      extras: [{ label: '拒绝回答', value: 'decline' }],
      tick: (d, finish) => { left--; const el = document.getElementById('otp-left'); if (el) el.textContent = left; if (left <= 0) finish('expired'); },
    });
    setTimeout(() => $('#otp-in')?.focus(), 30);
    return p;
  }
  function askSecret(s, i, c) {
    const main = node(`<div><p>${esc(c.user)}@${esc(c.address)} 使用密码认证，但没有可用的口令。</p>
      <div class="hu-field"><label for="sec-in">密码</label><div class="ssh-with-btn"><input id="sec-in" class="hu-input" type="password" autocomplete="current-password"><button type="button" class="hu-btn is-icon is-ghost" data-pwtoggle aria-pressed="false" aria-label="显示密码">${icon('eye')}</button></div>
      <p class="hu-field-error" id="sec-err" hidden>请输入密码</p></div>
      <p class="ssh-hint">仅本次连接使用，不会保存。连接结束后从内存释放。</p></div>`);
    main.querySelector('[data-pwtoggle]').addEventListener('click', (e) => { const inp = $('#sec-in', main); const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; e.currentTarget.setAttribute('aria-pressed', String(show)); e.currentTarget.innerHTML = icon(show ? 'eyeOff' : 'eye'); });
    const p = ask(s, { title: `输入 ${c.name} 的密码`, main, label: '继续', validate: () => { const v = $('#sec-in', main).value; if (!v) { $('#sec-err', main).hidden = false; $('#sec-in', main).focus(); return false; } return { value: v }; } });
    setTimeout(() => $('#sec-in')?.focus(), 30);
    return p;
  }

  /* ---------- 断开 / 关闭页签 ---------- */
  H.closeSession = function (s, force) {
    const runs = Object.values(s.runs).filter((r) => r.state === 'listening').length;
    const trs = H.transfers.filter((t) => t.sessionId === s.id && ['running', 'paused', 'queued'].includes(t.state)).length;
    if (s.status === 'ready' && !force && (runs || trs)) {
      const main = node(`<div><p>关闭 <b>${esc(s.label)}</b> 的页签会显式断开整条链。</p><ul class="ssh-list"><li>${runs} 个正在监听的隧道将停止，监听端口会收回</li><li>${trs} 个未完成的传输将中断，临时目标文件保留为部分文件</li></ul></div>`);
      U.dialog({ title: '断开连接？', main, primary: { label: '断开并关闭', onSubmit: () => { setTimeout(() => H.closeSession(s, true), 0); } } });
      return;
    }
    if (s.status === 'connecting') { s.cancelled = true; s.pendingDlg?.close('cancel'); }
    const chain = (s.chain || []).map((c) => c.name).reverse();
    H.transfers.forEach((t) => { if (t.sessionId === s.id && ['running', 'paused', 'queued'].includes(t.state)) { t.state = 'interrupted'; t.err = '连接已断开'; } });
    Object.values(s.runs).forEach((r) => { if (r.state === 'listening') { r.state = 'stopped'; } });
    const idx = H.sessions.indexOf(s); H.sessions.splice(idx, 1);
    let msg = s.status === 'ready' ? `已断开 ${s.label}，按 ${chain.join(' → ')} 回收` : `已关闭 ${s.label} 的页签`;
    if (s.heldSecret) { H.tempSecrets = Math.max(0, H.tempSecrets - 1); msg += '；本次输入的口令已释放'; }
    if (s.tempHost) msg += '；临时记录已删除';
    if (H.ui.activeSessionId === s.id) { H.ui.activeSessionId = H.sessions.at(-1)?.id || null; H.ui.view = H.ui.activeSessionId ? 'session' : 'host'; }
    H.render(); H.renderStatus();
    U.toast(msg);
    const next = H.ui.activeSessionId ? 'tab-' + H.ui.activeSessionId : 'side-host-' + H.ui.selectedHostId;
    U.restoreFocus(next) || document.querySelector('[data-fk^="side-host-"]')?.focus();
  };
  H.simulateDrop = function (s) {
    if (!s || s.status !== 'ready') return;
    s.status = 'lost'; s.lostAt = U.nowStr();
    H.transfers.forEach((t) => { if (t.sessionId === s.id && ['running', 'paused', 'queued'].includes(t.state)) { t.state = 'interrupted'; t.err = '连接中断'; } });
    Object.values(s.runs).forEach((r) => { if (r.state === 'listening') r.state = 'stopped'; });
    H.sessionLog.unshift({ t: '刚刚', host: s.label, text: '网络中断，会话进入已断开状态', tone: 'bad' });
    H.render();
  };
  H.reconnect = function (s) {
    if (s.status !== 'lost') return;
    s.status = 'connecting'; s.panes.forEach((p) => { p.lines.push({ cls: 'sys', text: '[重新连接] 新连接不会重放之前的命令。' }); });
    runAttempt(s);
  };
})();
