# task10.md A09 MCP 脱敏 stderr、按源网络策略、配置指纹重授与三页签精修

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gn`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gn`，`codex-impl-1`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task10.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task10.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report10.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\09-mcp-redacted-stderr-policy-and-reauth.md`（验收报告由 Lead 维护）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（分支 `feat/a09-mcp-stderr-policy-reauth`，直接父分支 `feat/workbench-delivery-integration`，已合入 A03 `<KeyValueGrid>` 与 `<ConfirmDialog>`）
- 接续依据 — 新票 A09（A07 已合入整合分支，`wt-slot-1` 回收复用至新分支）。

## 目标与输入

按 A09 原票（`09-mcp-redacted-stderr-policy-and-reauth.md`）、`spec.md`、`plugin-experience-blueprint.md`（B10 与第二节第 10 条 M03/N03）与离线原型 `32a9bf4d`（`views-ops.js` `renderMcpView`、`app.js` `mcp-*`）完整交付：

1. **前置现代 Web 规范核查**：涉及页签无障碍、虚拟滚动列表、确认框与复制交互前，先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 `search` 与 `retrieve`。
2. **B10 安全与诊断核心（引擎层 `plugins/mcp/src/engine/**`）**：
   - **限量脱敏 `stderr` 与结构化退出原因**（`stdio.ts` 等）：子进程异常退出或错误时捕获结构化退出原因（exit code / signal / error）与严格字节上限的脱敏 `stderr` 片段；经集中脱敏器替换 `Authorization`、Bearer、Token、API Key、Basic 凭据及命令行秘密参数（如 `--token`/`--api-key`/`--password`/`key=...`），UI 展示与一键复制仅获得脱敏截断片段，原密钥零泄漏。
   - **Windows 进程退出受控清理**：验证 Windows 退出/终止仅回收所属子进程树（绝不误杀无关进程），补单测验证。
   - **按来源与传输类型的网络策略与重定向逐跳校验**（`transport.ts` / `oauth-network.ts`）：按来源配置与传输类型实施回环/私网/远端边界校验及重定向逐跳校验，**保留用户主动配置的本机回环 MCP 正常放行**，拦截恶意重定向跨向未授权内网/私网/远端或非预期协议。
   - **配置指纹绑定与即时重授**（`runtime.ts` / `store.ts` / `index.ts`）：许可预览与授权严格绑定 `(sourceRevision, configFingerprint)`；来源配置一旦变化导致 `configFingerprint` 改变，旧许可立即失效并强制重新授权；委派到期或撤权时在途与新调用立即拒绝。
   - **OAuth 取消重登与预注册 Client**（`oauth.ts`）：支持取消进行中的 OAuth 授权并干净重登，支持预注册 Client 配置。
   - **供 A22（Versioning）消费的严格脱敏可移植导出接口**（`import.ts` 等）：在 `import.ts:301-328` 基础上提供稳定的脱敏可移植导出函数，**显式剔除** `cwd`、绝对命令路径、含秘密参数、本机授权、密钥、令牌与工具开放决定，仅保留纯可移植声明字段；补严格单测证明绝无非可移植/敏感字段泄漏。
   - **修正硬编码 `"0.0.1"` 版本**：从实际包版本/运行时信息读取，不硬编码 `"0.0.1"`。
3. **三子页签 UI 精修与解耦 `SshHostGrants`**：
   - 将 `McpSection.tsx` 拆分为清晰的 3 子页签（**服务与策略 / 工具目录 / 外部来源**），统一中文导航与文案，接入 `@huhu/ui` 的 `<KeyValueGrid>` 与 `<ConfirmDialog>`，工具目录支持 150+ 工具虚拟化渲染（保持搜索/筛选/键盘可达）。
   - 接入 `useEngineEvents` 实时联动状态变化；将 **Web 密钥**与**工具密钥**分离展示，避免混淆。
   - **解耦对 `@huhu/workbench` `SshHostGrants` 的硬编码**：在 `packages/workbench/src/contributions.ts`（及 `packages/workbench/src/index.ts`）增加轻量的插件授权面板扩展点（如 `GatewayGrantPanelContribution` / `grantPanels`），在 `packages/workbench-app/src/workbench.tsx`（或 `plugins/ssh`）把 `SshHostGrants` 通过扩展点注册，令 `McpSection.tsx` 通过 `ContributionRegistry` 渲染所有已注册授权面板而不再直接硬编码导入 `SshHostGrants`（保留 `SshHostGrants` 原有全部功能与单测）。
4. **单测与 E2E spec**：
   - 补齐 `plugins/mcp/test/**` 定向单测（脱敏 stderr 含模拟密钥零泄漏、Windows 子进程树清理、本机回环放行 vs 恶意跨网重定向拦截、`configFingerprint` 变化失效旧许可、OAuth 取消重登与预注册 Client、委派到期/撤权即时拒调、可移植导出严格不含 `cwd`/命令路径/参数秘密/密钥/本机授权、3 子页签 + 150+ 虚拟化工具目录 + `useEngineEvents` + 扩展点渲染）；
   - 编写/扩展对应 Playwright E2E spec（如 `tests/e2e/workflows/mcp-sources.spec.ts` 或扩展既有 MCP spec；仅编写不运行，回执中列名交 Lead 串行执行）。

## 读写范围与产物

- 可写范围 — `wt-slot-1` 内的 `plugins/mcp/**`、`tests/e2e/workflows/` 对应 MCP E2E spec，以及为解耦 `SshHostGrants` 所需的最小扩展点声明与注册文件（`packages/workbench/src/contributions.ts`、`packages/workbench/src/index.ts`、`packages/workbench-app/src/workbench.tsx`、`packages/workbench-app/test/settings-pages.test.ts` 或相关扩展点测试）。**严禁修改 `plugins/ledger/**`、锁文件或 `.agents/skills-hub/dev/changes/**`**。
- 禁止改动 —
  - 严禁放宽默认 MCP 开放权限；
  - 严禁运行 `pnpm build`/`typecheck`/`lint`/`knip`/`e2e` 或多文件全量 `vitest`、严禁派发子 Agent。
- 预期产物 — 在 `feat/a09-mcp-stderr-policy-reauth` 分支形成干净提交（`git status --short` 为空），原子发布 `t1gn/report10.md`（留空 `## Lead 验收`），列出需由 Lead 执行的 E2E spec 与用例名。

## 验收与验证

- 所有定向单测经互斥锁逐文件串行执行（`TEMP`/`TMP` 指向 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES='D:\Document\code\huhu\temp'`）：
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <单个测试文件>`
- 对本次改动的 TS/TSX 文件跑定向 Oxlint；如改动 CSS 类名，同时跑 `check-css-classes.mjs` 与 `check-css-duplicates.mjs`。
