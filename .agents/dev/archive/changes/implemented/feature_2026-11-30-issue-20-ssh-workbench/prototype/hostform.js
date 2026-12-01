/* 新建/编辑主机、快速连接、受影响预览。入口：H.openHostEditor(hostId?) / H.openQuickConnect() */
(function () {
  const { esc, icon, $, $$, node } = U;

  H.openHostEditor = function (hostId, preset) {
    const existing = hostId ? H.host(hostId) : null;
    const dr = {
      id: existing?.id || null,
      name: existing?.name || '', folder: existing?.folder || preset?.folder || '生产环境',
      address: existing?.address || '', port: existing?.port ?? 22, user: existing?.user || '',
      auth: existing?.auth || 'password',
      pw: { mode: existing ? (existing.secret === 'saved' ? 'keep' : 'replace') : 'replace', value: '' },
      jump: existing?.jump || null, hopEdits: {}, editing: null,
      note: existing?.note || '', keepalive: 30, term: 'xterm-256color', keyId: 'k1',
      rev: existing?.rev || 0, test: null, errors: {},
    };
    const hasSaved = existing?.secret === 'saved';

    const main = node('<div class="ssh-form-main"></div>');
    const side = node('<div class="ssh-form-route"></div>');
    const advanced = node('<div class="ssh-form-adv"></div>');

    /* ---------- 主区域 ---------- */
    function pwOptions() {
      const o = [];
      if (hasSaved) o.push(['keep', '保留已保存的口令', '只改名称或地址时不会动它']);
      o.push(['replace', hasSaved ? '替换为新口令' : '保存口令到受保护存储', '写入后不会再以明文显示']);
      if (hasSaved) o.push(['clear', '清空已保存的口令', '之后每次连接都会询问']);
      o.push(['once', '仅本次输入，不保存', '连接结束后从内存释放']);
      if (!hasSaved) o.push(['none', '暂不设置', '连接时再询问']);
      return o;
    }
    function renderMain() {
      const e = dr.errors;
      main.innerHTML = `
        <div class="hu-field"><label for="hf-name">名称</label>
          <input id="hf-name" class="hu-input" data-f="name" value="${esc(dr.name)}" placeholder="例如 db-d-prod-04（留空则用地址）" autocomplete="off">
          <p class="ssh-hint">${existing ? '只改名称不会改动已保存的口令。' : '名称只用于列表显示。'}</p></div>
        <div class="hu-field-row">
          <div class="hu-field"><label for="hf-addr">地址</label>
            <input id="hf-addr" class="hu-input" data-f="address" value="${esc(dr.address)}" placeholder="主机名或 IP" autocomplete="off" spellcheck="false" ${e.address ? 'aria-invalid="true" aria-describedby="hf-addr-e"' : ''}>
            <p class="hu-field-error" id="hf-addr-e" ${e.address ? '' : 'hidden'}>${esc(e.address || '')}</p></div>
          <div class="hu-field ssh-port"><label for="hf-port">端口</label>
            <input id="hf-port" class="hu-input" data-f="port" inputmode="numeric" value="${esc(dr.port)}" autocomplete="off" ${e.port ? 'aria-invalid="true" aria-describedby="hf-port-e"' : ''}>
            <p class="hu-field-error" id="hf-port-e" ${e.port ? '' : 'hidden'}>${esc(e.port || '')}</p></div>
        </div>
        <div class="hu-field"><label for="hf-user">用户名</label>
          <input id="hf-user" class="hu-input" data-f="user" value="${esc(dr.user)}" autocomplete="off" spellcheck="false" ${e.user ? 'aria-invalid="true" aria-describedby="hf-user-e"' : ''}>
          <p class="hu-field-error" id="hf-user-e" ${e.user ? '' : 'hidden'}>${esc(e.user || '')}</p></div>
        <fieldset class="ssh-auth"><legend>认证方式</legend>
          <div class="ssh-seg" role="radiogroup" aria-label="认证方式">
            ${[['password', '密码'], ['key', '密钥'], ['agent', 'agent'], ['cert', '证书']].map(([v, t]) => `<label class="ssh-seg-opt"><input type="radio" name="hf-auth" value="${v}" data-f="auth" ${dr.auth === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}
          </div>
          ${authPanel()}
        </fieldset>`;
    }
    function authPanel() {
      if (dr.auth === 'password') {
        const unavailable = H.demo.storage === 'unavailable';
        return `${unavailable ? `<div class="hu-banner hu-banner-warning ssh-banner" role="status">${icon('alert')}<span>受保护存储当前不可用，口令无法保存。可选择“仅本次输入”，或在保存失败后使用“仅内存临时连接”。</span></div>` : ''}
          <div class="ssh-pw" role="radiogroup" aria-label="口令处理方式">
          ${pwOptions().map(([v, t, s]) => `<label class="ssh-radio"><input type="radio" name="hf-pw" value="${v}" data-f="pwmode" ${dr.pw.mode === v ? 'checked' : ''}><span><b>${t}</b><small>${s}</small></span></label>`).join('')}
          </div>
          ${['replace', 'once'].includes(dr.pw.mode) ? `<div class="hu-field ssh-pw-input"><label for="hf-pw">${dr.pw.mode === 'once' ? '本次使用的口令' : '口令'}</label>
            <div class="ssh-with-btn"><input id="hf-pw" class="hu-input" type="password" data-f="pwvalue" value="${esc(dr.pw.value)}" autocomplete="new-password" ${dr.errors.pw ? 'aria-invalid="true" aria-describedby="hf-pw-e"' : ''}>
            <button type="button" class="hu-btn is-icon is-ghost" data-pwtoggle aria-label="显示口令" aria-pressed="false">${icon('eye')}</button></div>
            <p class="hu-field-error" id="hf-pw-e" ${dr.errors.pw ? '' : 'hidden'}>${esc(dr.errors.pw || '')}</p></div>` : ''}`;
      }
      if (dr.auth === 'key') {
        return `<div class="hu-field-row"><div class="hu-field"><label for="hf-key">私钥</label><select id="hf-key" class="hu-select" data-f="keyId">${H.keys.map((k) => `<option value="${k.id}" ${dr.keyId === k.id ? 'selected' : ''}>${esc(k.name)}（${k.type}）</option>`).join('')}</select></div>
          <div class="hu-field"><label for="hf-pass">私钥口令（可选）</label><input id="hf-pass" class="hu-input" type="password" autocomplete="new-password"></div></div>`;
      }
      if (dr.auth === 'agent') return `<p class="ssh-hint ssh-auth-note">${icon('info', 14)} 使用运行 Engine 的机器上的 SSH agent，Huhu 不保存任何秘密。</p>`;
      return `<div class="hu-field-row"><div class="hu-field"><label for="hf-key2">私钥</label><select id="hf-key2" class="hu-select" data-f="keyId">${H.keys.map((k) => `<option value="${k.id}">${esc(k.name)}</option>`).join('')}</select></div>
        <div class="hu-field"><label for="hf-cert">证书文件</label><input id="hf-cert" class="hu-input" value="id_ed25519-cert.pub" autocomplete="off"></div></div>`;
    }
    function renderAdvanced() {
      advanced.innerHTML = `<div class="hu-field-row">
        <div class="hu-field"><label for="hf-folder">分组</label><select id="hf-folder" class="hu-select" data-f="folder">${['生产环境', '测试环境', '个人'].map((f) => `<option ${dr.folder === f ? 'selected' : ''}>${f}</option>`).join('')}</select></div>
        <div class="hu-field"><label for="hf-ka">保活间隔（秒）</label><input id="hf-ka" class="hu-input" inputmode="numeric" value="${dr.keepalive}" data-f="keepalive" autocomplete="off"></div></div>
        <div class="hu-field-row">
        <div class="hu-field"><label for="hf-term">终端类型</label><input id="hf-term" class="hu-input" value="${esc(dr.term)}" data-f="term" autocomplete="off"></div>
        <div class="hu-field"><label for="hf-note">备注</label><input id="hf-note" class="hu-input" value="${esc(dr.note)}" data-f="note" autocomplete="off"></div></div>
        <p class="ssh-hint">密钥、agent 与证书在上方“认证方式”中切换；Known Hosts 与密钥库在设置页管理。</p>`;
    }

    /* ---------- 路由 ---------- */
    function overlay() {
      const o = { ...dr.hopEdits };
      const id = dr.id || '__draft';
      o[id] = { ...(o[id] || {}), jump: dr.jump, name: dr.name || dr.address || '新主机', address: dr.address, user: dr.user, port: dr.port };
      return o;
    }
    function withDraft() {
      /* 草稿是新主机时临时放进主机表，才能让 route() 找到它 */
      if (dr.id) return null;
      const t = { id: '__draft', name: dr.name || dr.address || '新主机', address: dr.address || '(待填)', port: dr.port, user: dr.user, jump: dr.jump, auth: dr.auth, rev: 0 };
      H.data.hosts.push(t);
      return t;
    }
    function routeNow() {
      const t = withDraft();
      const r = H.route(dr.id || '__draft', overlay());
      if (t) H.data.hosts.splice(H.data.hosts.indexOf(t), 1);
      return r;
    }
    function candidates(exceptId) {
      return H.data.hosts.filter((h) => h.id !== exceptId && h.id !== dr.id);
    }
    function renderSide() {
      const r = routeNow();
      const targetId = dr.id || '__draft';
      const nodes = r.chain;
      const pending = Object.keys(dr.hopEdits).filter((id) => describeEdit(id) !== '无变化');
      const direct = !dr.jump && !dr.hopPick;
      let html = `<div class="ssh-route-head"><h3>路由</h3><div class="ssh-seg ssh-seg-sm" role="radiogroup" aria-label="连接方式">
        <label class="ssh-seg-opt"><input type="radio" name="hf-route" value="direct" data-f="routemode" ${direct ? 'checked' : ''}><span>直连</span></label>
        <label class="ssh-seg-opt"><input type="radio" name="hf-route" value="jump" data-f="routemode" ${direct ? '' : 'checked'}><span>经跳板</span></label></div></div>`;
      if (direct) {
        html += `<p class="ssh-hint">Engine 直接连到目标。需要经过其他主机时选择“经跳板”，每台主机最多指定一个直接跳板，上级会自动继承。</p>`;
      }
      if (!direct) {
        html += `<div class="hu-field"><label for="hf-jump">直接跳板</label><select id="hf-jump" class="hu-select" data-f="jump">
          <option value="">选择一台主机…</option>${candidates().map((h) => `<option value="${h.id}" ${dr.jump === h.id ? 'selected' : ''}>${esc(h.name)} · ${esc(h.address)}${h.jump ? '（上级 ' + esc(H.host(h.jump)?.name || '?') + '）' : ''}</option>`).join('')}</select></div>`;
      }
      if (r.error) html += `<div class="hu-banner hu-banner-danger ssh-banner" role="alert">${icon('alert')}<span><b>路由被拒绝：</b>${esc(r.error.text)}</span></div>`;
      html += `<ol class="ssh-chain" aria-label="完整链">
        <li class="ssh-hop is-engine"><span class="ssh-hop-dot"></span><div class="ssh-hop-body"><b>Engine</b><small>本机，只能直达第一跳</small></div></li>`;
      nodes.forEach((n, i) => {
        const isTarget = n.id === targetId;
        const shared = !isTarget ? H.dependents(n.id).filter((d) => d.id !== dr.id).length : 0;
        const edit = dr.hopEdits[n.id];
        html += `<li class="ssh-hop ${isTarget ? 'is-target' : ''} ${edit ? 'is-pending' : ''}" data-hop="${n.id}">
          <span class="ssh-hop-dot"></span>
          <div class="ssh-hop-body"><b>${esc(n.name)}</b><small>${esc(n.user)}@${esc(n.address)}${n.port && n.port !== 22 ? ':' + n.port : ''}</small>
          <span class="ssh-hop-tags">${isTarget ? '<span class="hu-badge">目标</span>' : `<span class="hu-tag">第 ${i + 1} 跳</span>`}
          ${shared ? `<span class="hu-badge ssh-badge-warn" title="修改它会影响这些主机">共用 · 还有 ${shared} 台</span>` : ''}
          ${edit && describeEdit(n.id) !== '无变化' ? '<span class="hu-badge ssh-badge-warn">待提交修改</span>' : ''}</span></div>
          ${isTarget ? '' : `<button type="button" class="hu-btn is-icon is-ghost is-sm ssh-hop-menu" data-hop-act="menu" data-hid="${n.id}" data-direct="${i === nodes.length - 2 ? 1 : ''}" aria-haspopup="menu" aria-label="${esc(n.name)} 的操作">${icon('more', 15)}</button>`}
          ${dr.editing && dr.editing.hostId === n.id ? hopEditor(n, dr.editing.mode) : ''}
        </li>`;
      });
      if (!nodes.length) html += `<li class="ssh-hop is-target"><span class="ssh-hop-dot"></span><div class="ssh-hop-body"><b>${esc(dr.name || dr.address || '新主机')}</b><small>目标</small></div></li>`;
      html += '</ol>';
      if (pending.length) {
        html += `<div class="ssh-pending"><b>待提交的跳板修改</b><ul>${pending.map((id) => `<li>${esc(H.host(id).name)}：${describeEdit(id)}</li>`).join('')}</ul>
          <small>保存时统一提交；若涉及共用节点，会先列出受影响的主机。</small></div>`;
      }
      html += `<div class="ssh-test" id="ssh-test" aria-live="polite">${testView()}</div>`;
      side.innerHTML = html;
    }
    function describeEdit(id) {
      const e = dr.hopEdits[id]; const h = H.host(id); const out = [];
      if ('jump' in e && (e.jump || null) !== (h.jump || null)) out.push(`上级 ${h.jump ? H.host(h.jump).name : '无'} → ${e.jump ? H.host(e.jump).name : '无（直接由 Engine 连接）'}`);
      if (e.address && e.address !== h.address) out.push(`地址 ${h.address} → ${e.address}`);
      if (e.user && e.user !== h.user) out.push(`账号 ${h.user} → ${e.user}`);
      if (e.port && Number(e.port) !== h.port) out.push(`端口 ${h.port} → ${e.port}`);
      return out.join('；') || '无变化';
    }
    function hopEditor(n, mode) {
      const cur = { ...n, ...(dr.hopEdits[n.id] || {}) };
      if (mode === 'parent') {
        return `<div class="ssh-hopedit"><label for="he-parent">${esc(n.name)} 的上级</label>
          <select id="he-parent" class="hu-select" data-he="jump"><option value="">无（由 Engine 直接连接）</option>
          ${H.data.hosts.filter((h) => h.id !== n.id).map((h) => `<option value="${h.id}" ${cur.jump === h.id ? 'selected' : ''}>${esc(h.name)} · ${esc(h.address)}</option>`).join('')}</select>
          <div class="ssh-hopedit-actions"><button type="button" class="hu-btn is-sm" data-hop-act="close">完成</button></div></div>`;
      }
      return `<div class="ssh-hopedit"><div class="hu-field-row"><div class="hu-field"><label for="he-addr">地址</label><input id="he-addr" class="hu-input" data-he="address" value="${esc(cur.address)}" autocomplete="off"></div>
        <div class="hu-field ssh-port"><label for="he-port">端口</label><input id="he-port" class="hu-input" data-he="port" value="${esc(cur.port)}" autocomplete="off"></div></div>
        <div class="hu-field"><label for="he-user">账号</label><input id="he-user" class="hu-input" data-he="user" value="${esc(cur.user)}" autocomplete="off"></div>
        <div class="ssh-hopedit-actions"><button type="button" class="hu-btn is-sm" data-hop-act="close">完成</button></div></div>`;
    }
    function testView() {
      const t = dr.test;
      if (!t) return '<p class="ssh-hint">“测试”使用当前草稿尝试连通，不保存主机，也不会打开终端。修改认证或路由后结果会失效。</p>';
      return `<div class="ssh-test-box ${t.stale ? 'is-stale' : ''}"><b>${t.stale ? '测试结果已过期（草稿已修改）' : t.running ? '正在测试…' : t.ok ? '测试通过' : '测试未通过'}</b>
        <ul>${t.steps.map((s) => `<li class="is-${s.tone}">${icon(s.tone === 'ok' ? 'check' : s.tone === 'bad' ? 'x' : s.tone === 'run' ? 'refresh' : 'info', 14, s.tone === 'run' ? 'hu-spin' : '')}<span>${esc(s.text)}</span></li>`).join('')}</ul></div>`;
    }

    /* ---------- 校验与事件 ---------- */
    function validate() {
      const e = {};
      if (!dr.address.trim()) e.address = '请填写主机名或 IP';
      const p = Number(dr.port);
      if (!Number.isInteger(p) || p < 1 || p > 65535) e.port = '端口需在 1–65535 之间';
      if (!dr.user.trim()) e.user = '请填写用户名';
      if (dr.auth === 'password' && ['replace', 'once'].includes(dr.pw.mode) && !dr.pw.value) e.pw = dr.pw.mode === 'once' ? '请输入本次使用的口令' : '请输入口令，或改选“暂不设置”';
      dr.errors = e;
      return !Object.keys(e).length;
    }
    function invalidateTest() { if (dr.test && !dr.test.stale && !dr.test.running) { dr.test.stale = true; $('#ssh-test', side) && ($('#ssh-test', side).innerHTML = testView()); } }
    const focusAfter = (fn) => { const id = document.activeElement?.id; fn(); if (id) document.getElementById(id)?.focus(); };

    main.addEventListener('input', (ev) => {
      const t = ev.target; const f = t.dataset.f; if (!f) return;
      if (f === 'pwvalue') { dr.pw.value = t.value; dr.errors.pw = ''; $('#hf-pw-e', main)?.setAttribute('hidden', ''); }
      else dr[f] = t.value;
      if (['address', 'port', 'user'].includes(f)) { dr.errors[f] = ''; $(`#hf-${f === 'address' ? 'addr' : f}-e`, main)?.setAttribute('hidden', ''); }
      invalidateTest();
      if (['name', 'address', 'user', 'port'].includes(f)) renderSide();
    });
    main.addEventListener('change', (ev) => {
      const t = ev.target; const f = t.dataset.f;
      if (f === 'auth') { dr.auth = t.value; invalidateTest(); focusAfter(renderMain); }
      if (f === 'pwmode') { dr.pw.mode = t.value; dr.errors.pw = ''; invalidateTest(); focusAfter(renderMain); }
    });
    main.addEventListener('blur', (ev) => {
      const f = ev.target.dataset?.f; if (!['address', 'port', 'user'].includes(f)) return;
      const before = JSON.stringify(dr.errors); validate(); const keep = {}; keep[f] = dr.errors[f]; dr.errors = { ...JSON.parse(before), ...keep };
      const el = $(`#hf-${f === 'address' ? 'addr' : f}-e`, main); if (el) { el.textContent = dr.errors[f] || ''; el.hidden = !dr.errors[f]; ev.target.toggleAttribute('aria-invalid', !!dr.errors[f]); }
    }, true);
    main.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-pwtoggle]'); if (!b) return;
      const inp = $('#hf-pw', main); const show = inp.type === 'password'; inp.type = show ? 'text' : 'password';
      b.setAttribute('aria-pressed', String(show)); b.setAttribute('aria-label', show ? '隐藏口令' : '显示口令'); b.innerHTML = icon(show ? 'eyeOff' : 'eye');
    });

    side.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t.dataset.f === 'routemode') {
        if (t.value === 'direct') { dr.jump = null; dr.hopPick = false; dr.editing = null; }
        else { dr.hopPick = true; }
        invalidateTest(); focusAfter(renderSide);
      } else if (t.dataset.f === 'jump') {
        dr.jump = t.value || null; dr.hopPick = !dr.jump; invalidateTest(); focusAfter(renderSide);
      } else if (t.dataset.he === 'jump') {
        const id = dr.editing.hostId; dr.hopEdits[id] = { ...(dr.hopEdits[id] || {}), jump: t.value || null }; invalidateTest(); renderSide(); $('#he-parent', side)?.focus();
      }
    });
    side.addEventListener('input', (ev) => {
      const f = ev.target.dataset.he; if (!f || f === 'jump') return;
      const id = dr.editing.hostId; dr.hopEdits[id] = { ...(dr.hopEdits[id] || {}), [f]: ev.target.value }; invalidateTest();
      /* 不整体重绘，避免输入时丢焦点 */
      const pend = $('.ssh-pending', side); if (pend) pend.querySelector('ul').innerHTML = Object.keys(dr.hopEdits).map((x) => `<li>${esc(H.host(x).name)}：${esc(describeEdit(x))}</li>`).join('');
    });
    function hopAct(act, id, b) {
      if (act === 'menu') {
        const n = H.host(id);
        const items = [{ label: '编辑地址与账号…', onSelect: () => hopAct('edit', id) }, { label: '更换上级…', onSelect: () => hopAct('parent', id) }];
        if ((dr.hopEdits[id] && 'jump' in dr.hopEdits[id] ? dr.hopEdits[id].jump : n.jump)) items.push({ label: '移除上级', onSelect: () => hopAct('unparent', id) });
        if (b.dataset.direct) items.push({ sep: true }, { label: '不再经此跳板（改为直连）', danger: true, onSelect: () => hopAct('dropdirect', id) });
        U.menu(b, items); return;
      }
      const back = () => $(`[data-hop="${id}"] .ssh-hop-menu`, side)?.focus();
      if (act === 'edit' || act === 'parent') { dr.editing = { hostId: id, mode: act }; renderSide(); (document.getElementById(act === 'edit' ? 'he-addr' : 'he-parent'))?.focus(); }
      else if (act === 'close') { dr.editing = null; renderSide(); back(); }
      else if (act === 'unparent') { dr.hopEdits[id] = { ...(dr.hopEdits[id] || {}), jump: null }; invalidateTest(); renderSide(); back(); }
      else if (act === 'dropdirect') { dr.jump = null; dr.hopPick = false; dr.editing = null; invalidateTest(); renderSide(); $('[name="hf-route"]', side)?.focus(); }
    }
    side.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-hop-act]'); if (!b) return;
      hopAct(b.dataset.hopAct, b.dataset.hid || dr.editing?.hostId, b);
    });

    /* ---------- 测试（用草稿，不保存） ---------- */
    async function runTest(dlg) {
      if (!validate()) { renderMain(); (dr.errors.address ? $('#hf-addr', main) : dr.errors.port ? $('#hf-port', main) : dr.errors.user ? $('#hf-user', main) : $('#hf-pw', main))?.focus(); return; }
      const r = routeNow();
      dr.test = { running: true, steps: [], stale: false };
      const upd = () => { $('#ssh-test', side).innerHTML = testView(); };
      if (r.error) { dr.test = { ok: false, steps: [{ tone: 'bad', text: r.error.text }] }; upd(); return; }
      const nodes = r.chain; const tid = dr.id || '__draft';
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i]; const label = n.id === tid ? '目标 ' + n.name : '第 ' + (i + 1) + ' 跳 ' + n.name;
        dr.test.steps.push({ tone: 'run', text: `${label}：正在连接…` }); upd();
        await U.sleep(380);
        if (!document.body.contains(side)) return;
        const step = dr.test.steps[dr.test.steps.length - 1];
        const real = n.id === tid ? n : H.host(n.id);
        if ((real && real.status === 'offline') || (H.demo.scene === 'c-offline' && n.id === 'c')) { step.tone = 'bad'; step.text = `${label}：${n.address}:${n.port} 连接超时，链未能继续`; dr.test.ok = false; upd(); return; }
        if (n.id === tid && dr.auth === 'password' && dr.pw.mode === 'clear') { step.tone = 'bad'; step.text = `${label}：缺少口令，无法完成密码认证`; dr.test.ok = false; upd(); return; }
        if (real?.kbi && n.id !== tid) { step.tone = 'info'; step.text = `${label}：需要动态口令（OTP）。测试不会询问，已验证可达`; continue; }
        const known = H.data.knownHosts.some((k) => k.addr === `${n.address}:${n.port || 22}`);
        step.tone = 'ok';
        step.text = known || n.id === tid && dr.id === null ? `${label}：认证通过（${14 + i * 9} ms）` : `${label}：认证通过（${14 + i * 9} ms）；指纹未记录，连接时会请你确认`;
        upd();
      }
      dr.test.running = false; dr.test.ok = dr.test.steps.every((s) => s.tone !== 'bad');
      dr.test.steps.push({ tone: 'info', text: '未保存主机，未创建终端。' });
      upd();
    }

    /* ---------- 保存 ---------- */
    let dlgRef = null;
    function showFootNote(text, tone) { dlgRef?.note(text || '', tone === 'bad' ? 'danger' : tone || ''); }
    async function commit(dlg, thenConnect) {
      showFootNote('');
      if (!validate()) { renderMain(); const first = dr.errors.address ? '#hf-addr' : dr.errors.port ? '#hf-port' : dr.errors.user ? '#hf-user' : '#hf-pw'; $(first, main)?.focus(); showFootNote('有 ' + Object.keys(dr.errors).length + ' 项需要修正', 'bad'); return false; }
      const r = routeNow();
      if (r.error) { showFootNote('路由被拒绝：' + r.error.text, 'bad'); return false; }
      if (dr.auth === 'password' && dr.pw.mode === 'replace' && H.demo.storage === 'unavailable') {
        showStorageFailure(dlg); return false;
      }
      const edits = Object.keys(dr.hopEdits).filter((id) => describeEdit(id) !== '无变化');
      const widest = edits.map((id) => H.impact(id)).filter((i) => i.hosts.some((h) => h.id !== dr.id) || i.templates.length);
      if (widest.length) {
        const ok = await confirmImpact(edits, dr);
        if (!ok) return false;
      }
      /* 提交：核对 revision，一次写入 */
      if (H.demo.staleC && edits.includes('c')) {
        showFootNote('relay-c 已被他人改为 r6，本次整笔未写入。请刷新后重新核对影响。', 'bad');
        renderStaleBanner(dlg); return false;
      }
      applyAll(edits);
      const saved = persistHost();
      U.toast(`已保存 ${saved.name}（r${saved.rev}）${edits.length ? '，并更新 ' + edits.length + ' 个跳板节点' : ''}`);
      dlg.close('saved');
      H.ui.selectedHostId = saved.id; H.ui.view = H.activeSession() ? H.ui.view : 'host';
      if (H.ui.view !== 'settings') H.ui.view = 'host';
      H.render();
      if (thenConnect) H.connect(saved.id, { onceSecret: dr.pw.mode === 'once' ? dr.pw.value : null });
      return true;
    }
    function applyAll(edits) {
      edits.forEach((id) => { const h = H.host(id); const e = dr.hopEdits[id]; Object.assign(h, { ...e, port: e.port ? Number(e.port) : h.port }); h.rev++; });
    }
    function persistHost() {
      const secretFrom = () => dr.auth !== 'password' ? { key: 'key', agent: 'agent', cert: 'key' }[dr.auth] : ({ keep: existing?.secret, replace: 'saved', clear: 'missing', once: 'missing', none: 'missing' }[dr.pw.mode]);
      if (existing) {
        Object.assign(existing, { name: dr.name || dr.address, folder: dr.folder, address: dr.address, port: Number(dr.port), user: dr.user, auth: dr.auth, jump: dr.jump, secret: secretFrom(), note: dr.note });
        existing.rev++; return existing;
      }
      const h = { id: H.id('h'), name: dr.name || dr.address, folder: dr.folder, address: dr.address, port: Number(dr.port), user: dr.user, auth: dr.auth, secret: secretFrom(), jump: dr.jump, rev: 1, fp: 'SHA256:' + btoa(dr.address).replace(/=/g, '').padEnd(43, 'x').slice(0, 43), status: 'online', note: dr.note };
      H.data.hosts.push(h); return h;
    }
    function renderStaleBanner(dlg) {
      const old = $('.ssh-stale', side); if (old) old.remove();
      const b = node(`<div class="hu-banner hu-banner-danger ssh-banner ssh-stale" role="alert">${icon('alert')}<span><b>版本冲突：</b>relay-c 现在是 r6（你的草稿基于 r5）。<button type="button" class="hu-btn is-sm" data-refresh>刷新并重新核对</button></span></div>`);
      side.prepend(b);
      b.querySelector('[data-refresh]').addEventListener('click', () => {
        H.demo.staleC = false; H.host('c').rev = 6; b.remove(); showFootNote('已刷新到 relay-c r6，请再次点击保存。', 'ok'); renderSide();
      });
      b.querySelector('[data-refresh]').focus();
    }
    function showStorageFailure(dlg) {
      showFootNote('保存失败：受保护存储不可用，口令未写入。', 'bad');
      $('.ssh-storage-fail', main)?.remove();
      const b = node(`<div class="hu-banner hu-banner-danger ssh-banner ssh-storage-fail" role="alert">${icon('alert')}<span><b>口令没有保存。</b>系统的受保护存储当前不可用。你可以先把主机存为“暂不设置口令”，或仅在内存中临时连接（连接结束即释放，不留记录）。
        <span class="ssh-inline-actions"><button type="button" class="hu-btn is-sm" data-mem>仅内存临时连接</button><button type="button" class="hu-btn is-sm is-ghost" data-nosave>改为暂不设置</button></span></span></div>`);
      main.prepend(b);
      b.querySelector('[data-mem]').addEventListener('click', () => {
        const th = { id: H.id('tmp'), name: dr.name || dr.address, folder: '临时', address: dr.address, port: Number(dr.port), user: dr.user, auth: 'password', secret: 'once', jump: dr.jump, rev: 0, fp: H.host('d').fp, status: 'online', temp: true, note: '仅内存临时连接' };
        dlg.close('temp');
        H.startTemp(th, dr.pw.value);
      });
      b.querySelector('[data-nosave]').addEventListener('click', () => { dr.pw = { mode: hasSaved ? 'keep' : 'none', value: '' }; b.remove(); renderMain(); showFootNote(''); $('#hf-name', main)?.focus(); });
      b.querySelector('[data-mem]').focus();
    }
    function confirmImpact(edits, dr0) {
      return new Promise((resolve) => {
        const lines = edits.map((id) => ({ id, h: H.host(id), imp: H.impact(id) }));
        const body = node('<div class="ssh-impact"></div>');
        body.innerHTML = `<p>这些修改会写入共用的跳板节点，并改变经过它们的其他主机。提交前请确认范围；若期间有人修改了同一节点，整笔不会写入。</p>` +
          lines.map(({ h, imp }) => `<section><h4>${esc(h.name)}（r${h.rev} → r${h.rev + 1}）：${esc(describeEdit(h.id))}</h4>
          ${U.gtable({ label: esc(h.name) + ' 的影响范围', cols: '84px 130px 1fr', head: ['类型', '名称', '链（修改后）'], rows: [
            ...imp.hosts.map((d) => ({ cells: ['主机', esc(d.name), { cls: 'hu-mono is-wrap', html: esc(H.chainText(d.id, { [h.id]: dr0.hopEdits[h.id] })) }] })),
            ...imp.templates.map((t) => ({ cells: ['工作区模板', esc(t.name), '下次打开时使用新链'] })),
            ...imp.rules.map((r) => ({ cells: ['转发规则', esc(r.name), '需停止旧实例后重新启动'] }))] })}
          </section>`).join('') +
          '<p class="ssh-hint">已建立的连接保留自己的路由快照，只有之后的新连接使用新链。</p>';
        let decided = false;
        U.dialog({ title: '确认修改共用跳板', main: body, primary: { label: '提交全部修改', onSubmit: () => { decided = true; resolve(true); } }, onClose: () => { if (!decided) resolve(false); } });
      });
    }

    renderMain(); renderSide(); renderAdvanced();
    const dlg = U.dialog({
      title: existing ? `编辑主机 · ${existing.name}` : '新建主机', main, side, advanced, wide: true,
      primary: { label: '保存', onSubmit: (ev, d) => commit(d, false) },
      extra: [{ label: '测试', onClick: (d) => runTest(d), ghost: true, id: 'hf-test' }, { label: '保存并连接', onClick: async (d) => { const ok = await commit(d, true); if (ok === false) return; } }],
      fallbackFocus: () => U.restoreFocus('side-host-' + (dr.id || H.ui.selectedHostId)),
    });
    dlgRef = dlg;
    $('#hf-name', main)?.focus();
    return dlg;
  };

  /* ---------- 快速连接 ---------- */
  H.openQuickConnect = function () {
    const q = { target: '', user: '', auth: 'password', jump: '' };
    const main = node(`<div class="ssh-form-main">
      <div class="hu-field"><label for="qc-target">地址</label><input id="qc-target" class="hu-input" placeholder="user@host:port，例如 deploy@172.16.4.30" autocomplete="off" spellcheck="false"><p class="hu-field-error" id="qc-err" hidden></p></div>
      <div class="hu-field"><label for="qc-auth">认证方式</label><select id="qc-auth" class="hu-select"><option value="password">密码（连接时输入）</option><option value="agent">agent</option><option value="key">密钥 id_ed25519_ci</option></select>
        <p class="ssh-hint">选择密码但没有填写时，会在连接时请求输入；连接结束后口令和临时记录一并释放。</p></div>
      <div class="hu-field"><label for="qc-jump">经跳板（可选）</label><select id="qc-jump" class="hu-select"><option value="">直连</option>${H.data.hosts.map((h) => `<option value="${h.id}">${esc(h.name)} · ${esc(H.chainText(h.id))}</option>`).join('')}</select></div></div>`);
    const dlg = U.dialog({
      title: '快速连接', main,
      primary: {
        label: '连接', onSubmit: () => {
          const raw = $('#qc-target', main).value.trim(); const err = $('#qc-err', main);
          const m = raw.match(/^(?:([^@\s]+)@)?([^:\s]+)(?::(\d{1,5}))?$/);
          if (!m) { err.textContent = '请按 user@host[:port] 填写'; err.hidden = false; $('#qc-target', main).focus(); return false; }
          const user = m[1] || 'root'; const auth = $('#qc-auth', main).value; const jump = $('#qc-jump', main).value || null;
          const th = { id: H.id('tmp'), name: m[2], folder: '临时', address: m[2], port: Number(m[3] || 22), user, auth, secret: auth === 'password' ? 'missing' : auth, jump, rev: 0, fp: 'SHA256:' + btoa(m[2]).replace(/=/g, '').padEnd(43, 'x').slice(0, 43), status: 'online', temp: true, note: '快速连接创建的临时主机' };
          setTimeout(() => H.startTemp(th, null), 0);
        },
      },
      fallbackFocus: () => U.restoreFocus('side-quick'),
    });
    $('#qc-target', main).focus();
    return dlg;
  };
})();
