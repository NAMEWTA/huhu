# M8 时序、遗忘与恢复完善验收

[实施票](../tasks/M08-time-forget-restore.md)

## 实施记录

实施完成，待 Lead 验收。代码提交 `b2e932d6`。本机 Linux 验证在 Node 24.22.1 下持共享锁串行执行。

| 验收项 | 实施与证据 |
| --- | --- |
| A09、A10、A29、A30、K19 | 记忆版本分别保存有效区间和获知区间，时间以 UTC 比较且使用半开区间。迟到更正保留此前可见版本以及仍适用的早期生效段。当前授权和墓碑决定历史版本是否可读。记忆页可按生效／获知时点检索并查看时间线。引擎用例对同一时刻的 UTC 偏移表示、区间端点和不同获知时间断言。 |
| A32、A33、A36 | 发布事务先写墓碑、双代次和清理意图，撤销派生访问。受管记忆、证据和旧 Wiki 引用立即失效，重提正文或已抑制引用不能进入新记忆。Vault 共享来源保留用户原件，知识读取可生成新的脱敏片段引用。带精确原句的遗忘同时抑制原句，即使记忆正文是转述。编译、提取、整理和索引提交复核相应的发布代次或授权读视图。 |
| A34、A61 | 受管历史按稳定 ID 存对象，普通文件继续使用影子 Git。清理保留独立的合法快照，处理旧 publication、候选、Wiki 生成块、L0 导航、Skill 草案、使用回执、索引、pending 和受影响的操作副本。清理失败状态持久化并可重试。系统删除适配器用例从临时回收路径写回原文件，核对旧引用和通用读取继续阻断。默认同步排除私密目录，设置说明历史远端副本的边界。 |
| A35、A70 | 导出可选本机备份或用途受限分享。备份固定一代发布，并校验纳入的治理文件与内容摘要。恢复到新 Vault 时合并同源的本机墓碑。缺删除记录或无法识别同源历史时隔离并提示。确认后保留已知墓碑，来源用途、主体授权、计划启用状态和知识模型凭据须重新配置。 |
| 第二轮审查 M6、M7a | 核查超时报告未知新鲜度与部分覆盖，清空 processedThrough。唯一合规但超材料预算的来源报告 `blocked / MATERIAL_BUDGET`，提高预算后可重试。分别补记至 [M6](M06-hybrid-search.md) 和 [M7a](M07a-knowledge-plans.md)。 |

