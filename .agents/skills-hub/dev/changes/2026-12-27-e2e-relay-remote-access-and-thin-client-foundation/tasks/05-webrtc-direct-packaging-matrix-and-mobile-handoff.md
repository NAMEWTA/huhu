# 05 插件 WebRTC STUN 打洞、桌面三端打包矩阵与 `--self-test`

规格：[spec.md](../spec.md#场景-3四级自适应直连与零握手在线探活) · [spec.md](../spec.md#场景-5桌面三端构建矩阵与产物自检)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\alma` (`df7b74cbd`) `server-go/internal/mobilerelay/rtcdirect.go`、`desktop-native/PACKAGING.md`
交付：在 **`plugins/remote-access`** 与 `@huhu/relay-e2e` 补齐无 TURN 的 WebRTC DataChannel STUN UDP 打洞通道（`16 KiB` 分片）；扩充桌面三端构建架构矩阵并落地打包产物校验与 `--self-test` 启动冒烟；冻结面向下一阶段 Android 混合壳的回环代理与协议交接文档。
直接依赖：[03](03-engine-daemon-tunnel-agent-and-adaptive-direct.md) 的 `plugins/remote-access` 响应器与自适应路由、[04](04-thin-client-host-adapter-ledger-and-multi-host-console.md) 的 `ClientHostAdapter`。
边界：写入 `plugins/remote-access/src/engine/rtc-direct.ts`、`packages/relay-e2e/src/rtc-transport.ts`、`apps/desktop/electron-builder.yml`、`scripts/verify-bundle.mjs`、`apps/engine/src/main.ts`（`--self-test`）与 `docs/remote-access.md`。
当前代码指针：
- 已有：`apps/desktop/electron-builder.yml`、`apps/server/scripts/package.mjs`、`apps/engine/src/main.ts`（观察于 `ea1aabcba`，2026-12-27）
- 拟新增：`plugins/remote-access/src/engine/rtc-direct.ts`、`packages/relay-e2e/src/rtc-transport.ts`、`scripts/verify-bundle.mjs`、`docs/remote-access.md`

## 实施要点
- **WebRTC STUN UDP 打洞（可选通道，零 TURN 账单）**：
  - 严格不引入原生 C++ 依赖（不破坏 `npmRebuild: false`）；采用纯 TypeScript WebRTC 实现并保持可开关；
  - 客户端经既有 E2E 隧道发 `POST /__huhu_rtc__ { sdp }` 交换 Offer/Answer，仅使用公共 STUN 收集公网反射地址，双对称 NAT 打不通则稳留 Relay；
  - 打通且测速不慢于 Relay 时，将同一 `E2ESession` 切至 `16 KiB` DataChannel 分片协议（首字节 `0x00/0x02` 二进制、`0x01/0x03` 文本、`0x04/0x05` Ping/Pong，SCTP 高低水位 `1 MiB / 256 KiB` 背压传导）。
- **桌面三端架构打包矩阵与产物自检**：
  - 补齐 `apps/desktop/electron-builder.yml` 目标矩阵：`win (x64, arm64)`、`mac (arm64, x64)`、`linux (x64, arm64: AppImage, deb, rpm)` 与 `electron-updater` 增量更新配置框架（未配签名凭据时明确标记不伪装已签名）；
  - 实现 `apps/engine` `--self-test` 模式与 `scripts/verify-bundle.mjs`：核对目标二进制架构与 SHA-256、在临时目录启动真实打包后的 Engine → 探活 `/healthz` & `/readyz` → 执行核心能力调用 → 优雅退出。
- **文档与 Android 交接契约**：编写 `docs/remote-access.md`，覆盖自建 `apps/relay` 部署（CF Workers / Node + Nginx `access_log off;`）、扫码配对、多机管理及未来 Android Kotlin 本地回环代理接入 `@huhu/relay-e2e` 与 `ClientHostAdapter.mobile` 的完整接口说明。

## 验收
- [ ] WebRTC DataChannel 本地环回/仿真集成测试验证：`16 KiB` 分片收发完整无损、背压水位传导生效、打洞失败平滑保持 Relay 零报错。
- [ ] `scripts/verify-bundle.mjs` 与 `--self-test` 在当前宿主平台上对实际构建产物运行通过（输出架构、SHA-256 与自检回执）。
- [ ] `docs/remote-access.md` 经逐条核对与真实 CLI/配置文件名一致，无失效链接。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run packages/relay-e2e/test/rtc-transport.test.ts`、`apps/engine/test/self-test.test.ts`；构建与 `node scripts/verify-bundle.mjs` 由 Lead 串行执行。
