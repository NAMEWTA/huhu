# 08 账本跨页 5 秒单删撤销持有者与 Q8-A 派生读模型索引 — 交付证据

## 交付范围与提交链

- **工树与分支**：`temp/skills-hub/worktree/wt-slot-2`，分支 `feat/a08-ledger-undo-derived-index`（直接父分支 `feat/workbench-delivery-integration`，基线 `14b4effb6eb8172990b0b0a5b056f762b8e8caa7`）。
- **分支提交演进**：
  - `5f67cc2cc`：首轮实施（跨页 5 秒单删持有者、Q8-A `.huhu/cache/ledger.sqlite` 派生索引、7 种存储故障测试、`plugins/ledger/src/domain/` 2 文件归位至 `shared/` 与文档链接更新）。
  - `f97844203`：第 1 轮返修（`resync` 复核、单调时钟 `performance.now()`、轻量 `noticeId`、`client.ts` 同步关闭复检）。
  - `522de4945`：第 2 轮返修（主体键 `desktop:<vaultId>` / `browser:[vaultId, draftScopeId]`、批量删除防绕过）。
  - `479b17729`：经只读顾问 `t1gr/report02.md` 定案后的两项 Major 闭环修复（常驻 `<LedgerDeletionConnection />` 三处工作台最小接线、写前观察与写后原键核查分离、无需二次临时流握手）。
  - `764c47ca002508e2fb77cd7f4718bbe8fe0e6fd0`（分支最终提交）：收口修复（同一连接三项授权重新读全解除历史 `denied`、Web `resync` 清缓存不重开重试预算、终态回执严格校验 `capability === "ledger.records.confirmBatch"`）。
- **双亲合并入整合线**：`57606868070778fb367bc4966820d7dfdff296f6`（父 1 `045345f799c83da3c02671b7eaccbef58eac4e27`，父 2 `764c47ca002508e2fb77cd7f4718bbe8fe0e6fd0`，`workbench.tsx` 与 A07 零冲突自动合并）。
- **独立审查与顾问记录**：`t1gm/report09.md` → `report10.md` → `report11.md` → 顾问 `t1gr/report02.md` → `t1gm/report12.md` → 终审 `t1gm/report13.md`（`APPROVE`）。

## 行为与红线核验

1. **工作台级跨页 5 秒单删撤销持有者（K04 / K06）**：
   - `plugins/ledger/src/ui/{record-deletion.tsx,deletion-connection.ts,index.tsx,Records.tsx}` 与 `packages/workbench-app/src/workbench.tsx`（仅导入、`handleConnection` 转发与 `withFilter` 插入 `<LedgerDeletionConnection />` 三处局部改动）协作实现主体级常驻绑定。
   - 绑定 `(vaultId, bookId, recordId, version, intentKey)`，切至知识库/首页期间持续保留倒计时 Toast 与单调时钟撤销；到期按原库原版本执行唯一一次 `confirmBatch`（`intentKey === idempotencyKey`），版本冲突保留新版本；切换 Vault 或关窗前按阶段分派单退出参与者，提供立即删除 / 撤销 / 取消离开。
   - 写后结果未知、断连或重启时脱离临时事件流，不重做写前 `list`/`preview`/`confirm`、不换键重发；窄屏与专注模式无侧栏/账本挂载时，同库新客户端获准后自动按原键 `readOperation` 核对结果；Web 同库 A → B → A 切换时 B 不继承 A 的退出拦截、不触发 A 的原键查询；终态回执严格要求 `capability === "ledger.records.confirmBatch"`；单删与批量预览/冻结确认双防绕过。
   - 非阻断观察（`t1gm/report13.md`）：人工注入 `fetch → 手动 setQueryData → 非手动 success` 交错时仅保持拒绝保护（无误放行、无补写），生产路径未对三项授权键手动写回。
2. **Q8-A 纯派生可删索引与 `state.json` 唯一权威真源**：
   - `plugins/ledger/src/engine/derived-index.ts` 使用 Node 24 内置 `node:sqlite` 将派生聚合落盘至 `.huhu/cache/ledger.sqlite`（按库/账本/源版本/业务日/时区校验失效）；`state.json` 格式与 Git 默认排除规则（K02）零变更。
   - 完整覆盖 7 种存储故障条件（可写复用与删后重建、只读库绕过、EROFS、EBUSY、真实 SQLite 独占锁回退、ENOSPC 回滚不污染真源、崩溃截断/旧 schema/坏行重建与重启冷开回读）。
