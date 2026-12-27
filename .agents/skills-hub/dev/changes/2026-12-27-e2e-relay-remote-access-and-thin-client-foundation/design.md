# 架构设计：独立内置插件 `plugins/remote-access`（1对1 零信任 E2E 加密中继）、Engine 常驻守护与四端薄客户端底座（C5）

## 问题

个人工作台的本地重服务端（`apps/engine`）默认隐藏在家庭 NAT / 运营商 CGNAT / 公司防火墙后，依赖手配 Nginx + 域名 + 证书严重阻断了跨网多端访问；同时桌面关窗即杀 Engine、前端缺少跨端弱网状态合并账本、`window.huhuHost` 分散耦合在业务代码里，都阻碍了 Mac / Windows / Linux / 未来 Android 四端的无缝协同。

我们的设计目标是在**不破坏 Huhu 本地文件夹 Vault 真相源、不放弃 Electron/React 与 Node 24 单一技术栈、不降低现有 `GatewayTokens` 权限粒度**的前提下，引入 Alma 经百起生产事故打磨的 1对1 零信任 E2E 隧道与薄客户端底座，并在关键安全点上超越 Alma（实现**一设备一独立配对 Key**）。

## 用法（调用者视角）

### 用法 1：服务端签发单设备配对链接（桌面二维码或无头 Linux CLI）

```bash
# 在常驻 Linux Server 或本机 Engine 上为新设备（如“小米手机”或“办公室 Mac”）签发独立配对 Key
huhu pairing create --name "office-mac" --relay https://relay.example.com --json
# 输出:
# {
#   "keyId": "key_01J...",
#   "uri": "huhu://connect?u=https%3A%2F%2Frelay.example.com&h=<hostRoutingId>&kid=key_01J...&k=<256bitSecret>&v=<vaultId>&e2e=1"
# }

# 丢失单台设备时秒级吊销，瞬间掐断该设备 E2E 隧道并签发吊销证明，其他已配对设备纹丝不动！
huhu access revoke key_01J...
```

### 用法 2：任意客户端（桌面薄端 / 未来 Android 壳 / CLI）透明调用远程 Engine

```ts
import { createAdaptiveTunnel, parsePairingUri } from "@huhu/relay-e2e";

const spec = parsePairingUri(uri);
const transport = createAdaptiveTunnel(spec, {
  // 自动在 LAN -> Tailscale/Mesh -> Public -> WebRTC STUN -> E2E Relay 间按 1.3x 滞回切换
  onRouteChanged: (route, rttMs) => diagnostics.record(route, rttMs),
});

// 业务层 100% 沿用现有 Huhu 协议，完全不知底层走了 LAN 还是 Cloudflare E2E 中继！
const res = await transport.fetch({
  method: "POST",
  path: "/api/v1/call",
  body: encodedCall,
  idempotencyKey: "ik_01J...",
  timeoutMs: 45_000, // 强制超时上限，杜绝 PM-267 永久转圈
});
const evWs = await transport.openWebSocket(`/ws/events?lastSeq=${lastSeq}&epoch=${epoch}`);
```

### 用法 3：多机管理与防串台切换（Mac + Windows + Linux 同时纳管）

```ts
// 1 个主焦点全功能连接 + (N-1) 个并发伴生隧道（聚合多机 Tasks/HomeCLI 状态与审批）
await hostPool.switchActive(linuxHostId);
// 内部立刻对旧主连接调用 shutdown()，所有在途旧请求抛 BackendShutDown，彻底防串台！
```

## 形态

### 核心密码学与多路复用协议（`packages/relay-e2e`）

