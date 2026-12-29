# Android 与现有 HUHU 宿主如何协作

## 已有实现与接入位置

在产品基线 `8a90cb28b` 核过以下实现。没有 `apps/android`、`apps/relay`、`packages/relay-e2e` 或 `plugins/remote-access`。以下新增路径均为规划。

| 现有位置 | 沿用的行为 | 本批补充 |
| --- | --- | --- |
| `packages/contracts/src/builtin-plugin-meta.ts`、`apps/engine/src/builtin-engine-registry.ts`、`packages/workbench-app/src/builtin-ui-registry.ts` | 以实际插件 ID 作索引，第三个参数是 keepAlive，启用后按 vault-open 激活 | 增加 `"remote-access": builtin("remote-access", false, "on-demand", [], "remote-")` 和两份对应登记，显式启用后随 Vault 生效 |
| `apps/engine/src/boot-transport.ts`、`public-host.ts`、`packages/kernel/src/gateway-tokens.ts` | 网页密钥的 `authenticateKey` 已返回单键 signal，MCP 有独立生命周期 | 新增受限设备主体、按设备撤销和内核 `RemoteIngressPort`。网页密钥、外部工具密钥和任务 bearer 都不能兑换设备身份 |
| `packages/kernel/src/server/{capability-http,transfer-http,ws-workbench,ws-events}.ts`、`plugins/homecli/src/engine/public-terminal-access.ts` | 既有调用、转移句柄、事件过滤、epoch/seq 和终端授权 | 解密后只转给白名单内的同一业务处理器，按授权重检。不得代理任意 URL、伪造本地头或把移动端提升为桌面主体 |
| `apps/desktop/src/main/{index,engine-supervisor}.ts` | 关闭前先冲刷待保存编辑，显式退出停止 Engine，已有窗口恢复流程 | 可选托盘驻留，宿主仍持有 supervisor，重开复用同一 Engine。取消关闭、明确退出、切库与崩溃重试各自处理 |
| `packages/workbench/src/settings/HostAccessPage.tsx`、`packages/workbench/src/health/HealthModule.tsx` | 原网页地址设置、现有健康面板 | 配对入口独立，停用可见原因，诊断只展示脱敏结果。C0 的网页监听、SSH 侧栏与 C1 的机器注册不写配对状态 |

## 多端复用台账

均为源码核对。链接固定到本次采用的提交，未运行这些项目。来源里的历史格式、更新通道和直接控制系统的能力不进入 HUHU。

