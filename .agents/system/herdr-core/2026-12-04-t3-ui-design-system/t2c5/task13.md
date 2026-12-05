# task13.md 全量 E2E 追加失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c5；Lead 为 `t2br`
- 当前任务 — task13.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task13.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report13.md
- 工作目录、背景、要求（根因优先、共用检出只按具体文件提交、锁被全量占用时先分析修改并在回执列出待跑单测与 E2E）与回执格式同你上一份 task。

## 本次失败（全量日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e.log`，产物在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`）

最终候选 `94459d23e4e508e0e98dcdb85616267f22cdb815` 的全量运行（日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final2/e2e.log`，产物实时在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`，只读）：单测 3666 过、typecheck、lint、knip、build 全通过；E2E 进行中。新失败：

- #181 `tests/e2e/knowledge/editor-s3-toolbar.spec.ts:107`「F07：1439px × 4 个缩放 × 4 个详情/批注状态」— 2.0m 超时。上一轮全量（`final/e2e.log`）中 F07 的 1024/1280/1439/1440/1920 均通过，只有 800px 曾失败并由 t2c6 的 `5629c521`/`d6988ceb` 改为抽屉入口；请判定是 1439px（<1440 断点附近）真实产品问题、t2c6 改动的共用窄屏导航助手误用于宽屏，还是测试超时预算问题。

（B06 为基线既有缺陷，不处理。）验证锁被全量占用，先分析与修改并提交，在回执列出复跑项；全量期间不要动 `out/`、`test-results/`。
