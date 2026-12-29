# 05 Agent-First CLI 高频动词与 AI 网关 UI 重构

直接依赖为 [C2.03](../../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/03-progressive-discovery-mcp-and-external-mcp-rename.md)、[C2.04](../../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/04-orca-style-cli-skills-and-remove-vault-skill-sync.md)、[C0.03](../../2026-12-25-issue-2026-12-23-fixes/tasks/03-mcp-management-ui.md)、[C1.05](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md)、[C1.06](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/06-shared-topic-and-progress.md)。界面对应[走查记录](../prototype-review.md)中的 C2，确认后再实现可见变化。

合入 C0.03 的权限和来源控件，接 C1.05 会话服务。main.ts 与 commands/call.ts 中的高级调用须维持原主体边界，不能靠输入左轨名绕过授权。

扩展已有定向入口 `pnpm exec vitest run apps/cli/test/cli.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-5agent-first-huhu-cli-高频动词与诚实错误诊断) · [spec.md](../spec.md#ui适用时)
共享上下文：[plan.md](../plan.md) · **UI 实施前提**：开始重构「AI 网关」与「外部 MCP」页面前，须先执行 `zh-modern-web-guidance` 并通过 `dev-prototype` 取得用户确认原型。
交付：将 `apps/cli` 升级为高频任务动词工具箱（含一屏 `--help` 契约单测与诚实连接错误诊断）；将工作台「能力网关 + 旧 MCP 管理」重构为清晰分离的「AI 网关（核心页）」与「外部 MCP（插件页）」；同步更新 `scripts/smoke-cli.sh`、`docs/mcp.md` 与 `mcp-gateway.md`。
边界：写入 `apps/cli/src/{main,connect}.ts`、`apps/cli/src/commands/{agent,local,call}/*`、`packages/workbench/src/gateway/*`、`plugins/external-mcp/src/ui/*`、`scripts/smoke-cli.sh`、`docs/mcp.md`、`.agents/skills-hub/dev/notes/context/mcp-gateway.md`。
当前代码指针：
- 已有：`apps/cli/src/main.ts`、`apps/cli/src/connect.ts`、`packages/workbench/src/gateway/{GatewayModule,CliSection}.tsx`、`plugins/mcp/src/ui/*`、`scripts/smoke-cli.sh`（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`apps/cli/src/commands/agent/{notes,automations,sessions}.ts`、`apps/cli/test/cli-help-contract.test.ts`、`apps/cli/test/connect-diagnostics.test.ts`

## 实施要点
- `apps/cli` 动词升级：
  - 高频动词直连右轨 `AgentToolRegistry`：`vault info`、`notes search/read/write`（支持 `--stdin`/`--file`/`--mode`/`--intent-key`）、`memory search/grep/context/add/forget`（C3 落地后接新引擎）、`tasks list/upsert/respond/dispatch`（C4 落地后接新引擎）、`automations list/run`、`sessions list/output`；
  - 本机确定性编排留在 `commands/local/`：`ssh upload/download/cancel-upload`、`engine start/stop/status`、`host`、`access`；
  - 保留 `huhu call <capability>` 仅供已有本机管理身份使用，普通 Agent 禁止直调左轨；
  - `connect.ts` 精确区分 `EPERM`/`EACCES`（沙箱网络限制提示，绝不误导重启 Engine）与 `ECONNREFUSED`（明确给出 `huhu engine start --vault ...`）。
- 工作台 UI 重构（严格遵守 `design-system.md`、`@layer` 与确认原型）：
  - 核心「AI 网关」页收敛：本机 `/mcp` 开关与端口、4 张配置卡（只读/助理/开发/高级自定义折叠抽屉）、渐进发现模式开关（`auto/direct/progressive` 与阈值）、CLI 安装与 `huhu skills list/get` 快速复制引导、Token/审计与测试台；
  - `plugins/external-mcp` 页面仅管外部上游增删导入、OAuth、本机许可与发布目录。
- 同步更新 `scripts/smoke-cli.sh`、`tests/e2e/workflows/linux-server-package.spec.ts` 与 `docs/mcp.md`，切换至 `agent-access.json` 与 `huhu skills list`。

## 验收
- [ ] `apps/cli/test/cli-help-contract.test.ts` 验证全部高频顶层命令在 `huhu --help` 一屏清晰呈现；`connect-diagnostics.test.ts` 验证 `EPERM` 与 `ECONNREFUSED` 输出严格区分。
- [ ] CLI 高频命令与 MCP 同名工具对相同输入的返回结构与幂等行为一致。
- [ ] 核心「AI 网关」页可在未启用 `plugins/external-mcp` 时完整完成 `/mcp` 开关、预设切换、渐进发现配置与客户端配置复制；通过 `check-ui-authors` 与本次变更涉及的主题、密度和宽窄布局检查。
- [ ] `scripts/smoke-cli.sh` 按新 `agent-access.json` 与 `huhu skills list` 完整跑通。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run apps/cli/test/cli-help-contract.test.ts`、`apps/cli/test/connect-diagnostics.test.ts`、`apps/cli/test/cli.test.ts`、`packages/workbench/test/gateway-module.test.tsx`。

## 进度读取

在 `packages/agent-surface/src/tools/sessions.ts` 与 `apps/cli/src/commands/agent/sessions.ts` 接入 [C1.06](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/06-shared-topic-and-progress.md) 的授权投影。保持 `sessions list/output` 能力，增加 `sessions progress --topic`，复用 `sessions_list`。使用同一主体、参数校验、可见性与输出预算，禁止客户端读共享目录。按[协作进度查询](../spec.md#协作进度查询)逐项正反验证。扩展 `apps/cli/test/cli.test.ts` 和拟增 `packages/agent-surface/test/sessions.test.ts`，验证分页期间撤权、预设数不变、私有路径和隐藏数量无泄露。
