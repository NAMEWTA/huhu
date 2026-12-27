# 06 Android 隧道、前后台恢复与状态合并

[行为规格](../spec.md) · [接入与复用](../design.md) · [顺序与测试口径](../plan.md)

范围为 R2/R4，#1–5、7–9。直接依赖为 [C5.05](05-android-pairing.md)、[C5.02](02-stateless-relay-server-cf-and-node.md)。05 和 02 共用 01 的帧样本。用固定样本完成本机测试，真实接入另等 03。

## 文件与职责

新增 `relay/{RelayTunnel,InnerFrame,RelayCrypto,Window}.kt`、`network/{Backend,HostSession,HostPool}.kt` 与 `state/{StateMergeLedger,EventCoalescer}.kt`。读取 T01 的同一套样本，采用平台密码库与 WebSocket 适配。

实现 request、stream、socket、shutdown。切机令旧 generation 失效，切后台冻结写入并归还租约。恢复先验权，再核对 epoch/seq、删除标记和回执。在途取消仍确认字节，传输与控制流分别调度。

## 验收

- [ ] 双向帧对照、错误确认拒绝、5 秒续接和 31 秒重建、8 MiB 溢出、同名跨机、晚到 2 秒的快照与重放删除均有断言。后台返回没有重复订阅。
- [ ] 用受控网络、时钟和存储替身跑下列本地单测，Android 无真机或模拟器要求，保留未覆盖的系统集成风险。

拟新增或扩展的定向入口，分别执行。

- `./gradlew :app:testDebugUnitTest --tests "*.RelayInteropTest"`
- `./gradlew :app:testDebugUnitTest --tests "*.StateMergeLedgerTest"`
- `./gradlew :app:testDebugUnitTest --tests "*.HostSessionTest"`
