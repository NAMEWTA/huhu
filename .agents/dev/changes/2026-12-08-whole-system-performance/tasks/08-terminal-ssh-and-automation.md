# 08 真实终端输出、SSH 与自动化运行负载

待实施。按常见实际负载独立判断三个域是否需要改动，承接跨模块余下风险和保留结论。

**直接依赖**　[01 基线与不变量](01-baseline-and-invariants.md) 提供冻结的夹具、真实入口、资源预算、正确性对照与采样规则。跨 Change 的实际写入归属见[协调约定](../coordination.md)。

**责任与边界**　各域拥有者各自核对基线；同一票统一记录三种结论。终端由 HC、SSH 连接由 SSH 插件、业务定时由 Automations 管理。

**接手资料**　[行为规格](../spec.md) · [验证与计量](../validation.md) · [前次实验与边界](../source/assessment.md) · [全局变更协调](../coordination.md)

**实现与验证入口**　`packages/herdr-client/src/frames.ts`、`plugins/automations/src/engine/plan-scheduler.ts`；可用入口 `packages/herdr-client/test/frames.test.ts`、`plugins/ssh/test/candidate-perf.engine.test.ts`、`plugins/automations/test/plan-journal-recovery.test.ts`。 启动时核对实际分支上的名称、调用方和已有覆盖。功能改动须同时验证真实使用入口与持久化副作用。

## 可观察的交付与验收

- [ ] HC 先抓真实客户端的帧长/分片数、控制与数据分别统计；普通 16 KiB 与极端分片分别测量。若进入候选，核对任意拆头/载荷、通道顺序、信用、限长、慢消费者和终端字节；沿用 HC 单层终端。
- [ ] SSH 单跳与多跳分别跑连接、终端和 SFTP；记录对端/网络、文件大小及传输率。发送方完成的界限含 EOF 校验、背压及失败反馈。复核下载取消、同属性原地修改、隧道/会话回收和凭证范围。
- [ ] Automations 采空闲长时与同槽到期高峰，分别取得唤醒、CPU、P95 到期偏差、积压和领取消除。覆盖休眠/时区、并发领取、来源停用及重启后副作用与三相账本一致。
- [ ] 三个域分别选择采样、保留或推进候选。压力上限只用于记录最坏条件；用真实负载占比与功能证据决定排期。复核 Mail/Inbox、Ledger/版本或保险箱在受影响宿主上的依赖由 09 联验。

实际执行后的正式结论归 `evidences/08-terminal-ssh-and-automation.md`，逐次样本、追踪及故障夹具置于项目根 `temp/dev/<本 Change 目录名>/`。记录实测与未验证范围。
