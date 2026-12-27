# 独立内置插件 `plugins/remote-access`（1对1 零信任 E2E 加密中继）、Engine 常驻守护与四端薄客户端底座规格（C5）

## 问题

当前 Huhu 的远程访问仅靠局域网明文 HTTP 或用户手动配置公网域名 + Nginx HTTPS，门槛极高；桌面端关闭主窗口会连带停止 Engine，导致后台自动化与跨端访问中断；前端缺少面向弱网并发的客户端状态合并账本与正式 `ClientHostAdapter` 能力分层；桌面三端打包矩阵与启动环境自检亦未完备。

## 目标体验

- **零配置扫码即连、绝对零明文**：在桌面「设置 → 远程访问」或无头 Linux Server 终端一键生成单设备配对二维码/链接；另一台电脑（或未来 Android App）扫码或粘贴链接后，无需任何路由器端口映射或域名证书，即可穿透 NAT 安全访问全部 HTTP `/api/v1/call`、大文件 `/transfer`、`/ws/events` 与 `/ws/terminal`。
- **智能就近直连 + 弱网不掉线**：同局域网自动走 1–3ms LAN 直连（仍走同一套 E2E 加密！），装有 Tailscale/Mesh VPN 时按 `1.3×` 滞回测速优选更低延迟路径，离开局域网自动无缝落回 E2E 中继或 STUN UDP 打洞；中继 5 秒闪断靠 30 秒停车续传全程无感；大文件下载绝不卡死聊天与任务点击。
- **一设备一 Key 精准控权**：任意单台丢失设备可一键撤销并瞬间断流，其余设备零影响；桌面支持托盘常驻轻量 Engine Daemon，且启动页支持直接作为薄客户端连接远端主 Vault 或同时纳管多台电脑。

## 来源与约束

- 用户 2026-12-27 需求：结合 `alma-remote-access-relay` 与 `huhu-vs-alma-architecture` 设计完整重构方案，零历史兼容，严守 Huhu 架构规范。
- 参考源码（固定提交）：Alma `df7b74cbd`（`shared/lib/relayE2E/{crypto,frames}.ts`、`server-go/internal/mobilerelay/{client,responder,tunnel,window,rtcdirect,phoneproof}.go`、`electron/lan-direct-server.ts`、`relay-server/cloudflare/wrangler.jsonc`、`shared/lib/threadStateLedger.ts`、`desktop-native/internal/sidecar/sidecar.go`、`postmortem/{155,266,267,298,372,477,553}`）。
- 架构红线：保留本地文件夹 Vault、Electron/React 工作台与 Node 24 Engine（禁止引入破坏 `npmRebuild: false` 的原生 C++ 扩展）；严禁在中继或日志中留存任何业务明文或 `pairSecret`；遵循 `design-system.md` 并对新配对/诊断 UI 先经 `dev-prototype` 确认。

## 影响关系

- **新增包、插件与应用**：`packages/relay-e2e`（纯 WebCrypto 同构包）、`apps/relay`（CF Workers `TunnelDO` + 自托管 Node）、**`plugins/remote-access`**（独立内置插件，`@huhu/plugin-remote-access`，`id: "remote-access"`，`cssPrefix: "remote-"`，`defaultEnabled: false`，承载 Tunnel Agent/Responder、LAN `:23019`、WebRTC STUN 与配对/诊断 UI）。
- **改动核心**：`packages/kernel`（新增最小槽位 `RemoteIngressPort` 复用 `GatewayTokens`）、`packages/contracts/src/builtin-plugin-meta.ts`（登记 `remote-access`）、`apps/engine`（装配 `RemoteIngressPort` 与 `builtinEngineRegistry.remoteAccess`）、`apps/desktop`（托盘常驻 Daemon / `shell-path` / Windows 防火墙 / 远程 Vault 启动入口 / `electron-builder.yml` 矩阵）、`packages/workbench`（`ClientHostAdapter` / `StateMergeLedger` / `EventCoalescer` / `HostPool`）、`apps/cli`（`huhu pairing create/list/revoke`）。

