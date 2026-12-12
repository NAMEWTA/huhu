# 13 · 逐个选择 MCP 服务和工具

同一连接供多个 Bot 按不同权限使用，各自看到实际可用工具。

**直接依赖**　[04](04-native-extensions-and-dialogs.md) 受控 Pi 桥和会话作用域。

**实现边界**　基于 `packages/kernel/src/mcp-sources` 已有目录、凭据和连接生命周期，实现 Bot 端筛选、重新发现、撤权与诊断。保留对外 MCP 网关边界。

[产品规格](../spec.md) P04、P08、P25 · [外部工具](../tools.md) · [Pi 参数](../extensions.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 真实 MCP 测试服务同名工具能分辨来源，只有获选项可调用。新增和改定义工具无隐式授权。
- [ ] 账号过期、stdio 未批准、目录过大、断线、停用及单 Bot 撤销各自可见；另一 Bot 的有效连接仍可用。
- [ ] 延迟发现、资源、脚本、回环和自报只读不能绕过清单。日志、导出和会话不含认证材料。

**验证**　[验收矩阵](../validation.md) T20、T21。拟增定向用例 `packages/kernel/test/bot-mcp-sources.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-mcp.spec.ts` 核验「两个来源同名工具分别授权」。

[返回 #29 实施计划](../plan.md)
