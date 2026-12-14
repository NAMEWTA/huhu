# Task: 引擎单测 B04a/B07 观察计划提醒不递送 · t2bb

- **终端**：`t2bb`；**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t2bb/report01.md`（先写完整临时稿，再以不覆盖方式发布终稿）。共享根与连接见 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/topic.md`。
- **工作目录**：`/home/wta/projects/huhu-program-work`（分支 `feat/tasks-motion-efficiency`）。工作树里有 Lead 与阶段二尚未提交的改动（vault、tasks、homecli sessions、ledger、safe、versioning、automations periodic-occurrences、若干 E2E spec 等），**不要** git commit/stash/reset/checkout/clean，不改与本任务无关的文件。
- **背景**：Stage 1 候选（3、4、5、6）的全量单测里，`apps/engine/test/engine.test.ts` 的「B04a/B07：同一会话的等待状态继续显示，显式观察计划在无页面时递送」每次都失败（约 976 行）：创建 `automations.plans.createObservation`（target homecli-session、everySeconds 1、condition threshold waiting_input 1 秒、effect both）后，`notifications.list` 12 秒内一直是 `[]`，期望出现标题「需要核对原会话：等待输入」、`module: "automations"`、`occurrence: { planId, occurrenceId: /^rem-/ }` 的提醒，随后还期望同名任务被创建。单独定向运行也稳定复现（约 13.6 s 失败）：
  `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run apps/engine/test/engine.test.ts -t B04a`
  该用例需要真实 hc（`/home/wta/.local/bin/hc`，环境变量 `HUHU_HOMECLI_HC_BIN` 已在用例里设置为 REAL_HERDR）。
- **相关代码**：`plugins/automations/src/engine/observations.ts`（观察计划、eligible/current、状态采样与阈值）、`plugins/automations/src/engine/reminder-deliveries.ts`（`advance()` 在 `allowsSchedule`／`sourceCurrent` 不通过或没有 owner 时返回 null；`owner` 由 Vault 根目录 statx birthtime 派生，birthtimeNs 为 0 时为 null）、`plugins/homecli/src/engine/sessions.ts` 的 `observeStatus`、通知中心。

## 要求
1. 用真实运行证据定位根因：可在本地临时加日志或写临时脚本，但交付前全部撤掉。先判断是**产品缺陷**（观察计划在无页面时不递送，违背 B04a/B07 规格，见 `.agents/dev/changes` 下相关 Change 与 `apps/engine/test/engine.test.ts` 的断言）、**环境依赖**（例如临时目录所在文件系统不提供 birthtime，导致 owner 为 null）还是**用例过期**（接口或标题已按规格变化）。拿不准时写明依据。
2. 产品缺陷就修生产代码并补/调定向单测；环境依赖就让产品在该环境下仍按规格工作（不要只改测试跳过）；用例过期就按现行规格更新用例，保持其要证明的行为与副作用。
3. 只运行定向单测（每次一个文件，必须用上面的 `flock` 包住），以及对自己改动文件的 `pnpm exec oxfmt <文件>`、`pnpm exec oxlint -c oxlint.json <文件>`。**不运行** E2E、构建、全仓类型检查、knip、全量单测。
4. 未发布阶段不做兼容（见 `AGENTS.md`）。

## 交付
- 根因与证据（日志、源码 文件:行），改动文件清单，定向单测结果（贴关键输出）。
- 未运行的验证单列。
完成后在终端输出一行 `DONE t2bb`。
