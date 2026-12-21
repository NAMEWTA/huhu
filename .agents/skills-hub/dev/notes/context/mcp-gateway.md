# 能力网关与 MCP

MCP 来源管理插件随新资料库默认激活。显式停用优先，恢复默认后重新激活。启用管理插件不主动开启 HTTP 监听、信任来源、公开工具或签发访问权限。

修改公开 Host、CLI/MCP 入口、外部 MCP 来源和受控 Task 工具授权时使用本页。

## 页面与协议

v0.0.19 起，[MCP 管理](../../../../../plugins/mcp/src/ui/index.tsx)由插件提供页面，集中设置端口、开放选择和来源。底栏按插件是否实际运行进入管理页或插件中心。能力网关保留 CLI、服务端和桌面宿主，调用记录与开发者测试台在服务端。内置工具开放规则仍由内核执行。

新增可导航模块时同步核对[公开地址映射](../../../../../packages/contracts/src/public-host.ts)。浏览器刷新和历史导航要能回到 `/mcp-management`，协议客户端继续访问 `/mcp`。[路由测试](../../../../../packages/contracts/test/public-host.test.ts)与[工作台往返](../../../../../tests/e2e/workflows/u02-shell.spec.ts)分别覆盖编解码和实际页面。

## 两个方向分开

| 方向 | 负责什么 | 代码入口 |
| --- | --- | --- |
| 客户端 → Huhu（#14 U5） | 私有 Engine 保留回环工具入口。公开 Host 可在同一监听端口提供独立 Web 与 Streamable HTTP `/mcp`。普通 CLI 通过私有发现入口调用 Engine。 | `packages/contracts/src/capability.ts`、`packages/kernel/src/server/http-app.ts`、`apps/cli/src/main.ts` |
| Huhu → 外部服务（#12） | MCP 来源在 Engine 内连接外部 stdio、Streamable HTTP 与 SSE 上游，按稳定 sourceId/namespace 和配置代次路由工具、资源、提示；外部结果保留原生 MCP 形状。 | `plugins/mcp/src/engine/`、`packages/contracts/src/mcp-routing.ts`、界面 `plugins/mcp/src/ui/McpSourcesPanel.tsx` |

`plugins/mcp` 没有被 Git 跟踪的文件；来源管理在 kernel，不要往 `plugins/mcp` 里加代码。

网页访问密钥用于建立浏览器会话，工具密钥用于公开 MCP。停止公开监听时，Engine 关闭该监听器的会话登记和流，私有 MCP 可继续使用。按密钥撤销后，新调用须重新满足授权。[公开 Host](../../../../../apps/engine/src/public-host.ts) · [浏览器会话](../../../../../packages/kernel/src/server/web-sessions.ts) · [MCP 登记](../../../../../packages/kernel/src/server/mcp-registries.ts)

## 授权规则

- **调用前要开放**：CLI 与 MCP 只能调用在「MCP 管理 → Tools」中开放的能力，否则 Dispatcher 返回 `CAPABILITY_NOT_EXPOSED`（`packages/kernel/src/dispatcher.ts`）。新装 Vault 中连 `vault.info` 也未开放，README 的 CLI 示例因此要求先开放。`scripts/smoke-cli.sh` 现已在临时 Vault 的 `.huhu/gateway/tool-access.json` 显式开放 `vault.info` 后再调用（已修复 0.0.3-rc.1 标签运行的冒烟失败；下次正式标签发布时随 CI 实测复核）。
- **撤权在到达上游前生效**：恢复会话的新外部 `tools/call` 在发送前被拒，建立新会话并重新授权后才可调用。目录和每次调用都复核当前授权。
- **受控 Task 精确委派**（`0cc2f054`）：Task 可保存显式 MCP 授权（内置能力，或固定到 sourceId、配置修订和上游身份的外部工具）。派遣时签发只限本机回环、绑定 Task/Run/attempt 和存活 helper 的 bearer；撤权、修订变化、终止或过期时吊销。
- **删除来源先预览影响**；缺失的 stdio 程序有独立诊断（`121e0f72`）。

## 主机与授权核对

- [网关](../../../../../packages/workbench/src/gateway/GatewayModule.tsx) 的「服务端 → 开发者测试台」、[主机访问](../../../../../packages/workbench/src/settings/HostAccessPage.tsx) 的「高级选项」和[关于页](../../../../../packages/workbench/src/settings/AboutPage.tsx)的完整第三方声明共用 `Disclosure`。展开测试台仍按现有权限调用工具。高级域名已有值时展开，校验失败时定位到出错字段。
- 主机访问密钥列表按需打开「核对密钥指纹」窗口。窗口显示并允许复制接口给出的公开标识 `key.id`。接口没有单独的密码学指纹字段，访问密钥明文只在创建时提供。
- [SSH 主机授权](../../../../../packages/workbench/src/gateway/SshHostGrants.tsx) 在授权行列出主体、状态和失效时间。「各主体的实际权限」表直列可使用的主机、配置管理权限及拒绝原因。无截止日显示「长期」。有截止日时，[sshManagementGrantActive](../../../../../packages/contracts/src/capability.ts) 允许使用至 `expiresOn` 所在 UTC 日结束。界面将次日 00:00 UTC 换算为资料库时区的年月日和时分，保留提交的原日期。到 UTC 午夜或页面可见性变化时重新判断，时区不可用时明确提示。

## 历史验证覆盖

Linux 桌面上本地夹具的三种上游、OAuth 轮换与撤权有自动化回归。真实第三方 MCP 服务、外部 OAuth 提供方和异机 CI 客户端未验证。
