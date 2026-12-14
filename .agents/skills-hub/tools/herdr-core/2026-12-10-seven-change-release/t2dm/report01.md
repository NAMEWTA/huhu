# #24 04 任务派遣回执修复

执行结果为 done，交 Lead 验收。共享根为 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`，终端为 `t2dm`，派发单为 [task01.md](task01.md)，终稿为 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dm/report01.md`。业务验收由 Lead 记录到 [04-tasks-chain.md](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/evidences/04-tasks-chain.md)。

## 修复与证据

主检出提交 `6f6727156fcb583e028189106508318f9bbe9fcd` 只改动 [task-codex.ts](../../../../../../tests/e2e/helpers/task-codex.ts)。原夹具在没有显式 HC 路径时将命令名 `hc` 当成可执行文件路径传入。宿主对显式路径要求绝对路径。原始回执反复出现 `not_sent / launch_unverified`，隔离 Vault 中的会话记录在连接 Core 阶段失败，尚未创建启动尝试。修复复用 `candidateHostHc()` 发现并核验宿主可执行文件，将实际路径传给 Electron。缺少 HC 时，夹具在创建临时 Vault 前报告具体缺项。[失败枚举](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/dispatch-reason.ndjson)

## 验证

- 实施者运行 `/tmp/huhu-seven-run 12 pnpm exec vitest run plugins/tasks/test/automation-task-chain.test.ts`，9/9 通过。
- Lead 用原命令串行复跑 Linux Electron 的 `automation-tasks-chain.spec.ts`，3/3 通过，共 37.9 秒。完成的 To Do 零提醒，模板两个时隙各生成独立 Task 并沿原回执读取，跟进从原任务确认 dispatchId、runId 和原生会话。[复跑日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-chain-hc.log)

## 未运行的验证

本票未运行全仓单测、全量 E2E、类型检查或打包。批次整体验收由 Lead 安排。

Lead 已核对 6f672715 的改动和未设置 HC 覆盖时三例通过的 Linux Electron 结果，接受此修复。记录在 #24 的 evidences/04-tasks-chain.md。
