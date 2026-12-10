# Core 真实运行回归交付

t2fv / task01.md，交 Lead t2dd。实施已提交，真实运行待 Lead 验证。分支 batch/seven-core-regressions，提交 5ea5d480e84a048479e2f7355e0327932c5e7bcc，工作树干净。

- 冻结版本 d8b019199 的六处失败来自宿主 hc 0.1.22 与锁定测试制品 0.1.19 不匹配。涉及 Engine 的 codex-dispatch、task-dispatch，HomeCLI 的 launch、native-stop 和 native-receipts 中两例。HomeCLI 的 dispatch 另有第七处相同版本校验，此前在更早的断言失败。留存 ELF 的 --version 实测为 hc 0.1.19，SHA-256 为 d408197a6b85af97b2fe93a10e6f4bee18d3a654307db94df2b35aea277c466f，与归档 W-linux-native-execution.md 一致。沿用该锁定制品，宿主 hc 仍可作日常调度。
- native-receipts 的 HTTP MCP 时间线已经有两条记录。任务创建的 originOf 使用 MCP 会话标记，tasks.reply 通过 responseActor 记录调用身份 http，responseCommentActor 将它写为作者。原测试把创建来源用作回复作者。现轮询至两条记录后逐字段核对，CLI 作者为 cli、HTTP MCP 作者为 http。原生回答、执行绑定、ACK 数量与同 Core 会话检查均保留。
- b86358598 的 dispatch.live 第 186 行失败原因是夹具只注册 HomeCLI。生产 HomeCLI 在最终写入前查询 Tasks 提供的 taskFinalDispatchAdmission，服务缺失时拒绝写入。夹具现在注册 Tasks 侧服务，按夹具已签发的 dispatchId、taskId、runId、attempt 核对授权。原测试仍要求真实 Core 写入、独立 provider 证据和竞争时的排他性。
- 已做静态核对与 git diff --check。Codex ELF 校验为 880819aab735adcf16f36cd628940b9f1e652a36c01d10a5d32f83cc84902971，与锁定 0.170.0 一致。本票没有单测时段，未运行 Vitest、类型检查或 E2E，三类问题的修后运行结果待验。

## Lead 定向验证

从集成检出根目录，在既定隔离环境与验证时段中逐文件运行。以下命令中的 HUHU_AGENT_LAUNCH_TEST_BIN 专用于隔离测试。冻结脚本原本将它重新赋为宿主 hc，运行全量时也须修正该赋值。Codex 保留原固定 ELF 与回环 fixture。

```bash
export HUHU_AGENT_LAUNCH_TEST_BIN=/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/03-host-runtime/former-test-resource/linux-x64/herdr-core
export HUHU_CODEX_NATIVE_TEST_BIN=/home/wta/projects/huhu/temp/dev/codex-0.170.0/codex-x86_64-unknown-linux-musl
export HUHU_CODEX_DISPATCH_BIN="$HUHU_CODEX_NATIVE_TEST_BIN"
for spec in plugins/homecli/test/{dispatch,native-receipts,launch,native-stop}.live.test.ts apps/engine/test/{task-dispatch,codex-dispatch}.live.test.ts; do
  pnpm exec vitest run "$spec" || break
done
```
