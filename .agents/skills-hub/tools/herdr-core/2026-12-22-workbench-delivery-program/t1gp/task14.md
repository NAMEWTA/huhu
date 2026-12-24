# 派发任务（A10 — 内核、Vault 与传输底座等价加固）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task14.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report14.md`
- 业务票据 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\10-engine-vault-and-transport-hardening.md`（只读，由 Lead 独占维护）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`，基线 `83c8832e432aff0ca6c101c7c446ea95808c3f34`）

## 目标与参考依据

完整阅读以下权威文档中与 A10 相关的章节：
1. 票据：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\10-engine-vault-and-transport-hardening.md`
2. 性能与稳定性工程手册：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\performance-engineering.md`（第三节 3.1 与第五节 S1–S8）
3. 规格与决定：`spec.md` 第二节、`decisions.md` D-03/D-04、`plan.md` 共享上下文

在 **100% 保持行为与安全不变量等价、遵守零兼容直接替换原则** 的前提下，一次性高质量交付 A10 全部加固项：

### 1. 启动回滚、单写者锁与 `VaultIndex` 首建取消（K09 / S5）
- **`Vault.close()` K09 硬红线（严禁反转）**：`packages/vault/src/vault.ts` 必须严格保持“持锁期间删除 `writer.pid`，并在 `finally` 中释放单写者锁”的顺序；补全获锁后写 `writer.pid` 失败、重复关闭以及所有权校验的回滚保护，确保旧实例绝不误删新竞争打开者刚写入的 `writer.pid`。
- **`apps/engine/src/boot.ts` 全阶段失败倒序回滚**：启动任意阶段（包括 `syncSkills`、`index.build()`、`watcher.start()`、`plugins.reconcile`、`exposure.initialize`、控制句柄或端口绑定）中途抛错时，彻底倒序回滚已启资源（停止 scheduler/timer、取消并关闭 `VaultIndex`、关闭 watcher/server/plugins/publicAccess、正确调用 `vault.close()`），绝不遗留孤儿句柄、监听或滞留写锁。（**本票不抽离 `boot.ts` 的内置插件登记表，也不强拆 `boot.ts` 行数，那是 A11 的范围。**）
- **`VaultIndex` 首建取消与显式关闭**：`packages/vault/src/index/vault-index.ts` 支持首建期间响应 `cancel()`/`AbortSignal`，并在引擎回滚/关闭时显式关闭 SQLite，防止孤儿句柄或首建中断后继续写入。
- **`EventBus.publish` 订阅异常可诊断**：避免空 `catch` 静默吞掉订阅者异常，安全隔离单个订阅者错误并输出可诊断日志。
- **随包技能字节级校验（K09 硬红线）**：`apps/engine/src/bundled-skills.ts` / `packages/vault/src/bundled-skills.ts` 严格保持清单内文件字节级校验、保留清单外用户文件、异常上报健康中心（严禁降级为仅比版本号）；消除开发态重复双重读哈希或冗余开销即可。

### 2. `VaultWatcher` 先订阅缓冲再枚举补漏（K09）
- `packages/vault/src/watch/watcher.ts` 与 `snapshot.ts`：
  - **K09 硬红线**：先启动原生监听器订阅并开启启动事件缓冲队列，再执行单次目录枚举，随后用缓冲队列差分补齐枚举期间到达的外部写入/删除/重命名，彻底消除“先枚举后订阅”的竞态漏变更窗口。
  - 文件身份有效时跳过启动期全库无条件内容读哈希，改为在变动比较或同大小同时间戳疑点时按需哈希（**绝不以 inode 相同推断内容未变**）。
  - 完整保留轮询降级（`forcePolling` / 原生监听异常）、Linux 新增目录子项补扫与重订阅、取消/关闭清理与自写回声过滤。
  - `boot.ts` 协同避免启动期对同一目录树的重复冗余全量扫描。

### 3. 统一 HTTP 错误信封与按主体限流（S4 / F13）
- `packages/kernel/src/server/capability-http.ts`（及相关 HTTP 处理器）与 `packages/workbench/src/engine-client/client.ts`：
  - 统一所有错误响应（含 `400`、`401`、`413`、`429`、非 JSON 等）为标准结构化 `CapabilityResult` 错误信封，**完整保留 `429` 的 `code`、`message`、`retryable` 及重试等待字段（`retryAfterMs`/`Retry-After`）**，确保 `EngineClient` 正确解析结构化错误而非读出 `undefined`。
  - 非 Web 与 Web 限流桶按实际调用主体隔离，避免单主体打满连带阻塞其他主体。

### 4. WS 断连释放大缓冲、精准投递与 O(1) 环形队列（S1 / F10）
- `packages/kernel/src/server/ws-workbench.ts` 与 `ws-events.ts`：
  - 维护 `scope.clients: Set<WebSocket>` 实现按活跃连接精准投递（消除嵌套循环扫描）。
  - `EventReplay` 改为 O(1) 环形队列（避免 `Array.shift()` O(n) 退化），保留 256 × 4 MiB 理论帧预算与独立的 24h 会话寿命模型。
  - 断连超短宽限期后释放大帧缓冲，仅保留轻量水位，重连超出窗口时明确下发 `resync`。

