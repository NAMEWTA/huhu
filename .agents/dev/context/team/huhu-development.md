# Huhu 开发团队（混合模式）

用途与适用任务：Huhu 的功能开发、重构、缺陷修复、发布与收尾。默认采用本文件；额度耗尽时按文末兜底切换到另外两份。

用户明确指定的约束与成本预算：
- 产品未发布，所有改动不做兼容、不留旧代码（见[项目指令](../../../../AGENTS.md)）。
- 疑难分析与审查用 `gpt-6.2-astra`，非前端实现用 `gpt-6.2-sol`（`xhigh`），前端用 Claude Code Sonnet，搜索与测试用 Claude Code Haiku。
- Codex、Claude Code 等的启动参数按 `.agents/skills/system-herdr-core/SKILL.md`：默认跳过审批和沙箱（Codex `--no-daemon --dangerously-bypass-approvals-and-sandbox`，Claude Code `--dangerously-skip-permissions`），2026-11-30 用户确认。Codex 不用 fast，不传 `-c service_tier=fast`。
- 同时存活的 worker 至多 6 个，重负载同机一次 1 项；以[环境记录](../environment.md)的准入复测为准。

能力来源、宿主/CLI 版本与核对时间：2026-11-30 在 `wta-ubuntu` 核对。Codex `0.172.0` 的本机模型目录（`~/.codex/models_cache.json`）列有 `gpt-6.2-astra` 与 `gpt-6.2-sol`，二者都支持 `low`–`ultra` 推理档。Claude Code `2.1.332` 的 `--effort` 接受 `low/medium/high/xhigh/max`。`claude-haiku-5-5`（`high`）与 `gpt-6.2-sol`（`xhigh`）在 2026-11-29 的实际派发中成功运行；`claude-sonnet-5-5` 与 `gpt-6.2-astra` 本机未做实际调用验证。

本文件供任务显式引用；保存不改变宿主设置，也不自动触发分工或复核。

## Lead（主会话）

Lead 由当前使用本团队配置的主会话担任，沿用该会话的宿主设置，不计入下方的 worker 数量。

- **拆分与派发。** Lead 负责架构和接口设计，拆分任务并写明每项的目标、范围、交付物和验收标准，再指定 worker 并跟进交付。
- **最终验收。** Lead 集成各项交付，按验收标准核对整合版本和验证证据。worker 的自测和审查报告不替代最终验收。未达标时退回修正或报告阻塞；通过后按授权合并。Lead 向用户报告验收结论，单列未运行的验证。

## 按需调用的协作者

| 角色与交付物 | CLI / 模型 | 推理强度 | 需要的总数量 | 选择理由与已核实能力 |
| --- | --- | --- | --- | --- |
| 疑难分析与审查：只读分析复杂根因、审查改动，交回发现、证据和验证建议，不改代码 | Codex `gpt-6.2-astra` | `high` | 每个需要审查的改动 1 个；同一 Bug 两次修复失败时 1 个 | 用户指定（2026-11-18 曾要求审查用 `low`，现行为 `high`，待用户确认）。模型在本机目录中，未做实际调用验证。 |
| 非前端实现与修复：功能、重构、Bug，维护相关单测 | Codex `gpt-6.2-sol` | `xhigh` | 按写入范围拆分，常用 1–3 个 | 用户指定；2026-11-29 实际运行成功。 |
| 前端实现与修复：Electron 渲染进程、Web 端及共享前端，维护相关单测和 E2E spec | Claude Code `claude-sonnet-5-5` | `high` | 按页面或组件拆分，常用 1–2 个 | 用户指定；未做实际调用验证。前端任务先执行项目指令要求的 zh-modern-web-guidance 流程。 |
| 搜索、测试与调查：查资料、定位代码、运行获准的测试并报告 | Claude Code `claude-haiku-5-5` | `high` | 按需 1–2 个 | 用户指定；2026-11-29 实际运行成功。代码审查不归此角色。 |

数量表达任务覆盖，不是同时运行额度。同时存活的 worker 合计不超过 6 个，并以启动前的内存复测为准。

## 协作约定

- **派发与会话复用。** 本次任务要求与执行 Agent 会话分开。Lead 可将多个 task 依次派给同一 worker session，每项分别交付和验收，同一 worker 同时仅有一项活动派发。Lead 与 worker 都可用当前 CLI 的压缩能力（Codex 发送 `/compact`）后继续，不因上下文高就换新会话。同一已授权批次沿用本次选择；需要并行、独立评审或独立候选时使用其他执行者。
- **派发方式。** Lead 通过 Herdr Core 派发，命令和启动参数按 `.agents/skills/system-herdr-core/SKILL.md` 与本机 `hc --skill`。Claude Code 用 `--model` 与 `--effort` 指定上表组合。worker 不再自行派发。
- **按层选角色。** 跨前后端任务按改动所在层选择实施角色。常规调查只定位和收集证据，复杂根因交给疑难分析角色。
- **测试分工。** 实施者每次只跑一个受影响的单测文件，E2E 只写不跑。E2E、视觉对照、构建、打包和全量套件由 Lead 串行运行（[项目指令](../../../../AGENTS.md)）。
- **同一 Bug 两次修复后仍存在。** 暂停实现。第三次动手前，把复现步骤、两次尝试的假设与改动、验证结果交给疑难分析角色；它给出最可能的根因、证据和下一步验证建议，不改代码或测试；实现角色收到建议后再继续。疑难分析角色不可用且无法兜底时记录阻塞，保持暂停。
- **回收。** worker 验收后，Lead 关闭不再复用的会话并回收其 Herdr Core 终端，任务结束时不留本任务的空闲 worker。

## 额度兜底

| 确认额度耗尽的 CLI | 剩余任务使用的分工 |
| --- | --- |
| Codex | [全 Claude（Claude Code）](huhu-development-claude.md) |
| Claude Code | [全 GPT（Codex）](huhu-development-gpt.md) |

Lead 确认额度耗尽后，向用户说明受影响的任务和切换后的模式。Claude Code 额度耗尽时，由用户以 Codex `gpt-6.2-astra`（`high`）启动新的主会话接任 Lead。保留已有改动和验证结果，不重复已完成的工作。两边额度都耗尽，或兜底角色也不可用时，报告阻塞。其他启动或模型错误不触发额度兜底。

## 例外与未确认项

- `claude-sonnet-5-5`、`gpt-6.2-astra` 尚未在本机实际调用验证；首次派发失败时报告受影响任务，未经用户授权不替换模型或推理档。
- 审查推理档 `low`（2026-11-18 用户原话）与 `high`（现行）的差异待用户确认。