## 场景与行为契约

### 场景 1：独立内置插件启停边界、一设备一 Key 零信任 E2E 握手与防 MITM / 防伪造吊销
- 条件：新建 Vault 默认 `plugins/remote-access` 停用；用户显式启用后生成 `huhu://connect?u=...&h=<hostRoutingId>&kid=<keyId>&k=<pairSecret>&v=<vaultId>&e2e=1`，客户端通过中继连接 `/c/<hostRoutingId>/__huhu_e2e__`。
- 行为：核验插件停用态的零网络占用；启用后完成三步 ECDH P-256 + HKDF-SHA256 + AES-256-GCM 握手；测试中继抓包、篡改公钥/密文、单设备撤销与再次停用插件。
- 结果：
  1. `plugins/remote-access` 停用时，Engine 零中继外连 Socket、零 `:23019` 端口监听、零 STUN 探测；再次停用时 `ctx.effect()` 瞬间释放所有隧道与监听端口；
  2. 启用后中继全程仅见 `hostRoutingId`/`hostHash` 与不透明密文字节，**零业务路径、零 Header、零正文、零 `pairSecret`**；
  3. 中继替换 `epk` 或篡改 1 bit 密文时，双方必在常量时间确认标签（`cr`/`ci`）或 AEAD 解密阶段立即失败断开；
  4. 撤销单台设备 `keyId` 后，绑定到该 `keyId` 的 `AbortSignal` 瞬间撕毁其活跃 E2E 隧道与所有复用 WS，重连时收到带 `HMAC-SHA256(oldSecret, "huhu-key-revoked" || n_i)` 签名的吊销证明后停连提示重新配对；恶心中继自行伪造的吊销帧被客户端拒信；同一主机的其他设备隧道零中断。

### 场景 2：高可靠隧道复用、BBR 动态流控与 30 秒无损停车续传
- 条件：客户端经 E2E 隧道同时发起 10 MB `/transfer` 大文件下载、多条 `POST /api/v1/call`（带 `idempotencyKey`）与 `/ws/events` 订阅；期间模拟弱网限速、取消下载、5 秒中继断链与双机同码互顶。
- 行为：运行上述故障注入场景。
- 结果：
  1. **防饿死与防窗口泄漏**：10 MB 下载限速 100 KB/s 时，并发普通 `/api/v1/call` 在 `< 500ms` 内返回；连续取消 20 次下载，`hrack` 照常计入在途取消字节，下载窗口零泄漏；单消息超过 `32 MiB - 64 KiB` 被截断/分片保护，绝不触发中继 `1009` 断全机；
  2. **30 秒停车续传与双路竞速**：桌面↔中继断连 5 秒期间，支持 `so: 1` 的在线隧道进入 `parked` 停车区（缓冲上限 8 MiB，首重拨 75ms，退避封顶 4s，3.5s 双路 Hedged Dial 竞速），恢复后经 `register.resume` + `sync` 校验无丢帧，大下载与 `/ws/events` 零报错续完；
  3. **背压感知心跳与 `4000` 仲裁**：出站缓冲 `> 0` 时容忍最多 `9 × 10s = 90s` 防反压重连风暴；双桌面持同 `hostHash` 上线时，旧桌面收到 `4000 Replaced` 立即停手进入 `replaced` 态（10s 内零自动重连，PM-266）；
  4. **本地防伪头**：Engine Responder 解密后先剥离外部伪造的 `X-Huhu-Remote-Proof`，再注入本进程 24B 随机私钥头转发给本地 Engine。

