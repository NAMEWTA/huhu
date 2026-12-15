# 11　SSH 主机在无系统凭据服务时保存并随库解锁

[对应票据](../tasks/11-ssh-vault.md) · [候选提交、整合复验和未运行范围](../evidence.md)

## 交付行为

主机定义及绑定密文一起按修订提交，独立口令以 scrypt 派生密钥并封装库密钥。本机解锁文件限制访问权限。首次保存失败回滚，正常使用不要求系统凭据存储。

## 验证

plugins/ssh/test/host-auth.engine.test.ts、route-edits.test.ts、draft-and-keys.test.ts，tests/e2e/ssh/host-records.spec.ts 的无系统钥匙串保存主机。

Windows 主机认证 12 项通过、系统 ssh-agent 夹具跳过 1 项。通过包和 Git 建立独立副本并解锁。修正只读校验与路由确认的错误分类后，路由编辑 10 项通过。

另跑内核凭据 18 项、保险箱 22 项，均通过。apps/engine/test/server-module-credentials.test.ts 限 Linux 运行，核对邮件的受保护密钥数量、SSH 口令文件权限和重启后的回环认证。

本票按用户指定范围验收。各平台实跑结果以整合报告及所链接作业为准，计划中未列入实跑清单的组合不计通过。
