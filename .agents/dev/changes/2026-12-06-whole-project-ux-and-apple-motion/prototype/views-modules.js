/* ============================================================================
 * Domain & System Interactive Views:
 * Automations, Mail & Ledger, Ops Suite (Safe/SSH/HomeCLI/Versioning), Settings
 * ============================================================================ */
(function () {
  const { esc, state, emit, formatBytes, pushToast, openDialog, closeDialog, openDrawer, showPopover, closePopover, syncAllSegmented, attachMasterDetail, triggerCopyButton, renderCopyBtn } = window.HUHU;
  const I = window.huIcon;

  /* -------------------------------------------------------------------------
   * 6. 自动化（Automations）：统一「计划 / 触发记录 / 运行结果」+ Toast + 精简筛选
   * ------------------------------------------------------------------------- */
  function renderAutomations(pane) {
    const filtered = state.autoPlans.filter((p) => {
      if (state.autoFilterStatus === "enabled" && !p.enabled) return false;
      if (state.autoFilterStatus === "paused" && p.enabled) return false;
      if (state.autoQuery.trim() && !p.title.includes(state.autoQuery.trim())) return false;
      return true;
    });

    pane.innerHTML = `
      <div class="mod-page" id="scene-automations">
        <div class="mod-head">
          <div class="mod-head-title">
            <h1>自动化计划</h1>
            <p>全页统一术语「计划 / 触发记录 / 运行结果」· 增删改启停全接 Toast 与撤销</p>
          </div>
          <div class="mod-head-actions">
            <button type="button" class="hu-btn primary compact" id="auto-new-plan">${I("Plus", 14)} 新建计划</button>
          </div>
        </div>

        <div class="mod-scroll">
          <div class="row-flex" style="justify-content:space-between">
            <div class="hu-segmented" role="tablist" aria-label="自动化视图">
              <span class="hu-segmented-pill" aria-hidden="true"></span>
              <button type="button" role="tab" aria-selected="${state.autoTab === "plans"}" data-atab="plans">${I("CalendarClock", 13)} 计划</button>
              <button type="button" role="tab" aria-selected="${state.autoTab === "triggers"}" data-atab="triggers">${I("Zap", 13)} 触发记录</button>
              <button type="button" role="tab" aria-selected="${state.autoTab === "runs"}" data-atab="runs">${I("Activity", 13)} 运行结果</button>
            </div>
            ${
              state.autoTab === "plans"
                ? `<div class="row-flex">
                    <div class="hu-search-wrap" data-filled="${state.autoQuery.length > 0}" style="width:180px">
                      ${I("Search", 13)}
                      <input class="hu-input" id="auto-search" value="${esc(state.autoQuery)}" placeholder="搜索计划…" style="min-height:28px">
                      <button type="button" class="hu-search-clear" id="auto-search-clear" aria-label="清除搜索">${I("X", 12)}</button>
                    </div>
                    <button type="button" class="hu-btn compact" id="auto-filter-pop" aria-haspopup="menu">
                      ${I("ListFilter", 13)} 筛选${state.autoFilterStatus !== "all" ? ` · ${state.autoFilterStatus === "enabled" ? "已启用" : "已暂停"}` : ""}
                    </button>
                  </div>`
                : ""
            }
          </div>

          ${
            state.autoTab === "plans"
              ? `<div class="hu-settings-group">
                  ${
                    filtered.length
                      ? filtered
                          .map(
                            (p) => `
                        <div class="hu-settings-row">
                          <div class="hu-settings-row-info">
                            <strong>${esc(p.title)}</strong>
                            <p>对象：${esc(p.targetTitle)} · ${esc(p.schedule)} · ${esc(p.lastRun)}</p>
                          </div>
                          <div class="row-flex">
                            <span class="hu-badge ${p.enabled ? "success" : ""}">${p.enabled ? "已启用" : "已暂停"}</span>
                            <button type="button" role="switch" aria-checked="${p.enabled}" class="hu-switch" data-auto-toggle="${p.id}" aria-label="切换 ${esc(p.title)}">
                              <span class="hu-switch-thumb"></span>
                            </button>
                            <button type="button" class="hu-btn compact ghost" data-auto-run="${p.id}">${I("Play", 12)} 立即运行</button>
                            <button type="button" class="hu-icon-btn compact" data-auto-menu="${p.id}" aria-label="更多操作" aria-haspopup="menu">${I("Ellipsis", 14)}</button>
                          </div>
                        </div>`
                          )
                          .join("")
                      : `<div style="padding:24px;text-align:center;color:var(--muted);font-size:13px">没有匹配的计划</div>`
                  }
                </div>`
              : state.autoTab === "triggers"
              ? `<div class="hu-settings-group">
                  <div class="hu-settings-row">
                    <div class="hu-settings-row-info"><strong>每日 09:00 汇总今日待办提醒</strong><p>今天 09:00 · 检查完成 · 已发送 1 条工作台提醒</p></div>
                    <span class="hu-badge success">已完成</span>
                  </div>
                  <div class="hu-settings-row">
                    <div class="hu-settings-row-info"><strong>每周五 17:30 生成周报草稿</strong><p>上周五 17:30 · 有待处理项 · 已生成笔记草稿</p></div>
                    <span class="hu-badge info">待审阅</span>
                  </div>
                </div>`
              : `<div class="hu-settings-group">
                  <div class="hu-settings-row">
                    <div class="hu-settings-row-info"><strong>周报草稿生成</strong><p>耗时 1.8 秒 · 写入「田野手记 / 周报」· 无错误</p></div>
                    <span class="hu-badge success">运行成功</span>
                  </div>
                </div>`
          }
        </div>
      </div>
    `;

    pane.querySelectorAll("[data-atab]").forEach((b) =>
      b.addEventListener("click", () => {
        state.autoTab = b.dataset.atab;
        renderAutomations(pane);
      })
    );

    const sInput = pane.querySelector("#auto-search");
    sInput?.addEventListener("input", () => {
      state.autoQuery = sInput.value;
      renderAutomations(pane);
      const next = pane.querySelector("#auto-search");
      if (next) {
        next.focus();
        next.setSelectionRange(next.value.length, next.value.length);
      }
    });
    pane.querySelector("#auto-search-clear")?.addEventListener("click", () => {
      state.autoQuery = "";
      renderAutomations(pane);
    });
    pane.querySelector("#auto-filter-pop")?.addEventListener("click", (e) => {
      showPopover(
        e.currentTarget,
        [
          ["all", "全部状态"],
          ["enabled", "仅已启用"],
          ["paused", "仅已暂停"],
        ]
          .map(([id, label]) => `<button type="button" class="hu-menu-item" data-af="${id}">${label}${state.autoFilterStatus === id ? `<span class="hu-menu-hint">当前</span>` : ""}</button>`)
          .join(""),
        (pop) => {
          pop.querySelectorAll("[data-af]").forEach((b) =>
            b.addEventListener("click", () => {
              state.autoFilterStatus = b.dataset.af;
              closePopover(true);
              renderAutomations(pane);
            })
          );
        }
      );
    });

    pane.querySelectorAll("[data-auto-toggle]").forEach((b) =>
      b.addEventListener("click", () => {
        const p = state.autoPlans.find((x) => x.id === b.dataset.autoToggle);
        if (!p) return;
        const prev = p.enabled;
        p.enabled = !prev;
        renderAutomations(pane);
        pushToast(`${p.enabled ? "已启用" : "已暂停"}「${p.title}」`, "success", {
          action: {
            label: "撤销",
            onClick: () => {
              p.enabled = prev;
              emit("refresh");
            },
          },
        });
      })
    );

    pane.querySelectorAll("[data-auto-run]").forEach((b) =>
      b.addEventListener("click", () => {
        const p = state.autoPlans.find((x) => x.id === b.dataset.autoRun);
        b.disabled = true;
        b.innerHTML = `${I("LoaderCircle", 12, "hu-spin")} 运行中`;
        setTimeout(() => {
          p.lastRun = "刚刚 · 运行成功";
          renderAutomations(pane);
          pushToast(`已立即运行「${p.title}」`, "success");
        }, 480);
      })
    );

    pane.querySelectorAll("[data-auto-menu]").forEach((b) =>
      b.addEventListener("click", () => {
        const p = state.autoPlans.find((x) => x.id === b.dataset.autoMenu);
        showPopover(
          b,
          `
            <button type="button" class="hu-menu-item" data-am="runs">${I("Activity", 14)} 查看运行结果</button>
            <div class="hu-menu-sep"></div>
            <button type="button" class="hu-menu-item danger" data-am="del">${I("Trash2", 14)} 删除计划</button>
          `,
          (pop) => {
            pop.querySelector('[data-am="runs"]').addEventListener("click", () => {
              closePopover();
              state.autoTab = "runs";
              renderAutomations(pane);
            });
            pop.querySelector('[data-am="del"]').addEventListener("click", () => {
              closePopover();
              const idx = state.autoPlans.findIndex((x) => x.id === p.id);
              const [removed] = state.autoPlans.splice(idx, 1);
              renderAutomations(pane);
              pushToast(`已删除计划「${removed.title}」`, "success", {
                action: { label: "撤销", onClick: () => { state.autoPlans.splice(idx, 0, removed); emit("refresh"); } },
              });
            });
          }
        );
      })
    );

    // 新建计划：行内校验 + 智能「创建后立即启用」
    pane.querySelector("#auto-new-plan").addEventListener("click", () => {
      openDialog({
        title: "新建计划",
        description: "安全提醒类计划默认创建后立即启用，不再强迫二次开启。",
        bodyHtml: `
          <div class="hu-field">
            <label for="np-title">计划名称</label>
            <input id="np-title" class="hu-input" placeholder="例如：每晚 21:00 提醒核对账单" data-autofocus>
            <p class="hu-field-err" id="np-err" hidden>请先输入计划名称再保存。</p>
          </div>
          <div class="hu-field">
            <label for="np-sched">执行频率</label>
            <select id="np-sched" class="hu-select">
              <option value="每天 09:00">每天 09:00</option>
              <option value="每晚 21:00">每晚 21:00</option>
              <option value="每周五 17:30">每周五 17:30</option>
              <option value="状态观察">状态观察（按条件触发）</option>
            </select>
          </div>
          <label class="row-flex" style="font-size:13px;cursor:pointer">
            <input type="checkbox" id="np-enable" checked style="accent-color:var(--accent-strong)"> 创建后立即启用
          </label>
        `,
        footHtml: `
          <button type="button" class="hu-btn" data-dialog-close>取消</button>
          <button type="button" class="hu-btn primary" id="np-submit">保存计划</button>
        `,
        onMount: (box) => {
          box.querySelector("#np-submit").addEventListener("click", () => {
            const input = box.querySelector("#np-title");
            const err = box.querySelector("#np-err");
            const title = input.value.trim();
            if (!title) {
              input.setAttribute("aria-invalid", "true");
              err.hidden = false;
              input.classList.remove("hu-shake");
              void input.offsetWidth;
              input.classList.add("hu-shake");
              input.focus();
              return;
            }
            const enabled = box.querySelector("#np-enable").checked;
            const schedule = box.querySelector("#np-sched").value;
            state.autoPlans.unshift({
              id: "p" + Date.now(),
              title,
              targetTitle: "田野手记",
              schedule,
              enabled,
              lastRun: enabled ? "等待首次触发" : "已暂停",
            });
            closeDialog();
            renderAutomations(pane);
            pushToast(`已创建并${enabled ? "立即启用" : "保存"}「${title}」`, "success");
          });
        },
      });
    });

    syncAllSegmented(pane);
  }

  /* -------------------------------------------------------------------------
   * 7. 邮件与账本（Mail & Ledger）
   * ------------------------------------------------------------------------- */
  function renderMailLedger(pane) {
    pane.innerHTML = `
      <div class="mod-page" id="scene-mail-ledger">
        <div class="mod-head">
          <div class="row-flex">
            <div class="hu-segmented" role="tablist" aria-label="生活模块">
              <span class="hu-segmented-pill" aria-hidden="true"></span>
              <button type="button" role="tab" aria-selected="${state.mlTab === "mail"}" data-mltab="mail">${I("Mail", 13)} 邮件（智能接入）</button>
              <button type="button" role="tab" aria-selected="${state.mlTab === "ledger"}" data-mltab="ledger">${I("Wallet", 13)} 账本（即时筛选与导入）</button>
            </div>
          </div>
          <div class="mod-head-actions">
            ${
              state.mlTab === "mail"
                ? `<button type="button" class="hu-btn primary compact" id="mail-add-account">${I("Plus", 14)} 添加邮箱</button>`
                : `<button type="button" class="hu-btn primary compact" id="ledger-import-btn">${I("Upload", 14)} 导入账单</button>`
            }
          </div>
        </div>
        <div id="ml-content" style="flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden"></div>
      </div>
    `;

    pane.querySelectorAll("[data-mltab]").forEach((b) =>
      b.addEventListener("click", () => {
        state.mlTab = b.dataset.mltab;
        renderMailLedger(pane);
      })
    );

    const body = pane.querySelector("#ml-content");
    if (state.mlTab === "mail") renderMailBody(body, pane);
    else renderLedgerBody(body, pane);
    syncAllSegmented(pane);
  }

  function renderMailBody(container, pane) {
    const active = state.mails.find((m) => m.id === state.mailSelectedId) || state.mails[0];
    container.innerHTML = `
      <div class="hu-md" id="mail-md" style="--md-width:340px">
        <div class="hu-md-master">
          <div style="padding:8px 12px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between">
            <span class="hu-badge accent">默认显示：全部最近往来</span>
            <button type="button" class="hu-btn compact ghost" id="mail-accounts-drawer">${I("Menu", 13)} 账号</button>
          </div>
          <div style="flex:1;overflow-y:auto">
            ${state.mails
              .map(
                (m) => `
              <div class="list-row ${active?.id === m.id ? "selected" : ""}" data-mail-pick="${m.id}">
                <div class="list-row-main">
                  <div class="row-flex" style="justify-content:space-between">
                    <strong style="font-size:13px">${esc(m.from)}</strong>
                    <span class="hu-num" style="font-size:11px;color:var(--muted)">${m.time}</span>
                  </div>
                  <div class="list-row-title" style="font-size:12.5px">${esc(m.subject)}</div>
                  <div class="list-row-sub"><span>${esc(m.snippet)}</span></div>
                </div>
              </div>`
              )
              .join("")}
          </div>
        </div>
        <div class="hu-md-detail">
          <button type="button" class="hu-md-back" id="mail-back">${I("ChevronLeft", 15)} 返回收件箱<span class="hu-md-swipe-hint">← 左缘右滑返回</span></button>
          ${
            active
              ? `<div style="flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:12px">
                  <div class="row-flex" style="justify-content:space-between">
                    <h2 style="margin:0;font-size:16.5px">${esc(active.subject)}</h2>
                    <span class="hu-badge hu-num">附件 ${formatBytes(active.sizeBytes)}</span>
                  </div>
                  <div style="font-size:12px;color:var(--muted)">发件人：${esc(active.from)} &lt;${esc(active.email)}&gt; · ${active.time}</div>
                  <div class="hu-card" style="font-size:13.5px;line-height:1.65">${esc(active.snippet)}</div>
                  <!-- 邮件 AI：默认预选清洗后正文，一键出摘要 -->
                  <div class="hu-card" style="display:flex;flex-direction:column;gap:8px;background:var(--sidebar)">
                    <div class="row-flex" style="justify-content:space-between">
                      <strong style="font-size:13px">${I("Sparkles", 13)} 邮件 AI 助手</strong>
                      <button type="button" class="hu-btn primary compact" id="mail-ai-go" ${state.mailAiBusy ? "disabled" : ""}>
                        ${state.mailAiBusy ? `${I("LoaderCircle", 12, "hu-spin")} 整理中…` : "一键总结正文（已自动预选）"}
                      </button>
                    </div>
                    ${state.mailAiResult ? `<p style="margin:0;font-size:12.5px;color:var(--text)">${esc(state.mailAiResult)}</p>` : `<p style="margin:0;font-size:12px;color:var(--muted)">无需手动在只读文本框里划选文字，直接点击即可总结全文。</p>`}
                  </div>
                </div>`
              : ""
          }
        </div>
      </div>
    `;

    container.querySelectorAll("[data-mail-pick]").forEach((row) =>
      row.addEventListener("click", () => {
        state.mailSelectedId = row.dataset.mailPick;
        state.mailDetailOpen = true;
        state.mailAiResult = "";
        renderMailBody(container, pane);
      })
    );
    container.querySelector("#mail-back")?.addEventListener("click", () => {
      state.mailDetailOpen = false;
      renderMailBody(container, pane);
    });
    container.querySelector("#mail-accounts-drawer")?.addEventListener("click", () => {
      openDrawer({
        side: "left",
        title: "邮箱账号",
        bodyHtml: `<div class="hu-settings-group"><div class="hu-settings-row"><strong>work@gmail.com</strong><span class="hu-badge success">已同步</span></div></div>`,
      });
    });
    container.querySelector("#mail-ai-go")?.addEventListener("click", () => {
      state.mailAiBusy = true;
      renderMailBody(container, pane);
      setTimeout(() => {
        state.mailAiBusy = false;
        state.mailAiResult = "要点：1) 认可弹窗打断接续与手机左缘返回手感；2) 建议退场再加快 20ms 至 140ms。";
        renderMailBody(container, pane);
      }, 420);
    });

    // 添加邮箱：按域名自动识别服务商 + 进入 Step 2 自动验证连接
    pane.querySelector("#mail-add-account")?.addEventListener("click", () => {
      openDialog({
        title: "添加邮箱账号",
        description: "输入邮箱地址后系统自动识别服务商与最佳连接方式，无需手填 IMAP/SMTP。",
        bodyHtml: `
          <div class="hu-field">
            <label for="ma-email">邮箱地址</label>
            <input id="ma-email" class="hu-input" type="email" placeholder="试试输入 alice@gmail.com 或 bob@qq.com" data-autofocus>
            <p class="hu-field-help" id="ma-detected">将根据域名自动匹配服务商…</p>
          </div>
          <div id="ma-verify-box" hidden class="hu-card row-flex">
            ${I("LoaderCircle", 15, "hu-spin")}
            <span id="ma-verify-text" style="font-size:13px">正在自动验证连接并读取收件箱…</span>
          </div>
        `,
        footHtml: `
          <button type="button" class="hu-btn" data-dialog-close>取消</button>
          <button type="button" class="hu-btn primary" id="ma-next">下一步（自动测试连接）</button>
        `,
        onMount: (box) => {
          const emailEl = box.querySelector("#ma-email");
          const detEl = box.querySelector("#ma-detected");
          const detect = (v) => {
            if (v.includes("@gmail.com")) return "已自动识别：Gmail · 推荐 Google 授权登录（IMAP/SMTP 已自动配置）";
            if (v.includes("@qq.com")) return "已自动识别：QQ 邮箱 · 自动配置 imap.qq.com:993（SSL）";
            if (v.includes("@outlook.com") || v.includes("@hotmail.com")) return "已自动识别：Outlook / Microsoft 365 · 自动配置安全授权";
            if (v.includes("@163.com")) return "已自动识别：网易 163 邮箱 · 自动配置加密端口";
            return "将根据域名自动匹配服务商…";
          };
          emailEl.addEventListener("input", () => {
            detEl.textContent = detect(emailEl.value.trim().toLowerCase());
          });
          box.querySelector("#ma-next").addEventListener("click", () => {
            const addr = emailEl.value.trim() || "alice@gmail.com";
            const vbox = box.querySelector("#ma-verify-box");
            const nextBtn = box.querySelector("#ma-next");
            vbox.hidden = false;
            nextBtn.disabled = true;
            setTimeout(() => {
              closeDialog();
              pushToast(`已自动验证并接入 ${addr}`, "success");
            }, 650);
          });
        },
      });
    });

    attachMasterDetail(container.querySelector("#mail-md"), state.mailDetailOpen, () => {
      state.mailDetailOpen = false;
      renderMailBody(container, pane);
    });
  }

  function renderLedgerBody(container, pane) {
    const minNum = parseFloat(state.ledgerMin);
    const list = state.ledgerRecords.filter((r) => {
      if (state.ledgerKind !== "all" && r.kind !== state.ledgerKind) return false;
      if (state.ledgerQuery.trim() && !(r.title + r.category).includes(state.ledgerQuery.trim())) return false;
      if (!Number.isNaN(minNum) && r.amount < minNum) return false;
      return true;
    });
    const hasFilter = state.ledgerKind !== "all" || state.ledgerQuery.trim() !== "" || state.ledgerMin !== "";
    const totalExp = list.filter((r) => r.kind === "expense").reduce((a, b) => a + b.amount, 0);
    const totalInc = list.filter((r) => r.kind === "income").reduce((a, b) => a + b.amount, 0);
    const bars = state.ledgerChartMode === "month" ? [0.42, 0.78, 0.55, 0.91, 0.64] : [0.68, 0.35, 0.82, 0.48, 0.72];

    container.innerHTML = `
      <div class="mod-scroll">
        <!-- 统一即时筛选（输入/切换立即生效，单币种输金额不报错，无筛选隐藏清除按钮） -->
        <div class="row-flex">
          <div class="hu-search-wrap" data-filled="${state.ledgerQuery.length > 0}" style="flex:1;min-width:150px">
            ${I("Search", 13)}
            <input class="hu-input" id="lg-search" value="${esc(state.ledgerQuery)}" placeholder="即时搜索流水或分类与标签…" style="min-height:30px">
          </div>
          <select class="hu-select" id="lg-kind" style="width:auto;min-height:30px">
            <option value="all" ${state.ledgerKind === "all" ? "selected" : ""}>全部收支</option>
            <option value="expense" ${state.ledgerKind === "expense" ? "selected" : ""}>支出</option>
            <option value="income" ${state.ledgerKind === "income" ? "selected" : ""}>收入</option>
          </select>
          <input class="hu-input hu-num" id="lg-min" value="${esc(state.ledgerMin)}" placeholder="最低金额 (自动 CNY)" style="width:155px;min-height:30px">
          ${hasFilter ? `<button type="button" class="hu-btn compact ghost" id="lg-clear">清除筛选</button>` : ""}
        </div>

        <div class="home-columns">
          <div class="hu-card">
            <div class="row-flex" style="justify-content:space-between;margin-bottom:8px">
              <strong style="font-size:13.5px">收支趋势（支持减少动效感知）</strong>
              <button type="button" class="hu-btn micro" id="lg-toggle-chart">${state.ledgerChartMode === "month" ? "切至本周" : "切至本月"}</button>
            </div>
            <div class="chart-bars">
              ${bars
                .map((h, i) => `<div class="chart-col"><div class="chart-bar-wrap"><div class="chart-bar-fill" style="--h:${h}"></div></div><span style="font-size:11px;color:var(--muted)">第${i + 1}期</span></div>`)
                .join("")}
            </div>
          </div>

          <div class="hu-card" style="display:flex;flex-direction:column;justify-content:center;gap:10px">
            <div class="row-flex" style="justify-content:space-between"><span style="color:var(--muted);font-size:12.5px">筛选支出合计</span><strong class="hu-num" style="font-size:18px;color:var(--danger-text)">-¥${totalExp.toFixed(2)}</strong></div>
            <div class="row-flex" style="justify-content:space-between"><span style="color:var(--muted);font-size:12.5px">筛选收入合计</span><strong class="hu-num" style="font-size:18px;color:var(--success-text)">+¥${totalInc.toFixed(2)}</strong></div>
            <p style="margin:0;font-size:11.5px;color:var(--muted)">单币种账本输入最低金额直接生效，不再弹窗要求先选币种。</p>
          </div>
        </div>

        <!-- 行操作收敛为「编辑 + 更多（含复制撤销与一步直删）」 -->
        <div class="hu-settings-group">
          ${list
            .map(
              (r) => `
            <div class="hu-settings-row">
              <div class="hu-settings-row-info">
                <strong>${esc(r.title)}</strong>
                <p>${esc(r.category)} · ${esc(r.account)} · <span class="hu-num">${r.date}</span></p>
              </div>
              <div class="row-flex">
                <strong class="hu-num" style="color:${r.kind === "income" ? "var(--success-text)" : "var(--text)"}">${r.kind === "income" ? "+" : "-"}¥${r.amount.toFixed(2)}</strong>
                <button type="button" class="hu-btn compact ghost" data-lg-more="${r.id}" aria-haspopup="menu">${I("Ellipsis", 14)}</button>
              </div>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `;

    const sEl = container.querySelector("#lg-search");
    sEl?.addEventListener("input", () => {
      state.ledgerQuery = sEl.value;
      renderLedgerBody(container, pane);
      const next = container.querySelector("#lg-search");
      if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
    });
    container.querySelector("#lg-kind")?.addEventListener("change", (e) => {
      state.ledgerKind = e.target.value;
      renderLedgerBody(container, pane);
    });
    const mEl = container.querySelector("#lg-min");
    mEl?.addEventListener("input", () => {
      state.ledgerMin = mEl.value;
      renderLedgerBody(container, pane);
      const next = container.querySelector("#lg-min");
      if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
    });
    container.querySelector("#lg-clear")?.addEventListener("click", () => {
      state.ledgerQuery = "";
      state.ledgerKind = "all";
      state.ledgerMin = "";
      renderLedgerBody(container, pane);
    });
    container.querySelector("#lg-toggle-chart")?.addEventListener("click", () => {
      state.ledgerChartMode = state.ledgerChartMode === "month" ? "week" : "month";
      renderLedgerBody(container, pane);
    });
    container.querySelectorAll("[data-lg-more]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const rec = state.ledgerRecords.find((x) => x.id === btn.dataset.lgMore);
        showPopover(
          btn,
          `
            <button type="button" class="hu-menu-item" data-lm="clone">${I("Copy", 14)} 复制一笔（可撤销）</button>
            <div class="hu-menu-sep"></div>
            <button type="button" class="hu-menu-item danger" data-lm="del">${I("Trash2", 14)} 删除此流水</button>
          `,
          (pop) => {
            pop.querySelector('[data-lm="clone"]').addEventListener("click", () => {
              closePopover();
              const copy = { ...rec, id: "l" + Date.now(), date: "2026-12-06" };
              state.ledgerRecords.unshift(copy);
              renderLedgerBody(container, pane);
              pushToast(`已复制「${rec.title}」`, "success", {
                action: { label: "撤销", onClick: () => { state.ledgerRecords = state.ledgerRecords.filter((x) => x.id !== copy.id); emit("refresh"); } },
              });
            });
            pop.querySelector('[data-lm="del"]').addEventListener("click", () => {
              closePopover();
              const idx = state.ledgerRecords.findIndex((x) => x.id === rec.id);
              const [removed] = state.ledgerRecords.splice(idx, 1);
              renderLedgerBody(container, pane);
              pushToast(`已删除「${removed.title}」`, "success", {
                action: { label: "撤销", onClick: () => { state.ledgerRecords.splice(idx, 0, removed); emit("refresh"); } },
              });
            });
          }
        );
      })
    );

    // 文件优先智能导入
    pane.querySelector("#ledger-import-btn")?.addEventListener("click", () => {
      openDialog({
        title: "导入外部账单",
        description: "直接选入或拖放账单文件，系统自动识别微信 / 支付宝 / 京东 / 通用 CSV 与默认工作台时区。",
        bodyHtml: `
          <div class="row-flex">
            <button type="button" class="hu-btn" data-sim-file="wechat.xlsx">${I("Upload", 14)} 模拟选入：微信账单.xlsx</button>
            <button type="button" class="hu-btn" data-sim-file="alipay.csv">${I("Upload", 14)} 模拟选入：支付宝账单.csv</button>
          </div>
          <div id="imp-result" hidden class="hu-card" style="font-size:12.5px"></div>
        `,
        footHtml: `<button type="button" class="hu-btn" data-dialog-close>关闭</button>`,
        onMount: (box) => {
          box.querySelectorAll("[data-sim-file]").forEach((b) =>
            b.addEventListener("click", () => {
              const name = b.dataset.simFile;
              const isWx = name.endsWith(".xlsx");
              const res = box.querySelector("#imp-result");
              res.hidden = false;
              res.innerHTML = `<strong style="color:var(--success-text)">✓ 自动识别为「${isWx ? "微信支付 XLSX" : "支付宝 CSV"}」</strong><p style="margin:4px 0 0;color:var(--muted)">已继承工作台时区（Asia/Shanghai），无时间歧义行，跳过无关的转入/夏令时列，共识别 12 笔可导入。</p>`;
              pushToast(`已自动识别 ${name} 格式`, "success");
            })
          );
        },
      });
    });
  }

  /* -------------------------------------------------------------------------
   * 8. 工具套件（Safe / SSH / HomeCLI / Versioning）
   * ------------------------------------------------------------------------- */
  let safeCooldownTimer = null;
  let safeCopyTimer = null;
  let sshBarTimer = null;

  function renderOpsSuite(pane) {
    clearInterval(sshBarTimer);
    pane.innerHTML = `
      <div class="mod-page" id="scene-ops">
        <div class="mod-head">
          <div class="hu-segmented" role="tablist" aria-label="安全与运维工具">
            <span class="hu-segmented-pill" aria-hidden="true"></span>
            <button type="button" role="tab" aria-selected="${state.opsTab === "safe"}" data-otab="safe">${I("Lock", 13)} 保险箱</button>
            <button type="button" role="tab" aria-selected="${state.opsTab === "ssh"}" data-otab="ssh">${I("Server", 13)} 远程连接</button>
            <button type="button" role="tab" aria-selected="${state.opsTab === "homecli"}" data-otab="homecli">${I("SquareTerminal", 13)} 工作空间</button>
            <button type="button" role="tab" aria-selected="${state.opsTab === "versioning"}" data-otab="versioning">${I("GitBranch", 13)} 版本历史</button>
          </div>
        </div>
        <div id="ops-body" style="flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden"></div>
      </div>
    `;
    pane.querySelectorAll("[data-otab]").forEach((b) =>
      b.addEventListener("click", () => {
        state.opsTab = b.dataset.otab;
        renderOpsSuite(pane);
      })
    );
    const body = pane.querySelector("#ops-body");
    if (state.opsTab === "safe") renderSafe(body);
    else if (state.opsTab === "ssh") renderSsh(body);
    else if (state.opsTab === "homecli") renderHomecli(body);
    else renderVersioning(body);
    syncAllSegmented(pane);
  }

  function renderSafe(container) {
    if (!state.safeUnlocked) {
      container.innerHTML = `
        <div class="mod-scroll" style="align-items:center;justify-content:center">
          <form id="safe-unlock-form" class="hu-card" style="width:min(360px,100%);display:flex;flex-direction:column;gap:12px">
            <div class="row-flex">${I("Lock", 18)}<strong style="font-size:15px">解锁个人保险箱</strong></div>
            <p style="margin:0;font-size:12px;color:var(--muted)">口令框自动聚焦；演示正确密码 <code>1234</code>，输错 3 次体验真实 1 秒递减冷却倒计时与微颤反馈。</p>
            <div class="hu-field">
              <label for="safe-pw">主密码</label>
              <input id="safe-pw" type="password" class="hu-input" placeholder="输入 1234 解锁，或任意错误值测试冷却" ${state.safeCooldown > 0 ? "disabled" : ""}>
              <p class="hu-field-err" id="safe-err" ${state.safeCooldown > 0 ? "" : "hidden"}>${state.safeCooldown > 0 ? `尝试过多，请 <span class="hu-num">${state.safeCooldown}</span> 秒后重试` : ""}</p>
            </div>
            <button type="submit" class="hu-btn primary" id="safe-unlock-btn" ${state.safeCooldown > 0 ? "disabled" : ""}>解锁</button>
          </form>
        </div>
      `;
      const pw = container.querySelector("#safe-pw");
      if (state.safeCooldown === 0) pw?.focus({ preventScroll: true });
      container.querySelector("#safe-unlock-form").addEventListener("submit", (e) => {
        e.preventDefault();
        if (state.safeCooldown > 0) return;
        const btn = container.querySelector("#safe-unlock-btn");
        const val = pw.value;
        btn.disabled = true;
        btn.innerHTML = `${I("LoaderCircle", 13, "hu-spin")} 正在验证…`;
        setTimeout(() => {
          if (val === "1234") {
            state.safeUnlocked = true;
            state.safeFailCount = 0;
            renderSafe(container);
            pushToast("保险箱已解锁", "success");
          } else {
            state.safeFailCount += 1;
            if (state.safeFailCount >= 3) {
              state.safeCooldown = 10;
              clearInterval(safeCooldownTimer);
              safeCooldownTimer = setInterval(() => {
                state.safeCooldown = Math.max(0, state.safeCooldown - 1);
                if (state.safeCooldown === 0) {
                  clearInterval(safeCooldownTimer);
                  state.safeFailCount = 0;
                }
                if (state.opsTab === "safe" && !state.safeUnlocked) renderSafe(container);
              }, 1000);
            }
            renderSafe(container);
            const err = container.querySelector("#safe-err");
            const input = container.querySelector("#safe-pw");
            if (err && state.safeCooldown === 0) {
              err.hidden = false;
              err.textContent = `密码不正确（演示密码 1234，再错 ${3 - state.safeFailCount} 次触发冷却）`;
            }
            if (input) {
              input.setAttribute("aria-invalid", "true");
              input.classList.add("hu-shake");
              input.focus();
            }
          }
        }, 300);
      });
      return;
    }

    const items = state.safeItems.filter((s) => (s.title + s.user + s.url).toLowerCase().includes(state.safeQuery.trim().toLowerCase()));
    container.innerHTML = `
      <div class="mod-scroll">
        <div class="row-flex" style="justify-content:space-between">
          <div class="hu-search-wrap" data-filled="${state.safeQuery.length > 0}" style="flex:1;min-width:160px">
            ${I("Search", 13)}
            <input class="hu-input" id="safe-search" value="${esc(state.safeQuery)}" placeholder="搜索账号（新增保存后不清空筛选）…" style="min-height:30px">
          </div>
          ${state.safeCopyCountdown > 0 ? `<span class="hu-badge warning hu-num" id="safe-clip-badge">${I("Clock", 12)} 剪贴板 ${state.safeCopyCountdown}s 后自动清除</span>` : ""}
          <button type="button" class="hu-btn compact" id="safe-add-item">${I("Plus", 13)} 新增条目</button>
          <button type="button" class="hu-btn compact ghost" id="safe-lock-now">${I("Lock", 13)} 立即锁定</button>
        </div>
        <div class="hu-settings-group">
          ${items
            .map(
              (s) => `
            <div class="hu-settings-row">
              <div class="hu-settings-row-info">
                <strong>${esc(s.title)}</strong>
                <p>账号：${esc(s.user)} · ${esc(s.url)} · 密码：<code>${state.safeRevealId === s.id ? esc(s.secret) : "••••••••••••"}</code></p>
              </div>
              <div class="row-flex">
                ${renderCopyBtn(s.user, "复制账号")}
                ${renderCopyBtn(s.secret, "复制密码", `data-copy-secret="1"`)}
                <button type="button" class="hu-icon-btn compact" data-safe-eye="${s.id}" aria-label="显示或隐藏密码">${I(state.safeRevealId === s.id ? "EyeOff" : "Eye", 14)}</button>
              </div>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `;
    const sq = container.querySelector("#safe-search");
    sq?.addEventListener("input", () => {
      state.safeQuery = sq.value;
      renderSafe(container);
      const next = container.querySelector("#safe-search");
      if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
    });
    container.querySelector("#safe-lock-now").addEventListener("click", () => {
      state.safeUnlocked = false;
      state.safeRevealId = null;
      renderSafe(container);
      pushToast("保险箱已锁定", "info");
    });
    container.querySelectorAll("[data-safe-eye]").forEach((b) =>
      b.addEventListener("click", () => {
        state.safeRevealId = state.safeRevealId === b.dataset.safeEye ? null : b.dataset.safeEye;
        renderSafe(container);
      })
    );
    container.querySelectorAll(".hu-copy-btn").forEach((b) =>
      b.addEventListener("click", () => {
        const isSecret = b.dataset.copySecret === "1";
        triggerCopyButton(b, b.dataset.copy, isSecret ? "已复制密码 · 30 秒后自动清除" : "已复制账号");
        if (isSecret) {
          state.safeCopyCountdown = 30;
          clearInterval(safeCopyTimer);
          safeCopyTimer = setInterval(() => {
            state.safeCopyCountdown = Math.max(0, state.safeCopyCountdown - 1);
            const badge = document.getElementById("safe-clip-badge");
            if (badge) badge.innerHTML = `${I("Clock", 12)} 剪贴板 ${state.safeCopyCountdown}s 后自动清除`;
            if (state.safeCopyCountdown === 0) {
              clearInterval(safeCopyTimer);
              if (state.opsTab === "safe" && state.safeUnlocked) renderSafe(container);
            }
          }, 1000);
          renderSafe(container);
        }
      })
    );
    container.querySelector("#safe-add-item").addEventListener("click", () => {
      openDialog({
        title: "新增账号条目",
        description: "输入 github.com 自动补全 https://，保存后完整保留当前搜索词不闪白。",
        bodyHtml: `
          <div class="hu-field"><label>名称</label><input id="se-title" class="hu-input" value="Linear 项目协作" data-autofocus></div>
          <div class="hu-field"><label>网址（可省略 https://）</label><input id="se-url" class="hu-input" value="linear.app"></div>
          <div class="hu-field"><label>账号</label><input id="se-user" class="hu-input" value="wta@example.com"></div>
        `,
        footHtml: `<button type="button" class="hu-btn" data-dialog-close>取消</button><button type="button" class="hu-btn primary" id="se-save">保存</button>`,
        onMount: (box) => {
          box.querySelector("#se-save").addEventListener("click", () => {
            let url = box.querySelector("#se-url").value.trim();
            if (url && !/^https?:\/\//i.test(url)) url = "https://" + url;
            state.safeItems.unshift({
              id: "s" + Date.now(),
              title: box.querySelector("#se-title").value.trim() || "未命名条目",
              url,
              user: box.querySelector("#se-user").value.trim(),
              secret: "AutoGen#2026!",
            });
            closeDialog();
            renderSafe(container);
            pushToast(`已保存（网址已自动规范为 ${url}，搜索筛选已保留）`, "success");
          });
        },
      });
    });
  }

  function renderSsh(container) {
    container.innerHTML = `
      <div class="mod-scroll">
        <div class="row-flex" style="justify-content:space-between">
          <div class="row-flex">
            <span class="hu-badge ${state.sshConnected ? "success" : ""}">
              <span class="wb-dot-ok ${state.sshConnected ? "hu-breathe" : ""}" style="display:inline-block"></span>
              prod-tokyo-01 · ${state.sshConnected ? `运行中（${state.sshRunningShells} 个活动终端）` : "已断开"}
            </span>
            <span class="hu-badge hu-num">下行 1.4 MB/s · 运行 1 天 4 小时</span>
          </div>
          <div class="row-flex">
            <button type="button" class="hu-btn compact" id="ssh-open-right">${I("PanelRight", 13)} 监控面板（右侧滑出）</button>
            <button type="button" class="hu-btn compact danger" id="ssh-disconnect" ${!state.sshConnected ? "disabled" : ""}>断开连接</button>
          </div>
        </div>
        <div class="term-box">
          <div class="row-flex" style="justify-content:space-between;margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid var(--line)">
            <span>终端分屏 #1 · tail -f /var/log/huhu-host.log</span>
            <button type="button" class="hu-icon-btn micro" id="ssh-close-pane" aria-label="关闭终端分屏">${I("X", 13)}</button>
          </div>
          <div>[11:08:02] host-listener ready on https://huhu.local (4 sessions)</div>
          <div>[11:08:14] snapshot verified · 0 warnings</div>
        </div>
        <div class="hu-card">
          <div class="row-flex" style="justify-content:space-between;margin-bottom:8px">
            <strong style="font-size:13px">实时 CPU 负载（transform: scaleY() 零重排）</strong>
            <span class="hu-badge">不显示无效的「GPU: 未提供」</span>
          </div>
          <div class="spark-bars" id="ssh-bars">
            ${state.sshCpuBars.map((v) => `<span class="spark-bar" style="--val:${v}"></span>`).join("")}
          </div>
        </div>
      </div>
    `;

    sshBarTimer = setInterval(() => {
      if (state.opsTab !== "ssh" || state.activeScene !== "ops-suite") return clearInterval(sshBarTimer);
      state.sshCpuBars = state.sshCpuBars.map((v) => Number(Math.min(0.95, Math.max(0.15, v + (Math.random() - 0.5) * 0.25)).toFixed(2)));
      container.querySelectorAll("#ssh-bars .spark-bar").forEach((bar, i) => bar.style.setProperty("--val", String(state.sshCpuBars[i])));
    }, 1400);

    const confirmKill = (actionLabel) => {
      openDialog({
        title: `${actionLabel}？`,
        description: `当前仍有 ${state.sshRunningShells} 个运行中的远端终端进程，直接关闭将中断正在执行的命令。`,
        bodyHtml: `<p style="margin:0;font-size:13px;color:var(--muted)">关闭分屏、断开连接与关闭标签现已统一执行活跃进程保护（P7）。</p>`,
        footHtml: `<button type="button" class="hu-btn" data-dialog-close>保留运行</button><button type="button" class="hu-btn danger" id="ssh-kill-yes">确认${actionLabel}</button>`,
        onMount: (box) => {
          box.querySelector("#ssh-kill-yes").addEventListener("click", () => {
            state.sshConnected = false;
            state.sshRunningShells = 0;
            closeDialog();
            renderSsh(container);
            pushToast("已安全断开远端连接", "info");
          });
        },
      });
    };
    container.querySelector("#ssh-disconnect")?.addEventListener("click", () => confirmKill("断开连接"));
    container.querySelector("#ssh-close-pane")?.addEventListener("click", () => confirmKill("关闭当前终端分屏"));
    container.querySelector("#ssh-open-right")?.addEventListener("click", () => {
      openDrawer({
        side: "right",
        title: "主机实时监控",
        bodyHtml: `<p style="font-size:13px;color:var(--muted)">已修正为严格从右侧滑出（side="right"），与 PanelRight 图标与桌面右侧栏方向完全一致。</p><div class="hu-card"><div>CPU：38%</div><div>内存：12.4 / 30.3 GiB</div><div>网络：下行 1.4 MB/s</div></div>`,
      });
    });
  }

  function renderHomecli(container) {
    container.innerHTML = `
      <div class="mod-scroll">
        <div class="row-flex" style="justify-content:space-between">
          <div class="row-flex">
            <button type="button" class="hu-btn primary compact" id="hc-launch-btn" aria-haspopup="menu">
              ${I("Plus", 13)} 新建会话（默认：Claude Code）${I("ChevronDown", 13)}
            </button>
            <button type="button" class="hu-btn compact" id="hc-new-space">${I("FolderPlus", 13)} 新建工作空间</button>
          </div>
          <!-- 清晰的工作区工具切换：点击已选中的工具即可再次收回（不再与 PanelRight 冲突） -->
          <div class="row-flex">
            ${[
              ["files", "文件"],
              ["changes", "变更"],
              ["history", "历史"],
            ]
              .map(([id, label]) => `<button type="button" class="hu-btn compact" aria-pressed="${state.homecliAuxTool === id}" data-hc-aux="${id}">${label}</button>`)
              .join("")}
          </div>
        </div>

        <button type="button" class="hu-btn compact ghost" id="hc-machine-toggle" style="align-self:flex-start">
          ${I("ChevronRight", 13, "hu-chevron")} 本机 · wta-ubuntu（统一旋转折角）
        </button>
        <div class="hu-expand" data-open="${state.homecliMachineOpen}">
          <div>
            <div class="hu-card" style="display:flex;flex-direction:column;gap:8px">
              <div class="row-flex" style="justify-content:space-between">
                <strong>工作空间：huhu</strong>
                <span class="hu-badge accent"><span class="wb-dot-ok hu-breathe" style="display:inline-block"></span> 运行中</span>
              </div>
              <p style="margin:0;font-size:12px;color:var(--muted)">已隐藏内部代号「HC」，「Effort / Fast」已本地化为「思考强度 / 快速模式」，并恢复 Segmented 平滑滑块。</p>
            </div>
          </div>
        </div>

        <div class="hu-expand" data-open="${state.homecliAuxTool !== null}">
          <div>
            <div class="hu-card" style="background:var(--sidebar)">
              <div class="row-flex" style="justify-content:space-between">
                <strong>辅助工具：${state.homecliAuxTool === "files" ? "工作区文件" : state.homecliAuxTool === "changes" ? "Git 变更" : "会话历史"}</strong>
                <button type="button" class="hu-btn micro ghost" id="hc-aux-close">收起</button>
              </div>
              <p style="margin:6px 0 0;font-size:12.5px;color:var(--muted)">再次点击上方同一工具按钮即可自然收回，语义唯一无歧义。</p>
            </div>
          </div>
        </div>
      </div>
    `;
    const chev = container.querySelector("#hc-machine-toggle .hu-chevron");
    if (chev) chev.dataset.open = state.homecliMachineOpen ? "true" : "false";

    container.querySelector("#hc-machine-toggle").addEventListener("click", () => {
      state.homecliMachineOpen = !state.homecliMachineOpen;
      renderHomecli(container);
    });
    container.querySelectorAll("[data-hc-aux]").forEach((b) =>
      b.addEventListener("click", () => {
        state.homecliAuxTool = state.homecliAuxTool === b.dataset.hcAux ? null : b.dataset.hcAux;
        renderHomecli(container);
      })
    );
    container.querySelector("#hc-aux-close")?.addEventListener("click", () => {
      state.homecliAuxTool = null;
      renderHomecli(container);
    });
    container.querySelector("#hc-launch-btn").addEventListener("click", (e) => {
      showPopover(
        e.currentTarget,
        `
          <button type="button" class="hu-menu-item" data-ag="Claude Code"><img src="assets/agent-claude.svg" width="14" height="14" alt=""> Claude Code <span class="hu-menu-hint">默认</span></button>
          <button type="button" class="hu-menu-item" data-ag="Codex"><img src="assets/agent-codex.svg" width="14" height="14" alt=""> Codex</button>
          <button type="button" class="hu-menu-item" data-ag="系统终端"><img src="assets/agent-shell.svg" width="14" height="14" alt=""> 系统终端</button>
        `,
        (pop) => pop.querySelectorAll("[data-ag]").forEach((b) => b.addEventListener("click", () => { closePopover(true); pushToast(`已按默认偏好启动 ${b.dataset.ag}`, "success"); }))
      );
    });
    container.querySelector("#hc-new-space").addEventListener("click", () => {
      openDialog({
        title: "新建工作空间",
        description: "工作目录置顶，输入或粘贴路径后自动推导空间名称（P1/P3）。",
        bodyHtml: `
          <div class="hu-field"><label for="sp-dir">工作目录</label><input id="sp-dir" class="hu-input" placeholder="/home/wta/projects/my-app" data-autofocus></div>
          <div class="hu-field"><label for="sp-name">工作空间名称（自动填充）</label><input id="sp-name" class="hu-input" placeholder="将从目录名自动推导"></div>
        `,
        footHtml: `<button type="button" class="hu-btn" data-dialog-close>取消</button><button type="button" class="hu-btn primary" id="sp-ok">创建</button>`,
        onMount: (box) => {
          const dir = box.querySelector("#sp-dir");
          const name = box.querySelector("#sp-name");
          let touched = false;
          name.addEventListener("input", () => { touched = true; });
          dir.addEventListener("input", () => {
            if (touched) return;
            const seg = dir.value.trim().replace(/[\\/]+$/, "").split(/[\\/]/).pop() || "";
            name.value = seg;
          });
          box.querySelector("#sp-ok").addEventListener("click", () => {
            closeDialog();
            pushToast(`已创建工作空间「${name.value || "新空间"}」`, "success");
          });
        },
      });
    });
  }

  function renderVersioning(container) {
    const ws = state.verFiles.filter((f) => !f.staged);
    const st = state.verFiles.filter((f) => f.staged);
    const shown = state.verTab === "workspace" ? ws : st;
    const active = shown.find((f) => f.path === state.verSelectedPath) || shown[0] || state.verFiles[0];

    container.innerHTML = `
      <div class="hu-md" id="ver-md" style="--md-width:320px">
        <div class="hu-md-master">
          <div style="padding:10px 12px;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:8px">
            <div class="row-flex" style="justify-content:space-between">
              <div class="hu-segmented" role="tablist" aria-label="更改分区">
                <span class="hu-segmented-pill" aria-hidden="true"></span>
                <button type="button" role="tab" aria-selected="${state.verTab === "workspace"}" data-vtab="workspace">工作区 <span class="hu-num">${ws.length}</span></button>
                <button type="button" role="tab" aria-selected="${state.verTab === "staged"}" data-vtab="staged">暂存区 <span class="hu-num">${st.length}</span></button>
              </div>
              <button type="button" class="hu-btn micro" id="ver-stage-all">${state.verTab === "workspace" ? "全部暂存" : "全部取消"}</button>
            </div>
          </div>
          <div style="flex:1;overflow-y:auto">
            ${
              shown.length
                ? shown
                    .map(
                      (f) => `
                  <div class="list-row ${active?.path === f.path ? "selected" : ""}" data-ver-pick="${esc(f.path)}">
                    <div class="list-row-main">
                      <div class="list-row-title" style="font-family:var(--font-mono);font-size:12px">${esc(f.path.split("/").pop())}</div>
                      <div class="list-row-sub hu-num"><span style="color:var(--success-text)">+${f.added}</span> <span style="color:var(--danger-text)">-${f.removed}</span></div>
                    </div>
                    <button type="button" class="hu-btn micro" data-ver-toggle="${esc(f.path)}">${f.staged ? "取消" : "暂存"}</button>
                  </div>`
                    )
                    .join("")
                : `<div style="padding:20px;text-align:center;color:var(--muted);font-size:12.5px">当前分区没有待处理更改</div>`
            }
          </div>
          <div style="padding:10px 12px;border-top:1px solid var(--line);display:flex;gap:6px">
            <input class="hu-input" id="ver-msg" placeholder="输入提交说明…" style="min-height:30px">
            <button type="button" class="hu-btn primary compact" id="ver-commit" ${st.length === 0 ? "disabled" : ""}>提交 (${st.length})</button>
          </div>
        </div>
        <div class="hu-md-detail">
          <button type="button" class="hu-md-back" id="ver-back">${I("ChevronLeft", 15)} 返回更改列表<span class="hu-md-swipe-hint">← 窄屏全宽 Diff</span></button>
          ${
            active
              ? `<div style="flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px">
                  <div class="row-flex" style="justify-content:space-between">
                    <code style="font-size:12px">${esc(active.path)}</code>
                    <button type="button" class="hu-btn compact" id="ver-open-note">${I("ArrowUpRight", 13)} 编辑当前文件（精准直达）</button>
                  </div>
                  <div class="hu-card" style="padding:0;overflow:hidden">
                    <div class="diff-line del">- transition: width 220ms ease-in-out;</div>
                    <div class="diff-line add">+ transition: transform var(--motion-peer) var(--ease-spring-snappy);</div>
                  </div>
                </div>`
              : ""
          }
        </div>
      </div>
    `;
    container.querySelectorAll("[data-vtab]").forEach((b) =>
      b.addEventListener("click", () => {
        state.verTab = b.dataset.vtab;
        renderVersioning(container);
      })
    );
    container.querySelector("#ver-stage-all").addEventListener("click", () => {
      const toStaged = state.verTab === "workspace";
      state.verFiles.forEach((f) => { f.staged = toStaged; });
      renderVersioning(container);
      pushToast(toStaged ? "已全部暂存" : "已全部取消暂存", "success");
    });
    container.querySelectorAll("[data-ver-toggle]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const f = state.verFiles.find((x) => x.path === b.dataset.verToggle);
        if (f) f.staged = !f.staged;
        renderVersioning(container);
      })
    );
    container.querySelectorAll("[data-ver-pick]").forEach((row) =>
      row.addEventListener("click", () => {
        state.verSelectedPath = row.dataset.verPick;
        state.verDetailOpen = true;
        renderVersioning(container);
      })
    );
    container.querySelector("#ver-back")?.addEventListener("click", () => {
      state.verDetailOpen = false;
      renderVersioning(container);
    });
    container.querySelector("#ver-commit").addEventListener("click", (e) => {
      const msg = container.querySelector("#ver-msg").value.trim() || "polish: 统一动效令牌";
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.innerHTML = `${I("LoaderCircle", 12, "hu-spin")} 提交中`;
      setTimeout(() => {
        state.verFiles = state.verFiles.filter((f) => !f.staged);
        renderVersioning(container);
        pushToast(`已提交「${msg}」`, "success");
      }, 420);
    });
    container.querySelector("#ver-open-note")?.addEventListener("click", () => {
      state.notesView = "all";
      state.notesSelectedId = "note-1";
      window.HUHU_APP.switchScene("notes");
      pushToast("已精准打开目标文件进行编辑", "info");
    });

    attachMasterDetail(container.querySelector("#ver-md"), state.verDetailOpen, () => {
      state.verDetailOpen = false;
      renderVersioning(container);
    });
    syncAllSegmented(container);
  }

  /* -------------------------------------------------------------------------
   * 9. 系统设置（Settings）：渐进显露 + 乐观字号 + 一步导出 + 5s 恢复默认撤销
   * ------------------------------------------------------------------------- */
  function renderSettings(pane) {
    const isMac = /mac/i.test(navigator.platform || "");
    pane.innerHTML = `
      <div class="mod-page" id="scene-settings">
        <div class="mod-head">
          <div class="mod-head-title">
            <h1>系统设置</h1>
            <p>控件统一 · 关闭远程访问自动隐藏复杂网络参数 · 一步直达导出与恢复默认撤销</p>
          </div>
          <div class="mod-head-actions">
            <button type="button" class="hu-btn compact ghost" id="set-reset-defaults">${I("RotateCcw", 13)} 恢复默认外观</button>
          </div>
        </div>
        <div class="mod-scroll" style="max-width:760px">
          <!-- 外观与密度（统一 Segmented + 乐观字号滑块） -->
          <section class="hu-settings-group">
            <div class="hu-settings-row">
              <div class="hu-settings-row-info"><strong>界面密度</strong><p>统一使用分段控件，告别原生单选框混用。</p></div>
              <div class="hu-segmented" role="tablist" aria-label="界面密度">
                <span class="hu-segmented-pill" aria-hidden="true"></span>
                ${[
                  ["standard", "默认"],
                  ["compact", "紧凑"],
                  ["touch", "触摸"],
                ]
                  .map(([id, label]) => `<button type="button" role="tab" aria-selected="${state.density === id}" data-set-den="${id}">${label}</button>`)
                  .join("")}
              </div>
            </div>
            <div class="hu-settings-row">
              <div class="hu-settings-row-info"><strong>应用字号（拖动实时预览，松手落盘）</strong><p>避免拖动每 1px 触发一次磁盘写入。</p></div>
              <div class="row-flex">
                <input type="range" id="set-font-range" min="12" max="18" step="1" value="${state.fontSize}" style="accent-color:var(--accent-strong)">
                <span class="hu-badge hu-num" id="set-font-val">${state.fontSize} px</span>
              </div>
            </div>
          </section>

          <!-- 网页与远程访问（原公开 Host：关闭时隐藏 IP/端口，开启平滑展开 + MCP 复制按钮） -->
          <section class="hu-settings-group">
            <div class="hu-settings-row">
              <div class="hu-settings-row-info">
                <strong>网页与远程访问</strong>
                <p>允许通过局域网或自定义 HTTPS 域名在手机/浏览器中访问当前资料库。</p>
              </div>
              <button type="button" role="switch" aria-checked="${state.webAccessEnabled}" class="hu-switch" id="set-web-toggle" aria-label="允许浏览器访问">
                <span class="hu-switch-thumb"></span>
              </button>
            </div>
            <div class="hu-expand" data-open="${state.webAccessEnabled}">
              <div>
                <div style="border-top:1px solid var(--line);padding:12px 16px;display:flex;flex-direction:column;gap:10px;background:var(--sidebar)">
                  <div class="row-flex">
                    <div class="hu-field" style="flex:1;min-width:140px"><label>监听地址</label><input class="hu-input" value="${esc(state.webAccessBind)}"></div>
                    <div class="hu-field" style="width:110px"><label>端口</label><input class="hu-input hu-num" value="${esc(state.webAccessPort)}"></div>
                  </div>
                  <div class="row-flex" style="justify-content:space-between;font-size:12px">
                    <span>公开 MCP 地址：<code>https://huhu.local:3920/mcp</code></span>
                    ${renderCopyBtn("https://huhu.local:3920/mcp", "复制 MCP 地址")}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- 数据备份（一步直达导出，不再先填路径再点按钮） & 快捷键平台识别 -->
          <section class="hu-settings-group">
            <div class="hu-settings-row">
              <div class="hu-settings-row-info"><strong>导出资料库数据包</strong><p>点击直接选择保存位置并开始打包，压缩两步为一步。</p></div>
              <button type="button" class="hu-btn primary compact" id="set-export-btn" ${state.exporting ? "disabled" : ""}>
                ${state.exporting ? `${I("LoaderCircle", 13, "hu-spin")} 正在打包…` : `${I("Download", 13)} 导出数据包`}
              </button>
            </div>
            <div class="hu-settings-row">
              <div class="hu-settings-row-info"><strong>快捷键提示（Web 自动识别系统）</strong><p>全局搜索：<code>${isMac ? "⌘ K" : "Ctrl + K"}</code> · 快速捕获：<code>${isMac ? "⌘ ⇧ N" : "Ctrl + Shift + N"}</code></p></div>
              <span class="hu-badge">${isMac ? "macOS" : "Linux / Windows"}</span>
            </div>
          </section>
        </div>
      </div>
    `;

    pane.querySelectorAll("[data-set-den]").forEach((b) =>
      b.addEventListener("click", () => {
        state.density = b.dataset.setDen;
        emit("density");
        renderSettings(pane);
      })
    );
    const range = pane.querySelector("#set-font-range");
    range.addEventListener("input", () => {
      state.fontSize = Number(range.value);
      document.documentElement.style.setProperty("--font-size", `${state.fontSize}px`);
      pane.querySelector("#set-font-val").textContent = `${state.fontSize} px`;
    });
    range.addEventListener("change", () => {
      pushToast(`字号已保存为 ${state.fontSize} px（松手单次落盘）`, "success", { duration: 2200 });
    });
    pane.querySelector("#set-web-toggle").addEventListener("click", () => {
      state.webAccessEnabled = !state.webAccessEnabled;
      renderSettings(pane);
      pushToast(state.webAccessEnabled ? "已展开网页与远程访问配置" : "已关闭远程访问", "info");
    });
    pane.querySelector("#set-export-btn").addEventListener("click", () => {
      state.exporting = true;
      renderSettings(pane);
      setTimeout(() => {
        state.exporting = false;
        renderSettings(pane);
        pushToast("已导出 HUHU-2026-12-06.zip（13.6 MB）", "success");
      }, 650);
    });
    pane.querySelector("#set-reset-defaults").addEventListener("click", () => {
      const prev = { density: state.density, fontSize: state.fontSize };
      state.density = "standard";
      state.fontSize = 14;
      document.documentElement.style.setProperty("--font-size", "14px");
      emit("density");
      renderSettings(pane);
      pushToast("已恢复默认外观设置", "success", {
        action: {
          label: "撤销",
          onClick: () => {
            state.density = prev.density;
            state.fontSize = prev.fontSize;
            document.documentElement.style.setProperty("--font-size", `${prev.fontSize}px`);
            emit("density");
          },
        },
      });
    });
    pane.querySelectorAll(".hu-copy-btn").forEach((b) =>
      b.addEventListener("click", () => triggerCopyButton(b, b.dataset.copy, "已复制 MCP 地址"))
    );
    syncAllSegmented(pane);
  }

  window.HUHU_VIEWS_MODULES = {
    automations: renderAutomations,
    "mail-ledger": renderMailLedger,
    "ops-suite": renderOpsSuite,
    settings: renderSettings,
  };
})();
