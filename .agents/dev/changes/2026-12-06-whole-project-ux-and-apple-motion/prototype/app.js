/* ============================================================================
 * Prototype App Orchestrator:
 * - Authentic Huhu Shell (Titlebar, 56px Rail, CrossfadeSwitch, Statusbar)
 * - Global CommandPalette (Mod+K: stale-while-revalidate + 1-char CJK)
 * - Global QuickCapture (Mod+Shift+N: preserves draft on Esc/Cancel + toast)
 * - Clean Instant Vault Switch vs Dirty Guard (zero full-page reload)
 * - Review Console (Theme, Mode, Density, Viewport, Slow-Mo 0.25x, Reduced, Compare)
 * ============================================================================ */
(function () {
  const { esc, state, listeners, emit, resetAll, motionMs, pushToast, openDialog, closeDialog, openDrawer, closeDrawer, bindDrawerSwipe, showPopover, closePopover, syncAllSegmented } = window.HUHU;
  const I = window.huIcon;

  const SCENES = [
    { id: "motion-lab", label: "动效实验室", icon: "Sparkles", group: "main" },
    { id: "home", label: "首页总览", icon: "House", group: "main" },
    { id: "tasks", label: "任务", icon: "ListTodo", group: "main" },
    { id: "notes", label: "知识与笔记", icon: "NotebookPen", group: "main" },
    { id: "inbox", label: "收件箱", icon: "Inbox", group: "main" },
    { id: "automations", label: "自动化计划", icon: "CalendarClock", group: "main" },
    { id: "mail-ledger", label: "邮件与账本", icon: "Mail", group: "main" },
    { id: "ops-suite", label: "保险箱与运维", icon: "ShieldCheck", group: "system" },
    { id: "settings", label: "系统设置", icon: "Settings2", group: "system" },
  ];

  const ALL_VIEWS = () => ({ ...window.HUHU_VIEWS_CORE, ...window.HUHU_VIEWS_MODULES });

  /* ---- CrossfadeSwitch 面板切换引擎（无 0.055 极端缩放，支持中途打断接续） ---- */
  let switchToken = 0;
  function switchScene(nextId, opts = {}) {
    const main = document.getElementById("wb-main");
    if (!main) return;
    const prevId = state.activeScene;
    const isSame = prevId === nextId && !opts.force;
    state.activeScene = nextId;
    renderRail();
    renderTitlebar();

    const oldPane = main.querySelector(".wb-pane.is-active");
    if (isSame && oldPane) {
      ALL_VIEWS()[nextId]?.(oldPane);
      return;
    }

    const token = ++switchToken;
    const newPane = document.createElement("div");
    newPane.className = "wb-pane is-active";
    newPane.dataset.scene = nextId;
    ALL_VIEWS()[nextId]?.(newPane);
    main.appendChild(newPane);

    if (oldPane) {
      oldPane.classList.remove("is-active");
      oldPane.classList.add("is-leaving");
      oldPane.setAttribute("inert", "");
      oldPane.setAttribute("aria-hidden", "true");

      const dur = motionMs(200);
      const fromScale = opts.fromRail && !state.reduced ? 0.975 : 1;
      const fromY = !opts.fromRail && !state.reduced ? 4 : 0;

      const aIn = newPane.animate(
        [
          { opacity: 0, transform: `translateY(${fromY}px) scale(${fromScale})` },
          { opacity: 1, transform: "translateY(0) scale(1)" },
        ],
        { duration: dur, easing: state.reduced ? "ease-out" : "cubic-bezier(0.16, 1, 0.3, 1)" }
      );
      const aOut = oldPane.animate([{ opacity: parseFloat(getComputedStyle(oldPane).opacity) || 1 }, { opacity: 0 }], {
        duration: motionMs(140),
        easing: "ease-out",
        fill: "forwards",
      });
      Promise.allSettled([aIn.finished, aOut.finished]).then(() => {
        oldPane.remove();
        if (switchToken === token) syncAllSegmented(newPane);
      });
    } else {
      syncAllSegmented(newPane);
    }
  }

  function createUntitledNoteAndOpen() {
    const n = {
      id: "note-" + Date.now(),
      title: "",
      folder: "收件箱",
      body: "",
      relatedTaskId: "t1",
      updated: "刚刚",
    };
    state.notes.unshift(n);
    state.notesView = "all";
    state.notesSelectedId = n.id;
    switchScene("notes", { force: true });
    requestAnimationFrame(() => document.getElementById("notes-title-input")?.focus());
    pushToast("已一键新建笔记（零弹窗直达写作）", "success");
  }

  /* ---- 左侧 56px 功能栏 + 窄屏抽屉 ---- */
  function renderRail() {
    const rail = document.getElementById("wb-rail");
    if (!rail) return;
    const inboxPending = state.inboxItems.filter((i) => i.status === "pending").length;
    const mainItems = SCENES.filter((s) => s.group === "main");
    const sysItems = SCENES.filter((s) => s.group === "system");
    const btnHtml = (s) => `
      <button type="button" class="wb-rail-btn" data-rail="${s.id}" aria-label="${esc(s.label)}" title="${esc(s.label)}" ${state.activeScene === s.id ? 'aria-current="page"' : ""}>
        ${I(s.icon, 18)}
        ${s.id === "inbox" ? `<span class="wb-rail-dot ${inboxPending === 0 ? "is-empty" : ""}"></span>` : ""}
      </button>
    `;
    rail.innerHTML = `${mainItems.map(btnHtml).join("")}<div class="wb-rail-sep"></div>${sysItems.map(btnHtml).join("")}`;
    rail.querySelectorAll("[data-rail]").forEach((b) =>
      b.addEventListener("click", () => switchScene(b.dataset.rail, { fromRail: true }))
    );
  }

  function openMobileNavDrawer() {
    openDrawer({
      side: "left",
      title: "工作台导航",
      bodyHtml: `<div style="display:flex;flex-direction:column;gap:3px">
        ${SCENES.map(
          (s) => `<button type="button" class="hu-menu-item" data-mnav="${s.id}" style="${state.activeScene === s.id ? "background:var(--accent-soft);color:var(--accent-text);font-weight:600" : ""}">${I(s.icon, 16)} ${esc(s.label)}</button>`
        ).join("")}
      </div>`,
      footHtml: `<span style="font-size:11.5px;color:var(--muted)">提示：向左拖动此抽屉可直接跟手滑出关闭</span>`,
      onMount: (panel) => {
        panel.querySelectorAll("[data-mnav]").forEach((b) =>
          b.addEventListener("click", () => {
            closeDrawer();
            switchScene(b.dataset.mnav);
          })
        );
      },
    });
  }

  /* ---- 标题栏（Web 端无假下拉箭头；无常驻版本徽标；主题快切乐观生效） ---- */
  function renderTitlebar() {
    const hostVaultSlot = document.getElementById("wb-vault-slot");
    const unread = state.notifications.filter((n) => !n.read).length;
    const isWeb = state.hostKind === "web" || state.viewport === "390" || state.viewport === "320";

    if (hostVaultSlot) {
      if (isWeb && !state.compareBefore) {
        // Web/H5 优化后：静态纯标题，绝无不可点击的假下拉箭头（P2/P8）
        hostVaultSlot.innerHTML = `<span class="wb-vault-static" title="Web 会话当前资料库">${I("Folder", 13)} ${esc(state.vaultName)}</span>`;
      } else if (isWeb && state.compareBefore) {
        hostVaultSlot.innerHTML = `<span class="wb-vault-static" style="color:var(--warning-text)" title="旧版问题：带不可点的假箭头">${I("Folder", 13)} ${esc(state.vaultName)} ${I("ChevronDown", 12)}</span>`;
      } else {
        hostVaultSlot.innerHTML = `<button type="button" class="wb-vault-btn" id="wb-vault-btn" aria-haspopup="menu">${I("Folder", 13)} <span>${esc(state.vaultName)}</span> ${I("ChevronDown", 12)}</button>`;
        hostVaultSlot.querySelector("#wb-vault-btn").addEventListener("click", (e) => {
          const other = state.vaultName === "田野手记" ? "个人财务与旅行" : "田野手记";
          showPopover(
            e.currentTarget,
            `
              <button type="button" class="hu-menu-item" data-vs="clean">${I("FolderOpen", 14)} 切换到「${other}」（无修改 · 零弹窗直切）</button>
              <button type="button" class="hu-menu-item" data-vs="dirty">${I("AlertCircle", 14)} 模拟有未保存草稿切换（触发保护）</button>
            `,
            (pop) => {
              pop.querySelector('[data-vs="clean"]').addEventListener("click", () => {
                closePopover();
                state.vaultName = other;
                renderTitlebar();
                document.getElementById("wb-status-vault").textContent = state.vaultName;
                switchScene(state.activeScene, { force: true });
                pushToast(`已无缝切换至「${other}」（无全页白屏重载）`, "success");
              });
              pop.querySelector('[data-vs="dirty"]').addEventListener("click", () => {
                closePopover();
                openDialog({
                  title: `切换至「${other}」前保存修改？`,
                  description: "检测到 1 篇笔记有未落盘修改，仅在需要人工决定时才弹窗保护。",
                  bodyHtml: `<p style="margin:0;font-size:13px;color:var(--muted)">干净切换已改为零弹窗无刷新直切；存在脏草稿时依然严密守护。</p>`,
                  footHtml: `<button type="button" class="hu-btn" data-dialog-close>留在当前资料库</button><button type="button" class="hu-btn primary" id="vs-save-go">保存并切换</button>`,
                  onMount: (box) => {
                    box.querySelector("#vs-save-go").addEventListener("click", () => {
                      state.vaultName = other;
                      closeDialog();
                      renderTitlebar();
                      document.getElementById("wb-status-vault").textContent = state.vaultName;
                      switchScene(state.activeScene, { force: true });
                      pushToast(`已保存草稿并切换至「${other}」`, "success");
                    });
                  },
                });
              });
            }
          );
        });
      }
    }

    const themeBtn = document.getElementById("wb-theme-toggle");
    if (themeBtn) themeBtn.innerHTML = I(state.mode === "dark" ? "Sun" : "Moon", 15);
    const bellDot = document.getElementById("wb-bell-dot");
    if (bellDot) bellDot.classList.toggle("is-hidden", unread === 0);

    const healthWrap = document.getElementById("wb-health-expand");
    if (healthWrap) healthWrap.dataset.open = state.engineOffline ? "true" : "false";
  }

  /* ---- 全局快速捕获 Mod+Shift+N（按 Esc 保草稿 + busy/loading + 成功 Toast） ---- */
  function openQuickCapture() {
    openDialog({
      title: "快速捕获",
      description: "写下灵感，按 Enter 收集到收件箱；意外按 Esc 也会自动保留草稿。",
      bodyHtml: `
        <div class="hu-field">
          <label for="qc-body">想法内容</label>
          <textarea id="qc-body" class="hu-textarea" rows="4" placeholder="按 Enter 收集，Shift+Enter 换行…" data-autofocus>${esc(state.quickCaptureDraft)}</textarea>
          ${state.quickCaptureDraft ? `<p class="hu-field-help" style="color:var(--accent-text)">已自动恢复上次未提交的草稿。</p>` : ""}
        </div>
      `,
      footHtml: `
        <button type="button" class="hu-btn" data-dialog-close>稍后继续（保留草稿）</button>
        <button type="button" class="hu-btn primary" id="qc-submit">${I("Send", 13)} 收集</button>
      `,
      onMount: (box) => {
        const ta = box.querySelector("#qc-body");
        const sub = box.querySelector("#qc-submit");
        const sync = () => {
          state.quickCaptureDraft = ta.value;
          sub.disabled = !ta.value.trim();
        };
        sync();
        ta.addEventListener("input", sync);
        const doSubmit = () => {
          const text = ta.value.trim();
          if (!text) return;
          sub.disabled = true;
          sub.innerHTML = `${I("LoaderCircle", 13, "hu-spin")} 收集中…`;
          setTimeout(() => {
            const item = { id: "in" + Date.now(), title: text.split("\n")[0].slice(0, 40), body: text, source: "quick", time: "刚刚", status: "pending" };
            state.inboxItems.unshift(item);
            state.quickCaptureDraft = "";
            closeDialog(true);
            renderRail();
            if (state.activeScene === "inbox") switchScene("inbox", { force: true });
            pushToast("已收集到收件箱", "success", {
              action: { label: "查看", onClick: () => { state.inboxTab = "pending"; state.inboxSelectedId = item.id; switchScene("inbox"); } },
            });
          }, 300);
        };
        sub.addEventListener("click", doSubmit);
        ta.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            doSubmit();
          }
        });
      },
    });
  }

  /* ---- 全局命令面板 Mod+K（Stale-while-revalidate 防频闪 + 支持 1 字中文） ---- */
  function openCommandPalette() {
    const searchItems = (q) => {
      const term = q.trim().toLowerCase();
      const hits = [];
      SCENES.forEach((s) => {
        if (!term || s.label.toLowerCase().includes(term)) {
          hits.push({ group: "功能模块", title: s.label, icon: s.icon, run: () => switchScene(s.id) });
        }
      });
      state.tasks.forEach((t) => {
        if (term && t.title.toLowerCase().includes(term)) {
          hits.push({ group: "任务", title: t.title, icon: "ListTodo", run: () => { state.tasksSelectedId = t.id; state.tasksDetailOpen = true; switchScene("tasks"); } });
        }
      });
      state.notes.forEach((n) => {
        if (term && (n.title + n.body).toLowerCase().includes(term)) {
          hits.push({ group: "笔记", title: n.title || "无标题笔记", icon: "FileText", run: () => { state.notesView = "all"; state.notesSelectedId = n.id; switchScene("notes"); } });
        }
      });
      return hits;
    };

    openDialog({
      title: "搜索与命令",
      description: "支持单字中文实时检索（例如输入「税」「动」「邮」），输入期间保留旧结果不闪烁。",
      bodyHtml: `
        <div class="hu-search-wrap" data-filled="false">
          ${I("Search", 14)}
          <input id="cp-input" class="hu-input" placeholder="输入模块名、任务、笔记或单字中文…" data-autofocus>
        </div>
        <div class="palette-list" id="cp-list"></div>
      `,
      onMount: (box) => {
        const input = box.querySelector("#cp-input");
        const listEl = box.querySelector("#cp-list");
        let curHits = [];
        let sel = 0;

        const paint = (hits, stale = false) => {
          curHits = hits;
          sel = Math.min(sel, Math.max(0, hits.length - 1));
          listEl.classList.toggle("is-stale", stale);
          if (!hits.length) {
            listEl.innerHTML = `<div style="padding:18px;text-align:center;color:var(--muted);font-size:12.5px">没有找到匹配项</div>`;
            return;
          }
          listEl.innerHTML = hits
            .map(
              (h, idx) => `
            <button type="button" class="palette-row ${idx === sel ? "active" : ""}" data-cp-idx="${idx}">
              ${I(h.icon, 15)}
              <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(h.title)}</span>
              <span class="hu-badge">${esc(h.group)}</span>
            </button>`
            )
            .join("");
          listEl.querySelectorAll("[data-cp-idx]").forEach((b) =>
            b.addEventListener("click", () => {
              const hit = curHits[Number(b.dataset.cpIdx)];
              closeDialog();
              hit?.run();
            })
          );
        };

        paint(searchItems(""));
        let deb = null;
        input.addEventListener("input", () => {
          // Stale-while-revalidate：保留旧结果微降透明，绝不闪现「没有找到结果」
          listEl.classList.add("is-stale");
          clearTimeout(deb);
          deb = setTimeout(() => paint(searchItems(input.value), false), 140);
        });
        input.addEventListener("keydown", (e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            sel = (sel + 1) % Math.max(1, curHits.length);
            paint(curHits);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            sel = (sel - 1 + Math.max(1, curHits.length)) % Math.max(1, curHits.length);
            paint(curHits);
          } else if (e.key === "Enter" && curHits[sel]) {
            e.preventDefault();
            const hit = curHits[sel];
            closeDialog();
            hit.run();
          }
        });
      },
    });
  }

  /* ---- 通知右侧抽屉（0 未读禁用全部已读，清已读平滑折叠） ---- */
  function openNotificationDrawer() {
    const renderBody = () => {
      const unread = state.notifications.filter((n) => !n.read).length;
      const readCount = state.notifications.filter((n) => n.read).length;
      openDrawer({
        side: "right",
        title: `通知中心${unread ? `（${unread} 条未读）` : ""}`,
        bodyHtml: state.notifications.length
          ? state.notifications
              .map(
                (n) => `
              <div class="hu-collapse-row" data-nt-row="${n.id}">
                <div>
                  <button type="button" class="list-row" data-nt-open="${n.id}" style="width:100%;text-align:left;border-radius:8px;border:0;margin-bottom:4px">
                    <span class="wb-dot-ok" style="background:${n.read ? "var(--line-strong)" : "var(--accent-strong)"}"></span>
                    <div class="list-row-main">
                      <div class="list-row-title">${esc(n.title)}</div>
                      <div class="list-row-sub"><span>${esc(n.body)}</span><span class="hu-num">· ${n.time}</span></div>
                    </div>
                  </button>
                </div>
              </div>`
              )
              .join("")
          : `<div style="padding:28px;text-align:center;color:var(--muted);font-size:13px">暂无通知</div>`,
        footHtml: `
          <button type="button" class="hu-btn compact ghost" id="nt-mark-all" ${unread === 0 ? "disabled" : ""}>全部标为已读</button>
          <button type="button" class="hu-btn compact ghost" id="nt-clear-read" ${readCount === 0 ? "disabled" : ""}>清除已读 (${readCount})</button>
        `,
        onMount: (panel) => {
          panel.querySelectorAll("[data-nt-open]").forEach((b) =>
            b.addEventListener("click", () => {
              const n = state.notifications.find((x) => x.id === b.dataset.ntOpen);
              if (n) n.read = true;
              renderTitlebar();
              closeDrawer();
              if (n?.module) switchScene(n.module);
            })
          );
          panel.querySelector("#nt-mark-all")?.addEventListener("click", () => {
            state.notifications.forEach((n) => { n.read = true; });
            renderTitlebar();
            renderBody();
            pushToast("已将全部通知标为已读", "info");
          });
          panel.querySelector("#nt-clear-read")?.addEventListener("click", () => {
            panel.querySelectorAll("[data-nt-row]").forEach((r) => {
              const item = state.notifications.find((x) => x.id === r.dataset.ntRow);
              if (item?.read) r.classList.add("is-collapsing");
            });
            setTimeout(() => {
              state.notifications = state.notifications.filter((n) => !n.read);
              renderTitlebar();
              renderBody();
              pushToast("已清除已读通知", "success");
            }, 170);
          });
        },
      });
    };
    renderBody();
  }

  /* ---- 同步根属性（主题 / 深浅 / 密度 / 慢放 / 减少动效 / 视口） ---- */
  function applyEnvironment() {
    const html = document.documentElement;
    html.dataset.theme = state.theme;
    html.dataset.mode = state.mode;
    html.dataset.density = state.density;
    html.dataset.speed = state.speed;
    html.dataset.motion = state.reduced ? "reduced" : "full";
    const outer = document.getElementById("stage-outer");
    if (outer) outer.dataset.viewport = state.viewport;
    renderTitlebar();
    // 等待画布宽度变化后刷新 MasterDetailPane 与 Segmented
    setTimeout(() => {
      syncAllSegmented();
      switchScene(state.activeScene, { force: true });
    }, 60);
  }

  /* ---- 初始化绑定 ---- */
  function boot() {
    bindDrawerSwipe();

    // Review console controls
    const bindSel = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.value = state[key];
      el.addEventListener("change", () => {
        state[key] = el.value;
        applyEnvironment();
      });
    };
    bindSel("ctl-theme", "theme");
    bindSel("ctl-mode", "mode");
    bindSel("ctl-density", "density");
    bindSel("ctl-viewport", "viewport");

    const slowEl = document.getElementById("ctl-slow");
    slowEl?.addEventListener("change", () => {
      state.speed = slowEl.checked ? "slow" : "normal";
      applyEnvironment();
      pushToast(slowEl.checked ? "已开启 0.25x 慢放检视模式" : "已恢复 1x 正常节奏", "info", { duration: 2000 });
    });

    const redEl = document.getElementById("ctl-reduced");
    redEl?.addEventListener("change", () => {
      state.reduced = redEl.checked;
      applyEnvironment();
      pushToast(redEl.checked ? "已开启减少动态（位移归零，Spinner 不冻死、保留 80ms 淡变）" : "已恢复完整 Apple 物理动效", "info", { duration: 2600 });
    });

    const cmpEl = document.getElementById("ctl-compare");
    cmpEl?.addEventListener("change", () => {
      state.compareBefore = cmpEl.checked;
      renderTitlebar();
      switchScene(state.activeScene, { force: true });
      pushToast(cmpEl.checked ? "已开启「优化前痛点对照」（可前往任务/笔记/手机顶栏对比）" : "已切回优化后目标体验", "info");
    });

    const offEl = document.getElementById("ctl-offline");
    offEl?.addEventListener("change", () => {
      state.engineOffline = offEl.checked;
      renderTitlebar();
    });

    document.getElementById("ctl-reset")?.addEventListener("click", () => {
      resetAll();
      switchScene(state.activeScene, { force: true });
    });

    // Workbench titlebar actions
    document.getElementById("wb-nav-btn")?.addEventListener("click", openMobileNavDrawer);
    document.getElementById("wb-brand")?.addEventListener("click", () => switchScene("home"));
    document.getElementById("wb-search-btn")?.addEventListener("click", openCommandPalette);
    document.getElementById("wb-capture-btn")?.addEventListener("click", openQuickCapture);
    document.getElementById("wb-bell-btn")?.addEventListener("click", openNotificationDrawer);
    document.getElementById("wb-theme-toggle")?.addEventListener("click", () => {
      state.mode = state.mode === "light" ? "dark" : "light";
      const sel = document.getElementById("ctl-mode");
      if (sel) sel.value = state.mode;
      applyEnvironment();
    });
    document.getElementById("wb-health-retry")?.addEventListener("click", () => {
      state.engineOffline = false;
      if (offEl) offEl.checked = false;
      renderTitlebar();
      pushToast("已重新连接后台服务", "success");
    });

    // Global overlay dismissals & shortcuts
    document.getElementById("dialog-scrim")?.addEventListener("click", () => closeDialog());
    document.getElementById("drawer-scrim")?.addEventListener("click", () => closeDrawer());
    document.addEventListener("pointerdown", (e) => {
      const pop = document.getElementById("hu-popover");
      if (pop && pop.classList.contains("is-open") && !pop.contains(e.target) && !e.target.closest("[aria-haspopup]")) {
        closePopover();
      }
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const pop = document.getElementById("hu-popover");
        if (pop && pop.classList.contains("is-open")) return closePopover(true);
        if (document.getElementById("dialog-box")?.classList.contains("is-open")) return closeDialog();
        if (document.getElementById("drawer-panel")?.classList.contains("is-visible")) return closeDrawer();
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openCommandPalette();
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        openQuickCapture();
      }
    });

    window.addEventListener("resize", () => syncAllSegmented());

    listeners.add((reason) => {
      renderRail();
      renderTitlebar();
      if (reason === "density") {
        document.documentElement.dataset.density = state.density;
        const sel = document.getElementById("ctl-density");
        if (sel) sel.value = state.density;
      }
      if (reason === "refresh" || reason === "reset") {
        const activePane = document.querySelector("#wb-main .wb-pane.is-active");
        if (activePane) ALL_VIEWS()[state.activeScene]?.(activePane);
      }
    });

    applyEnvironment();
    renderRail();
    switchScene("motion-lab");
  }

  window.HUHU_APP = { switchScene, createUntitledNoteAndOpen };
  window.addEventListener("DOMContentLoaded", boot);
})();
