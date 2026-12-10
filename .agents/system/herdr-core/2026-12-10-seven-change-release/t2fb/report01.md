# task01 执行回执

本机默认 Core，Lead t2dd，执行者 t2fb。对应同目录 task01.md。实施已交付，待 Lead 定向运行。

工作树为 /home/wta/projects/huhu/.agents/dev/worktree/seven-visual-matrix，分支 batch/seven-remaining-plan-scenarios，提交 f77b4b27cd7d47764789a80155c70a4231a75dc5。提交仅含票定的三个 spec，提交后工作树干净。

## 交付与覆盖

- engine-lifecycle 的 AW7/AU18 经统一 createUser 建任务提醒，关闭桌面和获邀 Web，直接读取常驻 Engine 的计划历史。断言到期时刻、发生修订和 acknowledged 状态，显式停启 Engine，再让桌面与 Web 各自打开该发生。两端按相同 operationRef 回读，并用通知 ID 对应唯一完成的通知效果。
- homecli-machines 通过统一新建计划选择 HC 动作，预览 box、改选 lab、重做预览并保存。回读原计划的机器与 Core 身份、固定目标策略，经过实际确认窗口恢复、暂停和删除，每步回读同一计划状态，最终核对目录移除。旧用例要求已保存计划原地换机，当前 policy.ts 将 target 定为“目标在创建后固定”。草稿换机和保存后换机是不同场景，后者当前没有产品入口。
- t3-ui-03-tables 在“运行结果 → 任务与终端执行”与账本流水验证 390px 五种状态、恢复和键盘横滚。账本用当前即时筛选、“完成”和 114px 操作列。运行表覆盖 199/200/201 行，用恰好 200 条最近任务派遣夹具及一条本机批准并运行的固定终端真实历史验证聚合阈值。保留 End 到尾行、三密度行高、F2/方向键/鼠标调宽、表头定位及弹窗关闭还焦，尾行匹配真实 occurrence、operationRef 与 effectId。原 Notes 阅读编辑用例未修改。
- Modern Web Guidance 已对响应式表格与可访问性执行 search/retrieve，对照表头语义、可聚焦滚动区及键盘操作。

## 已核对

三文件 oxfmt --check 与 git diff --check 通过。逐项对照 RunsPanel、OccurrenceHistory、PlanDirectory、NewPlanDialog、计划策略、HC 目标编码、账本 Records 和数据契约。

## 未运行与定向入口

按 task01 的实施者约束未运行 E2E、单测、类型检查或构建。下列用例待 Lead 在验收检出按资源门槛串行执行；本报告没有运行时通过结论。

```sh
pnpm e2e tests/e2e/workflows/engine-lifecycle.spec.ts -g 'AW7 AU18'
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g '自动化中心切换 HC'
pnpm e2e tests/e2e/workflows/t3-ui-03-tables.spec.ts -g 'T3 双表|T3 DataTable'
```

## 超出票界的正向旧调用

在本提交的检出用 rg 搜索退役标识并检查调用语境。以下为仍期望旧调用成功的位置，供 Lead 与集成分支交叉核对。

- apps/cli/test/engine-lifecycle.test.ts 第 71–80 行使用 automations.create、setEnabled、plans.createTaskReminder、plans.submit 建立在线和停机期间到期的样本。
- apps/engine/test/engine.test.ts 第 764、809、1009、1469 行分别使用旧提醒创建、专注改期、会话观察创建、规则创建。
- plugins/notes/test/knowledge-jobs.engine.test.ts 第 84、193 行调用 plans.submit，第 91、106–112 行仍消费旧筛选或发生详情形状。
- tests/e2e/shell.spec.ts 第 2298 行专注改期和 tests/e2e/workflows/acceptance.spec.ts 第 2759 行同步计划暂停均调用 plans.submit。
- engine.test.ts 第 662、1294 行及 plugins/tasks/test/automation-task-chain.test.ts 第 168 行等属于断言退役能力缺席的负向用例。

没有安装依赖、启动后台服务或推送分支。
