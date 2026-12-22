# 10 内核、Vault 与传输底座等价加固

规格：[spec.md](../spec.md) 第二节、[decisions.md](../decisions.md) D-03/D-04、[performance-engineering.md](../performance-engineering.md) 第二、三、五节（K09/F09–F16）、[architecture-and-code-audit.md](../architecture-and-code-audit.md) 第一、二节。
共享上下文：[plan.md](../plan.md) 共享上下文（严格保持单写者锁正确清理顺序与字节级随包技能校验，绝不删安全护栏）。
影响关系：夯实引擎启动回滚、订阅先行监视、HTTP/WS 传输可靠性与流式解压底座；为 `11`（内置插件清单统一与 120 列重排）、`12`（受限检索增量索引）、`20`（SSH/HomeCLI）与 `22`（流式包导入）提供前置底座。
交付：`boot.ts` 失败完全回滚与 `VaultIndex` 首建取消（**严格保留 `Vault.close()` 持锁期间删 `writer.pid` 再在 `finally` 释放锁的顺序**）；`VaultWatcher` 统一**先订阅并缓冲事件再枚举补漏**（保留轮询降级、重订阅、取消重开与随包技能字节校验，K09）；统一 HTTP 错误信封与按主体限流（完整保留 `429` 重试字段，F13）；WS 断连释放大缓冲并改 O(1) 环形队列（256 × 4 MiB 理论帧预算，24h 会话寿命单列，F10）；`importPackage` 改为流式解压淘汰同步 `readFileSync+unzipSync`；`HerdrClient` 信用合并与 CLI SSH 续传跳过已上传偏移；`NotificationStore`/`GatewayAudit` 避免满额每次全重写。
直接依赖：无（与 `02`/`03`/`04`/`06`/`08` 目录边界完全无交集，可安全并行）。
边界：唯一写入者覆盖 `apps/engine/src/boot.ts`（仅回滚/取消/订阅先行，不在此票抽离插件登记表）、`packages/vault/src/{watch,package,lock,index}/**`、`packages/kernel/src/server/**`、`packages/workbench/src/engine-client/**`、`packages/cli/**`；严禁改动 `PlanDatabase` DELETE 模式或外部插件隔离权限（K10/K12）。
当前代码指针：`apps/engine/src/boot.ts:242-246,844-868`、`packages/vault/src/watch/watcher.ts:51-52,134-141,208`、`snapshot.ts:21-54`、`packages/vault/src/package/package.ts:33-48,169-226`、`packages/kernel/src/server/`；实施前复核行号与 8 个游离文件准确路径。

## 实施要点
- **K09 硬红线**：① `Vault.close()` 必须保持持锁删 `writer.pid` + `finally` 释放锁；② 启动合并枚举时必须先启动 watcher 订阅与事件缓冲，再执行单次目录枚举补漏，严禁先枚举后订阅留下竞态窗口；③ 随包 `bundled-skills` 保持字节级校验，禁止降级为仅看版本字符串。
- 流式 `importPackage` 保持对 `PlanDatabase` 的显式排除（`package.test.ts:92`），并保留临时目录原子清理与遇同名目标拒绝覆盖保护。

## 验收
- [ ] `boot.ts` 启动中途抛错能彻底回滚锁、watcher 与已启资源，取消 `VaultIndex` 首建不留孤儿句柄；`Vault.close()` 单写者锁并发与异常回归全绿；由 `packages/vault` 与 `apps/engine` 定向单测验证。
- [ ] `VaultWatcher` 先订阅缓冲再枚举补漏，验证枚举期间外部写入零丢失、轮询降级与重订阅正常、随包技能单字节篡改仍能检出；由 `packages/vault` 单测验证。
- [ ] HTTP 限流 `429` 返回完整结构化信封与重试字段；WS 断连释放缓冲与 O(1) 环形队列、流式 `importPackage`（含取消清理与 `PlanDatabase` 排除）、`HerdrClient` 信用合并、SSH 续传跳过偏移、`NotificationStore`/`GatewayAudit` 增量落盘均有定向单测通过。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run` 覆盖 `packages/vault`、`packages/kernel`、`apps/engine`、`packages/cli` 受影响测试文件。
- Lead 复核单写者锁测试、大包流式导入峰值内存并与 [01](01-perf-baselines-e1-e3.md) E2 基线对比。
