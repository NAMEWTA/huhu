# 05 按主机读取可追溯的原生历史

用户可以定位、分页、pin 并按支持情况恢复原生会话。#18 能通过同一公开服务读取获准片段并定位准确来源修订。

- **规格范围**　P3，规格 §3、§5，来源 §6.4、§10、§13.2/13.4。[本地规格](../spec.md) · [原 Issue](../source/issue-19.md)
- **直接依赖**　[04 在选定机器管理工作区、文件和 Git](04-target-workspaces.md) 提供目标机 I/O、工作区/host 身份与能力探测。
- **实施范围**　homecli 维护历史身份检查、分页和来源字段。Notes 管理准入、模型用途许可、证据根、断点持久化与 Wiki。可用消费者夹具验证提供方，真实组合交 #18 M5。

当前实现可从以下位置查阅。[身份核验](../../../../../../../../plugins/agent-cli/src/engine/history/scanner.ts) · [预览投影](../../../../../../../../plugins/agent-cli/src/engine/history/transcript.ts) · [历史测试](../../../../../../../../apps/engine/test/agent-history.test.ts)。

## 验收

- [x] 在两台同名 session 的主机分别保存不同原句，按 host/profile/provider/sourceRevision 开窗。重复游标返回可对照的片段与谱系，换机、换源或撤权不能续读原游标。
- [x] 分别覆盖 Codex、Claude、Pi 的大历史、半行追加、轮换与缺源。证据窗口可读取旧于预览上限的内容并解释截断/缺失。恢复或 fork 按 provider/目标实际支持返回。
- [x] 向 M5 交付带可核对原句、文件/事件身份、修订、游标和授权边界的 fixture，核实目标路由。

## 验证入口

沿 [history.test.ts](../../../../../../../../plugins/agent-cli/test/history.test.ts) 定向验证身份和页边界。在真实远程来源补取一段已授权原句。[M5 消费者及联验](../../feature_2026-11-29-issue-18-knowledge-memory/tasks/M05-evidence-ingestion.md)

[本票验收报告](../evidences/05-native-history.md)