1. **一设备一 Key 身份隔离**（融合 Huhu `GatewayTokens` + Alma `relayE2E`）：
   - 主机路由标识：`hostRoutingId = b64u(HKDF-SHA256(hostSeed, "huhu-relay-e2e/v1/host", "", 128bit))`，中继仅用 `hostHash = hex(SHA256(hostRoutingId))` 定位 `TunnelDO`；
   - 单设备根密钥：每配对 1 台设备生成独立 `(keyId, pairSecret[256bit])`，`pairSecret` 永不发给中继；
   - 三步握手：`hi { v:1, kid, vaultId, epk_i, n_i, bin:1, sb:1, rw:1, so:1, gz:1 }` → `hi { epk_r, n_r, cr, ... }` → `ok { ci }`；
   - 派生：`transcript = SHA256("huhu-relay-e2e/v1" || kid || vaultId || epk_i || epk_r || n_i || n_r)`，`salt = pairSecret`，HKDF-SHA256 派生双向 `c2s`/`s2c` AES-256-GCM 密钥与 `cr`/`ci` 确认标签；
   - **防伪造吊销证明**：被撤销的 `keyId` 在保留期（30 天）内收到握手时，用旧 `pairSecret` 计算 `HMAC-SHA256(oldSecret, "huhu-key-revoked" || n_i)` 返回 `key-revoked` 帧，客户端验签通过才停连提示重配。
2. **外层中继帧 & 内层二进制复用 + BBR 动态流控**：
   - AEAD 密文：`[0x00000000 (4B)][u64 BE counter (8B)][AES-256-GCM ciphertext][16B tag]`，支持 `so: 1` 严格递增序列校验与 `1024-bit ReplayWindow`；
   - 内帧（`bin: 1`）：`[0x00][u32 BE headLen][Header JSON][Raw/Deflate Payload]`，`gz: 1` 对 `>= 1024B` 且至少省 64B 的 `wmsg` 启用 RFC 1951 raw deflate（解压硬上限 `64 MiB`）；单外层消息硬限 `32 MiB - 64 KiB`（防 Cloudflare DO `1009` 踢掉整台桌面）；
   - BBR 动态下载窗口（`window.go` 移植）：初始 `256 KiB`、上限 `16 MiB`，按 `hrack` 反推 `rtt` 与 30s `minRTT` 动态 `×1.5` 探测 / `×0.7` 退让；**已取消请求的在途字节照常计入 `hrack` 防窗口泄漏**；上传走 `hbody` + `hack`（每 `256 KiB`）反压。

### 仓库落位与模块划分（清晰四分：共享协议包 × 无状态中继 × 独立内置插件 × 核心薄客户端壳）

