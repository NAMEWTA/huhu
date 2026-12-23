# 独立差异复审任务（A10 第 2 轮）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gs`（`codex-review-2`，只读审查角色）
- task — `task05.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report05.md`
- 被审工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`）
- 重点复审增量 — `8772ce38a7d67c76c18dca303a57ecd4f53fd770..167d85e53b78907238fa09b90d186a185f28cdb1`（并核对整条分支 `83c8832e432aff0ca6c101c7c446ea95808c3f34..167d85e53b78907238fa09b90d186a185f28cdb1` 零回退）
- 前轮审查报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report04.md`
- 返修回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report15.md`

## 严格只读约束

- 严禁修改任何源码、测试或文档，严禁提交、合并或派发子 Agent。

## 复核清单（逐项查实 B1、M1–M5、N1–N2 已彻底关闭且无新缺陷）

1. **B1（K09 实例安全单写者锁与换主退场）**：
   - 逐行核对 `packages/vault/src/vault.ts` 新锁实现（`renameNoReplace` 独占发布含随机实例文件的非空锁目录、目录与实例文件身份双重校验、失去所有权/核验抛错时停写并注销本实例计时器与退出钩子、正常关闭持锁删 `writer.pid` 再在 `finally` 复验后仅删自己实例文件与非递归 `rmdir`、活 PID 心跳滞后拒绝抢锁、Windows 错误 5 重试仅限目标仍不存在且暂存身份相同）。
   - 检查是否存在滞留锁清理、旧进程退出竞态、误删新锁目录、活进程误判死亡或死进程永远卡锁的问题；同时核对 `proper-lockfile` 是否仍在 `packages/vault` 其他地方使用（如果已完全替换导致 `pnpm knip` 报未用依赖，请作为发现明确标注）。
2. **M1（K09 轮询与重订阅内容哈希基线）**：
   - 核对 `snapshot.ts` 与 `watcher.ts`：健康原生首建是否仍保留单次枚举；轮询降级与重订阅补扫是否建立可比内容哈希（大文件分块读）且同元数据改写零漏报、二次补扫不重复通知。
3. **M2（S4 浏览器包上传 + 全仓 HTTP 信封同批切换）**：
   - 核对 `BrowserPackages.tsx`、`apps/cli/src/commands/call.ts`、`apps/cli/test/public-engine.test.ts`、`engine-endpoint.ts` ↔ `local-control.ts`、`mcp-http.ts`、`plugins/tasks/test/persistence-http.test.ts:2841`、`tests/e2e/workflows/public-host-routing.spec.ts:64–66`、`tests/e2e/workflows/plugin-cold-start.spec.ts:195–199`，确认零遗漏、无字符串兼容残余、`429` 保留 `Retry-After`。
4. **M3（S4 `rejected` vs `unknown` 精确分界 + 409 `VERSION_CONFLICT`）**：
   - 核对 `packages/workbench/src/engine-client/client.ts`（401 立即冻结会话同时保留服务端明确受理前 `rejected` 证据）、`transfer-http.ts` 与 `mail-attachment-http.ts`（提交阶段/后撤权标 `unknown` 保留原业务标识不诱导重发、409 保留 `VERSION_CONFLICT`）。
5. **M4（S6 ZIP 目录资源预算与 ZIP64 一致性校验）**：
   - 核对 `stream-zip.ts` 与 `package.ts` 与 `publish-directory.ts`：条目数上限（65,535）、中央目录预算（8 MiB）、清单 JSON 上限（16 MiB）在入表/解析前执行；ZIP64 locator 磁盘号/盘数/长度/邻接、普通与 ZIP64 一致性、非描述符本地 extra 长度核对严密；Windows 错误 5 独占移动重试不覆盖已有目标、取消检查有效。
6. **M5 + N1 + N2**：
   - 核对 `watcher.ts` 双失败 `AggregateError` 保留主错为 `cause`；`context.ts` 分发前捕获不可变序号与受限事件类型；`capabilities/package.ts` `sha256File` 响应 `AbortSignal` 立即销毁读流并区分未发布/已发布状态。
7. **授权范围与零回退**：确认全部 35 个变更文件严格位于授权清单内，前轮通过的 S1/S2/S3/S7/S8 与 K10/K12 红线无回退。

## 输出要求

- 原子写入审查报告至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report05.md`，顶部明确 `APPROVE` 或 `REQUEST_CHANGES`，末尾保留空的 `## Lead 验收`。
