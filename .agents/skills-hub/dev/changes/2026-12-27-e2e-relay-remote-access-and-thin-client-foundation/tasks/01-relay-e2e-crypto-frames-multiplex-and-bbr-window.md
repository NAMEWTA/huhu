# 01 新建 `packages/relay-e2e` 密码学、帧复用与 BBR 流控

规格：[spec.md](../spec.md#场景-1一设备一-key-零信任-e2e-握手与防-mitm--防伪造吊销) · [spec.md](../spec.md#场景-2高可靠隧道复用bbr-动态流控与-30-秒无损停车续传)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\alma` (`df7b74cbd`) `shared/lib/relayE2E/{crypto,frames}.ts`、`server-go/internal/relaye2e/{frames,session}.go`、`server-go/internal/mobilerelay/window.go`
交付：创建纯标准 WebCrypto 同构包 `@huhu/relay-e2e`（零 Node 专有依赖），落地一设备一 `keyId` 配对 URI 编解码、三步 ECDH P-256 + HKDF + AES-256-GCM 握手与吊销证明、二进制内帧 + deflate 压缩、HTTP/WS 多路复用器与 BBR 动态下载流控窗口。
直接依赖：无
边界：独占写入 `packages/relay-e2e/*` 并更新 `pnpm-workspace.yaml` / `tsconfig.json`。
当前代码指针：
- 拟新增：`packages/relay-e2e/package.json`、`packages/relay-e2e/src/{crypto,frames,session,window,multiplex,pairing,index}.ts`、`packages/relay-e2e/test/{zero-plaintext,resume-4000,flow-control}.test.ts`

## 实施要点
- `pairing.ts`：`huhu://connect?u=...&h=<hostRoutingId>&kid=<keyId>&k=<pairSecret>&v=<vaultId>&e2e=1` 解析与校验；强制 `e2e=1`。
- `crypto.ts` + `session.ts`：
  - 使用标准 WebCrypto `ECDH P-256`、`HKDF-SHA256`、`AES-256-GCM`、`HMAC-SHA256`；
  - `transcript = SHA256("huhu-relay-e2e/v1" || utf8(kid) || utf8(vaultId) || epk_i || epk_r || n_i || n_r)`，以 `pairSecret` 为 HKDF Salt 派生 `c2s`/`s2c`/`cr`/`ci`，常量时间比对 `cr`/`ci`；
  - 吊销证明：`HMAC-SHA256(oldSecret, "huhu-key-revoked" || n_i)`；
  - AEAD 帧格式 `[0x00000000 (4B)][u64 BE counter (8B)][ciphertext][16B tag]`，支持 `so: 1` 严格保序与 `1024-bit ReplayWindow`。
- `frames.ts` + `window.ts` + `multiplex.ts`：
  - 二进制内帧 `[0x00][u32 BE headLen][Header JSON][Raw/Deflate Payload]`，`gz: 1` 对 `>= 1024B` 且至少省 64B 的 `wmsg` 启用 RFC 1951 deflate（解压硬限 `64 MiB`），单外层帧硬限 `32 MiB - 64 KiB`；
  - BBR 动态下载窗口 `256 KiB .. 16 MiB`（`rtt <= 1.25*minRTT+20ms` 时 `×1.5`，`rtt > 2*minRTT+50ms` 时 `×0.7`）；**已取消请求的在途响应字节照常计入 `hrack` 防窗口泄漏**；上传 `hbody`/`hack` 每 `256 KiB` 确认；每个 `hreq`/`wopen` 默认上限超时 `45_000ms`（防 PM-267）。

## 验收
- [ ] 硬性测试 #1/#2：内存模拟中继拦截全部字节，断言零明文路径/Header/Body/`pairSecret`；篡改 `epk` 或任意 1 bit 密文必握手/解密失败断开。
- [ ] 硬性测试 #3：伪造 `key-revoked` 帧被客户端拒信，正确旧密钥签名的 `key-revoked` 被客户端验签接受并停连。
- [ ] 硬性测试 #7/#8：100 KB/s 限速 10 MB 下载期间并发普通请求 `< 500ms` 返回；连续取消 20 次下载后下载窗口恢复满额零泄漏；>64 MiB 压缩炸弹被拒绝。
- [ ] 纯 WebCrypto 检查：包内无任何 `node:*` 导入，可在 Node 24 与浏览器/Worker 环境同时运行。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run packages/relay-e2e/test/zero-plaintext.test.ts`、`packages/relay-e2e/test/flow-control.test.ts`、`packages/relay-e2e/test/session.test.ts`。
