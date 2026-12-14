# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d7
- task — task08.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\task08.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\report08.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\11-automations.md（预留给 Lead，本轮未创建或编辑）
- 执行结果 — done（11-automations 实施与测试代码交回，待 Lead 联调、验证和验收）
- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui
- 分支与基准 SHA — alignment/ui，a12de5aa34a6a0da2569f5d251b06b70ce7da732
- 提交 SHA — d02653f5ca28af3918da2e4a2532f70ce95530fe
- 直接父提交 — a6e5637939d10cd532b28dc2b4214a55a76c5a8c。共享检出期间有其他票提交，交付范围仅为上述单个提交。

## 成果与运行指针

已核对本机 Core 的 HC_TERMINAL_ID、topic.md、manifest.tsv 中的 t1d7 / task08.md / active 及任务路径。按主树 huhu-development-gpt 和工具回执约定执行。观察来自终端读取的主树规格、P7 源文件、当前 UI 与 Wiki 工作树代码及 Git 提交清单。无附件，无实机验收结论。

### Wiki 08 联调请求

1. 请 Wiki 08 与 Lead 确认跨端核对口径。knowledge.jobs.read 公开 jobId、可选 occurrenceId、stage、state、updatedAt、maintenance，未单独返回 planId、committedAt 或跨批次最近成功时间。当前从 automations.plans.read 的 planId 与 lastOccurrence 取最近发生，历史及运行结果通过 automations.plans.readOccurrence 再核对计划和发生。仅对 notes.knowledge.run、knowledge-stage / consolidate 读取整理回执，核对 jobId 与 occurrenceId 都等于该发生且 stage 为 consolidate。回执缺失、阶段或 ID 不符时不归给当前计划。
2. 成功时间仅在调度发生 completed、知识任务 committed 且有 maintenance 时读取该条已提交结果的 updatedAt。依据 Wiki 工作树 plugins/notes/src/engine/knowledge/jobs.ts 的 project 与 maintenance-work.ts 的 settle。其他状态不取触发时间、下次排期或系统时间。若需要本次为空时仍显示上次成功、独立提交时间或按批次对账，请 Wiki 08 提供已授权投影，当前 UI 不推断这些值。
3. 操作总数按 maintenance.changes 的记录条数，分类汇总并单列跳过，模型调用仅取 maintenance.usage.calls。waiting-time、waiting-sessions、waiting-retry、no-material 依次显示未满 24 小时、未满 5 条独立会话、等待重试、暂无材料。UI 工作树与独立 Wiki 工作树的空材料投影不同。两端手动用例需在纳入 Wiki 08 的候选版本上执行，空材料应有 no-op、no-material、0 次调用和空操作列表。请同步检查知识库整理记录对等待原因、成功时间和操作数的呈现。
4. 产品仅使用现有能力。仅 Playwright 对隔离 Vault 读取 KnowledgePublication 与 KnowledgePublicationManifest，按 Wiki 现有 maintenance-work.ts 的发生文件命名核对已发布结果和内容哈希。若 Wiki 调整目录布局，需联动该测试。未改 notes、契约、调度器、权限、运行器或虚拟表格索引。

### 本票实施

- 计划列表复用 DataTable 的行键、选择、列宽和焦点机制。保留服务端筛选、每页 20 条及原游标。接口没有排序参数，名称、下次时间和最近触发排序明确限定为本页。翻页或改变筛选清空勾选，排序按 planId 保持勾选。
- 批量暂停与恢复展示选中计划和编号，确认后逐条重读同一修订、权限与 intent，每次写入使用独立幂等键。变更或无权限逐项说明，写入结果不明时停止后续操作，不自动重放。该操作按单计划提交，允许部分完成。单条及全局确认以真实回执反馈，立即运行仅提示已受理并显示发生 ID。继续使用原编辑、预览、离开保护、来源跳转与撤销流程。空目标、已消失目标和选择列表错误可就地重新读取。
- 触发记录、计划运行回执支持按来源计划、时间、编号、触发方式和状态筛选本页，可切换时间顺序。记录详情显示原修订、原定与实际时间、执行时区、发生 ID、效果及结果。仅匹配本次发生的效果可显示与核实。通知、历史、计划回执和终端结果可回到对应计划。保留原目录节点和滚动容器，终端读取失败时隐藏已失效行。
- 按主树 2026-12-12-workbench-ui-ux 的 J12、J18–J20、P7 automations.js / shell.css 及 M01、M02 处理间距、来源时间字级、表格圆角、窄屏换行、确认初始焦点和状态反馈。复用公共控件及减少动效策略，未增加轮询、模拟进度或提前成功标记。Modern Web Guidance 已按主树 zh-modern-web-guidance 执行 search 与 retrieve，覆盖响应式与排序表格、布局、对话框、表单校验、可访问错误提示及动效。
- 单测新增排序、批量取消和修订冲突、空目标、回到原计划与滚动位置、错误关联、等待原因、成功时间和调用计数，以及读取失败不保留旧终端行。Playwright 扩展 UX09 原计划与运行结果往返，并新增 U11 全局及新建取消、筛选和键盘列宽、批量启停，以及知识库和自动化各手动一次的无材料场景。使用隔离提醒和本机回环测试端点，未触发真实外部作业。

