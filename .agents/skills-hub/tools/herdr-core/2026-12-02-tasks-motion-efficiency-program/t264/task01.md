# Task 01：mo10 — SSH、HomeCLI、版本、插件中心、网关、设置与通知接入（全工作台动效原语落地）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t264`（`codex-mo10`，按 `huhu-development.md` Claude 5h 额度兜底规则以 `huhu-development-gpt.md` 实施档位 `gpt-6.2-sol · xhigh` 接力前端）
- **派发单**：`task01.md`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t264/report01.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`，基于 `7d525c2f`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/10-ssh-homecli-system.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/10-ssh-homecli-system.md`

## 强制前置步骤
1. 按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 检查本票涉及的现代 Web 能力（尤其注意 PTY 终端实例保活不重建与模态抽屉互斥），在 `report01.md` 末尾保留 `### Modern Web Guidance` 章节。
2. 阅读权威资料与 `@huhu/ui` 现有原语签名：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 `全工作台适用规则` 与 01/03/05/06/07/09/11/13/14/15）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/10-ssh-homecli-system.md`
   - `packages/ui/src/components/{CrossfadeSwitch,SlideDrawer,MasterDetailPane,SwipeCategoryBar,SwipeActionRow,SortableList,StepFlow,Dialog}.tsx`

## 目标与要求
严格按「只调用 `packages/ui` 已交付原语，不另写过渡、抽屉或手势，删除被替换的旧实现（不做兼容）」原则，完成 **mo10（SSH、HomeCLI、版本、插件中心、网关、设置与通知接入）**：

1. **01/15 `MasterDetailPane`（宽屏分栏、窄屏推入/返回）**：
   - **SSH 主机目录 → 概览**（`plugins/ssh/src/ui/HostDirectory.tsx`、`SshModule.tsx`）；
   - **插件中心发现页 → 详情**（`packages/workbench/src/plugins/*`）；
   - 沿用各自现有容器断点，返回保留原行焦点与滚动。
2. **03 `CrossfadeSwitch`（200ms 同级交叉渐变，严格遵守终端例外！）**：
   - 接入：**SSH 右侧面板**（`ConnectionWorkspace.tsx` 等）、**Versioning 标签（历史/Git/同步）**（`plugins/versioning/src/ui/VersioningModule.tsx`）、**插件中心分区**（`packages/workbench/src/plugins/*`）、**网关标签**（`packages/workbench/src/gateway/*`）、**设置页切换**（`packages/workbench/src/settings/*`）；
   - **硬性例外（绝对不可违反）**：HomeCLI 与 SSH 的**终端标签**（内容是 PTY）**绝不做快照转场**，只更新标签状态！在任何面板/设置/抽屉转场中，终端输入、选区、尺寸与会话归属保持原样，**一个 PTY 绝不显示成两个活动终端**！
   - 切换设置页保留未保存的表单状态；Versioning 冲突选择与未提交编辑保留。
3. **05 居中 `Dialog`/`FormDialog`**：
   - 核对并统一：SSH 主机/转发、HomeCLI Space/机器/环境（`AgentEnvironmentSettings.tsx` 等）、网关导入与邀请的新建表单，以及网关工具策略筛选，均走共享居中 `Dialog`/`FormDialog`（取消/Esc 不误提交）。
4. **06 `SlideDrawer` 统一抽屉（删除旧抽屉实现！）**：
   - **SSH 侧栏抽屉**与**工作台通知中心**（`packages/workbench/src/notifications/*`）改用 `@huhu/ui` 的 `SlideDrawer` 原语，**删除各自的旧抽屉组件/样式实现**；
   - 借由 `SlideDrawer` 的全局同屏互斥机制，确保通知抽屉、SSH 侧栏抽屉与外壳工作台导航抽屉**任何时刻不同时打开**！
5. **07 删除与危险操作居中确认（补齐缺失确认！）**：
   - 核对 SSH、HomeCLI、Versioning、插件中心、网关、系统页的全部持久对象删除均走 07 居中确认（初始焦点在取消）；
   - **重点补齐**：**终端高亮规则（`TerminalHighlightSettings.tsx`）等目前无确认就删除的持久对象必须补上 07 居中确认**（取消零写入，确认后才删除）！
   - 例外：通知清除不弹确认，只做行高收起（或平滑移除）。
6. **09 `SwipeCategoryBar`**：
   - 接入：**插件中心状态筛选**、**SSH 传输筛选**、**HomeCLI 历史筛选**（如不带面板的筛选条省略 `renderPanel`，遵循原语签名）。
7. **11 `StepFlow`**：
   - **SSH 主机导入向导（`HostImportDialog.tsx`）** 改用 `@huhu/ui` 的 `StepFlow` 原语（删除旧自定义分步实现）。
8. **13 `SwipeActionRow`**：
   - 接入：SSH 密钥 / 已知主机 / 快捷命令 / 高亮规则 / 转发、网关授权、HomeCLI 环境的持久行（触屏左滑揭示带对象名删除 + 行尾「…」等价入口 → 走 07 确认，仅成功回执后收起行高，失败/取消保留行）。
9. **14 `SortableList` / `useSortable`**：
   - 接入 **SSH 五处可排序列表**：主机目录、工作区面板、监控面板、快捷命令、高亮规则（手柄鼠标直拖、触屏 280ms 长按、Esc/取消回位、方向键与上/下移按钮结果一致、减少动效直达终态）。
10. **测试与 E2E spec**：
    - 编写并运行定向单测（覆盖 SSH 主机目录进退与五处 `SortableList` 拖动/键盘同序、终端高亮规则删除确认与取消无写入、SSH/通知中心 `SlideDrawer` 互斥且旧抽屉移除、SSH 导入 `StepFlow`、HomeCLI/SSH 终端 PTY 不做快照转场、设置页切页保草稿、插件中心/网关/Versioning 03/09/13 接入与减少动效），每次一个文件用 `flock`；
    - 更新/补充 `tests/e2e/ssh/lifecycle.spec.ts`、`tests/e2e/agents/homecli-terminal-canvas.spec.ts`、`tests/e2e/workflows/write-and-restore.spec.ts`、`tests/e2e/shell.spec.ts`（**只写不跑 E2E**）。

## 硬性约束
- 仅修改 `plugins/ssh/*`、`plugins/homecli/*`、`plugins/versioning/*`、`packages/workbench/src/{plugins,gateway,settings,notifications}/*`、`packages/workbench/test/*` 及上述 4 个 E2E spec；**不要碰** `packages/ui/*`、`plugins/notes/*`、`plugins/tasks/*`、`plugins/mail|automations|ledger|safe/*`、`.agents/dev/changes/` 验收报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 对改动文件跑 `oxfmt`/`oxlint`/`stylelint`、5 项 CSS 静态脚本及受影响单包 typecheck（持锁），在 `feat/wave-motion` 提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t264/report01.md`，逐模块对照适用规则表的每一落点与终端例外给出代码位置、已删除旧实现清单、已运行单测/静态检查结果、未运行 E2E 用例名及 `### Modern Web Guidance`。
