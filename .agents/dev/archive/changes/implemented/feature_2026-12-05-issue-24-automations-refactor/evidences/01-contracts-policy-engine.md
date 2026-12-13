# 01 计划归属、动作与字段策略

提交 `8bfa7eef0ac67682e8931f26eaa317787086f4cc`。同属 Tasks 的内置扫描与用户提醒有独立管理类型、字段限制和生命周期。包含固定/未知字段的混合请求在策略层整包拒绝，纯读授权、插件停用或只读 Vault 分别产生适用操作集合。第三种动作以文本、枚举及对象选择声明接入。[原票](../tasks/01-contracts-policy-engine.md) · [实施回执](../../../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report01.md)

联验发现首次实现把 `plugin:tasks` 拆成独立 kind，并将 subject 当作插件 ID，无法消费 #21 的认证结果。现直接接受 `[vaultInstance,...stablePrincipal(caller,subject)]`，依据已认证 caller 限制插件可见来源。真实长 MCP subject、两次 Web 登录、两个不同插件及内部 scheduler 均有用例。来源停用沿用 #25 的共享诊断。三份 Linux 定向文件分别通过 16、17、67 项。最后一份与 #21 01 是同一组测试。[联验回执与原始日志](../../../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report02.md)

Lead 在 `exactOptionalPropertyTypes` 下发现可选日历字段可能向 JSON 投影传入 undefined。修正后以 Node 24.22.1 运行 `tsc --noEmit -p plugins/automations/tsconfig.json` 通过，字段策略 17 项复跑通过。日志为 `temp/dev/2026-12-05-program-issues-21-24-25/runs/types-automations-accepted-01.log` 和同目录 `plugins_automations_test_plan-policy.test.ts.1796474962129790675.log`。02 接手注册与事务，03/04 接手发生与真实身份调用；此票的结果覆盖纯契约与策略。
