# 04　证据、Wiki、记忆与草稿使用内部根

[对应票据](../tasks/04-knowledge.md) · [候选提交、整合复验和未运行范围](../evidence.md)

## 交付行为

证据、Wiki、记忆与技能草稿放在 .huhu/knowledge 对应子树。state 独立存放发布状态，保留来源授权和 Git 目的校验。

## 验证

plugins/notes/test/knowledge-catalog.test.ts、knowledge-wiki.engine.test.ts，packages/kernel/test/knowledge-access.test.ts，plugins/versioning/test/knowledge-history-probe.test.ts。

首轮整合时 Wiki 读取被拒，外加自建 Evidence 目录断言错误。收紧到受管 Wiki 的访问例外，并分别验证内部证据和普通用户目录。

本票按用户指定范围验收。各平台实跑结果以整合报告及所链接作业为准，计划中未列入实跑清单的组合不计通过。
