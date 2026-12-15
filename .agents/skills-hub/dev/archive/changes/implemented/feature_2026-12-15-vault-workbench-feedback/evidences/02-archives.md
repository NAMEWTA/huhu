# 02　档案、双链和示例库一次切换

[对应票据](../tasks/02-archives.md) · [候选提交、整合复验和未运行范围](../evidence.md)

## 交付行为

档案从 ARCHIVE_ROOT 进入 .huhu/notes/archives。类型、详情、附属笔记、双链、标签页和示例库统一识别受管路径。

## 验证

plugins/notes/test/archives.test.ts、archive-directory.test.ts、doc-tabs.test.ts、service.test.ts，domain-exposure.engine.test.ts 的工作台档案用例。

核对示例库内四份档案文件和双链示例。普通 Archives 目录不成为档案类型。

本票按用户指定范围验收。各平台实跑结果以整合报告及所链接作业为准，计划中未列入实跑清单的组合不计通过。
