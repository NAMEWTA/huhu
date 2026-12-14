# U08 扩展卡片与网关能力目录

扩展卡片按共享卡片排版，能力目录改成可多选筛选、逐行开关、勾选批量的表。

- **规格范围**　规格 §8，审计 X1、G1。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　U01 的数据表与卡片。目录可用合同夹具先行；真实组保存等 [#18 M3](../../feature_2026-11-29-issue-18-knowledge-memory/tasks/M03-authorization.md)，SSH 专用面板由 [#20 08](../../feature_2026-11-30-issue-20-ssh-workbench/tasks/08-management-grants.md) 交付后挂载。
- **实施范围**　`packages/workbench/src/plugins/DiscoverPanel.tsx`、`packages/workbench/src/gateway/` 的目录、工具栏和授权面板插槽。SshHostGrants 及 SSH 专用权限由 #20 08 唯一维护。

当前实现与参考：[DiscoverPanel](../../../../../../../../packages/workbench/src/plugins/DiscoverPanel.tsx#L80) · [ToolPolicyCatalog](../../../../../../../../packages/workbench/src/gateway/ToolPolicyCatalog.tsx#L162) · [SshHostGrants](../../../../../../../../packages/workbench/src/gateway/SshHostGrants.tsx) · [MCPHub ServerToolConfig](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/ServerToolConfig.tsx)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#工作台界面)

## 验收

- [x] 从空目录、一个外部来源、多个来源三种状态，按来源与状态多选筛选，逐行开关立即生效且失败回滚；勾选后批量开放/关闭，CLI 与 MCP 复读目录结果一致。
- [x] 批量策略执行前展示影响预览；SSH 主机授权与目录不再混排。
- [x] 扩展卡片内容不贴边，权限与分类标签可区分。

## 验证入口

实施者逐文件运行受影响的定向单测，现有入口为[策略比较与保存](../../../../../../../../packages/kernel/test/kernel-exposure.test.ts)。Lead 串行运行[G8.2 同包批量授权](../../../../../../../../tests/e2e/workflows/gateway-package-boundaries.spec.ts)。补目录筛选、多选和 SSH 面板保存后再读另一资源组。

[本票验收报告](../evidences/U08-extensions-gateway.md)
