# 派发任务（A10 第 1 轮全面返修与全仓 HTTP 信封同步）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task15.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report15.md`
- 审查报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report04.md`（请逐条完整阅读）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`，当前 HEAD `8772ce38a7d67c76c18dca303a57ecd4f53fd770`）

## 目标与追加授权

逐项关闭 `t1gs/report04.md` 中的全部 **B1、M1–M5、N1、N2**，并按根 `AGENTS.md` 零兼容“一次切换到位、所有调用方同批修改”原则，同步切换报告清点出的全部旧 HTTP 错误消费方与测试断言。

### 追加授权修改范围（在原 A10 范围基础上仅追加以下路径）
1. `packages/workbench/src/settings/BrowserPackages.tsx`（及对应单测）
2. `packages/vault/src/engine-endpoint.ts` 与 `apps/engine/src/local-control.ts`（及对应单测）
3. `packages/kernel/src/server/mcp-http.ts`（及对应单测）
4. `plugins/tasks/test/persistence-http.test.ts`（仅更新第 2841 行旧字符串错误断言并保留 401 状态校验）
5. `tests/e2e/workflows/public-host-routing.spec.ts`（仅更新第 64–66 行旧字符串错误断言，E2E 只改不跑）
6. `tests/e2e/workflows/plugin-cold-start.spec.ts`（仅更新第 195–199 行旧字符串错误断言，E2E 只改不跑）
7. `apps/cli/test/public-engine.test.ts`（更新第 303–308 行模拟拒绝分支使用结构化错误信封）

严禁修改其他 `plugins/**` 生产源码、`packages/workbench-app/**`、`packages/kernel/src/permissions.ts`、`PlanDatabase` DELETE 模式、锁文件或 Change 文档。

## 逐项修复要求

1. **B1（K09 丢失锁所有权后的安全退场与单写者锁防护）**：
   - 修复 `packages/vault/src/vault.ts` 在 `publishOwner` 发现锁已被更换、核验锁异常或关闭时发现不匹配的路径：
     - 严格区分“仍持有锁”与“已失去所有权 / 核验失败不确定归属”；
     - 凡已失去所有权或无法证实归属当前实例时，**绝不调用按路径删除锁目录的 `proper-lockfile` `release()`**，且必须彻底注销本实例在 `proper-lockfile` 的后台续期定时器与进程退出清理钩子（避免后台续期抛未捕获异常或进程退出时按路径误删新写者 B 的锁！——请核对 `proper-lockfile` 实现或采用精确实例安全机制/受控自有锁清理，保持正常路径“持锁删 `writer.pid`，`finally` 释放锁”的 K09 顺序不变）。
   - 补齐覆盖分进程/模拟换主（锁目录在发布前或首次关闭前被 B 接管）、核验异常与旧进程退出场景的回归单测，证明 B 的锁与 `writer.pid` 均完好、第三个写者 C 仍被拒绝、A 不再续期或误删。
2. **M1（K09 轮询降级与重订阅补扫不漏同元数据改写）**：
   - 修复 `packages/vault/src/watch/snapshot.ts` 与 `watcher.ts`：在缺乏连续原生事件证据的场景（轮询降级、重订阅空窗、时间精度不足卷的补扫等），为受管文件建立可比较的内容哈希基线或保守重算内容校验，绝不能因 `size` / `identity` / `mtimeNs` / `ctimeNs` 相同且旧哈希均为 `null` 而漏报改写；保留健康原生路径首建的单次枚举优势。
   - 在 `watcher.test.ts` 补充前后 `size`/`identity`/`mtimeNs`/`ctimeNs` 全部相同（用固定时间或等价夹具）且无原生事件到达时的改写检测与最终内容更新回归。
