# Task 02：独立只读 Diff 审查 — feat/wave-motion（mo01 + mo02 + mo03）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25y`（`codex-review-p1a`，独立只读审查者）
- **派发单**：`task02.md`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report02.md`
- **审查对象**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`，提交范围 `af60d6a8..48e3c845`（`786366ba` mo01、`7308c2ae` mo02、`48e3c845` mo03；注意：该工作树正在进行 `mo06` 的后续开发，审查时请严格基于固定提交范围 `git diff af60d6a8..48e3c845` 和 `git show` 只读查看历史提交，不要受工作区新增未提交文件干扰！）

## 审查方法（只读，禁止修改任何代码或文件）
按 `.agents/skills/dev-review/SKILL.md` 执行**规格符合性**与**项目规范**两轴审查，对照以下权威文档核查真实 diff 与调用方：
1. 规格与任务票：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 01、03、04、05、06、07、08、09、13、15 及一致性与验收）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/01-shell.md`、`02-inbox-navigation.md`、`03-inbox-actions.md`
   - `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md`（重点 B1、B2、B5、Q3、Q4）
2. 项目规范：`AGENTS.md`、`.agents/dev/notes/context/design-system.md`。
3. 重点排查：
   - **mo01（03/04/06/08）**：`CrossfadeSwitch` 双层 200ms 交叉渐变与 `zoom` 图标中心展开（含离场 `inert`、快速连续切换、Notes 保留挂载、偏好中途翻转）；`SlideDrawer` 原生 dialog、同屏互斥、焦点恢复；顶栏展开搜索（IME、LatestOnly 竞态、旧 Vault 响应丢弃、不遮挡原生窗控、编辑器 Mod+K 保护）；
   - **mo02（01/09/15）**：`MasterDetailPane` 容器断点、窄屏推入/返回与旧列表左移变暗、跨断点保留选中与滚动、焦点落点与返回聚焦；`SwipeCategoryBar` 单进度同步驱动下划线与内容轨道、拖动吸附与纵向滚动不冲突；
   - **mo03（05/07/13）**：共享 `Dialog`/`FormDialog` 居中进入退出动画与 `busy`/重开/卸载安全、`SystemDeleteDialog` 保持调用接口（B2）+ 初始焦点取消 + 二次确认再聚焦取消、`SwipeActionRow` 仅触屏左滑揭示/鼠标不触发/可选右滑 Q4/回执后行高收起、Inbox 新建草稿与筛选应用语义；
   - 同时关注**与后续合入或既有调用方的潜在破坏点**（例如 `Dialog` 改为保留挂载播退出动画后，条件挂载的旧 Dialog 调用方行为是否安全、焦点恢复是否会丢失或抢焦点）。
4. 区分：**阻塞级真实缺陷（P0/P1/P2）**、**规则违反**、**非阻塞优化建议**、**待真实浏览器/E2E 验证风险**，每条带精确 `file:line` 与复现机理。

## 硬性约束
- **完全只读**：仅使用 `git -C /home/wta/projects/huhu/.agents/dev/worktree/wave-motion show ...` / `git diff af60d6a8..48e3c845` 只读核查，不写入任何仓库文件，不派发子 Agent。
- 完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report02.md`。
