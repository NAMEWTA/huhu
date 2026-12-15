# 03　收件箱与评论归入当前库

[对应票据](../tasks/03-inbox-comments.md) · [候选提交、整合复验和未运行范围](../evidence.md)

## 交付行为

收件箱和评论分别写入 .huhu/inbox/captures 与 .huhu/notes/comments，批注只读取单条格式，按文档身份跟随移动。

## 验证

plugins/inbox/test/service.test.ts，plugins/notes/test/comments.test.ts，domain-exposure.engine.test.ts 的 inbox conversion retains。

本机首轮 26 项通过、1 项路径断言失败。修正指向旧目录的断言后 27 项通过。

本票按用户指定范围验收。各平台实跑结果以整合报告及所链接作业为准，计划中未列入实跑清单的组合不计通过。
