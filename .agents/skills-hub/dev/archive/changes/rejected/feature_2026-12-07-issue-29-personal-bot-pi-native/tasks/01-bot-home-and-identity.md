# 01 · 建立名册、持久 Home 与默认助理

用户能启用内置插件，创建、选择、暂停及管理一位助理。

**直接依赖**　无票内依赖，按[实施起点](../goal.md)复核主线。

**实现边界**　新增 `plugins/bots` 的 manifest、贡献、创建和资料服务。沿用 Inbox 的装配、Vault 操作日志与插件作用域。空白、模板、预览导入和提案批准共用一次创建；本票生成稳定 ID、Home、待选择的技能和计划引用，不启动模型。

[产品规格](../spec.md) P01、P02、P08、P11、P20、P22 · [资料和配置](../home.md) · [设计](../design.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 新库默认关闭。启用后两台设备同时批准同一提案，只出现一个完整 Home；两个同名对象各自独立。
- [ ] 主人可修改职责、性格与默认入口。并发编辑不覆盖对方，重启保留资料，暂停不改投其他人。
- [ ] 缺 Pi、只读、创建中断及删除预览给出实际状态；用户文件与外部配置不被删除。核对下方模板目录和导入差异。

**验证**　[验收矩阵](../validation.md) T03、T08、T15、T25 的身份部分。拟增定向用例 `plugins/bots/test/home.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-home.spec.ts` 核验「两端批准同一提案只创建一位助理」。

[返回 #29 实施计划](../plan.md)

## 模板目录的基准夹具

首发模板以固定 Orca 的六类、24 个 ID 和 13 个内建技能 ID 为行级基准。逐模板核对人格种子、来源/连接、技能、未完成设置和首次工作。实例只初始化一次，技能交全局库安装并链接，日后升级目录不改已有 Bot。时间计划创建为暂停；事件自动化在首次对话里提出，由主人选择仓库/频道并确认后才配置。[目录结构与技能清单](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-templates.ts)

| 分类 | 模板与固定源码 | 建议引用的技能 | 连接提示 | 暂停的 cron 或待确认的来源事件 |
|---|---|---|---|---|
| coding | [pr-review](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/coding.ts#L5) | pr-review-checklist | github | `github · review_requested` |
| coding | [bug-investigation](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/coding.ts#L34) | bug-reproduction | github、linear | `linear · assigned` |
| coding | [dependency-updates](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/coding.ts#L63) | dependency-upgrade | github | `0 9 * * 1` |
| coding | [unreviewed-work](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/coding.ts#L92) | — | — | `0 9 * * 1-5` |
| coding | [workspace-cleanup](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/coding.ts#L121) | workspace-hygiene | github | `0 16 * * 5` |
| coding | [security-check](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/coding.ts#L150) | security-checklist | github | `0 9 * * 1`、`github · pr_merged` |
| releases | [release](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/releases.ts#L5) | release-readiness | github | `0 9 * * 1-5` |
| releases | [release-notes](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/releases.ts#L34) | release-notes-style | github | — |
| releases | [ci-failures](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/releases.ts#L51) | ci-failure-triage | github | `0 9 * * 1`、`github · ci_failed` |
| releases | [deploy-watch](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/releases.ts#L91) | — | github | `webhook · call` |
| support | [support](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/support.ts#L5) | issue-triage | slack、linear | `0 9-17/2 * * 1-5` |
| support | [feedback](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/support.ts#L34) | feedback-themes | slack、linear | `0 9 * * 1` |
| support | [bug-intake](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/support.ts#L63) | issue-triage | slack、linear | `slack · message` |
| support | [issue-triage](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/support.ts#L92) | issue-triage | github | `github · issue_opened` |
| planning | [briefing](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/planning.ts#L5) | status-brief | github、linear | `0 15 * * 5` |
| planning | [docs-upkeep](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/planning.ts#L34) | — | github | `0 10 * * 3` |
| planning | [spec-drafts](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/planning.ts#L63) | spec-format | slack、google | — |
| planning | [backlog-cleanup](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/planning.ts#L83) | issue-triage | linear | `0 9 1 * *` |
| ops | [incident-notes](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/ops-personal.ts#L5) | incident-timeline | slack | `slack · message` |
| ops | [oncall-handoff](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/ops-personal.ts#L34) | incident-timeline | slack、linear | `0 16 * * 5` |
| personal | [followup](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/ops-personal.ts#L67) | — | slack、linear | `0 16 * * *` |
| personal | [standup](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/ops-personal.ts#L96) | status-brief | github、linear | `0 9 * * 1-5` |
| personal | [email-digest](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/ops-personal.ts#L125) | — | google | `0 9 * * 1-5`、`0 14 * * 1-5` |
| personal | [meeting-prep](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-template-catalog/ops-personal.ts#L162) | — | google、github、linear | `calendar · starting_soon` |

共 16 条时间计划、9 条事件建议。空项不申请权限。连接提示只作设置向导。时间计划在 Automations 中按本地时区预览；事件须在首次对话确认具体来源与目标。01 交付模板选择、来源与待配置清单，11 验证真实链接，08 和 16 分别验证统一时间计划与事件选项。

第三方导入先展示“可直接带入／需要转换／留在原处”，支持取消、选择或变更计划；导入器只读源应用。源聊天历史、模型设置、登录密钥和仅属于原应用的技能按上游规则处置。记录源快照与实际导入差异。[导入指南](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/bots/import.mdx)
