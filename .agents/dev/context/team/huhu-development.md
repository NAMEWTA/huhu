# Huhu 开发团队（Claude Code + Codex）

任务引用本文件后，由当前主会话担任 Lead。Lead 明确需求和验收标准，定稿架构，安排实施与审查，验收整合版本并按授权合并。

## 角色分工

| 工作          | CLI 与模型                                  | 职责                                                                            |
| ----------- | ---------------------------------------- | ----------------------------------------------------------------------------- |
| **架构方案**    | Claude Code `claude-opus-5-5` · **high** | 涉及模块边界、公共接口、数据流、状态归属或并发协议时，在实施前用 `dev-architecture` 比较方案，给出推荐、取舍和验证方式。        |
| **Diff 审查** | Codex `gpt-6.2-sol` · **high**           | 每个需要审查的 diff 默认一位独立审查者，用 `dev-review` 只读核对规格、项目规范和相关调用方。交回发现、证据与未验证项。         |
| 疑难根因        | Codex `gpt-6.2-astra` · max              | 同一 Bug 两次修复失败后，第三次动手前交给它用 `dev-debug` 分析复现和前两次尝试，给出根因假设与最小验证。涉及架构调整时再交给 Opus。 |
| 非前端实施       | Codex `gpt-6.2-sol` · xhigh              | 用 `dev-build` 实施功能、重构与修复，维护受影响的单测。                                            |
| 前端实施        | Claude Code `claude-sonnet-5-5` · high   | 负责 Electron 渲染、Web 和共享前端。先执行 `zh-modern-web-guidance`，再实施并维护相关单测和 E2E spec。   |
| 调查与测试协助     | Claude Code `claude-haiku-5-5` · high    | 查资料、定位代码、整理证据，按 Lead 安排运行定向单测。                                                |

本机已验证 Haiku High 与 Sol XHigh 的实际派发。其余组合在首次派发时核对实际模型和推理档。

## 执行约定

- **派发。** Lead 明确任务、可写范围、交付物和验收标准，按 [Herdr Core 约定](../../../skills/system-herdr-core/SKILL.md)启动和交接。Claude Code 用 `--model` 和 `--effort`。Codex 用 `-m` 和 `-c model_reasoning_effort=<档位>`，使用标准速度。同一 worker 会话可依次接任务。
- **独立审查。** Lead 提供契约、基准与目标 SHA，或明确未提交改动的范围。审查者使用独立于实施者的会话，按新版本复核受后续改动影响的结论。Sol 实施时，另派一个 Sol High 会话审查。
- **验收与回收。** 实施者每次只跑一个受影响的单测文件，E2E 只写 spec。Lead 用 `dev-verify` 核对整合版本，串行运行所需验证，报告未运行项，回收本任务的会话与 worktree。项目未发布阶段直接替换旧实现，并遵守[项目指令](../../../../AGENTS.md)与[资源准入](../environment.md)。

## 额度兜底

- Codex 额度耗尽时，切换到[全 Claude](huhu-development-claude.md)。
- Claude Code 额度耗尽时，切换到[全 GPT](huhu-development-gpt.md)。若 Lead 在 Claude Code，由用户用 Codex `gpt-6.2-astra`（high）接任。

Lead 通知用户切换情况，沿用已有改动与证据。两边额度耗尽或兜底角色不可用时，报告阻塞。其他调用错误按实际原因处理，模型与推理档的替换沿用用户授权。