3. **M2（S4 浏览器包上传真缺陷 + 全仓旧 HTTP 消费方与断言同批切换）**：
   - `packages/workbench/src/settings/BrowserPackages.tsx`：接入/复用标准结构化错误解码（告别 `[object Object]` 与非 JSON 解析异常），保留会话冻结与操作结果语义并补单测。
   - `apps/cli/src/commands/call.ts`：删除旧字符串 `error` 兼容分支，保留非 JSON 状态回退与 `429` `Retry-After` 等待值（并更新 `apps/cli/test/public-engine.test.ts` 模拟服务）。
   - `packages/vault/src/engine-endpoint.ts` ↔ `apps/engine/src/local-control.ts`：两端同步切换为结构化错误信封（400/409 及非 JSON 回退）并补单测。
   - `packages/kernel/src/server/mcp-http.ts`：保持正常 JSON-RPC 协议契约不变，统一第 235–247 行 503 恢复状态保存失败为结构化错误信封，并补齐 429 `Retry-After` HTTP 响应头。
   - 同步更新三处旧测试断言：`plugins/tasks/test/persistence-http.test.ts:2841`（核对 401 + `ok: false` + `PERMISSION_DENIED`）、`tests/e2e/workflows/public-host-routing.spec.ts:64–66`（400 + `INVALID_INPUT` + `ambiguous-credentials`）、`tests/e2e/workflows/plugin-cold-start.spec.ts:195–199`（404 + `NOT_FOUND` + `MCP 服务未启用`）。
4. **M3（S4 明确区分受理前 `rejected` 与提交阶段/后撤权 `unknown` + 保留 409 `VERSION_CONFLICT`）**：
   - `packages/workbench/src/engine-client/client.ts`：遇到写请求 401 时立即冻结会话，同时先解析响应信封，保留服务端明确的受理前 `rejected` 证据；仅当信封标明 `unknown` 或无法解码时才保守归为 `unknown`。
   - `packages/kernel/src/server/transfer-http.ts` 与 `mail-attachment-http.ts`：按是否已进入提交/发布阶段区分 `rejected` 与 `unknown`（已进入提交后撤权不得标为 `rejected` 误导重发，保留原业务标识供查回执）；保留 409 的 `VERSION_CONFLICT` 错误码（不降级为 `INVALID_INPUT`）。
   - 补齐对应单测覆盖。
5. **M4（S6 流式 ZIP 目录资源独立上限与 ZIP64 完整一致性校验）**：
   - `packages/vault/src/package/stream-zip.ts` 与 `package.ts`：
     - 在条目入表（Map/Set/Array）前施加独立的条目数上限与中央目录元数据字节总预算，并限制清单 JSON 解析规模上限（导出与导入使用一致可支持的边界）；
     - 完整核对 ZIP64 locator 磁盘号、总盘数、尾记录声明长度与 locator 相邻关系，以及非描述符条目的本地 ZIP64 extra 字段与中央目录长度严格一致。
   - 在 `packages/vault/test/package.test.ts` 补齐合法 ZIP64、矛盾本地附加字段、尾记录边界、超条目数、超元数据预算与超大清单的拒绝测试。
6. **M5（S5 `watcher.start()` 清理异常不覆盖主错）**：
   - 修复 `packages/vault/src/watch/watcher.ts`：`start()` catch 块在清理失败时保留原始主错并汇总清理错（绝不覆盖主错），并在 `boot-rollback.test.ts` / `watcher.test.ts` 补双失败注入回归，验证原始主错、索引关库与写锁可重开。
7. **N1 + N2（S5 不可变事件序号捕获 + S8 摘要流取消）**：
   - `packages/kernel/src/context.ts`：分发前捕获本地生成的不可变序号与受限事件类型用于错误日志，补测监听器改写 `event.id` 后拒绝仍记录原始序号且零泄漏。
   - `packages/kernel/src/capabilities/package.ts`：`sha256File` 接入 `AbortSignal` 立即中止读取流，区分未发布取消清理与已发布状态不撤销/不换键，补测覆盖。

## 验证与提交

- 互斥锁内串行逐文件运行所有受影响单测文件（含新增的 `BrowserPackages` 测试、`plugins/tasks/test/persistence-http.test.ts`、`apps/cli/test/public-engine.test.ts` 及原 A10 受影响单测；E2E spec 只改不跑）。
- 对全部改动 TS/TSX 文件执行定向 `oxfmt --write` 与 `oxlint -c oxlint.json` 确保 0 诊断。
- 严禁运行 E2E、全量测试、构建、typecheck、knip。
- 在 `wt-slot-2` 追加新 commit（不 amend/rebase），确保工作区干净、`git diff --check` 通过。
- 原子写入回执到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report15.md`，末尾保留空的 `## Lead 验收`。
