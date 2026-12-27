# 独立内置插件 `plugins/remote-access` 与四端薄客户端底座实施计划（C5）

目标：交付 `@huhu/relay-e2e` 零明文加密多路复用协议、`apps/relay` 双形态无状态中继、内核最小 `RemoteIngressPort`、独立内置插件 `plugins/remote-access`（默认关闭）、Engine 托盘常驻 Daemon、规范化薄客户端适配层与状态合并账本，以及三端打包矩阵自检。
共享上下文：[需求简报](brief.md) · [架构设计](design.md) · [行为规格](spec.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md)
接续点：待用户审核规格；**T01 与 T02 完全独立于 C1–C4，可在 Wave 1 率先并行开工**；T03/T04 待 C1–C4 稳定整合线后接入（T04 UI 编码前先经 `dev-prototype` 确认原型）。
交付点：合入整合分支并通过 10 条 E2E 安全与弱网自动化验收、桌面 Daemon 与薄客户端验证以及打包 `--self-test`。

| 票据 | 交付摘要 | 直接依赖与产物 |
| --- | --- | --- |
| [01 新建 `packages/relay-e2e` 密码学、帧复用与 BBR 流控](tasks/01-relay-e2e-crypto-frames-multiplex-and-bbr-window.md) | 实现纯 WebCrypto 三步 ECDH/HKDF/AES-GCM 握手、单设备 `keyId` 吊销证明、二进制帧 + deflate、HTTP/WS 复用器与 BBR 动态下载窗口 | 无（可于 Wave 1 并行开工） |
| [02 新建 `apps/relay` 无状态 1对1 加密中继（CF DO + 自托管 Node）](tasks/02-stateless-relay-server-cf-and-node.md) | 实现共享 `room.ts` 状态机（`4000` 顶替、30s 停车续传、`/__huhu_presence__`、32MiB 防护），交付 Cloudflare Workers `TunnelDO` 与自托管 Node 双入口 | [01](tasks/01-relay-e2e-crypto-frames-multiplex-and-bbr-window.md) 的外层帧协议常量 |
| [03 内核 `RemoteIngressPort`、独立插件 `plugins/remote-access` 与 Engine Daemon](tasks/03-engine-daemon-tunnel-agent-and-adaptive-direct.md) | 落地内核 `RemoteIngressPort` 与独立内置插件 `plugins/remote-access`（默认关闭，承载 Tunnel Agent/Responder、LAN `:23019` 虚拟网卡过滤与 `RouteChoice` 滞回测速）；升级桌面托盘常驻 Engine Daemon（`fa6FixPath` / Windows Job Object / 一键防火墙）与 `huhu pairing` CLI | [01](tasks/01-relay-e2e-crypto-frames-multiplex-and-bbr-window.md)、[02](tasks/02-stateless-relay-server-cf-and-node.md) 与 C2 [T01](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/01-dual-registry-separation-and-agent-access-policy.md) 稳定后的 `GatewayTokens` |
| [04 薄客户端适配层、状态合并账本、多机管控与插件配对诊断 UI](tasks/04-thin-client-host-adapter-ledger-and-multi-host-console.md) | 落地 `ClientHostAdapter` 三层抽象、Recency Fence `StateMergeLedger`、`EventCoalescer`、多机 `HostPool`（`BackendShutDown` 隔离）、桌面直连远程 Vault 及 `plugins/remote-access` 扫码配对与健康诊断 UI | [03](tasks/03-engine-daemon-tunnel-agent-and-adaptive-direct.md) 及经用户确认的远程访问 UI 原型 |
| [05 插件 WebRTC STUN 打洞、桌面三端打包矩阵与 `--self-test`](tasks/05-webrtc-direct-packaging-matrix-and-mobile-handoff.md) | 在 `plugins/remote-access` 与 `@huhu/relay-e2e` 实现无 TURN WebRTC DataChannel UDP 打洞（`/__huhu_rtc__`、`16 KiB` 分片）；补齐 `electron-builder.yml` 三端架构矩阵、打包自检 `--self-test` 与面向未来 Android 混合壳的接入文档 | [03](tasks/03-engine-daemon-tunnel-agent-and-adaptive-direct.md) 与 [04](tasks/04-thin-client-host-adapter-ledger-and-multi-host-console.md) |

## 规格覆盖

| 规格要求或明确产物 | 实现归属 | 验证归属与入口 |
| --- | --- | --- |
| 场景 1 · 一设备一 Key 握手、零明文、防 MITM 与防伪造吊销证明 | T01 + T03 | 10 条硬性测试 #1–#3 |
| 场景 2 · BBR 流控防饿死/防漏窗、30s 停车续传、背压心跳与 `4000` 仲裁 | T01 + T02 + T03 | 10 条硬性测试 #4–#8 |
| 场景 3 · LAN 虚拟网卡过滤、Mesh/Tailscale 滞回测速、WebRTC 与探活 | T02 + T03 + T05 | 10 条硬性测试 #10 + T05 打洞单测 |
| 场景 4 · 托盘常驻 Daemon、`ClientHostAdapter`、状态账本与多机防串台 | T03 + T04 | 10 条硬性测试 #9 + T04 UI/账本单测 |
| 场景 5 · 三端架构打包矩阵与 `--self-test` 冒烟 | T05 | T05 打包校验与 `--self-test` 实跑 |

## 完成边界

- 最终验收：由 Lead 串行执行全套 10 条安全/弱网自动化验收、`pnpm typecheck`、`pnpm lint`、`pnpm build`、定向 Playwright E2E（扫码配对与诊断页）与打包 `--self-test` 冒烟；明确记录未配置公证/签名证书与真实公网双 NAT 的环境边界。
