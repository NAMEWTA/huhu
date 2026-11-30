# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t240
- task — task08.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t240/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t240/report08.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M11-workbench-release.md
- 执行结果 — blocked

## 成果与运行指针

- `bbb50789`、`015f14f4` 完成工作台检索、候选审核、来源侧栏、核心预算和移出、记忆更正以及 Agent 接入。
- `8f3996fa` 合并 `wave/remote@c2fb7714`，包含 homecli 切名 `fa029f80`。Notes 与 homecli 复用同一合同和 `NATIVE_HISTORY_SERVICE`，值为 `homecliNativeHistory`。Lead 与 t242 已收到交接。
- `52662504` 保留原始网关规格断言，增加知识能力开放清单和来源反查 Wiki 的回归。回执中的两条组合用例使用该提交的最新夹具。
- `cf959fa3` 修复 M7b 日额度等待耗尽重试，`af43258a` 追加 M7b 报告。
- `f457d997` 记录 A01–A72、K01–K24、U01–U15，共 111 项。M9b 混合集复测有 17 份文本和 1 份 PDF，新反证只增加 1 次提取、重核 1 个主题。
- 持共享锁使用 `volta run --node 24.22.1 pnpm --filter <包名> run typecheck`。Contracts、Notes、Kernel、Engine、Vault、Agent Guide、Workbench 均通过。
- 持同一锁用 `volta run --node 24.22.1 pnpm exec vitest run <单文件>`。摄取 10、homecli 历史窗口 8、知识检索 6、Wiki 6、网关 13、遗忘 3、数据包 19、命令面板 4、快捷键 2。M7b 审查修复另有预算 7、引擎 1 例通过。
- 原始日志 — /home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M11-workbench-release

### 交 Lead 运行

- `tests/e2e/knowledge/knowledge-combined.spec.ts` 中「M11 组合 2 同名双机历史撤权后，MCP 与 CLI 仍按同一准确版本读取 Wiki」与「M11 组合 3 系统回收站还原后墓碑继续约束查询、Wiki 与导出」。
- `tests/e2e/knowledge/wiki-maintenance.spec.ts` 中「M9b Wiki 从版本面板恢复受权修订并保留人工段落」。其余同候选的 U01–U15、Wiki 首建、计划、技能、中文输入、窄窗、主题、焦点、Web 及断连恢复见业务验收矩阵。

## 阻碍与接续

- 当前来源授权绑定单个来源，Vault／目录级用途继承需要目录策略数据。手动记住使用文件修订，原型中的跨会话正文高亮需要稳定的选区锚点。来源侧栏缺少按来源反查关联记忆的接口。这些交互仍待实施。
- Worker 未运行 E2E、全量验证或打包。K24 的同候选 raw、Wiki、auto 对照仍待 Lead。Windows、macOS、release 安装包、真实 SSH 与密钥、真实远程 HC machine 及模型质量未验证（用户自测）。

## Lead 验收

清单：t240 task08.md → done（派发层面）。M11 签收由 Lead 在最终候选执行。
