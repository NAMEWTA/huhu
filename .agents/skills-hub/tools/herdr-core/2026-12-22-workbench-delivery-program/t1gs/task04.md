# 独立差异审查任务（A10 第 1 轮）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gs`（`codex-review-2`，只读审查角色）
- task — `task04.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report04.md`
- 被审工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`）
- 审查范围 — `83c8832e432aff0ca6c101c7c446ea95808c3f34..8772ce38a7d67c76c18dca303a57ecd4f53fd770`
- 业务票据 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\10-engine-vault-and-transport-hardening.md`
- 性能手册 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\performance-engineering.md`（第三节 3.1 与第五节 S1–S8）
- 实施回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report14.md`

## 严格只读约束

- **严禁修改任何工作树的源码、测试或文档**，严禁执行提交、合并或派发子 Agent。

## 审查清单（逐项查实代码与红线，不轻信回执自述）

1. **授权范围与 K10 / K12 红线**：
   - 核实全部 57 个文件仅限于授权范围（含 Lead 在线追加授权的 `packages/kernel/src/context.ts` 与 `packages/kernel/src/capabilities/package.ts`），未触碰 `plugins/**`、`packages/workbench-app/**`、`packages/kernel/src/permissions.ts`、外部插件隔离权限、`PlanDatabase` DELETE 模式或锁文件。
   - 核实回执提示的两处范围外旧 HTTP 断言（`plugins/tasks/test/persistence-http.test.ts:2841` 与 `tests/e2e/workflows/public-host-routing.spec.ts:66`）及全仓是否存在其他仍按旧字符串 `error` 消费 HTTP 错误的调用方或测试（按零兼容“一次切换到位、所有调用方同批修改”规则逐一排查）。
2. **K09 单写者锁、`boot.ts` 回滚与 `VaultIndex` 首建取消**：
   - 逐行核对 `packages/vault/src/vault.ts`：`Vault.close()` 是否严格在**持锁期间**核验锁/PID 文件实例并删除 `writer.pid`，在 `finally` 中释放锁？写 `writer.pid` 失败、删除异常、重复关闭、竞争打开者 B 写入后旧实例 A 关闭是否绝不误删 B 的 `writer.pid`？
   - 核对 `apps/engine/src/boot.ts`：任意阶段抛错（技能同步、watcher、index、插件、exposure、端口占用等）是否完整倒序清理已启资源（无泄漏 timer/handle/SQLite/锁），清理异常是否不掩盖主错？`VaultIndex` 取消后是否绝不继续写 SQLite 且正确关闭句柄？
   - 核对 `packages/kernel/src/context.ts` / `boot.ts` 的 `EventBus.publish` 异常隔离日志是否绝不输出载荷/路径/凭据。
   - 核对 `bundled-skills.ts` 是否严格保留**字节级校验**、保留用户清单外文件与健康问题上报，未降级为仅比版本号。
3. **K09 `VaultWatcher` 先订阅缓冲再枚举补漏**：
   - 逐行核对 `packages/vault/src/watch/watcher.ts` 与 `snapshot.ts`：是否严格先订阅原生事件并缓冲，再执行单次目录枚举，再用缓冲差分补齐枚举期到达的外部变更？是否消除枚举与订阅间竞态漏变更？
   - 核对跳过启动全库内容哈希时，是否存在“仅凭 inode/mtime/size 相同误判内容未变”的风险？自写回声、回收站立即还原、轮询降级、Linux 新目录补扫、重订阅、取消关闭清理是否严密？
4. **S4 统一 HTTP 错误信封与按主体限流**：
   - 核对 `capability-http.ts`、`http-app.ts`、`mail-attachment-http.ts`、`public-host-http.ts`、`public-web-session-http.ts`、`public-workbench.ts`、`transfer-http.ts` 与 `packages/workbench/src/engine-client/client.ts`：所有 HTTP 错误（400/401/413/429/非 JSON）是否统一标准结构化信封、`429` 完整保留重试字段、限流桶按实际调用主体隔离（不串主体），且客户端解析无回归？
5. **S1 WS 断连释放大缓冲、按组精准投递与 O(1) 环形队列**：
   - 核对 `ws-workbench.ts` 与 `ws-events.ts`：是否按 `scope.clients` 精准投递、环形队列边界（回绕、满额淘汰、空队列、游标过期 `resync`）、断连宽限后释放大帧并留水位、重连取消宽限、256 会话与 24h 寿命独立性均无竞态或内存泄漏？
6. **S6 流式 ZIP 解压 `importPackage`**：
   - 逐行核对 `packages/vault/src/package/stream-zip.ts` 与 `package.ts`：ZIP 中央目录解析、ZIP64/data descriptor/畸形偏移/路径穿越/大小写重名/条目数与压缩炸弹（单件 200 MiB、累计 4 GiB）、流式 CRC32 + SHA-256 + 精确字节数校验、清单外文件与缺失文件检查、**K10 自动化 `PlanDatabase` 排除**、`AbortSignal` 块间取消清理暂存、`renameNoReplace` 防覆盖是否严密无漏洞？是否确实淘汰了整包 `readFileSync + unzipSync`？
7. **S2 / S3 / S7 / S8 传输与运行态稳定性**：
   - 核对 `herdr-client/{client,frames}.ts`（信用合并、帧分片解析）、`apps/cli/src/commands/ssh-files.ts`（`offset` 续传与摘要/意图/回执保持）、`notifications.ts` & `gateway-audit.ts`（增量落盘与压缩边界、截断与崩溃安全）、`transfer-handles.ts`（上限且绝不驱逐在途句柄）、`task-mcp.ts`（共享定时器不延迟撤权与到期）、`capabilities/{home,system}.ts`（随机唯一临时名 + 原子写）、`engine-supervisor.ts`（停机/崩溃 reject `whenReady`）、`idempotency.ts` / `operation-receipts.ts`（Windows 瞬态锁有界探测且绝不重放写/破坏 `damaged` 语义）、`dispatcher.ts`（取消等待边界）。

## 裁决与输出格式

- 原子写入审查报告至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report04.md`。
- 顶部明确给出 `APPROVE` 或 `REQUEST_CHANGES`，按 `Blocker` / `Major` / `Minor` 分类并给出文件路径、行号与精确推理，明确列出全仓排查出的所有旧 HTTP 断言/调用方（若有），末尾保留空的 `## Lead 验收`。
