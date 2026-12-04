# 12 homecli 面板、历史、输出与回收的验收记录

已验证优化。2,500 条会话记录上的 1/4/8 点查可分别从 23.344/94.756/185.110 ms 降至 1.081/4.065/8.071 ms。Lead 已在阶段二候选复测，见文末。

- 一次成功点查仍枚举会话目录，JSON 解析由 N 次降为 1。缺失目标为 0 次。文件名与记录身份、Vault/机器、原进程代次及观察者输入权沿用原验证。评论在途检查保留独立读取。
- 改动为 `plugins/homecli/src/engine/{sessions,terminal-bridge}.ts` 和 `plugins/homecli/test/{sessions,terminal-bridge}.test.ts`。新增错名、跨 Vault、损坏和磁盘刷新用例。
- `sessions.test.ts` 61 通过、1 跳过，`terminal-bridge.test.ts` 4 通过。A/A 与 A/B 各 15 对，完整范围见 `homecli-aa.json`、`homecli-ab.json`。桌面慢消费者、10 MiB、冷暖首屏、关闭重连和整树 PSS/FD 需 Lead 在同版成品上补采。
- 原件目录为 `/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t298/`。
- HC 0.1.22 隔离小夹具的 Core 冷/暖查询 20.179 / 2.924 ms，6 个输入回显核对成功，套接字路径和工作进程在收尾消失。原件为 `homecli-hc-smoke.json`。
- 基线为候选 5 `d9b3eb9a`。本票被测源码与候选 4 `dd60c31b` 相同，后者可用于重放局部对照。

[实施票](../tasks/12-homecli.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

## Lead 阶段二候选复测（2026-12-04）

同一探针在候选检出复测：2,500 条会话 1/4/8 点查中位 23.8/86.1/161.8 → 1.19/3.83/7.45 ms（约 20–22×）。完整套件含 homecli 的 E2E 与包内验收通过。[21 结算](21-integration.md)
