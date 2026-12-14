/* ============================================================================
 * Core Interactive Views: Motion Lab, Home, Tasks, Notes/Wiki/Memory, Inbox
 * ============================================================================ */
(function () {
  const { esc, state, emit, pushToast, openDialog, closeDialog, showPopover, closePopover, syncAllSegmented, attachMasterDetail, triggerCopyButton, renderCopyBtn } = window.HUHU;
  const I = window.huIcon;

  /* -------------------------------------------------------------------------
   * 1. Apple 动效实验室（物理曲线对比 + 12 类状态变化全交互检视）
   * ------------------------------------------------------------------------- */
  function renderMotionLab(pane) {
    pane.innerHTML = `
      <div class="mod-page" id="scene-motion-lab">
        <div class="mod-head">
          <div class="mod-head-title">
            <h1>Apple 级状态变化动效实验室</h1>
            <p>所有变化均采用合成层 transform / opacity 与 CSS linear() 物理阻尼；开启顶部「慢放 0.25x」或「减少动态」实时体验差异。</p>
          </div>
          <div class="mod-head-actions">
            <button type="button" class="hu-btn primary" id="lab-toggle-curves">${I("Play", 14)} 触发曲线对比</button>
            <button type="button" class="hu-btn" id="lab-interrupt-dialog">${I("Zap", 14)} 连点打断弹窗</button>
          </div>
        </div>
        <div class="mod-scroll">
          <div class="lab-grid">
            <!-- 1. 物理弹簧曲线对比 -->
            <section class="lab-card">
              <div class="lab-card-head">
                <h3>1. 物理阻尼曲线对比（linear() vs 旧 ease-in-out）</h3>
                <span class="hu-badge accent">D03</span>
              </div>
              <p class="lab-desc">连续多次点击「触发曲线对比」，观察运动途中立即反向时的物理跟手感（无生硬顿挫）。</p>
              <div class="lab-track"><div class="lab-puck curve-old ${state.labPuckEnd ? "is-end" : ""}">旧曲线</div></div>
              <div class="lab-track"><div class="lab-puck curve-snappy ${state.labPuckEnd ? "is-end" : ""}">Snappy</div></div>
              <div class="lab-track"><div class="lab-puck curve-smooth ${state.labPuckEnd ? "is-end" : ""}">Smooth</div></div>
              <div class="lab-track"><div class="lab-puck curve-settle ${state.labPuckEnd ? "is-end" : ""}">Settle</div></div>
            </section>

            <!-- 2. 视口感知 AnchoredPopover -->
            <section class="lab-card">
              <div class="lab-card-head">
                <h3>2. 从触发角展开的 AnchoredPopover</h3>
                <span class="hu-badge success">D02</span>
              </div>
              <p class="lab-desc">点击任意角落触发器，观察浮层自动避让屏幕边缘翻转，且缩放原点（transform-origin）紧贴触发角。</p>
              <div class="lab-corner-box">
                <button type="button" class="hu-btn compact" data-lab-pop="左上菜单">左上触发 ${I("ChevronDown", 13)}</button>
                <button type="button" class="hu-btn compact" data-lab-pop="右上菜单" style="justify-self:end">右上触发 ${I("ChevronDown", 13)}</button>
                <button type="button" class="hu-btn compact" data-lab-pop="左下菜单">左下触发 ${I("ChevronDown", 13)}</button>
                <button type="button" class="hu-btn compact" data-lab-pop="右下菜单" style="justify-self:end">右下触发 ${I("ChevronDown", 13)}</button>
              </div>
            </section>

            <!-- 3. 零重排控件（Switch scaleX + Segmented scaleX + Copy 微交替） -->
            <section class="lab-card">
              <div class="lab-card-head">
                <h3>3. 纯合成层微交互（零 width 重排）</h3>
                <span class="hu-badge info">D05</span>
              </div>
              <p class="lab-desc">按住 Switch 体验 scaleX 挤压质感；切换 Segmented 体验无首帧误滑；点击复制观察 Copy↔Check 固定槽位交替。</p>
              <div class="row-flex">
                <button type="button" role="switch" aria-checked="${state.labSwitch}" class="hu-switch" id="lab-switch" aria-label="演示开关">
                  <span class="hu-switch-thumb"></span>
                </button>
                <span style="font-size:12.5px;color:var(--muted)">${state.labSwitch ? "已开启" : "已关闭"}</span>
                <span style="margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:12px;">
                  复制口令 ${renderCopyBtn("huhu-apple-motion-2026", "复制示例口令")}
                </span>
              </div>
              <div class="hu-segmented" role="tablist" aria-label="曲线角色" id="lab-seg">
                <span class="hu-segmented-pill" aria-hidden="true"></span>
                ${[
                  ["snappy", "轻快反馈"],
                  ["smooth", "平滑位移"],
                  ["settle", "触感落位"],
                ]
                  .map(([id, label]) => `<button type="button" role="tab" aria-selected="${state.labSeg === id}" data-lab-seg="${id}">${label}</button>`)
                  .join("")}
              </div>
            </section>

            <!-- 4. 减少动效绝不冻死 Spinner + 骨架微光 + 数值稳态 -->
            <section class="lab-card">
              <div class="lab-card-head">
                <h3>4. 加载态不冻僵 & 数值 tabular-nums</h3>
                <span class="hu-badge warning">D04</span>
              </div>
              <p class="lab-desc">打开顶部「减少动态」，观察 Spinner 变为柔和脉动而不冻死；增减数字验证宽度零抖动与轻脉冲。</p>
              <div class="row-flex">
                <span class="hu-badge info">${I("LoaderCircle", 13, "hu-spin")} 正在同步资料</span>
                <span class="hu-badge accent"><span class="wb-dot-ok hu-breathe" style="display:inline-block"></span> 连接中呼吸</span>
                <div style="margin-left:auto;display:inline-flex;align-items:center;gap:6px;">
                  <button type="button" class="hu-icon-btn compact" id="lab-num-dec" aria-label="减 1">${I("Minus", 14)}</button>
                  <strong class="hu-num" id="lab-num-val" style="min-width:28px;text-align:center;font-size:16px;">${state.labCount}</strong>
                  <button type="button" class="hu-icon-btn compact" id="lab-num-inc" aria-label="加 1">${I("Plus", 14)}</button>
                </div>
              </div>
              <div class="spark-bars" id="lab-spark">
                ${state.labSpark.map((v) => `<span class="spark-bar" style="--val:${v}"></span>`).join("")}
              </div>
            </section>

            <!-- 5. SwipeActionRow 右滑越阈武装反馈 -->
            <section class="lab-card">
              <div class="lab-card-head">
                <h3>5. SwipeActionRow 越阈武装（[data-armed]）</h3>
                <span class="hu-badge accent">跟手手势</span>
              </div>
              <p class="lab-desc">按住卡片向右拖动超过 64px，左侧图标放大着色提示「松手即完成」，松手带 5 秒撤销。</p>
              <div class="hu-swipe-box" id="lab-swipe" data-armed="false">
                <div class="hu-swipe-lead">${I("CheckCircle2", 16)} 完成</div>
                <div class="hu-swipe-fg" id="lab-swipe-fg">
                  <span>向右拖动我试试 →</span>
                  <span class="hu-badge">可拖拽</span>
                </div>
              </div>
            </section>

            <!-- 6. 唯一自适应 Toast & 5s 撤销 -->
            <section class="lab-card">
              <div class="lab-card-head">
                <h3>6. 唯一深浅色自适应 Toast & 5s 撤销</h3>
                <span class="hu-badge success">D01</span>
              </div>
              <p class="lab-desc">切换顶部浅色/深色模式，观察全应用唯一右下角 Toast 自动适配主题与手机安全区，零多实例叠压。</p>
              <div class="row-flex">
                <button type="button" class="hu-btn compact" id="lab-toast-undo">${I("Undo2", 13)} 演示 5 秒撤销</button>
                <button type="button" class="hu-btn compact" id="lab-toast-err">${I("AlertCircle", 13)} 演示报错恢复</button>
              </div>
            </section>
          </div>
        </div>
      </div>
    `;

    pane.querySelector("#lab-toggle-curves").addEventListener("click", () => {
      state.labPuckEnd = !state.labPuckEnd;
      pane.querySelectorAll(".lab-puck").forEach((el) => el.classList.toggle("is-end", state.labPuckEnd));
    });

    pane.querySelector("#lab-interrupt-dialog").addEventListener("click", () => {
      openDialog({
        title: "可打断模态框测试",
        description: "开启「慢放 0.25x」后，在弹窗未完全打开前立刻按 Esc 或点关闭，再迅速重开，观察无回跳闪空。",
        bodyHtml: `<p style="margin:0;font-size:13px;color:var(--muted)">关闭速度（140ms）比打开速度（180ms）更快，中途反向时会采样当前计算 opacity 与 scale 平滑承接。</p>`,
        footHtml: `<button type="button" class="hu-btn primary" data-dialog-close>明白了</button>`,
      });
    });

    pane.querySelectorAll("[data-lab-pop]").forEach((btn) => {
      btn.addEventListener("click", () => {
        showPopover(
          btn,
          `
            <button type="button" class="hu-menu-item">${I("Pencil", 14)} 重命名<span class="hu-menu-hint">F2</span></button>
            <button type="button" class="hu-menu-item">${I("Copy", 14)} 复制链接</button>
            <div class="hu-menu-sep"></div>
            <button type="button" class="hu-menu-item danger">${I("Trash2", 14)} 移入回收站</button>
          `,
          (pop) => {
            pop.querySelectorAll(".hu-menu-item").forEach((item) =>
              item.addEventListener("click", () => {
                closePopover(true);
                pushToast(`已触发「${item.textContent.trim().split(/\s+/)[0]}」`, "info", { duration: 2000 });
              })
            );
          }
        );
      });
    });

    pane.querySelector("#lab-switch").addEventListener("click", () => {
      state.labSwitch = !state.labSwitch;
      renderMotionLab(pane);
    });

    pane.querySelectorAll("[data-lab-seg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.labSeg = btn.dataset.labSeg;
        pane.querySelectorAll("[data-lab-seg]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.labSeg === state.labSeg)));
        syncAllSegmented(pane);
      });
    });

    const bump = (delta) => {
      state.labCount = Math.max(0, state.labCount + delta);
      state.labSpark = state.labSpark.map(() => Number((0.18 + Math.random() * 0.78).toFixed(2)));
      const valEl = pane.querySelector("#lab-num-val");
      valEl.textContent = String(state.labCount);
      valEl.classList.remove("is-ticking");
      void valEl.offsetWidth;
      valEl.classList.add("is-ticking");
      pane.querySelectorAll("#lab-spark .spark-bar").forEach((bar, i) => bar.style.setProperty("--val", String(state.labSpark[i])));
    };
    pane.querySelector("#lab-num-dec").addEventListener("click", () => bump(-1));
    pane.querySelector("#lab-num-inc").addEventListener("click", () => bump(1));

    // SwipeActionRow 交互
    const swipeBox = pane.querySelector("#lab-swipe");
    const swipeFg = pane.querySelector("#lab-swipe-fg");
    let swiping = false, sx = 0, dx = 0;
    swipeFg.addEventListener("pointerdown", (e) => {
      swiping = true;
      sx = e.clientX;
      dx = 0;
      swipeFg.setPointerCapture?.(e.pointerId);
      swipeFg.style.transition = "none";
    });
    swipeFg.addEventListener("pointermove", (e) => {
      if (!swiping) return;
      dx = Math.max(0, Math.min(110, e.clientX - sx));
      swipeFg.style.transform = `translateX(${dx}px)`;
      swipeBox.dataset.armed = dx > 64 ? "true" : "false";
    });
    const endSwipe = () => {
      if (!swiping) return;
      swiping = false;
      const armed = dx > 64;
      swipeFg.style.transition = "transform var(--motion-settle) var(--ease-spring-settle)";
      swipeFg.style.transform = "translateX(0)";
      swipeBox.dataset.armed = "false";
      if (armed) {
        pushToast("已通过右滑完成演示任务", "success", {
          action: { label: "撤销", onClick: () => pushToast("已撤回演示任务", "info") },
        });
      }
    };
    swipeFg.addEventListener("pointerup", endSwipe);
    swipeFg.addEventListener("pointercancel", endSwipe);

    pane.querySelector("#lab-toast-undo").addEventListener("click", () =>
      pushToast("已归档「动效走查清单」", "success", {
        action: { label: "撤销", onClick: () => pushToast("已恢复到收件箱", "info") },
      })
    );
    pane.querySelector("#lab-toast-err").addEventListener("click", () =>
      pushToast("同步失败：远端服务器暂时无响应，草稿已安全保留。", "danger", {
        action: { label: "重试", onClick: () => pushToast("重试成功，已同步最新内容", "success") },
      })
    );

    pane.querySelectorAll(".hu-copy-btn").forEach((b) =>
      b.addEventListener("click", () => triggerCopyButton(b, b.dataset.copy, "已复制示例口令"))
    );
    syncAllSegmented(pane);
  }

  /* -------------------------------------------------------------------------
   * 2. 首页（Home）：可关闭欢迎卡 + 习惯 5s 撤销 + 专注计时防误重置
   * ------------------------------------------------------------------------- */
  let focusTimer = null;
  function renderHome(pane) {
    const openTasks = state.tasks.filter((t) => !t.done).length;
    const pendingInbox = state.inboxItems.filter((i) => i.status === "pending").length;
    const enabledPlans = state.autoPlans.filter((p) => p.enabled).length;
    const mins = String(Math.floor(state.focusSeconds / 60)).padStart(2, "0");
    const secs = String(state.focusSeconds % 60).padStart(2, "0");
    const elapsed = state.focusSeconds < state.focusInitial;

    pane.innerHTML = `
      <div class="mod-page" id="scene-home">
        <div class="mod-head">
          <div class="mod-head-title">
            <h1>工作台总览</h1>
            <p>${esc(state.vaultName)} · 清晰聚焦今日事务</p>
          </div>
          <div class="mod-head-actions">
            <button type="button" class="hu-btn ${state.homeEditMode ? "primary" : ""}" id="home-edit-toggle" aria-pressed="${state.homeEditMode}">
              ${I("LayoutGrid", 14)} ${state.homeEditMode ? "完成编辑" : "自定义看板"}
            </button>
            <button type="button" class="hu-btn primary" id="home-quick-note">${I("Plus", 14)} 新建笔记</button>
          </div>
        </div>
        <div class="mod-scroll">
          <!-- 仅编辑态显现的布局备份/恢复（P2：此刻没用就不出现） -->
          <div class="hu-expand" data-open="${state.homeEditMode}">
            <div>
              <div class="hu-card row-flex" style="justify-content:space-between;background:var(--accent-soft);border-color:color-mix(in srgb,var(--accent) 30%,transparent)">
                <span style="font-size:12.5px;color:var(--accent-text)">编辑模式：可调整首页卡片或管理布局快照</span>
                <div class="row-flex">
                  <button type="button" class="hu-btn compact" id="home-backup-layout">备份当前布局</button>
                  <button type="button" class="hu-btn compact" id="home-restore-layout">恢复上次布局</button>
                </div>
              </div>
            </div>
          </div>

          <!-- 可关闭欢迎卡（不再永久霸占顶部，且不抢主按钮） -->
          <div class="hu-collapse-row ${state.welcomeDismissed ? "is-collapsing" : ""}" id="home-welcome-row">
            <div>
              <div class="hu-card row-flex" style="justify-content:space-between">
                <div class="row-flex">
                  <img src="assets/huhu-mark.svg" alt="" width="28" height="28" style="${state.mode === "dark" ? "filter:invert(1)" : ""}">
                  <div>
                    <strong style="font-size:14px">欢迎回到「${esc(state.vaultName)}」</strong>
                    <p style="margin:2px 0 0;font-size:12px;color:var(--muted)">今日有 ${openTasks} 项待办、${pendingInbox} 条待整理收集。</p>
                  </div>
                </div>
                <div class="row-flex">
                  <button type="button" class="hu-btn compact" data-goto="ops-suite">${I("SquareTerminal", 13)} 打开工作空间</button>
                  <button type="button" class="hu-icon-btn compact" id="home-dismiss-welcome" aria-label="收起欢迎提示">${I("X", 14)}</button>
                </div>
              </div>
            </div>
          </div>

          <div class="home-metrics">
            <button type="button" class="home-metric" data-goto="tasks">${I("ListTodo", 18)}<div><strong class="hu-num">${openTasks}</strong><span>待办任务</span></div></button>
            <button type="button" class="home-metric" data-goto="notes">${I("FileText", 18)}<div><strong class="hu-num">${state.notes.length}</strong><span>知识笔记</span></div></button>
            <button type="button" class="home-metric" data-goto="inbox">${I("Inbox", 18)}<div><strong class="hu-num">${pendingInbox}</strong><span>待整理收集</span></div></button>
            <button type="button" class="home-metric" data-goto="automations">${I("CalendarClock", 18)}<div><strong class="hu-num">${enabledPlans}</strong><span>运行中计划</span></div></button>
          </div>

          <div class="home-columns">
            <!-- 习惯卡：删除立刻 5 秒撤销 -->
            <section class="hu-card" style="display:flex;flex-direction:column;gap:10px">
              <div class="row-flex" style="justify-content:space-between">
                <strong style="font-size:14px">今日习惯</strong>
                <span class="hu-badge hu-num">${state.habits.filter((h) => h.done).length} / ${state.habits.length}</span>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px">
                ${state.habits
                  .map(
                    (h) => `
                  <div class="row-flex" style="padding:6px 8px;border-radius:8px;background:var(--sidebar)">
                    <button type="button" role="checkbox" aria-checked="${h.done}" class="task-check" data-habit-toggle="${h.id}" aria-label="完成习惯 ${esc(h.title)}">
                      ${h.done ? I("Check", 12) : ""}
                    </button>
                    <span style="flex:1;font-size:13px;${h.done ? "text-decoration:line-through;color:var(--muted)" : ""}">${esc(h.title)}</span>
                    <button type="button" class="hu-icon-btn micro" data-habit-del="${h.id}" aria-label="删除习惯">${I("X", 13)}</button>
                  </div>`
                  )
                  .join("")}
              </div>
            </section>

            <!-- 专注计时：空闲隐藏 Reset，进行中 Reset 防误触 -->
            <section class="hu-card" style="display:flex;flex-direction:column;gap:12px">
              <div class="row-flex" style="justify-content:space-between">
                <strong style="font-size:14px">专注计时</strong>
                ${state.focusRunning ? `<span class="hu-badge accent"><span class="wb-dot-ok hu-breathe" style="display:inline-block"></span> 进行中</span>` : `<span class="hu-badge">准备就绪</span>`}
              </div>
              <div class="hu-num" style="font-size:32px;font-weight:600;letter-spacing:0.02em" id="home-focus-clock">${mins}:${secs}</div>
              <div class="row-flex">
                <button type="button" class="hu-btn primary compact" id="home-focus-toggle">
                  ${state.focusRunning ? `${I("Pause", 13)} 暂停` : `${I("Play", 13)} ${elapsed ? "继续专注" : "开始专注"}`}
                </button>
                ${elapsed || state.focusRunning ? `<button type="button" class="hu-btn compact ghost" id="home-focus-reset">${I("RotateCcw", 13)} 重置</button>` : ""}
              </div>
            </section>
          </div>
        </div>
      </div>
    `;

    pane.querySelector("#home-edit-toggle").addEventListener("click", () => {
      state.homeEditMode = !state.homeEditMode;
      renderHome(pane);
    });
    pane.querySelector("#home-backup-layout")?.addEventListener("click", () => pushToast("已备份当前首页布局", "success"));
    pane.querySelector("#home-restore-layout")?.addEventListener("click", () => pushToast("已恢复上次保存的布局", "info"));
    pane.querySelector("#home-quick-note").addEventListener("click", () => {
      window.HUHU_APP.createUntitledNoteAndOpen();
    });
    pane.querySelector("#home-dismiss-welcome")?.addEventListener("click", () => {
      state.welcomeDismissed = true;
      pane.querySelector("#home-welcome-row").classList.add("is-collapsing");
      pushToast("已收起欢迎提示", "info", {
        action: {
          label: "恢复",
          onClick: () => {
            state.welcomeDismissed = false;
            emit("refresh");
          },
        },
      });
    });
    pane.querySelectorAll("[data-goto]").forEach((b) =>
      b.addEventListener("click", () => window.HUHU_APP.switchScene(b.dataset.goto))
    );
    pane.querySelectorAll("[data-habit-toggle]").forEach((b) =>
      b.addEventListener("click", () => {
        const h = state.habits.find((x) => x.id === b.dataset.habitToggle);
        if (h) h.done = !h.done;
        renderHome(pane);
      })
    );
    pane.querySelectorAll("[data-habit-del]").forEach((b) =>
      b.addEventListener("click", () => {
        const idx = state.habits.findIndex((x) => x.id === b.dataset.habitDel);
        if (idx < 0) return;
        const [removed] = state.habits.splice(idx, 1);
        renderHome(pane);
        pushToast(`已删除习惯「${removed.title}」`, "success", {
          action: {
            label: "撤销",
            onClick: () => {
              state.habits.splice(idx, 0, removed);
              emit("refresh");
            },
          },
        });
      })
    );
    pane.querySelector("#home-focus-toggle").addEventListener("click", () => {
      state.focusRunning = !state.focusRunning;
      clearInterval(focusTimer);
      if (state.focusRunning) {
        focusTimer = setInterval(() => {
          if (state.focusSeconds > 0) state.focusSeconds -= 1;
          const clock = document.getElementById("home-focus-clock");
          if (clock) {
            clock.textContent = `${String(Math.floor(state.focusSeconds / 60)).padStart(2, "0")}:${String(state.focusSeconds % 60).padStart(2, "0")}`;
          }
        }, 1000);
      }
      renderHome(pane);
    });
    pane.querySelector("#home-focus-reset")?.addEventListener("click", () => {
      openDialog({
        title: "重置当前专注计时？",
        description: "已累计的本次专注进度将被清零。",
        bodyHtml: `<p style="margin:0;font-size:13px;color:var(--muted)">如果只是暂时离开，建议选择「暂停」。</p>`,
        footHtml: `
          <button type="button" class="hu-btn" data-dialog-close>保留计时</button>
          <button type="button" class="hu-btn danger" id="confirm-focus-reset">确认重置</button>
        `,
        onMount: (box) => {
          box.querySelector("#confirm-focus-reset").addEventListener("click", () => {
            clearInterval(focusTimer);
            state.focusRunning = false;
            state.focusSeconds = state.focusInitial;
            closeDialog();
            renderHome(pane);
            pushToast("已重置专注计时", "info");
          });
        },
      });
    });
  }

  /* -------------------------------------------------------------------------
   * 3. 任务（Tasks）：零抖动文件夹树 + 锚定目录/日期/菜单 + 可搜索依赖 + 5s 撤销折叠
   * ------------------------------------------------------------------------- */
  function completeTaskWithUndo(task, pane) {
    task.done = !task.done;
    const becameDone = task.done;
    emit("refresh");
    if (becameDone) {
      const row = document.querySelector(`[data-task-collapse="${task.id}"]`);
      pushToast(`已完成「${task.title}」`, "success", {
        action: {
          label: "撤销",
          onClick: () => {
            task.done = false;
            emit("refresh");
            pushToast("已撤销完成状态", "info");
          },
        },
      });
      // 演示 1.8 秒后在活跃视图中平滑折叠（生产为 5 秒，原型加快方便直观体验）
      if (row) {
        setTimeout(() => {
          if (task.done && row.isConnected) row.classList.add("is-collapsing");
        }, 1600);
      }
    }
  }

  function renderTasks(pane) {
    const visible = state.tasks.filter((t) => state.tasksFolder === "all" || t.folder === state.tasksFolder);
    const activeTask = state.tasks.find((t) => t.id === state.tasksSelectedId) || visible[0] || null;
    const quickFolderObj = state.tasksFolders.find((f) => f.id === state.tasksQuickFolder) || state.tasksFolders[1];

    const depCandidates = state.tasks.filter(
      (t) => activeTask && t.id !== activeTask.id && !activeTask.deps.includes(t.id) && t.title.includes(state.tasksDepQuery.trim())
    );

    pane.innerHTML = `
      <div class="mod-page ${state.compareBefore ? "is-before-compare" : ""}" id="scene-tasks">
        <div class="mod-head">
          <div class="mod-head-title">
            <h1>任务</h1>
            <p>${state.compareBefore ? "【对照：旧版】悬停左侧文件夹观察文字与计数 24px 抖动" : "悬停文件夹零抖动 · 改目录/日期就地弹出 · 评论并完成共享 5 秒撤销"}</p>
          </div>
          <div class="mod-head-actions">
            <span class="hu-badge accent hu-num">${visible.filter((t) => !t.done).length} 项进行中</span>
          </div>
        </div>
        <div class="tasks-shell">
          <aside class="tasks-nav" aria-label="任务文件夹">
            ${state.tasksFolders
              .map((f) => {
                const cnt = state.tasks.filter((t) => !t.done && (f.id === "all" || t.folder === f.id)).length;
                return `
                <div class="tasks-folder-row ${state.tasksFolder === f.id ? "active" : ""}" data-folder="${f.id}">
                  ${I(f.id === "all" ? "ListTodo" : "Folder", 14)}
                  <span class="tasks-folder-label">${esc(f.name)}</span>
                  <span class="tasks-folder-tail">
                    <span class="tasks-folder-count">${cnt}</span>
                    ${f.id !== "all" ? `<button type="button" class="hu-icon-btn micro tasks-folder-more" data-folder-menu="${f.id}" aria-label="更多操作">${I("Ellipsis", 13)}</button>` : ""}
                  </span>
                </div>`;
              })
              .join("")}
          </aside>

          <div class="hu-md" id="tasks-md" style="--md-width: 340px">
            <div class="hu-md-master">
              <!-- 快速新建栏：锚定目录弹出（告别全屏 Modal） -->
              <form id="tasks-quick-form" style="padding:10px 12px;border-bottom:1px solid var(--line);display:flex;gap:6px;align-items:center">
                <input class="hu-input" id="tasks-quick-input" placeholder="输入待办标题，按 Enter 快速添加…" style="min-height:30px">
                <button type="button" class="hu-btn compact" id="tasks-quick-folder" aria-haspopup="menu">${I("Folder", 12)} ${esc(quickFolderObj.name)}</button>
              </form>
              <div style="flex:1;overflow-y:auto">
                ${visible
                  .map(
                    (t) => `
                  <div class="hu-collapse-row" data-task-collapse="${t.id}">
                    <div>
                      <div class="list-row ${activeTask?.id === t.id ? "selected" : ""} ${t.done ? "done" : ""}" data-task-row="${t.id}">
                        <button type="button" role="checkbox" aria-checked="${t.done}" class="task-check" data-task-check="${t.id}" aria-label="完成 ${esc(t.title)}">
                          ${t.done ? I("Check", 12) : ""}
                        </button>
                        <div class="list-row-main">
                          <div class="list-row-title">${esc(t.title)}</div>
                          <div class="list-row-sub">
                            <span class="hu-num">${esc(t.due)}</span>
                            ${t.subtasks.length ? `<button type="button" class="hu-btn micro ghost" data-sub-toggle="${t.id}">${I("ChevronRight", 12, "hu-chevron")} ${t.subtasks.length} 个子项</button>` : ""}
                          </div>
                        </div>
                      </div>
                      ${
                        t.subtasks.length
                          ? `<div class="hu-expand" data-open="${Boolean(state.tasksSubOpen[t.id])}">
                              <div>
                                <div style="padding:6px 12px 8px 40px;background:var(--sidebar);border-bottom:1px solid var(--line);font-size:12px;color:var(--muted);display:flex;flex-direction:column;gap:4px">
                                  ${t.subtasks.map((s) => `<span>· ${esc(s)}</span>`).join("")}
                                </div>
                              </div>
                            </div>`
                          : ""
                      }
                    </div>
                  </div>`
                  )
                  .join("")}
              </div>
            </div>

            <div class="hu-md-detail">
              <button type="button" class="hu-md-back" id="tasks-back">${I("ChevronLeft", 15)} 返回任务列表<span class="hu-md-swipe-hint">← 左缘右滑也可返回</span></button>
              ${
                activeTask
                  ? `<div style="flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:14px">
                      <div class="row-flex" style="justify-content:space-between">
                        <h2 style="margin:0;font-size:16px;line-height:1.35">${esc(activeTask.title)}</h2>
                        <span class="hu-badge ${activeTask.done ? "success" : "accent"}">${activeTask.done ? "已完成" : "进行中"}</span>
                      </div>

                      <!-- 就地锚定日期选择（告别抛进完整 TaskEditor 弹窗） -->
                      <div class="hu-settings-group">
                        <div class="hu-settings-row">
                          <span style="font-size:12.5px;color:var(--muted)">截止时间</span>
                          <button type="button" class="hu-btn compact" id="task-due-picker" aria-haspopup="menu">${I("CalendarDays", 13)} ${esc(activeTask.due)}</button>
                        </div>
                      </div>

                      <!-- 可搜索前置依赖 Combobox（告别 50+ 项平铺原生 Select） -->
                      <div class="hu-card" style="display:flex;flex-direction:column;gap:8px">
                        <strong style="font-size:13px">前置依赖（可搜索）</strong>
                        <div class="row-flex">
                          ${activeTask.deps.length
                            ? activeTask.deps
                                .map((id) => {
                                  const d = state.tasks.find((x) => x.id === id);
                                  return d
                                    ? `<span class="hu-badge info">${esc(d.title)} <button type="button" style="border:0;background:none;padding:0;color:inherit" data-del-dep="${id}" aria-label="移除依赖">×</button></span>`
                                    : "";
                                })
                                .join("")
                            : `<span style="font-size:12px;color:var(--muted)">暂无前置依赖</span>`}
                        </div>
                        <div class="hu-search-wrap" data-filled="${state.tasksDepQuery.length > 0}">
                          ${I("Search", 13)}
                          <input class="hu-input" id="task-dep-search" placeholder="输入关键词搜索并添加前置任务…" value="${esc(state.tasksDepQuery)}" style="min-height:30px">
                        </div>
                        ${
                          state.tasksDepQuery.trim()
                            ? `<div style="display:flex;flex-direction:column;gap:3px">
                                ${depCandidates.length
                                  ? depCandidates.map((c) => `<button type="button" class="hu-menu-item" data-add-dep="${c.id}">${I("Plus", 13)} ${esc(c.title)}</button>`).join("")
                                  : `<span style="font-size:12px;color:var(--muted);padding:4px">没有匹配的任务</span>`}
                              </div>`
                            : ""
                        }
                      </div>

                      <!-- 评论与「发表并完成」统一 5s 撤销 + 空内容禁用 -->
                      <div class="hu-card" style="display:flex;flex-direction:column;gap:8px">
                        <strong style="font-size:13px">评论与进度</strong>
                        ${activeTask.comments.map((c) => `<div style="font-size:12.5px;padding:7px 9px;border-radius:8px;background:var(--sidebar)">${esc(c.text)} <span style="color:var(--muted);font-size:11px">· ${c.time}</span></div>`).join("")}
                        <textarea class="hu-textarea" id="task-comment-input" rows="2" placeholder="记录处理结论…（空内容时按钮自动禁用）"></textarea>
                        <div class="row-flex" style="justify-content:flex-end">
                          <button type="button" class="hu-btn compact" id="task-comment-only" disabled>发表评论</button>
                          <button type="button" class="hu-btn compact primary" id="task-comment-done" disabled>${I("CheckCircle2", 13)} 发表并完成</button>
                        </div>
                      </div>
                    </div>`
                  : `<div style="padding:24px;color:var(--muted);font-size:13px">选择一条任务查看详情</div>`
              }
            </div>
          </div>
        </div>
      </div>
    `;

    // 同步子链折角方向
    pane.querySelectorAll("[data-sub-toggle]").forEach((btn) => {
      const icon = btn.querySelector(".hu-chevron");
      if (icon) icon.dataset.open = state.tasksSubOpen[btn.dataset.subToggle] ? "true" : "false";
    });

    pane.querySelectorAll("[data-folder]").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("[data-folder-menu]")) return;
        state.tasksFolder = row.dataset.folder;
        renderTasks(pane);
      });
    });

    pane.querySelectorAll("[data-folder-menu]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const folder = state.tasksFolders.find((f) => f.id === btn.dataset.folderMenu);
        showPopover(
          btn,
          `
            <button type="button" class="hu-menu-item">${I("Pencil", 14)} 重命名「${esc(folder.name)}」</button>
            <button type="button" class="hu-menu-item">${I("FolderPlus", 14)} 新建子文件夹</button>
            <div class="hu-menu-sep"></div>
            <button type="button" class="hu-menu-item danger">${I("Trash2", 14)} 删除文件夹</button>
          `,
          (pop) => pop.querySelectorAll(".hu-menu-item").forEach((m) => m.addEventListener("click", () => { closePopover(true); pushToast("操作已通过锚定菜单完成（零模态阻断）", "info"); }))
        );
      });
    });

    pane.querySelector("#tasks-quick-folder").addEventListener("click", (e) => {
      showPopover(
        e.currentTarget,
        state.tasksFolders
          .filter((f) => f.id !== "all")
          .map((f) => `<button type="button" class="hu-menu-item" data-pick-qf="${f.id}">${I("Folder", 14)} ${esc(f.name)}${f.id === state.tasksQuickFolder ? `<span class="hu-menu-hint">当前</span>` : ""}</button>`)
          .join(""),
        (pop) => {
          pop.querySelectorAll("[data-pick-qf]").forEach((b) =>
            b.addEventListener("click", () => {
              state.tasksQuickFolder = b.dataset.pickQf;
              closePopover();
              renderTasks(pane);
              pane.querySelector("#tasks-quick-input")?.focus();
            })
          );
        }
      );
    });

    pane.querySelector("#tasks-quick-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = pane.querySelector("#tasks-quick-input");
      const title = input.value.trim();
      if (!title) return;
      const newTask = { id: "t" + Date.now(), title, folder: state.tasksQuickFolder, due: "今天", done: false, deps: [], subtasks: [], comments: [] };
      state.tasks.unshift(newTask);
      state.tasksSelectedId = newTask.id;
      renderTasks(pane);
      pushToast(`已添加「${title}」`, "success");
    });

    pane.querySelectorAll("[data-task-check]").forEach((btn) =>
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const t = state.tasks.find((x) => x.id === btn.dataset.taskCheck);
        if (t) completeTaskWithUndo(t, pane);
      })
    );
    pane.querySelectorAll("[data-sub-toggle]").forEach((btn) =>
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.subToggle;
        state.tasksSubOpen[id] = !state.tasksSubOpen[id];
        renderTasks(pane);
      })
    );
    pane.querySelectorAll("[data-task-row]").forEach((row) =>
      row.addEventListener("click", () => {
        state.tasksSelectedId = row.dataset.taskRow;
        state.tasksDetailOpen = true;
        renderTasks(pane);
      })
    );
    pane.querySelector("#tasks-back")?.addEventListener("click", () => {
      state.tasksDetailOpen = false;
      renderTasks(pane);
    });

    // 就地日期弹层
    pane.querySelector("#task-due-picker")?.addEventListener("click", (e) => {
      showPopover(
        e.currentTarget,
        ["今天 18:00", "明天", "本周五", "下周一"]
          .map((d) => `<button type="button" class="hu-menu-item" data-set-due="${d}">${I("CalendarDays", 13)} ${d}</button>`)
          .join(""),
        (pop) => {
          pop.querySelectorAll("[data-set-due]").forEach((b) =>
            b.addEventListener("click", () => {
              activeTask.due = b.dataset.setDue;
              closePopover(true);
              renderTasks(pane);
              pushToast(`截止时间已更新为「${activeTask.due}」`, "success");
            })
          );
        }
      );
    });

    // 依赖搜索 Combobox
    const depInput = pane.querySelector("#task-dep-search");
    depInput?.addEventListener("input", () => {
      state.tasksDepQuery = depInput.value;
      renderTasks(pane);
      const next = pane.querySelector("#task-dep-search");
      if (next) {
        next.focus();
        next.setSelectionRange(next.value.length, next.value.length);
      }
    });
    pane.querySelectorAll("[data-add-dep]").forEach((b) =>
      b.addEventListener("click", () => {
        activeTask.deps.push(b.dataset.addDep);
        state.tasksDepQuery = "";
        renderTasks(pane);
        pushToast("已添加前置依赖", "success");
      })
    );
    pane.querySelectorAll("[data-del-dep]").forEach((b) =>
      b.addEventListener("click", () => {
        activeTask.deps = activeTask.deps.filter((id) => id !== b.dataset.delDep);
        renderTasks(pane);
      })
    );

    // 评论空值禁用 + 评论并完成统一 5s 撤销
    const cInput = pane.querySelector("#task-comment-input");
    const cOnly = pane.querySelector("#task-comment-only");
    const cDone = pane.querySelector("#task-comment-done");
    cInput?.addEventListener("input", () => {
      const empty = !cInput.value.trim();
      cOnly.disabled = empty;
      cDone.disabled = empty;
    });
    cOnly?.addEventListener("click", () => {
      const txt = cInput.value.trim();
      if (!txt) return;
      activeTask.comments.push({ id: "c" + Date.now(), text: txt, time: "刚刚" });
      renderTasks(pane);
      pushToast("已发表评论", "success");
    });
    cDone?.addEventListener("click", () => {
      const txt = cInput.value.trim();
      if (!txt) return;
      activeTask.comments.push({ id: "c" + Date.now(), text: txt, time: "刚刚" });
      completeTaskWithUndo(activeTask, pane);
    });

    attachMasterDetail(pane.querySelector("#tasks-md"), state.tasksDetailOpen, () => {
      state.tasksDetailOpen = false;
      renderTasks(pane);
    });
  }

  /* -------------------------------------------------------------------------
   * 4. 笔记、Wiki 与记忆（Notes）：一键无标题新建 + 沉浸顶栏 + 术语净化 + 检查器无重排
   * ------------------------------------------------------------------------- */
  function renderNotes(pane) {
    const activeNote = state.notes.find((n) => n.id === state.notesSelectedId) || state.notes[0];
    const hideTree = state.notesView !== "all";

    pane.innerHTML = `
      <div class="mod-page" id="scene-notes">
        <div class="mod-head">
          <div class="row-flex">
            <div class="hu-segmented" role="tablist" aria-label="知识库视图">
              <span class="hu-segmented-pill" aria-hidden="true"></span>
              ${[
                ["all", "全部笔记"],
                ["wiki", "知识维基"],
                ["memory", "长期记忆"],
              ]
                .map(([id, label]) => `<button type="button" role="tab" aria-selected="${state.notesView === id}" data-nview="${id}">${label}</button>`)
                .join("")}
            </div>
          </div>
          <div class="mod-head-actions">
            <button type="button" class="hu-btn primary compact" id="notes-new-instant">${I("Plus", 14)} 新建笔记</button>
            ${
              state.notesView === "all"
                ? `<button type="button" class="hu-icon-btn compact" id="notes-toggle-insp" aria-pressed="${state.notesInspectorOpen}" aria-label="切换右侧信息栏">${I("PanelRight", 15)}</button>`
                : ""
            }
          </div>
        </div>

        ${
          state.compareBefore && state.notesView === "all"
            ? `<div class="notes-legacy-bloat">【对照：优化前】此处曾常驻 34px 教学条「直接在正文中写作，光标所在行显示 Markdown 语法… 自动保存」以及顶部 5–6 层堆叠栏位与独立冲突 Toaster。</div>`
            : ""
        }

        <div class="notes-wrap">
          <!-- 切到 Wiki/记忆时平滑收起左侧文件树释放阅读空间（P2） -->
          <aside class="notes-tree ${hideTree ? "is-collapsed" : ""}" aria-label="笔记列表">
            <div style="padding:10px 12px 6px;font-size:11.5px;font-weight:600;color:var(--muted)">资料库笔记</div>
            <div style="flex:1;overflow-y:auto;padding:0 6px 10px">
              ${state.notes
                .map(
                  (n) => `
                <div class="tasks-folder-row ${activeNote?.id === n.id ? "active" : ""}" data-note-pick="${n.id}">
                  ${I("FileText", 14)}
                  <span class="tasks-folder-label">${esc(n.title)}</span>
                  <button type="button" class="hu-icon-btn micro tasks-folder-more" data-note-menu="${n.id}" aria-label="笔记操作">${I("Ellipsis", 13)}</button>
                </div>`
                )
                .join("")}
            </div>
          </aside>

          <div class="notes-editor-col">
            ${
              state.notesView === "all" && activeNote
                ? `
                <div style="padding:8px 16px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                  <div class="row-flex">
                    <div class="hu-segmented" role="tablist" aria-label="编辑模式">
                      <span class="hu-segmented-pill" aria-hidden="true"></span>
                      <button type="button" role="tab" aria-selected="${state.notesMode === "live"}" data-nmode="live">所见即所得</button>
                      <button type="button" role="tab" aria-selected="${state.notesMode === "source"}" data-nmode="source">Markdown 源码</button>
                    </div>
                    <button type="button" class="hu-icon-btn compact" id="notes-undo" aria-label="撤销" title="源码模式下同样可用">${I("Undo2", 14)}</button>
                  </div>
                  <div class="row-flex" style="font-size:12px;color:var(--muted)">
                    <span class="save-dot ${state.notesSaving ? "saving" : ""}"></span>
                    <span>${state.notesSaving ? "正在保存…" : `已自动保存 · ${activeNote.updated}`}</span>
                  </div>
                </div>
                <div style="flex:1;overflow-y:auto;padding:18px 22px;display:flex;flex-direction:column;gap:10px;max-width:760px;width:100%;margin:0 auto">
                  <input class="hu-input" id="notes-title-input" value="${esc(activeNote.title)}" style="font-size:20px;font-weight:600;border-color:transparent;background:transparent;padding-inline:0" placeholder="无标题笔记">
                  <textarea class="hu-textarea" id="notes-body-input" style="flex:1;min-height:240px;font-family:${state.notesMode === "source" ? "var(--font-mono)" : "var(--font-ui)"};border-color:transparent;background:transparent;padding-inline:0">${esc(activeNote.body)}</textarea>
                </div>`
                : state.notesView === "wiki"
                ? `
                <div class="mod-scroll" style="max-width:760px">
                  <div class="row-flex" style="justify-content:space-between">
                    <h2 style="margin:0;font-size:18px">知识维基 · 总览</h2>
                    <span class="hu-badge success">知识整理已完成</span>
                  </div>
                  <p style="margin:0;color:var(--muted);font-size:13px">已自动去除「首页 _index」「compile」「occurrenceId」等开发术语，左侧笔记树已自动收起释放阅读宽度。</p>
                  <div class="hu-card">
                    <strong>最近整理的主题</strong>
                    <ul style="margin:8px 0 0;padding-left:18px;font-size:13px;line-height:1.7">
                      <li>Huhu 视觉与 Apple 动效语言规范</li>
                      <li>本地资料库安全与跨端访问指南</li>
                    </ul>
                  </div>
                  <button type="button" class="hu-btn compact ghost" id="notes-tech-toggle" style="align-self:flex-start">
                    ${I("ChevronRight", 13, "hu-chevron")} 技术详情（排障折叠区）
                  </button>
                  <div class="hu-expand" data-open="${state.notesTechOpen}">
                    <div><div class="term-box">整理任务：wiki-compile-20261206 · 模型消耗 1,420 tokens · 2 次调用</div></div>
                  </div>
                </div>`
                : `
                <div class="mod-scroll" style="max-width:760px">
                  <div class="row-flex" style="justify-content:space-between">
                    <h2 style="margin:0;font-size:18px">长期记忆</h2>
                    <span class="hu-badge accent">核心记忆</span>
                  </div>
                  <p style="margin:0;color:var(--muted);font-size:13px">原 7 层子标签收敛为统一搜索与清晰分类；「核心（L0）」「墓碑」「删除代次」已全面净化为自然中文。</p>
                  <div class="hu-settings-group">
                    <div class="hu-settings-row">
                      <div class="hu-settings-row-info">
                        <strong>偏好使用 Apple 级克制微阻尼动效</strong>
                        <p>当时有效：2026-12-06 · 来源：设计讨论</p>
                      </div>
                      <span class="hu-badge accent">核心记忆</span>
                    </div>
                    <div class="hu-settings-row">
                      <div class="hu-settings-row-info">
                        <strong>已遗忘记录（2 条）</strong>
                        <p>已永久遗忘的内容不会再次自动召回。</p>
                      </div>
                      <button type="button" class="hu-btn compact ghost" id="mem-view-forgotten">查看明细</button>
                    </div>
                  </div>
                </div>`
            }
          </div>

          ${
            state.notesView === "all" && activeNote
              ? `<aside class="notes-inspector ${state.notesInspectorOpen ? "" : "is-closed"}" aria-label="笔记信息">
                  <div class="row-flex" style="justify-content:space-between">
                    <strong style="font-size:13px">关联与大纲</strong>
                    <button type="button" class="hu-btn micro ghost" data-goto-ver>${I("History", 12)} 版本历史 ↗</button>
                  </div>
                  <div class="hu-card" style="padding:10px 12px">
                    <div style="font-size:11.5px;color:var(--muted);margin-bottom:6px">关联任务（点击直达详情）</div>
                    <button type="button" class="hu-btn compact" id="notes-open-related-task" style="width:100%;justify-content:space-between">
                      <span style="overflow:hidden;text-overflow:ellipsis">${esc(state.tasks.find((t) => t.id === activeNote.relatedTaskId)?.title || "关联待办")}</span>
                      ${I("ArrowUpRight", 13)}
                    </button>
                  </div>
                  <div class="hu-card" style="padding:10px 12px;font-size:12px;color:var(--muted)">
                    已移除原空壳「历史」Tab，释放检查器空间并改为顶部直达「版本历史」。
                  </div>
                </aside>`
              : ""
          }
        </div>
      </div>
    `;

    const techIcon = pane.querySelector("#notes-tech-toggle .hu-chevron");
    if (techIcon) techIcon.dataset.open = state.notesTechOpen ? "true" : "false";

    pane.querySelectorAll("[data-nview]").forEach((b) =>
      b.addEventListener("click", () => {
        state.notesView = b.dataset.nview;
        renderNotes(pane);
      })
    );
    pane.querySelectorAll("[data-nmode]").forEach((b) =>
      b.addEventListener("click", () => {
        state.notesMode = b.dataset.nmode;
        renderNotes(pane);
      })
    );
    pane.querySelector("#notes-new-instant").addEventListener("click", () => window.HUHU_APP.createUntitledNoteAndOpen());
    pane.querySelector("#notes-toggle-insp")?.addEventListener("click", () => {
      state.notesInspectorOpen = !state.notesInspectorOpen;
      renderNotes(pane);
    });
    pane.querySelectorAll("[data-note-pick]").forEach((row) =>
      row.addEventListener("click", (e) => {
        if (e.target.closest("[data-note-menu]")) return;
        state.notesSelectedId = row.dataset.notePick;
        renderNotes(pane);
      })
    );
    pane.querySelectorAll("[data-note-menu]").forEach((btn) =>
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const note = state.notes.find((n) => n.id === btn.dataset.noteMenu);
        showPopover(
          btn,
          `
            <button type="button" class="hu-menu-item" data-nm="move">${I("FolderOpen", 14)} 移动到…（默认当前目录）</button>
            <div class="hu-menu-sep"></div>
            <button type="button" class="hu-menu-item danger" data-nm="del">${I("Trash2", 14)} 移入回收站</button>
          `,
          (pop) => {
            pop.querySelector('[data-nm="move"]').addEventListener("click", () => {
              closePopover(true);
              pushToast(`移动目标默认定位当前目录「${note.folder}」`, "info");
            });
            pop.querySelector('[data-nm="del"]').addEventListener("click", () => {
              closePopover(true);
              if (state.notes.length <= 1) return pushToast("至少保留一篇演示笔记", "info");
              const idx = state.notes.findIndex((x) => x.id === note.id);
              const [removed] = state.notes.splice(idx, 1);
              state.notesSelectedId = state.notes[0].id;
              renderNotes(pane);
              pushToast(`已移入回收站「${removed.title}」`, "success", {
                action: { label: "撤销", onClick: () => { state.notes.splice(idx, 0, removed); state.notesSelectedId = removed.id; emit("refresh"); } },
              });
            });
          }
        );
      })
    );

    const bodyEl = pane.querySelector("#notes-body-input");
    const titleEl = pane.querySelector("#notes-title-input");
    let saveTimer = null;
    const onEdit = () => {
      if (!activeNote) return;
      state.notesHistoryStack[activeNote.id] = state.notesHistoryStack[activeNote.id] || [];
      state.notesHistoryStack[activeNote.id].push(activeNote.body);
      activeNote.title = titleEl.value || "无标题笔记";
      activeNote.body = bodyEl.value;
      state.notesSaving = true;
      const dot = pane.querySelector(".save-dot");
      if (dot) dot.classList.add("saving");
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        state.notesSaving = false;
        activeNote.updated = "刚刚";
        if (dot) dot.classList.remove("saving");
      }, 420);
    };
    titleEl?.addEventListener("input", onEdit);
    bodyEl?.addEventListener("input", onEdit);

    pane.querySelector("#notes-undo")?.addEventListener("click", () => {
      const stack = state.notesHistoryStack[activeNote.id];
      if (!stack || !stack.length) return pushToast("当前没有可撤销的编辑", "info");
      activeNote.body = stack.pop();
      renderNotes(pane);
      pushToast(`已撤销（${state.notesMode === "source" ? "Markdown 源码模式可用" : "所见即所得模式"}）`, "info");
    });

    pane.querySelector("#notes-open-related-task")?.addEventListener("click", () => {
      state.tasksSelectedId = activeNote.relatedTaskId;
      state.tasksDetailOpen = true;
      window.HUHU_APP.switchScene("tasks");
      pushToast("已直达关联任务详情", "info");
    });
    pane.querySelector("[data-goto-ver]")?.addEventListener("click", () => {
      state.opsTab = "versioning";
      window.HUHU_APP.switchScene("ops-suite");
    });
    pane.querySelector("#notes-tech-toggle")?.addEventListener("click", () => {
      state.notesTechOpen = !state.notesTechOpen;
      renderNotes(pane);
    });
    pane.querySelector("#mem-view-forgotten")?.addEventListener("click", () => pushToast("已遗忘记录仅作拦截依据，不参与推荐", "info"));

    syncAllSegmented(pane);
  }

  /* -------------------------------------------------------------------------
   * 5. 收件箱（Inbox）：归档 5s 撤销 + 一步撤销处理 + 来源全中文 + 全目标深链
   * ------------------------------------------------------------------------- */
  const SOURCE_LABEL = { quick: "快速捕获", "note-excerpt": "笔记摘录", homecli: "Agent 终端" };

  function renderInbox(pane) {
    const items = state.inboxItems.filter((i) => i.status === state.inboxTab);
    const active = items.find((i) => i.id === state.inboxSelectedId) || items[0] || null;

    pane.innerHTML = `
      <div class="mod-page" id="scene-inbox">
        <div class="mod-head">
          <div class="mod-head-title">
            <h1>收件箱</h1>
            <p>归档立刻执行 + 5 秒撤销 · 撤销处理零确认弹窗 · 转换后一键直达任务/笔记</p>
          </div>
          <div class="hu-segmented" role="tablist" aria-label="收件箱分类">
            <span class="hu-segmented-pill" aria-hidden="true"></span>
            <button type="button" role="tab" aria-selected="${state.inboxTab === "pending"}" data-itab="pending">待处理 <span class="hu-num">${state.inboxItems.filter((i) => i.status === "pending").length}</span></button>
            <button type="button" role="tab" aria-selected="${state.inboxTab === "processed"}" data-itab="processed">已处理 <span class="hu-num">${state.inboxItems.filter((i) => i.status === "processed").length}</span></button>
          </div>
        </div>

        <div class="hu-md" id="inbox-md" style="--md-width: 340px">
          <div class="hu-md-master">
            <!-- 单一行内主入口，不向用户索要手动「来源」 -->
            <form id="inbox-quick-form" style="padding:10px 12px;border-bottom:1px solid var(--line);display:flex;gap:6px">
              <input class="hu-input" id="inbox-quick-input" placeholder="记下想法按 Enter 收集（自动记录来源）…" style="min-height:30px">
              <button type="submit" class="hu-btn primary compact">收集</button>
            </form>
            <div style="flex:1;overflow-y:auto">
              ${
                items.length
                  ? items
                      .map(
                        (item) => `
                      <div class="hu-collapse-row" data-inbox-collapse="${item.id}">
                        <div>
                          <div class="list-row ${active?.id === item.id ? "selected" : ""}" data-inbox-row="${item.id}">
                            <div class="list-row-main">
                              <div class="list-row-title">${esc(item.title)}</div>
                              <div class="list-row-sub">
                                <span class="hu-badge">${SOURCE_LABEL[item.source] || item.source}</span>
                                <span class="hu-num">${item.time}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>`
                      )
                      .join("")
                  : `<div style="padding:28px 16px;text-align:center;color:var(--muted);font-size:13px">这里已经清空啦</div>`
              }
            </div>
          </div>

          <div class="hu-md-detail">
            <button type="button" class="hu-md-back" id="inbox-back">${I("ChevronLeft", 15)} 返回收件箱<span class="hu-md-swipe-hint">← 左缘右滑返回</span></button>
            ${
              active
                ? `<div style="flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:14px">
                    <div class="row-flex" style="justify-content:space-between">
                      <span class="hu-badge">${SOURCE_LABEL[active.source] || active.source}</span>
                      <span class="hu-num" style="font-size:12px;color:var(--muted)">${active.time}</span>
                    </div>
                    <h2 style="margin:0;font-size:17px">${esc(active.title)}</h2>
                    <p style="margin:0;font-size:13.5px;line-height:1.65;color:var(--text)">${esc(active.body)}</p>

                    ${
                      active.status === "pending"
                        ? `<div class="row-flex">
                            <button type="button" class="hu-btn primary compact" id="inbox-to-task">${I("ListTodo", 13)} 转为任务</button>
                            <button type="button" class="hu-btn compact" id="inbox-to-note">${I("FileText", 13)} 转为笔记</button>
                            <button type="button" class="hu-btn ghost compact" id="inbox-archive">${I("Archive", 13)} 归档</button>
                          </div>`
                        : `<div class="hu-card" style="background:var(--success-bg);border-color:color-mix(in srgb,var(--success) 35%,transparent);display:flex;flex-direction:column;gap:10px">
                            <div class="row-flex" style="color:var(--success-text);font-weight:600;font-size:13px">
                              ${I("CheckCircle2", 15)} 已转为${active.convertedTo?.kind === "task" ? "任务" : "笔记"}：${esc(active.convertedTo?.title || "")}
                            </div>
                            <div class="row-flex">
                              <button type="button" class="hu-btn primary compact" id="inbox-jump-target">
                                ${I("ArrowUpRight", 13)} 打开原${active.convertedTo?.kind === "task" ? "任务" : "笔记"}
                              </button>
                              <button type="button" class="hu-btn compact" id="inbox-undo-processed">${I("Undo2", 13)} 撤销处理（一步直达）</button>
                            </div>
                          </div>`
                    }
                  </div>`
                : `<div style="padding:24px;color:var(--muted);font-size:13px">选择一条记录查看详情</div>`
            }
          </div>
        </div>
      </div>
    `;

    pane.querySelectorAll("[data-itab]").forEach((b) =>
      b.addEventListener("click", () => {
        state.inboxTab = b.dataset.itab;
        renderInbox(pane);
      })
    );
    pane.querySelector("#inbox-quick-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = pane.querySelector("#inbox-quick-input");
      const val = input.value.trim();
      if (!val) return;
      const item = { id: "in" + Date.now(), title: val, body: val, source: "quick", time: "刚刚", status: "pending" };
      state.inboxItems.unshift(item);
      state.inboxTab = "pending";
      state.inboxSelectedId = item.id;
      renderInbox(pane);
      pushToast("已收集到收件箱", "success");
    });
    pane.querySelectorAll("[data-inbox-row]").forEach((row) =>
      row.addEventListener("click", () => {
        state.inboxSelectedId = row.dataset.inboxRow;
        state.inboxDetailOpen = true;
        renderInbox(pane);
      })
    );
    pane.querySelector("#inbox-back")?.addEventListener("click", () => {
      state.inboxDetailOpen = false;
      renderInbox(pane);
    });
    pane.querySelector("#inbox-archive")?.addEventListener("click", () => {
      const idx = state.inboxItems.findIndex((x) => x.id === active.id);
      const row = pane.querySelector(`[data-inbox-collapse="${active.id}"]`);
      row?.classList.add("is-collapsing");
      setTimeout(() => {
        const [removed] = state.inboxItems.splice(idx, 1);
        renderInbox(pane);
        pushToast(`已归档「${removed.title}」`, "success", {
          action: {
            label: "撤销",
            onClick: () => {
              state.inboxItems.splice(idx, 0, removed);
              state.inboxSelectedId = removed.id;
              emit("refresh");
            },
          },
        });
      }, 160);
    });
    pane.querySelector("#inbox-to-task")?.addEventListener("click", () => {
      const newTask = { id: "t" + Date.now(), title: active.title, folder: "work", due: "今天", done: false, deps: [], subtasks: [], comments: [] };
      state.tasks.unshift(newTask);
      active.status = "processed";
      active.convertedTo = { kind: "task", id: newTask.id, title: newTask.title };
      state.inboxTab = "processed";
      renderInbox(pane);
      pushToast("已转为任务", "success", {
        action: {
          label: "打开原任务",
          onClick: () => {
            state.tasksSelectedId = newTask.id;
            state.tasksDetailOpen = true;
            window.HUHU_APP.switchScene("tasks");
          },
        },
      });
    });
    pane.querySelector("#inbox-to-note")?.addEventListener("click", () => {
      const newNote = { id: "note-" + Date.now(), title: active.title, folder: "收件箱转换", body: `# ${active.title}\n\n${active.body}`, relatedTaskId: "t1", updated: "刚刚" };
      state.notes.unshift(newNote);
      active.status = "processed";
      active.convertedTo = { kind: "note", id: newNote.id, title: newNote.title };
      state.inboxTab = "processed";
      renderInbox(pane);
      pushToast("已转为笔记", "success", {
        action: {
          label: "打开原笔记",
          onClick: () => {
            state.notesView = "all";
            state.notesSelectedId = newNote.id;
            window.HUHU_APP.switchScene("notes");
          },
        },
      });
    });
    pane.querySelector("#inbox-jump-target")?.addEventListener("click", () => {
      if (active.convertedTo?.kind === "task") {
        state.tasksSelectedId = active.convertedTo.id;
        state.tasksDetailOpen = true;
        window.HUHU_APP.switchScene("tasks");
      } else {
        state.notesView = "all";
        state.notesSelectedId = active.convertedTo?.id || state.notes[0].id;
        window.HUHU_APP.switchScene("notes");
      }
    });
    pane.querySelector("#inbox-undo-processed")?.addEventListener("click", () => {
      const prev = active.convertedTo;
      active.status = "pending";
      delete active.convertedTo;
      state.inboxTab = "pending";
      renderInbox(pane);
      pushToast("已恢复为待处理（零弹窗一步撤销）", "info", {
        action: {
          label: "还原",
          onClick: () => {
            active.status = "processed";
            active.convertedTo = prev;
            state.inboxTab = "processed";
            emit("refresh");
          },
        },
      });
    });

    attachMasterDetail(pane.querySelector("#inbox-md"), state.inboxDetailOpen, () => {
      state.inboxDetailOpen = false;
      renderInbox(pane);
    });
    syncAllSegmented(pane);
  }

  window.HUHU_VIEWS_CORE = {
    "motion-lab": renderMotionLab,
    home: renderHome,
    tasks: renderTasks,
    notes: renderNotes,
    inbox: renderInbox,
  };
})();
