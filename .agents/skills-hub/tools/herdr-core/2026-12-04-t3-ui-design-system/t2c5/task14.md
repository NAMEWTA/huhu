# task14.md 全量 E2E 追加失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c5；Lead 为 `t2br`
- 当前任务 — task14.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task14.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report14.md
- 工作目录、背景、要求（根因优先、共用检出只按具体文件提交、锁被全量占用时先分析修改并在回执列出待跑单测与 E2E）与回执格式同你上一份 task。

## 本次失败（全量日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e.log`，产物在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`）

最终候选全量 E2E（`/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final2/e2e.log`，运行环境额外设置了 `HUHU_CODEX_DISPATCH_BIN=/home/wta/projects/huhu/temp/dev/codex-0.170.0/codex-x86_64-unknown-linux-musl` 与 `HUHU_HOMECLI_HC_BIN=/home/wta/.local/bin/herdr-core`；上一轮全量 `final/e2e.log` 未设置后者）新失败：

- #333 `tests/e2e/shell.spec.ts:1085`「保险箱：窄窗创建三账号，保存回执丢失与编辑冲突」— 上一轮全量与 Lead 定向回归均通过；判定是 t2c5 的主题对比度修正 `4eefe740`/其后改动引起、间歇，还是环境变量。
- #359 `shell.spec.ts:2693`「homecli 递归分栏在两个 Space 隔离，终端身份、比例和收起的会话在重开后保留」— 上一轮通过；重点核对 `93baefc4`（homecli 按 Space 入口还原焦点）是否引入回归，以及 `HUHU_HOMECLI_HC_BIN` 的影响。
- #364 `shell.spec.ts:3006`「homecli 变更审查（ACC-AG-10）…」— 同上。
- #300 `tests/e2e/perf.spec.ts:527`「终端吞吐：10 MiB 输出期间界面输入响应 p95 ≤ 100 ms」— 395ms 即失败（fixture 阶段）；上一轮全量为 skipped，本轮因 `HUHU_HOMECLI_HC_BIN` 被启用。判定是否本 Change 无关的环境/夹具前置（如需要 Core 版本等），给出证据；不修改性能预算。

产物：`/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`（全量进行中，只读）。若需要对照基线，可读 main 检出源码（`/home/wta/projects/huhu`，HEAD `23e6baf1`），不要在 main 运行命令。
