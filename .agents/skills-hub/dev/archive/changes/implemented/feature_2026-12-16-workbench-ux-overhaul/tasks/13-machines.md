# 13 远端机器行直接删除并刷新

**已确认，待实施。** 用户能在机器行找到删除入口，确认后树和候选同步，不能删除本机。

- 对照[规格 M](../spec.md#m)及[决定 D11](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 无直接前置票。原型与 Q1–Q6 已于 2026-12-16 确认，可开工。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S17 删除机器](../prototype/index.html#S17)。
- 见[设计 `04、05`](../design.md)与[terminal.js](../prototype/js/terminal.js)、[layers.css](../prototype/css/layers.css) 的 machineList。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/homecli/src/ui/HcMachinesDialog.tsx:244–378,586,602，engine/hc-machines.ts:248–261。 [审计](../audit.md)记录了当前差距和调用方。

前移已有 remove，保持身份复核、revokeRelay、machine.rm 和平台记录清理。近期终端可展开，维护操作清晰。远端任务与 SSH 不受删除影响。

按审计表的分类负责 `HcMachinesDialog.tsx:299`、`HcMachinesDialog.tsx:586`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/agent-launch.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 临时测试机二次确认默认取消，取消和 Esc 不写。确认成功立即更新所有列表、活动 Space 和焦点，远端文件和终端仍在。
- [ ] 本机、只读、同名替换均拒绝。模拟中继失败、响应丢失与平台清理中断，按真实列表恢复，禁止重复移除或虚报成功。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/homecli/test/hc-machines.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g '删除已登记的测试机器并保护本机'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
