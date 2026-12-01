/* 虚构数据：机器、Space、终端、文件树、变更与会话历史。全部是内存模拟，不连接任何真实服务。 */
(function () {
  const HC = (window.HC = window.HC || {});

  /* 程序表：对应 herdr-app 的 program table（图标换成色块字母，不引入品牌素材）。 */
  HC.PROGRAMS = {
    shell: { name: "Shell", glyph: "$", agent: false },
    claude: { name: "Claude Code", glyph: "C", agent: true, run: ["claude"], tone: "var(--tag-1-bg)", fg: "var(--tag-1-text)" },
    codex: { name: "Codex", glyph: "X", agent: true, run: ["codex"], tone: "var(--tag-5-bg)", fg: "var(--tag-5-text)" },
    pi: { name: "Pi", glyph: "π", agent: true, run: ["pi"], tone: "var(--tag-4-bg)", fg: "var(--tag-4-text)" },
    gemini: { name: "Gemini CLI", glyph: "G", agent: true, run: ["gemini"], tone: "var(--tag-7-bg)", fg: "var(--tag-7-text)" },
  };

  /* ~/.ssh/config 里的 Host：添加机器对话框列出它们。outcome 决定添加时发生什么（见 flows.js）。 */
  HC.SSH_HOSTS = [
    { alias: "vps", user: "wta", hostname: "203.0.113.20", outcome: "ok", os: "linux/x86_64", clis: ["claude", "codex"] },
    { alias: "staging", user: "ops", hostname: "10.2.0.5", outcome: "hostkey", os: "linux/x86_64", clis: ["codex"] },
    { alias: "gpu-farm", user: "train", hostname: "10.2.8.14", outcome: "password", os: "linux/x86_64", clis: ["claude", "pi"] },
    { alias: "legacy", user: "root", hostname: "10.2.9.2", outcome: "hc_missing", os: "linux/armv7", clis: [] },
    { alias: "nas-down", user: "admin", hostname: "nas.lan", outcome: "fail", why: "ssh: connect to host nas.lan port 22: Connection refused", os: "linux/x86_64", clis: [] },
    { alias: "mac-mini", user: "wta", hostname: "mac-mini.local", outcome: "ok", os: "macos/arm64", clis: ["claude", "codex"] },
  ];

  /* 用于“同名目录与 t3 同时存在”的两台机器都有 /srv/app。 */
  function machines() {
    return [
      { id: "local", name: "本机", kind: "local", target: "", state: "connected", os: "linux/x86_64", hc: "0.1.22", keep: "ok", clis: ["claude", "codex", "pi"], home: "/home/wta", dirs: ["/home/wta/projects/huhu", "/home/wta/notes", "/home/wta/projects/huhu-site"] },
      { id: "ubuntu26", name: "ubuntu26", kind: "ssh", target: "ubuntu26", state: "connected", os: "linux/x86_64", hc: "0.1.22", keep: "ok", clis: ["claude", "codex"], home: "/home/ops", dirs: ["/srv/app", "/home/ops/deploy", "/var/log/app"] },
      { id: "box", name: "box", kind: "ssh", target: "ops@10.0.7.21:2222", state: "connected", os: "linux/arm64", hc: "0.1.22", keep: "cannot", logoutUser: "ops", clis: ["codex", "pi"], home: "/home/ops", dirs: ["/srv/app", "/home/ops/monitor"] },
      { id: "lab-nas", name: "lab-nas", kind: "ssh", target: "lab-nas", state: "needs_login", why: "ssh: Permission denied (publickey,password)", os: "linux/x86_64", hc: "0.1.22", keep: "unknown", clis: [], home: "/home/admin", dirs: ["/volume1/code"] },
      { id: "build-01", name: "build-01", kind: "ssh", target: "ci@build-01.corp", state: "needs_update", why: "对端 hc 0.1.9 缺少 file.read，需要更新", os: "linux/x86_64", hc: "0.1.9", keep: "ok", clis: [], home: "/home/ci", dirs: ["/opt/build"] },
      { id: "edge-pi", name: "edge-pi", kind: "via", target: "ssh -o ProxyJump=bastion pi@10.9.0.4", via: true, state: "offline", why: "连接超时（已重试 3 次，下次 5 分钟后）", os: "linux/armv7", hc: "0.1.22", keep: "unknown", clis: [], home: "/home/pi", dirs: ["/home/pi/sensors"], retries: 0 },
    ];
  }

  const L = (t, c) => ({ t, c });
  const sh = (cwd, cmd) => [L(cwd + " $ " + cmd, "cmd")];

  function term(addr, machine, program, name, cwd, status, extra) {
    return Object.assign({ addr, machine, program, name, cwd, status, parent: null, owner: "me", pinned: false, since: Date.now() - 600000, lines: [], buf: "", pane: null }, extra || {});
  }

  /* 每个 Space 的文件树（按“目标机 + 目录”区分，同名目录的内容也不同）。 */
  HC.FILES = {
    "local:/home/wta/projects/huhu": tree([
      ["d", "apps", [["d", "desktop", [["f", "package.json", 2310], ["f", "electron-builder.yml", 4120]]], ["d", "engine", [["f", "boot.ts", 18202]]]]],
      ["d", "plugins", [["d", "agent-cli", [["f", "huhu-plugin.json", 1802], ["d", "src", [["f", "WorkspaceCanvas.tsx", 22831], ["f", "workspace-files.ts", 6210]]]]]]],
      ["d", "docs", [["f", "README.md", 3101]]],
      ["f", "AGENTS.md", 9020], ["f", "package.json", 4501], ["f", "logo.png", 48211, "bin"], ["f", "build.log", 18874221, "big"],
    ]),
    "local:/home/wta/notes": tree([["f", "todo.md", 802], ["f", "ideas.md", 2230], ["d", "daily", [["f", "2026-11-29.md", 1200], ["f", "2026-11-30.md", 640]]]]),
    "ubuntu26:/srv/app": tree([["d", "src", [["f", "server.ts", 5120], ["f", "routes.ts", 3320]]], ["d", "config", [["f", "prod.toml", 1020]]], ["f", "package.json", 2100], ["f", "app.log", 24402113, "big"]]),
    "box:/srv/app": tree([["d", "app", [["f", "main.py", 4020], ["f", "worker.py", 2820]]], ["d", "systemd", [["f", "app.service", 410]]], ["f", "requirements.txt", 280], ["f", "snapshot.tar.gz", 91003211, "bin"]]),
    "ubuntu26:/home/ops/deploy": tree([["f", "deploy.sh", 1204], ["f", "inventory.ini", 380]]),
  };
  function tree(items) {
    const walk = (list) => list.map((n) => (n[0] === "d" ? { dir: true, name: n[1], children: walk(n[2]) } : { dir: false, name: n[1], size: n[2], kind: n[3] || "text" }));
    return walk(items);
  }
  HC.fileText = (machine, path) => {
    const head = `// ${machine === "local" ? "本机" : machine}:${path}\n`;
    const body = [];
    for (let i = 1; i <= 40; i++) body.push(`${String(i).padStart(3, " ")}  const value${i} = resolve(${JSON.stringify(path.split("/").pop())}, ${i});`);
    return head + body.join("\n");
  };

  /* 每个 Space 的未提交变更（Changes 栏） */
  HC.CHANGES = () => ({
    s1: [
      { path: "plugins/agent-cli/src/WorkspaceCanvas.tsx", st: "M", add: 142, del: 88, diff: ["@@ -41,7 +41,12 @@ export function WorkspaceCanvas() {", " const [tabs, setTabs] = useState(initialTabs);", "-const grid = <FixedGrid cells={4} />;", "+const layout = useLayoutTree(tabs.active);", "+const grid = <RecursiveLayout node={layout.root} />;", " return (", "   <div className=\"agent-canvas\">"] },
      { path: "plugins/agent-cli/src/ui/SpacesSidebar.tsx", st: "A", add: 96, del: 0, diff: ["@@ -0,0 +1,6 @@", "+export function SpacesSidebar() {", "+  const groups = groupByMachine(spaces);", "+  return <aside className=\"homecli-sidebar\">…</aside>;", "+}"] },
      { path: "plugins/agent-cli/src/ui/history-drawer.css", st: "D", add: 0, del: 54, diff: ["@@ -1,5 +0,0 @@", "-.agent-history { position: sticky; }", "-.agent-history-empty { padding: 24px; }"] },
      { path: "docs/homecli.md", st: "M", add: 12, del: 3, diff: ["@@ -10,3 +10,12 @@", "-远程使用 SSH 插件的主机。", "+远程机器就是 HC machine，与 SSH 插件分开。"] },
    ],
    s2: [{ path: "plugins/agent-cli/src/engine/machines.ts", st: "M", add: 31, del: 4, diff: ["@@ -88,4 +88,9 @@", "+export async function listMachines() {", "+  return hc(['machine', 'ls', '--json']);", "+}"] }],
    s3: [],
    s4: [{ path: "src/routes.ts", st: "M", add: 9, del: 2, diff: ["@@ -20,2 +20,9 @@", "-app.get('/health', ok);", "+app.get('/healthz', health);", "+app.get('/readyz', ready);"] }],
    s5: [],
    s6: [{ path: "app/worker.py", st: "M", add: 18, del: 6, diff: ["@@ -7,3 +7,15 @@", "-def run(): pass", "+def run(queue):", "+    for job in queue:", "+        handle(job)"] }, { path: "systemd/app.service", st: "U", add: 3, del: 0, diff: ["@@ -1,0 +1,3 @@", "+[Service]", "+Restart=always"] }],
  });
  HC.UNPUSHED = { s2: ["a91c3de 重命名 machine.list 适配层", "52b07f1 补 machine rm 的确认文案"] };

  /* 会话历史：不同机器可以有同一个原生会话 ID，正文不同。 */
  HC.HISTORY = [
    { id: "019a-7c31", provider: "codex", machine: "local", cwd: "/home/wta/projects/huhu", title: "重构 homecli 工作台布局", at: "今天 09:12", state: "exact", tail: ["> 先对照 herdr-app 的 spaces mod", "• 读取 defaults/mods/spaces/main.js", "• 梳理机器分组、New space there 与状态点", "完成：侧栏结构表已写入 spec §4"] },
    { id: "019a-7c31", provider: "codex", machine: "box", cwd: "/srv/app", title: "排查 worker 内存增长", at: "昨天 18:40", state: "exact", tail: ["> 为什么 worker.py 每小时涨 40MB", "• 用 tracemalloc 抽样", "• 定位到 handle() 缓存未清理", "完成：已提交 1 处修复，待 push"] },
    { id: "c-5e20", provider: "claude", machine: "ubuntu26", cwd: "/srv/app", title: "把 /healthz 拆成 health 与 ready", at: "昨天 11:05", state: "partial", tail: ["（来源被截断：只读到最后 64 KB）", "assistant: 已拆分两个路由并补测试"] },
    { id: "p-0042", provider: "pi", machine: "local", cwd: "/home/wta/notes", title: "整理周报", at: "11-27 20:10", state: "exact", tail: ["> 汇总本周完成项", "已写入 daily/2026-11-27.md"] },
    { id: "c-9a11", provider: "claude", machine: "local", cwd: "/home/wta/projects/huhu", title: "合并 #18 知识库里程碑", at: "11-26 14:22", state: "missing", tail: [] },
  ];

  /* 初始状态 */
  HC.makeState = function () {
    const S = {
      platform: "linux",
      phase: "ready", // ready | gate
      hc: { state: "ready", installed: true, source: "~/.local/bin/hc", version: "0.1.22", daemon: "0.1.22", gen: 1, manager: null, step: 0, pct: 0, log: [] },
      install: { next: "ok", intent: null },
      net: "online",
      machines: machines(),
      spaces: [], terms: {}, nextPane: 1, nextTab: 1, nextSpace: 1, counters: {},
      active: null, // space id
      view: "work", // work | settings
      settingsSection: "machines",
      panel: null, panelBySpace: {},
      collapsed: false,
      folded: {}, // machine id -> true
      foldedAgents: {},
      agentSort: "priority",
      peek: null,
      hiddenOpen: {},
      changes: HC.CHANGES(),
      unpushed: JSON.parse(JSON.stringify(HC.UNPUSHED)),
      files: { open: {}, sel: null },
      changeSel: null, commitMsg: "", commitFail: false,
      history: { q: "", providers: [], sel: null },
      toastUndo: null,
      demo: { open: true, scene: "ready", step: 1 },
      focusPane: null, copied: "",
      fid: 0,
    };

    const T = (t) => (S.terms[t.addr] = t);
    function addr(machine) {
      S.counters[machine] = (S.counters[machine] || 0) + 1;
      return (machine === "local" ? "" : machine + "/") + "t" + S.counters[machine];
    }
    HC.addr = addr;
    const pane = (a) => {
      const id = "p" + S.nextPane++;
      S.terms[a].pane = id;
      return { t: "pane", id, term: a };
    };
    const tab = (name, layout, extra) => Object.assign({ id: "tb" + S.nextTab++, name, layout, zoom: null, settled: false, focus: null }, extra || {});
    const space = (o) => {
      const sp = Object.assign({ id: "s" + S.nextSpace++, tabs: [], activeTab: null, hidden: false, ahead: 0, behind: 0, branch: "main", linkedOf: null, color: 1 }, o);
      S.spaces.push(sp);
      return sp;
    };

    /* —— 本机 huhu —— */
    const t1 = T(term(addr("local"), "local", "claude", "claude", "/home/wta/projects/huhu", "working", {
      title: "重构 homecli 工作台", run: { task: "T-142", attempt: 2 }, pinned: true,
      lines: [L("● 读取 temp/sources/herdr-app 的 spaces mod…", "dim"), L("● 将 Spaces 按机器分组，机器行含 +、状态点、折叠", ""), L("✦ 编辑 plugins/agent-cli/src/ui/SpacesSidebar.tsx", "acc"), L("  需要去掉标题旁的编辑/删除/新增三个图标", "dim")],
    }));
    const t2 = T(term(addr("local"), "local", "shell", "shell", "/home/wta/projects/huhu", "idle", { lines: [...sh("~/projects/huhu", "git status -sb"), L("## main...origin/main", ""), L(" M plugins/agent-cli/src/WorkspaceCanvas.tsx", "warn"), L("?? plugins/agent-cli/src/ui/SpacesSidebar.tsx", "warn")] }));
    const t3 = T(term(addr("local"), "local", "codex", "codex", "/home/wta/projects/huhu", "idle", { title: "写 homecli 契约测试", lines: [L("› 契约测试已覆盖 machine.list 解析", "dim"), L("  3 个用例通过，等待下一条指令", "ok")] }));
    const t4 = T(term(addr("local"), "local", "shell", "shell", "/home/wta/projects/huhu", "working", { lines: [...sh("~/projects/huhu", "pnpm exec vitest run plugins/agent-cli"), L(" RUN  v3.2.4", "dim"), L(" ✓ workspace-layout.test.ts (12)", "ok"), L(" ⠋ machines.test.ts", "acc")] }));
    // 无 pane 的子 Agent
    const t5 = T(term(addr("local"), "local", "claude", "探索 herdr-app", "/home/wta/projects/huhu", "working", { parent: t1.addr, lines: [L("● git show 7cefd73b:defaults/mods/agents/main.js", "dim"), L("● 读取 474 行，整理排序与树形连线", "")] }));
    const t6 = T(term(addr("local"), "local", "codex", "审查 spec §4", "/home/wta/projects/huhu", "blocked", { parent: t1.addr, lines: [L("? 删除“新建 Space”虚线框前需要你确认范围", "warn"), L("  y/n ▍", "dim")] }));
    const t7 = T(term(addr("local"), "local", "shell", "vitest", "/home/wta/projects/huhu", "idle", { parent: t6.addr, lines: [...sh("~/projects/huhu", "pnpm exec vitest run"), L("Tests  42 passed (42)", "ok")] }));
    const s1 = space({ name: "huhu", machine: "local", folder: "/home/wta/projects/huhu", branch: "main", color: 1 });
    const p1 = pane(t1.addr), p2 = pane(t2.addr), p3 = pane(t3.addr), p4 = pane(t4.addr);
    s1.tabs.push(
      tab("claude", { t: "split", dir: "row", r: 0.56, a: p1, b: { t: "split", dir: "col", r: 0.5, a: p2, b: p3 } }, { focus: p1.id }),
      tab("测试", p4, { focus: p4.id })
    );
    s1.activeTab = s1.tabs[0].id;

    /* 本机 worktree：显示在 huhu 下面（├─ 分支图标） */
    const t8 = T(term(addr("local"), "local", "codex", "codex", "/home/wta/projects/huhu/.agents/dev/worktree/19", "idle", { title: "machine.list 适配层", lines: [L("› 完成 machine.list 适配，已提交 2 个", "ok"), L("  等待 push", "dim")] }));
    const s2 = space({ name: "feat-homecli", machine: "local", folder: "/home/wta/projects/huhu/.agents/dev/worktree/19", branch: "feat/homecli", ahead: 2, linkedOf: "s1", color: 3 });
    const p8 = pane(t8.addr);
    s2.tabs.push(tab("1", p8, { focus: p8.id }));
    s2.activeTab = s2.tabs[0].id;

    const t9 = T(term(addr("local"), "local", "shell", "shell", "/home/wta/notes", "idle", { lines: [...sh("~/notes", "ls daily"), L("2026-11-29.md  2026-11-30.md", "")] }));
    const s3 = space({ name: "notes", machine: "local", folder: "/home/wta/notes", branch: null, color: 4 });
    const p9 = pane(t9.addr);
    s3.tabs.push(tab("1", p9, { focus: p9.id }));
    s3.activeTab = s3.tabs[0].id;

    /* —— ubuntu26：/srv/app 与 t3 —— */
    S.counters.ubuntu26 = 2; // 让下一个地址是 ubuntu26/t3
    const u3 = T(term("ubuntu26/t3", "ubuntu26", "shell", "tail", "/srv/app", "working", { lines: [...sh("/srv/app", "tail -f app.log"), L("INFO  listening on :8080", "dim"), L("INFO  GET /healthz 200 3ms", "dim"), L("WARN  slow query 812ms (orders)", "warn")] }));
    const u4 = T(term("ubuntu26/t4", "ubuntu26", "claude", "claude", "/srv/app", "blocked", { title: "拆 health / ready", lines: [L("? 要把 /healthz 改名吗？外部探针可能仍在使用", "warn"), L("  1) 保留别名  2) 直接改名 ▍", "dim")] }));
    S.counters.ubuntu26 = 4;
    const s4 = space({ name: "api", machine: "ubuntu26", folder: "/srv/app", branch: "release/2.4", behind: 1, color: 2 });
    const pu3 = pane("ubuntu26/t3"), pu4 = pane("ubuntu26/t4");
    s4.tabs.push(tab("server", { t: "split", dir: "row", r: 0.5, a: pu3, b: pu4 }, { focus: pu4.id }));
    s4.activeTab = s4.tabs[0].id;

    const u5 = T(term(addr("ubuntu26"), "ubuntu26", "shell", "shell", "/home/ops/deploy", "idle", { lines: [...sh("~/deploy", "./deploy.sh --dry-run"), L("would restart app.service", "dim")] }));
    const s5 = space({ name: "deploy", machine: "ubuntu26", folder: "/home/ops/deploy", branch: null, color: 5 });
    const pu5 = pane(u5.addr);
    s5.tabs.push(tab("1", pu5, { focus: pu5.id }));
    s5.activeTab = s5.tabs[0].id;

    /* —— box：同样的 /srv/app 与 t3，另有一个观察者终端 —— */
    S.counters.box = 2;
    const b3 = T(term("box/t3", "box", "codex", "codex", "/srv/app", "working", { title: "worker 内存增长", lines: [L("• 抽样 tracemalloc，保留前 25 个分配点", "dim"), L("• handle() 的缓存没有过期策略", ""), L("  准备改成 LRU(512)", "acc")] }));
    S.counters.box = 6;
    const b7 = T(term("box/t7", "box", "shell", "监控", "/home/ops/monitor", "working", { owner: "other", lines: [...sh("~/monitor", "htop"), L("CPU 31%  MEM 2.1G/7.6G  load 0.82", "dim"), L("（另一个客户端持有输入与尺寸控制）", "warn")] }));
    S.counters.box = 7;
    const s6 = space({ name: "app", machine: "box", folder: "/srv/app", branch: "main", color: 6 });
    const pb3 = pane("box/t3"), pb7 = pane("box/t7");
    s6.tabs.push(tab("worker", pb3, { focus: pb3.id }), tab("监控", pb7, { focus: pb7.id }));
    s6.activeTab = s6.tabs[0].id;

    S.active = s1.id;
    HC.addHistoryTerms && HC.addHistoryTerms(S);
    return S;
  };
})();
