# 01 · Bot 身份、Home 与创建入口

**依赖**　启动条件、Vault/Kernel 读写权限；与任务 02 对齐 hostId、harnessId。

## 实施

1. 建立 Bot 名册与 Home。创建、读、编辑、暂停、恢复、删除和清理各自可重试。用户的人格、记忆与项目材料按稳定 ID 归属，宿主入口生成与用户可编辑内容区分。列表和配置页可只读打开。
2. 落地空白创建、模板、导入预览和创建提议四条路径，通过一个创建命令落盘；原始提议含提出者、目标机器和审批人。导入给出逐项差异、保留用户改动，工具/账户提示需重新连接，模板内计划交 Automations 默认暂停。分享包复制及远端提议与 09 对齐。

## 签收

同一操作两次只留一个 Home，另一个同名 Bot 的人格、会话和材料独立；拒绝建立、目标停用、旧版本并发改写、删除中断分别核对。确认读页面不启动模型。对导入材料的转换/跳过、未重连、模板首项工作和原提议结果逐项验。

P01、P02、P08、P11、P20；T03、T08、T15。保存 Bot ID、Home 修订、脱敏路径、提议/导入计划、暂停调度引用和实际删除结果。

[工程计划](../plan.md) · [产品场景](../spec.md) · [验证步骤](../validation.md) · [上游逐项对照](../orca-parity.md) · [模块所有权](../coordination.md)

实施后将实际结果写入 `evidences/01-bot-home-and-identity.md`（相对本 Change 根目录），标明候选版本、环境、复现步骤、证据位置及剩余缺口。

## 模板目录的基准夹具

首发模板以固定 Orca 的六类、24 个 ID 和 13 个内建技能 ID 为行级基准。逐模板核对人格种子、来源/连接、技能、未完成设置和首次工作。实例创建时只复制一次，日后升级目录不改已有 Bot。时间计划创建为暂停；事件自动化在首次对话里提出，由主人选择仓库/频道并确认后才配置。[目录结构与技能清单](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/shared/bots/bot-templates.ts)

| 分类 | 待逐项核对的模板 ID | 固定基线 |
|---|---|---|
| coding | `pr-review`、`bug-investigation`、`dependency-updates`、`unreviewed-work`、`workspace-cleanup`、`security-check` | [目录源码](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/shared/bots/bot-template-catalog/coding.ts) |
| releases | `release`、`release-notes`、`ci-failures`、`deploy-watch` | [目录源码](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/shared/bots/bot-template-catalog/releases.ts) |
| support | `support`、`feedback`、`bug-intake`、`issue-triage` | [目录源码](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/shared/bots/bot-template-catalog/support.ts) |
| planning | `briefing`、`docs-upkeep`、`spec-drafts`、`backlog-cleanup` | [目录源码](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/shared/bots/bot-template-catalog/planning.ts) |
| ops | `incident-notes`、`oncall-handoff` | [目录源码](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/shared/bots/bot-template-catalog/ops-personal.ts) |
| personal | `followup`、`standup`、`email-digest`、`meeting-prep` | [目录源码](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/shared/bots/bot-template-catalog/ops-personal.ts) |

第三方导入先展示“可直接带入／需要转换／留在原处”，支持取消、选择或变更计划；导入器只读源应用。源聊天历史、模型设置、登录密钥和仅属于原应用的技能按上游规则处置。记录源快照与实际导入差异。[导入指南](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/docs/site/content/docs/bots/import.mdx)
