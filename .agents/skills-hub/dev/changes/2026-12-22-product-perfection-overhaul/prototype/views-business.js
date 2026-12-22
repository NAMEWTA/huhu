/* HUHU Offline Prototype — P6-A Core Business Views (Safe, Tasks, Ledger Q8-A/B/C, Plugins K06, Automations) */
(function () {
  "use strict";

  const { ICONS } = window.HUHU_DATA;
  const { escapeHtml } = window.HUHU_MOTION;

  function renderSafeView(state) {
    const s = state.safe;
    const isDesktop = state.host === "desktop";
    const entry = s.entries.find((e) => e.id === s.selectedId) || s.entries[0];

    if (s.corruptOrLegacyMode) {
      return `
        <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
          <div class="hu-card" style="max-width:560px;margin:28px auto;padding:24px;border-color:var(--danger)">
            <span class="hu-badge danger" style="margin-bottom:8px">K03 安全拒绝契约</span>
            <h1 class="hu-page-title">检测到旧版密钥环或清单损坏</h1>
            <p class="muted">HUHU 已拒绝读取且<strong>绝不自动初始化空库或覆盖原文件</strong>。旧版 <code>legacyRing</code> 读取器按零兼容规范移除，原文件完整保留在磁盘供人工核查。</p>
            <button class="hu-btn hu-btn-primary" data-action="safe-exit-corrupt">返回正常测试保险箱</button>
          </div>
        </div></div>`;
    }

    if (!s.unlocked) {
      return `
        <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
          <div class="hu-card" style="max-width:460px;margin:32px auto;padding:26px;text-align:center">
            <div class="anim-hinge" style="display:inline-flex;padding:14px;border-radius:999px;background:var(--accent-soft);color:var(--accent);margin-bottom:10px">${ICONS.safe}</div>
            <h1 class="hu-page-title">保险箱已锁定（代次 #${s.generation}）</h1>
            <p class="hu-page-sub" style="margin-bottom:14px">所有明文 DOM 与内存已先于扣锁动画同步清空。晚到详情响应已按代次拦截。</p>
            ${s.lateDetailMsg ? `<div class="hu-banner ok" style="text-align:left">${escapeHtml(s.lateDetailMsg)}</div>` : ""}
            <div class="hu-field" style="text-align:left">
              <label for="safe-unlock-pw">主密码（测试口令：huhu2026）</label>
              <input id="safe-unlock-pw" class="hu-input" type="password" value="huhu2026" />
            </div>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
              <button class="hu-btn hu-btn-primary" data-action="safe-unlock">认证并解锁</button>
              <button class="hu-btn hu-btn-secondary" data-action="safe-sim-late-detail">模拟锁后晚到详情响应</button>
              <button class="hu-btn hu-btn-danger" data-action="safe-sim-corrupt">模拟旧环/损坏拒开</button>
            </div>
          </div>
        </div></div>`;
    }

    return `
      <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
        <div class="hu-page-head">
          <div>
            <h1 class="hu-page-title">个人保险箱（Safe · 代次 #${s.generation}）</h1>
            <p class="hu-page-sub">个人凭据与模块运行凭据严格独立 · 先清敏再扣锁 · 双框改主密码校验</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="hu-btn hu-btn-primary" data-action="safe-lock">${ICONS.safe} 立即清敏并锁定</button>
            <button class="hu-btn hu-btn-secondary" data-action="safe-sim-corrupt">测试旧环/损坏拒开</button>
          </div>
        </div>

        <div class="hu-grid-2">
          <section class="hu-card">
            <div class="hu-card-head">
              <h2 class="hu-card-title">凭据条目（安全摘要列表）</h2>
              <span class="hu-badge ok">明文按需加载</span>
            </div>
            ${s.entries
              .map(
                (e) => `
              <div class="hu-row ${e.id === entry.id ? "selected" : ""}" style="margin-bottom:4px">
                <button class="hu-row-main" style="text-align:left" data-action="safe-select" data-val="${e.id}">
                  ${ICONS.unlock}
                  <div style="min-width:0">
                    <div class="truncate" style="font-weight:600">${escapeHtml(e.title)}</div>
                    <div class="truncate muted" style="font-size:var(--fs-micro)">${escapeHtml(e.account)} · ${e.tags.join(", ")}</div>
                  </div>
                </button>
              </div>`
              )
              .join("")}

            <div style="border-top:1px solid var(--line);margin-top:12px;padding-top:12px">
              <div class="hu-field">
                <label>凭据密码（&lt;PasswordInput&gt; 显隐 + 高熵生成）</label>
                <div style="display:flex;gap:6px">
                  <input id="safe-secret-field" class="hu-input mono" type="${s.showSecret ? "text" : "password"}" value="${escapeHtml(entry.secret)}" readonly />
                  <button class="hu-btn hu-btn-secondary" data-action="safe-toggle-reveal">${ICONS.eye} ${s.showSecret ? "隐藏" : "显隐"}</button>
                  <button class="hu-btn hu-btn-secondary" data-action="safe-gen-pw">生成高熵</button>
                </div>
              </div>

              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <button class="hu-btn hu-btn-primary" data-action="safe-copy-secret">${ICONS.copy} ${s.copyCountdown > 0 ? `已复制（${s.copyCountdown}s 后自动清空）` : "复制密码"}</button>
                <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="safe-copy-deny-toggle">${s.copyDenied ? "恢复剪贴板权限" : "模拟复制被拒"}</button>
                ${!isDesktop ? `<button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="safe-web-clear-clip">Web 手动清空剪贴板</button>` : ""}
              </div>

              ${
                s.copyDenied
                  ? `<div class="hu-banner danger" style="margin-top:10px;margin-bottom:0">浏览器拒绝了剪贴板写入（无虚假成功反馈），请开启显隐手动复制或恢复权限后重试。</div>`
                  : `<div class="hu-banner info" style="margin-top:10px;margin-bottom:0">
                      ${
                        isDesktop
                          ? "桌面宿主承诺：复制后 30s 串行定时清空，且如后复制其他文本则不误清最新内容。"
                          : "Web 宿主如实说明：浏览器无法保证关闭标签页后自动清空系统剪贴板，请使用后点击“Web 手动清空剪贴板”。"
                      }
                    </div>`
              }
            </div>
          </section>

          <section class="hu-card">
            <h2 class="hu-card-title" style="margin-bottom:10px">修改主密码（B3 强制双框确认）</h2>
            ${s.masterPwNotice ? `<div class="hu-banner ${s.masterPwNotice.includes("成功") ? "ok" : "danger"}">${escapeHtml(s.masterPwNotice)}</div>` : ""}
            <div class="hu-field">
              <label for="safe-new-pw1">新主密码（≥ 10 位含大小写与数字）</label>
              <input id="safe-new-pw1" class="hu-input mono" type="password" placeholder="输入新主密码..." />
            </div>
            <div class="hu-field">
              <label for="safe-new-pw2">确认新主密码（必检一致）</label>
              <input id="safe-new-pw2" class="hu-input mono" type="password" placeholder="再次输入以防手误锁死..." />
            </div>
            <button class="hu-btn hu-btn-primary" data-action="safe-change-master-pw" ${state.faults.readOnly ? "disabled" : ""}>校验并更新主密码</button>
          </section>
        </div>
      </div></div>`;
  }

  function renderTasksView(state) {
    const tk = state.tasks;
    const item = tk.items.find((x) => x.id === tk.selectedId) || tk.items[0];
    const isWeb = state.host === "web";
    const draftKey = `${state.vault.id}::${state.webAuth.identity}`;
    const webDraft = state.webAuth.browserDrafts[draftKey];

    return `
      <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
        <div class="hu-page-head">
          <div>
            <h1 class="hu-page-title">待办任务（Tasks · M05 / B8）</h1>
            <p class="hu-page-sub">新任务须主动提交创建 · 已有任务保留失焦/切换受控保存与撤权拒写 · 可视化字段级冲突对比</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="tasks-sim-conflict">演示可视化冲突对比</button>
            <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="tasks-sim-offline-flow">模拟断线留稿 & 重连回查</button>
            ${
              isWeb
                ? `<button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="tasks-switch-web-id">切换 Web 身份（当前：${escapeHtml(state.webAuth.identity)}）</button>`
                : ""
            }
          </div>
        </div>

        <!-- Draft isolation banner (Desktop .huhu/local/task-drafts/ vs Web vault+identity browser drafts) -->
        <div class="hu-banner ${tk.offlineBuffered || tk.pendingIntentKey ? "warn" : "info"}">
          <div>
            <strong>草稿分域（${isWeb ? `Web 浏览器草稿 · ${escapeHtml(draftKey)}` : "桌面拟议暂存 · .huhu/local/task-drafts/"}）</strong>：
            ${
              tk.pendingIntentKey
                ? `存在未决写入（<span class="mono">${escapeHtml(tk.pendingIntentKey)}</span>），重连后须先按原 intentKey 查回结果再对照最新版本。`
                : isWeb
                  ? webDraft
                    ? `当前身份可见离线草稿：“${escapeHtml(webDraft.title)}”（切换身份立即不可见）。`
                    : "当前 Web 身份无离线草稿（其他身份草稿已严格隔离）。"
                  : "断线或未提交草稿暂存本机，不覆盖远端版本。"
            }
          </div>
          ${
            tk.pendingIntentKey
              ? `<button class="hu-btn hu-btn-sm hu-btn-primary" data-action="tasks-check-intent">原身份重连→按 intentKey 回查</button>`
              : ""
          }
        </div>

        <div class="hu-grid-2">
          <!-- Left: Task List + Explicit Manual Create -->
          <section class="hu-card">
            <div class="hu-card-head"><h2 class="hu-card-title">任务列表（${tk.items.length}）</h2></div>
            <div style="display:flex;flex-direction:column;gap:4px;margin-bottom:14px">
              ${tk.items
                .map(
                  (t) => `
                <div class="hu-row ${t.id === item.id ? "selected" : ""}">
                  <button class="hu-row-main" style="text-align:left" data-action="tasks-select" data-val="${t.id}">
                    <span class="hu-badge ${t.done ? "ok" : ""}">${t.done ? "完成" : "进行中"}</span>
                    <span class="truncate" style="font-weight:600">${escapeHtml(t.title)}</span>
                  </button>
                  <span class="muted mono" style="font-size:var(--fs-micro)">v${t.version}</span>
                </div>`
                )
                .join("")}
            </div>

            <div style="border-top:1px solid var(--line);padding-top:12px">
              <strong style="font-size:var(--fs-compact);display:block;margin-bottom:8px">新建任务（严禁失焦自动创建，须主动点击提交）</strong>
              <div class="hu-field">
                <input id="task-new-title" class="hu-input" placeholder="输入新任务标题（失焦仅保留草稿，不会自动建单）..." value="${escapeHtml(tk.newDraftTitle)}" data-action="task-new-draft-title" />
              </div>
              <button class="hu-btn hu-btn-primary" data-action="task-create-manual" ${state.faults.readOnly ? "disabled" : ""}>手动确认并新建任务</button>
            </div>
          </section>

          <!-- Right: Existing Task Blur-Save + Visual Conflict Diff -->
          <section class="hu-card">
            <div class="hu-card-head">
              <h2 class="hu-card-title">编辑已有任务（v${item.version}）</h2>
              <span class="hu-badge accent">保留失焦受控保存</span>
            </div>
            <div class="hu-field">
              <label for="task-edit-title">标题（修改后点击框外失焦自动受控写回；撤权/只读时明确拒写）</label>
              <input id="task-edit-title" class="hu-input" value="${escapeHtml(item.title)}" data-action="task-blur-save-title" ${state.faults.readOnly ? "readonly" : ""} />
            </div>
            <div class="hu-field">
              <label for="task-edit-body">说明</label>
              <textarea id="task-edit-body" class="hu-textarea" data-action="task-blur-save-body" ${state.faults.readOnly ? "readonly" : ""}>${escapeHtml(item.body)}</textarea>
            </div>

            ${
              tk.conflictOpen
                ? `<div style="margin-top:12px;border:1px solid var(--danger);border-radius:var(--r-control);padding:12px">
                    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
                      <strong style="color:var(--danger)">可视化字段级冲突对比（告别原始 JSON.stringify）</strong>
                      <span class="hu-badge danger">本地基于 v${item.version} vs 远端 v${tk.conflictServerVersion}</span>
                    </div>
                    <table class="hu-diff-table">
                      <thead><tr><th>字段</th><th>我的本地修改</th><th>远端最新版本（v${tk.conflictServerVersion}）</th></tr></thead>
                      <tbody>
                        <tr><td>标题</td><td class="hu-diff-local">${escapeHtml(item.title)}</td><td class="hu-diff-server">${escapeHtml(tk.conflictServerData.title)}</td></tr>
                        <tr><td>优先级</td><td class="hu-diff-local">${escapeHtml(item.priority)}</td><td class="hu-diff-server">${escapeHtml(tk.conflictServerData.priority)}</td></tr>
                        <tr><td>说明</td><td class="hu-diff-local">${escapeHtml(item.body)}</td><td class="hu-diff-server">${escapeHtml(tk.conflictServerData.body)}</td></tr>
                      </tbody>
                    </table>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
                      <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="task-conflict-copy">复制本地内容抢救</button>
                      <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="task-conflict-cancel">取消离开（留在当前页）</button>
                      <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="task-conflict-resubmit">基于 v${tk.conflictServerVersion} 重新提交</button>
                    </div>
                  </div>`
                : ""
            }
          </section>
        </div>
      </div></div>`;
  }

  function renderLedgerView(state) {
    const l = state.ledger;
    const isLegacy = l.datasetMode === "legacy";
    const rejectedLegacy = isLegacy && (state.q8 === "B" || state.q8 === "C");
    const netBalance = l.records.reduce((s, r) => s + r.amount, 0);

    return `
      <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
        <div class="hu-page-head">
          <div>
            <h1 class="hu-page-title">账本（Ledger · Q8-${state.q8} 实时三案对照）</h1>
            <p class="hu-page-sub">在同一旧账样本与各自新格式样本上比较 Q8-A / B / C，并验证单删 5 秒跨页撤销持有者（B9 / K04）</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <div class="hu-segmented" role="tablist" aria-label="Q8 账本真源方案">
              <span class="hu-segmented-plate"></span>
              <button class="hu-segmented-btn ${state.q8 === "A" ? "active" : ""}" data-action="set-q8" data-val="A">Q8-A JSON真源+派生索引</button>
              <button class="hu-segmented-btn ${state.q8 === "B" ? "active" : ""}" data-action="set-q8" data-val="B">Q8-B 按月分片JSON</button>
              <button class="hu-segmented-btn ${state.q8 === "C" ? "active" : ""}" data-action="set-q8" data-val="C">Q8-C 单库SQLite真源</button>
            </div>
          </div>
        </div>

        <div class="hu-card" style="margin-bottom:14px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <strong>当前样本集：</strong>
              <button class="hu-btn hu-btn-sm ${isLegacy ? "hu-btn-primary" : "hu-btn-secondary"}" data-action="ledger-dataset" data-val="legacy">相同模拟旧账（state.json）</button>
              <button class="hu-btn hu-btn-sm ${!isLegacy ? "hu-btn-primary" : "hu-btn-secondary"}" data-action="ledger-dataset" data-val="new-sample">新格式样本（${state.q8 === "B" ? "按月文件" : state.q8 === "C" ? "单库 SQLite" : "JSON+缓存"}）</button>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <label style="display:inline-flex;align-items:center;gap:5px;font-size:var(--fs-meta)">
                <input type="checkbox" ${l.gitSyncOptIn ? "checked" : ""} data-action="ledger-toggle-git" />
                独立 Git 同步授权（默认关闭，不随 Q8 自动外发）
              </label>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="ledger-sim-import-interrupt">${l.importInterrupted ? "恢复导入" : "模拟导入中断"}</button>
            </div>
          </div>
        </div>

        ${l.importInterrupted ? `<div class="hu-banner warn"><div><strong>账本导入已中断（行 42 / 120）</strong>：原账本保持原子未损坏，可重试或丢弃中断会话。</div><button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="ledger-sim-import-interrupt">安全回滚并恢复</button></div>` : ""}

        ${
          rejectedLegacy
            ? `<div class="hu-card" style="border-color:var(--danger);padding:20px;margin-bottom:16px">
                <span class="hu-badge danger" style="margin-bottom:8px">Q8-${state.q8} 对旧账（state.json）的真实代价</span>
                <h2 class="hu-card-title" style="margin-bottom:6px">拒绝直读旧格式 state.json（不覆盖原文件）</h2>
                <p style="margin:0 0 10px;font-size:var(--fs-compact)">遵循 HUHU 零兼容直替规则，切换为 <strong>${state.q8 === "B" ? "按月分片 JSON（2026-12.json）" : "独立 SQLite 真源（book-main.sqlite）"}</strong> 后不再包含旧格式读取器。旧文件完整保留但无法直接打开；若仅靠 CSV 导出迁移，以下结构化数据会丢失：</p>
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">
                  <span class="hu-badge danger">× 票据附件引用（2 个）</span>
                  <span class="hu-badge danger">× 月度预算设定</span>
                  <span class="hu-badge danger">× 贷款分期计划</span>
                  <span class="hu-badge danger">× 任务/笔记关联关系</span>
                  <span class="hu-badge danger">× 银行对账导入回执</span>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button class="hu-btn hu-btn-primary" data-action="ledger-dataset" data-val="new-sample">切至 Q8-${state.q8} 新格式样本继续体验</button>
                  <button class="hu-btn hu-btn-secondary" data-action="set-q8" data-val="A">切回 Q8-A（零数据破坏直读旧账）</button>
                </div>
              </div>`
            : `<div class="hu-kv-grid" style="margin-bottom:14px">
                <div><div class="hu-kv-k">权威真源形态（Q8-${state.q8}）</div><div class="hu-kv-v">${state.q8 === "A" ? "state.json 唯一真源 + .huhu/cache/ledger.sqlite 派生索引" : state.q8 === "B" ? "按月分片（2026-11.json / 2026-12.json，缺月可局部恢复）" : "单库 SQLite（book-main.sqlite，整文件备份/损坏需整库恢复）"}</div></div>
                <div><div class="hu-kv-k">当前账本净结余（含 ${l.records.filter((r) => r.hasAttachment).length} 条附件）</div><div class="hu-kv-v mono anim-roll">¥${netBalance.toFixed(2)}</div></div>
                <div><div class="hu-kv-k">派生索引状态</div><div class="hu-kv-v">${state.q8 === "A" ? (l.derivedIndexPresent ? "已命中缓存" : "已清空并由真源重建完成（余额/附件 100% 一致）") : "直接读取新格式真源"}</div></div>
              </div>

              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
                ${state.q8 === "A" ? `<button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="ledger-rebuild-index">清空派生索引并从真源重建回读</button>` : ""}
                <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="ledger-add-record" ${state.faults.readOnly ? "disabled" : ""}>${ICONS.plus} 新增一笔记录并回读</button>
                <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="ledger-del-conflict-test" ${state.faults.readOnly ? "disabled" : ""}>演示版本冲突拒绝删除</button>
              </div>

              <div class="hu-card">
                <div class="hu-card-head">
                  <h2 class="hu-card-title">收支明细（单删进入 5 秒跨页宽限，切到知识库仍可撤销！）</h2>
                  <span class="hu-badge info">共 ${l.records.length} 条</span>
                </div>
                ${l.records
                  .map(
                    (r) => `
                  <div class="hu-row">
                    <div class="hu-row-main">
                      <span class="mono muted" style="font-size:var(--fs-micro)">${escapeHtml(r.date)}</span>
                      <span class="truncate" style="font-weight:600">${escapeHtml(r.title)}</span>
                      <span class="hu-badge">${escapeHtml(r.category)}</span>
                      ${r.hasAttachment ? `<span class="hu-badge info">含附件</span>` : ""}
                    </div>
                    <div class="hu-row-actions">
                      <span class="mono" style="font-weight:700;color:${r.amount >= 0 ? "var(--ok)" : "var(--text)"}">${r.amount >= 0 ? "+" : ""}¥${r.amount.toFixed(2)}</span>
                      <button class="hu-btn hu-btn-sm hu-btn-danger" data-action="ledger-delete-one" data-val="${r.id}" ${state.faults.readOnly ? "disabled" : ""}>单删（5s 撤销）</button>
                    </div>
                  </div>`
                  )
                  .join("")}
              </div>`
        }
      </div></div>`;
  }

  function renderPluginsView(state) {
    const p = state.plugins;
    return `
      <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
        <div class="hu-page-head">
          <div>
            <h1 class="hu-page-title">插件中心（Plugins · K06 精确状态机）</h1>
            <p class="hu-page-sub">严分启用选择（desiredEnabled）、运行状态、工具开放、主体授权与外部摘要重信</p>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="muted" style="font-size:var(--fs-meta)">下次拨动开关模拟：</span>
            ${[
              ["normal", "正常保存启动"],
              ["save-fail", "保存失败（回退开关）"],
              ["start-fail", "已保存但启动失败（保持打开+重试）"],
              ["unknown", "结果未知（先重读）"],
            ]
              .map(([k, lbl]) => `<button class="hu-btn hu-btn-sm ${p.simulateNext === k ? "hu-btn-primary" : "hu-btn-secondary"}" data-action="plugins-sim-mode" data-val="${k}">${lbl}</button>`)
              .join("")}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${p.items
            .map(
              (pl) => `
            <div class="hu-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                <div style="min-width:0;flex:1">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                    <strong>${escapeHtml(pl.name)}</strong>
                    <span class="hu-badge">${pl.builtin ? "内置" : "外部独立进程"}</span>
                    <span class="hu-badge ${pl.runtime === "running" ? "ok" : pl.runtime === "failed" || pl.runtime === "blocked-digest" ? "danger" : pl.runtime === "unknown" ? "warn" : ""}">运行态：${escapeHtml(pl.runtime)}</span>
                    <span class="hu-badge ${pl.exposed ? "info" : ""}">工具开放：${pl.exposed ? "是" : "否"}</span>
                    <span class="hu-badge ${pl.authorized ? "ok" : "warn"}">主体授权：${pl.authorized ? "已授权" : "未授权"}</span>
                  </div>
                  ${pl.note ? `<div class="muted" style="font-size:var(--fs-meta);margin-top:4px">${escapeHtml(pl.note)}</div>` : ""}
                  ${pl.error ? `<div style="color:var(--danger);font-size:var(--fs-meta);margin-top:4px">⚠ ${escapeHtml(pl.error)}</div>` : ""}
                </div>
                <div style="display:flex;align-items:center;gap:8px">
                  ${pl.runtime === "failed" ? `<button class="hu-btn hu-btn-sm hu-btn-primary" data-action="plugin-retry-start" data-val="${pl.id}">重试启动</button>` : ""}
                  ${pl.runtime === "unknown" ? `<button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="plugin-reread" data-val="${pl.id}">重读状态</button>` : ""}
                  ${pl.digestChanged ? `<button class="hu-btn hu-btn-sm hu-btn-primary" data-action="plugin-retrust" data-val="${pl.id}">核对摘要并重新信任</button>` : ""}
                  <button class="hu-switch" role="switch" aria-checked="${pl.desiredEnabled ? "true" : "false"}" aria-label="切换插件 ${escapeHtml(pl.name)}" data-action="plugin-toggle" data-val="${pl.id}" ${state.faults.readOnly ? "disabled" : ""}>
                    <span class="hu-switch-track"><span class="hu-switch-thumb"></span></span>
                  </button>
                </div>
              </div>
            </div>`
            )
            .join("")}
        </div>
      </div></div>`;
  }

  function renderAutomationsView(state) {
    const au = state.automations;
    const q = au.historySearch.trim().toLowerCase();
    const filteredHistory = au.history.filter((h) => !q || h.historicalPlanName.toLowerCase().includes(q) || h.result.toLowerCase().includes(q));
    return `
      <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
        <div class="hu-page-head">
          <div>
            <h1 class="hu-page-title">自动化计划（Automations）</h1>
            <p class="hu-page-sub">行内轻暂停+撤销 · 终端审批拒绝 · 上游失权来源回读 · 历史名与当前名分离搜索</p>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:18px">
          ${au.plans
            .map(
              (pl) => `
            <div class="hu-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                    <strong>${escapeHtml(pl.currentName)}</strong>
                    <span class="hu-badge ${pl.status === "active" ? "ok" : pl.status === "paused" ? "" : "warn"}">${escapeHtml(pl.status)}</span>
                    <span class="muted" style="font-size:var(--fs-micro)">${escapeHtml(pl.schedule)}</span>
                  </div>
                  ${pl.blockedReason ? `<div style="font-size:var(--fs-meta);color:var(--warn);margin-top:4px">受阻原因：${escapeHtml(pl.blockedReason)}</div>` : ""}
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  ${
                    pl.status === "paused-approval"
                      ? `<button class="hu-btn hu-btn-sm hu-btn-danger" data-action="auto-reject-term" data-val="${pl.id}">拒绝终端审批</button>`
                      : ""
                  }
                  <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="auto-toggle-pause" data-val="${pl.id}">${pl.status === "paused" ? "恢复运行" : "行内暂停（可撤销）"}</button>
                  <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="auto-jump-source" data-val="${pl.id}">来源回读</button>
                </div>
              </div>
            </div>`
            )
            .join("")}
        </div>

        <div class="hu-card">
          <div class="hu-card-head">
            <h2 class="hu-card-title">触发历史（按计划名搜索，零异步 &lt;option&gt;）</h2>
            <input class="hu-input" style="max-width:240px;min-height:28px" placeholder="按历史计划名搜索..." value="${escapeHtml(au.historySearch)}" data-action="auto-history-search" />
          </div>
          ${filteredHistory
            .map(
              (h) => `
            <div class="hu-row">
              <div class="hu-row-main"><strong>${escapeHtml(h.historicalPlanName)}</strong><span class="muted">${escapeHtml(h.result)}</span></div>
              <span class="muted" style="font-size:var(--fs-micro)">${escapeHtml(h.time)}</span>
            </div>`
            )
            .join("")}
        </div>
      </div></div>`;
  }

  window.HUHU_VIEWS_BUSINESS = {
    renderSafeView,
    renderTasksView,
    renderLedgerView,
    renderPluginsView,
    renderAutomationsView,
  };
})();
