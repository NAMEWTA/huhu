# Huhu 会话历史复盘

> 2026-11-29 完成并直接归档：主类型 process（改进 Agent 工作方法与项目知识，不涉及产品运行时代码）。用户要求查看、总结本项目全部会话，提炼永久知识、错误经验和项目技能。

## 范围与方法

- **来源**：`~/.claude/projects/-home-wta-projects-huhu/` 的 24 个 Claude Code 会话，及 `~/.codex/sessions/2026/11/` 中 cwd 属于 Huhu（含 `huhu-*` worktree）的 222 个 Codex 会话，2026-11-10 至 11-29。方法按 `dev-session-history` 定位、`dev-reflect` 归纳、`dev-personalize` 提炼偏好。
- **提取**：脚本只取用户消息（Claude `type=user` 文本；Codex `user_message` 事件与 `role=user` 消息，去掉 AGENTS 注入、环境上下文和 Lead 派发），去重后 662 条。Claude 58 条由 Lead 全部阅读；Codex 604 条分 6 块由 Claude Haiku worker 只读提取（约 88% 为 `<hc>` 命令回执，按关键词统计未逐条读），Lead 抽查原始 rollout 核实关键条目。原件留在宿主，过程文件在被忽略的 `temp/dev/2026-11-29-session-reflection/`。
- **未覆盖**：Agent 自己的回复与工具结果只在核实具体条目时查看；Pi 会话未查（本项目未发现）；`hc` 回执未逐条阅读。

## 接受（已落实）

| 问题 | 证据 | 改动 |
| --- | --- | --- |
| 「只需 Linux 验证」被误当成「只发 Linux」 | 11-23 07:30 / 01a201f1；11-29 08:46 / bccba7fd | 根 `AGENTS.md` 测试段加一条；[dev-huhu-mode](../../../../../../skills/dev-huhu-mode/SKILL.md)「验证范围与交付范围分开」；Claude 记忆 `huhu-working-mode` |
| 用户的稳定偏好散落在会话里，新会话反复踩 | 见[偏好证据](../../../../../../skills/dev-huhu-mode/references/preference-evidence.md)，12 条采用 | 新建项目技能 `dev-huhu-mode`（复刻与命名、无兼容、项目级配置、无 Hook、进度汇报、前端截图对照、收尾顺序、Issue 写法），根 `AGENTS.md` 加入口 |
| 编排中的环境与流程陷阱重复出现 | Codex 沙箱只读、内容拦截、Core 重启恢复、`continue` 空催、`hc wait` 旧消息唤醒、并发会话、审查基线变化、平台专有失败 | 新增 [Agent 编排陷阱](../../../../notes/errors/agent-orchestration-pitfalls.md) 并登记索引 |
| issue-inventory 与发布中的失败没有沉淀 | 11 轮全量候选与 0.0.3-rc.1 | 已在同日归档中写入 [候选验收与发布陷阱](../../../../notes/errors/release-and-acceptance-pitfalls.md)、E2E 陷阱表 |

## 拒绝

- **只跑改动相关测试、全量放最后、资源门槛**：根 `AGENTS.md` 已有完整规则，不重复。
- **项目模型配置放 `.agents/dev`、不建 CLAUDE.md**：已按此执行。
- **HomiBook、magpie、原型「关联资源」模糊选择等**：属于具体需求或产品规格，留在对应 Change。
- **派发时「先等待 task 路径」、`uptime` 记录、单次类型报错**：一次性细节。

## 待办（需用户决定或另行处理）

1. **Codex 启动参数冲突**：`system-herdr-core/SKILL.md` 要求 Codex 必带 `--dangerously-bypass-approvals-and-sandbox`，用户 11-23 也说「必须」；根 `AGENTS.md` 写「不从旧模板继承权限绕过参数」；Claude 记忆记录的是沙箱启动。沙箱启动在 2026-11-29 发布中实际阻断了 worktree、安装和记录写入。需用户裁定唯一写法后统一三处。
2. **审查模型**：用户 11-18 指定审查用 `gpt-6.2-astra` low，现团队文件为 high，需确认是否有意更改。
3. **`scripts/smoke-cli.sh`** 调用未开放的 `vault.info`，标签工作流的 Linux CLI 冒烟会持续失败；需要一次产品侧修复（可交 `dev-build`）。
4. **归档修链脚本**：本次用一次性脚本把 452 个文件中的相对链接迁到新归档位置。若归档频繁，可沉淀为 `dev-archive` 的脚本资源（交 `dev-skill-authoring`）。
