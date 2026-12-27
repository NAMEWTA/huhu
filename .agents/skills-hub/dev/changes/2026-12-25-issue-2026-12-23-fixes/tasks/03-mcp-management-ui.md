# 03 SSH 授权与外部来源管理

直接依赖为 [C2.03](../../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/03-progressive-discovery-mcp-and-external-mcp-rename.md)。界面对应[走查记录](../prototype-review.md)中的 S3，确认后再实现可见变化。

C2.03 给出新插件目录与管理契约，权限与来源控件交 C2.05 装配。撤销后重新授权须再次验权，不恢复旧的运行会话。

扩展已有定向入口 `pnpm exec vitest run packages/workbench/test/ssh-host-grants-readback.test.tsx`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

[S3](../spec.md) · [界面](../../2026-12-27-dual-surface-agent-gateway-and-cli-skills/prototype/index.html#grants) · [原截图](../source/image-16.png)

原 `plugins/mcp` 是现状定位。

先取得 C2.03 新目录和管理契约。核心权限区修改 `packages/workbench/src/gateway/{SshHostGrants.tsx,ssh-host-grants.css}`，外部来源区修改切换后的 `plugins/external-mcp/src/ui/McpSourcesPanel.tsx` 与模块样式。只拥有两组控件，壳层、CLI 和发现设置由 C2.05 接入。

- [ ] 授予、撤销、恢复管理权，保存主机选择，按主体回读实际权限。无授权显示紧凑空态。开关与授权不互相代替。
- [ ] 来源列表能新增、导入 JSON、脱敏导出和查看详情。连接、OAuth、本机执行许可及发布独立，停用后外部条目不可见，内置网关仍运行。
- [ ] 验证窄屏、长地址提示、键盘回焦、减少动效及错误重试。复用 `plugins/mcp/test/mcp-sources-panel.test.ts` 的测试场景，文件随目录改名。
