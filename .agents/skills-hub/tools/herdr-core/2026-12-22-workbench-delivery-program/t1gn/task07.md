# task07.md A07 审查返修（关闭 B1/B2 Blocker、M1–M4 Major 与 N1 Minor）

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gn`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gn`，`codex-impl-1`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task07.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task07.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report07.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（当前分支 `feat/a07-tasks-conflict-drafts`，父提交 `7704b669c7ecf388aa3f693b7c601d77b4c375bb`）
- 接续依据 — 承接独立审查报告 `t1gq/report04.md`（`REQUEST_CHANGES`）。

## 目标与修复清单（全部 7 项关闭并补回归测试）

请逐项阅读 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\report04.md`，在 `feat/a07-tasks-conflict-drafts` 上追加干净提交完整修复以下 7 项：

1. **B1（Blocker）— 桌面快速输入写稿失败时跨重连保留并受退出守卫保护**：
   - 修复 `plugins/tasks/src/ui/task-drafts.ts`、`TaskQuickAdd.tsx`、`TasksModule.tsx`：桌面模式下若 `tasks.drafts.write` 因断线/引擎不可达而失败，必须按 `(vaultId, resource, revision)` 在跨重挂载模块级缓存中保留最新未落盘文本，**并在恢复连接后无需用户再次击键即自动补写落盘**；在未成功落盘前，**模块离开与关窗退出守卫必须把快速输入未落盘草稿纳入保护**（不再只检查详情草稿而放行退出）。
   - 补回归单测：覆盖快速输入写稿失败 → 无后续击键 → 离开/退出被保护 → 连接代次变更重挂载保留最新输入 → 引擎恢复自动补写落盘与回读成功。
2. **B2（Blocker）— 从存储独立恢复的详情草稿 A 绝不删除无关的快速草稿 B**：
   - 修复 `TasksModule.tsx` / `TaskEditor.tsx` / `TaskQuickAdd.tsx`：清理快速草稿的回调必须严格绑定**实际带入该详情草稿的快速草稿来源与修订**；当详情异步加载到持久存储中已有的独立草稿 A 并覆盖初始值时，必须解除对快速草稿 B 的消费绑定，确认创建 A 后快速栏的 B 当场及重载后均完整保留。
   - 补桌面与 Web 双宿主回归单测，断言仅创建 A、快速栏 B 当场及重载后均完好。
3. **M1（Major）— 快速创建晚到回执按挂载代次/资源所有权隔离，不覆盖新挂载草稿**：
   - 修复 `TaskQuickAdd.tsx` / `task-drafts.ts`：为每次挂载与资源操作绑定独立实例代次/所有权令牌，在 `readOperation` 或任务回读晚到完成/失败时校验当前挂载与资源所有权，旧实例晚到结果绝不清空、覆盖或改写新挂载实例的草稿 B，也不误调 `onCreated`。
   - 补回归单测：覆盖同一有效 `endpoint` 下卸载重挂载、延迟成功、延迟失败与再次重开。
4. **M2（Major）— 新建详情表单内按 Enter 不隐式建单**：
   - 修复 `TaskEditor.tsx`：新建模式下阻止空标签框或其他表单字段按 Enter 触发原生 `<form>` 隐式提交（`tasks.create`），同时完整保留对确认提交按钮本身的键盘激活（空格/Enter 聚焦在按钮上）以及快速栏已有的明确 Enter 提交。
   - 补回归单测与 E2E 断言：新任务填标题后在空标签框按 Enter（及添加标签后再按 Enter）创建数为 0，明确激活确认按钮后创建数为 1。
5. **M3（Major）— 桌面抢救文本超 100,000 字符上限时不报假复制成功并提供完整导出途径**：
   - 核对 `apps/desktop/src/main/index.ts:724-730`（桌面 `huhu:copyText` 对 `> 100_000` 字符静默返回未写剪贴板，而 `host().saveTextFile` 支持最大 64 MiB 完整落盘）：在 `plugins/tasks/src/ui/TaskEditor.tsx` / `task-fields.ts` 中处理桌面剪贴板 100,000 字符边界——当完整序列化抢救文本超过桌面 100,000 字符上限时，**绝不调用静默失败的 `copyText` 报“已复制”**，而是给出明确失败说明，并提供通过既有 `host()?.saveTextFile(...)`（或浏览器 Blob 下载）完整无截断保存草稿文本文件的抢救入口。
   - 补回归单测：覆盖 100,000 字符正文拼接字段名超限场景，断言不报“已复制”、显示明确失败提示并可通过导出文件完整无截断取回；正常 ≤100,000 字符仍正常复制。
6. **M4（Major）— 新建任务已落盘但响应丢失时保留随单提醒意图，不丢失计划时间且不重复建单**：
   - 修复 `TaskEditor.tsx` / `TasksModule.tsx`：当新任务包含未来提醒、`tasks.create` 响应丢失、后续重开经 `readOperation` 查得建单已成功并读回任务时，**不得直接清稿丢弃原计划提醒时间**；应保留待核对的提醒意图与原时间，先核查该任务已有提醒状态，仅对尚未创建的提醒继续提交或呈现清晰恢复入口，确保任务仅 1 条、不重建任务、不重复创建提醒。
   - 补回归单测：覆盖带未来提醒建单成功但丢响应 → 重开恢复 → 仅 1 条任务且原计划提醒完成或保留可续提。
7. **N1（Minor）— 详情重试单测改用递增唯一请求键**：
   - 修改 `plugins/tasks/test/tasks-module.test.tsx` 中固定返回同一字符串的 `createRequestId` mock，改为每次生成不同唯一键，并在首次请求、落盘草稿、原键回查与重提四处逐一断言使用的是同一个原始键。

## 读写范围与产物

- 可写范围 — 仅限 `wt-slot-1` 内的 `plugins/tasks/**` 与 `tests/e2e/workflows/tasks-conflict-drafts.spec.ts`（不改 `apps/desktop/**`、`packages/ui/**`、`alignment-workbench.spec.ts`、锁文件或 `.agents/skills-hub/dev/changes/**`）。
- 预期产物 — 在 `feat/a07-tasks-conflict-drafts` 追加干净提交（以 `7704b669c7ecf388aa3f693b7c601d77b4c375bb` 为父提交，`git status --short` 为空），原子发布 `t1gn/report07.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。

## 验收与验证

- 经互斥锁逐文件串行运行全部受影响单测（`tasks-module.test.tsx`、`task-quick-add.test.tsx`、`task-drafts-engine.test.ts`、`task-graph-view.test.tsx`、`dispatch-panel.test.tsx`）、本次改动 TS/TSX 文件的定向 Oxlint、`check-css-classes.mjs` 与 `check-css-duplicates.mjs`。
