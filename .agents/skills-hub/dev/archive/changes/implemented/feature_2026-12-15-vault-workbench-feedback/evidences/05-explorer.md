# 05　隐藏系统目录并核对全部内置模块

[对应票据](../tasks/05-explorer.md) · [候选提交、整合复验和未运行范围](../evidence.md)

## 交付行为

文件树在逐页读取后向计数、展开和显示提供相同的可见项。过滤点目录、受保护目录与链接别名，保留点文件和普通同名目录。

## 验证

apps/engine/test/capability-catalog.test.ts 的全内置模块启动，plugins/notes/test/explorer-deps.test.ts，tests/e2e/knowledge/notes-ux.spec.ts 的文件树隐藏系统目录。

本机 12 项树用例通过。新库激活 automations、notes、tasks、mcp、homecli、inbox、ledger、mail、safe、ssh、versioning 后无新增普通根。tasks.create、inbox.capture、archives.types.save 各自写入内部目录，自建 Tasks、Archives、Wiki 保持空目录。其他模块未逐一操作全部业务。

本票按用户指定范围验收。各平台实跑结果以整合报告及所链接作业为准，计划中未列入实跑清单的组合不计通过。
