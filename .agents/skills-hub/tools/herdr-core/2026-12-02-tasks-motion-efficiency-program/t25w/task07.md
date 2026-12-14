# Task 07：mo08 — 知识库、档案与查看器接入（全工作台动效原语落地）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25w`（`claude-mo-shell`）
- **派发单**：`task07.md`（已同步最新 `main@b355660a`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report07.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/08-notes.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/08-notes.md`

## 强制前置步骤
1. 先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 检查本票新增涉及的现代 Web 能力（若均复用既有 `@huhu/ui` 原语无新增原生 API，也在 `report07.md` 的 `### Modern Web Guidance` 明确说明）。
2. 阅读权威规格、适用规则与任务票：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 `全工作台适用规则` 表与 01/03/05/07/13/14/15）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/08-notes.md`

## 目标与要求
严格按「只调用 `packages/ui` 已交付原语，不另写过渡、抽屉或手势」原则，完成 **mo08（知识库、档案与查看器接入）**：

1. **01/15 分栏与窄屏推入/返回（复用 `MasterDetailPane`）**：
   - **档案列表 → 记录页**（`plugins/notes/src/ui/archives/ArchivesViews.tsx`）：宽屏分栏、窄屏推入/返回（沿用模块现有容器断点），返回保留筛选、滚动和原行焦点；
   - **知识记忆（`KnowledgeMemory.tsx`）与知识技能（`KnowledgeSkills.tsx`）**：目前为覆盖抽屉，按规则彻底替换为 `MasterDetailPane` 分栏/推入（删除旧覆盖抽屉实现，不做兼容！），宽窄切换保留选中项与焦点。
   - **例外保留**：Notes 编辑器与文件树、文档标签是多栏工作区，只随外壳转场，**绝不**对编辑器或文档标签做快照转场，确保保存中编辑、中文输入法组合、选区与脏标签不受影响！
2. **03 同级 200ms 交叉渐变（复用 `CrossfadeSwitch`）**：
   - **笔记检查器分区（`NoteInspector.tsx`）**、**知识检索视图（`KnowledgeSearch.tsx`）**、**HTML 预览模式（`viewers/HtmlPreview.tsx`）**；
   - 编辑中切换检查器分区绝不丢失编辑器选区、焦点或中文 IME 组合！
3. **05 居中新建与筛选弹窗（复用共享 `Dialog`/`FormDialog`）**：
   - 核对新文件、新文件夹、档案分类（`TypeEditorDialog.tsx`）、知识来源（`KnowledgeSources.tsx`）与知识记忆（`KnowledgeMemory.tsx`）的新建表单，以及知识筛选浮层（`KnowledgeSearch.tsx`）：统一走共享居中 `Dialog`/`FormDialog`（获得 05 微缩放淡入退出，取消/Esc 保留草稿或按筛选应用语义，删除任何自定义旧浮层/抽屉分支）；
   - 宽屏常显的工具栏筛选控件保持原位（若窄于断点收起则走居中筛选弹窗）。
4. **07 删除确认（复用 `SystemDeleteDialog` 或共享 `Dialog` 居中确认）**：
   - 核对档案记录、笔记/文件夹、知识来源/记忆等删除均走 07 居中确认（初始焦点在取消，回收站拒收与失败保留对象）；核对知识检索结果的移除：若为持久且不可撤销移除则补 07 确认，若为临时取消则按规则保留。
5. **13 列表行左滑删除（复用 `SwipeActionRow`）**：
   - **档案记录行**（`ArchivesViews.tsx`）：触屏/粗指针左滑揭示带对象名的红色删除按钮 + 全设备行尾「…」等价入口，进入 07 确认，仅 `removed` 回执后收缩行高到零，失败/取消保留行。
6. **14 可排序列表（复用 `SortableList` / `useSortable`）**：
   - **档案分类字段排序**（`TypeEditorDialog.tsx`）：接入 `SortableList`/`useSortable`（手柄鼠标直拖、触屏长按 280ms 拾起、Esc/取消回位、方向键与上/下移按钮结果一致、减少动效直达终态）。
7. **测试与 E2E spec**：
   - 编写并运行定向单测（覆盖档案进退返回原行、知识记忆/技能分栏推入且旧抽屉移除、检查器/知识检索/HTML 预览 03 渐变不丢编辑器状态、档案记录 13 左滑删除、档案字段 14 拖动与键盘同序、减少动效），每次一个文件用 `flock`；
   - 更新/补充 `tests/e2e/knowledge/journey.spec.ts`、`tests/e2e/knowledge/system-deletion.spec.ts`、`tests/e2e/knowledge/unified-recall.spec.ts`（**只写不跑 E2E**）。

## 硬性约束
- 仅修改 `plugins/notes/*` 及上述 3 个 E2E spec；不要碰 `packages/ui/*`、`packages/workbench/*`、`plugins/tasks/*`、`plugins/mail|automations|ledger|safe|ssh|homecli|versioning/*`；不要修改 `.agents/dev/changes/` 下的验收报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 对改动文件跑 `oxfmt`/`oxlint`/`stylelint` 及 CSS 静态检查脚本和单包 typecheck（持锁），在 `feat/wave-motion` 提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report07.md`，逐项对照规格适用表中 Notes/档案/知识库/查看器的每一落点与例外给出代码位置、已运行单测/静态检查结果、未运行 E2E 用例名及 `### Modern Web Guidance`。
