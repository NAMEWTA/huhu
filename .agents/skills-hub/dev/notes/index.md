# 长期知识索引

| 主题 | 适用范围 | 链接 |
| --- | --- | --- |
| 实机反馈与交付验收 | 功能保留、性能证据、截图、技能示例与发行版本边界 | [会话复盘和验收依据](decisions/2026-12-19-workbench-delivery.md) |
| Huhu 工作台总体 | 桌面启动恢复、侧栏展开、Web 入口、通知灵动岛明暗与字体、看板、Vault 自带技能、模块凭据、邮件通知、验证边界 | [context/workbench.md](context/workbench.md) |
| Electron e2e / UI 联动陷阱 | 写或修 Playwright 用例、新增实体种类、Windows CI 偶发 | [errors/electron-e2e-and-ui-pitfalls.md](errors/electron-e2e-and-ui-pitfalls.md) |
| 设计系统（主题、样式分层、类名与守护） | 改样式 / 主题 / 类名、新增界面、迁移样式 | [context/design-system.md](context/design-system.md) |
| 样式分层与大规模样式重构的陷阱 | 要动层、`!important`、类名或拆样式文件之前 | [errors/css-layering-and-refactor-pitfalls.md](errors/css-layering-and-refactor-pitfalls.md) |
| 任务与自动化 | 待办完成与 Agent 执行、分类和前置、派发准入、来源提醒、计划修订、发生与效果对账 | [context/tasks-and-automations.md](context/tasks-and-automations.md) |
| 知识库编辑器（OK 移植：会话、vendor、依赖对齐、样式作用域、查看器） | 改笔记编辑 / 评论 / 文件树 / 查看器、升级或补丁 OK vendor | [context/knowledge-editor.md](context/knowledge-editor.md) |
| 统一知识库与长期记忆 | 改原文/Wiki/记忆三层读写、词法检索与外删复核、遗忘墓碑、YAML 标签与知识授权 | [context/knowledge-memory.md](context/knowledge-memory.md) |
| 知识库编辑器改用 OK 的决定（取代 D-08/D-09/D-31 的编辑器结论、代价与未验证项） | 想换 / 升级编辑器、质疑为何有 Tiptap + Yjs + Tailwind 时 | [decisions/2026-11-15-knowledge-editor-ok.md](decisions/2026-11-15-knowledge-editor-ok.md) |
| 档案 = 文件夹笔记 | 改档案、笔记双链、demo vault | [context/archives.md](context/archives.md) |
| Agent 与 homecli | 宿主官方 HC、多机发现、机器上的持久 Space 与工作树、外部会话归属、共享 HC 终端与单写者、普通启动环境、原生历史 | [context/agent-launch.md](context/agent-launch.md) |
| SSH 模块 | 主机认证与凭据、单一 ssh2 执行层、工作区与作业、已知 ssh2/钥匙串坑 | [context/ssh.md](context/ssh.md) |
| 能力网关与 MCP | 插件管理页与协议地址、私有与公开 Host、网页访问密钥和工具密钥、外部 MCP 来源、工具开放与撤权 | [context/mcp-gateway.md](context/mcp-gateway.md) |
| 账本 | 最小单位金额、业务日、固定收支期次、贷款预览确认、HomiBook 来源 | [context/ledger.md](context/ledger.md) |
| 候选验收与发布陷阱 | 全量与打包验收、基线失败归因、整机效率结算、跨平台发包 | [errors/release-and-acceptance-pitfalls.md](errors/release-and-acceptance-pitfalls.md) |
| Agent 编排与会话取证 | 派发与恢复、视觉差异复核、从 Claude Code／Codex／Pi／AGY 找回原始决定 | [errors/agent-orchestration-pitfalls.md](errors/agent-orchestration-pitfalls.md) |
| 2026-12-15 联合交付复盘 | 混合输入、Wiki 外删、历史引用纠错、发行与普通 CI 差异、跨平台重复失败 | [交付记录](../archive/changes/implemented/process_2026-12-13-program-system-alignment/retrospective.md) · [错误复盘](../archive/changes/implemented/process_2026-12-13-program-system-alignment/verification-review.md) |
| 2026-12-02 至 12-05 实施复盘 | 三阶段批次、设计系统、v0.0.3 发布与下一批原型的证据和遗留项 | [会话复盘](../archive/changes/implemented/process_2026-12-05-session-reflection/evidence.md) |

0.0.1 的完整规格与决策台账（D-01…D-43）：[archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition](../archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/README.md)
