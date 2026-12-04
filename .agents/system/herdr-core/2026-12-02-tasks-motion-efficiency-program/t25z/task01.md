# Task 01：mo09 — 邮件、自动化、账本与保险箱接入（全工作台动效原语落地）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25z`（`claude-mo-adopt`）
- **派发单**：`task01.md`（基于最新 `main@b355660a`，含全部 `@huhu/ui` 动效原语）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25z/report01.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion-adopt`（分支 `feat/wave-motion-adopt`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/09-mail-automations-ledger-safe.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/09-mail-automations-ledger-safe.md`

## 强制前置步骤
1. 先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 检查本票新增涉及的现代 Web 能力（尤其注意 Safe 锁库敏感快照清除与无障碍焦点），在 `report01.md` 末尾写 `### Modern Web Guidance`。
2. 阅读权威规格、适用规则、任务票及 `@huhu/ui` 原语签名：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 `全工作台适用规则` 与 01/03/05/07/09/11/13/14/15）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/09-mail-automations-ledger-safe.md`
   - 阅读 `packages/ui/src/components/{CrossfadeSwitch,MasterDetailPane,SwipeCategoryBar,SwipeActionRow,SortableList,StepFlow,Dialog}.tsx` 的真实导出签名。

## 目标与要求
严格按「只调用 `packages/ui` 已交付原语，不另写过渡、抽屉或手势」原则，完成 **mo09（邮件、自动化、账本与保险箱接入）**：

1. **Mail（`plugins/mail/src/ui/*`）**：
   - **01/15**：会话列表与阅读器接入 `MasterDetailPane`（沿用 Mail 现有容器断点），缩窄时保留选中会话、草稿与滚动，返回恢复原行焦点；
   - **03**：Mail 平级面板切换接入 `CrossfadeSwitch`（200ms 交叉渐变）；
   - **05**：撰写弹窗（`MailComposer.tsx`）与 Mail 搜索/筛选弹窗（`MailSearch.tsx`）接入居中 `Dialog`/`FormDialog`（宽屏常显筛选控件保持原位，窄屏收起或筛选弹窗居中弹出；撰写未保存草稿内的附件移除不弹 07 确认，仅行高收起）；
   - **07**：邮件账户/持久对象危险删除走 07 居中确认（初始焦点取消）。
2. **Automations（`plugins/automations/src/ui/*`）**：
   - **01/15**：计划目录（`PlanDirectory.tsx` 等）接入 `MasterDetailPane`（沿用现有断点）；
   - **05**：规则/观察/模板新建与编辑（`RuleEditor.tsx` 等）接入共享居中 `Dialog`/`FormDialog`，保持忙碌防重复提交（重复点击只生效一次）与暂停/运行回执；
   - **07**：删除规则/观察/计划走 07 居中确认。
3. **Ledger（`plugins/ledger/src/ui/*`）**：
   - **03**：Ledger 子页切换（总览/记录/账户/预算/固定/借贷等）接入 `CrossfadeSwitch`；
   - **05**：记录/账户/预算新建表单及 Ledger 筛选（`Records.tsx` 等）接入共享居中 `Dialog`/`FormDialog`；
   - **07**：持久账目/账户/预算删除走 07 居中确认；
   - **09**：固定收支/借贷同子类切换（`Recurring.tsx` 等）接入 `SwipeCategoryBar`；
   - **11**：Ledger 4 步导入向导（`ImportWizard.tsx`）改用 `StepFlow` 原语（删除旧自定义步骤条/切换实现），确保在第 2、3 步返回上一步不丢已核对的行、取消不留半途导入；
   - **14**：Ledger 总览卡片排序接入 `SortableList`/`useSortable`（手柄拖动 + 键盘/上移下移一致）。
4. **Safe（`plugins/safe/src/ui/PersonalWorkspace.tsx` 等）**：
   - **01/15**：保险箱条目列表与详情接入 `MasterDetailPane`（沿用现有断点）；
   - **05**：Safe 条目新建/编辑接入共享居中 `Dialog`/`FormDialog`；
   - **07/13**：Safe 条目与账户行接入 `SwipeActionRow`（左滑揭示删除 + 行尾「…」等价入口）与 07 居中删除确认，回收站拒收或失败时保留条目；
   - **安全硬约束**：**锁库（lock）或锁定态切换时，立即清除所有敏感明文内容与转场离场快照**（例如锁库时给 `CrossfadeSwitch` 传 `mode="instant"` 且立即卸载/清空明文节点，绝不能在 200ms/220ms 离场层里滞留明文凭据！）。
5. **测试与 E2E spec**：
   - 编写并运行定向单测（覆盖 Mail 宽窄保留草稿、Automations 重复提交仅一次、Ledger 导入向导第 2/3 步返回保行与 `StepFlow`/`SwipeCategoryBar`/`SortableList`、Safe 左滑删除拒收保行及锁库瞬间无明文离场快照、减少动效），每次一个文件用 `flock`；
   - 更新/补充 `tests/e2e/workflows/mail.spec.ts`、`automation-center.spec.ts`、`ledger.spec.ts`、`safe-tags.spec.ts`（**只写不跑 E2E**）。

## 硬性约束
- 仅修改 `plugins/mail/*`、`plugins/automations/*`、`plugins/ledger/*`、`plugins/safe/*` 及上述 4 个 E2E spec；不要碰 `packages/ui/*`、`packages/workbench/*`、`plugins/notes/*`、`plugins/tasks/*`、`plugins/ssh/*`、`plugins/homecli/*`、`plugins/versioning/*`；不要修改 `.agents/dev/changes/` 下的验收报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 对改动文件跑 `oxfmt`/`oxlint`/`stylelint`、5 项 CSS 静态检查脚本及受影响单包 typecheck（持锁），在 `feat/wave-motion-adopt` 提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25z/report01.md`，逐模块对照规格适用表的每一落点给出代码位置、已运行单测/静态检查结果、未运行 E2E 用例名及 `### Modern Web Guidance`。