### 本次提交文件

- plugins/automations/src/ui/AutomaticRunControl.tsx
- plugins/automations/src/ui/AutomationsModule.tsx
- plugins/automations/src/ui/KnowledgeReceipt.tsx
- plugins/automations/src/ui/NewPlanDialog.tsx
- plugins/automations/src/ui/OccurrenceDetail.tsx
- plugins/automations/src/ui/OccurrenceHistory.tsx
- plugins/automations/src/ui/PlanBatch.tsx
- plugins/automations/src/ui/PlanDirectory.tsx
- plugins/automations/src/ui/RunsPanel.tsx
- plugins/automations/src/ui/automations.css
- plugins/automations/test/motion-adoption.test.tsx
- plugins/automations/test/runs-panel.test.tsx
- tests/e2e/workflows/automations-ux09.spec.ts

## 阻碍与接续

无代码提交阻塞。Git 已按显式清单提交 13 个文件，提交后该范围状态无余项。未派发、合并、推送或清理。后续由 Lead 在整合候选上验收，尤其注意 Wiki 08 的结果投影与两端触发一致性。

### 未运行的验证

按 task08 的验证额度分工，本轮未运行单测、Playwright、类型检查、lint、格式检查、构建、安装、打包、截图或任何产品验证。未实际触发整理、读写验收 Vault 或采集性能数据。没有通过数或退出码。

P7 四个场景尚待同视口、主题、字号和密度比对。待核键盘与返焦、触摸热区、紧凑与窄屏、减少动效、强制颜色、高缩放、虚拟列表与分页滚动。等待、取消、失败重试、达到双门槛后的真实提交、处理中改计划或撤权、重启和切库后的迟到结果均需整合验证。空材料用例不能证明真实归档已提交或只发布一次。

### 待 Lead 串行执行

按主树资源门槛和验证名额安排，每次一个文件。以下命令在已准备的整合候选根目录执行。若 Wiki 08 尚未合入，先运行工作台用例，U11 双入口整理与知识库用例留至合入后。U11 新增用例分别以“U11 全局取消”和“U11 知识库与自动化”开头。

    $env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
    $env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
    pnpm exec vitest run plugins/automations/test/motion-adoption.test.tsx
    pnpm exec vitest run plugins/automations/test/runs-panel.test.tsx
    pnpm exec vitest run plugins/automations/test/plan-presentation.test.ts
    pnpm exec vitest run plugins/automations/test/plan-journal-recovery.test.ts
    pnpm exec vitest run plugins/notes/test/knowledge-jobs.engine.test.ts
    pnpm e2e tests/e2e/workflows/automations-ux09.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/automation-workbench-actions.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/automation-forms.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/automation-center.spec.ts -g 'AU15|AU13|AW2|AW3|AW5' --workers=1
    pnpm e2e tests/e2e/knowledge/knowledge-plans.spec.ts --workers=1

Wiki 08 票拟新增的 knowledge-archive-schedule.engine.test.ts 在读取的 Wiki 工作树中尚未见到，请按该票交回的实际路径补跑双门槛、重试和唯一发布。请由 Lead 在业务报告中记录整合 SHA、证据和没有覆盖的条件。

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/11-automations.md)。
