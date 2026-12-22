/* HUHU Offline Prototype — Core Views (P1 Launch/WebLogin/Tour, P2 Home, P3 Notes, P4 CommandPalette, P5 Overlays & K08 Recovery) */
(function () {
  "use strict";

  const { ICONS, MODULES } = window.HUHU_DATA;
  const { escapeHtml, highlightMatch, formatKbd, renderThemeToggleMarkup } = window.HUHU_MOTION;

  function renderLaunchPage(state) {
    const q4A = state.q4 === "A";
    return `
      <div class="hu-launch-wrap" data-screen="launch">
        <header style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 20px;border-bottom:1px solid var(--line);background:var(--chrome);backdrop-filter:var(--chrome-backdrop)">
          <div style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:var(--fs-title)">
            <span style="color:var(--accent);display:inline-flex">${ICONS.brand}</span>
            <span>HUHU 工作台</span>
            <span class="hu-badge accent">桌面启动页 · Q4-${state.q4}</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            ${["claude", "apple", "notion", "vercel"]
              .map(
                (t) => `<button class="hu-btn hu-btn-sm ${state.theme === t ? "hu-btn-primary" : "hu-btn-secondary"}" data-action="set-theme" data-val="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`
              )
              .join("")}
            <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="toggle-mode" title="预览明暗切换">${renderThemeToggleMarkup(state.q7, state.mode, state.modePreference)}</button>
            <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="open-tour" id="btn-launch-tour">${ICONS.compass} 导览</button>
            <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="switch-to-web-login">切至 Web 登录视图</button>
          </div>
        </header>

        <div class="hu-launch-grid">
          <section class="hu-card" style="padding:24px">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
              <span style="color:var(--accent);transform:scale(1.3);display:inline-flex">${ICONS.brand}</span>
              <div>
                <h1 class="hu-page-title">打开你的本地优先工作台</h1>
                <p class="hu-page-sub">资料库完全驻留本机目录，支持桌面端与独立 Web 安全访问。</p>
              </div>
            </div>

            ${state.launchNotice ? `<div class="hu-banner ${state.launchNotice.tone || "warn"}" role="status"><div>${escapeHtml(state.launchNotice.text)}</div><button class="hu-btn hu-btn-sm" data-action="dismiss-launch-notice">关闭</button></div>` : ""}

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin:18px 0">
              <button class="hu-btn hu-btn-primary" data-action="launch-open-main">${ICONS.folder} 打开测试资料库</button>
              <button class="hu-btn hu-btn-secondary" data-action="launch-new-vault">${ICONS.plus} 新建空资料库</button>
              <button class="hu-btn hu-btn-secondary" data-action="launch-import-pkg">导入 .huhu 包</button>
              ${
                q4A
                  ? `<button class="hu-btn hu-btn-secondary" style="border-color:var(--accent);color:var(--accent)" data-action="launch-demo-q4a">一键体验示例资料库（Q4-A）</button>`
                  : `<button class="hu-btn hu-btn-secondary" data-action="launch-demo-q4b">选定目录创建示例库（Q4-B）</button>`
              }
            </div>

            <div class="hu-kv-grid" style="margin-bottom:14px">
              <div><div class="hu-kv-k">当前示例策略（Q4-${state.q4}）</div><div class="hu-kv-v">${q4A ? "一键受管目录（可续用原副本 / 递增新建 / 另存失败不覆盖）" : "先选定本机目录再复制示例库"}</div></div>
              <div><div class="hu-kv-k">受管示例路径（如启用 Q4-A）</div><div class="hu-kv-v mono" style="font-size:12px">${escapeHtml(state.vault.demoManagedPath)}</div></div>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:6px;padding-top:8px;border-top:1px solid var(--line)">
              <span class="muted" style="font-size:var(--fs-micro);align-self:center">启动异常演练：</span>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="launch-fault" data-val="missing-demo">示例缺失</button>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="launch-fault" data-val="non-empty">非空目录提示</button>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="launch-fault" data-val="lock-readonly">锁冲突→只读打开</button>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="launch-fault" data-val="cancel-picker">取消目录选择</button>
              <button class="hu-btn hu-btn-sm hu-btn-danger" data-action="trigger-recovery">模拟桌面无桥接崩溃恢复页</button>
            </div>
          </section>

          <aside class="hu-card" style="padding:20px">
            <div class="hu-card-head">
              <h2 class="hu-card-title">本进程最近打开（严守 D-26）</h2>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="toggle-recent-empty">${state.recentVaults.length ? "查看首次空态" : "恢复最近记录"}</button>
            </div>
            ${
              state.recentVaults.length
                ? `<div style="display:flex;flex-direction:column;gap:6px">
                    ${state.recentVaults
                      .map(
                        (v) => `
                      <div class="hu-row" style="border-color:var(--line)">
                        <div class="hu-row-main">
                          ${ICONS.folder}
                          <div style="min-width:0">
                            <div class="truncate" style="font-weight:600" title="${escapeHtml(v.name)}">${escapeHtml(v.name)}</div>
                            <div class="truncate mono muted" style="font-size:var(--fs-micro)" title="${escapeHtml(v.path)}">${escapeHtml(v.path)}</div>
                          </div>
                        </div>
                        <div class="hu-row-actions">
                          ${v.locked ? `<span class="hu-badge warn">已加锁</span>` : `<span class="muted" style="font-size:var(--fs-micro)">${escapeHtml(v.lastOpened)}</span>`}
                          <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="open-recent" data-val="${v.id}">${v.locked ? "只读进入" : "打开"}</button>
                        </div>
                      </div>`
                      )
                      .join("")}
                  </div>`
                : `<div style="display:flex;flex-direction:column;gap:8px">
                    <div class="hu-banner info" style="margin-bottom:4px">首次无库空态：展示三大核心能力初览</div>
                    <div class="hu-card" style="padding:10px 12px"><strong>1. 知识库与受限检索</strong><div class="muted" style="font-size:var(--fs-meta)">Markdown 实时/阅读/源码三视图内联查找 + 可见语料等价 BM25。</div></div>
                    <div class="hu-card" style="padding:10px 12px"><strong>2. 日常事务与财务保险箱</strong><div class="muted" style="font-size:var(--fs-meta)">任务依赖冲突对比、跨页 5 秒账本撤销、先清敏后锁定的个人保险箱。</div></div>
                    <div class="hu-card" style="padding:10px 12px"><strong>3. 自动化、终端与 MCP 网关</strong><div class="muted" style="font-size:var(--fs-meta)">HomeCLI 与 SSH 严格隔离，显式勾选 Git 同步范围。</div></div>
                  </div>`
            }
          </aside>
        </div>
      </div>`;
  }

  function renderWebLoginPage(state) {
    const curDraft = state.webAuth.browserDrafts[`${state.vault.id}::${state.webAuth.identity}`];
    return `
      <div class="hu-launch-wrap" data-screen="web-login">
        <header style="display:flex;align-items:center;justify-content:space-between;padding:12px 20px;border-bottom:1px solid var(--line);background:var(--chrome)">
          <div style="display:flex;align-items:center;gap:8px;font-weight:700">
            <span style="color:var(--accent);display:inline-flex">${ICONS.brand}</span>
            <span>HUHU Web 工作台</span>
            <span class="hu-badge info">独立浏览器宿主（无桌面目录选择器）</span>
          </div>
          <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="switch-to-desktop-launch">切回桌面启动页</button>
        </header>

        <div style="max-width:480px;width:100%;margin:auto;padding:28px 16px">
          <div class="hu-card" style="padding:24px">
            <h1 class="hu-page-title">使用 Web 访问密钥登录</h1>
            <p class="hu-page-sub">深链目标已记住：<span class="mono">${escapeHtml(state.webAuth.deepLink)}</span>（登录后自动返回）</p>

            ${state.webAuth.sessionExpired ? `<div class="hu-banner warn" style="margin-top:12px">会话已过期，请重新验证。当前身份的浏览器离线草稿仍安全隔离保存。</div>` : ""}

            <div class="hu-field" style="margin-top:14px">
              <label for="web-identity-select">选择模拟登录身份（验证身份切换后旧稿严格隔离）</label>
              <select id="web-identity-select" class="hu-select" data-action="change-web-identity">
                <option value="alice" ${state.webAuth.identity === "alice" ? "selected" : ""}>alice@huhu.demo（标准工作身份）</option>
                <option value="bob" ${state.webAuth.identity === "bob" ? "selected" : ""}>bob@huhu.demo（切换其他身份验证隔离）</option>
              </select>
            </div>

            <div class="hu-field">
              <label for="web-key-input">Web 会话密钥（与工具 MCP 密钥分离）</label>
              <input id="web-key-input" class="hu-input mono" type="password" value="huhu_web_demo_token_2026" />
            </div>

            <div class="hu-banner info" style="margin-bottom:14px">
              <div>
                <strong>当前身份（${escapeHtml(state.webAuth.identity)}）可见的本地浏览器草稿：</strong><br/>
                ${curDraft ? `<span class="mono">${escapeHtml(curDraft.title)}</span>` : "无（其他身份草稿已隔离隐藏）"}
              </div>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="hu-btn hu-btn-primary" data-action="web-login-submit">登录并恢复深链（知识库）</button>
              <button class="hu-btn hu-btn-secondary" data-action="web-login-tasks">登录并进入待办核对草稿</button>
            </div>
          </div>
        </div>
      </div>`;
  }

  function renderHomeView(state) {
    const h = state.home;
    const cardsToRender = h.customizing && h.draftCards ? h.draftCards : h.cards;
    const visibleCards = cardsToRender.filter((c) => h.customizing || c.enabled);
    const filteredTasks = state.tasks.items.filter((t) => (h.taskFilter === "today" ? t.today : true));
    const focusMin = String(Math.floor(h.focusSeconds / 60)).padStart(2, "0");
    const focusSec = String(h.focusSeconds % 60).padStart(2, "0");
    const pct = ((25 * 60 - h.focusSeconds) / (25 * 60)) * 100;
    const dashOffset = 226 - (226 * pct) / 100;

    return `
      <div class="hu-page-scroll anim-page-in">
        <div class="hu-page-inner">
          <div class="hu-page-head">
            <div style="min-width:0;max-width:640px">
              <h1 class="hu-page-title truncate" title="${escapeHtml(state.vault.name)}">首页工作室 · ${escapeHtml(state.vault.name)}</h1>
              <p class="hu-page-sub">合并重复欢迎条与冗余标头 · 今日焦点、专注计时与资料库健康一屏掌控</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${
                h.customizing
                  ? `<button class="hu-btn hu-btn-primary" data-action="home-save-custom">保存看板布局</button>
                     <button class="hu-btn hu-btn-secondary" data-action="home-cancel-custom">取消并还原排序</button>`
                  : `<button class="hu-btn hu-btn-secondary" data-action="home-start-custom">${ICONS.sliders} 自定义看板</button>`
              }
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="home-sim-conflict">模拟修订冲突</button>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="home-toggle-tasks-disabled">${h.tasksDisabledSimulated ? "重新启用任务插件" : "模拟任务插件停用"}</button>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="home-toggle-stats-err">${h.statsError ? "恢复统计" : "模拟统计失败"}</button>
            </div>
          </div>

          ${
            h.revisionConflict
              ? `<div class="hu-banner danger">
                  <div><strong>看板修订冲突（v3 → v4）</strong>：另一终端刚修改了首页卡片排序。可重新加载最新版本或放弃本次覆盖。</div>
                  <div style="display:flex;gap:6px"><button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="home-resolve-conflict">重新加载最新看板</button></div>
                </div>`
              : ""
          }

          ${
            h.statsError
              ? `<div class="hu-banner warn">
                  <div>统计摘要加载失败（模拟网络超时），旧响应晚到保护已拦截过期结果。</div>
                  <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="home-toggle-stats-err">重试加载</button>
                </div>`
              : `<div class="hu-kpi-grid">
                  <div class="hu-kpi-card"><div class="muted" style="font-size:var(--fs-meta)">本周已完成任务</div><div class="hu-kpi-num anim-roll" id="home-kpi-completed">${h.kpiCompleted}</div></div>
                  <div class="hu-kpi-card"><div class="muted" style="font-size:var(--fs-meta)">知识库文档总数</div><div class="hu-kpi-num">${state.notes.docs.length} <span class="muted" style="font-size:12px;margin-left:4px">/ 2,001 模拟</span></div></div>
                  <div class="hu-kpi-card"><div class="muted" style="font-size:var(--fs-meta)">本月净结余</div><div class="hu-kpi-num mono">¥${state.ledger.records.reduce((s, r) => s + r.amount, 0).toFixed(1)}</div></div>
                  <div class="hu-kpi-card"><div class="muted" style="font-size:var(--fs-meta)">保活槽位占用</div><div class="hu-kpi-num">${state.lruSlots.length} / 4</div></div>
                </div>`
          }

          ${
            visibleCards.length === 0
              ? `<div class="hu-card" style="text-align:center;padding:36px">
                  <p style="margin:0 0 12px;font-weight:600">当前没有启用任何首页卡片（0 卡空态）</p>
                  <button class="hu-btn hu-btn-primary" data-action="home-start-custom">开启自定义添加卡片</button>
                </div>`
              : `<div class="hu-grid-2">
                  ${visibleCards
                    .map((card, idx) => {
                      const customBar = h.customizing
                        ? `<div style="display:flex;align-items:center;gap:4px">
                            <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="home-move-card" data-idx="${idx}" data-dir="-1" ${idx === 0 ? "disabled" : ""} aria-label="上移 ${escapeHtml(card.title)}">↑</button>
                            <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="home-move-card" data-idx="${idx}" data-dir="1" ${idx === visibleCards.length - 1 ? "disabled" : ""} aria-label="下移 ${escapeHtml(card.title)}">↓</button>
                            <button class="hu-btn hu-btn-sm ${card.enabled ? "hu-btn-primary" : "hu-btn-secondary"}" data-action="home-toggle-card" data-val="${card.id}">${card.enabled ? "已显示" : "已隐藏"}</button>
                          </div>`
                        : "";

                      if (card.id === "tasks-card") {
                        return `<section class="hu-card" style="${!card.enabled ? "opacity:0.55" : ""}">
                          <div class="hu-card-head">
                            <h2 class="hu-card-title">${escapeHtml(card.title)}</h2>
                            <div style="display:flex;align-items:center;gap:6px">
                              ${
                                !h.customizing && !h.tasksDisabledSimulated
                                  ? `<div class="hu-segmented" role="tablist" aria-label="任务筛选">
                                      <span class="hu-segmented-plate"></span>
                                      <button class="hu-segmented-btn ${h.taskFilter === "today" ? "active" : ""}" data-action="home-task-filter" data-val="today">今天</button>
                                      <button class="hu-segmented-btn ${h.taskFilter === "all" ? "active" : ""}" data-action="home-task-filter" data-val="all">全部</button>
                                    </div>`
                                  : customBar
                              }
                            </div>
                          </div>
                          ${
                            h.tasksDisabledSimulated
                              ? `<div class="hu-banner warn" style="margin:0">
                                  <div><strong>待办任务插件已停用</strong><br/>卡片保留原位占位，重新启用插件后自动找回数据。</div>
                                  <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="home-toggle-tasks-disabled">重新启用并找回</button>
                                </div>`
                              : `<div style="display:flex;flex-direction:column;gap:4px">
                                  ${filteredTasks
                                    .map(
                                      (t) => `
                                    <div class="hu-row">
                                      <div class="hu-row-main">
                                        <input type="checkbox" ${t.done ? "checked" : ""} data-action="home-toggle-task" data-val="${t.id}" aria-label="完成任务 ${escapeHtml(t.title)}" style="width:16px;height:16px;accent-color:var(--accent)" />
                                        <span class="truncate" style="${t.done ? "text-decoration:line-through;color:var(--muted)" : ""}">${escapeHtml(t.title)}</span>
                                      </div>
                                      <div class="hu-row-actions">
                                        <span class="hu-badge ${t.priority === "高" ? "danger" : ""}">${escapeHtml(t.priority)}</span>
                                        <button class="hu-btn hu-btn-sm" data-action="jump-task" data-val="${t.id}">打开</button>
                                      </div>
                                    </div>`
                                    )
                                    .join("")}
                                </div>`
                          }
                        </section>`;
                      }

                      if (card.id === "focus-card") {
                        return `<section class="hu-card" style="${!card.enabled ? "opacity:0.55" : ""}">
                          <div class="hu-card-head">
                            <h2 class="hu-card-title">${escapeHtml(card.title)}</h2>
                            ${customBar || `<span class="hu-badge accent">休眠恢复校准</span>`}
                          </div>
                          <div class="hu-focus-ring">
                            <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
                              <circle cx="42" cy="42" r="36" fill="none" stroke="var(--line)" stroke-width="6"/>
                              <circle cx="42" cy="42" r="36" fill="none" stroke="var(--accent)" stroke-width="6" stroke-linecap="round"
                                stroke-dasharray="226" stroke-dashoffset="${dashOffset.toFixed(1)}" transform="rotate(-90 42 42)"/>
                              <text x="42" y="47" text-anchor="middle" fill="var(--text)" font-size="16" font-weight="700" class="tabular">${focusMin}:${focusSec}</text>
                            </svg>
                            <div style="flex:1">
                              <div style="font-weight:600;margin-bottom:4px">深度聚焦 · 设计走查</div>
                              <div class="muted" style="font-size:var(--fs-meta);margin-bottom:10px">高频秒表采用纯 tabular-nums 直刷，不滥用逐位 DOM 动画。</div>
                              <div style="display:flex;gap:6px">
                                <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="home-focus-toggle">${h.focusRunning ? "暂停" : "开始专注"}</button>
                                <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="home-focus-reset">重置 25:00</button>
                              </div>
                            </div>
                          </div>
                        </section>`;
                      }

                      if (card.id === "recent-notes") {
                        return `<section class="hu-card" style="${!card.enabled ? "opacity:0.55" : ""}">
                          <div class="hu-card-head">
                            <h2 class="hu-card-title">${escapeHtml(card.title)}</h2>
                            ${customBar || `<button class="hu-btn hu-btn-sm" data-action="nav-module" data-val="notes">进入知识库 →</button>`}
                          </div>
                          <div style="display:flex;flex-direction:column;gap:4px">
                            ${state.notes.docs
                              .slice(0, 3)
                              .map(
                                (d) => `
                              <div class="hu-row">
                                <div class="hu-row-main">
                                  ${ICONS.file}
                                  <span class="truncate" title="${escapeHtml(d.title)}">${escapeHtml(d.title)}</span>
                                </div>
                                <div class="hu-row-actions">
                                  <span class="hu-badge">${escapeHtml(d.folder)}</span>
                                  <button class="hu-btn hu-btn-sm" data-action="open-note" data-val="${d.id}">查看</button>
                                </div>
                              </div>`
                              )
                              .join("")}
                          </div>
                        </section>`;
                      }

                      if (card.id === "health-card") {
                        return `<section class="hu-card" style="${!card.enabled ? "opacity:0.55" : ""}">
                          <div class="hu-card-head">
                            <h2 class="hu-card-title">${escapeHtml(card.title)}</h2>
                            ${customBar || `<span class="hu-badge ${state.faults.readOnly ? "warn" : "ok"}">${state.faults.readOnly ? "只读模式" : "单写者锁正常"}</span>`}
                          </div>
                          <div class="hu-kv-grid">
                            <div><div class="hu-kv-k">当前主题材质</div><div class="hu-kv-v">${state.theme} / ${state.mode} (Q3-${state.q3})</div></div>
                            <div><div class="hu-kv-k">壳层组合</div><div class="hu-kv-v">Q1-${state.q1} · Q5-${state.q5} · Q6-${state.q6}</div></div>
                            <div><div class="hu-kv-k">命令与账本</div><div class="hu-kv-v">Q2-${state.q2} · Q8-${state.q8}</div></div>
                            <div><div class="hu-kv-k">等宽字体</div><div class="hu-kv-v">Q3-Mono-${state.q3Mono}</div></div>
                          </div>
                        </section>`;
                      }

                      // Habit card (optional addable)
                      return `<section class="hu-card" style="${!card.enabled ? "opacity:0.55" : ""}">
                        <div class="hu-card-head">
                          <h2 class="hu-card-title">${escapeHtml(card.title)}</h2>
                          ${customBar || `<span class="hu-badge ok">连续 ${card.streaks} 天</span>`}
                        </div>
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
                          <span class="muted" style="font-size:var(--fs-compact)">每日精读 1 篇系统架构文档（按需添加，不强加给既有自定义用户）</span>
                          <button class="hu-btn hu-btn-sm ${card.doneToday ? "hu-btn-secondary" : "hu-btn-primary"}" data-action="home-habit-toggle">${card.doneToday ? "✓ 今日已打卡" : "打卡"}</button>
                        </div>
                      </section>`;
                    })
                    .join("")}
                </div>`
          }
        </div>
      </div>`;
  }

  function renderNotesView(state) {
    const n = state.notes;
    const visibleDocs = n.docs.filter((d) => !(d.restricted && state.faults.revoked));
    const doc = visibleDocs.find((d) => d.id === n.activeDocId) || visibleDocs[0];
    const readOnly = state.faults.readOnly;
    const replaceDisabled = readOnly || n.viewMode === "read";

    // Recursive tag counts across visible docs
    const tagCounts = {};
    visibleDocs.forEach((d) => d.tags.forEach((tg) => (tagCounts[tg] = (tagCounts[tg] || 0) + 1)));

    // Inline find matches
    const q = n.findQuery.trim();
    const matches = q ? (doc.content.match(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi")) || []).length : 0;
    const activeMatchNum = matches > 0 ? (n.findIndex % matches) + 1 : 0;

    return `
      <div class="hu-notes-pane anim-page-in">
        <div class="hu-split-3">
          <!-- Left Resource Tree -->
          <aside class="hu-notes-tree" aria-label="知识库目录树">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:10px">
              <strong style="font-size:var(--fs-compact)">文档目录（${visibleDocs.length}）</strong>
              <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="notes-new-folder" ${readOnly ? "disabled" : ""} title="${readOnly ? "只读模式下禁止新建目录（已对齐 canCreate）" : "新建目录"}">${ICONS.plus} 目录</button>
            </div>
            <div style="display:flex;flex-direction:column;gap:3px;margin-bottom:14px">
              ${visibleDocs
                .map(
                  (d) => `
                <div class="hu-row ${d.id === doc.id ? "selected" : ""}" style="padding:5px 6px">
                  <button class="hu-row-main" style="text-align:left" data-action="open-note" data-val="${d.id}" title="${escapeHtml(d.folder + "/" + d.title)}">
                    ${ICONS.file}
                    <span class="truncate" style="font-size:var(--fs-meta)">${escapeHtml(d.title)}${d.dirty ? " ●" : ""}</span>
                  </button>
                  <div class="hu-row-actions">
                    <button class="hu-btn hu-btn-sm hu-btn-icon" style="min-height:24px;min-width:24px;padding:0 4px" data-action="notes-row-menu" data-val="${d.id}" aria-label="更多操作 ${escapeHtml(d.title)}" title="行内菜单（绝不压边框）">${ICONS.more}</button>
                  </div>
                </div>`
                )
                .join("")}
            </div>
            <div style="border-top:1px solid var(--line);padding-top:10px">
              <div class="muted" style="font-size:var(--fs-micro);font-weight:600;margin-bottom:6px">递归标签统计</div>
              <div style="display:flex;flex-wrap:wrap;gap:4px">
                ${Object.entries(tagCounts)
                  .map(([k, cnt]) => `<span class="hu-badge">#${escapeHtml(k)} <strong>${cnt}</strong></span>`)
                  .join("")}
              </div>
            </div>
          </aside>

          <!-- Center Editor / Reader / Plain-Text -->
          <section class="hu-notes-editor-col">
            <div class="hu-notes-toolbar">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
                <span class="truncate" style="font-weight:600" title="${escapeHtml(doc.title)}">${escapeHtml(doc.title)}</span>
                ${doc.dirty ? `<span class="hu-badge warn">未保存</span>` : `<span class="hu-badge ok">已同步</span>`}
                ${readOnly ? `<span class="hu-badge warn">只读</span>` : ""}
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                ${
                  doc.type === "md"
                    ? `<div class="hu-segmented" role="tablist" aria-label="笔记视图模式">
                        <span class="hu-segmented-plate"></span>
                        <button class="hu-segmented-btn ${n.viewMode === "rich" ? "active" : ""}" data-action="notes-view-mode" data-val="rich">实时预览</button>
                        <button class="hu-segmented-btn ${n.viewMode === "read" ? "active" : ""}" data-action="notes-view-mode" data-val="read">阅读</button>
                        <button class="hu-segmented-btn ${n.viewMode === "source" ? "active" : ""}" data-action="notes-view-mode" data-val="source">源码</button>
                      </div>`
                    : `<span class="hu-badge info">纯文本视图</span>`
                }
                <button class="hu-btn hu-btn-sm hu-btn-secondary" id="btn-notes-find" data-action="notes-toggle-find" title="三视图统一内联查找（Ctrl+F）">${ICONS.search} 查找${formatKbd("Mod+F", state.platform)}</button>
                <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="notes-save" ${readOnly ? "disabled" : ""}>保存 ${formatKbd("Mod+S", state.platform)}</button>
                <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="notes-sim-unknown">模拟保存未知</button>
              </div>
            </div>

            <!-- Unified Inline Find & Replace Bar (B6: works in Rich / Read / Source; Replace disabled in Read & ReadOnly!) -->
            ${
              n.findOpen
                ? `<div class="hu-find-bar" role="region" aria-label="文内查找与替换">
                    <input id="notes-find-input" class="hu-input" style="max-width:200px;min-height:28px" placeholder="文内查找（支持三视图与只读）..." value="${escapeHtml(n.findQuery)}" data-action="notes-find-input" />
                    <span class="hu-badge tabular">${matches ? `${activeMatchNum} / ${matches}` : "0 匹配"}</span>
                    <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="notes-find-nav" data-dir="-1" ${!matches ? "disabled" : ""}>上一处</button>
                    <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="notes-find-nav" data-dir="1" ${!matches ? "disabled" : ""}>下一处</button>
                    <input id="notes-replace-input" class="hu-input" style="max-width:170px;min-height:28px" placeholder="${replaceDisabled ? "阅读/只读模式禁替换" : "替换为..."}" value="${escapeHtml(n.replaceQuery)}" data-action="notes-replace-input" ${replaceDisabled ? "disabled" : ""} />
                    <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="notes-replace-one" ${replaceDisabled || !matches ? "disabled" : ""}>替换</button>
                    <button class="hu-btn hu-btn-sm" data-action="notes-toggle-find" aria-label="关闭查找">✕</button>
                  </div>`
                : ""
            }

            <!-- Compact Inline Tags Row -->
            <div class="hu-tag-strip">
              <span class="muted" style="font-size:var(--fs-micro)">标签：</span>
              ${doc.tags
                .map(
                  (tg) => `<span class="hu-tag-pill">#${escapeHtml(tg)} ${!readOnly ? `<button data-action="notes-remove-tag" data-val="${escapeHtml(tg)}" aria-label="移除标签 ${escapeHtml(tg)}">×</button>` : ""}</span>`
                )
                .join("")}
              ${
                !readOnly
                  ? `<input class="hu-input" style="width:120px;min-height:24px;padding:2px 8px;font-size:var(--fs-micro)" placeholder="+ 输入回车加标签" value="${escapeHtml(n.tagInput)}" data-action="notes-tag-input" />`
                  : ""
              }
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" style="margin-left:auto" data-action="notes-select-sample" title="在编辑器中预设一段文字选区，然后点击顶栏应用菜单或 + 快捷新建验证选区不丢失">选中示例文字（测菜单保选区）</button>
            </div>

            <!-- Plain-Text Encoding vs Mixed EOL Banners (B7) & Unknown Save Receipt -->
            <div style="padding:10px 14px 0">
              ${
                doc.encodingIssue
                  ? `<div class="hu-banner danger" style="margin-bottom:8px">
                      <div><strong>编码不受支持（${escapeHtml(doc.encodingIssue)}）</strong>：与混合换行符严格区分提示。请先转为 UTF-8 再写回，避免损坏原字节。</div>
                      <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="notes-convert-utf8" ${readOnly ? "disabled" : ""}>安全转为 UTF-8</button>
                    </div>`
                  : ""
              }
              ${
                doc.mixedEol
                  ? `<div class="hu-banner warn" style="margin-bottom:8px">
                      <div><strong>检测到混合换行符（CRLF + LF）</strong>：文件编码为 UTF-8 正常，保存时保留或统一换行策略可控，支持 ${formatKbd("Mod+S", state.platform)}。</div>
                      <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="notes-normalize-lf" ${readOnly ? "disabled" : ""}>统一为 LF</button>
                    </div>`
                  : ""
              }
              ${
                n.saveUnknown
                  ? `<div class="hu-banner warn" style="margin-bottom:8px">
                      <div><strong>写入结果未知（断流/超时）</strong>：已保留当前编辑内容，禁止盲目换键重发，请先回读远端修订核对。</div>
                      <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="notes-verify-save">回读并确认版本</button>
                    </div>`
                  : ""
              }
            </div>

            <!-- Content Surface -->
            <div class="hu-notes-canvas">
              ${
                n.viewMode === "read" && doc.type === "md"
                  ? `<article style="max-width:740px;line-height:1.72" id="notes-read-surface">
                      <div style="white-space:pre-wrap">${highlightMatch(doc.content, n.findQuery)}</div>
                    </article>`
                  : `<div style="max-width:780px">
                      <textarea id="notes-editor-textarea" class="hu-textarea ${n.viewMode === "source" || doc.type === "txt" ? "mono" : ""}" style="min-height:290px" ${readOnly || doc.encodingIssue ? "readonly" : ""} data-action="notes-edit-content" data-local-modk="editor-link">${escapeHtml(doc.content)}</textarea>
                      ${
                        n.findQuery
                          ? `<div class="hu-card" style="margin-top:10px;padding:10px 12px"><div class="muted" style="font-size:var(--fs-micro);margin-bottom:4px">高亮命中预览（${matches} 处）</div><div style="white-space:pre-wrap;font-size:var(--fs-meta)">${highlightMatch(doc.content, n.findQuery)}</div></div>`
                          : ""
                      }
                      <div class="muted" style="font-size:var(--fs-micro);margin-top:8px">提示：光标位于编辑区按 ${formatKbd("Mod+K", state.platform)} 会优先触发局部“插入链接”（局部让位规则 M06）；编辑器外按 ${formatKbd("Mod+K", state.platform)} 唤起全局命令面板。</div>
                    </div>`
              }
            </div>
          </section>

          <!-- Right Inspector: Direct-Delete Annotations -->
          <aside class="hu-notes-inspector" aria-label="文档批注与信息">
            <div class="hu-card-head" style="margin-bottom:8px">
              <strong style="font-size:var(--fs-compact)">批注（${doc.annotations.length}）</strong>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="notes-add-ann" ${readOnly ? "disabled" : ""}>+ 记一条</button>
            </div>
            <p class="muted" style="font-size:var(--fs-micro);margin:0 0 10px">遵循 AGENTS.md：批注支持单击直接删除（不推广到文件/档案），避免过度确认打扰阅读。</p>
            ${
              doc.annotations.length === 0
                ? `<div class="muted" style="font-size:var(--fs-meta)">暂无批注</div>`
                : `<div style="display:flex;flex-direction:column;gap:8px">
                    ${doc.annotations
                      .map(
                        (a) => `
                      <div class="hu-card" style="padding:10px">
                        <div style="font-size:var(--fs-micro);border-left:2px solid var(--accent);padding-left:6px;margin-bottom:5px;color:var(--muted)">“${escapeHtml(a.quote)}”</div>
                        <div style="font-size:var(--fs-meta);margin-bottom:6px">${escapeHtml(a.note)}</div>
                        <div style="display:flex;justify-content:flex-end">
                          <button class="hu-btn hu-btn-sm hu-btn-danger" data-action="notes-del-ann" data-val="${a.id}" ${readOnly ? "disabled" : ""}>单击直删</button>
                        </div>
                      </div>`
                      )
                      .join("")}
                  </div>`
            }
          </aside>
        </div>
      </div>`;
  }

  function renderCommandPalette(state) {
    if (!state.cmdOpen) return "";
    const modeCls = state.q2 === "A" ? "mode-A" : "mode-B";
    return `
      <div class="hu-cmd-backdrop ${modeCls}" id="cmd-backdrop" data-backdrop="cmd">
        <div class="hu-cmd-panel" role="dialog" aria-modal="${state.q2 === "A" ? "true" : "false"}" aria-label="全局命令面板">
          <div style="display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line)">
            ${ICONS.search}
            <input id="cmd-input" class="hu-input" style="border:none;background:transparent;padding:0;min-height:30px;outline:none"
              placeholder="输入搜索，或用 > 命令 / @ 文档 / # 标签 / : 任务（前导空格或引号按字面转义）"
              value="${escapeHtml(state.cmdQuery)}" autocomplete="off" />
            <span class="hu-badge accent">Q2-${state.q2} · Q3-${state.q3}</span>
            <button class="hu-btn hu-btn-sm" data-action="close-cmd" aria-label="关闭命令面板">Esc</button>
          </div>
          <div class="hu-cmd-progress ${state.cmdBusy ? "busy" : ""}" aria-busy="${state.cmdBusy ? "true" : "false"}"></div>

          <div style="display:flex;align-items:center;gap:4px;padding:6px 12px;border-bottom:1px solid var(--line);background:var(--sidebar);flex-wrap:wrap">
            ${[
              [">", "命令"],
              ["@", "文档"],
              ["#", "标签"],
              [":", "任务"],
              ['"@架构"', "字面转义"],
              ["架", "单字汉字"],
            ]
              .map(([p, lbl]) => `<button class="hu-btn hu-btn-sm hu-btn-ghost-border" style="min-height:24px" data-action="cmd-prefix" data-val="${escapeHtml(p)}">${escapeHtml(p)} ${lbl}</button>`)
              .join("")}
          </div>

          <div style="overflow-y:auto;max-height:300px;padding:8px">
            ${
              state.cmdError
                ? `<div class="hu-banner danger" style="margin:4px"><div>${escapeHtml(state.cmdError)}</div><button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="cmd-retry">重试查询</button></div>`
                : ""
            }
            ${
              state.cmdResults.length === 0
                ? `<div class="muted" style="padding:22px;text-align:center">无匹配项（可尝试输入单字“架”或点击上方前缀快捷验证）</div>`
                : state.cmdResults
                    .map(
                      (r, i) => `
                  <button class="hu-row ${i === state.cmdSelectedIdx ? "selected" : ""}" style="width:100%;text-align:left" data-action="cmd-exec" data-idx="${i}">
                    <div class="hu-row-main">
                      <span>${ICONS[r.icon] || ICONS.file}</span>
                      <div style="min-width:0">
                        <div class="truncate">${highlightMatch(r.title, r.hlQuery)}</div>
                        <div class="truncate muted" style="font-size:var(--fs-micro)">${escapeHtml(r.subtitle)}</div>
                      </div>
                    </div>
                    <div class="hu-row-actions">
                      ${r.restricted ? `<span class="hu-badge warn">受限文档</span>` : ""}
                      <span class="hu-badge">${escapeHtml(r.kindLabel)}</span>
                    </div>
                  </button>`
                    )
                    .join("")
            }
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border-top:1px solid var(--line);background:var(--sidebar);flex-wrap:wrap;font-size:var(--fs-micro)">
            <div style="display:flex;gap:5px;flex-wrap:wrap">
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" style="min-height:24px" data-action="cmd-sim-race">模拟先慢后快丢旧响应</button>
              <button class="hu-btn hu-btn-sm hu-btn-danger" style="min-height:24px" data-action="cmd-sim-revoke">${state.faults.revoked ? "恢复受限权限" : "模拟搜索中失权立刻撤下"}</button>
            </div>
            <span class="muted">${state.cmdBusy ? "增量检索中（保留已有候选）…" : `共 ${state.cmdResults.length} 项 · ↑↓ 选择 · Enter 执行`}</span>
          </div>
        </div>
      </div>`;
  }

  function renderIslandDrawer(state) {
    if (!state.islandOpen) return "";
    const unread = state.notifications.filter((x) => !x.read).length;
    return `
      <div class="hu-island-drawer-backdrop" id="island-backdrop" data-backdrop="island">
        <div class="hu-island-drawer" id="island-drawer" role="dialog" aria-label="通知中心" style="transform:translateY(${state.islandDragY}px)">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line)">
            <div style="display:flex;align-items:center;gap:8px">
              <strong>通知灵动岛</strong>
              <span class="hu-badge accent">${unread} 未读</span>
            </div>
            <div style="display:flex;align-items:center;gap:4px">
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="notif-mark-all">全部已读</button>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="notif-clear-read">清除已读</button>
              <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="close-island" aria-label="显式关闭通知抽屉">关闭</button>
            </div>
          </div>

          <div style="display:flex;gap:6px;padding:7px 14px;border-bottom:1px solid var(--line);background:var(--sidebar);flex-wrap:wrap">
            <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="notif-sim-new">新未读到达（铃铛轻摆）</button>
            <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="notif-sim-replay">历史回流（0 摆动）</button>
            <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="notif-sim-fail">模拟已读写入失败回滚</button>
          </div>

          <!-- List Body: Native vertical scroll preserved (NEVER hijacked by swipe-up close at scrollTop===0!) -->
          <div class="hu-island-list" id="island-list-body">
            ${
              state.notifications.length === 0
                ? `<div class="muted" style="padding:26px;text-align:center">暂无通知</div>`
                : state.notifications
                    .map(
                      (item) => `
                  <div class="hu-card" style="padding:10px 12px;margin-bottom:8px;${item.read ? "opacity:0.74" : "border-color:var(--accent)"}">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                      <strong style="font-size:var(--fs-compact)">${!item.read ? "● " : ""}${escapeHtml(item.title)}</strong>
                      <span class="muted" style="font-size:var(--fs-micro)">${escapeHtml(item.time)}</span>
                    </div>
                    <div class="muted" style="font-size:var(--fs-meta);margin:4px 0 8px">${escapeHtml(item.body)}</div>
                    <div style="display:flex;gap:6px;justify-content:flex-end">
                      ${!item.read ? `<button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="notif-read-one" data-val="${item.id}">标为已读</button>` : ""}
                      <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="notif-jump" data-val="${item.id}">跳转来源</button>
                    </div>
                  </div>`
                    )
                    .join("")
            }
          </div>

          <!-- Dedicated Swipe-Up Handle (ONLY this bar initiates top-drawer swipe-up close; horizontal swipe ignored!) -->
          <div class="hu-island-handle" id="island-drag-handle" title="仅此把手支持垂直上滑收起（正文列表始终保留原生滚动，横滑 0 位移）">
            <span class="hu-island-handle-bar"></span>
            <span>仅拖动此把手可上滑收起 · 正文保持自由滚动</span>
          </div>
        </div>
      </div>`;
  }

  function renderRecoveryScreen(state) {
    if (!state.recoveryMode) return "";
    return `
      <div class="hu-recovery-screen" role="alertdialog" aria-modal="true" aria-label="桌面无桥接恢复页">
        <div class="hu-recovery-chrome">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="color:#f3ab8d;display:inline-flex">${ICONS.brand}</span>
            <strong>HUHU 桌面恢复模式（无 window.huhuHost 桥接）</strong>
          </div>
          <button class="hu-btn hu-btn-sm" style="color:#f2f4f8;border:1px solid #444b57" data-action="recovery-request-close" aria-label="关闭窗口">× 关闭窗口</button>
        </div>

        <div class="hu-recovery-body">
          <div class="hu-recovery-card">
            <span class="hu-badge danger" style="margin-bottom:10px">桌面启动失败 / 渲染进程崩溃恢复出口（K08）</span>
            <h1 style="margin:6px 0 8px;font-size:20px">工作台渲染进程未就绪</h1>
            <p style="color:#b6becd;font-size:13.5px;margin:0 0 14px">
              当前处于独立无桥接恢复页（不依赖设置页的宿主引擎回调）。你可以重新加载工作台回到原目标（<span class="mono">${escapeHtml(state.activeModule)}</span>），或点击右上关闭按钮进入三选项安全关窗确认。
            </p>
            ${
              state.recoveryAttempts > 0
                ? `<div class="hu-banner danger" style="margin-bottom:14px">第 ${state.recoveryAttempts} 次重载失败（模拟进程仍未恢复），可继续安全重试或切换下方选项测试成功回归。</div>`
                : ""
            }
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px">
              <button class="hu-btn hu-btn-primary" data-action="recovery-reload">重新加载工作台</button>
              <button class="hu-btn hu-btn-secondary" style="background:#262b34;color:#f2f4f8;border-color:#424957" data-action="recovery-toggle-next">
                下次重载模拟：${state.recoveryNextReloadSucceeds ? "成功回原目标" : "继续失败（可再试）"}
              </button>
              <button class="hu-btn hu-btn-secondary" style="background:#262b34;color:#f2f4f8;border-color:#424957" data-action="recovery-request-close">测试三选项关窗</button>
            </div>
          </div>
        </div>

        ${
          state.recoveryCloseModal
            ? `<div class="hu-backdrop" data-backdrop="recovery-close">
                <div class="hu-modal" role="dialog" aria-modal="true" aria-label="恢复页关闭窗口确认">
                  <div class="hu-modal-head"><strong>无法确认是否有未保存修改</strong></div>
                  <div class="hu-modal-body">
                    <p style="margin:0">由于渲染进程尚未恢复，HUHU 无法确认所有草稿是否已落盘。请选择操作：</p>
                  </div>
                  <div class="hu-modal-foot" style="flex-wrap:wrap">
                    <button class="hu-btn hu-btn-secondary" data-action="recovery-close-keep">保留窗口</button>
                    <button class="hu-btn hu-btn-primary" data-action="recovery-reload">重新加载工作台</button>
                    <button class="hu-btn hu-btn-danger" data-action="recovery-close-force">未确认保存，仍关闭</button>
                  </div>
                </div>
              </div>`
            : ""
        }
      </div>`;
  }

  window.HUHU_VIEWS_CORE = {
    renderLaunchPage,
    renderWebLoginPage,
    renderHomeView,
    renderNotesView,
    renderCommandPalette,
    renderIslandDrawer,
    renderRecoveryScreen,
  };
})();
