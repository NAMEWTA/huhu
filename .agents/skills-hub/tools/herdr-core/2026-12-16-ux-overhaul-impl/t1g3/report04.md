# 现行领域说明同步回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g3（Windows 全局 herdr-core，codex-impl-c）
- task — task04.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\task04.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\report04.md
- 业务验收报告 — 无独立报告，交由外部 Lead 整合登记。
- 执行结果 — done，文档交回，待 Lead 验收

## 成果与运行指针

工作目录为 D:\Document\code\huhu，基线为 93ad02760b728577cff26bc57c62679968165d89。已核对 HC_TERMINAL_ID、hc get t1g3、topic.md 和 manifest.tsv。交回时 t1g3 的活动票为 task04.md。改动保留在共享工作树，未提交。

已对照原文、当前源码及 t1g1 至 t1g5 已有回执更新 .agents/skills-hub/dev/notes/context/ 下 8 份说明。上级与本层导航已指向原文件，无需修改。未写业务代码、测试、历史归档、团队资料、其他终端回执或清单。

| 文件 | 核对结果 |
| --- | --- |
| workbench.md | 移除独立收件箱说明，按 9 份清单与内核 MCP 核对默认启停。记录右上角快捷新建、速记快捷键及健康中心十项指标。 |
| design-system.md | 对照 14px 基准列出共享字阶和字段、徽标角色，补充 Disclosure、vault-time、SlideDrawer 窗控区与 Popover 回退。类名前缀按实际检查脚本校正。 |
| tasks-and-automations.md | 区分已移除的 startAt、内部 order 与 Agent 的 availableAt。记录详情串行保存、输入法保护、依赖卡、提醒浮层、周期规则、计划抽屉和历史触发时间来源。 |
| agent-launch.md | 更新双行头部、工具抽屉、按代际终止与核验、外部接管、远端行删除、临时目录、四项驱动条件、受理凭据及唯一标签投影。 |
| ssh.md | 记录控制栏与 Shell 行、SFTP 可调宽度和窄屏覆盖、日志及广播入口、授权截止日。 |
| mcp-gateway.md | 记录共享披露、按需核对公开标识、主体实际权限表、UTC 午夜及页面可见性变化时刷新授权。 |
| knowledge-memory.md | 记录速记模板、作业与记忆及 Wiki 的可见信息、查询和版本时间、共同祖先与编辑器正文折叠边界。 |
| ledger.md | 核对 10 处原生折叠的替换，区分 CSV、HomiBook 来源时间和资料库业务日。 |

## 已执行的检查

- 逐份解析相对 Markdown 链接。8 份文档共 288 处，指向 252 个不同文件，全部存在且路径大小写一致。8 处章节锚点均匹配。未发现重复标题或行内代码标记不成对。
- git diff --check -- .agents/skills-hub/dev/notes/context 通过。目录差异仅上述 8 个文件，结果从终端交回。

## 未运行的验证

本票只更新文档。未运行单测、E2E、类型检查、lint、构建、打包、视觉或三平台实机验证。历史验收记录保留原版本范围。

## 阻碍与接续

- 无文档阻碍。交回时根 package.json 仍为 0.0.7。按 v0.0.8 候选工作树记录现行行为，未宣称已发布。
- Home CLI 的 index.ts 当前登记 Codex 及 opts.controlledProviders 注入项。Claude、Pi、AGY 的驱动与助手源码均已存在。按 t1g4/report03.md、t1g2/report04.md 和票 09 的交接，默认注册及打包仍由 Lead 整合。核对时 t1g5/report03.md 尚未发布，Pi 的协议条件依据当前实现记录。整合后请复核注册表和 Pi 版本条件。AGY 缺少经核验的生产控制桥时按 Q6 仅可手动启动。
- Q1 按 spaces.ts 的真实格式记录，space-task 后直接拼接 32 位小写十六进制串。时区配置按 settings.ts 核对为 dateTime.zone。SSH 管理授权仍以所选 UTC 日的次日零时为失效边界。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- 核对：8 份现行领域文档共 288 处相对链接与 8 处锚点均经静态验证有效；待 Pi/Claude/AGY 在 `index.ts` 默认注册与发版完成后，由 Lead 复核 `agent-launch.md` 中 Pi/默认注册描述。
