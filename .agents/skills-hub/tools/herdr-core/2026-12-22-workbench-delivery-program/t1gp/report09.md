# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task09.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task09.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report09.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\08-ledger-cross-page-undo-and-q8a-derived-index.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

Windows，`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，`feat/a08-ledger-undo-derived-index`。A08 已提交，待 Lead 独立审查和宿主验收。

- 父提交 `14b4effb6eb8172990b0b0a5b056f762b8e8caa7`，本次提交 `5f67cc2cccdf5d062d653586c70d60904f616b96`，提交树 `98464687cc4f0c7b84f1d6534c20b6ce14bf14e8` 与核对过的暂存树一致。Git 识别 15 个文件，含两次移动。提交前后差异检查通过，`git status --short` 为空。
- 依据 A08 票据、规格、Q8-A、B9/K04、性能工程第四节与原型 `32a9bf4d`。前置执行 Modern Web Guidance 的 search、retrieve，核对 Toast、模态确认、键盘与焦点。沿用工作台常驻 WorkbenchToaster 和共享 Dialog，不需要新增壳层挂点。
- `plugins/ledger/src/ui/record-deletion.tsx` 与 `Records.tsx` 按工作台 EngineClient 持有一笔待删操作。绑定原 vaultId、bookId、recordId、version 和 intentKey，仅遮蔽匹配版本。切页或卸载不提交、不丢失计时器。5 秒内撤销不触发调用。到期或选择立即删除时才取原账本当前修订号，流水版本保持原值。关联流水、权限和只读限制仍由引擎裁决。复制撤销复用同一单笔删除路径。
- 复核 `huhu-plugin.json`、`src/shared/entries.ts`、`src/engine/index.ts` 和 `records.ts`。沿用 `ledger.records.previewBatch` 只读预览和 `ledger.records.confirmBatch` 高风险持久意图写入，双重校验流水版本及账本修订，未新增或改变能力、权限、默认开放与输入契约。写入复用同一意图键和幂等键，响应未知时按原键查回执，不换键重发。版本冲突明确拒删并刷新原库。
- 切库、关窗经 `registerExitParticipant` 和 `waitForUser` 暂停剩余时间。共享弹窗默认聚焦“取消离开”，提供“立即删除并离开”“撤销删除并离开”“取消离开”。取消或中止后按剩余时间继续，提交中等待结果，冲突不放行。
- `src/engine/store.ts` 复用经文件内容版本校验的账本目录和只读事实快照，写事务继续克隆草稿。每次仍通过 VaultFiles 读取并核对源版本，同版本省去全量 JSON 解析与校验，未作提速幅度声明。
- `src/engine/derived-index.ts` 与 `index.ts` 在查询时使用内置 DatabaseSync，按库、账本、源文件版本、业务日、时区与查询参数匹配 `.huhu/cache/ledger.sqlite`。复核校验和与输出 schema，最多保留 128 条聚合。只投影账户余额视图、报表和概览预算合计，自动化计划状态及附件仍从实际来源读取。只读库绕过缓存，忙锁零等待，异常回退原账本计算。索引不参加写事务，`state.json` 格式、读写权限与 Git 排除规则均未改变。
- 原 `domain/financial-health.ts` 移至 `shared/financial-health.ts`。因 `shared/loans.ts` 已定义贷款契约，计算实现移至 `shared/loan-schedule.ts`。插件源码和测试引用均已切换，package.json 未导出旧路径。实查 src 仅保留 engine、shared、ui，无旧目录、兼容转发或 engine/shared 对 UI 的导入。

## 定向验证

在上述提交的开发差异上逐文件串行运行，最终调整后复验索引、流水、跨页撤销、报表和界面。每次检查物理内存和 C、D 卷，NTFS 的 inode 用量不可用。TEMP、TMP 为 `D:\Document\code\huhu\temp\win-tmp`，GIT_CEILING_DIRECTORIES 为 `D:\Document\code\huhu\temp`。每次经同机互斥锁执行下列命令，测试路径逐一替换。

```text
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/ledger/test/<单个文件>
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxlint -c oxlint.json <15 个改动后的 TS/TSX 文件>
git diff --cached --check
git diff HEAD^ HEAD --check
```

| plugins/ledger/test 下文件 | 通过 | 覆盖重点 |
| --- | ---: | --- |
| record-deletion.test.tsx | 9/9 | 工作台 Toast、卸载与返回、第 4 秒撤销、4999/5000 ms 边界、原库与版本、切库关窗、取消中止、在途写及失联查回执 |
| derived-index.test.ts | 8/8 | 七类存储条件及额外真实独占锁 |
| entries-engine.test.ts | 7/7 | 两阶段并发冲突、转账、筛选、批处理及凭证 |
| reports-engine.test.ts | 4/4 | 业务日、时区、报表与贷款 |
| motion-adoption.test.tsx | 25/25 | 流水界面、导入向导、概览和报表交互 |
| books-engine.test.ts | 2/2 | 重开、隔离、归档与删除 |
| loans.test.ts | 2/2 | 还款计算 |
| loan-generation-engine.test.ts | 1/1 | 期次、重启及流水删除 |
| homibook-migration.test.ts | 3/3 | 来源时区、关联与导入 |
| backup-engine.test.ts | 3/3 | 备份、附件、恢复后关联 |
| budgets-engine.test.ts | 2/2 | 预算汇总与明细 |
| import-engine.test.ts | 4/4 | 来源解析、取消、去重与重开 |
| 合计 | 70/70 | 12 个文件，按最终用例去重 |

- 故障矩阵以无 SQLite 的只读账本为基准，核对转账双边、完整报表、概览、两份凭证元数据及字节和权威文件内容。覆盖可写复用及删除重建、只读库不碰缓存、EROFS 目录不可写模拟、EBUSY 句柄占用模拟与 SQLite 实际独占锁、ENOSPC 提交故障模拟、截断文件模拟崩溃和旧 schema/坏行重建、重启冷开。另测外部同修订改写、跨库跨账本隔离、业务日与时区变化、凭证缺失及原账本写成功后索引失败。未对真实介质填盘或强杀进程。
- 首次 `backup-engine.test.ts` 通过 2 例，L11 真笔记和贷款期次迁移用例耗时 5227 ms，超出 5000 ms。未放宽超时或改测试，原命令单文件复跑 3/3，L11 为 3829 ms。保留首次超时记录，未判定根因。
- 最终失败 0、跳过 0、运行中 0。定向 Oxlint 退出码 0。无 CSS 或类名变动，未运行两个条件样式检查。非失败提示有 Vitest workspace 弃用、Node DEP0190 和现有 ImportWizard、DataTable 用例的 React act 提示。回执前无本轮 Ledger Vitest 残余进程。

## 阻碍与接续

无代码实施阻碍。未改工作台壳层、共享 UI、versioning、锁文件或 Change 文件。核对 README、工作台图解及上游引用时发现 `docs/upstream/ledger.md:90`、`THIRD_PARTY_NOTICES.md:521` 各有一处旧评分规则链接，均在本票授权范围外。请 Lead 将对应链接中的 `plugins/ledger/src/domain/financial-health.ts` 改为 `plugins/ledger/src/shared/financial-health.ts`。

按派发约定仅编写 Playwright，未运行 E2E、构建、打包、类型检查、全仓 lint、knip 或截图取证。实际 Electron 与浏览器交互由 Lead 按单 worker 串行验收，执行 `tests/e2e/workflows/ledger-ux10.spec.ts`，用例名如下。

| 归属 | 用例名 |
| --- | --- |
| 新增 | 流水单删后立即切到知识库，第 4 秒撤销仍保留原版本 |
| 新增 | 流水单删后切到首页，到期仅删除原流水 |
| 新增 | 跨页待删期间流水被外部更新，拒绝删除并保留新版本 |
| 新增 | 切库前取消离开后继续倒计时，再撤销删除并切库，返回原库版本不变 |
| 新增 | 关窗时立即删除并离开，关闭后仅原流水已删除 |
| 既有回归 | 账本即时筛选、流水撤销和独立 Web 报表下钻 |
| 既有回归 | 报表按业务日展开，切换资料库时区后同一笔流水按新时区显示 |

## Lead 验收

- 清单决定：已核对提交 `5f67cc2cc` 与独立审查报告 [t1gm/report09.md](../t1gm/report09.md)（`REQUEST_CHANGES`：0 Blocker + 3 Major + 1 Minor）。暂不合入整合分支，现派发 `t1gp/task10.md` 逐项返修并追加授权更新 2 处文档旧路径链接后复审。
