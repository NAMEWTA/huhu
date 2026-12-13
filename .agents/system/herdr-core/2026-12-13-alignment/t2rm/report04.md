# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rm
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rm/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rm/report04.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-markdown-wiki-memory/evidences/05-governance.md
- 执行结果 — done

## 成果与运行指针

按用户最后指令收束交回最小版本。W05 尚有未完成项，未验收。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/alignment-wiki，alignment/wiki，接手时 cd83dd275，交回时 HEAD 97771b08125fa478473e8451c1fc184bf513c248。源码在工作区，未暂存、未提交。请单独纳入未跟踪的 plugins/notes/src/engine/knowledge/document-policy.ts。共享检出中 recall.ts、wiki/{compiler,read,store}.ts 和 knowledge-wiki.engine.test.ts 的在途差异不属于本次交回。

- packages/kernel/src/{knowledge-access,capabilities/vault}.ts 与 plugins/notes/src/engine/knowledge/{access,document-policy,vault-purpose,evidence-filter}.ts 增加主体、用途、修订及依赖判定，核对来源内容与授权、受管副本、批注归属和上下文引用。提供 allowDocument(id, revision, purpose)、stamp、policyEpoch、deletionEpoch。
- plugins/notes/src/engine/knowledge/package.ts、wiki/sync-policy.ts（相对 Notes engine）、apps/engine/src/boot.ts 和 plugins/versioning/src/engine/{history,managed-history}.ts 接入分享、备份恢复、同步和受管历史校验。恢复时合并本库墓碑，历史读取重新核对授权与存档内容。
- Lead 原日志 /home/wta/projects/huhu/temp/dev/2026-12-12-markdown-wiki-memory/tasks/01-local-search/wiki-knowledge-forget-r1/run.log 记录修改前 2 通过、1 失败。原第 186 行 memory.forget 返回 NOT_FOUND。原流程依赖活动页读取，系统回收站移走文件后无法获得遗忘所需的受管修订。
- 已在 knowledge/memory.ts、knowledge/access.ts 与 kernel 的 allowForget 修改此路径。观察到删除时撤回访问并保留最后可信修订号。仅桌面所有者可在遗忘时按原身份、范围、修订、路径、存档哈希及墓碑核对，应用时另核 expectedRevision。缺失路径以 observed 的空哈希交给发布流程复核，避免删除替代文件。普通读取和时间线不借此读取存档。原回收站断言保留，增加缺页读取拒绝、预览不含正文、错误修订冲突、异名还原和重复预览拒绝的断言。此为源码修复依据，尚无修复后运行结果。
- 修改了下列四个单测文件。观察从本终端交回，使用 hostname、hc server status、hc get t2rm、git rev-parse HEAD、git status --short、git diff、rg、sed 和 cat 核对身份、源码差异及原日志。未另存运行产物。

## 阻碍与接续

用户要求因周额度收束，以下工作留给后续。Lead 独占验证名额，本轮未运行任何单测、E2E、构建、类型检查或其他项目检查。建议 Lead 在上述目录逐条串行执行，优先确认回收站反例。

1. pnpm exec vitest run plugins/notes/test/knowledge-forget.engine.test.ts
2. pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts
3. pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts
4. pnpm exec vitest run plugins/versioning/test/knowledge-history-probe.test.ts

未完成项与后续建议

- W05 尚未更新三个 E2E。补同工具双凭据逐页撤权、回收站缺页预览与异名恢复、旧 URI 和备份恢复后的跨端拒绝。下列命令目前只覆盖已有用例，逐条运行。
  - pnpm e2e tests/e2e/knowledge/governance.spec.ts -g 'M03' --workers=1 --retries=0
  - pnpm e2e tests/e2e/knowledge/memory-lifecycle.spec.ts -g 'M8' --workers=1 --retries=0
  - pnpm e2e tests/e2e/knowledge/knowledge-combined.spec.ts -g 'M11 组合' --workers=1 --retries=0
- W05 仍需检查 forget.ts 对清单外草稿和暂存副本的实际删除与重试、tombstones.ts 对去标记异名重导入的指纹覆盖、wiki/restore.ts 对保留区及链接的复核、Skills 导出与撤权、Versioning sync.ts 在自定义根或策略缺失时的私有记忆排除。补异常文本和合法组合字符回归。上述路径未完成全链路验证，不能据此认定所有副本均防复活。
- W04 请在查询排序、计数、分页及快照前逐页调用 allowDocument，核查集合整体拒绝会否遮挡独立可见页。W07 在发布前重验依赖。W09 使用主体与授权戳、策略及删除代次、可见成员和过期边界处理热索引逐出与清理回执。还需验证在途撤权、延迟观察和逐页读取的性能。

## Lead 验收


已接收本轮差异并核对[原票报告](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/05-governance.md)。收束由 Lead 根据本机会话额度安排，业务票仍需修正及验收。
