# Task 01 · 固定提交独立审查 nx06-UI、nx08 与 useTaskToday 时钟偏快修复

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26f`（`codex-review-nx0608`）
- 派发单：`t26f/task01.md`
- 回执：`t26f/report01.md`（完成后原子写入）

## 审查目标

严格基于 Git 固定提交对象（`git diff` / `git show`）只读审查 `feat/wave-tasks` 的固定范围：
`c8098fe5..d3b5f0a3db78c7acc02e61a20c0d2e8ec86b4294`（交付报告见 `t269/report01.md`）。

## 审查依据

1. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（S2、S4 月历/批量、S6 提醒、S7）
2. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/design.md`、`prototype-review.md` 与已确认原型 v2
3. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/06-folders-and-batch.md` 与 `tasks/08-calendar-reminders.md`
4. `.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report01.md` 第 8 项（`useTaskToday.ts`）
5. `AGENTS.md`（未发布不做兼容、复用 `@huhu/ui` 共享原语、样式分层、无硬编码颜色）

## 审查重点

1. **`nx06-UI`（分类子树复制/移动/删除恢复、批量操作、排序）**：
   - 核对分类删除是否严格绑定 `deletePreview` 的 `treeVersion`、`graphVersion`、`tasks: [{ id, expectedVersion }]`，并检查弹窗打开期间列表刷新是否会覆盖预览快照或跳过冲突处理；核对恢复流 `tasks.deletions.list` / `tasks.deletions.resume`（含回收站拒收二次确认、永久删除确认与刷新后继续恢复）；
   - 核对批量选择：全选是否仅当前可见展开行；文件夹串联（按可见顺序、成环/冲突反馈）、混合完成/重开（等待项先居中确认且取消零写入）、批量移动、批量删除（携带逐项版本与意图键）；已完成页是否仅开放重开/删除；
   - 核对分类树与夹内排序是否真正复用 `@huhu/ui` 共享原语（`SortableList`/`useSortable`/`SortableControls`），跨父移动与键盘等价路径是否完整，部分失败时的回读与状态一致性；
   - 核对分类复制是否无自动派发、正确展示 Web `workspace-write` 边界错误。
2. **`nx08`（完整月历与任务详情多提醒）**：
   - 周一起始、翻月/回今天、全局时区完成日投影、自身 `due` 保留本地 `YYYY-MM-DD` 不按 UTC 零点解析、继承截止不入格、同日截止+完成单行双标、跨日分别出现；
   - 选日快速添加与详细新建正确预填 `due`；
   - 详情多提醒创建（稳定意图键防重交建多计划）、按 `planId`/`revision` 修改/暂停/恢复/删除与自动化中心定位、不可用/只读降级不阻断任务阅读勾选；确认无旧 `reminders` 字段残留。
3. **`useTaskToday.ts` 浏览器时钟偏快复查（`report01.md` 第 8 项）**：
   - 核对浏览器快于服务端时钟时，退避重查是否真正能解锁等待任务、是否在脱离等待原因或窗口结束后干净停止、是否存在死循环或内存泄漏。
4. **项目规范与 E2E 脚本质量**：
   - `@layer modules`、无硬编码颜色、共享原语（Dialog 受控离场、初始焦点等）、`git diff --check`；
   - 新增两条 E2E 用例（「复制分类、批量串联和删除恢复」、「任务月历选日创建和统一提醒」）的选择器、跨渐变活跃层定位与断言是否存在明显脆弱点。

## 纪律

- 只读审查，不修改任何仓库代码，不运行单测/E2E/构建/lint，不派发子 Agent。
- 严格基于固定提交，按规格轴（P0/P1/P2）与项目规范轴给出具体文件路径和行号，列出待真实浏览器验证项。
- 完成后原子写入 `t26f/report01.md`。
