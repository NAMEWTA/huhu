# 独立差异审查任务（A09 第 1 轮）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gs`（`codex-review-2`，只读审查角色）
- task — `task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report01.md`
- 被审工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（分支 `feat/a09-mcp-stderr-policy-reauth`）
- 审查范围 — `045345f799c83da3c02671b7eaccbef58eac4e27..e14f68ad07223437eb5193d09838806d1084cc1b`
- 业务票据 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\09-mcp-redacted-stderr-policy-and-reauth.md`
- 实施回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report10.md`

## 严格只读约束

- **严禁修改任何工作树的源码、测试或文档**，严禁执行提交、合并或派发子 Agent。
- 仅在只读模式下核对 `git -C D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1 diff 045345f799c83da3c02671b7eaccbef58eac4e27..e14f68ad07223437eb5193d09838806d1084cc1b`、相关源码上下文、规格/蓝图/原型引用与测试覆盖。不需要运行全量测试或构建。

## 审查清单（逐项查代码证据，不轻信回执自述）

1. **红线与边界**：
   - 是否严格限定在 A09 写入范围（`plugins/mcp/**`、对应 E2E spec、`packages/workbench/src/contributions.ts`、`packages/workbench-app/src/workbench.tsx` 及其测试）？`workbench.tsx` 的修改是否仅限 `SshHostGrants` 扩展点注册和 `createMcpContributions(r)`，未误改 A07/A08 区域？
   - 是否未放宽默认 MCP 开放权限？未留下零兼容死代码/旧入口/硬编码 `"0.0.1"`？
2. **stdio 脱敏 stderr 与 Windows 进程树清理**：
   - `GroupStdioTransport` 与 `diagnostics.ts` 是否严格按字节上限截断、清除控制字符、覆盖 `Authorization` / `Bearer` / `Basic` / `Token` / `API Key` / 命令行凭据参数与 env 值，且避免跨 chunk 拆分导致的凭据泄漏或 UTF-8 截断乱码？UI、连接检查和一键复制是否绝不拿到未脱敏文本？
   - 直接配置/导入/存储读取是否真的拦截可识别明文命令行凭据，且不会误杀合法非敏感参数？
   - Windows `taskkill.exe /PID … /T /F` 清理是否严格校验当前传输所属存活正 PID、避免 PID 复用误杀无关进程，且 POSIX 进程组信号逻辑无退化？
3. **按源网络策略与逐跳重定向校验**：
   - `network.ts` / `oauth-network.ts` / `transport.ts`：主动配置的本机回环 / 私网字面地址是否在配置源内放行；域名 DNS 解析是否逐地址检查并以校验后地址实际连接（防 DNS rebinding / 混合内外网解析 / IPv4-mapped IPv6 / 链路本地 / 跨区跳转）？
   - 重定向是否限制同源 GET/HEAD、跳数上限、每跳重验、禁止重放 POST/body，并防止 SSRF 回连当前 Engine MCP 入口？跨域 OAuth 端点是否强制公网 HTTPS？
4. **配置指纹重授、撤权/在途委派中断与 OAuth 重登**：
   - `store.ts` / `runtime.ts` / `routing.ts`：本机许可是否严格绑定 `(sourceRevision, configFingerprint)` 及宿主/库实例？配置改后改回是否仍强制重授（连接代次递增）？仅改显示名/启停时的处理是否严密、无绕过授权检查的漏洞？
   - 撤权/委派到期/会话中断时，在途与新调用是否立即拒绝？计时器/监听是否全部释放无泄漏？已送达上游未知结果是否遵守 K06（不自动换键重发）？
   - `oauth.ts`：取消后能否干净重登？预注册客户端 ID、可选固定回调端口、异机回环回调 URL 粘贴兑换是否经过完整归属/地址/state/时效/PKCE 单次校验且绝不主动请求粘贴 URL？
5. **A22 可移植同步白名单契约**：
   - `exportPortableMcpSources`（`@huhu/plugin-mcp/engine`）是否严格只输出 `{ format: 1, sources: [{ namespace, transport }] }`，逐项白名单新建对象，绝不泄漏 `cwd`、命令/路径、参数、URL、请求头、自由文本、env、认证/令牌、本机标识、启停、许可或工具开放决定？
6. **三页签 UI、虚拟化、事件联动与 `grantPanels` 扩展点**：
   - `McpSection.tsx` / `McpSourcesPanel.tsx` / `ToolPolicyCatalog.tsx`：三页签（服务与策略 / 工具目录 / 外部来源）中文统一、键盘导航与焦点管理、Web 密钥与工具密钥分离、150+ 工具目录虚拟化、跨页保留筛选、`useEngineEvents` 联动刷新与自动关闭过时许可确认框。
   - `GatewayGrantPanelContribution`（`contributions.ts` + `workbench.tsx`）在插件停用/启用、注销、替换时行为是否正确，SSH 停用时仍能查看并撤销既有主机授权？
7. **测试质量与 E2E 变更**：
   - 核对新增/修改单测与 6 个 E2E spec 改动是否真实覆盖上述全部验收点，是否存在放宽断言或假绿。

## 裁决与输出格式

- 在 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report01.md` 原子写入结构化审查报告。
- 顶部明确给出结论：`APPROVE` 或 `REQUEST_CHANGES`。
- 区分 `Blocker` / `Major` / `Minor`（带精确文件路径、行号与复现/触发推理），并逐项列明已证实通过的核对项。
- 末尾保留空的 `## Lead 验收` 标题。
