# 04 详情首项切执行方式，失焦保存与依赖联动

**已确认，待实施。** 详情切模式、编辑、评论和维护前后关系无需整页保存，冲突可恢复。

- 对照[规格 E](../spec.md#e)及[决定 D03](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[03](03-readiness.md) 交付的已去 startAt 的任务读写及就绪结果。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S03 自动保存与依赖](../prototype/index.html#S03)、[S04 活动记录](../prototype/index.html#S04)、[S05 执行方式](../prototype/index.html#S05)。
- 见[设计 `03、05`](../design.md)与[tasks.js](../prototype/js/tasks.js)、[pages.css](../prototype/css/pages.css) 的 saveTask、tasksPage。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/tasks/src/ui/{TasksModule,TaskEditor,TaskDetail,TaskGraphView}.tsx，engine/service.ts:455–487。 [审计](../audit.md)记录了当前差距和调用方。

文本按逻辑字段离焦，选项立即排队。用 expectedVersion、baseEditHash、intentKey 隔离在途快照与草稿，先查丢失响应再重试。切对象或派发前等待保存。模式未配置完成不得误派。去活动的源文件披露，依赖卡直接用图校验。

按审计表的分类负责 `TaskDetail.tsx:384`、`TaskGraphView.tsx:392`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/tasks-and-automations.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 真实中文输入法组合后一次提交，切任务后旧响应不覆盖。网络中断可恢复，相邻字段并发合并，同字段两种选择均保留未冲突输入。失焦紧接派发只发最新内容。
- [ ] 加前置、后续、解除、拒绝成环和修订冲突后四处投影一致。评论不转执行输入，模式锁定和只读生效，新建仍显式创建。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx
pnpm exec vitest run plugins/tasks/test/task-graph-view.test.tsx
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/tasks-ux06.spec.ts -g '中文输入与依赖变更保留草稿'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
