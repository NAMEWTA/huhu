# 01 共享字阶、时间与抽屉安全区

**已确认，待实施。** 在工作台、通用对话框和计划抽屉看到克制字阶、统一库时间和可点击的安全标题区。

- 对照[规格 V](../spec.md#v)及[决定 D09、D13](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 无直接前置票。原型与 Q1–Q6 已于 2026-12-16 确认，可开工。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S14 计划与触发记录](../prototype/index.html#S14)、[S16 字阶与变更](../prototype/index.html#S16)。
- 见[设计 `01、02、05`](../design.md)与[plans.js](../prototype/js/plans.js)、[layers.css](../prototype/css/layers.css)、[terminal.js](../prototype/js/terminal.js)、[shell.css](../prototype/css/shell.css) 的 showPlan、rightPanel。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 packages/ui/src/styles/tokens.css，components/{Dialog,SlideDrawer,ScheduleSummary,DateFields}.tsx，packages/workbench/src/settings/WorkbenchTimeZone.tsx、home/HomeModule.tsx、PlanPreviewSave.tsx。 [审计](../audit.md)记录了当前差距和调用方。

把壳、首页、通用层及审计未另归属的模块标题、排期摘要和时间调用一起切换，建立其余票可复用的排版、按钮披露和定位。保留终端、编辑器正文与业务日期。原生高级项换按钮，等最后一个消费者退出才删共享旧渲染器。

按审计表的分类负责 `Dialog.tsx:322`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/design-system.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 1366×850 的页面/面板/分组/列表/辅助字阶为 15/13/12/12/11。标题、焦点和抽屉首项不撞真实窗控，Web 无额外桌面偏移。
- [ ] 设备英文、库区不同、切区和 DST 缺口/重叠均按 V3。200% 缩放、只用键盘、减少动态效果和无定位 API 下仍能提交、退出并回焦。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run packages/ui/test/slide-drawer.test.tsx
pnpm exec vitest run packages/ui/test/theme.test.ts
pnpm exec vitest run packages/workbench/test/appearance-density.test.tsx
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/window-chrome-select.spec.ts -g '计划抽屉与系统窗控分离'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
