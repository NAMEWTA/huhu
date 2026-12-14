# Task 03：独立只读 Diff 审查 — mo08（Notes/档案/查看器）与 mo09（Mail/Automations/Ledger/Safe）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t261`（`codex-review-p1b`，独立只读审查者）
- **派发单**：`task03.md`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report03.md`
- **审查对象（严格按固定提交只读核查，不要受各 worktree 后续新改动干扰）**：
  1. `mo08`：位于 `/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`，固定提交 `b355660a..7d525c2f`（`7d525c2f`）
  2. `mo09`：位于 `/home/wta/projects/huhu/.agents/dev/worktree/wave-motion-adopt`，固定提交 `b355660a..56a8373f`（`56a8373f`）

## 审查方法（完全只读，禁止修改任何文件）
按 `.agents/skills/dev-review/SKILL.md` 执行**规格符合性**与**项目规范**两轴审查：
1. 对照 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（全工作台适用规则）及 `tasks/08-notes.md`、`tasks/09-mail-automations-ledger-safe.md`。
2. 重点排查：
   - 是否**只调用 `@huhu/ui` 已交付原语**，有没有私自重复实现过渡/抽屉/手势，有没有删干净旧实现（不做兼容）；
   - **mo08**：编辑中切检查器分区是否保持编辑器选区与 IME、档案列表/记录页 `ArchiveBrowser` 进退焦点与列表删除防回弹、知识记忆/技能旧抽屉是否彻底删除、知识筛选居中表单是否只在应用生效、档案字段 `SortableList` 改名后重排/删除与 Esc 仅取消拖动不关弹窗；
   - **mo09**：Mail 缩窄保选中会话与草稿及未保存草稿附件移除不弹 07 确认、Automations 规则编辑重复提交防重入、Ledger 导入向导 `StepFlow` 第 2/3 步返回保留已核对行及取消不留半途导入、**Safe 锁库瞬间彻底清除所有明文与离场快照**及左滑删除拒收保行；
   - CSS 规范（无硬编码颜色、正确 `@layer modules`、无未定义类或规则冲突）。
3. 区分 **P0/P1/P2 必须修复**、**规则违反**、**非阻塞优化建议**、**待真实浏览器验证项**。

## 硬性约束
- **完全只读**：不修改任何仓库文件，不派发子 Agent。
- 完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report03.md`。
