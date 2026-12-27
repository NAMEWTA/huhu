# 03 内核 `RemoteIngressPort`、独立插件 `plugins/remote-access` 与 Engine Daemon

规格：[spec.md](../spec.md#场景-1独立内置插件启停边界一设备一-key-零信任-e2e-握手与防-mitm--防伪造吊销) · [spec.md](../spec.md#场景-3四级自适应直连与零握手在线探活) · [spec.md](../spec.md#场景-4engine-托盘常驻-daemon-与薄客户端多机管控)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\alma` (`df7b74cbd`) `server-go/internal/mobilerelay/{client,responder,tunnel,phoneproof}.go`、`electron/lan-direct-server.ts`、`desktop-native/internal/sidecar/sidecar.go`、`lanfirewall_windows.go`
交付：在内核落地极薄受控槽位 `RemoteIngressPort`；新建独立内置插件 **`plugins/remote-access`**（`@huhu/plugin-remote-access`，`id: "remote-access"`，`defaultEnabled: false`），完整承载 `tunnel-agent`、`tunnel-responder`（绑定单设备 `GatewayTokens` `keyId` + `AbortSignal`）、LAN `:23019` 虚拟网卡过滤与 `remoteAccess.*` 左轨能力；升级 `apps/desktop` 支持托盘常驻 Engine Daemon、login shell `PATH` 补全、Windows Job Object 与一键防火墙放行；在 `apps/cli` 新增 `huhu pairing create/list/revoke`。
直接依赖：[01](01-relay-e2e-crypto-frames-multiplex-and-bbr-window.md) 的 `@huhu/relay-e2e`、[02](02-stateless-relay-server-cf-and-node.md) 的 `apps/relay` 与 C2 [T01](../../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/01-dual-registry-separation-and-agent-access-policy.md) 稳定后的 `GatewayTokens`。
边界：写入 `packages/kernel/src/server/remote-ingress.ts`、`packages/contracts/src/builtin-plugin-meta.ts`、`apps/engine/src/builtin-engine-registry.ts`、`plugins/remote-access/{package.json,huhu-plugin.json,src/engine/*}`、`apps/desktop/src/main/{engine-supervisor,shell-path,lan-firewall-win,tray}.ts`、`apps/cli/src/commands/local/pairing.ts` 与相关测试。
当前代码指针：
- 已有：`apps/desktop/src/main/engine-supervisor.ts`、`apps/engine/src/{boot-transport,builtin-engine-registry,public-host}.ts`、`packages/kernel/src/gateway-tokens.ts`、`packages/contracts/src/builtin-plugin-meta.ts`（观察于 `ea1aabcba`，2026-12-27）
- 拟新增：`packages/kernel/src/server/remote-ingress.ts`、`plugins/remote-access/src/engine/{index,tunnel-agent,tunnel-responder,lan-candidates,capabilities}.ts`、`apps/desktop/src/main/{shell-path,lan-firewall-win}.ts`、`apps/cli/src/commands/local/pairing.ts`

## 实施要点
- **内核最小槽位 `RemoteIngressPort`**：在 `packages/kernel/src/server/remote-ingress.ts` 仅暴露“校验 `GatewayTokens` `keyId` 并返回其 `Principal` + `AbortSignal`”以及“注入剥离伪造头+写入进程私有 24B `X-Huhu-Remote-Proof` 的解密 HTTP/WS 请求至本地 Engine”两个极薄方法，绝不把中继协议或网卡逻辑塞进内核。
- **独立内置插件 `plugins/remote-access`（`defaultEnabled: false`）**：
  - 全部 `remoteAccess.*` 能力仅注册在左轨 `WorkbenchRegistry`；在 `builtinEngineRegistry` 注册 `health` 检查器；`ctx.effect()` 卸载钩子在插件停用瞬间关闭全部中继出站连接、`:23019` 局域网监听与活跃远程隧道。
  - **`tunnel-agent.ts`**：按中继 URL 分格经 `moduleCredentialHost` 保存注册密钥（防 PM-553）；30 秒 Parked Tunnels（缓冲上限 `8 MiB`，首重拨 `75ms`，退避封顶 `4s`）+ `3.5s` 双路 Hedged Dial + 背压感知心跳（`buffered == 0` 1 拍重连，`buffered > 0` 容忍 `9 × 10s = 90s`）+ 收到 `4000 Replaced` 立即停手不再自动重连（PM-266）；异常 EOF/1006 退出读循环后无条件关闭底层 TCP。
  - **`tunnel-responder.ts`**：经 `RemoteIngressPort` 绑定单设备 `keyId` 的 `AbortSignal`（撤权秒断 + 30 天内用旧密钥签发 `key-revoked` 证明）；拦截处理 `/__huhu_health__`（无头服务器自报 `display: false`）与 `/__huhu_lan__`；其余请求全部交给 `RemoteIngressPort` 转发本地 Engine。
  - **`lan-candidates.ts`**：监听 `:23019/__huhu_e2e__` 复用同一 `tunnel-responder`；过滤 VMware/VirtualBox/Hyper-V/WSL/Docker/Clash/Mihomo/TUN 虚拟网卡；识别 Tailscale（`100.64.0.0/10`）与子网 `<= /24` 的 Mesh VPN；客户端侧采用 `RouteChoice` 滞回测速（`direct <= relay` 升直连，`direct > 1.3 * relay` 退中继）。
- **桌面常驻 Daemon**：托盘最小化驻留纯 Engine、孤儿进程收割、客户端/Engine 版本握手核验、macOS/Linux login shell `PATH` 注入（`shell-path.ts`）、Windows Job Object 绑定与 `LocalSubnet` 一键防火墙放行；新增 `huhu pairing create/list/revoke` 供无头 Linux Server 与终端使用（若插件未启用给出明确 `huhu plugins enable remote-access` 提示）。

## 验收
- [ ] 新建 Vault 默认 `plugins/remote-access` 停用，验证零外连 Socket、零 `:23019` 监听；启用后建立活跃隧道，再次停用插件瞬间断流并释放端口。
- [ ] 端到端集成测试跑通：启用 `plugins/remote-access` + 本地 `apps/relay` + 客户端完成握手、调用 `/api/v1/call`、订阅 `/ws/events`、大文件 `/transfer` 与单设备 `keyId` 秒级吊销（另一设备不断流）。
- [ ] 硬性测试 #4/#5/#6/#10：双机 `4000` 10s 零重连；断链 5s 无感停车续传；断网 10s 重发带 `idempotencyKey` 写操作仅执行一次；含 VMware/WSL/Clash 虚拟网卡列表时 `lan-candidates` 精准筛出真实物理网卡与 `/24` Mesh VPN。
- [ ] `huhu pairing create --json` 在无头模式下生成合法 `huhu://connect?...` 且 `/__huhu_health__` 返回 `display: false`；关闭桌面窗口开启常驻模式后 Engine 保持在线可达。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/remote-access/test/tunnel-e2e.test.ts`、`plugins/remote-access/test/lan-candidates.test.ts`、`plugins/remote-access/test/plugin-lifecycle.test.ts`、`apps/desktop/test/daemon-supervisor.test.ts`。
