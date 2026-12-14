# 05 在详情中安全编辑并保留来源提醒

**规格与来源**　T11、T12、T13。使用 [T1–T6 共同样例](../spec.md)、[Issue 原文](../source/issue-27.md) 及[决策记录](../decisions.md)。

**直接依赖**　[04](04-badges-and-create.md) 交出创建/行上下文；[#24 08](../../feature_2026-12-05-issue-24-automations-refactor/tasks/08-workbench-ui-and-source-views.md) 交出 Tasks 提醒来源组件与导航。详情及离开三选已随 `811a1dc4561e` 签收。

**交付与验收**　合并详情的即时改名及普通编辑弹窗为单份草稿；抽取已有编辑字段和保存逻辑，保留创建表单。覆盖标题/正文/分类/标签/日期、类型权限、中文输入、离开三选、冲突核对、写失败重试、只读。创建使用完整输入，更新以打开基线和规范化草稿计算可写字段差异。用引用不存在分类的任务，断言只改标题时请求省略 folderId 并保存成功，原 ID 保留；显式选根才发送 null，显式选新分类才验证新 ID。编辑人类任务或 Agent 正文均不重写未改执行配置。用相同 expectedVersion 与 baseEditHash 检查并发。交给 #21 09 两项产物。主动返回、外部打开任务、模块切换及中心链接调用同一离开处理。已确认失效的入口只导出未保存差量、任务 ID、版本、editHash 与在途操作 ID，供壳在卸载前冻结，不触发保存。验证有未保存正文的 T2 从来源区改期只递增计划修订，任务版本和草稿原样；继续进入中心时出现离开选择。保留 Agent、依赖和评论时间线。分别在只读 Vault 与只读任务触发提交、快捷键、「评论并关闭」、状态和排期，断言 tasks.comments.add、任务更新与计划写入均为零。

**主要写入范围**　plugins/tasks/src/ui/TaskDetail.tsx、TaskEditor.tsx、TasksModule.tsx、相关 #24 来源组件挂载点。跨票写同一文件时使用[批次交接顺序](../../process_2026-12-05-program-issues-21-24-25/program.md)。

**验证入口**　[tasks-module.test.tsx](../../../../../../../../plugins/tasks/test/tasks-module.test.tsx) · [task-reminder-plans.test.tsx](../../../../../../../../plugins/tasks/test/task-reminder-plans.test.tsx)。实施者每次只运行一份受影响单测，补写对应验收用例。E2E 与截图由 Lead 统一执行。 [原型路线与确认范围](../prototype-review.md)
