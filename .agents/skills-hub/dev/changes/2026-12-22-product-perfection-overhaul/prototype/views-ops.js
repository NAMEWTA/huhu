/* HUHU Offline Prototype — P6-B Operations & Full Business Views (Mail K06, HomeCLI, SSH 5k Virtual + Transfer, MCP, Versioning K02, Settings 1920px) */
(function () {
  "use strict";

  const { ICONS } = window.HUHU_DATA;
  const { escapeHtml, renderDotProgress } = window.HUHU_MOTION;

  function renderMailView(state) {
    const m = state.mail;
    const activeMsg = m.messages.find((x) => x.id === m.selectedMsgId) || m.messages[0];
    const htmlPreview = `<p><strong>${escapeHtml(m.draftBodyBold)}</strong> — <a href="${escapeHtml(m.draftLinkHref)}">${escapeHtml(m.draftLinkText)}</a></p>`;
    const plainPreview = `${m.draftBodyBold} — ${m.draftLinkText} (${m.draftLinkHref})`;

    return `
      <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
        <div class="hu-page-head">
          <div>
            <h1 class="hu-page-title">邮件（Mail · B1/B2/K06）</h1>
            <p class="hu-page-sub">富文本双轨输出 · &gt;2 MiB 大信按需下载 · 自发自收归组 · 未知发信按 draftId+revision 回查 outbox</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="mail-sim-backfill">模拟旧信回扫（0 假未读摆动）</button>
            <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="mail-toggle-auth">${m.authCancelled ? "重新授权邮箱" : "模拟授权取消重进"}</button>
            <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="mail-resize-pane">调整分栏宽（当前 ${m.paneWidth}px${m.paneWidthDirty ? " · 未决" : ""}）</button>
          </div>
        </div>

        ${
          m.authCancelled
            ? `<div class="hu-banner warn"><div><strong>邮箱 OAuth 授权已取消</strong>：未写入无效凭据，可随时重新进入授权流程。</div><button class="hu-btn hu-btn-sm hu-btn-primary" data-action="mail-toggle-auth">重新进入授权</button></div>`
            : ""
        }

        <div class="hu-grid-2">
          <section class="hu-card">
            <div class="hu-card-head">
              <h2 class="hu-card-title">会话列表（含大信与自发自收）</h2>
              <input class="hu-input" style="max-width:170px;min-height:28px" placeholder="邮件内搜 (/ 或 Mod+K)" value="${escapeHtml(m.localSearch)}" data-action="mail-local-search" data-local-modk="mail-search" />
            </div>
            ${m.messages
              .map(
                (msg) => `
              <div class="hu-row ${msg.id === activeMsg.id ? "selected" : ""}" style="margin-bottom:4px">
                <button class="hu-row-main" style="text-align:left" data-action="mail-select" data-val="${msg.id}">
                  ${ICONS.mail}
                  <div style="min-width:0">
                    <div class="truncate" style="font-weight:600">${escapeHtml(msg.subject)}</div>
                    <div class="truncate muted" style="font-size:var(--fs-micro)">${escapeHtml(msg.from)} · ${escapeHtml(msg.sizeLabel)}</div>
                  </div>
                </button>
                ${msg.oversized ? `<span class="hu-badge warn">&gt;2 MiB</span>` : ""}
                ${msg.selfSent ? `<span class="hu-badge info">自发自收</span>` : ""}
              </div>`
              )
              .join("")}

            <div style="border-top:1px solid var(--line);margin-top:12px;padding-top:12px">
              <strong>${escapeHtml(activeMsg.subject)}</strong>
              ${
                activeMsg.oversized && !activeMsg.fetched
                  ? `<div class="hu-banner warn" style="margin-top:8px">
                      <div><strong>大信占位（${escapeHtml(activeMsg.sizeLabel)}）</strong>：仅先拉取元数据与摘要，不再直接跳过丢失！</div>
                      <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="mail-fetch-oversized" data-val="${activeMsg.id}">按需下载正文</button>
                    </div>`
                  : `<p style="font-size:var(--fs-compact);margin:8px 0 0">${escapeHtml(activeMsg.body)}</p>`
              }
            </div>
          </section>

          <section class="hu-card">
            <div class="hu-card-head">
              <h2 class="hu-card-title">富文本写信与双轨发信（draftId: ${escapeHtml(m.draftId)} r${m.draftRevision}）</h2>
              ${m.draftDirty ? `<span class="hu-badge warn">草稿未保存</span>` : ""}
            </div>
            <div class="hu-kv-grid" style="margin-bottom:10px">
              <div><div class="hu-kv-k">收件 / 密送（Bcc 保留信封与 MIME 语义）</div><div class="hu-kv-v mono" style="font-size:12px">${escapeHtml(m.draftTo)} | Bcc: ${escapeHtml(m.draftBcc)}</div></div>
              <div><div class="hu-kv-k">附件</div><div class="hu-kv-v">${escapeHtml(m.draftAttachment)}</div></div>
            </div>
            <div class="hu-field">
              <label for="mail-bold-in">粗体重点文案</label>
              <input id="mail-bold-in" class="hu-input" value="${escapeHtml(m.draftBodyBold)}" data-action="mail-edit-bold" />
            </div>
            <div class="hu-field">
              <label for="mail-href-in">超链接目标 href（B1 修复：发信绝不丢链接）</label>
              <input id="mail-href-in" class="hu-input mono" value="${escapeHtml(m.draftLinkHref)}" data-action="mail-edit-href" />
            </div>
            <div class="hu-card" style="background:var(--sidebar);padding:10px;margin-bottom:10px;font-size:var(--fs-meta)">
              <div><strong>HTML 轨预览：</strong>${htmlPreview}</div>
              <div style="margin-top:4px"><strong>纯文本回退轨：</strong><span class="mono">${escapeHtml(plainPreview)}</span></div>
            </div>

            ${
              m.sendState === "unknown"
                ? `<div class="hu-banner warn">
                    <div><strong>发信响应丢失（状态未知）</strong>：已保留输入并禁止盲目换键重发！请按原 <code>draftId + revision</code> 经 <code>mail.outbox.list</code> → <code>mail.outbox.status</code> 找回 <code>operationId</code>。</div>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px">
                      <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="mail-query-outbox" data-outcome="committed">回查→已确认投递</button>
                      <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="mail-query-outbox" data-outcome="partial">回查→部分收件人成功</button>
                      <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="mail-query-outbox" data-outcome="not_sent">回查→证实未投递（允许重试）</button>
                    </div>
                  </div>`
                : m.sendState === "committed"
                  ? `<div class="hu-banner ok">已按原 draftId+revision 找回回执 ${escapeHtml(m.outboxOpId)}：确认全部投递成功（无需重发）。</div>`
                  : m.sendState === "partial"
                    ? `<div class="hu-banner warn">回执 ${escapeHtml(m.outboxOpId)}：主收件人已送达，1 个密送地址退信（部分成功，仅展示未送达目标）。</div>`
                    : m.sendState === "not_sent"
                      ? `<div class="hu-banner info">回执 ${escapeHtml(m.outboxOpId)}：已证实未投递，现已安全解锁“重新发送”。</div>`
                      : ""
            }

            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="hu-btn hu-btn-primary hu-btn-submit" data-action="mail-send" data-mode="normal" ${m.sendState === "unknown" || state.faults.readOnly ? "disabled" : ""}>
                <span class="submit-slot">${m.sendState === "committed" ? ICONS.check : ICONS.mail}</span>
                <span>${m.sendState === "not_sent" ? "重新发送" : "发送邮件"}</span>
              </button>
              <button class="hu-btn hu-btn-secondary" data-action="mail-send" data-mode="unknown" ${state.faults.readOnly ? "disabled" : ""}>模拟发信响应丢失（K06）</button>
            </div>
          </section>
        </div>
      </div></div>`;
  }

  function renderHomecliView(state) {
    const hc = state.homecli;
    return `
      <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
        <div class="hu-page-head">
          <div>
            <h1 class="hu-page-title">HomeCLI 本地代理终端（与 SSH 严格隔离）</h1>
            <p class="hu-page-sub">独立管理本机/受控 Agent Space，不与 SSH 共享连接、凭据或派遣状态；切页期间终端连接保持存活</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="homecli-toggle-machine">${hc.machineAvailable ? "模拟本机不可用" : "恢复本机可用"}</button>
            <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="homecli-toggle-observer">${hc.observerMode ? "切至交互控制" : "切至观察模式"}</button>
          </div>
        </div>

        ${!hc.machineAvailable ? `<div class="hu-banner danger"><div><strong>目标机器离线或 Herdr Core 不可达</strong>：启动草稿已完整保留，恢复后可直接继续。</div><button class="hu-btn hu-btn-sm hu-btn-primary" data-action="homecli-toggle-machine">重试连接</button></div>` : ""}

        <div class="hu-card" style="margin-bottom:14px">
          <div class="hu-field">
            <label for="homecli-draft">Space 启动草稿（${escapeHtml(hc.spaceName)}）</label>
            <div style="display:flex;gap:6px">
              <input id="homecli-draft" class="hu-input mono" value="${escapeHtml(hc.launchDraft)}" data-action="homecli-draft-input" />
              <button class="hu-btn hu-btn-primary" data-action="homecli-run" ${!hc.machineAvailable ? "disabled" : ""}>执行</button>
            </div>
          </div>

          ${
            hc.pendingQuestion
              ? `<div class="hu-banner warn">
                  <div><strong>受控问题审批：</strong>${escapeHtml(hc.pendingQuestion)}</div>
                  <div style="display:flex;gap:6px">
                    <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="homecli-answer" data-val="approve">允许一次</button>
                    <button class="hu-btn hu-btn-sm hu-btn-danger" data-action="homecli-answer" data-val="deny">拒绝</button>
                  </div>
                </div>`
              : ""
          }

          <div class="hu-term-box" aria-label="HomeCLI 终端输出">
            ${hc.observerMode ? `<span class="hu-term-observer-badge">观察模式（右上避让底行 TUI）</span>` : ""}
            ${hc.logs.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}
          </div>
        </div>
      </div></div>`;
  }

  function renderSshView(state) {
    const s = state.ssh;
    const host = s.hosts.find((h) => h.id === s.activeHostId) || s.hosts[0];
    const bms = s.bookmarks[host.id] || [];
    const files = s.sftpFiles[host.id] || [];
    const rowH = 32;
    const boxH = 290;
    const totalH = files.length * rowH;
    const startIdx = Math.max(0, Math.floor(s.sftpScrollTop / rowH) - 3);
    const endIdx = Math.min(files.length, startIdx + Math.ceil(boxH / rowH) + 8);
    const visibleFiles = files.slice(startIdx, endIdx);

    const tr = s.transfer;
    const pct = tr.totalBytes > 0 ? (tr.sentBytes / tr.totalBytes) * 100 : 0;
    const fmtMB = (b) => `${(b / (1024 * 1024)).toFixed(1)} MiB`;

    return `
      <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
        <div class="hu-page-head">
          <div>
            <h1 class="hu-page-title">SSH 远程连接与 SFTP（与 HomeCLI 严格隔离）</h1>
            <p class="hu-page-sub">5,000 行虚拟列表 · 设备本地每主机隔离书签 · 真实可控字节续传（dot-progress） · 弹出窗与返回</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${s.hosts
              .map(
                (h) => `<button class="hu-btn hu-btn-sm ${h.id === host.id ? "hu-btn-primary" : "hu-btn-secondary"}" data-action="ssh-switch-host" data-val="${h.id}">${escapeHtml(h.id)}</button>`
              )
              .join("")}
            <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="ssh-toggle-popout">${s.popoutOpen ? "从弹出窗返回主工作台" : "独立弹出终端窗"}</button>
          </div>
        </div>

        ${
          !host.trusted
            ? `<div class="hu-banner warn">
                <div><strong>首次连接主机指纹待信任</strong>：<span class="mono">${escapeHtml(host.fingerprint)}</span>（请核对后才放行连接）</div>
                <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="ssh-trust-host" data-val="${host.id}">信任并连接</button>
              </div>`
            : ""
        }

        ${
          s.popoutOpen
            ? `<div class="hu-banner info">
                <div><strong>SSH 终端已弹出至独立窗口（保持会话活跃）</strong>：主工作台可继续管理 SFTP 与端口转发，点击按钮随时归位。</div>
                <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="ssh-toggle-popout">归位回主壳层</button>
              </div>`
            : ""
        }

        <div class="hu-kv-grid" style="margin-bottom:14px">
          <div><div class="hu-kv-k">当前主机与跳板</div><div class="hu-kv-v">${escapeHtml(host.label)}</div></div>
          <div><div class="hu-kv-k">端口转发</div><div class="hu-kv-v mono">${escapeHtml(host.portForward)}</div></div>
          <div><div class="hu-kv-k">本地书签（.huhu/local/ssh-bookmarks.json · 按主机隔离）</div><div class="hu-kv-v mono">${bms.map((b) => escapeHtml(b)).join(" · ")}</div></div>
        </div>

        <div class="hu-grid-2">
          <!-- Virtualized 5,000-Row SFTP File Table -->
          <section class="hu-card">
            <div class="hu-card-head">
              <h2 class="hu-card-title">SFTP 虚拟列表（共 ${files.length.toLocaleString()} 项 · 仅渲染可见 ~16 行）</h2>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="ssh-scroll-to-4200">跳至第 4,200 行</button>
            </div>
            <div class="hu-virtual-box" id="sftp-virtual-box" tabindex="0" aria-label="SFTP 5000行虚拟文件列表">
              <div style="position:relative;height:${totalH}px;width:100%">
                ${visibleFiles
                  .map((f, offset) => {
                    const realIdx = startIdx + offset;
                    const top = realIdx * rowH;
                    return `<div class="hu-virtual-row ${f.id === s.selectedSftpId ? "selected" : ""}" style="top:${top}px" data-action="ssh-select-file" data-val="${f.id}">
                      <span class="truncate mono">${f.isDir ? "📁 " : "📄 "}${escapeHtml(f.name)}</span>
                      <span class="mono muted">${f.isDir ? "DIR" : `${(f.sizeBytes / 1024).toFixed(0)} KB`}</span>
                      <span class="mono muted" style="font-size:11px">${escapeHtml(f.mtime)}</span>
                      <button class="hu-btn hu-btn-sm" style="min-height:22px;padding:0 6px" data-action="ssh-file-menu" data-val="${f.id}">操作</button>
                    </div>`;
                  })
                  .join("")}
              </div>
            </div>
          </section>

          <!-- Controllable Real-Byte Transfer (dev-ui-motion dot-progress + matrix-check!) -->
          <section class="hu-card">
            <div class="hu-card-head">
              <h2 class="hu-card-title">SFTP 字节传输与断点续传（dot-progress）</h2>
              <span class="hu-badge ${tr.stage === "done" ? "ok" : tr.stage === "interrupted" ? "danger" : "info"}">${escapeHtml(tr.stage)}</span>
            </div>
            <div class="mono" style="font-size:var(--fs-meta);margin-bottom:8px">${escapeHtml(tr.fileName)} · ${fmtMB(tr.sentBytes)} / ${fmtMB(tr.totalBytes)} (${Math.round(pct)}%)</div>
            ${renderDotProgress(pct, tr.stage)}
            <div class="muted" style="font-size:var(--fs-micro);margin:8px 0 12px">
              注：仅在真实可控字节传输场景启用 dot-progress；续传严格跳过已上传偏移（当前已跳过偏移：${fmtMB(tr.resumedOffset)}）。
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="ssh-transfer-start">开始 / 推进传输</button>
              <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="ssh-transfer-interrupt" ${tr.sentBytes === 0 || tr.stage === "done" ? "disabled" : ""}>模拟网络中断</button>
              <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="ssh-transfer-resume" ${tr.stage !== "interrupted" ? "disabled" : ""}>断点续传（跳过已传偏移）</button>
              <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="ssh-transfer-reset">重置</button>
            </div>
          </section>
        </div>
      </div></div>`;
  }

  function renderMcpView(state) {
    const mc = state.mcp;
    const src = mc.sources[0];
    const needsReauth = src.configFingerprint !== src.authorizedFingerprint;

    return `
      <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
        <div class="hu-page-head">
          <div>
            <h1 class="hu-page-title">MCP 与网关（3 子页签 · M03 / B10）</h1>
            <p class="hu-page-sub">脱敏 stderr 诊断 · 绑定来源修订与配置指纹的许可重授 · Web 密钥与工具密钥分离</p>
          </div>
          <div class="hu-segmented" role="tablist" aria-label="MCP 子页签">
            <span class="hu-segmented-plate"></span>
            <button class="hu-segmented-btn ${mc.activeTab === "policy" ? "active" : ""}" data-action="mcp-tab" data-val="policy">服务与策略</button>
            <button class="hu-segmented-btn ${mc.activeTab === "tools" ? "active" : ""}" data-action="mcp-tab" data-val="tools">工具目录</button>
            <button class="hu-segmented-btn ${mc.activeTab === "sources" ? "active" : ""}" data-action="mcp-tab" data-val="sources">外部来源</button>
          </div>
        </div>

        ${
          mc.activeTab === "policy"
            ? `<div class="hu-card">
                <div class="hu-kv-grid" style="margin-bottom:14px">
                  <div><div class="hu-kv-k">Web 登录密钥（仅浏览器会话）</div><div class="hu-kv-v mono">${escapeHtml(mc.webKeyMask)}</div></div>
                  <div><div class="hu-kv-k">MCP 工具密钥（严格分离）</div><div class="hu-kv-v mono">${escapeHtml(mc.toolKeyMask)}</div></div>
                  <div><div class="hu-kv-k">OAuth 状态</div><div class="hu-kv-v">${escapeHtml(mc.oauthState)}</div></div>
                  <div><div class="hu-kv-k">任务精确委派</div><div class="hu-kv-v">${mc.delegationExpired ? "已到期（立即拒绝调用）" : "有效中"}</div></div>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="mcp-oauth-cancel">模拟 OAuth 取消→重登</button>
                  <button class="hu-btn hu-btn-sm hu-btn-danger" data-action="mcp-toggle-delegation">${mc.delegationExpired ? "续期委派" : "模拟委派到期即刻拒权"}</button>
                </div>
              </div>`
            : mc.activeTab === "tools"
              ? `<div class="hu-card">
                  <h2 class="hu-card-title" style="margin-bottom:10px">工具目录（受控按需开放）</h2>
                  ${mc.tools
                    .map(
                      (t) => `
                    <div class="hu-row">
                      <div class="hu-row-main"><span class="mono" style="font-weight:600">${escapeHtml(t.name)}</span><span class="muted">${escapeHtml(t.scope)}</span></div>
                      <span class="hu-badge ${t.exposed ? "ok" : ""}">${t.exposed ? "已开放" : "默认关闭"}</span>
                    </div>`
                    )
                    .join("")}
                </div>`
              : `<div class="hu-card">
                  <div class="hu-card-head">
                    <h2 class="hu-card-title">${escapeHtml(src.name)}</h2>
                    <span class="hu-badge ${needsReauth ? "danger" : "ok"}">${needsReauth ? "指纹已变 · 需重新授权" : "已授权匹配"}</span>
                  </div>
                  <div class="hu-kv-grid" style="margin-bottom:12px">
                    <div><div class="hu-kv-k">来源修订号</div><div class="hu-kv-v mono">rev ${src.revision}</div></div>
                    <div><div class="hu-kv-k">当前配置指纹</div><div class="hu-kv-v mono">${escapeHtml(src.configFingerprint)}</div></div>
                    <div><div class="hu-kv-k">已授权指纹</div><div class="hu-kv-v mono">${escapeHtml(src.authorizedFingerprint)}</div></div>
                  </div>
                  <div class="hu-term-box" style="min-height:70px;margin-bottom:12px">
                    <div style="color:#93c5fd">// 脱敏截断后的子进程 stderr 诊断（敏感密钥已自动替换）：</div>
                    <div>${escapeHtml(src.stderrRedacted)}</div>
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap">
                    <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="mcp-mutate-config">模拟来源配置变更（触发指纹失效）</button>
                    ${needsReauth ? `<button class="hu-btn hu-btn-sm hu-btn-primary" data-action="mcp-reauthorize">核对新指纹并重新授权</button>` : ""}
                  </div>
                </div>`
        }
      </div></div>`;
  }

  function renderVersioningView(state) {
    const v = state.versioning;
    return `
      <div class="hu-page-scroll anim-page-in"><div class="hu-page-inner">
        <div class="hu-page-head">
          <div>
            <h1 class="hu-page-title">版本、Git 同步与备份（K02 / M08）</h1>
            <p class="hu-page-sub">绝不静默默认上传账本与 MCP · 显式预览勾选并剔除本机路径/秘密 · 受控历史还原与墓碑拦截</p>
          </div>
        </div>

        <div class="hu-grid-2">
          <!-- Explicit Git Sync Scope Preview (K02) -->
          <section class="hu-card">
            <div class="hu-card-head">
              <h2 class="hu-card-title">Git 同步范围显式勾选与预览（K02）</h2>
              <span class="hu-badge info">默认不含账本/MCP</span>
            </div>
            <div class="muted mono" style="font-size:var(--fs-micro);margin-bottom:10px">目标远端：${escapeHtml(v.remoteUrl)}</div>
            <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">
              <label style="display:flex;align-items:center;gap:8px;font-size:var(--fs-compact)">
                <input type="checkbox" checked disabled /> 知识库、待办、常规 Vault 文件（默认范围）
              </label>
              <label style="display:flex;align-items:center;gap:8px;font-size:var(--fs-compact)">
                <input type="checkbox" ${v.includeLedgerRecords ? "checked" : ""} data-action="ver-toggle" data-val="includeLedgerRecords" />
                显式纳入：账本正文记录（.huhu/ledger/*.json）
              </label>
              <label style="display:flex;align-items:center;gap:8px;font-size:var(--fs-compact)">
                <input type="checkbox" ${v.includeLedgerAttachments ? "checked" : ""} data-action="ver-toggle" data-val="includeLedgerAttachments" />
                显式纳入：账本票据附件（单独控制体积与隐私）
              </label>
              <label style="display:flex;align-items:center;gap:8px;font-size:var(--fs-compact)">
                <input type="checkbox" ${v.includeMcpPortable ? "checked" : ""} data-action="ver-toggle" data-val="includeMcpPortable" />
                显式纳入：MCP 脱敏可移植字段（自动跳过 cwd / 本机命令路径 / 密钥 / 本地授权）
              </label>
            </div>

            <div class="hu-card" style="background:var(--sidebar);padding:10px;font-size:var(--fs-meta);margin-bottom:10px">
              <strong>同步前范围预览：</strong>
              <ul style="margin:6px 0 0;padding-left:18px">
                <li>将推送：知识库与任务（14 文件）${v.includeLedgerRecords ? " + 账本正文" : ""}${v.includeLedgerAttachments ? " + 账本附件" : ""}${v.includeMcpPortable ? " + MCP 可移植声明" : ""}</li>
                <li style="color:var(--warn)">始终跳过：<code>.huhu/local/</code>、<code>.huhu/runtime/</code>、<code>.huhu/cache/</code>、<code>cwd</code>、命令路径、API 密钥与本机工具开放决定（换机须重新授权）</li>
              </ul>
            </div>
            <div style="display:flex;gap:8px">
              <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="ver-sync-preview">确认并模拟同步</button>
              <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="ver-sync-cancel">取消并复原默认范围</button>
            </div>
          </section>

          <!-- Controlled History Restore & Package Export/Import -->
          <section class="hu-card">
            <h2 class="hu-card-title" style="margin-bottom:8px">受控文件历史还原（当前：${escapeHtml(v.lastRestoredVer)}）</h2>
            ${v.history
              .map(
                (h) => `
              <div class="hu-row">
                <div class="hu-row-main"><span class="hu-badge">${escapeHtml(h.ver)}</span><span class="truncate">${escapeHtml(h.file)}</span></div>
                <button class="hu-btn hu-btn-sm ${h.tombstone ? "hu-btn-danger" : "hu-btn-secondary"}" data-action="ver-restore" data-val="${h.ver}">${h.tombstone ? "测墓碑拒还原" : "还原"}</button>
              </div>`
              )
              .join("")}

            <div style="border-top:1px solid var(--line);margin-top:12px;padding-top:12px">
              <strong style="font-size:var(--fs-compact);display:block;margin-bottom:8px">数据包导出 / 导入（排除 PlanDatabase · 遇同名不覆盖）</strong>
              ${renderDotProgress(v.pkgTransfer.progress, v.pkgTransfer.stage === "done" ? "done" : "filled")}
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
                <button class="hu-btn hu-btn-sm hu-btn-primary" data-action="ver-pkg-export">流式导出 .huhu 包</button>
                <button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="ver-pkg-import-collision">测试导入遇同名目标拒覆盖</button>
              </div>
            </div>
          </section>
        </div>
      </div></div>`;
  }

  function renderSettingsView(state) {
    return `
      <div class="hu-page-scroll wide-outer-scroll anim-page-in">
        <div class="hu-page-inner">
          <div class="hu-page-head">
            <div>
              <h1 class="hu-page-title">设置与系统健康（1920px 外缘滚动验证）</h1>
              <p class="hu-page-sub">滚动条紧贴视口最右外缘而非悬浮于页面中缝 · 主题与明暗单字段分离 · 桌面无桥接恢复页独立入口</p>
            </div>
          </div>

          <div class="hu-grid-2" style="margin-bottom:16px">
            <section class="hu-card">
              <h2 class="hu-card-title" style="margin-bottom:10px">外观设置（K07：主题与 mode 单字段分开）</h2>
              <div class="hu-field">
                <label>主题（theme）</label>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  ${["claude", "apple", "notion", "vercel"]
                    .map((t) => `<button class="hu-btn hu-btn-sm ${state.theme === t ? "hu-btn-primary" : "hu-btn-secondary"}" data-action="set-theme" data-val="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`)
                    .join("")}
                </div>
              </div>
              <div class="hu-field">
                <label>明暗偏好（mode: system | light | dark 同属单一字段）</label>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  ${[
                    ["system", "跟随系统"],
                    ["light", "亮色"],
                    ["dark", "暗色"],
                  ]
                    .map(([m, lbl]) => `<button class="hu-btn hu-btn-sm ${state.modePreference === m ? "hu-btn-primary" : "hu-btn-secondary"}" data-action="set-mode-pref" data-val="${m}">${lbl}</button>`)
                    .join("")}
                </div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="sim-system-dark">切换模拟系统暗色（当前：${state.systemDark ? "暗" : "亮"}）</button>
                <button class="hu-btn hu-btn-sm hu-btn-ghost-border" data-action="toggle-theme-save-fail">${state.faults.themeSaveFail ? "关闭主题保存失败模拟" : "模拟主题保存失败回滚"}</button>
              </div>
            </section>

            <section class="hu-card">
              <h2 class="hu-card-title" style="margin-bottom:10px">引擎健康与独立桌面恢复演练（K08）</h2>
              <div class="hu-kv-grid" style="margin-bottom:12px">
                <div><div class="hu-kv-k">宿主类型</div><div class="hu-kv-v">${state.host === "desktop" ? "Electron Desktop (window.huhuHost)" : "独立 Web 浏览器"}</div></div>
                <div><div class="hu-kv-k">引擎运行状态</div><div class="hu-kv-v">${escapeHtml(state.engineState)}</div></div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${
                  state.host === "desktop"
                    ? `<button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="engine-toggle-crash">${state.engineState === "ready" ? "模拟引擎停止（依赖宿主重启）" : "重启引擎（宿主回调）"}</button>
                       <button class="hu-btn hu-btn-sm hu-btn-danger" data-action="trigger-recovery">模拟渲染崩溃 / 无桥接恢复页（独立出口）</button>`
                    : `<button class="hu-btn hu-btn-sm hu-btn-secondary" data-action="toggle-fault" data-val="offline">模拟 Web 断连（重连 / 重登）</button>`
                }
              </div>
            </section>
          </div>

          <!-- Extra tall diagnostics card so 1920px outer-edge scrollbar is always testable -->
          <section class="hu-card">
            <h2 class="hu-card-title" style="margin-bottom:10px">宽屏外缘滚动与运行诊断清单</h2>
            ${Array.from({ length: 12 })
              .map(
                (_, i) => `<div class="hu-row"><span class="mono muted">check-${String(i + 1).padStart(2, "0")}</span><span>设计系统 v2、CSS 分层校验与单写者锁运行检查项 #${i + 1}</span><span class="hu-badge ok">就绪</span></div>`
              )
              .join("")}
          </section>
        </div>
      </div>`;
  }

  window.HUHU_VIEWS_OPS = {
    renderMailView,
    renderHomecliView,
    renderSshView,
    renderMcpView,
    renderVersioningView,
    renderSettingsView,
  };
})();
