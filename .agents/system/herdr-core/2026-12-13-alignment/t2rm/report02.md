# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rm
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rm/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rm/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md
- 执行结果 — done

## 成果与运行指针

W03 交付在 /home/wta/projects/huhu/.agents/dev/worktree/alignment-wiki，分支 `alignment/wiki`，开工与交回 HEAD 均为 `429675fd3cbb01436078e01055377609d304f8d3`。本票改动为 33 个已跟踪文件的未暂存差异，另有新文件 `plugins/notes/src/engine/knowledge/documents.ts`，集成时请一起纳入。保留 W01、W02 先前成果。未提交或推送，未动原型、旧档案或业务验收。短观察经终端交回，无运行附件。

- `packages/contracts/src/kinds/{index,knowledge}.ts` 与 `packages/vault/src/semantic/repository.ts` 共用 Wiki 根，按分区扫描。集合 ID 绑定 Vault 身份与完整 scope，活动页在 `Wiki/<集合>/memories/<id>.md`。默认已有同名根需要显式接纳，旧分立目录没有搬迁或扫描导入逻辑。
- Notes 的 `knowledge/{catalog,documents,memory,publication,evidence-filter,read-section}.ts` 与 `service.ts` 处理编辑器版本核对、外改观察、同目录改名、撤回、冲突隔离和发布后通知。文件读取重核 SHA-256。候选、被取代项和历史正文在受控 Markdown 修订中，治理记录不存 statement。原件不安全时只记录覆盖缺口，拒绝用作正文证据。修订使用现有 OperationLog、发布清单、意图回执和恢复证明。
- `wiki/{store,compiler,read}.ts` 按当前 Markdown 与发布凭据取正文，历史页和冲突底稿用受控 Markdown，事实及问题从修订内的文本位置还原。人工段落单独形成修订，改动生成区的稿件保留供三方比较。人工词命中不附相邻结论的证据，目录、规范和用法页排除在结论搜索之外。
- 必需调用方包括 Notes 的 `knowledge/{access,core-navigation,forget,jobs,maintenance,maintenance-policy,maintenance-work,package}.ts`、`wiki/sync-policy.ts`、Kernel 的 `knowledge-access.ts` 和 Versioning 的 `sync.ts`。同步排除、备份、遗忘和整理按新目录及修订格式处理。整理替换时随发布移除已退役活动页。无独立 Core 根。
- 使用 `hostname`、`hc server status`、`hc get "$HC_TERMINAL_ID"`、`git rev-parse HEAD`、`git branch --show-current`、`git status --short`、`git diff`、`rg`、`sed`、`cat` 核对环境与差异。默认 Core 0.1.22，wta-ubuntu，bf341a064d4a7cf3ad684180ce76bddb，终端 t2rm。已核对 t2rk/report01.md 的读页交接，再改 wiki/read.ts。未动 W01 的 recall、search、模型、设置、UI 或对应专属测试。

### 未运行的验证

按 task02 约定由 Lead 独占验证。以下均未运行，不能记为通过。未运行类型检查、构建、安装、全仓检查、服务器或截图。建议 Lead 核对资源后逐条串行执行，先核对发布中断、重开、同大小改写与候选隔离，再复查引擎和相关调用方。

```sh
pnpm exec vitest run packages/contracts/test/knowledge.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-publication.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-catalog.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-maintenance.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-maintenance.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-forget.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-local-search.engine.test.ts
pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts
pnpm exec vitest run plugins/versioning/test/sync.test.ts
pnpm exec vitest run plugins/versioning/test/remote-auth.engine.test.ts
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g '外部编辑 Wiki 记忆并重开'
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'M04 CLI 与真实 MCP SDK 共用记忆修订和原文证据'
pnpm e2e tests/e2e/knowledge/wiki-maintenance.spec.ts -g 'M9b Wiki 从版本面板恢复受权修订并保留人工段落'
```

## 阻碍与接续

无实施阻碍，运行结果待 Lead 验收。后续接入点为 `catalog.documents.list(ctx, scope, view)`、`read(ctx, id, revision, view, section?)`、`save(path, text, expectedVersion, beforeCommit?)`、`subscribe(callback)`。失效提示含 id、revision、contentHash、scope、oldPath、path、deleted 和 commitSeq。即使没有编译集合，仍可按范围枚举已授权的活动记忆。接收方须重新取得当前视图和授权，不能只信事件。

- W04 按计划接手 wiki/read、wiki/store 和 unified-recall，结合新文档字段、证据行范围和小节引用接通最终联查及两份导航。当前 W01 的 recall 尚未向 WikiReader 传入 section，混合人工段落的 Wiki 整页读保守省略事实引用。精确小节可用文档入口，既有 memory 视图与审核筛选仍由 W04 一次切换。现阶段 MEMORY.md 沿用整理任务产出的引用行，完整短导航和目录投影由 W04 生成。
- W05 接续逐页授权和失效联验。改名只接纳原分区同目录内的唯一登记 ID。冲突、伪造字段、锁定改写和无法复核的稿件留在原位，需修复后再观察。文件观察针对受管根重新核对，尚无大库耗时数据。W06、W07 可沿用候选和维护发布接口。新测试与并发、故障恢复分支均需实机复核。

## Lead 验收

已读文档资源身份、修订证据、同目录改名、重核与失效通知，接收 34 份源码。实际本检出 HEAD 已由 Lead 推进至 eb7a359f0，W03 应据此验证。运行与审查待补，见 [W03](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md)。
