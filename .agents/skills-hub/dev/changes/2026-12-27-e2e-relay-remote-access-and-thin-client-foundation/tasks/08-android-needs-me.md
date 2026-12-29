# 08 Android 待处理、答复与交付确认

[行为规格](../spec.md) · [接入与复用](../design.md) · [顺序与测试口径](../plan.md)

范围为 R4，#6、9。直接依赖为 [C5.07](07-android-sessions.md)、[C4.03](../../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/03-omni-ingress-and-multica-inbox-engine.md)。界面按[原型走查记录](../prototype-review.md)中对应场景确认后落地。

## 文件与职责

新增 `tasks/{NeedsMeScreen,TaskDetail,TaskViewModel}.kt`。复用原 taskId、eventId、dispatchId、intentKey，绑定远端主体和当前库。增补 `docs/workbench.md` 的手机操作说明。

按 `phonePanel` 进入待处理，按源事件答复、执行获准动作、确认交付与撤销。已处理则刷新，插件停用只读。未确认写入在恢复后先取回执，成功才清草稿。

## 验收

- [ ] 问题、交付、失联、重复点击、桌面已处理、撤权和 8 秒撤销都有唯一结果。后台返回不重发，旧事件不重开任务。
- [ ] 用受控网络、时钟和存储替身跑下列本地单测，Android 无真机或模拟器要求，保留未覆盖的系统集成风险。

拟新增或扩展的定向入口，分别执行。

- `./gradlew :app:testDebugUnitTest --tests "*.TaskViewModelTest"`
- `./gradlew :app:testDebugUnitTest --tests "*.ReceiptReconcileTest"`

## 同一问题在两端出现

按[设备操作矩阵](../spec.md#r4-协作现场和同题答复)将已关联问题从会话页与待处理页定位到同一事件。`TaskViewModelTest` 验证只有受控业务追问能答，普通权限与登录不生成任务。`ReceiptReconcileTest` 验桌面先答、手机断线、下一问同文、更换设备和撤权。新问题不得继承旧答复，worker 报告不触发完成或确认。
