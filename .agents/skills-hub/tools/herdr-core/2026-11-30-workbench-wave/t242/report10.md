# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t242
- task — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report10.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M11-workbench-release.md
- 执行结果 — done

## 成果与运行指针

本检出执行 `git merge --no-edit main`，快进到 `0babd8fe`。Lead 全量日志的四份知识域文件在 Linux 逐文件单跑复现，共 13 例失败。

- `314cd3ea` 将能力发现预期更新为 43 项，Vault 索引夹具使用 YAML 标签，并在 Electron app mock 补齐 `getAppPath` 和资源路径断言。
- `94353e4c` 修复影子 Git 将相似或完全相同的独立文件误当改名来源的问题。时间线保留复制提交自身及真实改名，遗忘清理仍保留别的笔记与其修订。原始 Git 探针及完全相同正文的红绿回归均已保存。
- `3e12f682` 修复 Lead 列出的 12 项 oxlint、1 项 Knip，以及追加的 stylelint 空块、CSS 层级和归属问题。Notes 固定测试依赖 `tsx@4.23.15`，锁文件只多 Notes importer 的对应条目。Vault 路径的行级 `no-control-regex` 例外保留必要的 C0 字符拒绝。Editor 定义自己的高亮类并同步 E2E。
- `834eb9ce` 追加 M11 实施记录。

定向单测逐文件执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。

| 单跑文件 | 修复前 | 修复后 |
| --- | --- | --- |
| `packages/contracts/test/knowledge.test.ts` | 13 通过，1 失败 | 14 通过 |
| `packages/vault/test/vault-index.test.ts` | 17 通过，5 失败 | 22 通过 |
| `plugins/versioning/test/knowledge-history-probe.test.ts` | 1 通过，1 失败 | 2 通过 |
| `apps/desktop/test/engine-supervisor.test.ts` | 1 通过，6 失败 | 7 通过 |
| `plugins/versioning/test/history.test.ts` | 12 通过，新增回归红灯 | 13 通过 |
| `plugins/notes/test/knowledge-recall.engine.test.ts` | — | 6 通过 |
| `plugins/notes/test/knowledge-context-client.engine.test.ts` | — | 1 通过 |
| `plugins/notes/test/knowledge-forget.engine.test.ts` | — | 3 通过 |
| `plugins/notes/test/knowledge-wiki.engine.test.ts` | — | 6 通过 |
| `packages/editor/src/rich/remembered-passages.test.ts` | — | 2 通过 |
| `packages/editor/test/file-tree-feedback.test.tsx` | — | 7 通过 |
| `packages/kernel/test/knowledge-access.test.ts` | — | 3 通过 |

同锁下以 Node 24.22.1 逐包运行 `pnpm --filter <包名> run typecheck`，Contracts、Vault、Versioning、Desktop、Editor、Kernel、Notes 均退出 0。改动文件的 `pnpm exec oxlint -c oxlint.json <文件…>` 和 Editor／Notes 两份 CSS 的 `pnpm exec stylelint <文件…>` 均退出 0。PostCSS 核对高亮类在 Editor 的 modules 层内声明，与装饰和 E2E 选择器相同。

原始日志与核对表 — /home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M11-workbench-release/ 下的 `task10-t242-*`（摘要 `task10-t242-checks.tsv`）。

## 阻碍与接续

无阻碍。Lead 在整合候选运行全量 Vitest、lint、Knip，以及 `tests/e2e/knowledge/remembered-passages.spec.ts` 的「M11 已记住原句在重开后高亮，来源侧栏可反查记忆并提示选区失效」。Worker 未运行这些检查、构建和打包。

未验证（用户自测） — Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine、release 打包。

## Lead 验收

done。最终候选 main@90936598：全量 Vitest 270 文件/2778 例通过、test:vendor 526 文件/9146 例通过、typecheck 全部通过（/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/final-*.log）。剩余 notes CSS 前缀与 tsx 依赖转 task11。
