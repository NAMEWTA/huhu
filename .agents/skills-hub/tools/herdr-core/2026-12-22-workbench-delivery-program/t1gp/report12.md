# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task12.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task12.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report12.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\08-ledger-cross-page-undo-and-q8a-derived-index.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

Windows，`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，`feat/a08-ledger-undo-derived-index`。依据 [顾问方案](../t1gr/report02.md) 与 [终审报告](../t1gm/report11.md) 修复 A08 M2 的两项 Major，待独立复核和 Lead 验收。

- 父提交 `522de494575c4acb774849e209ed417c36e9b498`，追加提交 `479b1772959e34573076fc10bafa800e4844c2a4`，暂存树与提交树均为 `d1f3e6f225f893486143770763216ab5c0f4d918`。已复核 7 个授权文件，提交后 `git status --short` 为空。未合并或推送。
- `packages/workbench-app/src/workbench.tsx` 对照父提交逐行核对，仅变更账本导入、既有 endpoint 身份判断后的状态转发、DocumentSessionConnection 前的常驻组件。未改贡献签名、命令包装、A07 / A09 接线或旧测试。未改 packages/workbench、apps、引擎、索引、权限描述符、锁文件及 Change 资料。
- 按 Modern Web Guidance 完成 search 与 retrieve，核对请求取消、持久反馈和独立可达的复核操作。

### Major 1　当前主体与工作台连接

- `plugins/ledger/src/ui/index.tsx` 导出常驻组件和连接通知。只有主工作台内的 LedgerDeletionConnection 在布局阶段绑定同一 provider 的引擎与查询缓存。模块空订阅已移除，侧栏计数与流水页仅读取状态。Web 换会话会重建通知组件，恢复提示在其完成订阅后发布。
- `record-deletion.tsx` 先切换作用域和绑定对象，再评估授权。桌面按 desktop 加库 ID，Web 按 browser 加 JSON 编码的库 ID 和 draftScopeId。未决表仅保留 vaultId、bookId、recordId、version、intentKey。卸载或会话中止撤销旧绑定、请求、计时和提示，结算旧等待。桌面空档仍按原库拒绝退出，Web B 接入即使插件列表还未返回也不继承 A 的拦截。
- 退出由单个参与者按当前阶段分派。普通导航放行。切库、关窗在授权未明或结果未知时拒绝，有资格时复用在途核查。明确失败展示原原因，本次退出拒绝，后续放行。

### Major 2　写前观察与写后查证

- `deletion-connection.ts` 保留写前事件流与 resync 复核。到期按原版本准备删除，确认前关闭临时流并登记原目标。唯一一次 confirmBatch 使用同一个 intentKey 与 idempotencyKey。失联后不重建临时流，不强制刷新全局插件查询，不换键或重做写前步骤。
- 当前授权客户端主动读取 plugins.list、vault.info 和能力目录。复核账本启用且 active、库 ID 与可写状态、list / previewBatch / confirmBatch 三项授权，通过后仅按原能力名、原键和同一取消信号查 readOperation。以绑定、作用域、客户端、代次、目标和本次尝试对象排除迟到结果。仅匹配的 completed 或明确 failed 解除未决。
- 采用顾问建议的每次 5 秒总超时与 1、2、4 秒三次追加重试。主连接、会话、离线、撤权等变化中止旧尝试。持续未决耗尽预算后仍能主动核对，普通刷新、退出检查不重开自动预算。`Records.tsx` 的横幅在账户尚未就绪时也可用，与工作台提示共享“重新核对删除结果”及核对中状态。保留单删、批量当前选择及冻结预览检查。

### 定向验证

在最终提交对应的工作区差异上逐项使用全机互斥锁。PATH 前置程序目录的 bin，TEMP 与 TMP 为 `D:\Document\code\huhu\temp\win-tmp`，GIT_CEILING_DIRECTORIES 为 `D:\Document\code\huhu\temp`。每项启动前检查 Windows 可用物理内存、磁盘使用率、df -h 与 df -i，运行中另复测。观察到可用物理内存至少 33.32 GiB，C 盘至少 43.02 GiB 可用且使用率至多 81.88%，D 盘至少 249.28 GiB 可用且使用率至多 73.23%。NTFS 无可用 inode 计数。

```text
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxfmt --write plugins/ledger/src/ui/deletion-connection.ts plugins/ledger/src/ui/record-deletion.tsx plugins/ledger/src/ui/index.tsx plugins/ledger/src/ui/Records.tsx plugins/ledger/test/record-deletion.test.tsx packages/workbench-app/src/workbench.tsx packages/workbench-app/test/ledger-deletion-connection.test.tsx
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxlint -c oxlint.json plugins/ledger/src/ui/deletion-connection.ts plugins/ledger/src/ui/record-deletion.tsx plugins/ledger/src/ui/index.tsx plugins/ledger/src/ui/Records.tsx plugins/ledger/test/record-deletion.test.tsx packages/workbench-app/src/workbench.tsx packages/workbench-app/test/ledger-deletion-connection.test.tsx
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/ledger/test/record-deletion.test.tsx
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run packages/workbench-app/test/ledger-deletion-connection.test.tsx
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/ledger/test/motion-adoption.test.tsx
git diff --check
git diff --cached --check
git diff HEAD^ HEAD --check
git status --short --branch
```

| 文件 | 最终通过 | 实际覆盖 |
| --- | ---: | --- |
| record-deletion.test.tsx | 51/51 | 活动 QueryObserver、迟到 close 和帧、复核阶段新增临时流 0、无强制刷新、自动和手动两条路径独立放行、账户未就绪时双入口、权限错误、离线、超时、未命中与无效输出、批量预览和冻结确认、4 秒撤销、4999/5000 ms、离场三选、冲突、resync 和提示清理 |
| ledger-deletion-connection.test.tsx | 14/14 | 真实 WorkbenchApp、主 provider、插件过滤、侧栏和账本贡献、行菜单、提示与退出协议。窄屏首页及专注模式知识库 A1 → null/crashed → A2，旧实例晚卸载，Web 换键 A1 → B → A2 与 B 独立写入，双退出共享在途核查、主流重连、停用、只读、错库、缺任一能力、超时、迟到响应、明确失败及有限预算 |
| motion-adoption.test.tsx | 25/25 | 账本流水、导入、报表和总览交互 |
| 合计 | 90/90 | 最终失败 0，跳过 0，运行中 0 |

- 原确认响应丢失的工作台场景按主体分开统计。A 的确认写仅 1 次，原键与幂等键相同。复核期间不再调用账本 list、preview 或 confirm。桌面和 Web 新客户端仅用 A 的原键读取确认能力，B 无 A 的 GET。持续 accepted 30 秒时首查加 3 次自动核对共 4 次 GET，三项核权分别追加 3 次。普通刷新再推进 30 秒没有新增 GET。退出主动核对后继续推进 30 秒也没有重开预算。
- 首次扩展工作台回归时，13 例中 11 通过、2 失败。两个 Web 用例切回 A 后均在检查复核按钮数量时得到 0。Web 会话按新 key 重挂整个通知树，布局阶段发布早于新 Toaster 订阅。保持主体和退出保护同步绑定，将恢复提示移至订阅生效后的 effect，按真实 sessionId 重建工作台。原 13 例全过，增加晚卸载等回归后最终结果如表。
- oxfmt 和 Oxlint 对 7 文件均退出 0，Oxlint 零诊断。暂存、提交及工作区差异空白检查均通过。非失败提示有 Vitest workspace 弃用、Node DEP0190，以及 motion-adoption 中既有 ImportWizard、DataTable 的 React act 提示。未发现本任务验证进程遗留。

## 阻碍与接续

- 本轮无未完成的定向验证。测试环境是 Windows jsdom、假时钟、可控 fetch/WebSocket，知识库使用最小可见面板替身。核对的是工作台退出协议，不覆盖浏览器原生关页或渲染进程销毁后恢复。未实际启动桌面引擎或登录真实 Web Key。
- 未运行构建、打包、整仓类型检查、全量测试、整仓 lint、knip、E2E 或视觉取证。Q8-A 与 7 种故障模式、共享客户端单行复检不在本轮改动和重测范围。按顾问建议由 Lead 整合后复核 `packages/workbench-app/test/workbench-plugin-filter.test.tsx`，串行验收真实桌面重启、Web 换键及 `tests/e2e/workflows/ledger-ux10.spec.ts` 的跨页第 4 秒撤销、首页到期单删、版本冲突、取消切库续计及关窗立即删除。
- 起始清单仍指向已完成的 task11，已提示 Lead 并在实施前核对更新为 task12.md / active。未编辑共享清单或业务验收报告，未派发子 Agent。保留 Lead 分配的 wt-slot-2 供复审。回执在同目录临时写入、校验、无覆盖原子改名并回读。

## Lead 验收
