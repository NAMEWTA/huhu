# 07 Android 主机与 HomeCLI 会话控制

[行为规格](../spec.md) · [接入与复用](../design.md) · [顺序与测试口径](../plan.md)

范围为 R4，#6、9。直接依赖为 [C5.06](06-android-tunnel-state.md)、[C1.05](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md)、[C1.06](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/06-shared-topic-and-progress.md)。界面按[原型走查记录](../prototype-review.md)中对应场景确认后落地。

## 文件与职责

新增 `sessions/{SessionList,SessionScreen,SessionViewModel,TerminalLease}.kt`、`state/PendingSends.kt` 与主导航。调用宿主授权的工作台入口，手机不直连 hc。与 T08 共用待确认状态和原意图键。

按 `phonePanel` 切机、只读观察、发送、停止。先摘要后读尾页。保留草稿，发送后失联只能检查原记录，原始字节无回执时人工核对。

## 验收

- [ ] 只读或撤权后不能发送，停用不影响任务入口。键盘升降与失联释放尺寸，切机不串草稿或终端。重复确认折叠一次。
- [ ] 用受控网络、时钟和存储替身跑下列本地单测，Android 无真机或模拟器要求，保留未覆盖的系统集成风险。

拟新增或扩展的定向入口，分别执行。

- `./gradlew :app:testDebugUnitTest --tests "*.SessionViewModelTest"`
- `./gradlew :app:testDebugUnitTest --tests "*.PendingSendsTest"`

## 协作摘要

按[设备操作矩阵](../spec.md#r4-协作现场和同题答复)验证 C1.06 样本。只读用户不能借用尺寸、接管、编辑模式、查看未获权节点或审批。控制者离线、切后台和进程换代时释放租约。`SessionViewModelTest` 检查同名跨机与权限，`PendingSendsTest` 检查旧代未知输入不会重放。
