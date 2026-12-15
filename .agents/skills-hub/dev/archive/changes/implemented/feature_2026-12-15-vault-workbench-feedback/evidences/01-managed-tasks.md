# 01　任务与运行记录写入模块目录

[对应票据](../tasks/01-managed-tasks.md) · [候选提交、整合复验和未运行范围](../evidence.md)

## 交付行为

任务服务根据 KINDS 解析 .huhu/tasks/items，运行记录使用 .huhu/automations/task-runs。索引、文件事件、历史恢复和工作台失效通知使用完整相对路径。

## 验证

plugins/tasks/test/service.test.ts、persistence-http.test.ts，packages/vault/test/repository.test.ts，plugins/versioning/test/history.test.ts。

Windows 服务 66 项通过，仓库 20 项通过、1 项跳过。恢复历史时先验证依赖和开始时间保护，普通 tasks 文件夹不应用该保护。

本票按用户指定范围验收。各平台实跑结果以整合报告及所链接作业为准，计划中未列入实跑清单的组合不计通过。
