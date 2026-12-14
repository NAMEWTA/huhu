# OpenAI Codex 本地记忆的触发、归档与回读

2026-12-12 通过 GitHub 默认分支和提交 API 交叉核对，`openai/codex` 的 `main` 在取样时指向 [`a49cf8045996`](https://github.com/openai/codex/commit/a49cf80459963ad73fc23a6bebd34d4561b7f7f8)（提交于 2026-12-12 00:00:22 UTC）。仓内 `temp/sources/mem-openai-codex` 停在 [`39e7013`](https://github.com/openai/codex/commit/39e7013b3fe7639f6f64e5dd3c0f9ed16729dc4c)（11 月 30 日），以下以线上固定版本为准。只考察本地 Codex，未验证特定安装包的运行效果。[官方说明](https://developers.openai.com/codex/memories/)区分了本地记忆与 ChatGPT 网页记忆，也说明了新 CLI 配置与已有目录选择的版本可能不同。

## 何时处理

**触发来自新回合，冷却到期只恢复资格。** [模块概述](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/README.md#L29-L38)概括为根会话启动。实际 [App Server 调用点](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/app-server/src/request_processors/turn_processor.rs#L839-L876) 会在有输入、启动了新回合且已配置环境时调用 `start_memories_startup_task`，给运行中的回合追加消息不会触发这里。[后台入口](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/start.rs#L20-L101) 排除临时会话、非根 Agent、未启用记忆或没有状态库的情况，先清理过期中间记录，再检查[可用额度](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/guard.rs#L9-L78)，依次尝试提炼和整合。没有证据表明这条路径会按墙钟自动唤醒或要求累计五个会话。

| 环节 | 取样版本的行为 |
| --- | --- |
| 挑选历史 | [查询](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/state/src/runtime/memories.rs#L228-L263)排除当前会话，只取允许的交互来源中启用记忆的记录。[可配置默认值](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/config/src/types.rs#L59-L69)为最近 10 天内更新、已空闲至少 6 小时，每次至多领取 2 条。额度门槛默认剩余 25%，取不到快照时此检查放行。 |
| 提炼 | [按会话领取](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/state/src/runtime/memories.rs#L671-L738)受版本水位、租约和重试间隔约束。[提炼器](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/phase1.rs#L172-L255)区分有内容、无内容和失败。V2 [对输入分级并脱敏](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/rollout_input.rs#L178-L266)，[输出](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/phase1_output.rs#L33-L57)限定为摘要和文件短名，再脱敏并按 9,000 字节预算裁剪摘要。 |
| 整合 | [工作区锁](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/phase2.rs#L62-L91)与[全局领取](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/state/src/runtime/memories.rs#L1095-L1225)共同防止并发写入。[成功冷却 6 小时](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/state/src/runtime/memories.rs#L23-L29)与候选空闲期各自判断。两阶段的[租约、失败重试延时](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/lib.rs#L82-L112)均为 1 小时，整合期间每 90 秒续租。 |
| 选材 | [实际 SQL](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/state/src/runtime/memories.rs#L443-L535)按使用次数、最近使用时间等排序，未使用时取来源更新时间。默认窗口 30 天、最多 256 条，仍要复核所属会话是否启用。这个上限控制归档材料，并不代表每轮注入量。 |

## 如何避免重复工作与错误覆盖

[整合流程](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/phase2.rs#L113-L224)先同步 `rollout_summaries/`，仅 V1 另写 `raw_memories.md`。工作区相对 Git 基线无差异且产物有效时，记录成功并省去整合模型调用。其他情况交给专用 Agent 处理差异。[运行限制](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/phase2.rs#L310-L362)关闭 MCP、递归委派及记忆回灌。在托管权限下进一步限制写入根和网络，其他权限配置沿用父级。

[完成时](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/phase2.rs#L429-L489)校验产物并复核租约所有权，再重置基线并记录成功。[水位计算](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/phase2.rs#L574-L583)取认领水位与本批最新来源时间的较大值，[数据库](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/state/src/runtime/memories.rs#L1258-L1321)记录实际消费的会话和修订。决定是否调用整合模型的是工作区差异与产物校验，单看水位无法反映删除或人工修订。

## 如何回读与纠错

V2 [整理指令](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/templates/memories/consolidation_v2.md#L13-L52)要求结论有依据，已纠正内容不可从旧摘要复活，删除唯一来源时移除相关断言。[写后校验](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/workspace.rs#L76-L129)要求 `memory_summary.md` 小于 10,000 UTF-8 字节且具备指定首行和标题，仅 V1 额外要求 `MEMORY.md`。[注入](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/ext/memories/src/prompts.rs#L31-L64)另有 [2,500 token 预算](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/ext/memories/src/lib.rs#L11-L16)。[回读指令](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/ext/memories/templates/memories/read_path_v2.md#L1-L20)让模型必要时按指针查原会话摘要，显式更正先写入小型 Markdown 说明。专用工具[单独启用](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/ext/memories/src/extension.rs#L139-L160)后可在[限定目录](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/ext/memories/src/local.rs#L32-L81)中做[文本匹配、行定位和分页](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/ext/memories/src/local/search.rs#L17-L89)。这些代码不能证明每轮都有旁路选择模型或缓存必然命中。

## 对 Huhu 的建议

用现有 Automations 计划保证触发机会，分别判断是否有合格来源、是否到了归档时间、是否值得调用模型。保留来源修订和成功批次，按知识库隔离写入，人工更正、遗忘与撤权优先于后台结果。借鉴短索引与可定位的 Markdown 证据，不引入 Codex 的两版双写、独立 Git 基线仓库或相同的时间常量。