3. **目录归位与共享修复**：
   - `plugins/ledger/src/domain/{financial-health.ts,loans.ts}` 已归位至 `plugins/ledger/src/shared/{financial-health.ts,loan-schedule.ts}`，同步更新 `docs/upstream/ledger.md`、`THIRD_PARTY_NOTICES.md` 与内部引用。
   - `packages/workbench/src/engine-client/client.ts` 增加同步关闭后的 `closed` 复检，防止重连计时器泄漏。

## 验证证据

- **实施者定向单测（`t1gp/report09..13.md`，Windows 11 / Node v24.21.0 / Vitest 3.2.7）**：
  - 最终增量 `764c47ca0`：先红后绿（基线 6 项新增断言均先失败），修复后 `plugins/ledger/test/record-deletion.test.tsx` **57/57**、`packages/workbench-app/test/ledger-deletion-connection.test.tsx` **15/15**（合计 **72/72** 通过，0 失败、0 跳过），4 个改动文件 Oxlint **0 诊断**。
  - 前序完整回归（`479b17729`、`522de4945`、`5f67cc2cc`）：`motion-adoption.test.tsx` **25/25**、`derived-index.test.ts` **8/8**、`entries-engine.test.ts`、`loans.test.ts`、`packages/workbench/test/engine-client.test.ts` 全部通过。
- **Lead 整合树合并后实测（`wt-integration` @ `576068680`，`FreeRAM=33.24 GiB`，`C: 43.01 GiB / 81.9%`，`D: 249.3 GiB / 73.2%`，全机互斥锁串行执行）**：
  - `packages/workbench-app/test/workbench-plugin-filter.test.tsx`：**9/9 通过**（确认 A07 草稿连接零回归）。
  - `packages/workbench-app/test/ledger-deletion-connection.test.tsx`：**15/15 通过**（确认 A08 真实工作台连接与退出协议通过）。
  - `plugins/ledger/test/derived-index.test.ts`：**8/8 通过**（确认 Q8-A 派生索引与 7 种存储故障通过）。
- **待 Lead 在 Wave 1 组级门禁串行执行（未运行，不宣称已过）**：
  - `tests/e2e/workflows/ledger-ux10.spec.ts`（切知识库第 4 秒撤销、首页到期只删原流水、版本冲突保留新版本、取消切库续计并撤销、关窗立即删除），及真实桌面重启/Web 换键核验。

### 整合实跑复核

Lead 复核首轮 Windows 的 `wave1-e2e/a08-ledger.out.log`，`tests/e2e/workflows/ledger-ux10.spec.ts` 单 worker 7 过、0 失败、0 跳过。逐条覆盖即时筛选和独立 Web 下钻、第 4 秒跨页撤销、首页到期仅删原流水、外改冲突保留新版本、取消切库后继续倒计时并撤销、关窗删除、时区改变重算。原件未把重启及 Web 换键列为这七条的独立动作，不能据此推断通过。此为既有分波结果，终版仍需再验。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

[Windows 定向单测](../../2026-12-22-workbench-delivery-program/source/windows-unit-067bc9379.json) 的 record-deletion 57/57 和 derived-index 8/8 均通过。[隔离桌面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-cae23bc33.json) 的 ledger-ux10 与报表共 8/8，含第 4 秒跨页撤销、首页到期、并发更新拒删、取消切库、关窗结算、时区重排及独立 Web 下钻。测试源 cae23bc33，桌面与 Web 产品 dbb40d82c。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

[回查与重连](../../2026-12-22-workbench-delivery-program/source/windows-unit-9bec8ab27.json) 的重同步反例先被旧面包屑拦住，修正真实路由后命中原输入。ac39ffdce 工作台 15/15。插件初轮 55/58，重连夹具用空输入查询元数据导致核权提前退出。按真实三元查询键取值后 58/58，保留原键与不并发断言。
