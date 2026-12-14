# Task 03：独立只读 Diff 审查 — feat/wave-tasks（nx01–03）与 mo06

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25y`（`codex-review-p1a`，独立只读审查者）
- **派发单**：`task03.md`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report03.md`
- **审查对象（严格按固定提交只读核查，不要受各 worktree 进行中的新改动干扰）**：
  1. `feat/wave-tasks`：位于 `/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`，固定提交范围 `af60d6a8..e0602f56`（`a8d27ead` nx01、`fa856d60` nx02、`e0602f56` nx03）
  2. `mo06`：位于 `/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`，固定提交范围 `48e3c845..ca1a1e93`（`ca1a1e93` mo06）

## 审查方法（只读，禁止修改任何代码或文件）
按 `.agents/skills/dev-review/SKILL.md` 执行**规格符合性**与**项目规范**两轴审查：
1. 对照权威文档：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（S1、S2、S3、S5 状态隔离、S7）与 `tasks/01-binary-completion.md`、`02-folder-library.md`、`03-task-dependencies.md`
   - `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md`（B7 不变量 T2）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（10）与 `tasks/06-tour.md`
   - `AGENTS.md`（未发布不做兼容、删旧字段与旧分支）
2. 重点排查：
   - **nx01**：二态 `open`/`completed` 与 `completedAt` 一致性、重复提交幂等（无重复事件/不刷新 `completedAt`）、过期版本拒绝、活动/未知运行重开保原绑定、执行器受理不改任务状态、旧 schema 1/2 文件原字节保留并进文件问题、旧提醒字段彻底清理；
   - **nx02**：多级分类树并发互移防环、同父重名/路径分隔符/移入后代/只读拒绝、`project` 全仓彻底清理、任务移动不改物理路径且不递增 `inputRevision`、悬空 `folderId` 暴露问题不静默丢弃、`tasks.list` `folderId`/`includeDescendants` 语义；
   - **nx03**：DAG 并发防环 T2（`A→B` 与 `B→A` 并发至多一笔成功、图锁与文件锁顺序防死锁）、有效截止与同日来源、解锁数与关联进度、五组归类与时区日界、全图先推导再筛分类、等待项提前完成确认、悬空/损坏前置暴露问题且关闭扫描准入、旧 `tomorrow/week/ended` 彻底清理；
   - **mo06**：横向整页吸附、滚动中圆点候选态 vs 落位后更新 `aria-current` 与 `aria-live`、无 `scrollend` 回退、resize 保持当前页、reduced-motion 瞬切、启动页与抽屉双入口焦点恢复、不阻断已有 Vault 或 Web 邀请入口。
3. 区分：**合入前须修复（P0/P1/P2）**、**规则违反**、**非阻塞优化建议**、**待真实运行验证项**，每条带确切 `file:line` 和复现机理。

## 硬性约束
- **完全只读**：仅用 `git -C ... diff/show` 查看固定提交，不改动任何工作树文件，不派发子 Agent。
- 完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report03.md`。
