# Huhu 开发团队（Claude Code + Codex）

任务引用本文件后，由当前主会话担任 Lead。Lead 明确需求和验收标准，定稿架构，安排实施与审查，验收整合版本并按授权合并。

## 角色分工

| 工作          | CLI 与模型                                  | 职责                                                                            |
| ----------- | ---------------------------------------- | ----------------------------------------------------------------------------- |
| **架构方案**    | Claude Code `claude-opus-5-5` · **high** | 涉及模块边界、公共接口、数据流、状态归属或并发协议时，在实施前用 `dev-architecture` 比较方案，给出推荐、取舍和验证方式。        |
| **Diff 审查** | Codex `gpt-6.2-sol` · `medium`，跨边界或高风险用 `high` | 每个需要审查的 diff 默认一位独立审查者，用 `dev-review` 只读核对规格、项目规范和相关调用方。交回发现、证据与未验证项。 |
| 疑难根因 | Codex `gpt-6.2-astra` · `high`，多因交互用 `xhigh` | 同一 Bug 两次修复失败后，第三次动手前交给它用 `dev-debug` 分析复现和前两次尝试，给出根因假设与最小验证。涉及架构调整时再交给 Opus。 |
| 非前端实施 | Codex `gpt-6.2-sol` · `medium`，复杂切片用 `high` | 用 `dev-build` 实施功能、重构与修复，维护受影响的单测。 |
| 前端实施        | Claude Code `claude-sonnet-5-5` · high   | 负责 Electron 渲染、Web 和共享前端。先执行 `zh-modern-web-guidance`，再实施并维护相关单测和 E2E spec。   |
| 调查与测试协助     | Claude Code `claude-haiku-5-5` · high    | 查资料、定位代码、整理证据，按 Lead 安排运行定向单测。                                                |

Claude Code 的 Haiku `high` 已在本机实际派发。Codex 的档位与验证证据见下节。主会话沿用当前设置，本文件只约定派发参数和额度兜底。

## Codex 推理强度

本节同时适用于[全 GPT 团队](huhu-development-gpt.md)。Lead 按任务选能满足验收的最低档，不按 diff 行数、角色名或失败次数升档。

- **Sol `low`：范围小，完成条件明确。** 用于定位已知入口、提取事实或做结果明确的小改动。不用来代替独立 Diff 审查。
- **Sol `medium`：日常默认。** 用于契约明确的功能切片、常规修复、局部调查和范围明确的独立 Diff 审查。实施者仍要核对验收条件和受影响的测试。
- **Sol `high`：需要跨边界推理。** 用于需要追踪多个模块或宿主的实施和审查，以及涉及公共接口、状态归属、并发或数据一致性的改动。先按职责拆分过大的任务。`xhigh` 只用于拆分后仍必须一起验证多条相互影响的路径、且有明确验证目标的实施切片，不作为批次默认。
- **Astra `high`：架构与疑难根因的起点。** 当多个可能的根因会叠加，或架构取舍必须同时检验多项约束时，用 `xhigh`。仅在 `xhigh` 已穷尽现有证据、仍有一个高影响且可验证的问题卡住时，Lead 说明待验证问题和停止条件，经用户确认后才用 `max`。证据缺失时先取证，不靠升档补齐。
- **不派发 `ultra`。** 它可自动委派子 Agent，不是单任务的另一个 `max`。本项目的并行由 Lead 按资源预算通过 Herdr Core 统一派发，worker 不自行再派发。保持 Standard 速度，Fast / Ultrafast 与推理强度是不同设置。
- **出现过度思考时缩小范围。** 如果执行者反复检查同一证据却没有新结论、开始追查与验收无关的假设，或改动超出授权范围，Lead 暂停当前任务，明确要验证的问题、可写边界和完成条件，再按缩小后的任务选档。已满足验收就交付，不为了用完推理预算继续扩张。

