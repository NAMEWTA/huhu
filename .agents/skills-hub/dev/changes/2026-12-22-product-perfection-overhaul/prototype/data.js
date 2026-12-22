/* HUHU Offline Prototype — Deterministic Fictional Vault Dataset & SVG Icons */
(function () {
  "use strict";

  const BRAND_SVG = `<svg class="hu-ic" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M3.5 4.2C3.5 2.9 4.4 2.5 5.4 3.3L8.7 5.7C10.8 5.1 13.2 5.1 15.3 5.7L18.6 3.3C19.6 2.5 20.5 2.9 20.5 4.2V10.1C22.2 12.2 22.5 15.4 20.8 17.8C19.1 20.2 15.9 21.4 12 21.4C8.1 21.4 4.9 20.2 3.2 17.8C1.5 15.4 1.8 12.2 3.5 10.1ZM9.2 12.6A1.3 1.3 0 1 0 6.6 12.6A1.3 1.3 0 1 0 9.2 12.6ZM17.4 12.6A1.3 1.3 0 1 0 14.8 12.6A1.3 1.3 0 1 0 17.4 12.6ZM10.6 15.5C10.1 15.1 10.3 14.8 10.8 14.8H13.2C13.7 14.8 13.9 15.1 13.4 15.5L12.5 16.3C12.2 16.6 11.8 16.6 11.5 16.3ZM9.1 7.1C8.7 7.2 8.7 7.6 9 7.9L9.9 9C10.2 9.3 10.7 9.2 10.8 8.8C10.9 8.5 10.2 7.4 9.8 7.1C9.6 6.9 9.3 7 9.1 7.1ZM11.4 6.8V8.6C11.4 9.3 12.6 9.3 12.6 8.6V6.8C12.6 6.1 11.4 6.1 11.4 6.8ZM14.2 7.1C13.8 7.4 13.1 8.5 13.2 8.8C13.3 9.2 13.8 9.3 14.1 9L15 7.9C15.3 7.6 15.3 7.2 14.9 7.1C14.7 7 14.4 6.9 14.2 7.1Z"/></svg>`;

  const ICONS = {
    brand: BRAND_SVG,
    menu: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 6h16M4 12h16M4 18h16"/></svg>`,
    panelLeft: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>`,
    home: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>`,
    notes: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M5 4h11l3 3v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M15 4v4h4M8 11h8M8 15h6"/></svg>`,
    tasks: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12.2 2.4 2.4 4.8-5"/></svg>`,
    automations: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>`,
    safe: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`,
    unlock: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.6-1.7"/></svg>`,
    ledger: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/></svg>`,
    mail: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>`,
    homecli: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M12 15h5"/></svg>`,
    ssh: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="2" y="4" width="20" height="7" rx="2"/><rect x="2" y="13" width="20" height="7" rx="2"/><circle cx="6" cy="7.5" r="1" fill="currentColor"/><circle cx="6" cy="16.5" r="1" fill="currentColor"/></svg>`,
    mcp: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5 19 19M19 5l-3.5 3.5M8.5 15.5 5 19"/></svg>`,
    versioning: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="12" r="2.5"/><path d="M6 8.5v7M8.5 6.8C13 8 15 9.5 15.8 10.6"/></svg>`,
    plugins: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M10 3v4M14 3v4M6 7h12v4a6 6 0 0 1-12 0V7zM12 17v4"/></svg>`,
    settings: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    bell: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M6 9a6 6 0 1 1 12 0c0 4 2 6 2 6H4s2-2 2-6M10 19a2 2 0 0 0 4 0"/></svg>`,
    search: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>`,
    plus: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 5v14M5 12h14"/></svg>`,
    focus: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`,
    pin: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="m12 17 0 5M7 3h10l-1 6 3 3H5l3-3z"/></svg>`,
    sun: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
    moon: `<svg class="hu-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M20 14.5A8 8 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg>`,
    copy: `<svg class="hu-ic hu-ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    check: `<svg class="hu-ic hu-ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="m5 12.5 4.2 4.2L19 7"/></svg>`,
    folder: `<svg class="hu-ic hu-ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`,
    file: `<svg class="hu-ic hu-ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M6 3h9l5 5v13H6z"/><path d="M15 3v5h5"/></svg>`,
    logout: `<svg class="hu-ic hu-ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>`,
    more: `<svg class="hu-ic hu-ic-sm" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>`,
    compass: `<svg class="hu-ic hu-ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><polygon points="16,8 14,14 8,16 10,10" fill="none"/></svg>`,
    sliders: `<svg class="hu-ic hu-ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4"/></svg>`,
    eye: `<svg class="hu-ic hu-ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
    refresh: `<svg class="hu-ic hu-ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8M21 3v5h-5"/></svg>`,
  };

  const MODULES = [
    { id: "home", label: "首页", icon: "home", group: "core", nonTerminal: true },
    { id: "notes", label: "知识库", icon: "notes", group: "core", nonTerminal: true },
    { id: "tasks", label: "待办任务", icon: "tasks", group: "core", nonTerminal: true },
    { id: "automations", label: "自动化", icon: "automations", group: "core", nonTerminal: true },
    { id: "ledger", label: "账本", icon: "ledger", group: "daily", nonTerminal: true },
    { id: "mail", label: "邮件", icon: "mail", group: "daily", nonTerminal: true },
    { id: "safe", label: "保险箱", icon: "safe", group: "daily", nonTerminal: true },
    { id: "homecli", label: "HomeCLI", icon: "homecli", group: "ops", nonTerminal: false },
    { id: "ssh", label: "SSH 远程", icon: "ssh", group: "ops", nonTerminal: false },
    { id: "mcp", label: "MCP 网关", icon: "mcp", group: "sys", nonTerminal: true },
    { id: "versioning", label: "版本同步", icon: "versioning", group: "sys", nonTerminal: true },
    { id: "plugins", label: "插件中心", icon: "plugins", group: "sys", nonTerminal: true },
    { id: "settings", label: "设置与健康", icon: "settings", group: "sys", nonTerminal: true },
  ];

  // Generate 5,000 deterministic SFTP entries for smooth virtual-list walkthrough
  function buildSftpFiles(hostId) {
    const prefix = hostId === "prod-sg" ? "/srv/deploy/releases" : "/home/ops/staging-artifacts";
    const list = [];
    for (let i = 0; i < 5000; i++) {
      const isDir = i < 18;
      const num = String(i + 1).padStart(4, "0");
      list.push({
        id: `${hostId}-f-${i}`,
        name: isDir
          ? `cluster-shard-${num}`
          : i % 7 === 0
            ? `huhu-backup-snapshot-${num}.tar.zst`
            : i % 3 === 0
              ? `telemetry-trace-${num}.jsonl`
              : `service-config-${num}.yaml`,
        path: `${prefix}/${isDir ? `cluster-shard-${num}` : `artifact-${num}`}`,
        isDir,
        sizeBytes: isDir ? 0 : ((i * 19391) % 64000000) + 1024,
        mtime: `2026-12-${String((i % 20) + 1).padStart(2, "0")} ${String(i % 24).padStart(2, "0")}:${String((i * 7) % 60).padStart(2, "0")}`,
      });
    }
    return list;
  }

  function createInitialState() {
    return {
      // Prototype view / host / Q1-Q8 / P7 matrix state
      screen: "workbench", // "launch" | "web-login" | "workbench"
      host: "desktop", // "desktop" | "web"
      platform: "win", // "win" | "mac"
      theme: "claude", // "claude" | "apple" | "notion" | "vercel"
      mode: "light", // "light" | "dark"
      modePreference: "light", // "system" | "light" | "dark" (single field per K07)
      systemDark: false,
      density: "normal", // "normal" | "compact" | "touch"
      fontSize: "14", // "12" | "14" | "18"
      viewport: "auto", // "auto" | "375" | "820" | "1280" | "1920"
      motion: "normal", // "normal" | "system-reduced" | "manual-reduced"
      p7Open: false,

      // Undecided Product Choices Q1-Q8 (ALL live switchable!)
      q1: "A", // A: 3-layer merged chrome | B: independent TabStrip row
      q2: "A", // A: 640px centered Spotlight modal | B: 480px top-right anchored popover
      q3: "A", // A: deep material/temp differentiation | B: neutral color+contrast fix only (no blur)
      q3Mono: "A", // A: JetBrains Mono for code/JSON/SSH/mono | B: UI Noto Sans + tabular-nums
      q4: "A", // A: one-click managed demo vault lifecycle | B: pick folder first
      q5: "A", // A: quiet status bar | B: full Chinese text status bar (orthogonal to Q1!)
      q6: "A", // A: overlay transform rail + pin | B: instant in-place rail push
      q7: "A", // A: vector sun-moon morph | B: v0.0.23 pixel-particle toggle
      q8: "A", // A: keep state.json + derived index | B: monthly sharded JSON | C: SQLite truth

      // Global Fault Injection toggles
      faults: {
        readOnly: false,
        offline: false,
        revoked: false,
        unknownWrite: false,
        slowRace: false,
        showDragZones: false,
        themeSaveFail: false,
      },

      // Active vault & identity (Desktop + Web)
      vault: {
        id: "vault-main",
        name: "Huhu 产品架构与日常研究资料库（测试样本）",
        path: "D:\\DemoVaults\\huhu-studio-sample",
        isDemo: false,
        demoCopyIndex: 1,
        demoDirty: false,
        demoManagedPath: "C:\\Users\\demo\\AppData\\Roaming\\Huhu\\demo-vaults\\demo-01",
        lastDemoExists: false,
      },
      webAuth: {
        loggedIn: true,
        identity: "alice", // "alice" | "bob"
        sessionExpired: false,
        deepLink: "notes:doc-arch",
        browserDrafts: {
          "vault-main::alice": { taskId: "t-101", title: "补齐受限检索 BM25 等价基准（Alice 浏览器离线草稿）", body: "断线期间本地暂存，重连后先按 intentKey 回查。" },
          "vault-main::bob": { taskId: "t-102", title: "Bob 独立会话草稿", body: "仅 Bob 身份可见。" },
        },
      },
      recentVaults: [
        { id: "vault-main", name: "Huhu 产品架构与日常研究资料库（测试样本）", path: "D:\\DemoVaults\\huhu-studio-sample", lastOpened: "刚刚" },
        { id: "vault-design", name: "Design System v2 实验室", path: "D:\\DemoVaults\\design-lab", lastOpened: "今天 11:20" },
        { id: "vault-ops", name: "运维与发布记录库（只读归档）", path: "D:\\DemoVaults\\ops-archive", lastOpened: "昨天", locked: true },
      ],
      launchNotice: null,

      // Shell chrome & Keep-Alive LRU (4 non-terminal slots incl. active page!)
      activeModule: "home",
      openTabs: ["home", "notes", "tasks", "ledger"],
      lruSlots: ["home", "notes", "tasks", "ledger"], // max 4 non-terminal slots
      dirtyModules: {}, // map moduleId -> reason string
      railOpen: false,
      railPinned: false,
      focusMode: false,
      engineState: "ready", // "ready" | "stopped" | "crashed"
      recoveryMode: false, // Desktop Bridge-Missing Recovery Page (K08)
      recoveryNextReloadSucceeds: true,
      recoveryCloseModal: false,
      recoveryAttempts: 0,

      // Overlays & focus return tracking
      cmdOpen: false,
      cmdQuery: "",
      cmdBusy: false,
      cmdSeq: 0,
      cmdResults: [],
      cmdSelectedIdx: 0,
      cmdError: null,
      cmdComposing: false,
      islandOpen: false,
      islandDragY: 0,
      bellSwingCount: 0,
      appMenuOpen: false,
      quickAddOpen: false,
      tourOpen: false,
      vaultSwitchOpen: false,
      activeModal: null, // custom modal descriptors
      actionMenu: null, // { x, y, items, triggerId }
      lastEditorSelection: "",

      // P2 Home Studio
      home: {
        taskFilter: "today", // "today" | "all"
        customizing: false,
        cards: [
          { id: "tasks-card", title: "今日焦点任务", enabled: true },
          { id: "focus-card", title: "专注计时仪", enabled: true },
          { id: "recent-notes", title: "近期知识文档", enabled: true },
          { id: "health-card", title: "资料库状态", enabled: true },
          { id: "habit-card", title: "每日阅读习惯（按需添加）", enabled: false, streaks: 9, doneToday: false },
        ],
        draftCards: null,
        revisionConflict: false,
        tasksDisabledSimulated: false,
        statsError: false,
        focusSeconds: 25 * 60,
        focusRunning: false,
        kpiCompleted: 7,
      },

      // P3 Notes
      notes: {
        activeDocId: "doc-arch",
        viewMode: "rich", // "rich" | "read" | "source"
        findOpen: false,
        findQuery: "",
        replaceQuery: "",
        findIndex: 0,
        tagInput: "",
        docMenuOpen: null,
        saveUnknown: false,
        docs: [
          {
            id: "doc-arch",
            title: "HUHU 架构与受限检索设计笔记.md",
            folder: "架构设计",
            type: "md",
            tags: ["架构", "性能", "设计系统"],
            annotations: [
              { id: "ann-1", quote: "隐藏文档不得影响可见文档的 BM25 词频与排序分数", note: "K01 硬约束：禁止全局 FTS5 后过滤" },
              { id: "ann-2", quote: "桌面渲染进程通过 window.huhuHost 隔离调用", note: "保持独立 Web 入口可独立运行" },
            ],
            content: `# HUHU 架构与受限检索设计\n\n本资料库为离线交互原型虚构样本，用于体验设计系统 v2、三视图内联查找与壳层切换。\n\n## 核心不变量\n- 隐藏文档不得影响可见文档的 BM25 词频与排序分数。\n- 桌面渲染进程通过 window.huhuHost 隔离调用，保证 Web 独立运行。\n- 所有四套主题在浅色与深色模式下保持高对比度可读性。\n\n\`\`\`ts\nexport interface SearchPartition {\n  readonly principalId: string;\n  readonly corpusRevision: number;\n}\n\`\`\``,
            dirty: false,
          },
          {
            id: "doc-long-path",
            title: "2026-Q4-跨平台发布检查与极端长路径文件名称截断测试文档说明.md",
            folder: "发布手册 / 三平台验收",
            type: "md",
            tags: ["发布", "架构"],
            annotations: [],
            content: `# 跨平台发布核对清单\n\n检查 Windows、macOS、Linux 三平台安装包与 Linux 独立服务端归档。\n验证 app.asar 与 extraResources 合规且不包含未授权调试文件。`,
            dirty: false,
          },
          {
            id: "doc-restricted",
            title: "机密：受限知识库内部审计草案.md",
            folder: "受限归档",
            type: "md",
            restricted: true,
            tags: ["安全", "审计"],
            annotations: [],
            content: `# 受限文档\n\n此文档用于验证命令面板中的实时撤权清理行为（K01）。`,
            dirty: false,
          },
          {
            id: "doc-txt-gbk",
            title: "legacy-gbk-export.txt",
            folder: "纯文本样本",
            type: "txt",
            encodingIssue: "GB18030",
            mixedEol: false,
            tags: ["纯文本"],
            annotations: [],
            content: "2026-12-20 14:22:01 [INFO] 检测到非 UTF-8 编码文件（GB18030），已与混合换行符严格区分提示。",
            dirty: false,
          },
          {
            id: "doc-txt-eol",
            title: "mixed-crlf-script.conf",
            folder: "纯文本样本",
            type: "txt",
            encodingIssue: null,
            mixedEol: true,
            tags: ["纯文本", "配置"],
            annotations: [],
            content: "vault.mode=strict\r\nsync.git.ledger=false\nsync.git.mcp=false\r\n# 混合 CRLF + LF 样本（支持 Mod+S 保存）",
            dirty: false,
          },
        ],
      },

      // P5 Notifications
      notifications: [
        { id: "n-1", title: "邮件同步完成", body: "收到 2 封新邮件（含 1 封大信占位 3.4 MiB）。", time: "2 分钟前", read: false, target: "mail" },
        { id: "n-2", title: "自动化计划等待终端审批", body: "计划「晚间依赖巡检」请求执行只读诊断命令。", time: "14 分钟前", read: false, target: "automations" },
        { id: "n-3", title: "保险箱已安全锁定", body: "桌面空闲 15 分钟自动清理明文并锁定。", time: "1 小时前", read: true, target: "safe" },
        { id: "n-4", title: "插件中心：外部来源摘要变化", body: "外部插件「local-ocr」包哈希已变更，需重新信任。", time: "2 小时前", read: false, target: "plugins" },
        { id: "n-5", title: "账本定时报表已生成", body: "2026 年 12 月收支汇总可查。", time: "昨天", read: true, target: "ledger" },
        { id: "n-6", title: "已移除模块的旧通知", body: "来源模块「legacy-clipper」当前未安装，用于测试来源不可用提示。", time: "3 天前", read: false, target: "unavailable-mod" },
        { id: "n-7", title: "知识库索引校验通过", body: "2,001 篇文档增量指纹一致。", time: "4 天前", read: true, target: "notes" },
      ],

      // P6-A Safe
      safe: {
        unlocked: true,
        generation: 1,
        corruptOrLegacyMode: false,
        showSecret: false,
        selectedId: "s-1",
        copyCountdown: 0,
        copyLastText: "",
        copyDenied: false,
        lateDetailMsg: "",
        masterPwNotice: "",
        entries: [
          { id: "s-1", title: "生产发版签名凭据（测试）", account: "release-bot@huhu.demo", secret: "Huhu#Demo-94xQ!2026", tags: ["发布", "CI"], note: "仅模拟数据，不连真实系统" },
          { id: "s-2", title: "备用 IMAP 邮箱应用口令", account: "studio@huhu.demo", secret: "Mail$Test-77Lm@8812", tags: ["邮件"], note: "配合双轨发信演示" },
        ],
      },

      // P6-A Tasks
      tasks: {
        selectedId: "t-101",
        newDraftTitle: "",
        newDraftBody: "",
        offlineBuffered: false,
        pendingIntentKey: null,
        pendingIntentStatus: null, // null | "checking" | "committed" | "not_applied"
        conflictOpen: false,
        conflictServerVersion: 4,
        conflictServerData: {
          title: "补齐受限检索 BM25 等价基准（远端已更新 v4）",
          priority: "高（P0）",
          due: "2026-12-24",
          body: "另一客户端已补充 0/1/10/50/100% 五档可见度断言。",
        },
        items: [
          { id: "t-101", title: "补齐受限检索 BM25 等价基准", priority: "高", due: "2026-12-23", done: false, version: 3, today: true, body: "确保隐藏文档绝不污染可见文档词频与 IDF 分数。" },
          { id: "t-102", title: "验证桌面渲染器 minify 后包体与 check:ok-css", priority: "高", due: "2026-12-23", done: false, version: 2, today: true, body: "记录压缩前后入口字节与解析耗时。" },
          { id: "t-103", title: "走查四套主题 8 态对比度与 Q3-B 正交材质", priority: "中", due: "2026-12-25", done: true, version: 1, today: true, body: "正文 >= 7:1，按钮/链接 >= 4.5:1。" },
          { id: "t-104", title: "整理 SSH 5,000 行 SFTP 虚拟化清单", priority: "中", due: "2026-12-28", done: false, version: 1, today: false, body: "检查滚出后菜单目标与换主机书签隔离。" },
        ],
      },

      // P6-A Ledger (Q8-A / B / C live comparison + 5s cross-page single-delete undo!)
      ledger: {
        datasetMode: "legacy", // "legacy" (same old state.json!) | "new-sample" (Q8-B monthly / Q8-C sqlite sample)
        derivedIndexPresent: true,
        gitSyncOptIn: false, // independent, default OFF (K02)
        importInterrupted: false,
        records: [
          { id: "lr-1", date: "2026-12-22", title: "云构建机月度账单", category: "基础设施", amount: -420.0, version: 2, hasAttachment: true },
          { id: "lr-2", date: "2026-12-21", title: "开源赞助入账", category: "收入", amount: 1850.0, version: 1, hasAttachment: false },
          { id: "lr-3", date: "2026-12-19", title: "设计字体授权续费", category: "工具订阅", amount: -299.5, version: 3, hasAttachment: true },
          { id: "lr-4", date: "2026-12-18", title: "团队原型评审咖啡", category: "日常办公", amount: -86.0, version: 1, hasAttachment: false },
        ],
        pendingDelete: null, // { vaultId, bookId, record, version, intentKey, remainingMs, conflictInjected }
      },

      // P6-A Plugins (K06 desiredEnabled vs runtime vs exposed vs authorized vs digest)
      plugins: {
        simulateNext: "normal", // "normal" | "save-fail" | "start-fail" | "unknown"
        items: [
          { id: "notes", name: "知识库（Notes）", builtin: true, desiredEnabled: true, runtime: "running", exposed: true, authorized: true, digestChanged: false, error: null },
          { id: "mail", name: "邮件（Mail）", builtin: true, desiredEnabled: true, runtime: "running", exposed: true, authorized: false, digestChanged: false, error: null, note: "运行中已开放，但尚未获得主体授权" },
          { id: "ledger", name: "账本（Ledger）", builtin: true, desiredEnabled: true, runtime: "running", exposed: false, authorized: false, digestChanged: false, error: null, note: "运行中未对外部开放工具" },
          { id: "mcp", name: "MCP 网关管理", builtin: true, desiredEnabled: true, runtime: "running", exposed: true, authorized: true, digestChanged: false, error: null },
          { id: "calendar-sync", name: "日历桥接（示例内置）", builtin: true, desiredEnabled: false, runtime: "stopped", exposed: false, authorized: false, digestChanged: false, error: null },
          { id: "local-ocr", name: "local-ocr（外部独立进程插件）", builtin: false, desiredEnabled: true, runtime: "blocked-digest", exposed: false, authorized: false, digestChanged: true, error: "包摘要 sha256:9f2a… 已变更，须重新信任后才能启动" },
        ],
      },

      // P6-A Automations
      automations: {
        historySearch: "",
        plans: [
          { id: "pl-1", name: "晚间依赖巡检", currentName: "晚间依赖巡检（2026 版）", status: "paused-approval", schedule: "每日 23:00", blockedReason: "等待终端审批：执行只读依赖树检查", sourceId: "t-101", sourceRevoked: false },
          { id: "pl-2", name: "周报摘要归档", currentName: "周报摘要归档", status: "active", schedule: "每周五 18:00", blockedReason: null, sourceId: "doc-arch", sourceRevoked: false },
          { id: "pl-3", name: "受限文档合规同步", currentName: "受限文档合规同步", status: "blocked", schedule: "每 6 小时", blockedReason: "上游文档权限已撤销，仅保留受控回读摘要", sourceId: "doc-restricted", sourceRevoked: true },
        ],
        history: [
          { id: "h-1", planId: "pl-1", historicalPlanName: "晚间依赖巡检（旧名）", result: "待审批", time: "今天 15:40" },
          { id: "h-2", planId: "pl-2", historicalPlanName: "周报摘要归档", result: "成功 · 写入 1 篇摘要", time: "昨天 18:00" },
          { id: "h-3", planId: "pl-3", historicalPlanName: "受限文档合规同步", result: "已阻断 · 上游失权", time: "昨天 12:00" },
        ],
      },

      // P6-B Mail (K06 draftId+revision outbox recovery + B1/B2)
      mail: {
        authCancelled: false,
        selectedMsgId: "m-1",
        paneWidth: 300,
        paneWidthDirty: false,
        composerOpen: true,
        draftId: "draft-2026-09",
        draftRevision: 3,
        draftTo: "team@huhu.demo",
        draftBcc: "audit-bcc@huhu.demo",
        draftSubject: "v0.0.24 原型走查说明",
        draftBodyBold: "已修复富文本链接丢失与大信占位",
        draftLinkText: "查看在线原型清单",
        draftLinkHref: "https://huhu.demo/specs/perfection",
        draftAttachment: "prototype-checklist.pdf (420 KB)",
        draftDirty: false,
        sendState: "idle", // "idle" | "pending" | "unknown" | "partial" | "committed" | "not_sent"
        outboxOpId: null,
        localSearch: "",
        messages: [
          { id: "m-1", from: "design@huhu.demo", to: "studio@huhu.demo", subject: "附件含完整截图（3.4 MiB 大信占位演示）", time: "14:05", oversized: true, fetched: false, sizeLabel: "3.4 MiB", selfSent: false, body: "（大信正文已按需拉取成功！包含 4 张高分辨率主题对比截图与校验清单。）" },
          { id: "m-2", from: "studio@huhu.demo", to: "studio@huhu.demo", subject: "备忘：自发自收归组验证（B2）", time: "11:30", oversized: false, fetched: true, sizeLabel: "14 KB", selfSent: true, body: "本机发往本机账号的邮件现已正常归入会话列表，不再被参与者扣减逻辑隐藏。" },
        ],
      },

      // P6-B HomeCLI (strictly isolated from SSH!)
      homecli: {
        spaceName: "perfection-verify",
        machineAvailable: true,
        observerMode: true,
        launchDraft: "pnpm exec vitest run packages/vault/test/search-restricted.test.ts",
        pendingQuestion: "Agent 请求确认：是否允许将测试摘要写入 .agents/skills-hub/dev/ ?",
        questionAnswer: null,
        logs: [
          "$ huhu-homecli attach --space perfection-verify",
          "[session] connected (observer-safe mode; independent from SSH plugin)",
          "[agent] waiting for controlled answer before proceeding...",
        ],
      },

      // P6-B SSH (strictly isolated from HomeCLI! 5k virtual SFTP + dot-progress transfer!)
      ssh: {
        activeHostId: "prod-sg",
        hosts: [
          { id: "prod-sg", label: "prod-sg-01（经跳板机 bastion-hk）", trusted: true, fingerprint: "SHA256:9xK2…pL8q", jumpHost: "bastion-hk", portForward: "127.0.0.1:5432 -> remote:5432" },
          { id: "staging-jp", label: "staging-jp-02（首次连接待信任）", trusted: false, fingerprint: "SHA256:4mR7…vN1z", jumpHost: null, portForward: "未开启" },
        ],
        // Per-host local bookmarks (.huhu/local/ssh-bookmarks.json, isolated per host!)
        bookmarks: {
          "prod-sg": ["/srv/deploy/releases", "/var/log/huhu-server"],
          "staging-jp": ["/home/ops/staging-artifacts"],
        },
        sftpFiles: {
          "prod-sg": buildSftpFiles("prod-sg"),
          "staging-jp": buildSftpFiles("staging-jp"),
        },
        sftpScrollTop: 0,
        selectedSftpId: "prod-sg-f-0",
        transfer: {
          active: false,
          paused: false,
          interrupted: false,
          fileName: "huhu-backup-snapshot-0007.tar.zst",
          totalBytes: 48 * 1024 * 1024,
          sentBytes: 0,
          resumedOffset: 0,
          stage: "idle", // "idle" | "transferring" | "verifying" | "done" | "interrupted"
        },
        popoutOpen: false,
      },

      // P6-B MCP & Gateway
      mcp: {
        activeTab: "policy", // "policy" | "tools" | "sources"
        oauthState: "authorized", // "authorized" | "cancelled" | "relogin"
        delegationExpired: false,
        webKeyMask: "huhu_web_••••••••4a9c（仅浏览器会话）",
        toolKeyMask: "huhu_mcp_••••••••8e21（仅受控工具通道）",
        sources: [
          {
            id: "src-local-docs",
            name: "local-docs-mcp（本机 stdio）",
            revision: 2,
            configFingerprint: "cfg:sha256:a1b2c3",
            authorizedFingerprint: "cfg:sha256:a1b2c3",
            status: "running",
            stderrRedacted: "[WARN] index refresh took 142ms | token=[REDACTED] | auth_header=[REDACTED]",
          },
        ],
        tools: [
          { name: "vault.search", scope: "只读 · 受 KnowledgeAccessGate 约束", exposed: true },
          { name: "notes.read", scope: "只读 · 多点撤权复核", exposed: true },
          { name: "tasks.create", scope: "写入 · 需用户显式授权", exposed: false },
        ],
      },

      // P6-B Versioning & Backup (K02 explicit Git opt-in preview)
      versioning: {
        remoteUrl: "git@github.com:demo/huhu-vault-sync.git (origin/main)",
        includeLedgerRecords: false,
        includeLedgerAttachments: false,
        includeMcpPortable: false,
        syncPreviewOpen: false,
        restoreTarget: "doc-arch",
        restoreConflict: false,
        lastRestoredVer: "v12 (当前工作区版本)",
        history: [
          { ver: "v12", file: "HUHU 架构与受限检索设计笔记.md", time: "今天 15:10", tombstone: false },
          { ver: "v11", file: "HUHU 架构与受限检索设计笔记.md", time: "今天 10:30", tombstone: false },
          { ver: "v09", file: "已遗忘合规归档.md（墓碑拦截）", time: "2026-12-10", tombstone: true },
        ],
        pkgTransfer: {
          stage: "idle", // "idle" | "running" | "done" | "collision"
          progress: 0,
          includeAttachments: true,
        },
      },

      // Toast stack
      toasts: [],
    };
  }

  window.HUHU_DATA = {
    ICONS,
    MODULES,
    createInitialState,
  };
})();
