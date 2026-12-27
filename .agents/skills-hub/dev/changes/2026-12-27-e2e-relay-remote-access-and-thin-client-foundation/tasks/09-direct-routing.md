# 09 局域网、Mesh 与 WebRTC 选路

[行为规格](../spec.md) · [接入与复用](../design.md) · [顺序与测试口径](../plan.md)

范围为 R2，#10。直接依赖为 [C5.03](03-device-authorization-and-remote-ingress.md)、[C5.06](06-android-tunnel-state.md)。界面按[原型走查记录](../prototype-review.md)中对应场景确认后落地。

## 文件与职责

新增 `plugins/remote-access/src/engine/{lan-direct,rtc-direct,route-diagnostics}.ts` 与 Android `relay/{RouteChoice,LanDirect,HedgedDial,RtcLink}.kt`。在 `docs/linux-server.md` 标出自托管与显式网络选项。宿主优先使用不引入 Electron 原生 ABI 的成熟 WebRTC 库。

路由先验身份再比时延，取消慢路并关闭资源。按 R2 滞回和分片。LAN 和 STUN 需用户允许，失败回同一加密中继，不能因换路放宽授权。

## 验收

- [ ] 虚拟接口、代理误判、阈值两侧、竞速双成功、STUN 失败、切网时撤权都通过固定样本验证。能读回诊断，未授权不监听。
- [ ] 用受控网络、时钟和存储替身跑下列本地单测，Android 无真机或模拟器要求，保留未覆盖的系统集成风险。

拟新增或扩展的定向入口，分别执行。

- `./gradlew :app:testDebugUnitTest --tests "*.RouteChoiceTest"`
- `./gradlew :app:testDebugUnitTest --tests "*.RtcChunksTest"`
- `pnpm exec vitest run plugins/remote-access/test/direct.test.ts`
