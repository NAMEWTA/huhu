# Task04 · #24 08 已注册动作的中心与来源工作台

执行者 t2df，集成负责人 t2dd。交付分支 batch/seven-automation-ui，头提交 87edb465a2fe677256f75402f5abdbd33e081c06，已进入集成提交 79bc4620。自有检出干净，没有运行或排队的验证。

## 交付

| 提交 | 用户可见行为 |
| --- | --- |
| ea32872d、7e7911f1 | Tasks 提醒与 Mail 同步、已保存草稿可按原计划往返。以字段策略呈现可编辑字段、固定值和原因，保持修订、保留冲突输入并核对原写入意图。中心按注册动作、来源、状态和管理方式查询，创建前提供只读预览，按 occurrenceId 和 effectId 读取发生与领域回执。 |
| 9ccedcbd、99d98a7e | 收件箱通过真实动作模板建草稿。保留来源启停、原修订确认与只读入口。按单个失败或未知效果重试或核实。移除无调用的 RuleDetails。合入 ab49b1e9，账本沿用其日历编辑、结算、期次重试与删除操作，中心按 ledger-recurring 的原账本和计划定位。 |
| fcea3813、7cf99915 | 创建与编辑的离场保护处理未保存、写入在途和结果未决。HomeCLI 通过真实工作区、会话及 HC 观察对象填表。已完成会话可按原回执打开。SSH 保留领域事件，工作台订阅 automation-plan 和 automation-occurrence，对照 07 的 planId、occurrenceId 和 sourcePlugin 重查。 |
| 122a7440、b143a505 | 首页接 9efd14de 的 AutomationHomeSummarySchema，一次读取当前资料库的计数及最近计划。预览接 21d88d9f 的 details，分组显示候选、跳过原因和超出展示范围的数量。 |
| f838a88e | Tasks 一次性跟进用已注册的 tasks.followup.dispatch 创建，用原 planId 与 expectedRevision 改期和取消。沿用 #27 的 TaskPlanLink 离场保护及原任务返回，支持只读查看。GitHub 旅程按发生和领域 operationRef 核对同一派遣、问题和回答。 |
| e1f09e9a、87edb465 | AW2/AW3 的目录、动作、目标与字段选择框通过独立可见标签命名，按精确名称操作。AW4 依据 AppShell 的插件键 kernel 判断专注来源可用性，按模块 ID home 返回。 |

## 单文件验证

按共享锁串行执行 `/tmp/huhu-seven-run 12 pnpm exec vitest run <一个文件>`。下列数字指对应切片最后实际运行的结果。

| 文件 | 通过 |
| --- | ---: |
| packages/workbench/test/engine-client.test.ts | 50 |
| plugins/automations/test/motion-adoption.test.tsx | 8 |
| plugins/automations/test/use-draft-dismissal.test.tsx | 7 |
| plugins/automations/test/home-summary-widget.test.tsx | 1 |
| plugins/tasks/test/task-reminder-plans.test.tsx | 14 |
| plugins/ledger/test/motion-adoption.test.tsx | 13 |
| plugins/ledger/test/recurring-engine.test.ts | 2 |
| plugins/mail/test/composer-attachments.test.tsx | 1 |
| plugins/automations/test/plan-directory.test.ts | 4，早期目录切片 |

首页用例在原 PlanRuntime 报能力不存在，接入真实服务后通过。它从桌面 Dispatcher 读取两个计划的摘要，将结果交给首页组件，并验证全局暂停后计数保留且没有下次计划。离场保护文件有一条 React act 测试提示，7 条断言均通过。

## Lead 的开发构建与待验收

535cf6c3 的 Linux 开发桌面六项通过，覆盖 Mail 原草稿修改窗口并返回、819px 键盘改期和原任务往返、T2 来源改期保留草稿、分类移动及两个扩展恢复断点。日志在 temp/dev/2026-12-10-seven-release/tasks-center-e2e.log。较早的 5026 开发桌面 11 项中 6 通过、5 失败，其中单效果重试保留成功副作用、全局暂停/恢复、手动请求核对、历史重读、任务解锁及来源停用通过。该版本的失败仍保留在 center-5026-results；AW2/AW3 选择框和 AW4 来源按钮修复后已通知 Lead 定向复跑。

交 Lead 串行运行的用例有：
- tests/e2e/workflows/automation-center.spec.ts 的 AW2 模板组合筛选、AW3 扫描预览关闭与冲突、AW3 保存请求在途退出，以及 AW4 专注往返。旧提醒候选与评论核实的旅程由 09 维护，任务月历由 Lead 维护。
- tests/e2e/workflows/automation-workbench.spec.ts 的「全固定与混合修改反馈保留原计划修订」。另一个窄屏用例的既有通过记录见上。
- tests/e2e/workflows/acceptance.spec.ts 的「任务详情的一次性跟进可辨别时钟回拨、改期和取消」，包括从同一计划返回原任务。
- tests/e2e/workflows/github-task-connector.spec.ts 的「同一 GitHub 原事件按计划到期、获准 actor 回答后回传原 Issue」。

本执行者没有运行 E2E、全仓检查、打包、安装包验收或原型截图对照。新版 E2E 与密度、主题、边界截图应按 Lead 的实跑结果签收。

## 受保护终端的依赖

TerminalApproval 的批准、撤销和复核以及 TerminalEnvironment 的凭据名称配置仍绑定 ruleId。注册计划身份的受保护终端创建、批准目标与凭据绑定、受保护执行及其撤销尚待 #28 的实际服务契约；本票没有把这些入口接到普通终端或宣称已可用。整票终端部分和安装包放行仍由对应负责人验收。