### 5. `importPackage` 流式 ZIP 解压（S6）
- `packages/vault/src/package/package.ts`（配合已有 `bounded-zip.ts` 或 `fflate` 流式 `Unzip`）：
  - 淘汰 `readFileSync(zipPath) + unzipSync(zipBytes)` 整包一次性读入与全量常驻内存模式，改为**流式分块读取与流式解压落盘到临时目录**（校验单个条目 `MAX_FILE_BYTES` 200 MiB、累计 `MAX_TOTAL_BYTES` 4 GiB、非法/重复/清单外路径、每个文件流式 SHA-256 与大小核验、清单完整性与 `.huhu/vault.json` 校验）。
  - **严守 K10 与既有安全护栏**：完整保留对 `PlanDatabase`（自动化数据库）及所有本地态的显式排除（`package.test.ts:92` 零破坏）、支持 `AbortSignal` 取消时原子清理临时目录、保留同名非空目标目录拒绝覆盖保护（`renameNoReplace`）。

### 6. 传输与运行态稳定性收敛（S2 / S3 / S7 / S8）
- **`packages/herdr-client/src/**`**：合并信用窗口单计时器（避免重排/重复定时器）与优化分片缓冲（减少高频 `Buffer.concat` 拷贝）。
- **`apps/cli/src/commands/ssh-files.ts`**：大文件 SSH 续传跳过已上传偏移 `upload.offset`，同时完整保留源摘要、意图键与服务端回执校验。
- **`packages/kernel/src/notifications.ts` 与 `gateway-audit.ts`**：避免达到容量上限后每次单条追加都整文件全量重写（改用增量追加 + 达阈值后有界压缩/轮转），完整保留重启回读、有序截断和原子落盘语义。
- **`packages/kernel/src/server/transfer-handles.ts`**：增加明确容量上限，但**绝不静默驱逐在途传输句柄**（优先回收过期/终态句柄，满额且全在途时返回明确结构化过载错误）。
- **`packages/kernel/src/server/task-mcp.ts`**：收敛每令牌独立定时器为共享调度定时器，确保撤权与到期判断**不延迟**。
- **`packages/kernel/src/capabilities/{home.ts,system.ts}`**：消除固定 `.pid.tmp` 临时文件名，改用随机唯一临时后缀 + 原子改名（S3）。
- **`apps/desktop/src/main/engine-supervisor.ts`**：`whenReady()` 在引擎停机或崩溃时明确 reject 等待者，避免永久挂起（S7）。
- **`packages/kernel/src/idempotency.ts` / `operation-receipts.ts`**：严格保留两者分治与 `damaged` 安全停写语义（绝不给持久意图加短 TTL 或放行歧义写），仅按 S2 改善 Windows 瞬态文件锁的有界探测与清晰错误语义（如适用）。

## 严格写入范围与红线

- 允许修改：`apps/engine/src/{boot.ts,bundled-skills.ts}`、`packages/vault/src/{vault.ts,bundled-skills.ts,watch/**,package/**,index/vault-index.ts}`、`packages/kernel/src/{server/**,events.ts,notifications.ts,gateway-audit.ts,idempotency.ts,operation-receipts.ts,dispatcher.ts,capabilities/home.ts,capabilities/system.ts}`、`packages/workbench/src/engine-client/**`、`packages/herdr-client/src/**`、`apps/cli/src/**`、`apps/desktop/src/main/engine-supervisor.ts`，以及上述包对应的 `test/**`。
- **绝对禁止**：
  - 严禁修改 `plugins/**`（尤其 `plugins/mcp/**`、`plugins/automations/**` 的 `PlanDatabase` DELETE 模式）或 `packages/workbench-app/**`。
  - 严禁修改 `packages/kernel/src/permissions.ts` 与外部插件隔离权限（K12）。
  - 严禁触碰 `package.json` 版本号、锁文件或任何 Change 文档。
  - 严禁派发子 Agent、合并或推送分支。

## 验证与交付要求

- 按规则在互斥锁内串行逐文件运行受影响单测（前置 `TEMP`/`TMP=D:\Document\code\huhu\temp\win-tmp`、`GIT_CEILING_DIRECTORIES=D:\Document\code\huhu\temp`、`PATH` 前置 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin`）：
  - 覆盖 `packages/vault/test/`（单写者锁、`watcher`、`package`、`vault-index`、`bundled-skills`）、`packages/kernel/test/`（HTTP 信封/限流、WS replay/断连、`notifications`、`gateway-audit`、`transfer-handles`、`task-mcp`）、`apps/engine/test/`（`boot` 回滚/取消）、`packages/workbench/test/engine-client.test.ts`、`packages/herdr-client/test/`、`apps/cli/test/`、`apps/desktop/test/`（`engine-supervisor`）。
- 对全部改动 TS 文件在互斥锁内执行定向 `oxfmt --write` 与 `oxlint -c oxlint.json` 确保 0 诊断。
- 严禁运行构建、全量测试、全仓 typecheck、全仓 lint、knip 或 E2E。
- 在 `wt-slot-2` 上提交清晰 commit，确保工作区干净、`git diff --check` 通过。
- 原子写入回执到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report14.md`，明确列出各单测文件通过数、红线自检、以及交 Lead 复测的大包流式 `importPackage` 内存对比指针，末尾保留空的 `## Lead 验收`。