复用现有 KnowledgeWriter、OperationLog、Vault ZIP、Notes 系统删除适配器、受管历史探针与日期和对话框控件。影子清理沿用 Huhu 探针隔离索引、更新 HEAD、回收不可达对象的做法。没有新增依赖。[M0 固定版本探针](https://github.com/NAMEWTA/huhu/blob/7ccc2c7a4f7b5524438c622732a34581d9e570ea/plugins/versioning/test/knowledge-history-probe.test.ts) · [U03 系统删除适配器](https://github.com/NAMEWTA/huhu/blob/ba00b91244f352a0746e088bf1948703bffee959/packages/vault/src/system-deletion.ts)

### Linux 验证

以下 Vitest 命令均在 Vault 共享验证锁内逐文件运行，即 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。类型检查同样持锁执行 `volta run --node 24.22.1 pnpm --filter <包> run typecheck`。

- `plugins/notes/test/knowledge-forget.engine.test.ts` · 2 例通过，日志 `knowledge-forget.engine.test.ts.release.log`。
- `plugins/notes/test/knowledge-recall.engine.test.ts` · 5 例通过，日志 `knowledge-recall.engine.test.ts.log`。
- `plugins/notes/test/knowledge-jobs.engine.test.ts` · 3 例通过，日志 `knowledge-jobs.engine.test.ts.verified.log`。
- `plugins/notes/test/knowledge-hybrid.engine.test.ts` · 1 例通过，日志 `knowledge-hybrid.engine.test.ts.final.log`。
- `plugins/notes/test/knowledge-wiki.engine.test.ts` · 3 例通过，日志 `knowledge-wiki.engine.test.ts.release.log`。
- `plugins/versioning/test/history.test.ts` · 12 例通过，日志 `history.test.ts.log`。
- `plugins/versioning/test/pending-history.engine.test.ts` · 2 例通过，日志 `pending-history.engine.test.ts.final.log`。
- `plugins/versioning/test/sync.test.ts -t 'default sync exclusions'` · 1 例通过，日志 `sync-default.test.ts.log`。
- `packages/kernel/test/knowledge-access.test.ts` · 3 例通过，日志 `knowledge-access.test.ts.final.log`。
- `packages/vault/test/package.test.ts` · 18 例通过，日志 `package.test.ts.final.log`。
- `@huhu/plugin-notes`、`@huhu/contracts`、`@huhu/kernel`、`@huhu/vault`、`@huhu/plugin-versioning`、`@huhu/workbench`、`@huhu/engine`、`@huhu/desktop` 的包级 typecheck 通过。

Wiki 旧回归曾在来源重授权与对账交错时触发发布冲突。编译现在等待已排队的对账，来源变化登记遇到发布 CAS 冲突时重新核对，最终整文件 3 例通过。

原始输出保存在 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M08-time-forget-restore/`。

### 需 Lead 运行

- `tests/e2e/knowledge/memory-lifecycle.spec.ts` · **M8 Linux 系统回收站还原不会复活已遗忘的记忆，无关笔记仍可还原**。覆盖 Electron 遗忘确认焦点、真实 XDG Trash、文件树与遗忘状态。

### 未运行与清理边界

- Worker 未运行 E2E、构建、打包或全量验证。Windows/macOS、真实远端 Git、安装包未验证（用户自测）。Wiki 导出许可、待推历史和远端同步验收由 M9b 接续。
- 本机清理报告保留用户原始文件、Agent 原生会话，以及系统回收站外部控制边界。远端历史、外部备份、已返回给调用者的内容、系统快照与第三方日志列为外部副本。SQLite 全文索引与知识向量库使用进程内数据库，验证针对活动索引和在途重建。
- Modern Web Guidance 核对 Electron 44.9.1／Chromium 152 与 Web Baseline。遗忘确认复用项目 Dialog，将初始焦点放在取消。错误与清理状态经 live region 通知。原文见 `web-retrieve.log` 中 “put autofocus on the safe action” 与 “Announce dynamic errors via live regions”。

### 第三轮审查补充

- P1 · `4d433a44` 将受影响技能草案 Markdown 按受管根加入删除事务，自动生成的草案无需额外授权资源记录。新增夹具直接用整理使用的 `writeSkillDraft`，核对无授权记录时 `SKILL.md` 在原 Vault 与按当前治理恢复出的 Vault 中均已移除，清理状态为 `cleared`。
- P2 · `55e48ec9` 在墓碑事务中按受管 L0 导航的独立引用行筛掉被遗忘条目，保全同一个索引里的其他引用和人工段落。版本读取立即拒绝带已删除引用的旧内容，后台处理受影响的历史与操作副本。导入旧备份时重放同样的行过滤。
- Linux 持锁运行 `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-forget.engine.test.ts`。3 例通过。原始日志 `M09b-wiki-maintenance/knowledge-forget.engine.test.ts.latest.log`。[第三轮审查](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/review/t245-review03.md)

### 第六批整合复查

- 状态 — 实施完成，待 Lead 复跑。修复提交 `70763e38`。
- `main@ba5104c0` 的 `e2e-6-19.log` 在第 41 行删除无关笔记时返回 `NOT_FOUND`。Engine 定向回归暂停系统回收站适配器，在途发布另一条记忆的墓碑，再恢复删除。修复前，已完成的文件移动被通用发布戳判断改判为失败。
- Dispatcher 复用精确路径回执条件。本机桌面所有者已通过提交前校验、完成同一路径删除时，保留系统回收站回执。受管文件从回收站还原后，原路径、旧引用和检索仍受墓碑限制。无关文件可还原并读回原正文。
- 在共享锁内以 `volta run --node 24.22.1 pnpm exec vitest run <文件>` 逐文件运行遗忘 Engine 与 Kernel 授权回归，各 3 例通过。用相同锁以 `pnpm --filter <包名> run typecheck` 核对 Kernel 和 Notes，均退出 0。原始记录在 M08 附件目录的 `e2e-6-19-*.log`。
- 待 Lead 复跑 `tests/e2e/knowledge/memory-lifecycle.spec.ts`「M8 Linux 系统回收站还原不会复活已遗忘的记忆，无关笔记仍可还原」。Worker 使用 Linux Engine 和可控系统删除端口，真实 XDG Trash、Electron E2E、Windows/macOS 及打包留给整合验证。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：双时态、遗忘与恢复单测在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/knowledge/memory-lifecycle.spec.ts`（`c2-e2e-knowledge-3.log`）与系统回收站还原后墓碑校验 `tests/e2e/knowledge/knowledge-combined.spec.ts`（`c12-e2e-combined.log`）均通过。Windows/macOS 系统回收站与三平台安装包为未验证（用户自测）。
