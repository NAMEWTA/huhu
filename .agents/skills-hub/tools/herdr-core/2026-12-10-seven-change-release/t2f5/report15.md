# Task15 · Notes 停用与重启

提交 `4a798826f32b99fcd793fcd411634f74b2ae757c`，分支 batch/seven-plan-test-consumers。仅修改 Notes 作业实现和对应的引擎回归用例。

Lead 的 plan-real-plugins-notes-test-knowledge-jobs.engine.test.ts.log 记录三例中两例通过，材料预算和停机脏队列已通过。剩余用例在第 181 行启动下一次整理时收到 plan-unavailable。显式取消、暂停、删除和用户计划退役的断言已走过。

第四次整理在持有模型请求时关闭引擎。boot.shutdown 先停止计划调度，HTTP 已关闭时发生仍可能是 dispatched/running。PlanService.enqueueManual 用 occupiedPlan 拒绝同一计划上的新发生，Notes 将拒绝投影为 plan-unavailable。重启后需等调度器到对账时间，按原 operationRef 从知识动作检查点取回取消回执。原用例两次重启均未等待第四次发生结算；原 Notes 服务解绑也未等待检查点的最终写入。日志未区分回执尚未写完和回执已落盘但尚未被调度器读取两种时序。

本次把每个服务绑定正在写入的回执跟踪到完成，解绑等待所属写入结束。用例回到原 Vault 后按第四次 occurrenceId 读取发生，要求原 planId、revision 和 cancelled 均匹配，再继续删除及禁用场景。保留同一计划、同一用户意图、占用保护及权限检查。

按票未运行测试、类型检查、构建或其他验证。修复后需 Lead 串行重跑 plugins/notes/test/knowledge-jobs.engine.test.ts，核对原发生在重启后完成结算，以及后续禁用、重新启用时模型调用保持六次。
