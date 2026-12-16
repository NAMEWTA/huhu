# 02 从任意模块直接建任务或速记

**已确认，待实施。** 全局右上角向下新建，任务与笔记直接落到目标，工作台和对外接口完整移除 Inbox。

- 对照[规格 I](../spec.md#i)、[规格 G](../spec.md#g)及[决定 D10、D12，Q5](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 无直接前置票。原型与 Q1–Q6 已于 2026-12-16 确认，可开工。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S15 任务与速记](../prototype/index.html#S15)、[S18 全局快捷新建](../prototype/index.html#S18)。
- 见[设计 `02、04、05`](../design.md)与[workbench.js](../prototype/js/workbench.js)、[pages.css](../prototype/css/pages.css)、[layers.css](../prototype/css/layers.css) 的 home、shell。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/inbox，packages/workbench/src/shell/{AppShell,QuickCapture}.tsx、home/HomeQuickActions.tsx、shortcuts.ts，packages/ui/src/components/FloatingActionMenu.tsx，plugins/notes/src/shared/templates.ts，apps/engine/src/boot.ts。 [审计](../audit.md)记录了当前差距和调用方。

同批完成审计 S15 各层。先分离评论定义，再去捕获、转换及撤销链、包、清单、锁文件、插件数、查询、快捷键、命令和文档。删除首页悬浮实例与重复入口。三项动作取已启用命令。速记套普通模板，明确快捷键取舍。

按审计表的分类负责 `InboxModule.tsx:112`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/workbench.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 任意模块点 +，按 G2 向下展开并回焦。分别创建任务、记账、普通笔记与速记，重开可见，取消和重复名无残件。只读、模块关闭、暗色和窄屏分别核对。
- [ ] 新库、CLI help、MCP tools/list、索引、权限和默认菜单无 Inbox。旧调用拒绝，旧用户文件不动。回归邮件收件夹、评论、档案与派遣回执。逐条分类全仓同名命中，删失效专属用例。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run packages/workbench/test/command-palette-search.test.tsx
pnpm exec vitest run apps/engine/test/public-host.test.ts
pnpm exec vitest run plugins/notes/test/service.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/p7-shell.spec.ts -g '全局新建直达任务与速记'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
