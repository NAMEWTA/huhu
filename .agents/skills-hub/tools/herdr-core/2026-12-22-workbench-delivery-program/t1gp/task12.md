# 派发任务

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task12.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report12.md`
- 业务票据 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\08-ledger-cross-page-undo-and-q8a-derived-index.md`（只读，由 Lead 独占维护）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a08-ledger-undo-derived-index`，当前 HEAD `522de494575c4acb774849e209ed417c36e9b498`）

## 目标（按顾问定案一次闭环 A08 仅剩两项 Major）

已由只读顾问完成根因与最小方案定案并经 Lead 采纳。请完整阅读：
1. 顾问报告：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gr\report02.md`
2. 审查报告：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report11.md`

严格按 `t1gr/report02.md` 的推荐方案，一次性关闭 **Major 1（主体生命周期与常驻接线）** 与 **Major 2（写前观察与写后原键查证分离，无需二次临时流握手）**，绝不引入与 A07 / A09 冲突的无关修改，绝不破坏 `t1gm/report11.md` 已关闭的 Q8-A 派生索引、7 种故障模式、目录归属、M1、M3、m1、批量防绕过和共享 `client.ts` 单行复检。

## Lead 追加授权与严格写入范围

仅允许修改以下文件：
1. `plugins/ledger/src/ui/deletion-connection.ts`
2. `plugins/ledger/src/ui/record-deletion.tsx`
3. `plugins/ledger/src/ui/index.tsx`
4. `plugins/ledger/src/ui/Records.tsx`
5. `plugins/ledger/test/record-deletion.test.tsx`
6. `packages/workbench-app/src/workbench.tsx`（**仅限 `t1gr/report02.md` 推荐接线表中的三处最小局部改动**：顶部从 `@huhu/plugin-ledger/ui` 导入无界面 `LedgerDeletionConnection` 和账本连接状态通知函数；`handleConnection` 内在现有 `if (currentEndpoint.current !== endpoint) return;` 之后转发 `(endpoint, status)`；`withFilter` 内紧邻 `{endpoint ? <DocumentSessionConnection /> : null}` 前插入一行 `{endpoint ? <LedgerDeletionConnection /> : null}`。禁止改动文件其他行、禁止改动 A07/A09 接线位置、禁止改动 `createLedgerContributions` 签名或命令包装）
7. `packages/workbench-app/test/ledger-deletion-connection.test.tsx`（新增独立真实工作台回归文件，不修改 `workbench-plugin-filter.test.tsx`、`settings-pages.test.ts` 或 `system-motion.test.tsx`）

严禁修改 `packages/workbench/**`、`apps/**`、账本引擎/索引、权限描述符、锁文件或任何 Change 验收文档。不得派发子 Agent。不得合并或推送分支。

## 必须实现与回归要求

严格落实 `t1gr/report02.md` 中的：
1. **主体交接和退出判定（4 条）**：
   - 保留 `desktop:<vaultId>` 与 `"browser:" + JSON.stringify([vaultId, draftScopeId])`；`unresolved` 仅存 `{vaultId, bookId, recordId, version, intentKey}`。
   - 仅常驻 `<LedgerDeletionConnection />` 的 `useLayoutEffect` 负责绑定（使用 `useEngine()` 与 `useQueryClient()`），返回带唯一令牌的清理函数；先同步发布新主体和 owner 再评估授权；`useRecordDeletion` 仅订阅和读取，去掉原副作用和 `LedgerModule` 空订阅。
   - 拆分当前作用域与连接释放：桌面 provider 卸载 / Web 会话 abort 立即撤销旧连接、异步尝试、计时器和旧提示，结算旧等待为 `false`；桌面空档保留库键与只读退出拦截直到下一次主体绑定；切换到 B 立即同步替换活动键（即使 B 还在加载 plugins.list 也不继承 A 的拦截）；旧 owner 晚清理比对绑定对象不得撤掉新绑定。
   - 同一未决项只留一个稳定退出参与者按阶段分派，禁止静态 `releaseBlock` 短路可复核的 `leave`。
2. **写前观察与写后原键查证分离（6 条）**：
   - 确认发出前保留单调时钟、暂停/续计、撤销、立即删除、临时流监听、到期 `resync` 探测；确认前失效零写，重连不续发。
   - 越过唯一一次 `confirmBatch` 写入边界后同步登记 `target`（`intentKey === idempotencyKey`）；结果未知/断连/换客户端时关闭写前观察并进入复核，**不再重建临时流、不再强制刷新全局插件查询触发循环、不再调用 list/preview/confirm 或新建键**。
   - 独立可达：Toast 与 `Records` 横幅（含数据未就绪前）均在待核实时提供“重新核对删除结果”按钮并共用 checking 状态；已知离线/会话终止/明确无权时不发请求并说明原因。
   - 单个可取消的在途核查 Promise：锁定绑定令牌、scope、engine、generation、target、尝试序号；按当前客户端核查 `plugins.list`（`desiredEnabled` 且 `runtimeState === "active"`）、`vault.info`（原库 id 相符且可写）、`engine.capabilities(signal)`（含 `ledger.records.list / previewBatch / confirmBatch`），通过后仅调用 `engine.readOperation({ capability: "ledger.records.confirmBatch", intentKey: target.intentKey }, signal)`。
   - 每次 await 后复验令牌、target 归属与 signal；仅匹配的 `completed` 或明确 `failed` 解除 target；保留全部 `blocksDelete` 单删与批量防绕过检查。
   - 有限自动恢复预算（如每次核权+回查 5s 上限，临时失败或 accepted/unknown 后有限 1s/2s/4s 重试，耗尽保留可点击按钮），不产生 `refetch → success → attach → close → refetch` 或无延迟递归循环。
3. **完整落地 `t1gr/report02.md` 的 5 项必须回归场景**：
   - `packages/workbench-app/test/ledger-deletion-connection.test.tsx` 覆盖场景 1（桌面窄屏首页 + 专注模式知识库同库换客户端 A1→null/crashed→A2）、场景 2（Web 窄屏同库 A1→B→A2 及 B 独立删除）、场景 4（并发点击+退出、撤权/换主体/迟到响应/有限次数与精确分类计数）。
   - `plugins/ledger/test/record-deletion.test.tsx` 改用常驻组件夹具（移除依赖 Rail 主动恢复的旧前提），覆盖场景 3（活动 QueryObserver + 健康主连接与 HTTP，断言复核阶段新增临时流为 0、迟到 close 无效、自动查回与手动点击均能独立解除拦截）与场景 5（全部既有保障零回退）。

## 验证与交付要求

- 按规则在互斥锁内串行逐文件运行（前置 `TEMP`/`TMP=D:\Document\code\huhu\temp\win-tmp`、`GIT_CEILING_DIRECTORIES=D:\Document\code\huhu\temp`、`PATH` 前置 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin`）：
  - `plugins/ledger/test/record-deletion.test.tsx`
  - `packages/workbench-app/test/ledger-deletion-connection.test.tsx`
  - `plugins/ledger/test/motion-adoption.test.tsx`
- 对全部改动 TS/TSX 文件在互斥锁内执行定向 `oxfmt --write` 和 `oxlint -c oxlint.json` 确保 0 诊断。
- 严禁运行构建、全量测试、全仓 typecheck、全仓 lint、knip 或 E2E。
- 在 `wt-slot-2` 上提交新 commit（保持前序提交完整，不 amend/rebase），确认工作区干净、`git diff --check` 无问题。
- 原子写入回执到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report12.md`，末尾保留空的 `## Lead 验收` 标题。
