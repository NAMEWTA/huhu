/* HUHU Offline Prototype — Central State Store, Interaction Engine, Focus Stack, Timers & Renderer */
(function () {
  "use strict";

  const { ICONS, MODULES, createInitialState } = window.HUHU_DATA;
  const { syncAllSegmentedPlates, renderThemeToggleMarkup, formatKbd, escapeHtml } = window.HUHU_MOTION;
  const CORE = window.HUHU_VIEWS_CORE;
  const BIZ = window.HUHU_VIEWS_BUSINESS;
  const OPS = window.HUHU_VIEWS_OPS;

  let state = createInitialState();
  let lastRenderedKey = "";
  let focusReturnId = null;
  let pointerDownBackdrop = null;
  let focusTimerHandle = null;
  let ledgerTimerHandle = null;
  let safeClipTimerHandle = null;
  let sshTransferHandle = null;
  let dragHandleState = null;

  const root = document.getElementById("app-root");

  function pushToast(text, tone = "info", action = null, ttl = 4200) {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    state.toasts.push({ id, text, tone, action });
    if (state.toasts.length > 4) state.toasts.shift();
    render();
    if (ttl > 0) {
      setTimeout(() => {
        const idx = state.toasts.findIndex((t) => t.id === id);
        if (idx >= 0) {
          state.toasts.splice(idx, 1);
          render();
        }
      }, ttl);
    }
  }

  function restoreFocus(fallbackId) {
    const targetId = focusReturnId || fallbackId;
    focusReturnId = null;
    if (!targetId) return;
    requestAnimationFrame(() => {
      const el = document.getElementById(targetId);
      if (el && typeof el.focus === "function") el.focus();
    });
  }

  function syncBodyAttrs() {
    const el = document.documentElement;
    el.dataset.theme = state.theme;
    el.dataset.mode = state.mode;
    el.dataset.q3 = state.q3;
    el.dataset.q3Mono = state.q3Mono;
    el.dataset.density = state.density;
    el.dataset.fontsize = state.fontSize;
    el.dataset.motion = state.motion;
  }

  // ==================== CommandPalette Search Engine (Q2-A & Q2-B Shared) ====================
  function computeCommandResults(rawQuery) {
    const raw = rawQuery || "";
    const isLiteral = raw.startsWith(" ") || (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2);
    let prefix = "";
    let q = raw.trim();
    if (isLiteral) {
      q = raw.trim().replace(/^"|"$/g, "");
    } else if (/^[>@#:]/.test(q)) {
      prefix = q[0];
      q = q.slice(1).trim();
    }
    const ql = q.toLowerCase();

    const commands = [
      { kind: "cmd", kindLabel: "命令", icon: "sliders", title: "切换主题（Claude / Apple / Notion / Vercel）", subtitle: "外观设置 · 立即生效", run: () => navigateModule("settings") },
      { kind: "cmd", kindLabel: "命令", icon: "safe", title: "立即锁定保险箱（safe.lock）", subtitle: "先清敏后扣锁 · 全局 UI 命令", run: () => { lockSafeSync(); navigateModule("safe"); } },
      { kind: "cmd", kindLabel: "命令", icon: "versioning", title: "打开 Git 同步范围显式预览", subtitle: "版本与备份 · 核对账本与 MCP 勾选", run: () => navigateModule("versioning") },
      { kind: "cmd", kindLabel: "命令", icon: "compass", title: "打开工作台导览", subtitle: "快捷上手与平台快捷键", run: () => { state.tourOpen = true; } },
    ];

    const docs = state.notes.docs
      .filter((d) => !(d.restricted && state.faults.revoked))
      .map((d) => ({
        kind: "doc",
        kindLabel: "文档",
        icon: "file",
        restricted: !!d.restricted,
        title: d.title,
        subtitle: `${d.folder} · #${d.tags.join(" #")}`,
        run: () => { state.notes.activeDocId = d.id; navigateModule("notes"); },
      }));

    const tagSet = new Map();
    state.notes.docs
      .filter((d) => !(d.restricted && state.faults.revoked))
      .forEach((d) => d.tags.forEach((tg) => tagSet.set(tg, (tagSet.get(tg) || 0) + 1)));
    const tags = Array.from(tagSet.entries()).map(([tg, count]) => ({
      kind: "tag",
      kindLabel: "标签",
      icon: "notes",
      title: `#${tg}`,
      subtitle: `${count} 篇可见文档含此标签`,
      run: () => {
        const hit = state.notes.docs.find((d) => d.tags.includes(tg) && !(d.restricted && state.faults.revoked));
        if (hit) state.notes.activeDocId = hit.id;
        navigateModule("notes");
      },
    }));

    const tasks = state.tasks.items.map((t) => ({
      kind: "task",
      kindLabel: "任务",
      icon: "tasks",
      title: t.title,
      subtitle: `优先级 ${t.priority} · 截止 ${t.due} · v${t.version}`,
      run: () => { state.tasks.selectedId = t.id; navigateModule("tasks"); },
    }));

    let pool = [];
    if (prefix === ">") pool = commands;
    else if (prefix === "@") pool = docs;
    else if (prefix === "#") pool = tags;
    else if (prefix === ":") pool = tasks;
    else pool = [...docs, ...tasks, ...commands, ...tags];

    return pool
      .filter((item) => !ql || item.title.toLowerCase().includes(ql) || item.subtitle.toLowerCase().includes(ql))
      .map((item) => ({ ...item, hlQuery: q }));
  }

  function runCommandQuery(query, delayMs = 60) {
    state.cmdQuery = query;
    state.cmdSeq += 1;
    const seq = state.cmdSeq;
    state.cmdError = null;
    if (state.faults.offline) {
      state.cmdBusy = false;
      state.cmdError = "引擎断连：无法完成增量检索，请检查连接后重试。";
      render();
      return;
    }
    // Keep prior candidates visible while showing continuous progress bar (F38)
    state.cmdBusy = true;
    render();
    setTimeout(() => {
      if (seq !== state.cmdSeq) return; // LatestOnly race guard!
      state.cmdResults = computeCommandResults(query);
      state.cmdSelectedIdx = 0;
      state.cmdBusy = false;
      render();
    }, delayMs);
  }

  // ==================== 4-Slot Keep-Alive LRU & Protected Settle (K05) ====================
  function isModuleProtected(modId) {
    if (state.dirtyModules[modId]) return true;
    if (modId === "notes" && state.notes.docs.some((d) => d.dirty)) return true;
    if (modId === "mail" && (state.mail.draftDirty || state.mail.paneWidthDirty)) return true;
    if (modId === "home" && state.home.customizing) return true;
    return false;
  }

  function navigateModule(modId, opts = {}) {
    if (state.activeModule === modId && state.screen === "workbench") {
      state.railOpen = false;
      render();
      return;
    }

    // Leave guard for mail draft + pane width or dirty current page when requested
    if (!opts.bypassGuard && state.activeModule === "mail" && (state.mail.draftDirty || state.mail.paneWidthDirty)) {
      state.activeModal = {
        kind: "mail-leave-guard",
        targetMod: modId,
      };
      state.railOpen = false;
      render();
      return;
    }

    const modMeta = MODULES.find((m) => m.id === modId);
    const isNonTerm = modMeta ? modMeta.nonTerminal : true;

    // 4-slot keep-alive LRU check (includes active page; terminals excluded!)
    if (isNonTerm && !state.lruSlots.includes(modId)) {
      if (state.lruSlots.length >= 4) {
        const freeSlot = state.lruSlots.find((id) => !isModuleProtected(id) && id !== state.activeModule);
        if (freeSlot) {
          state.lruSlots = state.lruSlots.filter((id) => id !== freeSlot);
          state.lruSlots.push(modId);
        } else {
          // ALL 4 non-terminal slots are protected -> prompt user to settle one or cancel & stay!
          state.activeModal = {
            kind: "lru-settle-5th",
            targetMod: modId,
          };
          state.railOpen = false;
          render();
          return;
        }
      } else {
        state.lruSlots.push(modId);
      }
    } else if (isNonTerm) {
      // Touch LRU recency
      state.lruSlots = [...state.lruSlots.filter((id) => id !== modId), modId];
    }

    state.screen = "workbench";
    state.activeModule = modId;
    if (!state.openTabs.includes(modId)) state.openTabs.push(modId);
    state.railOpen = false;
    state.appMenuOpen = false;
    state.quickAddOpen = false;
    state.actionMenu = null;
    render();
  }

  // ==================== Safe Sync Purge Before Lock (M02 / 05 hinge-lock) ====================
  function lockSafeSync() {
    const secretEl = document.getElementById("safe-secret-field");
    if (secretEl) secretEl.value = "";
    state.safe.showSecret = false;
    state.safe.unlocked = false;
    state.safe.generation += 1;
    state.safe.lateDetailMsg = "";
  }

  // ==================== Ledger 5s Cross-Page Delete Timer (B9 / K04) ====================
  function clearLedgerTimer() {
    if (ledgerTimerHandle) {
      clearInterval(ledgerTimerHandle);
      ledgerTimerHandle = null;
    }
  }

  function startLedgerSingleDelete(recordId, injectConflict = false) {
    const rec = state.ledger.records.find((r) => r.id === recordId);
    if (!rec) return;
    if (state.ledger.pendingDelete) {
      pushToast("已有 1 条待删记录正在 5 秒宽限期内，请先撤销或等待结算。", "warn");
      return;
    }
    state.ledger.records = state.ledger.records.filter((r) => r.id !== recordId);
    state.ledger.pendingDelete = {
      vaultId: state.vault.id,
      bookId: "book-main",
      record: { ...rec },
      version: rec.version,
      intentKey: `ledger.del.${rec.id}.v${rec.version}`,
      remainingMs: 5000,
      conflictInjected: injectConflict,
    };
    clearLedgerTimer();
    ledgerTimerHandle = setInterval(() => {
      const pd = state.ledger.pendingDelete;
      if (!pd) {
        clearLedgerTimer();
        return;
      }
      pd.remainingMs -= 200;
      if (pd.remainingMs <= 0) {
        clearLedgerTimer();
        finalizeLedgerPendingDelete();
      } else {
        render();
      }
    }, 200);
    render();
  }

  function undoLedgerPendingDelete() {
    const pd = state.ledger.pendingDelete;
    if (!pd) return;
    clearLedgerTimer();
    state.ledger.records.unshift(pd.record);
    state.ledger.pendingDelete = null;
    pushToast(`已撤销删除「${pd.record.title}」（完整保留原版本 v${pd.version}，跨页撤销有效）`, "ok");
    render();
  }

  function finalizeLedgerPendingDelete() {
    const pd = state.ledger.pendingDelete;
    if (!pd) return;
    clearLedgerTimer();
    state.ledger.pendingDelete = null;
    if (pd.conflictInjected) {
      // Version conflict -> refuse stale delete and restore record
      state.ledger.records.unshift({ ...pd.record, version: pd.version + 1 });
      pushToast(`删除被拒（版本冲突）：「${pd.record.title}」已由外部更新为 v${pd.version + 1}，未执行过期删除！`, "danger", null, 5500);
    } else {
      pushToast(`5 秒宽限结束：已精确提交删除「${pd.record.title}」（绑定 ${pd.vaultId} / v${pd.version}）`, "ok");
    }
    render();
  }

  // ==================== Shell Chrome Rendering (Q1-A/B, Q5-A/B, Q6-A/B, Q7-A/B) ====================
  function renderTopChrome() {
    const unread = state.notifications.filter((n) => !n.read).length;
    const isWeb = state.host === "web";
    const tabHtml = state.openTabs
      .map((tid) => {
        const m = MODULES.find((x) => x.id === tid);
        if (!m) return "";
        const dirty = isModuleProtected(tid);
        return `<div class="hu-tab-pill ${state.activeModule === tid ? "active" : ""}" role="tab" aria-selected="${state.activeModule === tid}">
          <button style="display:inline-flex;align-items:center;gap:4px;min-width:0" data-action="nav-module" data-val="${tid}">
            <span class="truncate">${escapeHtml(m.label)}</span>
            ${dirty ? `<span class="dirty-dot" title="有未保存改动"></span>` : ""}
          </button>
          ${state.openTabs.length > 1 ? `<button class="hu-tab-close" data-action="close-tab" data-val="${tid}" aria-label="关闭标签 ${escapeHtml(m.label)}">×</button>` : ""}
        </div>`;
      })
      .join("");

    return `
      <header class="hu-topbar" role="banner">
        <!-- Left: Rail toggle, Unique AppMenu (preserves selection!), Independent Home, Independent Vault Pill, Q1-A merged pills -->
        <div class="hu-topbar-left">
          <button class="hu-btn hu-btn-icon" id="btn-rail-toggle" data-action="toggle-rail" aria-expanded="${state.railOpen || state.railPinned}" title="切换导航栏（Q6-${state.q6}）">${ICONS.panelLeft}</button>
          <button class="hu-btn hu-btn-icon" id="btn-app-menu" data-preserve-selection="true" data-action="toggle-app-menu" title="唯一应用菜单（点击保留编辑器选区）">${ICONS.brand}</button>
          <button class="hu-btn hu-btn-icon hu-hide-phone" id="btn-home-direct" data-action="nav-module" data-val="home" title="返回首页（独立于菜单与换库）">${ICONS.home}</button>
          <button class="hu-vault-pill" id="btn-vault-switch" data-action="open-vault-switch" title="${escapeHtml(state.vault.name)}（点击切换或关闭资料库）">
            ${ICONS.folder}
            <span class="truncate">${escapeHtml(state.vault.name)}</span>
          </button>
          ${
            state.q1 === "A"
              ? `<div class="hu-tab-pills hu-hide-narrow" role="tablist" aria-label="Q1-A 顶栏合并模块标签">
                  ${tabHtml}
                  <button class="hu-btn hu-btn-sm hu-btn-icon" style="min-height:26px;min-width:26px" data-action="open-cmd-prefix" data-val=">" title="新开功能标签">+</button>
                </div>`
              : ""
          }
          <span class="hu-drag-zone-hint">桌面拖动区（左）</span>
        </div>

        <!-- Center: Strictly Centered Notification Dynamic Island -->
        <div class="hu-topbar-center">
          <button class="hu-island-pill" id="btn-island-pill" data-action="toggle-island" aria-expanded="${state.islandOpen}" title="通知灵动岛（绝对居中，保护桌面两侧拖动区）">
            <span class="${state.bellSwingCount > 0 ? "anim-bell" : ""}" style="display:inline-flex" data-bell-seq="${state.bellSwingCount}">${ICONS.bell}</span>
            <span class="hu-hide-phone">通知</span>
            ${unread > 0 ? `<span class="hu-island-badge">${unread}</span>` : `<span class="muted" style="font-size:11px">0</span>`}
          </button>
        </div>

        <!-- Right: Drag-zone hint, Search, Quick-Add (+ preserves selection!), Focus, ThemeToggle (Q7-A/B), Web Logout -->
        <div class="hu-topbar-right">
          <span class="hu-drag-zone-hint">桌面拖动区（右）</span>
          <button class="hu-btn hu-btn-sm hu-btn-secondary" id="btn-open-cmd" data-action="open-cmd" title="全局命令面板（Q2-${state.q2}）">
            ${ICONS.search}
            <span class="hu-hide-narrow">搜索</span>
            <span class="hu-hide-phone">${formatKbd("Mod+K", state.platform)}</span>
          </button>
          <button class="hu-btn hu-btn-icon" id="btn-quick-add" data-preserve-selection="true" data-action="toggle-quick-add" title="快捷新建 +（保留选区）">${ICONS.plus}</button>
          <button class="hu-btn hu-btn-icon hu-hide-phone" id="btn-focus-mode" data-action="toggle-focus-mode" aria-pressed="${state.focusMode}" title="专注模式">${ICONS.focus}</button>
          <button class="hu-btn hu-btn-icon" id="btn-theme-toggle" data-action="toggle-mode" title="明暗切换（Q7-${state.q7} · mode=${state.modePreference}）">
            ${renderThemeToggleMarkup(state.q7, state.mode, state.modePreference)}
          </button>
          ${
            isWeb
              ? `<button class="hu-btn hu-btn-sm hu-btn-danger" id="btn-web-logout" data-action="web-request-logout" title="独立 Web 退出登录（含草稿四选项保护）">${ICONS.logout}<span class="hu-hide-phone">退出</span></button>`
              : ""
          }
        </div>
      </header>

      <!-- Q1-B Independent TabStrip Row (Hidden in Q1-A) -->
      <div class="hu-tabstrip-row" role="tablist" aria-label="Q1-B 独立模块标签栏">
        <span class="hu-badge accent">Q1-B 独立标签行</span>
        ${tabHtml}
        <button class="hu-btn hu-btn-sm hu-btn-ghost-border" style="min-height:24px" data-action="open-cmd-prefix" data-val=">">+ 打开模块</button>
      </div>`;
  }

  function renderSystemStrips() {
    let html = "";
    if (state.vault.isDemo) {
      html += `<div class="hu-system-strip info">
        <div><strong>示例模式（Q4-${state.q4}）</strong> · 受管目录：<span class="mono">${escapeHtml(state.vault.demoManagedPath)}</span> · ${state.vault.demoDirty ? "已记录修改（退出重开将续用此副本）" : "干净副本"}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="demo-mark-edit">写入示例修改</button>
          <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="demo-save-as" data-mode="ok">另存为正式库</button>
          <button class="hu-btn hu-btn-sm hu-btn-danger" data-action="demo-save-as" data-mode="fail">模拟另存失败（保原副本）</button>
        </div>
      </div>`;
    }
    if (state.faults.readOnly) {
      html += `<div class="hu-system-strip warn">
        <div><strong>只读模式（写入受限）</strong>：资料库当前以只读打开，所有写入按钮已安全禁用，文档内联查找与浏览仍完全可用。</div>
        <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="toggle-fault" data-val="readOnly">退出只读模拟</button>
      </div>`;
    }
    if (state.engineState !== "ready" && state.host === "desktop") {
      html += `<div class="hu-system-strip danger">
        <div><strong>桌面引擎已停止（宿主回调可用）</strong>：点击重启恢复引擎；若渲染进程无桥接崩溃请用独立无桥接恢复页。</div>
        <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="engine-toggle-crash">重启引擎</button>
      </div>`;
    }
    if (state.faults.offline && state.host === "web") {
      html += `<div class="hu-system-strip danger">
        <div><strong>Web 与引擎断连</strong>：本地浏览器草稿按身份（${escapeHtml(state.webAuth.identity)}）保留不丢失。</div>
        <div style="display:flex;gap:6px">
          <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="toggle-fault" data-val="offline">重新连接</button>
          <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="web-expire-relogin">重新登录</button>
        </div>
      </div>`;
    }
    return html;
  }

  function renderRailItems(isCompact) {
    const unread = state.notifications.filter((n) => !n.read).length;
    return MODULES.map((m) => {
      const badge = m.id === "mail" ? "2" : m.id === "plugins" ? "6" : m.id === "automations" ? "1" : "";
      return `<button class="hu-rail-item ${state.activeModule === m.id ? "active" : ""} ${isCompact ? "compact-rail" : ""}" data-action="nav-module" data-val="${m.id}" title="${escapeHtml(m.label)}">
        ${ICONS[m.icon]}
        <span class="rail-label truncate">${escapeHtml(m.label)}</span>
        ${!isCompact && badge ? `<span class="hu-rail-badge">${badge}</span>` : ""}
      </button>`;
    }).join("");
  }

  function renderStatusBar() {
    const quiet = state.q5 === "A";
    const mcpRunning = state.plugins.items.find((p) => p.id === "mcp")?.runtime === "running";
    const activePlugins = state.plugins.items.filter((p) => p.runtime === "running").length;
    const engineOk = state.engineState === "ready" && !state.faults.offline;
    return `
      <footer class="hu-statusbar" role="contentinfo" aria-label="底部状态栏">
        <div class="hu-statusbar-group">
          <span style="display:inline-flex;align-items:center;gap:6px" title="引擎状态（Q5-${state.q5}，与 Q1-${state.q1} 完全正交）">
            <span style="width:8px;height:8px;border-radius:50%;background:${engineOk ? "var(--ok)" : "var(--danger)"}"></span>
            ${quiet ? (engineOk ? `<span class="sr-only">引擎就绪</span>` : `<strong style="color:var(--danger)">引擎异常</strong>`) : `<span>${engineOk ? "引擎已就绪（本地单写者锁）" : "引擎连接异常"}</span>`}
          </span>
          <span>·</span>
          <span>保活 LRU：<strong>${state.lruSlots.length}/4</strong>（终端独立常驻）</span>
          <span>·</span>
          <span class="mono">Q1-${state.q1} / Q5-${state.q5} / Q6-${state.q6}</span>
        </div>
        <div class="hu-statusbar-group">
          <button class="hu-btn hu-btn-sm" style="min-height:22px;padding:0 6px" data-action="nav-module" data-val="plugins" title="已运行插件">
            ${ICONS.plugins} ${quiet ? `${activePlugins}` : `运行插件 ${activePlugins}`}
          </button>
          <button class="hu-btn hu-btn-sm" style="min-height:22px;padding:0 6px;color:${mcpRunning ? "var(--accent)" : "var(--muted)"}" data-action="status-mcp-click" title="MCP 分流：运行进管理页，停用进插件中心">
            ${ICONS.mcp} ${mcpRunning ? (quiet ? "MCP 监听中" : "MCP 网关：运行中") : quiet ? "" : "MCP：已停用"}
          </button>
          <button class="hu-btn hu-btn-sm" style="min-height:22px;padding:0 6px" data-action="open-cmd">${ICONS.search} ${quiet ? "" : "命令面板"}</button>
          <button class="hu-btn hu-btn-sm" style="min-height:22px;padding:0 6px" data-action="open-tour">${ICONS.compass} ${quiet ? "" : "快捷键与导览"}</button>
        </div>
      </footer>`;
  }

  function renderActiveModule() {
    const viewKey = `${state.screen}:${state.activeModule}`;
    const shouldAnimate = viewKey !== lastRenderedKey;
    lastRenderedKey = viewKey;
    let html = "";
    switch (state.activeModule) {
      case "home": html = CORE.renderHomeView(state); break;
      case "notes": html = CORE.renderNotesView(state); break;
      case "safe": html = BIZ.renderSafeView(state); break;
      case "tasks": html = BIZ.renderTasksView(state); break;
      case "ledger": html = BIZ.renderLedgerView(state); break;
      case "plugins": html = BIZ.renderPluginsView(state); break;
      case "automations": html = BIZ.renderAutomationsView(state); break;
      case "mail": html = OPS.renderMailView(state); break;
      case "homecli": html = OPS.renderHomecliView(state); break;
      case "ssh": html = OPS.renderSshView(state); break;
      case "mcp": html = OPS.renderMcpView(state); break;
      case "versioning": html = OPS.renderVersioningView(state); break;
      case "settings": html = OPS.renderSettingsView(state); break;
      default: html = CORE.renderHomeView(state); break;
    }
    return shouldAnimate ? html : html.replace(/\banim-page-in\b/g, "");
  }

  // ==================== Popovers, Modals & Persistent Cross-Page Toasts ====================
  function renderPopoversAndModals() {
    let html = "";

    // AppMenu (preserves editor text selection!)
    if (state.appMenuOpen) {
      html += `<div class="hu-popover" style="top:calc(var(--chrome-h) + 4px);left:12px" role="menu" aria-label="唯一应用菜单">
        <div class="muted" style="font-size:11px;padding:4px 8px">当前编辑器保留选区：<strong>${escapeHtml(state.lastEditorSelection || "（无，可先在知识库点“选中示例文字”）")}</strong></div>
        <div class="hu-menu-sep"></div>
        <button class="hu-menu-item" data-action="nav-module" data-val="home"><span>返回首页工作台</span>${formatKbd("Mod+1", state.platform)}</button>
        <button class="hu-menu-item" data-action="open-vault-switch"><span>切换 / 关闭资料库...</span></button>
        <button class="hu-menu-item" data-action="open-tour"><span>工作台导览与快捷键</span></button>
        <div class="hu-menu-sep"></div>
        <button class="hu-menu-item" data-action="switch-to-desktop-launch"><span>回到桌面启动页（P1）</span></button>
        <button class="hu-menu-item" data-action="switch-to-web-login"><span>查看 Web 独立登录页（P1）</span></button>
      </div>`;
    }

    // Quick-Add + Popover (preserves selection!)
    if (state.quickAddOpen) {
      html += `<div class="hu-popover" style="top:calc(var(--chrome-h) + 4px);right:56px" role="menu" aria-label="快捷新建">
        <div class="muted" style="font-size:11px;padding:4px 8px">快捷新建（选区保留：${escapeHtml(state.lastEditorSelection || "无")}）</div>
        <div class="hu-menu-sep"></div>
        <button class="hu-menu-item" data-action="quick-new-note"><span>+ 新建知识笔记</span>${formatKbd("Mod+Shift+N", state.platform)}</button>
        <button class="hu-menu-item" data-action="quick-new-task"><span>+ 去待办新建任务</span></button>
        <button class="hu-menu-item" data-action="quick-new-ledger"><span>+ 记一笔账本记录</span></button>
      </div>`;
    }

    // Dynamic ActionMenu (0ms synchronous dispatch + secondary dialog handoff!)
    if (state.actionMenu) {
      html += `<div class="hu-popover" style="top:${state.actionMenu.y}px;left:${state.actionMenu.x}px" role="menu" aria-label="操作菜单">
        ${state.actionMenu.items
          .map(
            (it, idx) => `<button class="hu-menu-item ${it.danger ? "danger" : ""}" data-action="exec-action-menu" data-idx="${idx}">
              <span>${escapeHtml(it.label)}</span>
              ${it.hint ? `<span class="muted" style="font-size:11px">${escapeHtml(it.hint)}</span>` : ""}
            </button>`
          )
          .join("")}
      </div>`;
    }

    // Tour Dialog (platform-specific <kbd>!)
    if (state.tourOpen) {
      html += `<div class="hu-backdrop" data-backdrop="tour">
        <div class="hu-modal" role="dialog" aria-modal="true" aria-label="工作台导览">
          <div class="hu-modal-head"><strong>工作台导览（平台键帽：${state.platform === "mac" ? "macOS ⌘" : "Windows / Linux Ctrl"}）</strong><button class="hu-btn hu-btn-sm" data-action="close-tour">✕</button></div>
          <div class="hu-modal-body">
            <p style="margin-top:0">已将所有 <code>Mod+Shift+N</code> 字面量替换为真实平台 <code>&lt;ShortcutKbd&gt;</code> 组件：</p>
            <div class="hu-kv-grid">
              <div><div class="hu-kv-k">全局命令面板</div><div class="hu-kv-v">${formatKbd("Mod+K", state.platform)}</div></div>
              <div><div class="hu-kv-k">快捷新建笔记</div><div class="hu-kv-v">${formatKbd("Mod+Shift+N", state.platform)}</div></div>
              <div><div class="hu-kv-k">文内查找替换</div><div class="hu-kv-v">${formatKbd("Mod+F", state.platform)}</div></div>
              <div><div class="hu-kv-k">保存文档</div><div class="hu-kv-v">${formatKbd("Mod+S", state.platform)}</div></div>
            </div>
            <p class="muted" style="font-size:var(--fs-meta);margin-bottom:0">提示：测试遮罩“内按外放不误关”——在弹窗内部按下鼠标拖到黑色遮罩松手，弹窗不会关闭；按 Esc 精准回焦触发按钮。</p>
          </div>
          <div class="hu-modal-foot"><button class="hu-btn hu-btn-primary" data-action="close-tour">知道了</button></div>
        </div>
      </div>`;
    }

    // Vault Switch Dialog (checks Ledger 5s pending delete settle!)
    if (state.vaultSwitchOpen) {
      const pd = state.ledger.pendingDelete;
      html += `<div class="hu-backdrop" data-backdrop="vault-switch">
        <div class="hu-modal" role="dialog" aria-modal="true" aria-label="切换或关闭资料库">
          <div class="hu-modal-head"><strong>切换 / 关闭资料库（含离场守卫）</strong><button class="hu-btn hu-btn-sm" data-action="close-vault-switch">✕</button></div>
          <div class="hu-modal-body">
            ${
              pd
                ? `<div class="hu-banner warn">
                    <div><strong>检测到账本待删宽限进行中</strong>：「${escapeHtml(pd.record.title)}」还剩 ${(pd.remainingMs / 1000).toFixed(1)}s。换库前须明确结算：</div>
                    <div style="display:flex;gap:6px;margin-top:6px">
                      <button class="hu-btn hu-btn-sm hu-btn-danger" data-action="ledger-settle-now">立即执行删除</button>
                      <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="ledger-undo-delete">撤销删除</button>
                    </div>
                  </div>`
                : ""
            }
            <div style="display:flex;flex-direction:column;gap:6px">
              ${state.recentVaults
                .map(
                  (v) => `<div class="hu-row" style="border-color:var(--line)">
                    <div class="hu-row-main">${ICONS.folder}<div style="min-width:0"><div class="truncate" style="font-weight:600">${escapeHtml(v.name)}</div><div class="truncate mono muted" style="font-size:11px">${escapeHtml(v.path)}</div></div></div>
                    <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="switch-vault-confirm" data-val="${v.id}" ${pd ? "disabled" : ""}>切换</button>
                  </div>`
                )
                .join("")}
            </div>
          </div>
          <div class="hu-modal-foot">
            <button class="hu-btn hu-btn-danger" data-action="close-vault-to-launch" ${pd ? "disabled" : ""}>关闭资料库回启动页</button>
            <button class="hu-btn hu-btn-secondary" data-action="close-vault-switch">取消（还焦 Vault 胶囊）</button>
          </div>
        </div>
      </div>`;
    }

    // Custom Modals: 5th-page LRU settle, Mail leave guard, Web Logout 4-options, Q4-A demo re-open, Secondary Dialog (ActionMenu handoff)
    if (state.activeModal) {
      const am = state.activeModal;
      if (am.kind === "lru-settle-5th") {
        html += `<div class="hu-backdrop" data-backdrop="modal">
          <div class="hu-modal" role="dialog" aria-modal="true" aria-label="4 个保活名额满员结算">
            <div class="hu-modal-head"><strong>4 个非终端保活名额均受保护（K05）</strong><button class="hu-btn hu-btn-sm" data-action="close-modal">✕</button></div>
            <div class="hu-modal-body">
              <p style="margin-top:0">当前 4 个保活页（含当前页，不含独立活跃终端）均有未保存内容，无法自动释放以打开第 5 页（<strong>${escapeHtml(am.targetMod)}</strong>）。请选择一项结算后继续，或取消留在原页并还焦：</p>
              ${state.lruSlots
                .map(
                  (slotId) => `<div class="hu-row" style="border-color:var(--line);margin-bottom:6px">
                    <span><strong>${escapeHtml(slotId)}</strong>（受保护草稿）</span>
                    <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="lru-evict-and-open" data-slot="${slotId}" data-target="${am.targetMod}">保存并释放此名额</button>
                  </div>`
                )
                .join("")}
            </div>
            <div class="hu-modal-foot"><button class="hu-btn hu-btn-secondary" data-action="close-modal">拒绝并留在原页（还焦）</button></div>
          </div>
        </div>`;
      } else if (am.kind === "mail-leave-guard") {
        html += `<div class="hu-backdrop" data-backdrop="modal">
          <div class="hu-modal" role="dialog" aria-modal="true" aria-label="邮件未决离开守卫">
            <div class="hu-modal-head"><strong>邮件草稿与分栏宽同时未决</strong></div>
            <div class="hu-modal-body"><p style="margin:0">当前存在未保存邮件草稿及分栏宽度调整（${state.mail.paneWidth}px）。取消离开将完整保留两者。</p></div>
            <div class="hu-modal-foot">
              <button class="hu-btn hu-btn-secondary" data-action="close-modal">取消离开（保留原状）</button>
              <button class="hu-btn hu-btn-primary" data-action="mail-leave-confirm" data-target="${am.targetMod}">保存草稿与分栏并离开</button>
            </div>
          </div>
        </div>`;
      } else if (am.kind === "web-logout-guard") {
        html += `<div class="hu-backdrop" data-backdrop="modal">
          <div class="hu-modal" role="dialog" aria-modal="true" aria-label="Web 有稿退出登录选项">
            <div class="hu-modal-head"><strong>退出 Web 登录前处理未保存草稿（P1）</strong></div>
            <div class="hu-modal-body"><p style="margin:0">检测到当前身份（<strong>${escapeHtml(state.webAuth.identity)}</strong>）在浏览器中存有未提交草稿，请选择：</p></div>
            <div class="hu-modal-foot" style="flex-wrap:wrap">
              <button class="hu-btn hu-btn-secondary" data-action="close-modal">取消（还焦退出按钮）</button>
              <button class="hu-btn hu-btn-secondary" data-action="web-logout-exec" data-mode="keep">保留本地草稿并退出</button>
              <button class="hu-btn hu-btn-secondary" data-action="web-logout-exec" data-mode="export">导出草稿备份并退出</button>
              <button class="hu-btn hu-btn-danger" data-action="web-logout-exec" data-mode="clear">清除草稿并退出</button>
            </div>
          </div>
        </div>`;
      } else if (am.kind === "demo-reopen-choice") {
        html += `<div class="hu-backdrop" data-backdrop="modal">
          <div class="hu-modal" role="dialog" aria-modal="true" aria-label="Q4-A 已有示例副本选择">
            <div class="hu-modal-head"><strong>检测到已有修改过的受管示例副本（M07）</strong></div>
            <div class="hu-modal-body"><p style="margin:0">受管目录 <code class="mono">${escapeHtml(state.vault.demoManagedPath)}</code> 中保留着您上次编辑的示例副本。绝不静默覆盖，请选择：</p></div>
            <div class="hu-modal-foot" style="flex-wrap:wrap">
              <button class="hu-btn hu-btn-secondary" data-action="close-modal">取消</button>
              <button class="hu-btn hu-btn-primary" data-action="demo-open-existing">继续打开上次示例副本</button>
              <button class="hu-btn hu-btn-secondary" data-action="demo-create-next">新建全新递增副本（demo-0${state.vault.demoCopyIndex + 1}）</button>
            </div>
          </div>
        </div>`;
      } else if (am.kind === "secondary-rename") {
        html += `<div class="hu-backdrop" data-backdrop="modal">
          <div class="hu-modal" role="dialog" aria-modal="true" aria-label="二级弹窗焦点交接验证">
            <div class="hu-modal-head"><strong>二级弹窗：重命名「${escapeHtml(am.title)}」（P5 焦点交接）</strong></div>
            <div class="hu-modal-body">
              <p class="muted" style="margin-top:0;font-size:var(--fs-meta)">由 ActionMenu 0ms 同步派发打开，焦点已自动落至输入框；按取消不会丢失触发焦点。</p>
              <input id="secondary-rename-input" class="hu-input" value="${escapeHtml(am.title)}" />
            </div>
            <div class="hu-modal-foot">
              <button class="hu-btn hu-btn-secondary" data-action="close-modal">取消（精准还焦）</button>
              <button class="hu-btn hu-btn-primary" data-action="confirm-secondary-rename" data-val="${escapeHtml(am.docId)}">确认重命名</button>
            </div>
          </div>
        </div>`;
      }
    }

    // Persistent Cross-Page Toast Stack (with live 5s Ledger single-delete countdown!)
    const pd = state.ledger.pendingDelete;
    if (pd || state.toasts.length > 0) {
      html += `<div class="hu-toast-stack" aria-live="polite">`;
      if (pd) {
        html += `<div class="hu-toast warn" id="ledger-undo-toast">
          <div>
            <strong>已移入 5 秒跨页撤销队列</strong>（剩余 <span class="mono">${(pd.remainingMs / 1000).toFixed(1)}s</span>）<br/>
            <span class="muted" style="font-size:12px">「${escapeHtml(pd.record.title)}」· 切至知识库或首页依然有效</span>
          </div>
          <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="ledger-undo-delete">撤销删除</button>
        </div>`;
      }
      state.toasts.forEach((t) => {
        html += `<div class="hu-toast ${t.tone}"><span>${escapeHtml(t.text)}</span></div>`;
      });
      html += `</div>`;
    }

    return html;
  }

  // ==================== P7 Isolated Collapsible Control Strip ====================
  function renderP7Controls() {
    const pill = (action, val, label, active, extraCls = "") =>
      `<button class="p7-pill ${active ? "active" : ""} ${extraCls}" data-action="${action}" data-val="${val}">${label}</button>`;
    return `
      <button class="p7-fab" id="btn-p7-toggle" data-action="toggle-p7" aria-expanded="${state.p7Open}">
        ${ICONS.sliders}
        <span>原型控制台 · Q1–Q8 / 8主题 / 压力矩阵 ${state.p7Open ? "▼" : "▲"}</span>
      </button>
      <aside class="p7-drawer" id="p7-drawer" ${state.p7Open ? "" : "hidden"} aria-label="P7 原型独立对比与压力调试栏">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-bottom:8px;border-bottom:1px solid #2b3344">
          <div>
            <strong style="font-size:13px">P7 独立可折叠对比与压力矩阵调试条</strong>
            <span style="color:#9bb0d3;margin-left:8px">收起时 0px 占用产品视口 · 统一操作同一份可重置虚构测试库（8×3×3×4×3 = 864 基础态 / 576 折算态）</span>
          </div>
          <div style="display:flex;gap:6px">
            <button class="p7-pill" data-action="p7-fill-4-lru">填满 4 个受保护保活槽（测第 5 页结算）</button>
            <button class="p7-pill danger" data-action="p7-reset-all">确定性重置全部数据</button>
            <button class="p7-pill" data-action="toggle-p7">收起</button>
          </div>
        </div>

        <div class="p7-grid">
          <div class="p7-group">
            <div class="p7-group-title">快速直达（P1–P6 全业务域）</div>
            <div class="p7-pills">
              ${pill("switch-to-desktop-launch", "1", "P1 桌面启动", state.screen === "launch")}
              ${pill("switch-to-web-login", "1", "P1 Web登录", state.screen === "web-login")}
              ${pill("nav-module", "home", "P2 首页", state.screen === "workbench" && state.activeModule === "home")}
              ${pill("nav-module", "notes", "P3 知识库", state.screen === "workbench" && state.activeModule === "notes")}
              ${pill("open-cmd", "1", "P4 命令面板", state.cmdOpen)}
              ${pill("toggle-island", "1", "P5 灵动岛", state.islandOpen)}
              ${pill("nav-module", "safe", "Safe", state.activeModule === "safe")}
              ${pill("nav-module", "tasks", "Tasks", state.activeModule === "tasks")}
              ${pill("nav-module", "ledger", "Ledger Q8", state.activeModule === "ledger")}
              ${pill("nav-module", "plugins", "Plugins", state.activeModule === "plugins")}
              ${pill("nav-module", "automations", "Auto", state.activeModule === "automations")}
              ${pill("nav-module", "mail", "Mail", state.activeModule === "mail")}
              ${pill("nav-module", "homecli", "HomeCLI", state.activeModule === "homecli")}
              ${pill("nav-module", "ssh", "SSH 5k", state.activeModule === "ssh")}
              ${pill("nav-module", "mcp", "MCP", state.activeModule === "mcp")}
              ${pill("nav-module", "versioning", "Git/备份", state.activeModule === "versioning")}
              ${pill("nav-module", "settings", "设置/恢复", state.activeModule === "settings")}
            </div>
          </div>

          <div class="p7-group">
            <div class="p7-group-title">待拍板 Q1–Q4（实时切换对比）</div>
            <div class="p7-pills" style="margin-bottom:4px">
              ${pill("set-q", "q1:A", "Q1-A 3层合并", state.q1 === "A")}
              ${pill("set-q", "q1:B", "Q1-B 独立Tab行", state.q1 === "B")}
              ${pill("set-q", "q2:A", "Q2-A 居中640", state.q2 === "A")}
              ${pill("set-q", "q2:B", "Q2-B 右上480", state.q2 === "B")}
            </div>
            <div class="p7-pills">
              ${pill("set-q", "q3:A", "Q3-A 深度材质", state.q3 === "A")}
              ${pill("set-q", "q3:B", "Q3-B 仅修色无模糊", state.q3 === "B")}
              ${pill("set-q", "q3Mono:A", "Mono-A 等宽", state.q3Mono === "A")}
              ${pill("set-q", "q3Mono:B", "Mono-B UI字体", state.q3Mono === "B")}
              ${pill("set-q", "q4:A", "Q4-A 受管示例", state.q4 === "A")}
              ${pill("set-q", "q4:B", "Q4-B 先选目录", state.q4 === "B")}
            </div>
          </div>

          <div class="p7-group">
            <div class="p7-group-title">待拍板 Q5–Q8（与 Q1/Q3 正交组合）</div>
            <div class="p7-pills" style="margin-bottom:4px">
              ${pill("set-q", "q5:A", "Q5-A 低调底栏", state.q5 === "A")}
              ${pill("set-q", "q5:B", "Q5-B 完整文字底栏", state.q5 === "B")}
              ${pill("set-q", "q6:A", "Q6-A 悬浮覆层+图钉", state.q6 === "A")}
              ${pill("set-q", "q6:B", "Q6-B 原位瞬时切宽", state.q6 === "B")}
            </div>
            <div class="p7-pills">
              ${pill("set-q", "q7:A", "Q7-A 矢量日月", state.q7 === "A")}
              ${pill("set-q", "q7:B", "Q7-B 像素粒子", state.q7 === "B")}
              ${pill("set-q8", "A", "Q8-A JSON+派生", state.q8 === "A")}
              ${pill("set-q8", "B", "Q8-B 按月JSON", state.q8 === "B")}
              ${pill("set-q8", "C", "Q8-C SQLite真源", state.q8 === "C")}
            </div>
          </div>

          <div class="p7-group">
            <div class="p7-group-title">8 态主题 × 宿主 × 键帽平台</div>
            <div class="p7-pills" style="margin-bottom:4px">
              ${pill("set-theme", "claude", "Claude", state.theme === "claude")}
              ${pill("set-theme", "apple", "Apple", state.theme === "apple")}
              ${pill("set-theme", "notion", "Notion", state.theme === "notion")}
              ${pill("set-theme", "vercel", "Vercel", state.theme === "vercel")}
              ${pill("set-mode-pref", "light", "亮色", state.mode === "light")}
              ${pill("set-mode-pref", "dark", "暗色", state.mode === "dark")}
            </div>
            <div class="p7-pills">
              ${pill("set-host", "desktop", "Desktop 宿主", state.host === "desktop")}
              ${pill("set-host", "web", "Web 宿主", state.host === "web")}
              ${pill("set-platform", "win", "Win Ctrl", state.platform === "win")}
              ${pill("set-platform", "mac", "macOS ⌘", state.platform === "mac")}
            </div>
          </div>

          <div class="p7-group">
            <div class="p7-group-title">密度 × 字号 × 视口 × 动效</div>
            <div class="p7-pills" style="margin-bottom:4px">
              ${pill("set-density", "normal", "普通", state.density === "normal")}
              ${pill("set-density", "compact", "紧凑", state.density === "compact")}
              ${pill("set-density", "touch", "触摸44px", state.density === "touch")}
              ${pill("set-fontsize", "12", "12px", state.fontSize === "12")}
              ${pill("set-fontsize", "14", "14px", state.fontSize === "14")}
              ${pill("set-fontsize", "18", "18px", state.fontSize === "18")}
            </div>
            <div class="p7-pills">
              ${pill("set-vp", "auto", "自适应", state.viewport === "auto")}
              ${pill("set-vp", "375", "375px", state.viewport === "375")}
              ${pill("set-vp", "820", "820px", state.viewport === "820")}
              ${pill("set-vp", "1280", "1280px", state.viewport === "1280")}
              ${pill("set-vp", "1920", "1920px", state.viewport === "1920")}
              ${pill("set-motion", "normal", "正常动效", state.motion === "normal")}
              ${pill("set-motion", "system-reduced", "系统降动效", state.motion === "system-reduced")}
              ${pill("set-motion", "manual-reduced", "手动降动效", state.motion === "manual-reduced")}
            </div>
          </div>

          <div class="p7-group">
            <div class="p7-group-title">全局故障注入与几何辅助</div>
            <div class="p7-pills">
              ${pill("toggle-fault", "readOnly", "只读库", state.faults.readOnly, "danger")}
              ${pill("toggle-fault", "offline", "断连离线", state.faults.offline, "danger")}
              ${pill("toggle-fault", "revoked", "失权撤命中", state.faults.revoked, "danger")}
              ${pill("toggle-fault", "showDragZones", "显示拖动区边界", state.faults.showDragZones)}
              ${pill("trigger-recovery", "1", "无桥接恢复页", state.recoveryMode, "danger")}
            </div>
          </div>
        </div>
      </aside>`;
  }

  // ==================== Master Render ====================
  function render() {
    syncBodyAttrs();
    const activeElId = document.activeElement && document.activeElement.id;
    const selStart = document.activeElement && typeof document.activeElement.selectionStart === "number" ? document.activeElement.selectionStart : null;

    let inner = "";
    if (state.screen === "launch") {
      inner = CORE.renderLaunchPage(state);
    } else if (state.screen === "web-login") {
      inner = CORE.renderWebLoginPage(state);
    } else {
      const compactRail = !state.railPinned && !(state.q6 === "B" && state.railOpen);
      inner = `
        <div class="hu-shell"
          data-q1="${state.q1}"
          data-q5="${state.q5}"
          data-q6="${state.q6}"
          data-rail-open="${state.railOpen}"
          data-rail-pinned="${state.railPinned}"
          data-focus-mode="${state.focusMode}"
          data-show-drag-zones="${state.faults.showDragZones}">
          ${renderTopChrome()}
          ${renderSystemStrips()}
          <div class="hu-body">
            <nav class="hu-rail-slot" aria-label="模块导航栏">
              <div class="hu-rail-list">${renderRailItems(compactRail)}</div>
              <div class="hu-rail-list">
                <button class="hu-rail-item ${compactRail ? "compact-rail" : ""}" data-action="open-tour" title="工作台导览">${ICONS.compass}<span class="rail-label">导览</span></button>
              </div>
            </nav>

            <!-- Q6-A Overlay Rail (Pure transform: translateX; material obeys Q3!) -->
            <div class="hu-rail-overlay-backdrop ${state.q6 === "A" && state.railOpen ? "open" : ""}" data-backdrop="rail"></div>
            <aside class="hu-rail-overlay ${state.q6 === "A" && state.railOpen ? "open" : ""}" aria-label="悬浮展开导航栏（Q6-A）">
              <div>
                <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 6px 10px;border-bottom:1px solid var(--line);margin-bottom:8px">
                  <strong style="font-size:var(--fs-compact)">工作台模块（Q6-A / Q3-${state.q3}）</strong>
                  <button class="hu-btn hu-btn-sm ${state.railPinned ? "hu-btn-primary" : "hu-btn-secondary"}" data-action="toggle-rail-pin" title="固定宽屏占位侧栏">${ICONS.pin} ${state.railPinned ? "已固定" : "固定"}</button>
                </div>
                <div class="hu-rail-list">${renderRailItems(false)}</div>
              </div>
              <div style="border-top:1px solid var(--line);padding-top:8px;display:flex;flex-direction:column;gap:4px">
                <button class="hu-rail-item" data-action="open-tour">${ICONS.compass}<span>工作台导览与快捷键</span></button>
                <button class="hu-rail-item" data-action="nav-module" data-val="plugins">${ICONS.plugins}<span>插件中心与 MCP 入口</span></button>
              </div>
            </aside>

            <main class="hu-main" id="hu-main-stage">${renderActiveModule()}</main>
          </div>
          ${renderStatusBar()}
          ${CORE.renderCommandPalette(state)}
          ${CORE.renderIslandDrawer(state)}
        </div>`;
    }

    root.innerHTML = `
      <div class="proto-stage" data-vp="${state.viewport}">
        <div class="proto-viewport" id="proto-viewport">
          ${inner}
          ${renderPopoversAndModals()}
          ${CORE.renderRecoveryScreen(state)}
        </div>
        ${renderP7Controls()}
      </div>`;

    // Sync transform-only sliding plates & virtual scroll position
    requestAnimationFrame(() => {
      syncAllSegmentedPlates(root);
      const vbox = document.getElementById("sftp-virtual-box");
      if (vbox) {
        vbox.scrollTop = state.ssh.sftpScrollTop;
        vbox.onscroll = () => {
          state.ssh.sftpScrollTop = vbox.scrollTop;
          renderSftpRowsOnly();
        };
      }
      bindIslandDragHandle();
      if (activeElId) {
        const restored = document.getElementById(activeElId);
        if (restored && (restored.tagName === "INPUT" || restored.tagName === "TEXTAREA")) {
          restored.focus();
          if (selStart !== null && typeof restored.setSelectionRange === "function") {
            try { restored.setSelectionRange(selStart, selStart); } catch (_) {}
          }
        }
      }
    });
  }

  function renderSftpRowsOnly() {
    const vbox = document.getElementById("sftp-virtual-box");
    if (!vbox) return;
    const hostId = state.ssh.activeHostId;
    const files = state.ssh.sftpFiles[hostId] || [];
    const rowH = 32;
    const startIdx = Math.max(0, Math.floor(state.ssh.sftpScrollTop / rowH) - 3);
    const endIdx = Math.min(files.length, startIdx + Math.ceil(290 / rowH) + 8);
    const inner = vbox.firstElementChild;
    if (!inner) return;
    inner.innerHTML = files
      .slice(startIdx, endIdx)
      .map((f, offset) => {
        const top = (startIdx + offset) * rowH;
        return `<div class="hu-virtual-row ${f.id === state.ssh.selectedSftpId ? "selected" : ""}" style="top:${top}px" data-action="ssh-select-file" data-val="${f.id}">
          <span class="truncate mono">${f.isDir ? "📁 " : "📄 "}${escapeHtml(f.name)}</span>
          <span class="mono muted">${f.isDir ? "DIR" : `${(f.sizeBytes / 1024).toFixed(0)} KB`}</span>
          <span class="mono muted" style="font-size:11px">${escapeHtml(f.mtime)}</span>
          <button class="hu-btn hu-btn-sm" style="min-height:22px;padding:0 6px" data-action="ssh-file-menu" data-val="${f.id}">操作</button>
        </div>`;
      })
      .join("");
  }

  // ==================== Handle-Only Swipe-Up Physics for Notification Drawer (M12) ====================
  function bindIslandDragHandle() {
    const handle = document.getElementById("island-drag-handle");
    const drawer = document.getElementById("island-drawer");
    if (!handle || !drawer) return;
    handle.onpointerdown = (e) => {
      handle.setPointerCapture(e.pointerId);
      dragHandleState = { startY: e.clientY, dy: 0 };
    };
    handle.onpointermove = (e) => {
      if (!dragHandleState) return;
      // Ignore horizontal X movement completely; allow upward pull only (dy <= 0)
      const dy = Math.min(0, e.clientY - dragHandleState.startY);
      dragHandleState.dy = dy;
      drawer.style.transform = `translateY(${dy}px)`;
    };
    handle.onpointerup = () => {
      if (!dragHandleState) return;
      const shouldClose = dragHandleState.dy <= -54;
      dragHandleState = null;
      state.islandDragY = 0;
      if (shouldClose) {
        state.islandOpen = false;
        render();
        restoreFocus("btn-island-pill");
      } else {
        drawer.style.transform = "translateY(0px)";
      }
    };
    handle.onpointercancel = () => {
      dragHandleState = null;
      state.islandDragY = 0;
      drawer.style.transform = "translateY(0px)";
    };
  }

  // ==================== Global Pointer / Input / Keyboard Delegation ====================
  // 1) Preserve editor selection when clicking AppMenu or Quick-Add +
  root.addEventListener("mousedown", (e) => {
    const preserve = e.target.closest("[data-preserve-selection='true']");
    if (preserve) {
      const sel = window.getSelection ? window.getSelection().toString() : "";
      const ta = document.getElementById("notes-editor-textarea");
      if (ta && ta.selectionStart !== ta.selectionEnd) {
        state.lastEditorSelection = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      } else if (sel) {
        state.lastEditorSelection = sel;
      }
      e.preventDefault(); // Keeps editor selection intact!
    }
  });

  // 2) Backdrop pointer-up-only dismiss protection (P5)
  root.addEventListener("pointerdown", (e) => {
    pointerDownBackdrop = e.target.dataset && e.target.dataset.backdrop ? e.target : null;
  });

  root.addEventListener("click", (e) => {
    // Backdrop click ONLY dismisses if pointerdown also started on that exact backdrop
    if (e.target.dataset && e.target.dataset.backdrop) {
      if (pointerDownBackdrop === e.target) {
        const bd = e.target.dataset.backdrop;
        if (bd === "cmd") { state.cmdOpen = false; render(); restoreFocus("btn-open-cmd"); }
        else if (bd === "island") { state.islandOpen = false; render(); restoreFocus("btn-island-pill"); }
        else if (bd === "rail") { state.railOpen = false; render(); restoreFocus("btn-rail-toggle"); }
        else if (bd === "tour") { state.tourOpen = false; render(); restoreFocus(); }
        else if (bd === "vault-switch") { state.vaultSwitchOpen = false; render(); restoreFocus("btn-vault-switch"); }
        else if (bd === "modal") { state.activeModal = null; render(); restoreFocus(); }
        else if (bd === "recovery-close") { state.recoveryCloseModal = false; render(); }
      }
      pointerDownBackdrop = null;
      return;
    }

    const btn = e.target.closest("[data-action]");
    if (!btn) {
      if (state.appMenuOpen || state.quickAddOpen || state.actionMenu) {
        state.appMenuOpen = false;
        state.quickAddOpen = false;
        state.actionMenu = null;
        render();
      }
      return;
    }

    const act = btn.dataset.action;
    const val = btn.dataset.val;

    // ---- P7 & Branch Switchers ----
    if (act === "toggle-p7") { state.p7Open = !state.p7Open; render(); return; }
    if (act === "p7-reset-all") {
      clearLedgerTimer();
      if (focusTimerHandle) clearInterval(focusTimerHandle);
      if (safeClipTimerHandle) clearInterval(safeClipTimerHandle);
      if (sshTransferHandle) clearInterval(sshTransferHandle);
      const keepOpen = state.p7Open;
      state = createInitialState();
      state.p7Open = keepOpen;
      pushToast("已确定性重置全部虚构测试资料库、分支与故障开关。", "ok");
      return;
    }
    if (act === "p7-fill-4-lru") {
      state.screen = "workbench";
      state.lruSlots = ["home", "notes", "tasks", "ledger"];
      state.dirtyModules = { home: "draft", notes: "draft", tasks: "draft", ledger: "draft" };
      state.home.customizing = true;
      state.home.draftCards = JSON.parse(JSON.stringify(state.home.cards));
      state.notes.docs[0].dirty = true;
      pushToast("已填满 4 个受保护保活页（home/notes/tasks/ledger）。现在点击第 5 个非终端模块（如插件中心或账本外页面）测试满员结算！", "warn", null, 6000);
      return;
    }
    if (act === "set-q") {
      const [k, v] = val.split(":");
      state[k] = v;
      render();
      return;
    }
    if (act === "set-q8") { state.q8 = val; render(); return; }
    if (act === "set-theme") { state.theme = val; render(); return; }
    if (act === "set-mode-pref") {
      if (state.faults.themeSaveFail) {
        pushToast("模拟主题保存失败：已自动回滚至原外观设置，不留错乱状态（K07）。", "danger");
        return;
      }
      state.modePreference = val;
      state.mode = val === "system" ? (state.systemDark ? "dark" : "light") : val;
      render();
      return;
    }
    if (act === "toggle-mode") {
      if (state.faults.themeSaveFail) {
        pushToast("模拟明暗切换保存失败：按钮与页面均已安全回滚（Q7 共同验证）。", "danger");
        return;
      }
      const next = state.mode === "dark" ? "light" : "dark";
      state.mode = next;
      state.modePreference = next;
      render();
      return;
    }
    if (act === "sim-system-dark") {
      state.systemDark = !state.systemDark;
      if (state.modePreference === "system") state.mode = state.systemDark ? "dark" : "light";
      pushToast(`系统外观已切换为${state.systemDark ? "暗色" : "亮色"}${state.modePreference === "system" ? "（已自动跟随）" : "（当前为手动固定，不受影响）"}`, "info");
      return;
    }
    if (act === "toggle-theme-save-fail") { state.faults.themeSaveFail = !state.faults.themeSaveFail; render(); return; }
    if (act === "set-host") {
      state.host = val;
      if (val === "web" && state.screen === "launch") state.screen = "web-login";
      if (val === "desktop" && state.screen === "web-login") state.screen = "launch";
      render();
      return;
    }
    if (act === "set-platform") { state.platform = val; render(); return; }
    if (act === "set-density") { state.density = val; render(); return; }
    if (act === "set-fontsize") { state.fontSize = val; render(); return; }
    if (act === "set-vp") { state.viewport = val; render(); return; }
    if (act === "set-motion") { state.motion = val; render(); return; }
    if (act === "toggle-fault") {
      state.faults[val] = !state.faults[val];
      if (val === "revoked" && state.cmdOpen) {
        state.cmdResults = computeCommandResults(state.cmdQuery);
      }
      render();
      return;
    }

    // ---- P1 Launch / Web Login / Demo Q4-A/B ----
    if (act === "switch-to-web-login") { state.host = "web"; state.screen = "web-login"; state.appMenuOpen = false; render(); return; }
    if (act === "switch-to-desktop-launch") { state.host = "desktop"; state.screen = "launch"; state.appMenuOpen = false; render(); return; }
    if (act === "dismiss-launch-notice") { state.launchNotice = null; render(); return; }
    if (act === "toggle-recent-empty") {
      state.recentVaults = state.recentVaults.length ? [] : createInitialState().recentVaults;
      render();
      return;
    }
    if (act === "launch-open-main") {
      state.vault.isDemo = false;
      state.faults.readOnly = false;
      state.screen = "workbench";
      render();
      return;
    }
    if (act === "launch-new-vault") {
      state.vault.name = "新建研究资料库（测试）";
      state.vault.isDemo = false;
      state.screen = "workbench";
      pushToast("已新建本地资料库并进入工作台。", "ok");
      return;
    }
    if (act === "launch-import-pkg") {
      state.screen = "workbench";
      navigateModule("versioning");
      pushToast("已进入备份导入向导（遇同名目标拒绝静默覆盖）。", "info");
      return;
    }
    if (act === "launch-demo-q4a") {
      if (state.vault.lastDemoExists && state.vault.demoDirty) {
        state.activeModal = { kind: "demo-reopen-choice" };
        render();
        return;
      }
      state.vault.isDemo = true;
      state.vault.lastDemoExists = true;
      state.vault.name = `示例资料库 (demo-0${state.vault.demoCopyIndex})`;
      state.screen = "workbench";
      pushToast("已一键进入受管示例资料库（Q4-A），顶部明确展示受管路径。", "ok");
      return;
    }
    if (act === "demo-open-existing") {
      state.activeModal = null;
      state.vault.isDemo = true;
      state.screen = "workbench";
      pushToast("已续用上次修改过的受管示例副本（零数据丢失）。", "ok");
      return;
    }
    if (act === "demo-create-next") {
      state.activeModal = null;
      state.vault.demoCopyIndex += 1;
      state.vault.demoManagedPath = `C:\\Users\\demo\\AppData\\Roaming\\Huhu\\demo-vaults\\demo-0${state.vault.demoCopyIndex}`;
      state.vault.demoDirty = false;
      state.vault.isDemo = true;
      state.vault.name = `示例资料库 (demo-0${state.vault.demoCopyIndex})`;
      state.screen = "workbench";
      pushToast(`已创建全新递增示例副本 demo-0${state.vault.demoCopyIndex}（未覆盖旧副本）。`, "ok");
      return;
    }
    if (act === "launch-demo-q4b") {
      state.vault.isDemo = true;
      state.vault.name = "用户选定目录示例库（Q4-B）";
      state.vault.demoManagedPath = "D:\\UserPicked\\my-huhu-demo";
      state.screen = "workbench";
      pushToast("Q4-B：已按用户选定目录复制示例资料库并进入工作台。", "ok");
      return;
    }
    if (act === "demo-mark-edit") {
      state.vault.demoDirty = true;
      pushToast("已写入受管示例修改：关闭资料库再点示例库将提示“继续打开原副本”或“递增新建”，绝不静默清空。", "info");
      return;
    }
    if (act === "demo-save-as") {
      if (btn.dataset.mode === "fail") {
        pushToast("另存失败（目标目录非空/无权）：已完整保留原受管示例副本及全部改动，可留在原处继续工作（M07）！", "danger", null, 5500);
      } else {
        state.vault.isDemo = false;
        state.vault.name = "我的正式 HUHU 资料库";
        pushToast("已成功另存为正式资料库！", "ok");
      }
      return;
    }
    if (act === "launch-fault") {
      if (val === "missing-demo") state.launchNotice = { tone: "danger", text: "示例资源包缺失或校验失败，请检查安装包完整性或选择新建空库。" };
      if (val === "non-empty") state.launchNotice = { tone: "warn", text: "目标目录非空：为防覆盖用户文件，请选择空目录或打开已有资料库。" };
      if (val === "lock-readonly") {
        state.faults.readOnly = true;
        state.screen = "workbench";
        pushToast("检测到另一进程持有写锁：已以安全只读模式打开。", "warn");
        return;
      }
      if (val === "cancel-picker") state.launchNotice = { tone: "info", text: "已取消文件夹选择，原启动状态未变更。" };
      render();
      return;
    }
    if (act === "open-recent") {
      const target = state.recentVaults.find((x) => x.id === val);
      if (target) {
        state.vault.id = target.id;
        state.vault.name = target.name;
        state.vault.path = target.path;
        state.vault.isDemo = false;
        state.faults.readOnly = !!target.locked;
        state.screen = "workbench";
        render();
      }
      return;
    }
    if (act === "web-login-submit") {
      state.host = "web";
      state.webAuth.loggedIn = true;
      state.webAuth.sessionExpired = false;
      state.screen = "workbench";
      navigateModule("notes", { bypassGuard: true });
      pushToast(`Web 登录成功（${state.webAuth.identity}），已恢复深链至知识库。`, "ok");
      return;
    }
    if (act === "web-login-tasks") {
      state.host = "web";
      state.webAuth.loggedIn = true;
      state.webAuth.sessionExpired = false;
      state.screen = "workbench";
      navigateModule("tasks", { bypassGuard: true });
      return;
    }
    if (act === "web-request-logout") {
      focusReturnId = "btn-web-logout";
      state.activeModal = { kind: "web-logout-guard" };
      render();
      return;
    }
    if (act === "web-logout-exec") {
      const m = btn.dataset.mode;
      const key = `${state.vault.id}::${state.webAuth.identity}`;
      if (m === "clear") delete state.webAuth.browserDrafts[key];
      state.activeModal = null;
      state.screen = "web-login";
      pushToast(m === "keep" ? "已退出 Web 登录（浏览器草稿已按身份安全保留）。" : m === "export" ? "已模拟导出草稿 JSON 备份并退出。" : "已清除当前身份草稿并安全退出。", "info");
      return;
    }
    if (act === "web-expire-relogin") {
      state.webAuth.sessionExpired = true;
      state.screen = "web-login";
      render();
      return;
    }

    // ---- Shell Chrome & Overlays ----
    if (act === "nav-module") { navigateModule(val); return; }
    if (act === "close-tab") {
      if (isModuleProtected(val)) {
        pushToast(`标签「${val}」有未保存改动（已拦截关闭，遵循 closeImpact 守卫）。`, "warn");
        return;
      }
      state.openTabs = state.openTabs.filter((id) => id !== val);
      state.lruSlots = state.lruSlots.filter((id) => id !== val);
      if (state.activeModule === val && state.openTabs.length) state.activeModule = state.openTabs[state.openTabs.length - 1];
      render();
      return;
    }
    if (act === "toggle-rail") {
      focusReturnId = "btn-rail-toggle";
      state.railOpen = !state.railOpen;
      render();
      return;
    }
    if (act === "toggle-rail-pin") {
      state.railPinned = !state.railPinned;
      if (state.railPinned) state.railOpen = false;
      render();
      return;
    }
    if (act === "toggle-focus-mode") { state.focusMode = !state.focusMode; state.railOpen = false; render(); return; }
    if (act === "toggle-app-menu") { state.appMenuOpen = !state.appMenuOpen; state.quickAddOpen = false; render(); return; }
    if (act === "toggle-quick-add") { state.quickAddOpen = !state.quickAddOpen; state.appMenuOpen = false; render(); return; }
    if (act === "quick-new-note") {
      const id = `doc-new-${Date.now()}`;
      state.notes.docs.unshift({ id, title: `快速随记-${state.notes.docs.length + 1}.md`, folder: "收件箱", type: "md", tags: ["随记"], annotations: [], content: `# 快速随记\n\n引用的选中文字：${state.lastEditorSelection || "（无）"}`, dirty: true });
      state.notes.activeDocId = id;
      state.quickAddOpen = false;
      navigateModule("notes");
      return;
    }
    if (act === "quick-new-task") { state.quickAddOpen = false; navigateModule("tasks"); return; }
    if (act === "quick-new-ledger") { state.quickAddOpen = false; navigateModule("ledger"); return; }
    if (act === "open-tour") { focusReturnId = btn.id || "btn-app-menu"; state.tourOpen = true; state.appMenuOpen = false; render(); return; }
    if (act === "close-tour") { state.tourOpen = false; render(); restoreFocus(); return; }
    if (act === "open-vault-switch") { focusReturnId = "btn-vault-switch"; state.vaultSwitchOpen = true; state.appMenuOpen = false; render(); return; }
    if (act === "close-vault-switch") { state.vaultSwitchOpen = false; render(); restoreFocus("btn-vault-switch"); return; }
    if (act === "switch-vault-confirm") {
      const target = state.recentVaults.find((x) => x.id === val);
      if (target) {
        state.vault.id = target.id; state.vault.name = target.name; state.vault.path = target.path; state.vault.isDemo = false;
        state.faults.readOnly = !!target.locked;
      }
      state.vaultSwitchOpen = false;
      pushToast(`已切换资料库：${state.vault.name}`, "ok");
      return;
    }
    if (act === "close-vault-to-launch") {
      state.vaultSwitchOpen = false;
      state.screen = state.host === "web" ? "web-login" : "launch";
      render();
      return;
    }
    if (act === "close-modal") { state.activeModal = null; render(); restoreFocus(); return; }
    if (act === "lru-evict-and-open") {
      const slot = btn.dataset.slot;
      const target = btn.dataset.target;
      delete state.dirtyModules[slot];
      if (slot === "notes") state.notes.docs.forEach((d) => (d.dirty = false));
      if (slot === "home") { state.home.customizing = false; state.home.draftCards = null; }
      state.lruSlots = state.lruSlots.filter((id) => id !== slot);
      state.activeModal = null;
      navigateModule(target, { bypassGuard: true });
      pushToast(`已保存并释放保活槽位「${slot}」，成功打开第 5 页「${target}」。`, "ok");
      return;
    }
    if (act === "mail-leave-confirm") {
      state.mail.draftDirty = false;
      state.mail.paneWidthDirty = false;
      const t = btn.dataset.target;
      state.activeModal = null;
      navigateModule(t, { bypassGuard: true });
      pushToast("已保存邮件草稿与分栏宽度，安全离开。", "ok");
      return;
    }
    if (act === "status-mcp-click") {
      const mcp = state.plugins.items.find((p) => p.id === "mcp");
      if (mcp && mcp.runtime === "running") navigateModule("mcp");
      else {
        navigateModule("plugins");
        pushToast("MCP 处于停用态，已按规则分流至插件中心。", "info");
      }
      return;
    }
    if (act === "exec-action-menu") {
      const idx = Number(btn.dataset.idx);
      const item = state.actionMenu && state.actionMenu.items[idx];
      state.actionMenu = null;
      if (item && typeof item.run === "function") item.run(); // 0ms synchronous dispatch!
      render();
      return;
    }
    if (act === "confirm-secondary-rename") {
      const inp = document.getElementById("secondary-rename-input");
      const doc = state.notes.docs.find((d) => d.id === val);
      if (doc && inp && inp.value.trim()) doc.title = inp.value.trim();
      state.activeModal = null;
      render();
      restoreFocus();
      pushToast("重命名已生效，焦点已精准回返原触发器。", "ok");
      return;
    }

    // ---- P4 CommandPalette ----
    if (act === "open-cmd" || act === "open-cmd-prefix") {
      focusReturnId = btn.id || "btn-open-cmd";
      state.cmdOpen = true;
      state.cmdQuery = act === "open-cmd-prefix" ? val : "";
      state.cmdResults = computeCommandResults(state.cmdQuery);
      state.cmdSelectedIdx = 0;
      render();
      requestAnimationFrame(() => { const inp = document.getElementById("cmd-input"); if (inp) inp.focus(); });
      return;
    }
    if (act === "close-cmd") { state.cmdOpen = false; render(); restoreFocus("btn-open-cmd"); return; }
    if (act === "cmd-prefix") {
      runCommandQuery(val, 40);
      requestAnimationFrame(() => { const inp = document.getElementById("cmd-input"); if (inp) inp.focus(); });
      return;
    }
    if (act === "cmd-retry") { state.faults.offline = false; runCommandQuery(state.cmdQuery, 50); return; }
    if (act === "cmd-exec") {
      const item = state.cmdResults[Number(btn.dataset.idx)];
      state.cmdOpen = false;
      if (item && item.run) item.run();
      render();
      return;
    }
    if (act === "cmd-sim-race") {
      // Slow query #1 (1200ms) followed by fast query #2 (100ms): stale #1 MUST be dropped!
      runCommandQuery("@机密", 1200);
      setTimeout(() => {
        runCommandQuery("@架构", 100);
        pushToast("先慢后快竞态保护已运行：旧的慢查询结果将被丢弃，最终锁定「@架构」。", "ok");
      }, 60);
      return;
    }
    if (act === "cmd-sim-revoke") {
      state.faults.revoked = !state.faults.revoked;
      state.cmdResults = computeCommandResults(state.cmdQuery);
      pushToast(state.faults.revoked ? "搜索中失权：受限文档已立即从缓存命中列表撤下（K01）！" : "已恢复受限文档权限。", state.faults.revoked ? "warn" : "ok");
      return;
    }

    // ---- P5 Notification Dynamic Island ----
    if (act === "toggle-island") {
      focusReturnId = "btn-island-pill";
      state.islandOpen = !state.islandOpen;
      state.islandDragY = 0;
      render();
      return;
    }
    if (act === "close-island") { state.islandOpen = false; render(); restoreFocus("btn-island-pill"); return; }
    if (act === "notif-mark-all") { state.notifications.forEach((n) => (n.read = true)); render(); return; }
    if (act === "notif-clear-read") { state.notifications = state.notifications.filter((n) => !n.read); render(); return; }
    if (act === "notif-read-one") {
      const n = state.notifications.find((x) => x.id === val);
      if (n) n.read = true;
      render();
      return;
    }
    if (act === "notif-jump") {
      const n = state.notifications.find((x) => x.id === val);
      if (!n) return;
      const exists = MODULES.some((m) => m.id === n.target);
      if (!exists) {
        pushToast(`来源模块「${n.target}」当前不可用或未安装，已安全拦截跳转并提示。`, "warn");
        return;
      }
      n.read = true;
      state.islandOpen = false;
      navigateModule(n.target);
      return;
    }
    if (act === "notif-sim-new") {
      state.notifications.unshift({ id: `n-${Date.now()}`, title: "实时新未读事件到达", body: "真实新通知触发铃铛轻摆 1 次。", time: "刚刚", read: false, target: "home" });
      state.bellSwingCount += 1;
      render();
      return;
    }
    if (act === "notif-sim-replay") {
      state.notifications.push({ id: `n-old-${Date.now()}`, title: "历史回流同步记录（非新未读）", body: "历史同步与旧信回流绝不触发铃铛摆动（10 bell-notify）。", time: "5 天前", read: true, target: "mail" });
      pushToast("历史回流已入列，铃铛 0 摆动。", "info");
      return;
    }
    if (act === "notif-sim-fail") {
      pushToast("模拟已读写入失败：原未读状态已准确回滚，未静默伪造成功。", "danger");
      return;
    }

    // ---- Desktop Bridge-Missing Recovery (K08) ----
    if (act === "trigger-recovery") { state.recoveryMode = true; state.recoveryAttempts = 0; state.recoveryCloseModal = false; render(); return; }
    if (act === "recovery-toggle-next") { state.recoveryNextReloadSucceeds = !state.recoveryNextReloadSucceeds; render(); return; }
    if (act === "recovery-reload") {
      if (state.recoveryNextReloadSucceeds) {
        state.recoveryMode = false;
        state.recoveryCloseModal = false;
        state.recoveryAttempts = 0;
        pushToast(`工作台重载成功，已精准回到原目标模块「${state.activeModule}」（K08）。`, "ok");
      } else {
        state.recoveryAttempts += 1;
        state.recoveryCloseModal = false;
        render();
      }
      return;
    }
    if (act === "recovery-request-close") { state.recoveryCloseModal = true; render(); return; }
    if (act === "recovery-close-keep") { state.recoveryCloseModal = false; render(); return; }
    if (act === "recovery-close-force") {
      state.recoveryMode = false;
      state.recoveryCloseModal = false;
      state.screen = "launch";
      pushToast("已执行「未确认保存，仍关闭」（模拟窗口关闭后重启至桌面启动页）。", "warn");
      return;
    }

    // ---- P2 Home Studio ----
    if (act === "home-task-filter") { state.home.taskFilter = val; render(); return; }
    if (act === "home-toggle-task") {
      const t = state.tasks.items.find((x) => x.id === val);
      if (t) {
        t.done = !t.done;
        state.home.kpiCompleted += t.done ? 1 : -1;
      }
      render();
      return;
    }
    if (act === "jump-task") { state.tasks.selectedId = val; navigateModule("tasks"); return; }
    if (act === "open-note") { state.notes.activeDocId = val; navigateModule("notes"); return; }
    if (act === "home-focus-toggle") {
      state.home.focusRunning = !state.home.focusRunning;
      if (focusTimerHandle) { clearInterval(focusTimerHandle); focusTimerHandle = null; }
      if (state.home.focusRunning) {
        focusTimerHandle = setInterval(() => {
          if (state.home.focusSeconds > 0) { state.home.focusSeconds -= 1; render(); }
        }, 1000);
      }
      render();
      return;
    }
    if (act === "home-focus-reset") {
      state.home.focusRunning = false;
      if (focusTimerHandle) { clearInterval(focusTimerHandle); focusTimerHandle = null; }
      state.home.focusSeconds = 25 * 60;
      render();
      return;
    }
    if (act === "home-start-custom") {
      state.home.customizing = true;
      state.home.draftCards = JSON.parse(JSON.stringify(state.home.cards));
      render();
      return;
    }
    if (act === "home-cancel-custom") {
      state.home.customizing = false;
      state.home.draftCards = null;
      pushToast("已取消看板自定义，原排序完好保留。", "info");
      return;
    }
    if (act === "home-save-custom") {
      state.home.cards = state.home.draftCards || state.home.cards;
      state.home.customizing = false;
      state.home.draftCards = null;
      pushToast("看板布局已保存，切走再回来将回读一致。", "ok");
      return;
    }
    if (act === "home-move-card") {
      const idx = Number(btn.dataset.idx);
      const dir = Number(btn.dataset.dir);
      const list = state.home.draftCards;
      if (list && idx + dir >= 0 && idx + dir < list.length) {
        const tmp = list[idx];
        list[idx] = list[idx + dir];
        list[idx + dir] = tmp;
        render();
      }
      return;
    }
    if (act === "home-toggle-card") {
      const c = (state.home.draftCards || state.home.cards).find((x) => x.id === val);
      if (c) c.enabled = !c.enabled;
      render();
      return;
    }
    if (act === "home-habit-toggle") {
      const c = state.home.cards.find((x) => x.id === "habit-card");
      if (c) { c.doneToday = !c.doneToday; c.streaks += c.doneToday ? 1 : -1; }
      render();
      return;
    }
    if (act === "home-sim-conflict") { state.home.revisionConflict = true; render(); return; }
    if (act === "home-resolve-conflict") { state.home.revisionConflict = false; pushToast("已加载最新 v4 看板修订。", "ok"); return; }
    if (act === "home-toggle-tasks-disabled") { state.home.tasksDisabledSimulated = !state.home.tasksDisabledSimulated; render(); return; }
    if (act === "home-toggle-stats-err") { state.home.statsError = !state.home.statsError; render(); return; }

    // ---- P3 Notes ----
    if (act === "notes-view-mode") { state.notes.viewMode = val; render(); return; }
    if (act === "notes-toggle-find") {
      state.notes.findOpen = !state.notes.findOpen;
      render();
      if (state.notes.findOpen) requestAnimationFrame(() => { const el = document.getElementById("notes-find-input"); if (el) el.focus(); });
      else restoreFocus("notes-editor-textarea");
      return;
    }
    if (act === "notes-find-nav") { state.notes.findIndex = Math.max(0, state.notes.findIndex + Number(btn.dataset.dir)); render(); return; }
    if (act === "notes-replace-one") {
      const doc = state.notes.docs.find((d) => d.id === state.notes.activeDocId);
      if (doc && state.notes.findQuery && state.notes.viewMode !== "read" && !state.faults.readOnly) {
        doc.content = doc.content.replace(state.notes.findQuery, state.notes.replaceQuery);
        doc.dirty = true;
        pushToast("已替换当前命中项（实时预览/源码可写态）。", "ok");
      }
      return;
    }
    if (act === "notes-save") {
      const doc = state.notes.docs.find((d) => d.id === state.notes.activeDocId);
      if (doc) { doc.dirty = false; state.notes.saveUnknown = false; pushToast(`已保存「${doc.title}」并校验落盘回读。`, "ok"); }
      return;
    }
    if (act === "notes-sim-unknown") { state.notes.saveUnknown = true; render(); return; }
    if (act === "notes-verify-save") { state.notes.saveUnknown = false; pushToast("已回读远端修订，确认上次写入已落盘且内容一致。", "ok"); return; }
    if (act === "notes-new-folder") { pushToast("已新建子目录（只读模式下此按钮已按 canCreate 禁用）。", "ok"); return; }
    if (act === "notes-remove-tag") {
      const doc = state.notes.docs.find((d) => d.id === state.notes.activeDocId);
      if (doc) doc.tags = doc.tags.filter((t) => t !== val);
      render();
      return;
    }
    if (act === "notes-convert-utf8") {
      const doc = state.notes.docs.find((d) => d.id === state.notes.activeDocId);
      if (doc) { doc.encodingIssue = null; doc.dirty = true; pushToast("已安全转换为 UTF-8，现可编辑并保存。", "ok"); }
      return;
    }
    if (act === "notes-normalize-lf") {
      const doc = state.notes.docs.find((d) => d.id === state.notes.activeDocId);
      if (doc) { doc.mixedEol = false; doc.content = doc.content.replace(/\r\n/g, "\n"); doc.dirty = true; pushToast("已统一换行符为 LF。", "ok"); }
      return;
    }
    if (act === "notes-select-sample") {
      state.lastEditorSelection = "隐藏文档不得影响可见文档的 BM25 词频";
      const ta = document.getElementById("notes-editor-textarea");
      if (ta) { ta.focus(); ta.setSelectionRange(10, 28); }
      pushToast("已预设选区！现在点击顶栏应用菜单或 + 快捷新建，可验证选区不丢失。", "info");
      return;
    }
    if (act === "notes-add-ann") {
      const doc = state.notes.docs.find((d) => d.id === state.notes.activeDocId);
      if (doc) doc.annotations.push({ id: `ann-${Date.now()}`, quote: "新增批注摘录", note: "测试单点直接删除批注" });
      render();
      return;
    }
    if (act === "notes-del-ann") {
      const doc = state.notes.docs.find((d) => d.id === state.notes.activeDocId);
      if (doc) doc.annotations = doc.annotations.filter((a) => a.id !== val);
      pushToast("已单击直接删除批注（不弹多余确认框）。", "info");
      return;
    }
    if (act === "notes-row-menu") {
      const rect = btn.getBoundingClientRect();
      const vpRect = document.getElementById("proto-viewport").getBoundingClientRect();
      const doc = state.notes.docs.find((d) => d.id === val);
      focusReturnId = btn.id || "btn-notes-find";
      state.actionMenu = {
        x: Math.min(rect.left - vpRect.left, vpRect.width - 230),
        y: Math.min(rect.bottom - vpRect.top + 4, vpRect.height - 160),
        items: [
          { label: "0ms 同步：打开二级重命名弹窗", hint: "测焦点交接", run: () => {
            state.activeModal = { kind: "secondary-rename", docId: doc.id, title: doc.title };
            requestAnimationFrame(() => { const inp = document.getElementById("secondary-rename-input"); if (inp) inp.focus(); });
          }},
          { label: "0ms 同步：标记为脏稿", hint: "测 4 槽保活", run: () => { doc.dirty = true; pushToast("0ms 同步派发完成：已标为未保存。", "ok"); }},
        ],
      };
      render();
      return;
    }

    // ---- P6-A Safe ----
    if (act === "safe-lock") { lockSafeSync(); render(); return; }
    if (act === "safe-unlock") {
      const pw = document.getElementById("safe-unlock-pw");
      if (!pw || pw.value !== "huhu2026") { pushToast("主密码错误（测试口令 huhu2026），不播放开锁动画。", "danger"); return; }
      state.safe.unlocked = true;
      state.safe.lateDetailMsg = "";
      render();
      return;
    }
    if (act === "safe-sim-late-detail") {
      state.safe.lateDetailMsg = `已按代次校验拦截：锁前（代次 #${state.safe.generation - 1}）晚到的明文详情响应已丢弃，绝不复现明文（M02）！`;
      render();
      return;
    }
    if (act === "safe-sim-corrupt") { state.safe.corruptOrLegacyMode = true; render(); return; }
    if (act === "safe-exit-corrupt") { state.safe.corruptOrLegacyMode = false; render(); return; }
    if (act === "safe-select") { state.safe.selectedId = val; state.safe.showSecret = false; render(); return; }
    if (act === "safe-toggle-reveal") { state.safe.showSecret = !state.safe.showSecret; render(); return; }
    if (act === "safe-gen-pw") {
      const entry = state.safe.entries.find((e) => e.id === state.safe.selectedId);
      if (entry) {
        entry.secret = `Huhu!${Math.random().toString(36).slice(2, 7).toUpperCase()}#${Math.floor(1000 + Math.random() * 9000)}`;
        state.safe.showSecret = true;
        pushToast("已生成高熵密码（仅模拟写入测试条目）。", "ok");
      }
      return;
    }
    if (act === "safe-copy-deny-toggle") { state.safe.copyDenied = !state.safe.copyDenied; render(); return; }
    if (act === "safe-copy-secret") {
      if (state.safe.copyDenied) { pushToast("剪贴板写入被系统拒绝（未显示虚假成功）。", "danger"); return; }
      if (safeClipTimerHandle) clearInterval(safeClipTimerHandle);
      if (state.host === "desktop") {
        state.safe.copyCountdown = 30;
        safeClipTimerHandle = setInterval(() => {
          state.safe.copyCountdown -= 1;
          if (state.safe.copyCountdown <= 0) {
            clearInterval(safeClipTimerHandle);
            safeClipTimerHandle = null;
            pushToast("桌面 30s 串行定时到期：剪贴板密码已自动清空。", "info");
          } else render();
        }, 1000);
        pushToast("已模拟复制（桌面端启动 30s 自动清空倒计时）。", "ok");
      } else {
        pushToast("已模拟复制（Web 宿主如实提示：请用完后手动清空剪贴板）。", "warn");
      }
      return;
    }
    if (act === "safe-web-clear-clip") { state.safe.copyCountdown = 0; pushToast("已执行 Web 手动清空模拟剪贴板。", "ok"); return; }
    if (act === "safe-change-master-pw") {
      const p1 = (document.getElementById("safe-new-pw1") || {}).value || "";
      const p2 = (document.getElementById("safe-new-pw2") || {}).value || "";
      if (p1.length < 10) state.safe.masterPwNotice = "新主密码长度不足 10 位，已阻止修改。";
      else if (p1 !== p2) state.safe.masterPwNotice = "两次输入的新主密码不一致，已阻止修改（B3 双框保护）！";
      else state.safe.masterPwNotice = "校验通过：主密码已安全更新（测试模拟）。";
      render();
      return;
    }

    // ---- P6-A Tasks (M05) ----
    if (act === "tasks-select") { state.tasks.selectedId = val; render(); return; }
    if (act === "task-create-manual") {
      const title = state.tasks.newDraftTitle.trim();
      if (!title) { pushToast("请先输入新任务标题再手动提交。", "warn"); return; }
      const nt = { id: `t-${Date.now()}`, title, priority: "中", due: "2026-12-29", done: false, version: 1, today: true, body: "经用户主动确认新建的任务。" };
      state.tasks.items.unshift(nt);
      state.tasks.selectedId = nt.id;
      state.tasks.newDraftTitle = "";
      pushToast(`已手动新建任务「${nt.title}」（v1）。`, "ok");
      return;
    }
    if (act === "tasks-sim-conflict") { state.tasks.conflictOpen = true; render(); return; }
    if (act === "task-conflict-copy") { pushToast("已复制本地冲突内容至抢救缓冲区。", "ok"); return; }
    if (act === "task-conflict-cancel") { state.tasks.conflictOpen = false; pushToast("已取消离开并留在当前任务编辑页。", "info"); return; }
    if (act === "task-conflict-resubmit") {
      const it = state.tasks.items.find((x) => x.id === state.tasks.selectedId);
      if (it) it.version = state.tasks.conflictServerVersion + 1;
      state.tasks.conflictOpen = false;
      pushToast(`已基于最新 v${state.tasks.conflictServerVersion} 成功重新提交为 v${it.version}！`, "ok");
      return;
    }
    if (act === "tasks-sim-offline-flow") {
      state.tasks.offlineBuffered = true;
      state.tasks.pendingIntentKey = `task.update.t-101.ik-${Date.now().toString().slice(-4)}`;
      pushToast("已模拟断线编辑留稿并产生未决 intentKey；如在 Web 宿主可切换身份验证旧稿隐藏，切回原身份后点击回查！", "warn", null, 5500);
      return;
    }
    if (act === "tasks-check-intent") {
      state.tasks.offlineBuffered = false;
      state.tasks.pendingIntentKey = null;
      state.tasks.conflictOpen = true;
      pushToast("原身份重连回查完成：先按原 intentKey 确认未决写入结果，并展开与最新 v4 版本的对照！", "ok", null, 5500);
      return;
    }
    if (act === "tasks-switch-web-id") {
      state.webAuth.identity = state.webAuth.identity === "alice" ? "bob" : "alice";
      pushToast(`已切换 Web 身份为 ${state.webAuth.identity}：另一身份的浏览器草稿已严格隔离隐藏（M05）。`, "info");
      return;
    }

    // ---- P6-A Ledger (Q8-A/B/C & B9 5s cross-page undo) ----
    if (act === "ledger-dataset") { state.ledger.datasetMode = val; render(); return; }
    if (act === "ledger-toggle-git") { state.ledger.gitSyncOptIn = !state.ledger.gitSyncOptIn; state.versioning.includeLedgerRecords = state.ledger.gitSyncOptIn; render(); return; }
    if (act === "ledger-sim-import-interrupt") { state.ledger.importInterrupted = !state.ledger.importInterrupted; render(); return; }
    if (act === "ledger-rebuild-index") {
      state.ledger.derivedIndexPresent = false;
      pushToast("已清空 .huhu/cache/ledger.sqlite 并从唯一真源 state.json 重建：余额与 2 条附件 100% 一致回读！", "ok");
      return;
    }
    if (act === "ledger-add-record") {
      state.ledger.records.unshift({ id: `lr-${Date.now()}`, date: "2026-12-22", title: "新增原型测试账目", category: "研发支出", amount: -128.0, version: 1, hasAttachment: false });
      pushToast("已新增记录并完成真源回读（KPI 余额已联动更新）。", "ok");
      return;
    }
    if (act === "ledger-delete-one") { startLedgerSingleDelete(val, false); return; }
    if (act === "ledger-del-conflict-test") {
      if (state.ledger.records.length) startLedgerSingleDelete(state.ledger.records[0].id, true);
      pushToast("已启动带版本冲突注入的 5 秒单删测试：等待到期将拒绝过期删除并恢复记录！", "warn");
      return;
    }
    if (act === "ledger-undo-delete") { undoLedgerPendingDelete(); return; }
    if (act === "ledger-settle-now") { finalizeLedgerPendingDelete(); return; }

    // ---- P6-A Plugins (K06) ----
    if (act === "plugins-sim-mode") { state.plugins.simulateNext = val; render(); return; }
    if (act === "plugin-toggle") {
      const pl = state.plugins.items.find((x) => x.id === val);
      if (!pl) return;
      const mode = state.plugins.simulateNext;
      const nextDesired = !pl.desiredEnabled;
      if (mode === "save-fail") {
        // K06: ONLY roll back switch when saving desiredEnabled itself fails!
        pl.error = "保存 desiredEnabled 失败（磁盘/权限错误），开关已准确回退。";
        pushToast(`${pl.name}：保存选择失败，开关已回退。`, "danger");
        return;
      }
      if (mode === "start-fail" && nextDesired) {
        // K06: desiredEnabled saved = true, runtime start failed -> KEEP SWITCH ON + Retry Start!
        pl.desiredEnabled = true;
        pl.runtime = "failed";
        pl.error = "启用选择已保存（desiredEnabled=true），但插件启动失败；开关保持打开，可点击“重试启动”。";
        pushToast(`${pl.name}：选择已保存但启动失败（开关按 K06 保持打开）！`, "warn");
        return;
      }
      if (mode === "unknown") {
        pl.runtime = "unknown";
        pl.error = "请求超时，写入结果未知：请先点击“重读状态”核实真实启用与运行态。";
        pushToast(`${pl.name}：结果未知，待重读核实。`, "warn");
        return;
      }
      pl.desiredEnabled = nextDesired;
      pl.runtime = nextDesired ? (pl.digestChanged ? "blocked-digest" : "running") : "stopped";
      pl.error = pl.digestChanged && nextDesired ? "包摘要已变更，须重新信任后才能启动" : null;
      render();
      return;
    }
    if (act === "plugin-retry-start") {
      const pl = state.plugins.items.find((x) => x.id === val);
      if (pl) { pl.runtime = "running"; pl.error = null; pushToast(`${pl.name} 重试启动成功！`, "ok"); }
      return;
    }
    if (act === "plugin-reread") {
      const pl = state.plugins.items.find((x) => x.id === val);
      if (pl) { pl.runtime = pl.desiredEnabled ? "running" : "stopped"; pl.error = null; pushToast(`${pl.name} 已重读真实状态：${pl.runtime}。`, "info"); }
      return;
    }
    if (act === "plugin-retrust") {
      const pl = state.plugins.items.find((x) => x.id === val);
      if (pl) { pl.digestChanged = false; pl.runtime = "running"; pl.error = null; pushToast(`${pl.name} 新摘要已重新信任并独立进程启动。`, "ok"); }
      return;
    }

    // ---- P6-A Automations ----
    if (act === "auto-toggle-pause") {
      const pl = state.automations.plans.find((x) => x.id === val);
      if (pl) {
        pl.status = pl.status === "paused" ? "active" : "paused";
        pushToast(pl.status === "paused" ? `已行内暂停「${pl.currentName}」（5s 内可再次点击恢复）。` : `已恢复「${pl.currentName}」。`, "info");
      }
      return;
    }
    if (act === "auto-reject-term") {
      const pl = state.automations.plans.find((x) => x.id === val);
      if (pl) {
        pl.status = "blocked";
        pl.blockedReason = "终端审批已被用户显式拒绝（命令未执行，已入审计记录）。";
        state.automations.history.unshift({ id: `h-${Date.now()}`, planId: pl.id, historicalPlanName: pl.currentName, result: "已拒绝 · 终端审批未通过", time: "刚刚" });
        pushToast("已拒绝终端审批，未执行命令。", "warn");
      }
      return;
    }
    if (act === "auto-jump-source") {
      const pl = state.automations.plans.find((x) => x.id === val);
      if (!pl) return;
      if (pl.sourceRevoked) {
        pushToast("上游来源权限已撤销：已保留受控来源回读摘要，不伪造被撤文档内容（M05）。", "warn");
      } else if (pl.sourceId.startsWith("t-")) {
        state.tasks.selectedId = pl.sourceId; navigateModule("tasks");
      } else {
        state.notes.activeDocId = pl.sourceId; navigateModule("notes");
      }
      return;
    }

    // ---- P6-B Mail (K06) ----
    if (act === "mail-select") { state.mail.selectedMsgId = val; render(); return; }
    if (act === "mail-fetch-oversized") {
      const msg = state.mail.messages.find((x) => x.id === val);
      if (msg) { msg.fetched = true; pushToast("3.4 MiB 大信正文已按需拉取完成（B2）。", "ok"); }
      return;
    }
    if (act === "mail-sim-backfill") {
      pushToast("旧信回扫完成：归入历史列表，0 假新信未读通知，铃铛 0 摆动。", "info");
      return;
    }
    if (act === "mail-toggle-auth") { state.mail.authCancelled = !state.mail.authCancelled; render(); return; }
    if (act === "mail-resize-pane") { state.mail.paneWidth = state.mail.paneWidth === 300 ? 360 : 300; state.mail.paneWidthDirty = true; render(); return; }
    if (act === "mail-send") {
      if (btn.dataset.mode === "unknown") {
        state.mail.sendState = "unknown";
        state.mail.outboxOpId = null;
        pushToast("发信响应丢失（状态未知）：已锁定盲目重发，请按原 draftId+revision 回查 outbox！", "warn");
      } else {
        state.mail.sendState = "committed";
        state.mail.outboxOpId = "op-mail-9821";
        state.mail.draftDirty = false;
        pushToast("邮件已按双轨（安全 HTML + 纯文本含 href 回退）发送成功！", "ok");
      }
      return;
    }
    if (act === "mail-query-outbox") {
      state.mail.sendState = btn.dataset.outcome;
      state.mail.outboxOpId = "op-mail-recovered-4410";
      if (btn.dataset.outcome === "committed") state.mail.draftDirty = false;
      render();
      return;
    }

    // ---- P6-B HomeCLI & SSH ----
    if (act === "homecli-toggle-machine") { state.homecli.machineAvailable = !state.homecli.machineAvailable; render(); return; }
    if (act === "homecli-toggle-observer") { state.homecli.observerMode = !state.homecli.observerMode; render(); return; }
    if (act === "homecli-run") { state.homecli.logs.push(`$ ${state.homecli.launchDraft}`, "[ok] executed in isolated HomeCLI space."); render(); return; }
    if (act === "homecli-answer") {
      state.homecli.logs.push(`[approval] user selected: ${val}`);
      state.homecli.pendingQuestion = null;
      render();
      return;
    }
    if (act === "ssh-switch-host") {
      state.ssh.activeHostId = val;
      state.ssh.sftpScrollTop = 0;
      state.ssh.selectedSftpId = `${val}-f-0`;
      render();
      return;
    }
    if (act === "ssh-trust-host") {
      const h = state.ssh.hosts.find((x) => x.id === val);
      if (h) h.trusted = true;
      pushToast(`已信任主机指纹 ${h.fingerprint} 并建立 SSH 连接。`, "ok");
      return;
    }
    if (act === "ssh-toggle-popout") { state.ssh.popoutOpen = !state.ssh.popoutOpen; render(); return; }
    if (act === "ssh-select-file") { state.ssh.selectedSftpId = val; render(); return; }
    if (act === "ssh-scroll-to-4200") { state.ssh.sftpScrollTop = 4200 * 32; state.ssh.selectedSftpId = `${state.ssh.activeHostId}-f-4200`; render(); return; }
    if (act === "ssh-file-menu") {
      const rect = btn.getBoundingClientRect();
      const vpRect = document.getElementById("proto-viewport").getBoundingClientRect();
      state.actionMenu = {
        x: Math.min(rect.left - vpRect.left - 140, vpRect.width - 230),
        y: Math.min(rect.bottom - vpRect.top + 4, vpRect.height - 130),
        items: [
          { label: "加入当前主机本地书签", hint: "换主机隔离", run: () => {
            const h = state.ssh.activeHostId;
            if (!state.ssh.bookmarks[h].includes(`/custom/${val}`)) state.ssh.bookmarks[h].push(`/custom/${val}`);
            pushToast(`已写入 ${h} 本地书签（不跨主机、不随 Git 外发）。`, "ok");
          }},
          { label: "选为 SFTP 传输目标", run: () => { state.ssh.transfer.fileName = `${val}.tar.zst`; pushToast("已设为传输队列目标。", "info"); }},
        ],
      };
      render();
      return;
    }
    if (act === "ssh-transfer-start" || act === "ssh-transfer-resume") {
      const tr = state.ssh.transfer;
      if (act === "ssh-transfer-resume") tr.resumedOffset = tr.sentBytes;
      tr.stage = "transferring";
      if (sshTransferHandle) clearInterval(sshTransferHandle);
      sshTransferHandle = setInterval(() => {
        if (tr.stage !== "transferring") { clearInterval(sshTransferHandle); return; }
        tr.sentBytes = Math.min(tr.totalBytes, tr.sentBytes + 6 * 1024 * 1024);
        if (tr.sentBytes >= tr.totalBytes) {
          tr.stage = "done";
          clearInterval(sshTransferHandle);
          pushToast("SFTP 字节传输与哈希校验完成（matrix-check）。", "ok");
        } else render();
      }, 280);
      render();
      return;
    }
    if (act === "ssh-transfer-interrupt") {
      if (sshTransferHandle) clearInterval(sshTransferHandle);
      state.ssh.transfer.stage = "interrupted";
      pushToast("SFTP 传输模拟中断，已保留偏移供断点续传。", "warn");
      return;
    }
    if (act === "ssh-transfer-reset") {
      if (sshTransferHandle) clearInterval(sshTransferHandle);
      state.ssh.transfer.sentBytes = 0; state.ssh.transfer.resumedOffset = 0; state.ssh.transfer.stage = "idle";
      render();
      return;
    }

    // ---- P6-B MCP ----
    if (act === "mcp-tab") { state.mcp.activeTab = val; render(); return; }
    if (act === "mcp-oauth-cancel") { state.mcp.oauthState = state.mcp.oauthState === "cancelled" ? "authorized" : "cancelled"; pushToast(state.mcp.oauthState === "cancelled" ? "OAuth 授权已取消，可安全重登。" : "OAuth 重登授权成功。", "info"); return; }
    if (act === "mcp-toggle-delegation") { state.mcp.delegationExpired = !state.mcp.delegationExpired; render(); return; }
    if (act === "mcp-mutate-config") {
      const src = state.mcp.sources[0];
      src.revision += 1;
      src.configFingerprint = `cfg:sha256:rev${src.revision}f9e`;
      pushToast("外部来源配置指纹已变更：旧授权立即失效，须核对新指纹重新授权（M03）！", "warn");
      return;
    }
    if (act === "mcp-reauthorize") {
      const src = state.mcp.sources[0];
      src.authorizedFingerprint = src.configFingerprint;
      pushToast("已核对最新来源修订与配置指纹，重新授权完成。", "ok");
      return;
    }

    // ---- P6-B Versioning & Backup ----
    if (act === "ver-toggle") { state.versioning[val] = !state.versioning[val]; render(); return; }
    if (act === "ver-sync-preview") { pushToast("已按用户显式勾选范围模拟完成 Git 推送（跳过全部本机路径与秘密，K02）。", "ok"); return; }
    if (act === "ver-sync-cancel") {
      state.versioning.includeLedgerRecords = false;
      state.versioning.includeLedgerAttachments = false;
      state.versioning.includeMcpPortable = false;
      pushToast("已取消同步并复原默认安全范围（账本与 MCP 均未勾选）。", "info");
      return;
    }
    if (act === "ver-restore") {
      const h = state.versioning.history.find((x) => x.ver === val);
      if (h && h.tombstone) { pushToast("遗忘墓碑拦截：禁止还原已被合规遗忘的文档（M08）！", "danger"); return; }
      state.versioning.lastRestoredVer = `${val}（已受控还原并校验版本）`;
      pushToast(`已受控还原至 ${val}，二进制与运行日志未受污染。`, "ok");
      return;
    }
    if (act === "ver-pkg-export") {
      state.versioning.pkgTransfer.progress = 100;
      state.versioning.pkgTransfer.stage = "done";
      pushToast("流式导出 .huhu 包完成（严格排除 PlanDatabase，遵循 K10）。", "ok");
      return;
    }
    if (act === "ver-pkg-import-collision") {
      pushToast("导入保护：目标目录已存在同名资料库，已拒绝覆盖并保留原目录！", "danger");
      return;
    }

    // ---- Settings & Health ----
    if (act === "engine-toggle-crash") {
      state.engineState = state.engineState === "ready" ? "stopped" : "ready";
      pushToast(state.engineState === "ready" ? "已通过宿主回调重启引擎。" : "模拟桌面引擎停止（顶栏/设置出现重启引擎入口）。", state.engineState === "ready" ? "ok" : "danger");
      return;
    }
  });

  // Input & Change Handlers
  root.addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "cmd-input") {
      if (!state.cmdComposing) runCommandQuery(t.value, 50);
      return;
    }
    const act = t.dataset.action;
    if (act === "notes-find-input") { state.notes.findQuery = t.value; state.notes.findIndex = 0; render(); }
    else if (act === "notes-replace-input") { state.notes.replaceQuery = t.value; }
    else if (act === "notes-tag-input") { state.notes.tagInput = t.value; }
    else if (act === "notes-edit-content") {
      const doc = state.notes.docs.find((d) => d.id === state.notes.activeDocId);
      if (doc) { doc.content = t.value; doc.dirty = true; }
    } else if (act === "task-new-draft-title") { state.tasks.newDraftTitle = t.value; }
    else if (act === "auto-history-search") { state.automations.historySearch = t.value; render(); }
    else if (act === "mail-local-search") { state.mail.localSearch = t.value; }
    else if (act === "mail-edit-bold") { state.mail.draftBodyBold = t.value; state.mail.draftDirty = true; }
    else if (act === "mail-edit-href") { state.mail.draftLinkHref = t.value; state.mail.draftDirty = true; }
    else if (act === "homecli-draft-input") { state.homecli.launchDraft = t.value; }
  });

  root.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.action === "change-web-identity") {
      state.webAuth.identity = t.value;
      render();
    }
  });

  // Existing Task Controlled Blur-Save + Revocation Reject (M05)
  root.addEventListener("focusout", (e) => {
    const act = e.target && e.target.dataset && e.target.dataset.action;
    if (act === "task-blur-save-title" || act === "task-blur-save-body") {
      if (state.faults.readOnly) return;
      if (state.faults.revoked) {
        pushToast("已有任务失焦写回被拒：当前权限已被撤销（M05 撤权拒写保护）！", "danger");
        return;
      }
      const it = state.tasks.items.find((x) => x.id === state.tasks.selectedId);
      if (!it) return;
      const changed = act === "task-blur-save-title" ? it.title !== e.target.value : it.body !== e.target.value;
      if (changed) {
        if (act === "task-blur-save-title") it.title = e.target.value;
        else it.body = e.target.value;
        it.version += 1;
        pushToast(`已有任务失焦受控保存成功（推进至 v${it.version}）。`, "ok");
      }
    }
  });

  // IME Composition Guard
  root.addEventListener("compositionstart", (e) => {
    if (e.target && e.target.id === "cmd-input") state.cmdComposing = true;
  });
  root.addEventListener("compositionend", (e) => {
    if (e.target && e.target.id === "cmd-input") {
      state.cmdComposing = false;
      runCommandQuery(e.target.value, 50);
    }
  });

  // Global Keyboard Manager (Mod+K yield priority, Mod+F inline find, Mod+S save, Enter, Esc topmost stack)
  document.addEventListener("keydown", (e) => {
    if (e.isComposing || state.cmdComposing) return; // IME guard!

    // Enter to add Notes inline tag
    if (e.key === "Enter" && e.target && e.target.dataset && e.target.dataset.action === "notes-tag-input") {
      const doc = state.notes.docs.find((d) => d.id === state.notes.activeDocId);
      const val = e.target.value.trim();
      if (doc && val && !doc.tags.includes(val)) {
        doc.tags.push(val);
        state.notes.tagInput = "";
        render();
      }
      return;
    }

    // CommandPalette arrow nav & Enter
    if (state.cmdOpen && e.target && e.target.id === "cmd-input") {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.cmdSelectedIdx = Math.min(Math.max(0, state.cmdResults.length - 1), state.cmdSelectedIdx + 1);
        render();
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        state.cmdSelectedIdx = Math.max(0, state.cmdSelectedIdx - 1);
        render();
        return;
      }
      if (e.key === "Enter" && state.cmdResults[state.cmdSelectedIdx]) {
        e.preventDefault();
        const item = state.cmdResults[state.cmdSelectedIdx];
        state.cmdOpen = false;
        if (item.run) item.run();
        render();
        return;
      }
    }

    // Mod+K priority chain (M06: IME -> top modal -> local editor/mail -> global CommandPalette)
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (state.activeModal || state.tourOpen || state.vaultSwitchOpen || state.recoveryMode) return;
      const localScope = e.target && e.target.dataset && e.target.dataset.localModk;
      if (localScope) {
        pushToast(`Mod+K 已由局部作用域优先消费（${localScope === "editor-link" ? "知识库编辑器插入链接" : "邮件列表内搜"}），未越权抢占全局命令面板（M06）。`, "info");
        return;
      }
      if (state.screen === "workbench") {
        focusReturnId = (document.activeElement && document.activeElement.id) || "btn-open-cmd";
        state.cmdOpen = !state.cmdOpen;
        if (state.cmdOpen) {
          state.cmdResults = computeCommandResults(state.cmdQuery);
          render();
          requestAnimationFrame(() => { const inp = document.getElementById("cmd-input"); if (inp) inp.focus(); });
        } else {
          render();
          restoreFocus("btn-open-cmd");
        }
      }
      return;
    }

    // Mod+F in Notes -> unified inline find bar across all 3 views + read-only
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && state.screen === "workbench" && state.activeModule === "notes") {
      e.preventDefault();
      state.notes.findOpen = true;
      render();
      requestAnimationFrame(() => { const el = document.getElementById("notes-find-input"); if (el) el.focus(); });
      return;
    }

    // Mod+S in Notes -> save doc
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && state.screen === "workbench" && state.activeModule === "notes") {
      e.preventDefault();
      if (!state.faults.readOnly) {
        const doc = state.notes.docs.find((d) => d.id === state.notes.activeDocId);
        if (doc) { doc.dirty = false; pushToast(`已通过 Mod+S 保存「${doc.title}」。`, "ok"); }
      }
      return;
    }

    // Esc closes ONLY topmost layer and returns focus accurately!
    if (e.key === "Escape") {
      if (state.recoveryCloseModal) { state.recoveryCloseModal = false; render(); return; }
      if (state.activeModal) { state.activeModal = null; render(); restoreFocus(); return; }
      if (state.actionMenu) { state.actionMenu = null; render(); restoreFocus(); return; }
      if (state.cmdOpen) { state.cmdOpen = false; render(); restoreFocus("btn-open-cmd"); return; }
      if (state.islandOpen) { state.islandOpen = false; render(); restoreFocus("btn-island-pill"); return; }
      if (state.tourOpen) { state.tourOpen = false; render(); restoreFocus(); return; }
      if (state.vaultSwitchOpen) { state.vaultSwitchOpen = false; render(); restoreFocus("btn-vault-switch"); return; }
      if (state.appMenuOpen || state.quickAddOpen) { state.appMenuOpen = false; state.quickAddOpen = false; render(); return; }
      if (state.railOpen) { state.railOpen = false; render(); restoreFocus("btn-rail-toggle"); return; }
      if (state.activeModule === "notes" && state.notes.findOpen) { state.notes.findOpen = false; render(); restoreFocus("notes-editor-textarea"); return; }
    }
  });

  window.addEventListener("resize", () => syncAllSegmentedPlates(root));
  window.__HUHU_PROTO_STATE__ = () => state; // read-only inspection hook for Playwright walkthrough

  render();
})();
