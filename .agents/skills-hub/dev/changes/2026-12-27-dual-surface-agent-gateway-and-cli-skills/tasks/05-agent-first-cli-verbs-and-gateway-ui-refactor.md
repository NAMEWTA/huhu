# 05 Agent-First CLI 高频动词与 AI 网关 UI 重构

规格：[spec.md](../spec.md#场景-5agent-first-huhu-cli-高频动词与诚实错误诊断) · [spec.md](../spec.md#ui适用时)
共享上下文：[plan.md](../plan.md) · **UI 实施前提**：开始重构「AI 网关」与「外部 MCP」页面前，须先执行 `zh-modern-web-guidance` 并通过 `dev-prototype` 取得用户确认原型。
交付：将 `apps/cli` 升级为高频任务动词工具箱（含一屏 `--help` 契约单测与诚实连接错误诊断）；将工作台「能力网关 + 旧 MCP 管理」重构为清晰分离的「AI 网关（核心页）」与「外部 MCP（插件页）」；同步更新 `scripts/smoke-cli.sh`、`docs/mcp.md` 与 `mcp-gateway.md`。
直接依赖：[02](02-agent-surface-package-and-core-tools.md) 的 `@huhu/agent-surface`、[03](03-progressive-discovery-mcp-and-external-mcp-rename.md) 的渐进 MCP 与 `plugins/external-mcp`、[04](04-orca-style-cli-skills-and-remove-vault-skill-sync.md) 的 `huhu skills` 以及经确认的 UI 原型。
边界：写入 `apps/cli/src/{main,connect}.ts`、`apps/cli/src/commands/{agent,local,call}/*`、`packages/workbench/src/gateway/*`、`plugins/external-mcp/src/ui/*`、`scripts/smoke-cli.sh`、`docs/mcp.md`、`.agents/skills-hub/dev/notes/context/mcp-gateway.md`。
当前代码指针：
- 已有：`apps/cli/src/main.ts`、`apps/cli/src/connect.ts`、`packages/workbench/src/gateway/{GatewayModule,CliSection}.tsx`、`plugins/external-mcp/src/ui/*`、`scripts/smoke-cli.sh`（观察于 `ea1aabcba`，2026-12-27）
- 拟新增：`apps/cli/src/commands/agent/{notes,memory,tasks,automations,sessions}.ts`、`apps/cli/test/cli-help-contract.test.ts`、`apps/cli/test/connect-diagnostics.test.ts`

## 实施要点
- `apps/cli` 动词升级：
  - 高频动词直连右轨 `AgentToolRegistry`：`vault info`、`notes search/read/write`（支持 `--stdin`/`--file`/`--mode`/`--intent-key`）、`memory search/grep/context/add/forget`（C3 落地后接新引擎）、`tasks list/upsert/respond/dispatch`（C4 落地后接新引擎）、`automations list/run`、`sessions list/output`；
  - 本机确定性编排留在 `commands/local/`：`ssh upload/download/cancel-upload`、`engine start/stop/status`、`host`、`access`；
  - 保留 `huhu call <capability>` 并在 `--help` 中降级标注为开发者高级逃生舱；
  - `connect.ts` 精确区分 `EPERM`/`EACCES`（沙箱网络限制提示，绝不误导重启 Engine）与 `ECONNREFUSED`（明确给出 `huhu engine start --vault ...`）。
- 工作台 UI 重构（严格遵守 `design-system.md`、`@layer` 与确认原型）：
  - 核心「AI 网关」页收敛：本机 `/mcp` 开关与端口、4 个一键场景预设卡（只读/助理/开发/高级自定义折叠抽屉）、渐进发现模式开关（`auto/direct/progressive` 与阈值）、CLI 安装与 `huhu skills list/get` 快速复制引导、Token/审计与测试台；
  - `plugins/external-mcp` 页面仅管外部上游增删导入、OAuth、本机许可与发布目录。
- 同步更新 `scripts/smoke-cli.sh`、`tests/e2e/workflows/linux-server-package.spec.ts` 与 `docs/mcp.md`，切换至 `agent-access.json` 与 `huhu skills list`。

## 验收
- [ ] `apps/cli/test/cli-help-contract.test.ts` 验证全部高频顶层命令在 `huhu --help` 一屏清晰呈现；`connect-diagnostics.test.ts` 验证 `EPERM` 与 `ECONNREFUSED` 输出严格区分。
- [ ] CLI 高频命令与 MCP 同名工具对相同输入的返回结构与幂等行为一致。
- [ ] 核心「AI 网关」页可在未启用 `plugins/external-mcp` 时完整完成 `/mcp` 开关、预设切换、渐进发现配置与客户端配置复制；通过 `check-ui-authors` 与四主题×三密度视觉检查。
- [ ] `scripts/smoke-cli.sh` 按新 `agent-access.json` 与 `huhu skills list` 完整跑通。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run apps/cli/test/cli-help-contract.test.ts`、`apps/cli/test/connect-diagnostics.test.ts`、`apps/cli/test/cli.test.ts`、`packages/workbench/test/gateway-module.test.tsx`。
