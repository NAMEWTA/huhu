# task09.md A08 独立只读审查（`feat/a08-ledger-undo-derived-index`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gm`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gm`，`codex-review-1`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task09.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\task09.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report09.md`
- 工作目录 — `D:\Document\code\huhu`（只读审查，严禁改写任何工作树文件）

## 审查对象与参考契约

- 实施者：`t1gp`（`wt-slot-2`，分支 `feat/a08-ledger-undo-derived-index`）
- 差异范围：`14b4effb6eb8172990b0b0a5b056f762b8e8caa7..5f67cc2cccdf5d062d653586c70d60904f616b96`（15 文件，+1061 / -68）
- 实施任务与回执：`t1gp/task09.md`、`t1gp/report09.md`
- 权威业务契约：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\08-ledger-cross-page-undo-and-q8a-derived-index.md`、同目录 `spec.md`、`decisions.md`（Q8-A）、`plugin-experience-blueprint.md`（B9 与第二节第 7 条 K04）、`performance-engineering.md`（第四节）与根 `AGENTS.md`。

## 独立审查维度（仅审本范围真实 diff，不得修改任何源码）

1. **规格与数据一致性轴**：
   - **B9 / K04 跨页 5 秒单删撤销持有者**：核对 `plugins/ledger/src/ui/record-deletion.tsx` 与 `Records.tsx`：
     - 完整绑定 `(vaultId, bookId, recordId, version, intentKey)`；切至 Notes/Home/其他页期间绝不提前 flush、不因 `Records` 卸载而丢失倒计时或删除，第 4 秒撤销不发任何写请求；
     - **重点排查**：当 `Records` 已卸载（用户切到 Notes/Home 后）再触发切库或关窗时，退出结算确认弹窗能否在页面中正常渲染、显示并可操作？！（如果确认对话框只挂在 `Records` 内，用户切到 Notes 后关窗时弹窗是否会挂不出来导致 `waitForUser` 永不结算？！请重点追踪这一路径！）
     - 核对到期提交/立即删除时的并发版本冲突拒删、未知响应按原 `intentKey` 查回执不换键重发、快速连删两笔流水（或待删中再次删除另一笔）、切库/重建连接/撤权清理计时器与 Toast、以及关窗确认默认聚焦“取消离开”与 Esc 行为。
   - **Q8-A 内存读模型与 `.huhu/cache/ledger.sqlite` 纯派生索引**：
     - 核对 `store.ts`、`derived-index.ts`、`index.ts`：严守 `state.json` 唯一权威真源零格式变化、零双写、绝不把账本加入 Git 默认同步；
     - 核对缓存键是否完整覆盖 `(vaultId, bookId, sourceVersion, businessDay, timeZone, queryParams)` 且在源内容外部同修订改写或删档重建时无陈旧命中；核对 `.huhu/cache/ledger.sqlite` 路径安全（符号链接拒绝、不写只读库、异常回退、句柄占用/关闭释放防 Windows 删除目录失败、WAL vs DELETE 模式与残余文件清理、是否被备份包与 Git 同步排除）；
     - 核对 7 种存储故障矩阵测试（可写、只读库、介质只读、句柄占用/真实独占锁、ENOSPC、崩溃截断/损坏重建、重启冷开）断言真实有效。
   - **2 个非规范目录文件归位**：确认 `plugins/ledger/src/domain/` 已彻底删除，迁移至 `src/shared/{financial-health,loan-schedule}.ts`，无旧路径兼容转发，无 `engine/`/`shared/` 对 `@huhu/ui/**` 的越界依赖（备注：实施回执已指出 `docs/upstream/ledger.md:90` 与 `THIRD_PARTY_NOTICES.md:521` 两处文档引用留待 Lead 决定同批更新）。
2. **规范与测试质量轴**：
   - 核查改动限于 `plugins/ledger/**` 与 `tests/e2e/workflows/ledger-ux10.spec.ts`；未提前拆解 A21 Ledger 巨石；无兼容别名、无新增 `any` / TODO；核查 5 条新增 Playwright E2E 用例断言真实有效。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，区分 `Blocker` / `Major` / `Minor` 并精确附 `路径:行号` 与复现/反例逻辑。
- 原子发布 `t1gm/report09.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
