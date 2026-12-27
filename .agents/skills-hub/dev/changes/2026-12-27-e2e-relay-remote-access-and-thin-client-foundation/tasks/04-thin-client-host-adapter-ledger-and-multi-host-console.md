# 04 薄客户端适配层、状态合并账本、多机管控与插件配对诊断 UI

规格：[spec.md](../spec.md#场景-4engine-托盘常驻-daemon-与薄客户端多机管控) · [spec.md](../spec.md#ui适用时)
共享上下文：[plan.md](../plan.md) · **强制前置**：开始本票 UI 编码前须执行 `zh-modern-web-guidance` 并通过 `dev-prototype` 取得用户确认的远程访问配对、连接诊断与远程 Vault 启动页原型。参考源码 `D:\Document\code\alma` (`df7b74cbd`) `shared/lib/threadStateLedger.ts`、`android-native/.../app/AppModel.kt`、`desktop-native/internal/herdr/remote_hosts.go`
交付：正式分层 `ClientHostAdapter` 收口全仓 10 处 `window.huhuHost`；落地 Recency Fence `StateMergeLedger` 与高频 `EventCoalescer`；落地多机 `HostPool`（`1 主焦点 + (N-1) 并发伴生隧道` + `BackendShutDown` 切机防串台）与桌面直连远程 Vault 启动入口；交付 **`plugins/remote-access/src/ui/`** 的扫码配对设置页与健康中心连接路由诊断页（随插件启停懒加载与显隐）。
直接依赖：[03](03-engine-daemon-tunnel-agent-and-adaptive-direct.md) 的 `plugins/remote-access` 引擎与配对能力，以及经确认的远程访问 UI 原型。
边界：写入 `packages/workbench/src/host/client-host-adapter.ts`、`packages/workbench/src/engine-client/{state-merge-ledger,event-coalescer,host-pool}.ts`、`plugins/remote-access/src/ui/*`、`apps/desktop` 启动页与全仓 10 处 `window.huhuHost` 调用点收口。
当前代码指针：
- 已有：`packages/workbench/src/settings/host.ts`、`packages/workbench/src/engine-client/client.ts`、`packages/workbench/src/health/`、`apps/web/src/web-host.ts`（观察于 `ea1aabcba`，2026-12-27）
- 拟新增：`packages/workbench/src/host/client-host-adapter.ts`、`packages/workbench/src/engine-client/{state-merge-ledger,event-coalescer,host-pool}.ts`、`plugins/remote-access/src/ui/{contributions,RemoteAccessPage,ConnectionDiagnostics}.tsx`、`plugins/remote-access/src/ui/remote-access.css`

## 实施要点
- **`ClientHostAdapter` 三层能力抽象**：收口全仓散落的 `window.huhuHost` 访问为 `useHostCapability()`，显式区分 `Core`、`Mobile`（预留给未来 Android 混合壳的扫码/生物识别/分享/离线草稿）与 `DesktopOnly`；无桌面宿主时全量 UI 优雅降级零未捕获异常。
- **`StateMergeLedger`（PM-155 回归防线）+ `EventCoalescer`（PM-372 防掉帧）**：
  - 基于服务端 `x-huhu-event-epoch` / `x-huhu-event-seq` 水位线：HTTP 快照水位早于本地已收实时事件时严格 Merge-only、绝不回退或删除新实体；引入实体 `tombstones` 防删后复活；
  - 对高频流式事件做 16ms/33ms 合并节流，被遮挡页面暂停无效重绘。
- **多机 `HostPool`**：管理多台已配对 Engine（Mac / Win / Linux），支持主焦点秒切（旧主连接调 `shutdown()` 抛 `BackendShutDown` 拦截晚到响应，硬性测试 #9）与并发伴生隧道聚合同屏告警/运行状态；换中继地址时自动调用 `relink(hostId)` 销毁旧隧道重拨（PM-477）。
- **UI 页面**（严守 `design-system.md` 与确认原型）：
  - 设置 → 远程访问：开启开关、展示二维码与 `huhu://connect?...` 链接、已配对设备列表（含 `/__huhu_presence__` 绿/灰在线状态与单设备一键撤销）、自建中继按 URL 独立配置、Windows 一键放行局域网防火墙；
  - 健康中心 → 连接诊断：实时显示路由（`Loopback / LAN / Tailscale / Mesh / WebRTC / Relay`）、RTT、切换与降级日志；
  - 桌面启动页：除「打开本地 Vault」外新增「连接远程 Vault（粘贴配对链接）」。

## 验收
- [ ] 硬性测试 #9：切机（Host A → Host B）时，Host A 晚到 2 秒的响应被 `BackendShutDown` 拦截，绝不污染 Host B 视图。
- [ ] `StateMergeLedger` 单测覆盖：旧水位 HTTP 快照晚于实时 WS 增量到达时不覆写最新状态；墓碑实体不被旧快照复活；`EventCoalescer` 在 1,000 条/秒事件风暴下合并渲染次数下降 >90%。
- [ ] 无 `window.huhuHost` 环境下（纯浏览器/远程模式）所有核心工作台页面零报错且桌面专有按钮清晰降级。
- [ ] 远程访问配对页与连接诊断页通过 `check-ui-authors`、`check-css-classes`、四主题×三密度视觉对照与确认原型核验。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run packages/workbench/test/state-merge-ledger.test.ts`、`packages/workbench/test/host-pool.test.ts`、`packages/workbench/test/client-host-adapter.test.tsx`、`plugins/remote-access/test/remote-access-page.test.tsx`。
