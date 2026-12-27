# 需求简报：独立内置插件 `plugins/remote-access`（1对1 零信任 E2E 加密中继）、Engine 常驻守护与四端薄客户端底座（C5）

## 用户目标

以清晰的“内核最小槽位 + 独立内置插件 + 共享协议包”边界，打通 Huhu 迈向 **Mac / Windows / Linux / 未来 Android 四端薄客户端协同** 的最后一块基础设施拼图：
1. **将服务端 E2E 加密远程访问独立为内置插件 `plugins/remote-access`（`defaultEnabled: false`）**：与 `plugins/external-mcp` 对称，仅在用户需要跨网远程访问时启用；停用时零外连中继 Socket、零 LAN `:23019` 监听、零 STUN 探测、零后台驻留与零界面噪音；启用时通过内核最小槽位 `RemoteIngressPort` + `GatewayTokens` 接入，完整承载 E2E Tunnel Agent/Responder、LAN 直连、WebRTC STUN 打洞、二维码配对、单设备秒级吊销与健康中心连接诊断。
2. **1对1 零信任端到端加密协议与无状态中继（`@huhu/relay-e2e` + `apps/relay`）**：无需公网 IP、路由器和 Nginx 证书，所有业务 HTTP `/api/v1/call`、大文件 `/transfer` 与 `/ws/events`、`/ws/terminal` 全部多路复用进一条 ECDH P-256 + HKDF-SHA256 + AES-256-GCM 加密隧道，**中继全程盲转发零明文**，实现**一设备一独立配对 Key**、BBR 动态下载窗口、30 秒无损停车续传、3.5 秒双路竞速拨号与背压感知心跳。
3. **Engine 常驻守护与多端薄客户端底座（核心层）**：支持桌面关窗托盘驻留纯 Engine Daemon、桌面启动页直连远程 Engine（薄客户端不依赖本地启用 `remote-access` 插件）、规范化 `ClientHostAdapter` 分层、防乱序覆盖的客户端状态合并账本（Recency Fence）与多机 `1 主焦点 + (N-1) 伴生隧道` 管控基础。

## 来源与已有决定

| 来源 | 版本 / 时间 | 相关事实或用户决定 |
| --- | --- | --- |
| 用户 2026-12-27 需求 | 2026-12-27 | 纳入 `alma-remote-access-relay` 与 `huhu-vs-alma-architecture` 调研成果，授权按最清晰边界判断 E2E 远程访问是否独立为内置插件，全面无兼容落盘文档。 |
| 学习档案 `alma-remote-access-relay` | `000001-2026-12-26-背景.md`、`000002-2026-12-26-问答.md` | 逐字节拆解 Alma 1对1 E2E 协议、Cloudflare `TunnelDO`、BBR 动态流控、30s 停车续传、四级直连、多机（Mac/Win/Linux+手机）管控原理，并产出 `@huhu/relay-e2e` v1 规范。 |
| 学习档案 `huhu-vs-alma-architecture` | `000001-2026-12-26-背景.md` | Huhu vs Alma 四端架构深度对比、明确坚持 Electron + React + 本地文件夹 Vault + Node 24 Engine（不抄 Go 自绘/单 SQLite 黑盒）、列出 Engine Daemon / `ClientHostAdapter` / 状态合并账本 / 三端打包矩阵升级项。 |
| Alma 参考源码 | `D:\Document\code\alma` (`main` @ `df7b74cbd`) | `shared/lib/relayE2E/{crypto,frames}.ts`、`server-go/internal/mobilerelay/{client,responder,tunnel,window,rtcdirect,phoneproof}.go`、`electron/lan-direct-server.ts`、`relay-server/cloudflare/wrangler.jsonc`、`shared/lib/threadStateLedger.ts`、`desktop-native/internal/sidecar/sidecar.go`、`postmortem/{155,266,267,298,372,477,553}`。 |

正式行为规格：[spec.md](spec.md) · 架构设计：[design.md](design.md) · 实施计划：[plan.md](plan.md)

## 当前事实（观察于 `integrate/workbench-completion-20261226` @ `ea1aabcba`，2026-12-27）

- `apps/desktop/src/main/engine-supervisor.ts` 已通过 `Electron.utilityProcess.fork` 实现 Engine 进程隔离与已有实例 `attach`，但默认关闭主窗口即停 Engine，缺少系统托盘驻留模式、macOS/Linux login shell `PATH` 补全与 Windows Defender 一键局域网防火墙放行。
- `apps/engine/src/public-host.ts` 仅支持局域网明文 HTTP 或用户自建 Nginx HTTPS 反代，尚无零配置 NAT 穿透、E2E 加密隧道或扫码配对机制；但 `packages/kernel/src/gateway-tokens.ts` 已具备一设备一 `keyId` + `AbortSignal` 级联断流的极佳安全基座。
- `packages/workbench` 与 `plugins/` 中约 10 处直接访问 `window.huhuHost`，缺少正式的 `ClientHostAdapter` 能力分层；前端引擎客户端依赖服务端 `x-huhu-event-epoch/seq` 水位线，但尚未抽离统一的 Recency Fence 纯函数合并账本与流式 `coalesce` 节流。
- `apps/desktop/electron-builder.yml` 目前仅覆盖 `win-x64`、`mac-arm64`（未公证）、`linux-x64 (AppImage/deb)`，缺 `mac-x64`、`win-arm64`、`linux-arm64`、`rpm` 与打包 `--self-test`。