```text
packages/relay-e2e/                  # 新增：纯标准 WebCrypto 同构包（零 Node 专有依赖，服务端插件与四端客户端共用）
└── src/{crypto,frames,session,window,multiplex,pairing,adaptive,rtc-transport,index}.ts

apps/relay/                          # 新增：极轻无状态 1对1 加密中继（独立部署于 CF Workers 或自托管 VPS）
├── src/{protocol,room,worker,node-server}.ts
└── wrangler.jsonc                   # Cloudflare Workers + TunnelDO (LOCATION_HINT=auto, 16MiB window)

packages/kernel/src/server/
└── remote-ingress.ts                # 新增：内核最小受控槽位 RemoteIngressPort（绑定 keyId Principal+AbortSignal，注入进程私有 X-Huhu-Remote-Proof）

plugins/remote-access/               # 【新增独立内置插件 @huhu/plugin-remote-access，id: "remote-access"，defaultEnabled: false】
├── huhu-plugin.json                 # contributes: settingsPages:["remote-access"], capabilities:["remoteAccess.*"]（全部左轨）
├── package.json
└── src/
    ├── engine/
    │   ├── index.ts                 # 插件装配：接管 RemoteIngressPort + GatewayTokens + moduleCredentialHost；停用即原子断流与关口
    │   ├── tunnel-agent.ts          # 出站连 Relay (3.5s Hedged Dial / 背压心跳 9 拍 / 30s Parked Tunnels / 4000 停手 / 按 URL 分存凭据)
    │   ├── tunnel-responder.ts      # 解密内帧 → 校验 keyId/vaultId & 签发吊销证明 → 拦截 /__huhu_health|lan|rtc__ → 交 RemoteIngressPort
    │   ├── lan-candidates.ts        # 监听 :23019/__huhu_e2e__ + 虚拟网卡黑名单(VM/Docker/WSL/Clash/TUN) + /24 Mesh VPN/Tailscale 识别
    │   ├── rtc-direct.ts            # POST /__huhu_rtc__ STUN UDP 打洞（无 TURN，16 KiB DataChannel 分片）
    │   └── capabilities.ts          # remoteAccess.{status,configure,relink,takeover,diagnostics,pairing.*}（仅左轨 WorkbenchRegistry）
    └── ui/
        ├── contributions.tsx        # 注册设置页 + 健康中心「连接路由诊断」卡片（随插件启停显隐）
        ├── RemoteAccessPage.tsx     # 开关、二维码配对、已配对设备列表（/__huhu_presence__ 在线点）与单设备撤销、自建中继、Windows 一键防火墙
        ├── ConnectionDiagnostics.tsx# 实时路由（Loopback/LAN/Tailscale/Mesh/WebRTC/Relay）、RTT 与切换降级日志
        └── remote-access.css        # @layer modules，remote- 前缀

apps/desktop/src/main/               # 【核心桌面宿主层：Vault 打开前即生效，不属于 Vault 插件】
├── engine-supervisor.ts             # 升级：系统托盘常驻 Daemon + 孤儿收割 + 版本握手 + Windows Job Object
├── shell-path.ts                    # 借鉴 Alma fa6FixPath：macOS/Linux 登录 Shell PATH 补全 + 防重复 Dock 图标
└── lan-firewall-win.ts              # Windows Defender LocalSubnet 一键放行（暴露给 ClientHostAdapter.desktopOnly）

packages/workbench/src/              # 【核心薄客户端层：连接任意本地或远端 Engine 均生效】
├── host/client-host-adapter.ts      # 正式分层 Core / Mobile / Desktop-only，收口 10 处散落 window.huhuHost
└── engine-client/
    ├── state-merge-ledger.ts        # 借鉴 Alma threadStateLedger：基于 epoch+seq 的 Recency Fence + Tombstone + Merge-only
    ├── event-coalescer.ts           # 16ms/33ms 高频流式事件合并节流（防 120Hz 掉帧）
    └── host-pool.ts                 # 多机 1 主焦点 + (N-1) 伴生隧道池 + BackendShutDown 切机隔离
```

## 综合决策

- **为何将服务端 E2E 远程访问拆成独立内置插件 `plugins/remote-access`（`defaultEnabled: false`），而非硬编码进 `apps/engine`？**
  - **边界对称**：与 `plugins/external-mcp` ↔ `ExternalMcpBridge`、`plugins/ssh` ↔ `PublicTerminalAccess` 保持完全一致的架构美学——内核只提供极薄、可审计的 `RemoteIngressPort` + `GatewayTokens`，所有外连网络状态机、LAN `:23019` 监听、WebRTC STUN 协商、二维码配对与连接诊断 UI 全部收敛在 `plugins/remote-access` 内。
  - **攻击面与资源按需清零**：纯本地单机用户默认关闭该插件时，Engine 不发起任何外连 WSS、不监听任何局域网直连端口、不加载 STUN/中继代码，安全边界一目了然；开启后随插件生命周期热启停，停用瞬间经 `ctx.effect()` 撕毁全部隧道。
  - **薄客户端解耦**：桌面/Web/未来 Android 客户端连接远端机器时仅依赖共享包 `@huhu/relay-e2e` 与 `packages/workbench` 的 `HostPool`，完全不需要本地 Vault 启用 `plugins/remote-access`。
- **为何升级为「一设备一独立配对 Key」而不是照搬 Alma 的单主机全局共享码？**
  - Huhu `packages/kernel/src/gateway-tokens.ts` 天生支持单设备 `keyId`、权限范围和 `AbortSignal` 级联断流；复用它既避免丢一台手机就要重配所有电脑，又让每台远程设备受同一套能力网关与事件投影审计约束。
