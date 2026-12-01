/* 添加机器（hc machine add 的全部写法）、首次准备 hc、演示面板与启动。 */
(function () {
  const HC = window.HC;
  const { esc, ic, $, $$ } = HC;
  const { h } = Kit;
  const S = () => HC.S;
  const R = () => HC.render();
  const A = HC.ACT;

  /* ================= 添加机器 ================= */
  function resolveHost(spec) {
    const t = spec.target;
    if (spec.via) {
      if (/prompt|ask|login/.test(spec.via)) return { outcome: "fail", why: "--via 命令提出了问题：它必须原样传递 stdin/stdout 且不交互。请先用该工具登录。", os: "" };
      if (/fail|bad/.test(spec.via)) return { outcome: "fail", why: "--via 命令以状态 255 退出，没有连上 hc。检查命令是否把字节原样传过去、是否申请了远端 PTY。", os: "" };
      return { outcome: "ok", os: "linux/x86_64", clis: ["codex"], user: "ops", alias: spec.name || "via" };
    }
    const byAlias = HC.SSH_HOSTS.find((x) => x.alias === t || (x.user + "@" + x.hostname) === t || x.hostname === t);
    if (byAlias) return byAlias;
    if (!/^(ssh:\/\/)?([\w.-]+@)?[\w.-]+(:\d{1,5})?$/.test(t)) return { outcome: "fail", why: `无法解析目标“${t}”。写法：Host 名、user@host、user@host:2222 或 ssh://user@host:2222。`, os: "" };
    const user = (t.match(/([\w.-]+)@/) || [])[1] || "ops";
    const hostname = t.replace(/^ssh:\/\//, "").replace(/^[\w.-]+@/, "").replace(/:\d+$/, "");
    if (/down|unreach/.test(t)) return { outcome: "fail", why: `ssh: connect to host ${hostname} port 22: Connection refused`, os: "", user, hostname };
    if (/pw/.test(t)) return { outcome: "password", os: "linux/x86_64", clis: ["claude"], user, hostname, alias: hostname };
    if (/new/.test(t)) return { outcome: "hostkey", os: "linux/x86_64", clis: ["codex"], user, hostname, alias: hostname };
    return { outcome: "ok", os: "linux/x86_64", clis: ["claude", "codex"], user, hostname, alias: hostname };
  }
  function deriveName(spec, host) {
    let n = spec.name || host.alias || String(spec.target).replace(/^ssh:\/\//, "").replace(/^[\w.-]+@/, "").replace(/:\d+$/, "");
    if (!spec.name && !/^\d+(\.\d+){3}$/.test(n)) n = n.split(".")[0];
    n = n.slice(0, 32);
    let out = n, i = 2;
    while (S().machines.some((m) => m.name === out) || /^t\d+$/.test(out)) out = n + "-" + i++;
    return out;
  }
  function addMachine(spec, host) {
    const name = deriveName(spec, host);
    const user = host.user || "ops";
    S().machines.push({ id: name, name, kind: spec.via ? "via" : "ssh", via: !!spec.via, temp: spec.temp, session: spec.session, target: spec.via || spec.target, state: "connected", os: host.os || "linux/x86_64", hc: "0.1.22", keep: host.alias === "gpu-farm" ? "cannot" : "ok", logoutUser: user, clis: host.clis || [], home: "/home/" + user, dirs: ["/home/" + user + "/work"], why: "" });
    S().folded[name] = false;
    R();
    Kit.toast(`已添加 ${name}（hc 0.1.22）`);
    return name;
  }
  const cmdArgs = (spec) => [spec.via ? `--via '${spec.via}'` : spec.target, spec.name ? `--name ${spec.name}` : "", spec.session ? `--session ${spec.session}` : "", spec.temp ? "--temp" : "", spec.install ? "--install" : ""].filter(Boolean).join(" ");

  HC.addMachineDialog = (trigger) => {
    const win = S().platform === "windows";
    const rowState = {}; // key -> {st:'adding'|'added'|'msg', text, tone, term}
    const hostsBox = h("div", { class: "hc-hostlist" });
    const typed = h("input", { class: "hu-input hu-mono", placeholder: "vps 或 user@host:2222", "aria-describedby": "hc-typed-hint" });
    const fTyped = Kit.field({ label: "或输入 ssh 能到达的写法", control: typed, hint: "vps · user@10.0.0.7 · user@10.0.0.7:2222 · ssh://user@10.0.0.7:2222" });
    const name = h("input", { class: "hu-input", placeholder: "留空则取主机名第一段" });
    const via = h("input", { class: "hu-input hu-mono", placeholder: win ? 'wsl.exe -d Ubuntu -e sh -c' : "ssh -i ~/.ssh/key -o ProxyJump=bastion user@host" });
    const fVia = Kit.field({ label: "--via 自定义连接命令", control: via, hint: win ? "Windows：程序加参数（CommandLineToArgvW 拆分，不经 shell），远端命令作为最后一个参数追加。带空格的路径用双引号。" : "Unix：一行 sh。远端命令作为最后一个参数追加。必须原样传递 stdin/stdout 且不提问。" });
    const session = h("input", { class: "hu-input", placeholder: "default" });
    const temp = Kit.switchBtn({ label: "短期机器（--temp）", checked: false });
    const inst = Kit.switchBtn({ label: "允许在目标机复制 hc（--install）", checked: false });
    const sw = (btn, txt) => h("label", { class: "hu-switch-row" }, btn, txt);

    const specFrom = (target, extra) => Object.assign({ target, name: name.value.trim(), via: via.value.trim(), session: session.value.trim(), temp: temp.getAttribute("aria-checked") === "true", install: inst.getAttribute("aria-checked") === "true" }, extra);
    const validate = (spec) => {
      fTyped.setError(""); fVia.setError("");
      if (!spec.target && !spec.via) { fTyped.setError("填写目标，或在高级选项里填 --via 命令"); return false; }
      if (spec.target && spec.via) { fVia.setError("目标与 --via 二选一"); return false; }
      if (spec.via && (spec.via.split('"').length - 1) % 2) { fVia.setError("引号没有配对"); return false; }
      if (spec.via && win && /[|&;<>]/.test(spec.via.replace(/"[^"]*"/g, ""))) { fVia.setError("Windows 上 --via 不经 shell，不能使用管道或重定向"); return false; }
      return true;
    };
    function openTerminal(key, spec, host, closeDlg) {
      dlgApi.noRestore = true;
      closeDlg();
      HC.openScriptTerminal({ kind: "add", spec: Object.assign({ cmdArgs: cmdArgs(spec) }, spec, { host, name: spec.name || host.alias }), onDone: (ok) => { if (ok) addMachine(spec, host); } });
    }
    let dlgApi;
    function attempt(key, spec) {
      if (!validate(spec)) return;
      rowState[key] = { st: "adding" }; paint();
      const host = resolveHost(spec);
      setTimeout(() => {
        if (host.outcome === "ok" || (host.outcome === "hc_missing" && spec.install)) { addMachine(spec, host); rowState[key] = { st: "added", text: host.outcome === "hc_missing" ? "已把 hc 0.1.22 复制到目标机并连接" : "" }; if (key === "typed") { typed.value = ""; } }
        else if (host.outcome === "fail") rowState[key] = { st: "msg", tone: "danger", text: host.why };
        else if (win && (host.outcome === "password" || host.outcome === "hostkey")) rowState[key] = { st: "msg", tone: "warning", text: "这一步需要口令或主机密钥确认，而 Windows 不共享交互式口令登录。请先配置 SSH 密钥或 ssh-agent，再回来添加。" };
        else rowState[key] = { st: "msg", tone: "warning", text: host.outcome === "hostkey" ? "首次连接：需要你在终端里确认主机密钥指纹。" : host.outcome === "password" ? "需要口令：口令、验证码和主机密钥确认只能由你在终端里回答。" : "目标机上没有 hc，或版本过旧。需要你确认是否复制 hc 过去。", term: { spec, host, key } };
        paint();
      }, 650);
    }
    function paint() {
      const free = HC.SSH_HOSTS.filter((x) => !S().machines.some((m) => m.target === x.alias || m.name === x.alias));
      hostsBox.replaceChildren(...(free.length ? free : []).map((x) => {
        const st = rowState[x.alias];
        const right = !st ? h("button", { type: "button", class: "hu-btn is-sm", onclick: () => attempt(x.alias, specFrom(x.alias)) }, "添加")
          : st.st === "adding" ? h("span", { class: "hu-muted" }, "连接中…") : st.st === "added" ? h("span", { style: { color: "var(--success-text)" } }, "已添加") : h("button", { type: "button", class: "hu-btn is-sm", onclick: () => attempt(x.alias, specFrom(x.alias)) }, "重试");
        return h("div", null, h("div", { class: "hc-host" }, Kit.icon("server", 15), h("span", { class: "hc-hname" }, x.alias), h("span", { class: "hc-hsub" }, `${x.user}@${x.hostname}`), right), st && st.st === "msg" ? msgBlock(x.alias, st) : st && st.text ? h("div", { class: "hc-addres" }, st.text) : null);
      }), ...(free.length ? [] : [h("div", { class: "hc-host" }, h("span", { class: "hc-hsub" }, "~/.ssh/config 里的 Host 都已添加"))]));
      const ts = rowState.typed;
      const old = fTyped.querySelector(".hc-addres"); old && old.remove();
      if (ts && ts.st === "msg") fTyped.appendChild(msgBlock("typed", ts));
      else if (ts && ts.st === "adding") fTyped.appendChild(h("div", { class: "hc-addres" }, "连接中…"));
    }
    function msgBlock(key, st) {
      const cmd = st.term ? `hc machine add ${cmdArgs(st.term.spec)}` : "";
      return h("div", { class: "hc-addres", "data-tone": st.tone, role: "status" }, h("div", null, st.text),
        st.term ? h("div", { class: "hc-cmdline" }, h("code", null, cmd), h("button", { type: "button", class: "hu-btn is-sm", onclick: (e) => { try { navigator.clipboard && navigator.clipboard.writeText(cmd); } catch (x) { /* 剪贴板不可用 */ } e.target.textContent = "已复制"; } }, "复制")) : null,
        st.term && !win ? h("div", null, h("button", { type: "button", class: "hu-btn is-sm is-primary", onclick: () => openTerminal(key, st.term.spec, st.term.host, () => dlgApi.close()) }, "在终端中完成")) : null);
    }
    typed.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); attempt("typed", specFrom(typed.value.trim())); } });
    typed.addEventListener("input", () => { delete rowState.typed; paint(); });

    const intro = h("p", { class: "hc-note", style: { margin: 0 } }, "一台 VPS、Mac mini 或家里的机器：homecli 通过 ssh 连接它，笔记本休眠时那边的 Agent 继续运行。这里的机器只属于 homecli，与 SSH 插件的主机目录无关。");
    const winNote = win ? h("div", { class: "hu-alert", "data-tone": "warning", role: "note" }, Kit.icon("lock", 15), h("div", { class: "hu-grow" }, "Windows 只支持 SSH 密钥或 ssh-agent，不支持交互式口令登录。")) : null;
    paint();
    dlgApi = HC.dlg({
      title: "添加机器", wide: true,
      main: [intro, winNote, h("div", { class: "hu-field" }, h("label", { class: "hu-label" }, "来自 ~/.ssh/config"), hostsBox), fTyped],
      advanced: [Kit.field({ label: "名称（--name）", control: name }), Kit.field({ label: "会话（--session）", control: session, hint: "连到同一主机上另一个独立的 core 会话" }), fVia, h("div", { class: "hu-field" }, sw(temp, "短期机器（--temp）"), sw(inst, "允许在目标机复制 hc（--install，不再询问）"))],
      advancedLabel: "高级：--via、--session、--temp", advancedTwoCol: false,
      primary: { label: "添加", onSubmit: (api) => { const spec = specFrom(typed.value.trim()); if (!validate(spec)) return false; attempt("typed", spec); return false; } },
      foot: win ? "Windows：密钥 / agent" : "",
    }, trigger);
  };

  /* ================= 首次准备 hc ================= */
  let timer;
  function stopTimer() { clearInterval(timer); timer = null; }
  A["gate-install"] = () => {
    const s = S(), hc = s.hc;
    stopTimer();
    hc.state = "installing"; hc.step = 0; hc.pct = 0; hc.log = ["$ 检查 PATH、~/.local/bin、/opt/homebrew/bin …"];
    R();
    const fail = (kind, line) => { stopTimer(); hc.state = "failed"; hc.fail = kind; hc.log.push(line); s.install.next = "ok"; R(); };
    timer = setInterval(() => {
      hc.pct += 5;
      const step = Math.min(3, Math.floor(hc.pct / 25));
      if (step !== hc.step) { hc.step = step; hc.log.push(["", "$ curl -fsSL https://hc.example/install.sh", "$ install -m755 hc ~/.local/bin/hc", "$ hc --version → 0.1.22 (generation 1)"][step]); }
      const n = s.install.next;
      if (n === "lock" && hc.pct >= 5) return fail("lock", "lock: ~/.local/state/hc/install.lock 被 PID 4121 持有（3 分钟前）");
      if (n === "managed" && hc.pct >= 5) return fail("managed", "found /opt/homebrew/bin/hc 0.1.9（Homebrew 管理，版本过旧）：不覆盖包管理器的安装");
      if (n === "net" && hc.pct >= 30) return fail("net", "curl: (6) Could not resolve host: hc.example");
      if (n === "perm" && hc.pct >= 55) return fail("perm", "install: cannot create regular file '~/.local/bin/hc': Permission denied");
      if (hc.pct >= 100) {
        stopTimer(); hc.state = "ready"; hc.installed = true; hc.version = hc.daemon = "0.1.22"; s.phase = "ready";
        const intent = s.install.intent; s.install.intent = null;
        R();
        Kit.toast("hc 0.1.22 已安装" + (intent ? "，继续刚才的操作" : ""));
        if (intent && intent.type === "new-space") HC.newSpaceDialog(intent.machine, { folder: intent.folder });
        return;
      }
      R();
    }, 120);
  };
  A["gate-cancel"] = () => { stopTimer(); const hc = S().hc; hc.state = "cancelled"; hc.log.push("已取消：保留已下载的文件"); R(); };

  /* ================= 演示面板 ================= */
  const JOURNEYS = [
    ["首次进入", "hc 未安装 → 准备中（可取消）→ 失败重试 → 就绪并接续原意图。", () => { scene("first"); }],
    ["添加机器", "从 ~/.ssh/config 选 staging（首次指纹）、gpu-farm（口令）、legacy（需复制 hc）；高级里试 --via。", () => { scene("multi"); HC.addMachineDialog(); }],
    ["新建 Space 与分栏", "选 ubuntu26 新建 Space；拖 pane 标题栏到另一个 pane 的边缘，Esc 取消。", () => { scene("multi"); HC.newSpaceDialog("ubuntu26", {}); }],
    ["Agents 区", "树形子项、需处理、Peek 临时预览、keep / park、settle。", () => { scene("multi"); S().peek = "t5"; R(); }],
    ["Files 与 Changes", "box 上的 Space：目标机文件树、提交前文件范围、删除 worktree 前的内容。", () => { scene("multi"); S().active = "s6"; S().panel = "changes"; R(); }],
    ["关闭确认", "关闭 Space「huhu」：列出受影响终端，取消后焦点回到触发处。", () => { scene("multi"); HC.closeSpace(HC.space("s1")); }],
    ["同名目录与 t3", "ubuntu26 与 box 都有 /srv/app 和 t3，地址显示为 ubuntu26/t3、box/t3。", () => { scene("multi"); S().active = "s4"; R(); }],
  ];
  function scene(name) {
    const keep = { platform: S().platform };
    HC.S = HC.makeState();
    Object.assign(S(), keep);
    const s = S();
    if (name === "first" || name === "first-intent") { s.phase = "gate"; s.hc = Object.assign(s.hc, { state: "missing", installed: false }); s.install.intent = { type: "new-space", machine: "local", folder: "/home/wta/projects/huhu", label: "新建 Space（本机 · /home/wta/projects/huhu）" }; }
    if (name === "offline") { s.net = "offline"; s.machines.forEach((m) => { if (m.kind !== "local") { m.state = "offline"; m.why = "本机处于离线状态；已安装的 hc 直接可用，联网后自动重连"; } }); }
    if (name === "upstream") { s.machines = s.machines.filter((m) => m.id === "local" || m.id === "ubuntu26"); s.machines.forEach((m) => (m.keep = "ok")); s.spaces = []; s.terms = {}; s.active = null; }
    if (name === "empty") { s.spaces = []; s.terms = {}; s.active = null; }
    $$("#hc-demo .hc-j").forEach((b) => b.removeAttribute("aria-current"));
    R();
  }
  HC.scene = scene;

  function buildDemo() {
    const d = $("#hc-demo");
    d.innerHTML = `<div class="hc-demo-head"><span class="hc-grow">演示 · 非产品界面</span><button class="hu-btn is-sm" id="demo-toggle" aria-expanded="false" aria-controls="demo-body">展开</button></div>
    <div class="hc-demo-body" id="demo-body">
      <div class="hc-demo-row"><button class="hu-btn is-sm" data-d="reset">重置当前场景</button><button class="hu-btn is-sm" data-d="s-multi">正常（多机器）</button><button class="hu-btn is-sm" data-d="s-first">首次进入</button><button class="hu-btn is-sm" data-d="s-offline">已装 · 离线</button><button class="hu-btn is-sm" data-d="s-empty">没有 Space</button><button class="hu-btn is-sm" data-d="s-upstream">与上游同态（2 台机器）</button></div>
      <label>下一次安装结果（一次性）<select class="hu-select is-sm" data-d="next"><option value="ok">成功</option><option value="net">断网失败</option><option value="perm">权限不足</option><option value="lock">被另一进程占用</option><option value="managed">管理器所有（过旧）</option></select></label>
      <label>平台<select class="hu-select is-sm" data-d="platform"><option value="linux">Linux</option><option value="macos">macOS</option><option value="windows">Windows</option></select></label>
      <div class="hc-demo-row"><label>主题<select class="hu-select is-sm" data-d="theme"><option>claude</option><option>apple</option><option>notion</option><option>vercel</option></select></label><label>明暗<select class="hu-select is-sm" data-d="mode"><option value="light">浅色</option><option value="dark">深色</option></select></label></div>
      <div class="hc-demo-row"><button class="hu-btn is-sm" data-d="w800">窄窗 800×600</button><button class="hu-btn is-sm" data-d="w1280">1280×800</button><button class="hu-btn is-sm" data-d="wfull">铺满</button></div>
      <div class="hc-demo-row"><button class="hu-btn is-sm" data-d="need">让 codex 请求处理</button><button class="hu-btn is-sm" data-d="commitfail">下次提交失败</button><button class="hu-btn is-sm" data-d="updatefail">下次更新失败</button></div>
      <ol aria-label="走查步骤">${JOURNEYS.map((j, i) => `<li class="hc-j"><b>${i + 1}. ${j[0]}</b><p>${j[1]}</p><button class="hu-btn is-sm" data-d="j${i}">跳到此处</button></li>`).join("")}</ol>
    </div>`;
    d.addEventListener("click", (e) => {
      const b = e.target.closest("[data-d]");
      if (!b) { if (e.target.id === "demo-toggle") toggle(); return; }
      const k = b.dataset.d;
      if (k === "reset") scene(S().phase === "gate" ? "first" : "multi");
      else if (k.startsWith("s-")) scene(k.slice(2));
      else if (k === "w800") size("800px", "600px"); else if (k === "w1280") size("1280px", "800px"); else if (k === "wfull") size("", "");
      else if (k === "need") { const t = HC.term("t3"); if (t) { t.status = "blocked"; t.lines.push({ t: "? 需要你确认是否继续合并", c: "warn" }); const loc = HC.locateTerm("t3"); if (loc && loc.tb.settled) { loc.tb.settled = false; Kit.toast("已收起的 Tab 因 Agent 需要处理而回来了"); } R(); } }
      else if (k === "commitfail") { S().commitFail = true; Kit.toast("下一次提交会失败（钩子错误）"); }
      else if (k === "updatefail") { S().demo.updateFail = true; Kit.toast("下一次更新会失败"); }
      else if (/^j\d$/.test(k)) { const i = +k.slice(1); JOURNEYS[i][2](); $$("#hc-demo .hc-j").forEach((x, n) => (n === i ? x.setAttribute("aria-current", "step") : x.removeAttribute("aria-current"))); }
    });
    d.addEventListener("change", (e) => {
      const k = e.target.dataset.d, v = e.target.value;
      if (k === "next") S().install.next = v;
      else if (k === "platform") { S().platform = v; Kit.toast("平台：" + { linux: "Linux", macos: "macOS", windows: "Windows（只支持密钥 / agent）" }[v]); }
      else if (k === "theme") document.documentElement.dataset.theme = v;
      else if (k === "mode") document.documentElement.dataset.mode = v;
    });
    function toggle() { const o = d.dataset.open !== "false"; d.dataset.open = String(!o); $("#demo-toggle").textContent = o ? "展开" : "收起"; $("#demo-toggle").setAttribute("aria-expanded", String(!o)); }
    function size(w, hh) { const st = $(".hc-stage"); st.style.inset = w ? "auto" : "0"; st.style.width = w; st.style.height = hh; st.style.outline = w ? "1px solid var(--line-strong)" : ""; }
  }
  HC.renderDemo = () => {};

  /* ================= 启动 ================= */
  HC.S = HC.makeState();
  buildDemo();
  R();
})();
