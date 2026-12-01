# M9b Wiki 规模与维护验收

[实施票](../tasks/M09b-wiki-maintenance.md)

## 实施记录

实施完成，待 Lead 验收。代码提交 `1cf5b5e9`。同票接收的第三轮审查补充见 [M8 报告](M08-time-forget-restore.md)。

| 验收项 | 实施与证据 |
| --- | --- |
| A45、K10、K11 | 按来源修订复用提取结果，每次最多提取 12 份未处理文本。主题重审比较已知支撑与本次抽取，并按名称、别名、正文和集合性表述纳入旧主题。导航合并后一次发布，无关页保留原修订和正文，并记录核查理由。混合格式用例含新反证和不支持的 PDF。缺口公开为部分覆盖，`processedThrough` 留空。 |
| A48 | 显示页面版本、逐修订比较、来源缺口、待答问题与证据分歧。恢复重新验证当前来源修订、引用原句、权限和墓碑，再以 CAS 发布新修订，保留当前人工区。构建完成前继续提供前一合法发布。 |
| A66、A72 | Git 同步检查暂存后的真实候选树和目标远端尚未收到的提交祖先。受管路径缺当前导出凭据时从候选树剔除，保全本机人工文件。拉取和合并核验内容；无法接纳外来受管稿或删除本机受管页时给出路径与原因。裸仓库测试覆盖默认范围、显式排除、未推祖先、旧副本的入站拦截和遗忘后重新同步。旧远端提交仍由其持有者保留。 |

来源提取和主题核对分别保存可重试的批次。完整重建在冻结的来源集合中继续，未完成时保持旧发布。自动计划启用时可唤醒下一批。暂停的手动计划在构建面板显示待处理数量和继续入口。

### Linux 证据

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts`，6 例通过。日志 `knowledge-wiki.engine.test.ts.latest.log`。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-forget.engine.test.ts`，3 例通过。日志 `knowledge-forget.engine.test.ts.latest.log`。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/versioning/test/sync.test.ts`，17 例通过。日志 `sync.test.ts.latest.log`。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts`，3 例通过。日志 `knowledge-access.test.ts.latest.log`。
- `@huhu/plugin-notes`、`@huhu/plugin-versioning`、`@huhu/contracts`、`@huhu/kernel`、`@huhu/engine` 持共享锁执行 `volta run --node 24.22.1 pnpm --filter <包名> run typecheck`，全部 0 错误。

混合库使用本地假模型。17 份 Markdown 或纯文本和 1 份 PDF。首次构建用时 1565 ms，首次模型调用 19 次，含 17 次提取。首批剩余 5 份。新反证到达后用时 1220 ms，3 次模型调用，含 1 次提取，重核 1 个主题。耗时从请求构建到观察到发布或部分覆盖计，包含测试轮询与文件操作。该测量用于比较本夹具，模型生产质量和实际远程耗时待用户自测。

日志目录为 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M09b-wiki-maintenance/`。

### 复用来源

使用 WeKnora 的分批归约、延后导航 finalize 与新版本恢复方式。Huhu 用现有 KnowledgeWriter、用途策略和 Git 独立索引保证一次发布，页面大小提示沿用上游 20,000 字节阈值。 [WeKnora 批次](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_ingest_batch.go#L895) · [WeKnora 版本](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_page.go#L420) · [Knowledge Wiki 工具](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/utilities.py#L438)

### 需 Lead 运行

- `tests/e2e/knowledge/wiki-maintenance.spec.ts` · **M9b Wiki 从版本面板恢复受权修订并保留人工段落**。
- `tests/e2e/knowledge/wiki-first-build.spec.ts` · **M09a Wiki 构建可查看准确来源并保留并发编辑草稿**。

### 未运行与边界

- Worker 未运行 Electron E2E、构建、全量套件和安装包。Windows/macOS、真实远端 Git、真实账号与模型质量未验证（用户自测）。
- 同步在页级阻断缺许可的混合页。受管本机草案和 L0 导航文件需有 Git 导出凭据。与受管页同目录的普通文件按配置同步。已经发送的远端旧提交和克隆仍在本机控制之外。
- Modern Web Guidance 核对了已有 Dialog、原生披露和状态语义。恢复与完整重建将初始焦点给取消，动态错误经 live region 通知。原文见 `web-retrieve.log` 中 “put `autofocus` on the safe action” 与 “Announce dynamic errors via live regions”。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：增量重审、版本恢复与 Git 排除单测在全量 Vitest（`c12-vitest.log`）通过，`tests/e2e/knowledge/wiki-maintenance.spec.ts`（`c2-e2e-knowledge-4.log`）通过。真实外部模型成本与 Windows/macOS 为未验证（用户自测）。