**能力核对（2026-12-07）。** `wta-ubuntu` 上 Codex CLI `0.174.0` 的 `~/.codex/models_cache.json` 为 Astra 和 Sol 列出 `low`、`medium`、`high`、`xhigh`、`max`、`ultra`，模型目录默认均为 `low`。派发时显式传档，不能把目录默认当成团队默认。历史派发已有 Sol [`medium`](../../../system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24h/report01.md)、[`high`](../../../system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cp/report01.md)、[`xhigh`](../../../system/herdr-core/2026-12-01-v001-ux-fixes-change/manifest.tsv) 和 Astra [`high`](../../../system/herdr-core/2026-11-24-issue-inventory/t1ys/report01.md)、[`xhigh`](../../../system/herdr-core/2026-11-19-huhu-prototypes-and-slices/t11/report01.md)、[`max`](../../../system/herdr-core/2026-12-01-v001-ux-fixes-change/manifest.tsv) 的交付记录。本次未发起付费调用，目录和历史不能保证当前账户准入。组合不可用时报告阻塞，未经授权不改模型或档位。

**选择依据。** [OpenAI 的 GPT-6.2 发布说明](https://openai.com/index/introducing-gpt-6-2-astra-sol/)区分日常 Sol 与高难 Astra；[模型选择指南](https://developers.openai.com/api/docs/guides/model-selection)把 Sol `medium` 作为 API 的日常起点；[Codex GPT-6.2 指南](https://learn.chatgpt.com/guides/prompting-gpt-6-2-astra)按调查深度区分 `medium`、`high`、`xhigh`。

在 VulcanBench 的 23 题逐档测试中，[Sol](https://vulcanbench.com/benchmarks/swe-v4-gpt62-sol-v331.html) `medium` 和 `xhigh` 的综合分为 88.94 和 89.01，平均用时却是 4.4 和 8.2 分钟；[Astra](https://vulcanbench.com/benchmarks/swe-v4-gpt62-astra-v333.html) `high` 到 `max` 的综合分为 89.26 到 89.42，平均用时为 3.6 到 14.0 分钟。[Artificial Analysis](https://artificialanalysis.ai/models/comparisons/gpt-6-2-astra-vs-gpt-6-2-sol)的 Terminal-Bench 4.1 和 FrontierCode-AA 2.0 中，Astra `xhigh` 也高于 `max`，但不是所有分测都如此。这些结果支持按需升档，不证明 Huhu 的最优档位。后续用同一基准提交、派发单和验收标准对比相邻档，记录首轮验收、漏报或返工、耗时和可见用量，再调整默认。

## 执行约定

- **派发。** Lead 明确任务、可写范围、交付物和验收标准，按 [Herdr Core 约定](../../../skills/system-herdr-core/SKILL.md)启动和交接。Claude Code 用 `--model` 和 `--effort`。Codex 用 `-m` 和 `-c model_reasoning_effort=<档位>`，使用标准速度。同一 worker 会话可依次接任务。
- **独立审查。** Lead 提供契约、基准与目标 SHA，或明确未提交改动的范围。审查者使用独立于实施者的会话，按新版本复核受后续改动影响的结论。Sol 实施时，也要另派一个独立的 Sol 会话，按审查范围和风险选档。
- **验收与回收。** 实施者每次只跑一个受影响的单测文件，E2E 只写 spec。Lead 用 `dev-verify` 核对整合版本，串行运行所需验证，报告未运行项，回收本任务的会话与 worktree。项目未发布阶段直接替换旧实现，并遵守[项目指令](../../../../AGENTS.md)与[资源准入](../environment.md)。

## 额度兜底

- Codex 额度耗尽时，切换到[全 Claude](huhu-development-claude.md)。
- Claude Code 额度耗尽时，切换到[全 GPT](huhu-development-gpt.md)。若需要替换 Claude Code 中的 Lead，按[全 GPT 的 Lead 约定](huhu-development-gpt.md#lead主会话)接任。

Lead 通知用户切换情况，沿用已有改动与证据。两边额度耗尽或兜底角色不可用时，报告阻塞。其他调用错误按实际原因处理，模型与推理档的替换沿用用户授权。
