/* 启动、事件委托、演示面板。演示面板与业务界面分开，只在原型里存在。 */
(function () {
  const { esc, icon, $, $$ } = U;

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const fn = H.acts[b.dataset.act]; if (fn) { fn(b, e); }
  });

  /* ---------- 演示面板 ---------- */
  const STEPS = [
    ['导航', '侧栏只有主机目录：搜索、最近、分组。每个功能一个入口；设置与命令在底部。未连接时没有会话页签。', '回到主机目录', () => { closeAll(); H.ui.view = 'host'; H.ui.selectedHostId = 'd'; H.ui.query = ''; H.render(); $('[data-search]').focus(); }],
    ['新建主机并测试', '密码在主路径；试“测试”（不保存）、改地址后结果失效，再选“经跳板”。', '打开新建主机', () => { closeAll(); H.openHostEditor(null); }],
    ['连接 D：B 首次指纹 + C 动态口令', 'B 弹出指纹确认；C 要 OTP（演示口令 123456）。中途可点“取消连接”。', '连接 db-d-prod-04', () => run('normal', 'd')],
    ['B 指纹变化（阻断）', '给出原/新指纹，不自动更新，不自动直连。', '以此场景连接', () => run('b-changed', 'd')],
    ['C 离线', '准确报出哪一跳失败，保留日志，可重试。', '以此场景连接', () => run('c-offline', 'd')],
    ['D 密码被拒绝', '编辑主机，选“替换为新口令”后保存，再重试。', '以此场景连接', () => run('d-authfail', 'd')],
    ['会话工作区（快速）', 'B 已信任、C 不要 OTP。试分栏、交换、最大化、关闭一个 pane、拖动面板宽度。', '快速连接 D', () => run('all-trusted', 'd', true)],
    ['文件冲突与传输', '上传 3 个文件，其中 2 个与远端同名；再下载 pg_dump（中途失败，可重试续传）。', '模拟冲突上传', () => simUpload()],
    ['隧道端口冲突', '新增一条固定 8080 的规则，启动后看冲突提示与“改用自动分配”。', '加入 8080 规则', () => addConflictRule()],
    ['共用跳板 C 的影响', '打开 D 的编辑，在“C”上点“更换上级”改为“无”，再保存，查看受影响列表。', '打开 D 的编辑', () => { closeAll(); H.applyScene('all-trusted'); H.openHostEditor('d'); }],
    ['授权', '两类授权分开显示，可授予、撤销（带撤销提示）。', '打开授权设置', () => { closeAll(); H.openSettings('grants'); }],
  ];
  function closeAll() { $$('dialog[open]').forEach((d) => d.close()); }
  function run(scene, id, fast) { closeAll(); H.applyScene(scene); $('#demo-scene').value = scene; const s = H.hostSession(id); if (s) H.closeSession(s, true); H.demo.fast = !!fast; H.connect(id); }
  async function simUpload() {
    let s = H.activeSession(); if (!s || s.kind || s.status !== 'ready') { U.toast('先连接一台主机（步骤 7 的按钮会自动连接）'); run('all-trusted', 'd', true); await U.sleep(1500); s = H.activeSession(); }
    if (s.status !== 'ready') return;
    s.cwd = '/home/dbadmin'; s.panelTab = 'files'; s.filesOpen = true; H.render();
    H.startUploads(s, [{ name: 'README.md', size: 1450 }, { name: 'deploy.sh', size: 1105 }, { name: '巡检报告-2026年11月.pdf', size: 38 * 1048576 }]);
  }
  function addConflictRule() {
    const s = H.hostSession('d');
    if (!s || s.status !== 'ready') { U.toast('先连接 db-d-prod-04'); return; }
    if (!H.data.rules.some((r) => r.id === 'r8080')) H.data.rules.push({ id: 'r8080', hostId: 'd', name: 'Web 预览（固定 8080）', mode: 'local', bind: '127.0.0.1', port: 8080, targetHost: '127.0.0.1', targetPort: 80, auto: false });
    H.ui.activeSessionId = s.id; H.ui.view = 'session'; s.panelTab = 'tunnels'; s.filesOpen = true; H.render();
  }

  function buildDemo() {
    const d = $('#demo');
    d.innerHTML = `<summary><span>演示</span></summary><div class="demo-body">
      <div class="demo-row"><button type="button" class="hu-btn is-sm" id="demo-reset">重置全部</button>
        <label>主题 <select class="hu-select is-sm" id="demo-theme"><option>claude</option><option>apple</option><option>notion</option><option>vercel</option></select></label>
        <label>明暗 <select class="hu-select is-sm" id="demo-mode"><option value="light">浅色</option><option value="dark">深色</option></select></label></div>
      <div class="demo-row"><label>连接场景 <select class="hu-select is-sm" id="demo-scene"><option value="normal">正常（B 首次信任，C 要 OTP）</option><option value="all-trusted">全部已信任，无 OTP</option><option value="b-changed">B 指纹变化</option><option value="c-offline">C 离线</option><option value="d-authfail">D 密码被拒</option></select></label>
        <label>受保护存储 <select class="hu-select is-sm" id="demo-storage"><option value="ok">可用</option><option value="unavailable">不可用</option></select></label></div>
      <div class="demo-row demo-sw"><span class="hu-switch-row" id="sw-remote"></span><span class="hu-switch-row" id="sw-stale"></span></div>
      <div class="demo-row"><button type="button" class="hu-btn is-sm" id="demo-drop">模拟断线</button><button type="button" class="hu-btn is-sm" id="demo-w800">窄屏 800×600 预览</button></div>
      <ol class="demo-steps">${STEPS.map((s, i) => `<li><b>${s[0]}</b><p>${esc(s[1])}</p><button type="button" class="hu-btn is-sm" data-step="${i}">${esc(s[2])}</button></li>`).join('')}</ol></div>`;
    $('#sw-remote').append(Kit.switchBtn({ label: '下次保存文本时远端已被改', checked: H.demo.remoteChanged, onToggle: (n, b) => { H.demo.remoteChanged = n; b.setAttribute('aria-checked', String(n)); } }), '下次保存文本时，远端已被他人修改');
    $('#sw-stale').append(Kit.switchBtn({ label: 'C 的 revision 已被他人改', checked: H.demo.staleC, onToggle: (n, b) => { H.demo.staleC = n; b.setAttribute('aria-checked', String(n)); } }), '提交时 relay-c 的 revision 已变（冲突）');
    $('#demo-reset').addEventListener('click', () => { closeAll(); H.reset(); H.applyScene('normal'); H.render(); buildDemo(); $('#demo').open = true; U.toast('已重置'); });
    $('#demo-theme').addEventListener('change', (e) => { document.documentElement.dataset.theme = e.target.value; });
    $('#demo-mode').addEventListener('change', (e) => { document.documentElement.dataset.mode = e.target.value; });
    $('#demo-scene').addEventListener('change', (e) => { H.applyScene(e.target.value); H.render(); });
    $('#demo-storage').addEventListener('change', (e) => { H.demo.storage = e.target.value; });
    $('#demo-drop').addEventListener('click', () => { const s = H.activeSession(); if (s && !s.kind) H.simulateDrop(s); else U.toast('先打开一个已连接的页签'); });
    $('#demo-w800').addEventListener('click', () => { document.body.classList.toggle('is-narrow-preview'); });
    $$('[data-step]', d).forEach((b) => b.addEventListener('click', () => STEPS[b.dataset.step][3]()));
    H.syncDemo = () => { $('#sw-remote .hu-switch').setAttribute('aria-checked', String(H.demo.remoteChanged)); };
  }

  H.applyScene('normal');
  H.render();
  buildDemo();
  window.addEventListener('beforeunload', () => {});
})();
