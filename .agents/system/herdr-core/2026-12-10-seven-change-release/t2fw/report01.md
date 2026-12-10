# t2fw · task01.md · 知识与邮件回归

Lead t2dd。修复已提交，待 Lead 定向验收。检出为 batch/seven-knowledge-mail-regressions，提交为 0c175a4cc659f0f61b9bb4a873d04f44f5c20504，基线为 b86358598。提交仅涉及 7 个 Engine 测试文件。

- Mail 账号用例在新 Vault 显式启用 Safe 与 MCP。邮件 AI 用例启用 MCP。草稿用例在开网关前启用 MCP。只读附件导出竞争用例在开启只读 Engine 之前启用 Safe，使两个 Engine 看到相同插件配置。
- Notes 遗忘测试在两个需要历史检查点的 Vault 启用 Versioning。维护作业按调度器的异步完成状态轮询，并从 readOccurrence 返回值的 occurrence 核对本次发生 ID 和失败状态。Wiki 用本次编译回执的 occurrenceId 核对发布成功及单来源清单。两项沿用相邻 Wiki 用例的 12 秒轮询窗口，保留原业务断言。
- 核对并保留 fc1561a44 的 Mail 工具目录修改。mail.account-sync 按账号创建内置计划，默认 15 分钟，mail.sync.settings 返回账号、分钟数和计划详情。现有工具测试已匹配此接口及两个仅限工作台的草稿能力。

## 已核对

冻结失败证据位于 /home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-d8b01919910eb0dfcc7f50080a6a6fed09eea230/tests.log 的 2265–2405 与 4033–4103 行。检查了插件启用路径、PlanScheduler 的 1 秒心跳、作业投影、执行记录返回结构和 Mail 内置计划定义。git diff --cached --check 通过，提交后工作区干净。

## 未运行的验证

本检出无单测时段。请 Lead 在整合候选上按下列文件逐项运行 pnpm exec vitest run，每次一个文件。

- plugins/notes/test/knowledge-forget.engine.test.ts
- plugins/notes/test/knowledge-maintenance.engine.test.ts
- plugins/notes/test/knowledge-vault-purpose.engine.test.ts
- plugins/mail/test/accounts-engine.test.ts
- plugins/mail/test/ai-selection-engine.test.ts
- plugins/mail/test/draft-attachments-engine.test.ts
- plugins/mail/test/drafts-engine.test.ts
- plugins/mail/test/tool-exposure.test.ts

八个文件修复后的运行结果均待验收。本票没有运行 E2E、构建或全仓检查。
