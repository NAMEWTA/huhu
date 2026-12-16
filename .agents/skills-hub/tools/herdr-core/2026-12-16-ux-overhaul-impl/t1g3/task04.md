# task04.md 同步现行领域说明与开发知识文档（`.agents/skills-hub/dev/notes/context/*.md`）

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g3`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g3`（`codex-impl-c`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task04.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\task04.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\report04.md`
- Lead 回告方式 — 外部 Lead，发布 `report04.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`

## 目标与输入

依据当前仓库已真实落地的代码与各票已验收回执（`t1g1`–`t1g5`），同步更新 `.agents/skills-hub/dev/notes/context/` 下的现行领域说明文档与 `.agents/skills-hub/dev/AGENTS.md`（若导航需要微调），使文档事实与 `v0.0.8` 实际实现完全一致（注意：不篡改 `archive/` 中的历史归档！不虚构尚未运行的测试结果！）：
1. 核对并更新以下 8 份现行领域说明（每份先读原文 + 核对仓库真实代码路径，确保相对链接有效）：
   - `.agents/skills-hub/dev/notes/context/workbench.md`：移除「收件箱 / inbox」的现行模块描述，记录 9 个内置插件 + 内置 MCP（共 10 项，默认启用 notes/tasks/automations/mcp），补充全局右上角向下 `+` 快捷新建（`FloatingActionMenu` + `QuickActions`）、笔记「速记收集」（`quick-note`）模板与 `Mod+Shift+N` 快捷键、健康中心承接任务十项派遣容量指标。
   - `.agents/skills-hub/dev/notes/context/design-system.md`：更新 Orca 克制字阶（14px 基准下的 title/section/list/label/meta/badge 体系）、新增共享 `Disclosure` 组件与纯 TS 子路径 `@huhu/ui/vault-time`（`formatVaultInstant` 统一 Vault 时区中文 24 小时制）、`SlideDrawer` 40px 桌面窗控安全区、删除 `inbox-` 类名前缀与旧 `DisclosureSummary`、全局向下新建 `FloatingActionMenu`（含 Popover API 特性检测回退）。
   - `.agents/skills-hub/dev/notes/context/tasks-and-automations.md`：记录全链移除 `startAt` 与 `order` UI 输入（保留内部排序与 Agent `availableAt`）、任务详情执行方式置顶与失焦自动保存（`detail-draft.ts` 串行队列 + IME 保护 + `flushTaskDetail`）、描述下方依赖关系卡、顶部属性卡提醒弹出列表 + Q4 每日/每周周期提醒（与自动化中心独立新建同步）、移除详情底部提醒编辑器与源文件「更多信息」、自动化中心计划抽屉与触发记录去技术折叠/去编号及历史时间保真、十项派遣容量迁入健康中心。
   - `.agents/skills-hub/dev/notes/context/agent-launch.md`：记录 Home CLI 双行 Orca 头部（36px Space 栏 + 34px 标签栏）、右侧共享宽度的可拖宽工具抽屉、删除 `WorkspaceCloseDialog`/`ParkedWorkspaceNotice`/未放置预览条、标签真实终止并核实关闭与外部只读/显式接管（`homecli.sessions.takeover`）、机器管理行级直删（`HcMachinesDialog`）、Q1 任务临时目录只读授权（`space-task-<32hex>`）、以及多提供者受控派发契约（`ControlledProviderDriver`、`codex` 自发现 + `>=0.170.0` 协议探测 + Home CLI 唯一标签投影；`claude`/`pi`/`agy` 受控驱动接入及 Q6 仅 TUI 诚实阻塞）。
   - `.agents/skills-hub/dev/notes/context/ssh.md`：记录单行 36px SSH 控制栏与 34px Shell 行、可拖宽 SFTP 抽屉与窄屏覆盖切换、移除 4 处原生 `<details>`（日志 `Disclosure`、快捷文本/广播 `AnchoredPopover`、错误直读）、连接信息与管理授权使用 `formatVaultInstant`（保留后端 UTC 到期边界）。
   - `.agents/skills-hub/dev/notes/context/mcp-gateway.md`：记录网关测试台/主机高级选项/关于页声明统一迁入 `Disclosure`、主机密钥公开标识按需核对窗口、SSH 主机授权直表展示本库失效时分并跨日自动刷新。
   - `.agents/skills-hub/dev/notes/context/knowledge-memory.md`：记录作业/核心记忆/Wiki 移除技术折叠与内部编号噪音、冲突共同祖先改用 `Disclosure`、保留 OK 编辑器正文 `Accordion`/`Callout` 折叠不变、`KnowledgeLifecycle` `TimeQueryField` 与版本历史统一接入 Vault 时区与 `formatVaultInstant`、以及笔记新增「速记收集」内置模板（`quick-note`）。
   - `.agents/skills-hub/dev/notes/context/ledger.md`：记录清理全部 10 处 `<details>`（筛选 `AnchoredPopover`、期次与报表数据表 `Disclosure`、来源时区结构化行），明确保留账本业务日与导入来源时区边界。
2. 核对所有修改后的相对 Markdown 链接目标文件确实存在，不修改 `.agents/skills-hub/dev/archive/**`、`.agents/skills-hub/dev/context/team/**`（用户有本地改动）或任何业务代码。

## 读写范围与产物

- 可写业务范围（严格限定，与并行中的 `t1g1`/`t1g2`/`t1g4`/`t1g5` 100% 互斥）：
  - `.agents/skills-hub/dev/notes/context/*.md`
  - `.agents/skills-hub/dev/AGENTS.md`（仅若需更新导航描述）
- 禁止改动：
  - **严禁触碰** `apps/**`、`packages/**`、`plugins/**`、`tests/**`、`.agents/skills-hub/dev/archive/**`、`.agents/skills-hub/dev/context/team/**`。
  - **不要执行 `git commit`**。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g3`，完成后发布 `report04.md` 并在终端回告绝对路径与摘要后等待。