| 来源及定位 | 已核对的机制 | 取用位置和差异 |
| --- | --- | --- |
| Alma [TS 会话](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/shared/lib/relayE2E/session.ts)、[帧](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/shared/lib/relayE2E/frames.ts)、[Go 应答器](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/server-go/internal/mobilerelay/responder.go)、[窗口](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/server-go/internal/mobilerelay/window.go) | 不同语言在帧、握手、取消及字节确认处衔接 | T01–03 以 WebCrypto 与平台密码库实现。分离外层路由和内层调用，冻结字节样本，复用 HUHU 权限校验 |
| Alma [桌面 sidecar](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/desktop-native/internal/sidecar/sidecar.go)、[iOS Backend](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/ios-native/Alma/Networking/Backend.swift)、[Android Backend](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/android-native/app/src/main/java/me/yetone/alma/networking/Backend.kt) | 宿主生命周期与移动连接分开，移动抽象包含 request、stream、socket、shutdown | T04 保留 Electron supervisor。T05/06 在 Kotlin 实现端口，取消旧会话使用 `BackendShutDown`，不引入 Go 或 Swift |
| Alma [链接和配对](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/android-native/app/src/main/java/me/yetone/alma/pairing/PairingLink.kt)、[在线探测](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/android-native/app/src/main/java/me/yetone/alma/pairing/PairingPresence.kt)、[按配对隔离](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/android-native/app/src/main/java/me/yetone/alma/support/PairingScoped.kt) | 解析、重复配对处理、Online/Offline/未知、每机 outbox | T05 只接受本版二维码或手填邀请，证实同主机同库才提供替换，关联旧主机不覆盖其他库 |
| Alma [RelayTunnel](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/android-native/app/src/main/java/me/yetone/alma/relay/RelayTunnel.kt)、[RouteChoice](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/android-native/app/src/main/java/me/yetone/alma/relay/RouteChoice.kt)、[HedgedDial](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/android-native/app/src/main/java/me/yetone/alma/relay/HedgedDial.kt)、[RouteChoiceTest](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/android-native/app/src/test/java/me/yetone/alma/relay/RouteChoiceTest.kt) | 明确连接状态、1.3 滞回、慢拨号竞速与可确定的测试 | T06/T09 用可注入时钟与路由样本，失败回已认证中继，切路不重发写入 |
| Alma [共享账本](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/shared/lib/threadStateLedger.ts)、[iOS 账本](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/ios-native/Alma/Chat/ThreadLedger.swift)、[Android 账本](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/android-native/app/src/main/java/me/yetone/alma/chat/ThreadLedger.kt) | 保护实时更新、保留删除标记、合并过期快照 | T06 先按 HUHU epoch/seq 和对象版本合并，再做帧内视觉合并，时间戳不能决定跨机新旧 |
| Orbis [多机决定](https://github.com/WGooold/Orbis/blob/4382389ed37297990883d919ba39b4a21ad50cc5/docs/adr/0030-multi-host-mobile-connections.md)、[HostPairingStore](https://github.com/WGooold/Orbis/blob/4382389ed37297990883d919ba39b4a21ad50cc5/android/app/src/main/java/com/orbising/orbis/HostPairing.kt)、[HostConnection](https://github.com/WGooold/Orbis/blob/4382389ed37297990883d919ba39b4a21ad50cc5/android/app/src/main/java/com/orbising/orbis/HostConnection.kt) | 配对与活动连接分离，同 sessionId 可属于不同主机 | T05/06 以主机、库、设备、会话分区。借用连接归属，非当前机仅查在线态，控制时显式切机 |
| Orbis [扫码与手输](https://github.com/WGooold/Orbis/blob/4382389ed37297990883d919ba39b4a21ad50cc5/android/app/src/main/java/com/orbising/orbis/QrPairing.kt)、[弱网与历史](https://github.com/WGooold/Orbis/blob/4382389ed37297990883d919ba39b4a21ad50cc5/docs/adr/0060-mobile-relay-history-performance.md)、[RemoteViewModel](https://github.com/WGooold/Orbis/blob/4382389ed37297990883d919ba39b4a21ad50cc5/android/app/src/main/java/com/orbising/orbis/RemoteViewModel.kt) | 相机失败有恢复入口，首页摘要独立于整段转录 | T05/T07 先显示主机与待办摘要，展开才加载授权会话尾页。禁用相机仍能粘贴，空态、拒绝与离线分开 |
| Orbis [PendingSends](https://github.com/WGooold/Orbis/blob/4382389ed37297990883d919ba39b4a21ad50cc5/android/app/src/main/java/com/orbising/orbis/PendingSends.kt)、[PendingSendsTest](https://github.com/WGooold/Orbis/blob/4382389ed37297990883d919ba39b4a21ad50cc5/android/app/src/test/java/com/orbising/orbis/PendingSendsTest.kt) | 区分排队、已接受、失败和未确认，等权威记录去重 | T07/T08 关联 `dispatchId`、`intentKey` 与真实回执。断网留草稿，空队列不代表失败；没有回执的终端字节不自动补发 |

## 连接与状态

1. 管理者显式启用，按库生成随机路由标识。中继登记须认证且按中继源隔离凭据。短时邀请仅在本地显示一次，含版本、目标中继、主机、库、随机邀请 ID、有效期和一次性配对材料。链接不自动打开外站，不写分析、剪贴板历史或日志。手机预览主机和库，宿主核对设备与范围后原子消费邀请。每台设备拥有独立的长期绑定。失败不替换原绑定。
2. 每条连接都要认证，包括局域网。复用成熟库、Alma 的 P-256/HKDF-SHA256/AES-GCM 互通思路和双向确认，分方向独立密钥与序号，输入采用版本化定长或长度前缀编码。密钥确认绑定两端身份、库、设备和本次挑战。复连不能复用密钥与计数器组合。只有双端仍持有同一会话且水位连续时才停车续流，其他情形重新认证、补快照、按业务键查回执。独立撤销证明使用设备可验证的宿主签名及本次挑战，清除设备密钥后无须保留旧共享秘密。只有可信撤销才删除本地绑定或停连，普通断网可重试。
3. 中继只需要路由、房间和连接元数据、长度、时序及不透明载荷。房间可存短期重连状态，不持久化正文、凭据或用户目录。鉴权后由宿主把 `principal + vaultId + keyId + signal` 以进程内上下文传给受限入口，拒绝外部身份头和任意转发。撤销后取消在途调用和订阅，已提交写入仍以原键对账。
4. Android 通过 `PairingStore → HostSession → Backend → StateMergeLedger → ViewModel → Compose` 订阅。切机先递增 generation，撤订旧流，取消任务并归还终端尺寸，再切换投影。重连或前台恢复先核对权限、事件水位和回执，再允许写入。切换资料库、插件停用、设备撤销都清空对应内存敏感信息。
5. 设备凭据由 [Android Keystore](https://developer.android.com/privacy-and-security/keystore) 保护的本机密钥封装，不随备份迁移；存储接口、扫码、时钟、网络回调、生命周期与 UI 都可替换为测试实现。[本地 JVM 测试](https://developer.android.com/training/testing/local-tests)能覆盖状态与互通规则。相机、系统密钥硬件、Doze、真实网络切换和触控体验保留为未实测。

## 原型与实现边界

[双端原型](prototype/index.html)的 `hostPanel`、`phonePanel`、`.phone` 和 `remoteAction` 覆盖邀请、只读、撤销、切机、异常回查与恢复，详见[确认记录](prototype-review.md)。演示使用固定数据，不能当成协议、后台服务或 Android 运行结果。

## 协作状态由宿主裁剪

现有 `public-terminal-access.ts` 只认原网页启动者和当前主体信号，不能假设已支持任意手机观察本机终端。T03 补充独立设备范围校验，保留现有 Web 拒绝路径。T07 使用 C1.05 的会话代际、原问题和控制租约，加上 C1.06 的只读投影。先验证设备，再过滤会话与主题，最后建立展示顺序。T08 用 C4.03 的原任务事件处理已关联追问。隧道传输序号、Core 事件序号、主题读取版本与业务意图各自核对，任何一项确认都不能代替业务回执。与[设备操作矩阵](spec.md#r4-协作现场和同题答复)使用同一份脱敏样本。
