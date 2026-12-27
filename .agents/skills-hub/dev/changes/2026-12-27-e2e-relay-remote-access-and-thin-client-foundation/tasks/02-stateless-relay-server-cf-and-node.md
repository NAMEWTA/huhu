# 02 新建 `apps/relay` 无状态 1对1 加密中继（CF DO + 自托管 Node）

规格：[spec.md](../spec.md#场景-2高可靠隧道复用bbr-动态流控与-30-秒无损停车续传) · [spec.md](../spec.md#场景-3四级自适应直连与零握手在线探活)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\alma` (`df7b74cbd`) `relay-server/cloudflare/wrangler.jsonc`、`relay-server/README.md`
交付：创建极轻无状态 1对1 加密中继 `apps/relay`，共享核心房间状态机 `room.ts`，同时提供 Cloudflare Workers + Durable Objects (`TunnelDO`) 与自托管 Node 单进程版（含推荐 Nginx 反代 `access_log off;` 模板）。
直接依赖：[01](01-relay-e2e-crypto-frames-multiplex-and-bbr-window.md) 的外层帧协议常量与错误码定义。
边界：独占写入 `apps/relay/*` 并更新 `pnpm-workspace.yaml`。
当前代码指针：
- 拟新增：`apps/relay/{package.json,wrangler.jsonc,README.md}`、`apps/relay/src/{protocol,room,worker,node-server}.ts`、`apps/relay/test/relay-room.test.ts`

## 实施要点
- `room.ts`（双形态共享唯一房间状态机）：
  - 桌面注册 `GET /agent?th=<hostHash>`：若已有同 `hostHash` 旧连接，发送 close code **`4000`** 踢掉旧连接并替换为新连接；
  - 客户端连接 `GET /c/<hostRoutingId>/__huhu_e2e__`：计算 `th = sha256(hostRoutingId)` 找到对应桌面房间，分配 `tunnelId`，发 `{t:"open", id}`，随后按 `[kind u8][idLen u8][tunnelId][opaque payload]` 盲转发全部帧；
  - **30 秒停车续传（`RESUME_GRACE_S = 30s`）**：桌面断开后保留活跃客户端 Socket 30 秒，桌面重连在 `register.resume` 中报出 ID 时无感重新挂载；
  - **零握手在线探活**：`GET /c/<hostRoutingId>/__huhu_presence__`，桌面离线直接回 `502` + `x-huhu-tunnel-offline: 1`，在线转发探活非离线响应；
  - 支持可选注册门控密钥（JWT/共享密钥，无效回 `4401`）；单消息硬限 `32 MiB`。
- `worker.ts` + `wrangler.jsonc`：Cloudflare Durable Object `TunnelDO`、`LOCATION_HINT=auto`、`FLOW_STREAM_WINDOW_KB=16384`。
- `node-server.ts`：单进程 Node 24 自托管版，不记录任何包含 `hostRoutingId` 的访问日志；README 附带明确关闭 `access_log off;` 的反代配置示例（防 PM-553 泄露路由令牌）。

## 验收
- [ ] 硬性测试 #4：两台模拟桌面以同一 `hostHash` 注册，旧连接精确收到 close code `4000`，房间切至新连接。
- [ ] 硬性测试 #5：中继上模拟桌面连接中断 3 秒后带 `register.resume` 重连，客户端侧 Socket 未断且业务帧完整续传。
- [ ] `/__huhu_presence__` 在桌面离线时返回 `502` + `x-huhu-tunnel-offline: 1`，在线时不含离线头且零 ECDH 握手。
- [ ] 超 32 MiB 畸形帧仅拒绝该帧或该单条客户端连接，不崩溃中继进程。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run apps/relay/test/relay-room.test.ts`、`apps/relay/test/node-server.test.ts`。
