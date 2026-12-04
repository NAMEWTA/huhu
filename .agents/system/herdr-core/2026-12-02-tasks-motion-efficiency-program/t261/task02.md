# Task 02：独立只读 Diff 审查 — nx04 Tasks 工作台主框架

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t261`（`codex-review-p1b`，独立只读审查者）
- **派发单**：`task02.md`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report02.md`
- **审查对象**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`，固定提交范围 `b355660a..cee8bc12`（`cee8bc12` nx04；请严格用 `git -C /home/wta/projects/huhu/.agents/dev/worktree/wave-tasks diff b355660a..cee8bc12` 和 `git show` 只读审查固定提交！）

## 审查方法（完全只读，禁止修改任何文件）
按 `.agents/skills/dev-review/SKILL.md` 执行**规格符合性**与**项目规范**两轴审查：
1. 对照权威文档与已确认原型 v2：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（S1、S3 呈现、S4、S7 实时刷新）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/design.md`（三栏尺寸/断点 680/980、中栏 ≥320px、动效落点、配色）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/04-next-workspace.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/{index.html,style.css,app.js,actions.js,motion.js}`
   - `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md`（B1、B2、Q1、Q3、Q4）
2. 重点排查：
   - 容器断点（≥980 三栏、680–979 左树+列表/详情推入、<680 单栏）与分隔线拖动/双击/方向键 16px/Home 复位/中栏 ≥320px 保底；
   - 视图切换 200ms `CrossfadeSwitch`、筛选与详细新建居中弹窗、窄屏 `MasterDetailPane` 返回保留筛选/滚动/焦点；
   - 行首圆圈与标题独立命中、5 秒撤销与离开 flush（撤销不写盘不解锁、等待项提前完成确认、失败回滚与冲突重试）；
   - 触屏行手势 Q4 方案 A（左滑仅揭示删除走 `SystemDeleteDialog`、右滑 >90px 完成走 5 秒撤销、桌面鼠标不触发）；
   - 快速添加 1–200 字、IME 合成回车保护、失败保留输入与同一意图键；
   - 已完成按工作台时区完成日倒序、搜索先未完成后已完成、只读/加载失败/未知时区反馈；
   - 样式与规范：无硬编码颜色、仅 `@layer modules`、无旧看板/旧三态兼容代码残留。
3. 区分 **P0/P1/P2 必须修复**、**规则违反**、**非阻塞建议**、**待真实浏览器与截图验证项**。

## 硬性约束
- **完全只读**：不修改任何仓库文件，不派发子 Agent。
- 完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report02.md`。
