# 能力网关与 MCP

适用：改 CLI/MCP 入口、工具开放、外部 MCP 来源或受控 Task 的工具授权。2026-11-29 按 main `b423453d` 核对。

## 两个方向分开

| 方向 | 负责什么 | 代码入口 |
| --- | --- | --- |
| 客户端 → Huhu（#14 U5） | 稳定的本机 Streamable HTTP 端点 `/mcp`（`MCP_HTTP_PATH`），持久入站授权；未启用时返回 404。普通 CLI 继续通过 Engine discovery 调用，不经 MCP。 | `packages/contracts/src/capability.ts`、`packages/kernel/src/server/http-app.ts`、`apps/cli/src/main.ts` |
| Huhu → 外部服务（#12） | MCP 来源在 Engine 内连接外部 stdio、Streamable HTTP 与 SSE 上游，按稳定 sourceId/namespace 和配置代次路由工具、资源、提示；外部结果保留原生 MCP 形状。 | `packages/kernel/src/mcp-sources/`、`packages/contracts/src/mcp-routing.ts`、界面 `packages/workbench/src/gateway/McpSourcesPanel.tsx` |

`plugins/mcp` 没有被 Git 跟踪的文件；来源管理在 kernel，不要往 `plugins/mcp` 里加代码。

## 授权规则

- **调用前要开放**：CLI 与 MCP 只能调用在网关「Tools」中开放的能力，否则 Dispatcher 返回 `CAPABILITY_NOT_EXPOSED`（`packages/kernel/src/dispatcher.ts`）。新装 Vault 中连 `vault.info` 也未开放，README 第 3 步因此要求先开放。`scripts/smoke-cli.sh` 现已在临时 Vault 的 `.huhu/gateway/tool-access.json` 显式开放 `vault.info` 后再调用（已修复 0.0.3-rc.1 标签运行的冒烟失败；下次正式标签发布时随 CI 实测复核）。
- **撤权在到达上游前生效**：恢复会话的新外部 `tools/call` 在发送前被拒，建立新会话并重新授权后才可调用。目录和每次调用都复核当前授权。
- **受控 Task 精确委派**（`0cc2f054`）：Task 可保存显式 MCP 授权（内置能力，或固定到 sourceId、配置修订和上游身份的外部工具）。派遣时签发只限本机回环、绑定 Task/Run/attempt 和存活 helper 的 bearer；撤权、修订变化、终止或过期时吊销。
- **删除来源先预览影响**；缺失的 stdio 程序有独立诊断（`121e0f72`）。

## 验证覆盖

Linux 桌面上本地夹具的三种上游、OAuth 轮换与撤权有自动化回归。真实第三方 MCP 服务、外部 OAuth 提供方和异机 CI 客户端未验证。