- **为何在 C5 保留 Electron/React + Node 24 Engine，而把 Android 原生壳留在 C5 之后的独立 Change？**
  - `packages/relay-e2e`、`apps/relay`、`tunnel-agent`、`ClientHostAdapter` 与 `StateMergeLedger` 是三端桌面与未来 Android 共同依赖的协议与服务端底座；先在已有桌面/Web/Server 闭环把协议、安全与弱网可靠性用 10 条自动化门禁打穿，再让未来 `apps/android` 直接复用协议与本地回环代理，风险最低、ROI 最高。

## 接受的权衡

- **我们接受 WebRTC 直连刻意不配置 TURN**，双对称 NAT 穿透失败时稳妥回落 E2E Relay，换取零 TURN 流量账单与极简运维。
- **我们接受中继按每台桌面一个独立 `TunnelDO` 运行、多机数据不自动云合并**，换取 100% Local-first 数据主权、单写者锁永不损坏与零云端数据库成本（共享同一主 Vault 的用户可采用“1 台常驻 Linux/NAS 主节点 + 多端薄客户端”模式）。
- **我们接受在 Node 中实现 `tunnel-agent` 与 `apps/relay`**，通过严格的协议包边界保留未来将极高吞吐中继或 NAT 节点替换为 Go/Rust Sidecar 的弹性而无需改动任何客户端。

## 考虑过的替代方案

1. **将 E2E 隧道服务端直接写死在 `apps/engine/src/` 核心启动流程中**
   - **拒绝理由**：会让 `apps/engine` 持续膨胀并耦合中继凭据、LAN 网卡筛选、WebRTC STUN 与配对 UI；抽成 `plugins/remote-access`（`defaultEnabled: false`）配合内核 1 个极薄 `RemoteIngressPort` 槽位，不仅完全保持同等的低延迟（进程内直接注入本地请求处理器），还赋予用户和审计者清晰的插件启停与零默认攻击面边界。
2. **继续仅依赖用户自建 Nginx HTTPS + Tailscale 文档教程**
   - **拒绝理由**：绝大多数个人用户无法配置公网域名/证书/反向代理，且无法在无 VPN 的移动网络下实现“扫码即连、端到端零明文”。
3. **引入中心云数据库同步多端 Vault**
   - **拒绝理由**：破坏 Huhu 的本地开放文件夹与单写者租约锁核心护城河，引入极复杂的离线合并冲突与隐私托管风险。

## 开放问题与风险

- **Node 侧 WebRTC 实现选型**：在 T05 引入无 TURN 的 WebRTC DataChannel 时，需评估纯 TypeScript 实现（如 `werift`）在 Node 24 下的内存、DTLS 稳定性与打包体积（绝不引入破坏 `npmRebuild: false` 的原生 C++ `wrtc` 包）。若纯 TS 库在极端网络下不稳定，可将该特性标记为可选实验开关，先以 `LAN → Tailscale/Mesh → Public → E2E Relay` 三级作为生产主力。
- **macOS 公证与 Windows 代码签名凭据**：T05 补齐架构矩阵与 `--self-test`，真实 Apple Notarization 与 Windows Authenticode 签发依赖用户在 CI Secrets 中配置证书，无证书时构建流程明确标注未签名且不伪装已签名。

## 下一步实现

先并行启动 **T01**（`packages/relay-e2e` 密码学、帧复用与 BBR 流控）与 **T02**（`apps/relay` CF Worker + 自托管 Node 中继）——两者完全独立于 C1–C4，随后在整合线上落 T03（内核 `RemoteIngressPort` + 独立内置插件 `plugins/remote-access` + Engine 常驻 Daemon）、T04（`ClientHostAdapter` + 状态账本 + `plugins/remote-access` UI 与桌面远程启动页）与 T05（WebRTC 打洞 + 打包矩阵与 `--self-test`）。
