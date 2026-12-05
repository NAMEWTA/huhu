# task05.md 全量 E2E 追加失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c6；Lead 为 `t2br`
- 当前任务 — task05.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task05.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report05.md
- 工作目录、背景、要求（根因优先、共用检出只按具体文件提交、锁被全量占用时先分析修改并在回执列出待跑单测与 E2E）与回执格式同你上一份 task。

## 本次失败（全量日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e.log`，产物在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`）

- #848 `tests/e2e/workflows/tasks-layout.spec.ts:105`「分类轨道与关系图共用依赖」
- #855 `tests/e2e/workflows/tasks-motion-combo.spec.ts:21`「阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列」
- #1030 `tests/e2e/workflows/workbench-pages.spec.ts:60`「UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开」
- #1033 `workbench-pages.spec.ts:377`「UX07：邮件设置按需打开，三栏到窄窗继续阅读、回复草稿与逐收件人结果」
- #1105 `tests/e2e/workflows/mcp-aggregation.spec.ts:69`「UX14 工具授权区分可用操作，撤销后同一 MCP 会话拒绝缓存工具名」
- #1035 `tests/e2e/motion-perf.spec.ts:300`「mo11 交互动效首反馈 P95、慢帧占比与长任务预算」— 这是 spec A08 的性能预算，请特别区分「入口定位变化导致超时」与「真实超出预算」；若是真实超预算，在回执给出测量值与疑似热路径（01 的控件 transition、04 抽屉、03 DataTable 虚拟化等），不要放宽预算。

另 #831（3ms）、#1100（5ms）请核对是否同为全量环境缺固定 provider / 宿主 HC，只记录。避开 t2c5 的账本文件。
