# task03.md 全量 E2E 追加失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c6；Lead 为 `t2br`
- 当前任务 — task03.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task03.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report03.md
- 工作目录、背景、要求（根因优先、共用检出只按具体文件提交、锁被全量占用时先分析修改并在回执列出待跑单测与 E2E）与回执格式同你上一份 task。

## 本次失败（全量日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e.log`，产物在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`）

- #659 `tests/e2e/workflows/acceptance.spec.ts:793`「首页看板：宽屏拖动与缩放预览保持草稿，退出拖动恢复原位置」
- #661 `tests/e2e/workflows/acceptance.spec.ts:894`「首页看板：触摸中断回滚，下一次拖动可保存并在重载后保留位置」（06 改了 HomeModule 与 dashboard.css）
- #674 `tests/e2e/workflows/acceptance.spec.ts:1528`「工作流 W-A：收件箱想法进入 Agent 任务后，自动化在任务详情留下同一笔受控派遣」（2ms 失败）
- #718 `tests/e2e/workflows/automation-center.spec.ts:195`「AU13 重试原建任务效果，保留通知和任务身份」
- #723 `automation-center.spec.ts:422`「AW3：独立 Web 窄容器保留编辑内容和返回焦点」
- #724 `automation-center.spec.ts:458`「AW5：筛选原发生和逐项效果，重新读取不会再次发送通知」
- #729 `automation-center.spec.ts:775`「旧提醒候选取消，评论效果中断后按原发生核实」
- #731 `automation-center.spec.ts:891`「任务解锁至自动派发仅受理一次」（3ms 失败）

2–3ms 即失败的用例（#674、#731，以及 t2c5 手上的 #369）很可能共享同一前置（fixture 构造抛错或依赖前一例），先看 error-context 与日志尾部错误，判定是否本 Change 引起。automation 相关大概率与票 03 的 RunsPanel/OccurrenceHistory/PlanDirectory 改动有关。