### 场景 3：四级自适应直连与零握手在线探活
- 条件：桌面端挂载真实物理网卡与 VMware/Docker/WSL/Clash TUN 虚拟网卡，同时具备 Tailscale/Mesh VPN，客户端处于局域网或外部网络。
- 行为：客户端经隧道请求 `GET /__huhu_lan__` 并评估直连切换，在设备列表执行 `GET /c/<hostRoutingId>/__huhu_presence__`。
- 结果：
  1. 虚拟网卡被黑名单过滤，Mesh VPN 仅按子网掩码 `<= /24` 识别，避免手机代理抢答假私网 IP；
  2. LAN 可达时自动升至 `ws://<lan-ip>:23019/__huhu_e2e__`（同一 E2E 握手）；Tailscale/Mesh 仅在 `directRtt <= relayRtt` 时切入，仅在 `directRtt > 1.3 × relayRtt` 时切回中继（防抖滞回）；可选 WebRTC DataChannel STUN UDP 打洞（无 TURN，16 KiB 分片）打通且不慢于中继时无缝切换；
  3. 离线设备在 `/__huhu_presence__` 返回 `502 + x-huhu-tunnel-offline: 1` 标灰点，在线返回非离线响应标绿点，零 ECDH 握手开销；中继凭据按中继 URL 独立存储，切换自建中继绝不把官方密钥错发给陌生服务（PM-553）。

### 场景 4：Engine 托盘常驻 Daemon 与薄客户端多机管控
- 条件：用户在 Mac/Windows/Linux 桌面开启「关闭窗口时后台保持 Engine 常驻」，或在另一台电脑的桌面启动页选择「连接远程 Vault」。
- 行为：关闭主窗口后从另一台设备访问；切换多机焦点并模拟旧机晚到 2 秒的 HTTP 响应与高频 WS 流。
- 结果：
  1. 关闭 Electron 主窗口后渲染进程释放，轻量 Node Engine 后台常驻并维持 E2E 隧道、自动化与 CLI 可用；桌面启动自动补齐 login shell `PATH`（macOS/Linux）、绑定 Windows Job Object，并提供 Windows Defender `LocalSubnet` 一键放行按钮；无头 Linux Server 在 `/__huhu_health__` 自报 `display: false`；
  2. `ClientHostAdapter` 清晰分层（Core / Mobile / Desktop-only）取代全部散落 `window.huhuHost`，浏览器/远程模式优雅降级零报错；
  3. 切机时旧主机调用 `shutdown()`，晚到 2 秒的响应被 `BackendShutDown` 拦截绝不污染新主机视图；同一主机内晚于实时 WS 水位线的旧 HTTP 快照遵循 `StateMergeLedger`（Recency Fence + Tombstone + Merge-only）绝不覆盖最新状态（PM-155）；高频事件经 16ms/33ms `EventCoalescer` 合并节流；
  4. 健康中心新增「连接路由诊断」面板（展示当前路由、RTT、握手切换日志与已配对设备一键撤销）。

### 场景 5：桌面三端构建矩阵与产物自检
- 条件：CI 或发布前执行桌面三端打包。
- 行为：检查目标架构与运行打包后 `--self-test`。
- 结果：`electron-builder.yml` 补齐 `win (x64/arm64)`、`mac (arm64/x64)`、`linux (x64/arm64: AppImage/deb/rpm)` 与增量更新配置框架，打包脚本执行二进制校验与 `--self-test` 冒烟（临时目录起 Engine → `/healthz` & `/readyz` → 核心能力调用 → 优雅退出）。

## 验收

- [ ] `plugins/remote-access` 默认关闭（`defaultEnabled: false`），停用时零外连与零端口监听；运行时停用瞬间断开全部活跃远程隧道；其全部 `remoteAccess.*` 能力仅注册在左轨 `WorkbenchRegistry`。
- [ ] **10 条硬性 E2E 安全与弱网自动化测试 100% 通过**：① 中继抓包零明文；② 篡改公钥/密文必失败；③ 单设备 `keyId` 撤权秒断 + 防伪造 `key-revoked` 证明 + 他机零影响；④ 双机 `4000` 顶替 10s 零重连；⑤ 5s 断链 `so:1` 30s 停车无感续传；⑥ 断网重发带 `idempotencyKey` 仅执行一次；⑦ 慢下载（100KB/s 10MB）并发普通调用 `< 500ms`；⑧ 连续取消 20 次下载 `hrack` 无窗口泄漏；⑨ 切机延迟响应被 `BackendShutDown` 拦截；⑩ 虚拟网卡/代理干扰下精准选中真实物理网卡。
- [ ] `apps/relay` 在自托管 Node 模式与 Cloudflare Workers `Miniflare`/本地运行测试中均通过注册、转发、`4000`、`resume` 与 `/__huhu_presence__` 验收。
- [ ] 桌面托盘常驻模式、启动页直连远程 Engine、`ClientHostAdapter` 无桌面宿主降级与 `StateMergeLedger` 乱序合并单测全部通过。
- [ ] 远程访问二维码配对页与连接路由诊断页通过 `check-ui-authors`、确认原型核对与四主题×三密度视觉检查。
- [ ] 打包脚本 `--self-test` 冒烟在当前宿主平台实际运行通过，缺失签名证书的平台明确标明环境限制而不伪造通过。

