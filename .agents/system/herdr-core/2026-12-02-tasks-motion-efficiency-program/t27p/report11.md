# Task 11 · C01 启动与 T7.2 AU13 定时派遣

- terminal_address — t27p
- task — task11.md
- 工作区 — /home/wta/projects/huhu-program-work，feat/tasks-motion-efficiency，基线 aa9213e1。
- 结果 — 修正两个 E2E 用例和共享启动夹具。58 项定向单测通过，待 Lead 实跑两条用例。

## C01

- Pass 7 的 trace 和错误上下文都显示 Electron 已启动进程并连接调试器，随后无法连接 Wayland，主进程以 1 退出。C01 将 `XDG_RUNTIME_DIR` 指向自己的临时目录，只覆盖了 `WAYLAND_DISPLAY`，也没有传 Ozone 平台参数。历史、引擎重开、Web 和原生问答断言还未执行。[错误上下文](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/task-journey/workflows-task-journey-C01-8f28d-开与-Web）-·-两个获邀页面共用设备名额与原生等待/error-context.md) · [trace](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/task-journey/workflows-task-journey-C01-8f28d-开与-Web）-·-两个获邀页面共用设备名额与原生等待/trace.zip)
- 将 42e0bf09 的 Linux 私有运行目录策略提取到启动夹具。显式覆盖 `XDG_RUNTIME_DIR` 时，从 Electron 子进程环境移除 Wayland socket 及其他显示提示。在 Linux 有 `DISPLAY` 时加 `--ozone-platform=x11`。C01 的 `openApp` 和已有 `withTaskCodex` 共用该方法。C01 仍使用自己的配置目录、运行目录以及原有验收断言。[共享夹具](/home/wta/projects/huhu-program-work/tests/e2e/helpers/launch.ts:61) · [Codex 夹具](/home/wta/projects/huhu-program-work/tests/e2e/helpers/task-codex.ts:97) · [C01](/home/wta/projects/huhu-program-work/tests/e2e/workflows/task-journey.spec.ts:234)

## T7.2 AU13

- 两个 Playwright 产物均已核对。test.trace 中手动运行、无派遣及同意图重交断言先通过。开始轮询约 19.1 秒后，按规则 ID 和准确的 `scheduledFor` 已找到发生，但 `processed` 为 0，直到 30 秒截止。该数字是最终受理项数。trace 未保存 `Evaluate` 的结果明细，因此跳过原因由夹具、源码路径和已有引擎单测共同判定。[错误上下文](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/task-journey/workflows-task-journey-T7--87473-手动运行共享-Tasks-派遣，待处理可定位受阻子运行/error-context.md) · [trace](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/task-journey/workflows-task-journey-T7--87473-手动运行共享-Tasks-派遣，待处理可定位受阻子运行/trace.zip) · [发生投影](/home/wta/projects/huhu-program-work/plugins/automations/src/engine/task-scan-occurrences.ts:237)
- 旧夹具选择不存在的会话。804aa80b 的扫描准入按 S6 在冻结前核实既有目标。Tasks 查不到这一会话时返回 `session_unavailable`，Automations 记为 `session-unavailable`，跳过且不创建派遣。使用同一排期找到了发生，故障与漏过时刻无关。失败也早于 Tasks 界面交互。沿用当前引擎准入、任务依赖及调度规则。[S6](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:63) · [扫描预检](/home/wta/projects/huhu-program-work/plugins/automations/src/engine/service.ts:409) · [目标判定](/home/wta/projects/huhu-program-work/plugins/tasks/src/engine/agent-dispatch-executor.ts:142)
- 用两条任务区分受理前跳过和受理后受阻。保留原缺失会话任务，验证 `session-unavailable`、无派遣且无替代会话。另一条使用可检测的受控 Codex 和不受其受控启动支持的额外参数，先断言目标报告 `provider_acceptance_unavailable`，再验证它按排期恰好产生一次受理，并以 `target_unsupported` 受阻。继续检查人工提前运行的 0 次派遣及意图重交、受理关联的原 taskId、dispatchId、runId、手动完成，以及自动化「待处理」仍可定位「无法派遣」子运行。要求零模型请求且不创建新会话。T7.2 现使用与其他任务旅程相同的 Linux 受控 Codex 夹具，运行需配置 `HUHU_CODEX_DISPATCH_BIN`。[T7.2](/home/wta/projects/huhu-program-work/tests/e2e/workflows/task-journey.spec.ts:74) · [受控启动约束](/home/wta/projects/huhu-program-work/plugins/homecli/src/engine/codex-dispatch.ts:230)

## 验证

- 按共享锁逐个运行 `plugins/automations/test/task-scan-occurrences.test.ts`，54 项通过，覆盖实际调度、原目标冻结与复核、已受理但阻塞的发生待处理投影。
- 按共享锁运行 `plugins/tasks/test/agent-dispatch-executor.test.ts`，4 项通过，覆盖原会话结束与不可核实的区别、保持原目标与输入凭据。
- Node 定向探针通过，验证私有运行目录的 X11 参数、Wayland 环境剥离和无 DISPLAY 时的处理。格式和 `git diff --check` 通过。
- 未运行 E2E、构建、lint、knip，未提交。受控 Codex 的实机启动、定时受理和待处理界面仍待 Lead 复验。

## Lead 重跑

`pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g 'T7\.2 AU13 Linux|C01 任务编辑器直接恢复'`

两个用例使用已配置的受控 Codex。C01 运行检查应先越过 Electron 启动，再继续原有持久历史和问答断言。T7.2 保持 30 秒的定时发生轮询判据。[Pass 7 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/task-journey.log)

### Modern Web Guidance

我检索了可访问性指南，核对了待处理筛选的原生 combobox 和语义按钮定位。此票调整测试夹具，沿用已验收的界面控件。
