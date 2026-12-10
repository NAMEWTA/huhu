# task02 执行回执

本机默认 Core，t2dd 派发，t2fb 执行。实施交回，运行结果待 Lead 统一验收。

## 提交

工作树 seven-visual-matrix，分支 batch/seven-remaining-plan-scenarios。接票时合入 batch/seven-release 的 7e0e9c4c99f9ae46603651644f754257a8daabe8，提交 590d267d85a5f3c3b71242fc656d642ee6240a1e。改动限 apps/cli/test/engine-lifecycle.test.ts、tests/e2e/workflows/engine-lifecycle.spec.ts。工作树干净。

## 诊断与修正

- 04-plan-journeys.log 在收集阶段从 E2E spec 所在目录解析 tsx/cli 失败。改用 createRequire(cli) 从实际 apps/cli/src/bin.ts 所属包解析。主检出实际解析到仓库依赖 tsx@4.23.15 的 dist/cli.mjs，仍运行真实 CLI、Engine 和临时 Vault。
- 04-plan-apps-cli-test-engine-lifecycle.test.ts.log 的实际通知只有“在线”。#24 spec.md 的“宿主离线后恢复”“Tasks To Do 提醒”及 decisions.md D05 明确要求 Tasks 提醒过期记 missed，零次补发。Tasks 的 remind 动作继承 skip。PlanScheduler 读取当前 Vault 实例、机器范围的持久 next_at_ms；超过默认 1 秒心跳容差的旧槽走 outside-schedule-window，登记 missed，不派发。暂停的计划没有 next_at。关闭 Engine 与用户停用插件在 boot.ts 的 closing 标记及 automations 的 suspendSource 订阅中分开处理。现有失败日志没有导出发生表，单凭通知列表不能证明漏写或已经登记 missed。
- CLI 夹具明确在截止前停机，跨过心跳容差再开同一 Vault，核对端点、vaultId、原计划和修订、原排期、错过原因、实际执行时刻为空、发生详情无效果、通知列表与停机前一致。随后对同一个计划改期，在常驻 Engine 在线时读到唯一完成发生，并将真实通知 ID 与 domainRef、planId、occurrenceId 对账。再以临时模式重启，原历史、效果、通知数及暂停计划的状态与空历史必须保持。重复发送同一个创建意图也须回到同一计划。未改业务策略。
- 核查另两份 E2E 的当前输出。04-plan-journeys-results/.last-run.json 为 failed，failedTests 为空，合跑日志只有上述收集异常。本轮检查时共享验收目录尚无 HC 和 T3 用例级失败结果。已将候选 SHA 和这项限制回告 Lead；没有根据收集失败推断 HC/T3 的运行结论。

## 验证

两文件 oxfmt --check、git show --check 通过。主检出已有依赖的 Node 解析探针通过。Lead 旧日志中的 ACC-TK-07 及两条 F32 已通过，覆盖的场景与本次 CLI 夹具不同。

## 待 Lead 串行运行

本轮未分配 worker 测试时段，未运行单测、E2E 或构建。候选需要以下定向验证：

```sh
pnpm exec vitest run apps/cli/test/engine-lifecycle.test.ts
pnpm e2e tests/e2e/workflows/engine-lifecycle.spec.ts -g 'AW7 AU18'
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g '自动化中心切换 HC'
pnpm e2e tests/e2e/workflows/t3-ui-03-tables.spec.ts -g 'T3 双表|T3 DataTable'
```
