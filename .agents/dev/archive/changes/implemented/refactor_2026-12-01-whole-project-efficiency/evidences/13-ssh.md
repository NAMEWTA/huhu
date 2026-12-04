# 13 SSH 连接、可视输出、文件与监控的验收记录

有证据的保留。生产 SSH 路径保留原实现。四跳小夹具与同连接混合监控验证通过，分段下载的独立散列校验仍用于识别相同属性下的原地改写。Lead 已在阶段二候选复测，见文末。

- 分段下载 N 字节时，各页合计读取 N 字节，EOF 另读 N 字节独立计算整文件散列。相同属性下原地改写仍需该校验。每 Shell 64 KiB 回放预算，控制端高/低水位为 512/128 KiB。
- 改动为 `plugins/ssh/test/monitor.engine.test.ts` 和本验收记录。新增同一连接的持久与临时监控用例，核对暂停历史、最后观察者关闭和采样取消。`candidate-perf.engine.test.ts` 1 通过，`monitor.engine.test.ts` 9 通过，`web-journey.engine.test.ts` 1 通过。复跑日志为 `ssh-monitor-retry.log`。
- 四跳夹具在 4 个终端上验证慢观察与关停。连接中位 173.479 ms，3 次输入中位 11.229 ms，768 KiB 下载 438.304 ms。断连、取消、停用 300 ms 后进程套接字 FD 分别为 20/26/18。原件为 `ssh-smoke.json`。正式真实网络、大文件和全树 PSS 待 Lead 复测。热点测量若显示本地拼接或监控遍历进入关键路径，再评估不改变远端传输和授权的候选。
- 原件目录为 `/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t298/`。
- 基线为候选 5 `d9b3eb9a`。本票被测源码与候选 4 `dd60c31b` 相同，后者可用于重放局部对照。

[实施票](../tasks/13-ssh.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

## Lead 阶段二候选复测（2026-12-04）

生产路径保留原实现，新增监控用例在候选的完整 Vitest 中通过，SSH 包内验收通过。[21 结算](21-integration.md)
