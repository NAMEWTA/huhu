# 08 真实终端输出、SSH 与自动化运行负载

待实施。按常见实际负载独立判断三个域是否需要改动，承接跨模块余下风险和保留结论。

**直接依赖**　[01 基线与不变量](01-baseline-and-invariants.md) 提供冻结的夹具、真实入口、资源预算、正确性对照与采样规则。跨 Change 的实际写入归属见[协调约定](../coordination.md)。

**责任与边界**　HC、SSH、Automations 各自核对本域事实，分别给出保留、补证或采纳结论。沿用唯一 HC 后端、SSH 通道和统一业务时钟。

**接手资料**　[研究取舍](../breakthrough.md) · [12 月 12 日样本](../research/2026-12-12.md) · [行为规格](../spec.md) · [验收协议](../validation.md) · [交接表](../coordination.md)

**当前判断**　旧 256 KiB 载荷按 128 B 回调拆分才得到 1,024.5× 累计前缀量。普通 16 KiB 单写对照未见此前缀。SSH 下载在 EOF 仍要比对整文件摘要。#24 到期查询已更新，旧的空查询计时失去可比性。

**实现与验证入口**　`packages/herdr-client/src/frames.ts`、`plugins/ssh/src/engine/sftp.ts`、`plugins/ssh/src/engine/workbench-downloads.ts`、`plugins/automations/src/engine/plan-scheduler.ts`、`plugins/automations/src/engine/plan-database.ts`。对照 `packages/herdr-client/test/frames.test.ts`、`plugins/ssh/test/candidate-perf.engine.test.ts`、`plugins/ssh/test/transfer-publication.test.ts`、`plugins/automations/test/plan-journal-recovery.test.ts` 与 `scripts/measure-automation-plans.sh`。

## 可观察的交付与验收

- [ ] 如已接入 [Wiki 08](../../feature_2026-12-12-markdown-wiki-memory/tasks/08-automation.md)，分开检查、归档、模型请求与业务回执，复验暂停、双门槛和重试。确认终端或 SSH 成本前核对[实包超时](../../process_2026-12-13-seven-integrated-verification/tasks/02-traces.md)的工作区状态，不能把等待超时直接归因于传输。
- [ ] HC 核对实机版本、数据与控制帧、回调分布、信用和剩余前缀。区分普通 16 KiB 数据和解码器 16 MiB 载荷上限。验任意拆头、跨帧、慢读、输入所有权、字节、顺序、退出、Engine 重启后同一 Core 与会话。保留普通环境变量和命令审批。
- [ ] SSH 分单跳和多跳，按链路及文件大小测连接、终端和 SFTP。计入背压、末页 `fileSha256`、下载方核验、取消与释放。覆盖同属性原地修改、错误、凭据范围、通道和隧道回收。单报网络下界与实际完成时间。
- [ ] Automations 复用 1,000 计划与 100,000 发生记录，分开准备、同步落盘、冷暖恢复、空闲唤醒与同槽高峰。先记录至少 30 分钟空闲，若跨时段才出现问题，再扩大观察窗。观察四条取候选路径、CPU、领取、P95 到期偏差和积压。覆盖时区、睡眠、暂停、停用、并发领取、重启和外部副作用未知，逐项对账。
- [ ] 分别登记业务频率、可省成本、失效输入和是否推进。无代表性瓶颈则保留当前路径。09 联验受影响的 Mail、Inbox、Ledger、Versioning 和 Safe，不能靠少传、漏执行或额外并发达标。

实际执行后的正式结论归 `evidences/08-terminal-ssh-and-automation.md`，逐次样本、追踪及故障夹具置于项目根 `temp/skills-hub/dev/2026-12-08-whole-system-performance/`。记录实测与未验证范围。