## 范围与非目标

- **在范围内**：
  1. 新建同构纯 WebCrypto 协议包 `packages/relay-e2e`（一设备一 `keyId` 配对、三步 ECDH P-256 + HKDF + AES-256-GCM 握手、二进制帧多路复用 + deflate、BBR 动态下载窗口、上传反压、吊销证明与 `4000` 仲裁）。
  2. 新建无状态 1对1 中继服务 `apps/relay`（Cloudflare Workers + Durable Objects + 自托管 Node 单进程双形态，含 30s 停车续传与 `/__huhu_presence__` 探活）。
  3. 在内核/Engine 中仅暴露最小受控槽位 `RemoteIngressPort`（本地 HTTP/WS 注入 + `GatewayTokens` 单设备 `keyId` 鉴权与 `AbortSignal` 级联撤销），新建独立内置插件 **`plugins/remote-access`**（`@huhu/plugin-remote-access`，`id: "remote-access"`，`defaultEnabled: false`），完整封装 `tunnel-agent` / `tunnel-responder` / LAN `:23019` 监听（虚拟网卡黑名单 + `/24` Mesh VPN/Tailscale 识别）+ WebRTC STUN UDP 打洞（无 TURN）+ 扫码配对设置页与健康中心诊断卡片；同步升级 `apps/desktop` 支持托盘常驻 Engine Daemon、login shell `PATH` 补全、Windows Job Object 与一键局域网防火墙放行。
  4. 在薄客户端公共层（`packages/workbench` + `apps/desktop`）建立 `ClientHostAdapter` 分层、客户端 Recency Fence 状态合并账本 + 流式 `coalesce` 节流、桌面薄客户端直连远程 Engine（仅依赖 `@huhu/relay-e2e`，不依赖本地开启插件）与多机 `1 主焦点 + (N-1) 伴生隧道` 管控。
  5. 补齐桌面三端打包架构矩阵与 `--self-test` 自检脚本，并冻结面向未来 Android 混合原生壳（Kotlin 本地回环代理）的接入契约。
- **不在范围内**：
  - **不放弃 Electron/React 或重写 Go 后端**（遵守 `huhu-vs-alma-architecture` 反向警示）。
  - **不在 C5 内构建原生 Android APK 工程（`apps/android`）**与实时远程桌面视频流（`screenlive`），这两项在 C5 底座稳定后单开后续 Change 承接。

## 成功条件

- 完整通过 10 条 E2E 安全与弱网自动化验收测试（零明文抓包、MITM 必失败、单设备 `keyId` 撤权秒断且他机零影响、`4000` 防互顶、5s 中继闪断 30s 停车无感续传、慢下载不饿死普通请求、取消不漏下载窗口、切机 `BackendShutDown` 防串台、虚拟网卡过滤与 `RouteChoice` 滞回测速）。
- Mac / Windows / Linux 桌面壳既可作托盘常驻本地服务端，也可作薄客户端直连另一台机器的远程 Engine；无头 Linux Server 通过 `huhu pairing create` 同样生成配对码并标注 `display: false`。

## 已确认架构边界（为何将服务端 E2E 远程访问做为独立内置插件 `plugins/remote-access`）

- **服务端 E2E 隧道/配对/直连/诊断 → 独立内置插件 `plugins/remote-access`（`defaultEnabled: false`）**：与 `plugins/external-mcp` 严格对称。纯本机用户停用时零外连 Socket、零开放端口、零后台内存与零 UI 干扰；启用即通过内核最小 `RemoteIngressPort` 接管解密后的请求，停用瞬间经 `ctx.effect()` 原子断开全部隧道与 `:23019` 监听。
- **跨端协议与中继部署 → `packages/relay-e2e`（纯 WebCrypto 共享包）+ `apps/relay`（无状态中继独立应用）**：两端与云/自托管共用，不属于任何 Vault。
- **桌面常驻 Daemon、远程 Vault 启动页、`ClientHostAdapter` 与 `StateMergeLedger` → 留在核心壳与工作台层**：这些能力在打开任意 Vault 之前（启动页直连远端机）或跨所有插件生效，不能放进 Vault 插件。

## 待决问题

- 官方/个人自托管中继部署首选 Cloudflare Workers + Durable Objects 还是自建 VPS Docker Node？（当前设计 `apps/relay` 同时交付两套极简入口，共享核心房间状态机 `room.ts`，用户可按需任选。）
