# 18 网关、主机和设置显示有效权限

**已确认，待实施。** 用户能直接读到授权主体、到期与拒绝原因，敏感内容不随诊断字段出现。

- 对照[规格 V](../spec.md#v)及[决定 D09、D13](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[01](01-surface.md) 交付的库区投影和安全披露组件。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S16 字阶与变更](../prototype/index.html#S16)。S16 仅供字阶与密度对照，本模块未单独模拟，按审计逐项回到真实模块验收。
- 见[设计 `01、05`](../design.md)与[terminal.js](../prototype/js/terminal.js)、[shell.css](../prototype/css/shell.css) 的 rightPanel。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 packages/workbench/src/gateway/{GatewayModule,SshHostGrants,McpSourcesPanel}.tsx、settings/{AboutPage,HostAccessPage,StoragePage}.tsx，plugins/safe/src/ui/SafeModule.tsx。 [审计](../audit.md)记录了当前差距和调用方。

测试工具显式进入。主机授权保留按需核对指纹、撤销与真实时刻。高级设置按状态展开；第三方声明可完整阅读。补齐保险箱与存储时间。

按审计表的分类负责 `GatewayModule.tsx:162`、`SshHostGrants.tsx:225`、`AboutPage.tsx:85`、`HostAccessPage.tsx:123`、`HostAccessPage.tsx:296`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/mcp-gateway.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 库区和系统区不同、跨日与授权到期时，显示的有效截止和后端拒绝边界一致。调整展示不延长有效期，授权撤销后不可调用。
- [ ] 无权限、工具失败和只读状态可解释。折叠前后声明、测试结果与指纹可达，无凭据或令牌泄漏到画布或记录。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run packages/workbench/test/resources.test.ts
pnpm exec vitest run apps/engine/test/public-host.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/gateway-availability.spec.ts -g '授权到期按库时间解释且不延长'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
