/* ============================================================================
 * Huhu UX & Apple Motion Prototype — Deterministic Store & Interruptible Engine
 * ============================================================================ */
(function () {
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function createInitialState() {
    return {
      // 评审控制台配置
      theme: "apple",
      mode: "light",
      density: "standard",
      viewport: "full", // full | 820 | 390 | 320
      speed: "normal", // normal | slow
      reduced: false,
      compareBefore: false,
      hostKind: "desktop", // desktop | web
      engineOffline: false,

      // 壳层状态
      vaultName: "田野手记",
      vaultDirty: false,
      activeScene: "motion-lab",
      quickCaptureDraft: "",
      paletteQuery: "",
      paletteSelected: 0,
      welcomeDismissed: false,
      homeEditMode: false,

      // 动效实验室状态
      labPuckEnd: false,
      labSwitch: true,
      labSeg: "snappy",
      labStep: 0,
      labCount: 18,
      labSpark: [0.28, 0.52, 0.41, 0.76, 0.62, 0.84, 0.49, 0.68],
      labSpinnerReduced: false,

      // 首页状态
      habits: [
        { id: "h1", title: "晨间 15 分钟整理收件箱", done: true },
        { id: "h2", title: "晚间记账复核", done: false },
        { id: "h3", title: "阅读技术文档 30 分钟", done: false },
      ],
      focusRunning: false,
      focusSeconds: 25 * 60,
      focusInitial: 25 * 60,

      // 通知状态
      notifications: [
        { id: "n1", title: "周报整理计划已触发", body: "已生成本周进展草稿，点击查看本次触发。", module: "automations", time: "10:30", read: false },
        { id: "n2", title: "收到新邮件：产品评审纪要", body: "来自 林溪 · 附带 2 个文档", module: "mail-ledger", time: "09:42", read: false },
        { id: "n3", title: "资料库自动快照完成", body: "田野手记 · 无冲突", module: "ops-suite", time: "昨天 21:15", read: true },
      ],

      // 任务（Tasks）状态
      tasksFolder: "work",
      tasksQuickFolder: "work",
      tasksSelectedId: "t1",
      tasksDetailOpen: false,
      tasksSubOpen: { t1: true },
      tasksDepQuery: "",
      tasksFolders: [
        { id: "all", name: "全部待办" },
        { id: "work", name: "产品迭代" },
        { id: "life", name: "日常事务" },
        { id: "read", name: "阅读清单" },
      ],
      tasks: [
        {
          id: "t1",
          title: "完成全仓动效曲线实验室与交互原型定稿",
          folder: "work",
          due: "今天 18:00",
          done: false,
          deps: ["t3"],
          subtasks: ["校准 linear() 弹簧过冲 ≤ 1.02", "实测手机 390px 左缘滑动返回"],
          comments: [{ id: "c1", text: "已核对 Modern Web Guidance 12 篇规范。", time: "10:12" }],
        },
        {
          id: "t2",
          title: "整理 Q4 家庭预算与固定收支核对",
          folder: "life",
          due: "明天",
          done: false,
          deps: [],
          subtasks: [],
          comments: [],
        },
        {
          id: "t3",
          title: "统一深浅色 Toast 宿主并移除编辑器冲突实例",
          folder: "work",
          due: "后天",
          done: false,
          deps: [],
          subtasks: [],
          comments: [],
        },
        {
          id: "t4",
          title: "精读 Apple HIG Motion 章节笔记",
          folder: "read",
          due: "下周一",
          done: false,
          deps: [],
          subtasks: [],
          comments: [],
        },
      ],

      // 笔记 / Wiki / 记忆（Notes）状态
      notesView: "all", // all | wiki | memory
      notesMode: "live", // live | source
      notesInspectorOpen: true,
      notesSelectedId: "note-1",
      notesSaving: false,
      notesHistoryStack: {},
      notesTechOpen: false,
      notes: [
        {
          id: "note-1",
          title: "Huhu 交互减负与动效原则",
          folder: "设计文档",
          body: "# Huhu 交互减负与动效原则\n\n复杂应该留给系统，不要留给用户。\n\n- 系统能判断的默认值直接给出，不反问用户\n- 每次点击即刻回应，可逆动作 5 秒可收回\n- 动效解释空间因果，退场永远比入场更快",
          relatedTaskId: "t1",
          updated: "刚刚",
        },
        {
          id: "note-2",
          title: "2026 冬季川西行程备忘",
          folder: "生活",
          body: "# 2026 冬季川西行程备忘\n\n- 装备清单：羽绒服、防滑冰爪、保温杯\n- 车辆检查：胎压与防冻液确认",
          relatedTaskId: "t2",
          updated: "昨天",
        },
      ],

      // 收件箱（Inbox）状态
      inboxTab: "pending", // pending | processed
      inboxSelectedId: "in1",
      inboxDetailOpen: false,
      inboxAttentionOpen: true,
      inboxItems: [
        { id: "in1", title: "把邮件默认筛选改成「全部往来」", body: "当天没新邮件时看着像空箱子，非常误导新用户。", source: "quick", time: "10:15", status: "pending" },
        { id: "in2", title: "整理川西自驾路书参考链接", body: "从文章摘录了 3 条冬季注意事项，稍后放进笔记。", source: "note-excerpt", time: "09:20", status: "pending" },
        { id: "in3", title: "检查 SSH 断连前的活跃进程提示", body: "避免误点分屏关闭直接杀死后台构建任务。", source: "homecli", time: "昨天", status: "processed", convertedTo: { kind: "note", id: "note-1", title: "Huhu 交互减负与动效原则" } },
      ],

      // 自动化（Automations）状态
      autoTab: "plans", // plans | triggers | runs
      autoQuery: "",
      autoFilterStatus: "all",
      autoSelectedId: "p1",
      autoPlans: [
        { id: "p1", title: "每日 09:00 汇总今日待办提醒", targetTitle: "产品迭代", schedule: "每天 09:00", enabled: true, lastRun: "今天 09:00 · 成功" },
        { id: "p2", title: "每周五 17:30 生成周报草稿", targetTitle: "Huhu 交互减负与动效原则", schedule: "每周五 17:30", enabled: true, lastRun: "上周五 · 成功" },
        { id: "p3", title: "资料库变更超过 20 处提醒备份", targetTitle: "田野手记", schedule: "状态观察", enabled: false, lastRun: "3 天前 · 已暂停" },
      ],

      // 邮件与账本（Mail & Ledger）状态
      mlTab: "mail", // mail | ledger
      mailPeriod: "all",
      mailSelectedId: "m1",
      mailDetailOpen: false,
      mailAiResult: "",
      mailAiBusy: false,
      mails: [
        { id: "m1", from: "林溪", email: "linxi@example.com", subject: "动效原型走查意见汇总", snippet: "这次弹窗中断接续和手机左缘返回手感很自然，建议把退场再加快 20ms。", time: "昨天 16:40", sizeBytes: 2457600, unread: true },
        { id: "m2", from: "GitHub 通知", email: "noreply@github.com", subject: "三平台 CI 构建通过：Windows / macOS / Linux", snippet: "所有签名与安装包摘要核验通过，可以进入最终合并阶段。", time: "12月4日", sizeBytes: 348160, unread: false },
      ],
      ledgerQuery: "",
      ledgerKind: "all",
      ledgerMin: "",
      ledgerChartMode: "month",
      ledgerRecords: [
        { id: "l1", title: "咖啡与早餐", category: "餐饮", kind: "expense", amount: 38.5, date: "2026-12-06", account: "招商银行" },
        { id: "l2", title: "云主机月度续费", category: "工具订阅", kind: "expense", amount: 128.0, date: "2026-12-05", account: "信用卡" },
        { id: "l3", title: "稿费结算入账", category: "收入", kind: "income", amount: 2400.0, date: "2026-12-04", account: "招商银行" },
        { id: "l4", title: "超市采购生鲜", category: "日用餐饮", kind: "expense", amount: 164.2, date: "2026-12-03", account: "微信零钱" },
      ],

      // 保险箱 / SSH / HomeCLI / Versioning（Ops Suite）
      opsTab: "safe", // safe | ssh | homecli | versioning
      safeUnlocked: false,
      safeFailCount: 0,
      safeCooldown: 0,
      safeQuery: "",
      safeRevealId: null,
      safeCopyCountdown: 0,
      safeItems: [
        { id: "s1", title: "GitHub 个人开发账号", url: "https://github.com", user: "namewta", secret: "ghp_HuhuDemo9xK2mP7q" },
        { id: "s2", title: "云端测试主机面板", url: "https://panel.example.dev", user: "ops@example.dev", secret: "Ssh#2026!Smooth" },
      ],
      sshConnected: true,
      sshRunningShells: 2,
      sshCpuBars: [0.32, 0.45, 0.58, 0.41, 0.66, 0.52, 0.39, 0.48],
      homecliDefaultAgent: "claude",
      homecliAuxTool: null, // null | files | changes | history
      homecliMachineOpen: true,
      verTab: "workspace", // workspace | staged | commits
      verSelectedPath: "packages/ui/src/styles/tokens.css",
      verDetailOpen: false,
      verFiles: [
        { path: "packages/ui/src/styles/tokens.css", staged: false, added: 28, removed: 4 },
        { path: "packages/ui/src/components/Dialog.tsx", staged: false, added: 34, removed: 12 },
        { path: "plugins/tasks/src/ui/TaskDetail.tsx", staged: true, added: 19, removed: 7 },
      ],

      // 设置（Settings）状态
      fontSize: 14,
      webAccessEnabled: false,
      webAccessBind: "0.0.0.0",
      webAccessPort: "3920",
      exporting: false,
    };
  }

  const state = createInitialState();
  const listeners = new Set();

  function emit(reason = "update") {
    for (const fn of listeners) fn(reason);
  }

  function resetAll() {
    const fresh = createInitialState();
    // 保留当前主题与视口方便继续评审
    const keep = { theme: state.theme, mode: state.mode, density: state.density, viewport: state.viewport, speed: state.speed, reduced: state.reduced };
    Object.assign(state, fresh, keep);
    emit("reset");
    pushToast("已重置全部模拟数据", "info");
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function motionMs(base) {
    if (state.reduced) return 80;
    return base * (state.speed === "slow" ? 4 : 1);
  }

  /* ---- 1. 唯一自适应深浅色 Toast 宿主（支持 5 秒撤销倒计时） ---- */
  let toastSeq = 0;
  function pushToast(message, kind = "success", opts = {}) {
    const stack = document.getElementById("toast-stack");
    if (!stack) return;
    const id = ++toastSeq;
    const duration = opts.duration ?? (opts.action ? 5000 : kind === "danger" ? 6500 : 3400);
    const iconName = kind === "danger" ? "AlertCircle" : kind === "info" ? "Info" : "CheckCircle2";

    const el = document.createElement("div");
    el.className = "hu-toast";
    el.setAttribute("role", kind === "danger" ? "alert" : "status");
    el.innerHTML = `
      <span class="hu-toast-icon ${kind}">${window.huIcon(iconName, 16)}</span>
      <span class="hu-toast-body">${esc(message)}</span>
      ${opts.action ? `<button type="button" class="hu-btn compact primary" data-toast-act>${esc(opts.action.label)}</button>` : ""}
      <button type="button" class="hu-icon-btn micro" aria-label="关闭消息" data-toast-close>${window.huIcon("X", 13)}</button>
      ${opts.action ? `<div class="hu-toast-progress"></div>` : ""}
    `;
    stack.appendChild(el);
    // 限制最多 3 条同时展示
    while (stack.children.length > 3) stack.firstElementChild.remove();

    requestAnimationFrame(() => el.classList.add("is-shown"));

    const progress = el.querySelector(".hu-toast-progress");
    if (progress && !state.reduced && typeof progress.animate === "function") {
      progress.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration, easing: "linear", fill: "forwards" });
    }

    let closed = false;
    const dismiss = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      el.classList.remove("is-shown");
      el.classList.add("is-leaving");
      setTimeout(() => el.remove(), motionMs(150) + 20);
    };

    const timer = setTimeout(dismiss, duration);
    el.querySelector("[data-toast-close]").addEventListener("click", dismiss);
    const actBtn = el.querySelector("[data-toast-act]");
    if (actBtn && opts.action) {
      actBtn.addEventListener("click", () => {
        opts.action.onClick();
        dismiss();
      });
    }
    announce(message);
    return { id, dismiss };
  }

  function announce(text) {
    const el = document.getElementById("sr-announcer");
    if (el) el.textContent = text;
  }

  /* ---- 2. WAAPI 可打断 Dialog 引擎（采样当前计算 opacity/transform 反向接续） ---- */
  const dialogCtrl = {
    open: false,
    runId: 0,
    anims: [],
    onCloseCb: null,
    invoker: null,
    busy: false,
  };

  function openDialog({ title, description = "", bodyHtml, footHtml, wide = false, onMount, onClose, busy = false }) {
    const scrim = document.getElementById("dialog-scrim");
    const box = document.getElementById("dialog-box");
    if (!scrim || !box) return;

    const token = ++dialogCtrl.runId;
    const curOpacity = dialogCtrl.anims.length ? parseFloat(getComputedStyle(box).opacity) || 0 : 0;
    const curScrim = dialogCtrl.anims.length ? parseFloat(getComputedStyle(scrim).opacity) || 0 : 0;
    dialogCtrl.anims.forEach((a) => a.cancel());
    dialogCtrl.anims = [];

    if (!dialogCtrl.open) dialogCtrl.invoker = document.activeElement;
    dialogCtrl.open = true;
    dialogCtrl.busy = busy;
    dialogCtrl.onCloseCb = onClose || null;

    box.classList.toggle("wide", Boolean(wide));
    box.innerHTML = `
      <div class="hu-dialog-head">
        <div>
          <h3 id="dialog-title">${esc(title)}</h3>
          ${description ? `<p>${esc(description)}</p>` : ""}
        </div>
        <button type="button" class="hu-icon-btn compact" aria-label="关闭对话框" data-dialog-close>${window.huIcon("X", 15)}</button>
      </div>
      <div class="hu-dialog-body">${bodyHtml}</div>
      ${footHtml ? `<div class="hu-dialog-foot">${footHtml}</div>` : ""}
    `;
    box.removeAttribute("inert");
    box.classList.add("is-open");
    scrim.classList.add("is-open");

    box.querySelectorAll("[data-dialog-close]").forEach((btn) =>
      btn.addEventListener("click", () => closeDialog())
    );
    if (onMount) onMount(box);

    const autoTarget = box.querySelector("[data-autofocus], input:not([type=hidden]):not(:disabled), textarea:not(:disabled)");
    if (autoTarget) autoTarget.focus({ preventScroll: true });

    const dur = motionMs(180);
    const startScale = state.reduced ? 1 : 0.965 + 0.035 * curOpacity;
    const startY = state.reduced ? 0 : 6 * (1 - curOpacity);

    const a1 = box.animate(
      [
        { opacity: curOpacity, transform: `translateY(${startY}px) scale(${startScale})` },
        { opacity: 1, transform: "translateY(0) scale(1)" },
      ],
      { duration: dur, easing: state.reduced ? "ease-out" : "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" }
    );
    const a2 = scrim.animate([{ opacity: curScrim }, { opacity: 1 }], { duration: dur, easing: "ease-out", fill: "forwards" });
    dialogCtrl.anims = [a1, a2];
    Promise.allSettled([a1.finished, a2.finished]).then(() => {
      if (dialogCtrl.runId !== token) return;
      dialogCtrl.anims.forEach((a) => a.cancel());
      dialogCtrl.anims = [];
    });
  }

  function closeDialog(force = false) {
    if (!dialogCtrl.open) return;
    if (dialogCtrl.busy && !force) return;
    const scrim = document.getElementById("dialog-scrim");
    const box = document.getElementById("dialog-box");
    if (!scrim || !box) return;

    const token = ++dialogCtrl.runId;
    const curOpacity = parseFloat(getComputedStyle(box).opacity) || 1;
    const curScrim = parseFloat(getComputedStyle(scrim).opacity) || 1;
    dialogCtrl.anims.forEach((a) => a.cancel());
    dialogCtrl.anims = [];

    dialogCtrl.open = false;
    box.setAttribute("inert", "");
    const cb = dialogCtrl.onCloseCb;
    dialogCtrl.onCloseCb = null;
    if (cb) cb(box);

    const dur = motionMs(140);
    const a1 = box.animate(
      [
        { opacity: curOpacity, transform: "translateY(0) scale(1)" },
        { opacity: 0, transform: state.reduced ? "none" : "translateY(3px) scale(0.975)" },
      ],
      { duration: dur, easing: "cubic-bezier(0.32, 0, 0.67, 0)", fill: "forwards" }
    );
    const a2 = scrim.animate([{ opacity: curScrim }, { opacity: 0 }], { duration: dur, easing: "ease-out", fill: "forwards" });
    dialogCtrl.anims = [a1, a2];

    Promise.allSettled([a1.finished, a2.finished]).then(() => {
      if (dialogCtrl.runId !== token) return;
      dialogCtrl.anims.forEach((a) => a.cancel());
      dialogCtrl.anims = [];
      box.classList.remove("is-open");
      scrim.classList.remove("is-open");
      if (dialogCtrl.invoker instanceof HTMLElement && dialogCtrl.invoker.isConnected) {
        const active = document.activeElement;
        if (!active || active === document.body || box.contains(active)) {
          dialogCtrl.invoker.focus({ preventScroll: true });
        }
      }
    });
  }

  /* ---- 3. 可打断 + 支持跟手拖拽滑出关闭的 SlideDrawer ---- */
  const drawerCtrl = { open: false, side: "left", runId: 0, anims: [], invoker: null };

  function openDrawer({ side = "left", title, bodyHtml, footHtml = "", onMount }) {
    const scrim = document.getElementById("drawer-scrim");
    const panel = document.getElementById("drawer-panel");
    if (!scrim || !panel) return;

    const token = ++drawerCtrl.runId;
    drawerCtrl.anims.forEach((a) => a.cancel());
    drawerCtrl.anims = [];
    if (!drawerCtrl.open) drawerCtrl.invoker = document.activeElement;
    drawerCtrl.open = true;
    drawerCtrl.side = side;

    panel.dataset.side = side;
    panel.innerHTML = `
      <div class="hu-drawer-head">
        <h3>${esc(title)}</h3>
        <button type="button" class="hu-icon-btn compact" aria-label="关闭抽屉" data-drawer-close>${window.huIcon("X", 15)}</button>
      </div>
      <div class="hu-drawer-body">${bodyHtml}</div>
      ${footHtml ? `<div class="hu-drawer-foot">${footHtml}</div>` : ""}
    `;
    panel.removeAttribute("inert");
    panel.classList.add("is-visible");
    scrim.classList.add("is-visible");
    panel.querySelector("[data-drawer-close]").addEventListener("click", () => closeDrawer());
    if (onMount) onMount(panel);

    const fromX = side === "left" ? "-100%" : "100%";
    const dur = motionMs(240);
    const a1 = panel.animate(
      state.reduced
        ? [{ opacity: 0, transform: "translateX(0)" }, { opacity: 1, transform: "translateX(0)" }]
        : [{ opacity: 1, transform: `translateX(${fromX})` }, { opacity: 1, transform: "translateX(0)" }],
      { duration: dur, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" }
    );
    const a2 = scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur, easing: "ease-out", fill: "forwards" });
    drawerCtrl.anims = [a1, a2];
    Promise.allSettled([a1.finished, a2.finished]).then(() => {
      if (drawerCtrl.runId !== token) return;
      drawerCtrl.anims = [];
    });
  }

  function closeDrawer(startRatio = 0) {
    if (!drawerCtrl.open) return;
    const scrim = document.getElementById("drawer-scrim");
    const panel = document.getElementById("drawer-panel");
    if (!scrim || !panel) return;

    const token = ++drawerCtrl.runId;
    drawerCtrl.anims.forEach((a) => a.cancel());
    drawerCtrl.anims = [];
    drawerCtrl.open = false;
    panel.setAttribute("inert", "");

    const sign = drawerCtrl.side === "left" ? -1 : 1;
    const dur = Math.max(60, Math.round(motionMs(140) * (1 - startRatio)));
    const a1 = panel.animate(
      state.reduced
        ? [{ opacity: 1, transform: "translateX(0)" }, { opacity: 0, transform: "translateX(0)" }]
        : [{ opacity: 1, transform: `translateX(${sign * startRatio * 100}%)` }, { opacity: 1, transform: `translateX(${sign * 100}%)` }],
      { duration: dur, easing: "cubic-bezier(0.32, 0, 0.67, 0)", fill: "forwards" }
    );
    const a2 = scrim.animate([{ opacity: 1 - startRatio }, { opacity: 0 }], { duration: dur, easing: "ease-out", fill: "forwards" });
    drawerCtrl.anims = [a1, a2];

    Promise.allSettled([a1.finished, a2.finished]).then(() => {
      if (drawerCtrl.runId !== token) return;
      drawerCtrl.anims.forEach((a) => a.cancel());
      drawerCtrl.anims = [];
      panel.classList.remove("is-visible");
      scrim.classList.remove("is-visible");
      if (drawerCtrl.invoker instanceof HTMLElement && drawerCtrl.invoker.isConnected) {
        drawerCtrl.invoker.focus({ preventScroll: true });
      }
    });
  }

  // 给 SlideDrawer 绑定真实跟手拖拽关闭
  function bindDrawerSwipe() {
    const panel = document.getElementById("drawer-panel");
    const scrim = document.getElementById("drawer-scrim");
    if (!panel || !scrim) return;
    let dragging = false, startX = 0, width = 280, ratio = 0;

    panel.addEventListener("pointerdown", (e) => {
      if (!drawerCtrl.open || e.target.closest("input, textarea, select")) return;
      dragging = true;
      startX = e.clientX;
      width = panel.getBoundingClientRect().width || 280;
      ratio = 0;
    });
    window.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const valid = drawerCtrl.side === "left" ? dx < -6 : dx > 6;
      if (!valid && ratio === 0) return;
      drawerCtrl.anims.forEach((a) => a.cancel());
      const dist = drawerCtrl.side === "left" ? Math.max(0, -dx) : Math.max(0, dx);
      ratio = Math.min(1, dist / width);
      const sign = drawerCtrl.side === "left" ? -1 : 1;
      panel.style.transform = `translateX(${sign * ratio * 100}%)`;
      scrim.style.opacity = String(1 - ratio);
    });
    const finish = () => {
      if (!dragging) return;
      dragging = false;
      if (ratio === 0) return;
      panel.style.removeProperty("transform");
      scrim.style.removeProperty("opacity");
      if (ratio > 0.28) {
        closeDrawer(ratio);
      } else {
        const sign = drawerCtrl.side === "left" ? -1 : 1;
        panel.animate(
          [{ transform: `translateX(${sign * ratio * 100}%)` }, { transform: "translateX(0)" }],
          { duration: motionMs(220), easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" }
        );
        scrim.animate([{ opacity: 1 - ratio }, { opacity: 1 }], { duration: motionMs(220), fill: "forwards" });
      }
    };
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  /* ---- 4. 视口感知 AnchoredPopover / ContextMenu（自动翻转 + 动态 transform-origin） ---- */
  let activePopoverTrigger = null;
  function showPopover(triggerOrPoint, contentHtml, onMount) {
    const pop = document.getElementById("hu-popover");
    if (!pop) return;
    if (triggerOrPoint instanceof HTMLElement && activePopoverTrigger === triggerOrPoint && pop.classList.contains("is-open")) {
      closePopover();
      return;
    }
    activePopoverTrigger = triggerOrPoint instanceof HTMLElement ? triggerOrPoint : null;
    pop.innerHTML = contentHtml;
    pop.style.left = "0px";
    pop.style.top = "0px";
    pop.hidden = false;

    const rect =
      triggerOrPoint instanceof HTMLElement
        ? triggerOrPoint.getBoundingClientRect()
        : { left: triggerOrPoint.x, right: triggerOrPoint.x, top: triggerOrPoint.y, bottom: triggerOrPoint.y, width: 0, height: 0 };
    const pw = pop.offsetWidth || 200;
    const ph = pop.offsetHeight || 140;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const openUp = rect.bottom + ph + 10 > vh && rect.top - ph - 10 > 8;
    const alignRight = rect.left + pw + 10 > vw && rect.right - pw > 8;

    const top = openUp ? Math.max(8, rect.top - ph - 6) : Math.min(vh - ph - 8, rect.bottom + 6);
    const left = alignRight ? Math.max(8, rect.right - pw) : Math.min(vw - pw - 8, Math.max(8, rect.left));

    pop.style.top = `${Math.round(top)}px`;
    pop.style.left = `${Math.round(left)}px`;
    pop.style.transformOrigin = `${openUp ? "bottom" : "top"} ${alignRight ? "right" : "left"}`;

    if (onMount) onMount(pop);
    requestAnimationFrame(() => pop.classList.add("is-open"));
    const first = pop.querySelector("button, input");
    if (first) first.focus({ preventScroll: true });
  }

  function closePopover(restoreFocus = false) {
    const pop = document.getElementById("hu-popover");
    if (!pop || !pop.classList.contains("is-open")) return;
    pop.classList.remove("is-open");
    const invoker = activePopoverTrigger;
    activePopoverTrigger = null;
    if (restoreFocus && invoker && invoker.isConnected) invoker.focus({ preventScroll: true });
  }

  /* ---- 5. 合成层 Segmented 滑块测量（translateX + scaleX，首帧静默） ---- */
  function syncAllSegmented(root = document) {
    root.querySelectorAll(".hu-segmented").forEach((seg) => {
      const pill = seg.querySelector(".hu-segmented-pill");
      const active = seg.querySelector('button[aria-selected="true"]');
      if (!pill || !active) return;
      const x = active.offsetLeft;
      const w = active.offsetWidth;
      pill.style.transform = `translateX(${x}px) scaleX(${w})`;
      if (!seg.dataset.ready) {
        requestAnimationFrame(() => {
          seg.dataset.ready = "true";
        });
      }
    });
  }

  /* ---- 6. MasterDetailPane 左缘跟手滑动返回 + 合成层 ::after 遮罩 ---- */
  function attachMasterDetail(rootEl, isOpen, onBack) {
    if (!rootEl) return;
    const frame = document.getElementById("workbench");
    const w = frame ? frame.getBoundingClientRect().width : window.innerWidth;
    const isStack = w < 720;
    rootEl.dataset.stack = isStack ? "true" : "false";
    rootEl.dataset.detailOpen = isOpen ? "true" : "false";
    const master = rootEl.querySelector(".hu-md-master");
    const detail = rootEl.querySelector(".hu-md-detail");
    if (!master || !detail || !isStack) return;

    master.style.setProperty("--md-scrim", isOpen ? "0.14" : "0");
    master.style.transform = isOpen && !state.reduced ? "translateX(-7%)" : "translateX(0)";

    let dragging = false, startX = 0, ratio = 0, boxW = detail.getBoundingClientRect().width || 360;
    detail.onpointerdown = (e) => {
      if (!isOpen) return;
      const rect = detail.getBoundingClientRect();
      // 允许从左缘 48px 内拖回（鼠标与触摸皆易触发）
      if (e.clientX - rect.left > 48) return;
      dragging = true;
      startX = e.clientX;
      boxW = rect.width || 360;
      ratio = 0;
      detail.style.transition = "none";
      master.style.transition = "none";
    };
    const onMove = (e) => {
      if (!dragging) return;
      const dx = Math.max(0, e.clientX - startX);
      ratio = Math.min(1, dx / boxW);
      detail.style.transform = `translateX(${ratio * 100}%)`;
      if (!state.reduced) master.style.transform = `translateX(${-7 * (1 - ratio)}%)`;
      master.style.setProperty("--md-scrim", String(0.14 * (1 - ratio)));
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      detail.style.removeProperty("transition");
      master.style.removeProperty("transition");
      if (ratio > 0.3) {
        const dur = Math.max(70, Math.round(motionMs(200) * (1 - ratio)));
        detail.animate([{ transform: `translateX(${ratio * 100}%)` }, { transform: "translateX(100%)" }], { duration: dur, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
        if (!state.reduced) master.animate([{ transform: `translateX(${-7 * (1 - ratio)}%)` }, { transform: "translateX(0)" }], { duration: dur, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
        detail.style.removeProperty("transform");
        master.style.removeProperty("transform");
        onBack();
      } else {
        detail.animate([{ transform: `translateX(${ratio * 100}%)` }, { transform: "translateX(0)" }], { duration: motionMs(220), easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
        if (!state.reduced) master.animate([{ transform: `translateX(${-7 * (1 - ratio)}%)` }, { transform: "translateX(-7%)" }], { duration: motionMs(220), easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
        detail.style.removeProperty("transform");
        master.style.setProperty("--md-scrim", "0.14");
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }

  /* ---- 7. CopyFeedbackButton 统一微动效 ---- */
  function triggerCopyButton(btn, text, successToast) {
    if (!btn) return;
    navigator.clipboard?.writeText?.(text).catch(() => {});
    btn.dataset.state = "copied";
    if (successToast) pushToast(successToast, "info", { duration: 2200 });
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => {
      btn.dataset.state = "idle";
    }, 1000);
  }

  function renderCopyBtn(text, label = "复制", extraAttr = "") {
    return `<button type="button" class="hu-icon-btn compact hu-copy-btn" data-state="idle" data-copy="${esc(text)}" aria-label="${esc(label)}" title="${esc(label)}" ${extraAttr}>
      <span class="hu-copy-slot">${window.huIcon("Copy", 14, "ic-copy")}${window.huIcon("Check", 14, "ic-check")}</span>
    </button>`;
  }

  window.HUHU = {
    esc,
    state,
    listeners,
    emit,
    resetAll,
    formatBytes,
    motionMs,
    pushToast,
    announce,
    openDialog,
    closeDialog,
    openDrawer,
    closeDrawer,
    bindDrawerSwipe,
    showPopover,
    closePopover,
    syncAllSegmented,
    attachMasterDetail,
    triggerCopyButton,
    renderCopyBtn,
  };
})();
