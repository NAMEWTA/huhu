# 10　按整棵目录排除本地文件

[对应票据](../tasks/10-local-directory.md) · [候选提交、整合复验和未运行范围](../evidence.md)

## 交付行为

.huhu/local 整棵目录在包收集、计算条目、导入、同步、Git 暂存、文件访问和历史路径中排除。

## 验证

packages/vault/test/package.test.ts，plugins/versioning/test/sync.test.ts、history.test.ts，SSH 跨副本用例。

本机包测试 21 项通过，Git 同步 22 项通过、1 项跳过。覆盖嵌套文件、硬链接、相似前缀和恢复。手工复制整个目录不经过这些过滤。

本票按用户指定范围验收。各平台实跑结果以整合报告及所链接作业为准，计划中未列入实跑清单的组合不计通过。