## 实现决定

- `packages/relay-e2e` 严格零 Node 专有依赖（全部用标准 `globalThis.crypto.subtle`、`CompressionStream`/纯 JS deflate、`Uint8Array`），确保 Node 24、现代浏览器、Cloudflare Workers 以及未来移动端桥接逻辑可直接对齐。
- `plugins/remote-access` 在 `packages/contracts/src/builtin-plugin-meta.ts` 中注册为 `remoteAccess: builtin("remote-access", false, "on-demand", [], "remote-")`（全键按 `id: "remote-access"`），其 `tunnel-responder.ts` 通过内核 `RemoteIngressPort` 复用 `packages/kernel` 现有 `GatewayTokens` 与 `Principal` 鉴权管道，远程请求与本地授权模型 100% 一致；全部 `remoteAccess.*` 管理能力仅归左轨 `WorkbenchRegistry`，绝不进入外部 MCP 目录。
- 按中继 URL 分格保存自建/官方中继注册密钥（走 `moduleCredentialHost`），防 PM-553 凭据跨中继泄漏。

## 验证决定

- 真实入口：`packages/relay-e2e` 密码学/流控/弱网全套单测、`apps/relay` 本地真实 WebSocket 集成测试、`apps/engine` Tunnel Agent 端到端闭环测试、`packages/workbench` 账本/宿主降级测试与打包 `--self-test`。
- 环境限制：Cloudflare 线上边缘真实部署、Apple Notarization 公证、Windows Authenticode 代码签名与真实跨运营商双 NAT 打洞依赖外部环境与证书，本机以本地中继/网络仿真验证协议不变量，线上环境实测单独记录。

## UI（适用时）

- 新增「设置 → 远程访问（二维码配对、已配对设备列表与单设备撤销、自建中继配置、Windows 一键防火墙）」、「健康中心 → 连接路由诊断」与「桌面启动页 → 连接远程 Vault」。
- 实施 T04 UI 前必须先执行 `zh-modern-web-guidance` 并通过 `dev-prototype` 获得用户确认原型。

## 范围之外

- 不在 C5 内创建原生 Android APK 项目（`apps/android`）或远程屏幕视频流（`screenlive`）；C5 输出冻结的 `@huhu/relay-e2e` 协议规范与 `ClientHostAdapter` Mobile 分层作为下一阶段 Android 混合壳的直接输入。
- 不引入中心云端数据库同步 Vault。

## 待决问题

- WebRTC DataChannel（T05）在 Node 24 下若采用纯 TS 实现（如 `werift`）是否存在可接受的包体与稳定性权衡，或先作为可选实验开关默认关闭？实施 T05 前做一次轻量技术验证确认。

## 现状证据

- `apps/desktop/src/main/engine-supervisor.ts`：`EngineSupervisor`（`utilityProcess.fork` + `probeEngine(..., "attach")`）；观察于 `ea1aabcba`（2026-12-27）。
- `apps/engine/src/public-host.ts`、`packages/kernel/src/gateway-tokens.ts`、`packages/kernel/src/server/ws-workbench.ts`；观察于 `ea1aabcba`（2026-12-27）。
- `packages/workbench/src/settings/host.ts`、`apps/desktop/electron-builder.yml`；观察于 `ea1aabcba`（2026-12-27）。
