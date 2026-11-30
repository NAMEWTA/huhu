# U08 扩展卡片与网关能力目录

扩展卡片按共享卡片排版，能力目录改成可多选筛选、逐行开关、勾选批量的表。

- **规格范围**　规格 §8，审计 X1、G1。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　U01。#18 M3 与 #20 08 的网关分组保存合同（只改界面时不阻塞）。
- **实施范围**　`packages/workbench/src/plugins/DiscoverPanel.tsx`、`packages/workbench/src/gateway/` 的目录与授权组件；删除逐段说明式的旧布局。

当前实现与参考：[DiscoverPanel](../../../../../packages/workbench/src/plugins/DiscoverPanel.tsx#L80) · [ToolPolicyCatalog](../../../../../packages/workbench/src/gateway/ToolPolicyCatalog.tsx#L162) · [SshHostGrants](../../../../../packages/workbench/src/gateway/SshHostGrants.tsx) · [MCPHub ServerToolConfig](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/ServerToolConfig.tsx)。

## 验收

- [ ] 从空目录、一个外部来源、多个来源三种状态，按来源与状态多选筛选，逐行开关立即生效且失败回滚；勾选后批量开放/关闭，CLI 与 MCP 复读目录结果一致。
- [ ] 批量策略执行前展示影响预览；SSH 主机授权与目录不再混排。
- [ ] 扩展卡片内容不贴边，权限与分类标签可区分。

## 验证入口

定向单测；网关 E2E 由 Lead 运行。不做兼容：被替换的旧实现、样式与测试在同一提交删除。

[本票验收报告](../evidences/U08-extensions-gateway.md)
