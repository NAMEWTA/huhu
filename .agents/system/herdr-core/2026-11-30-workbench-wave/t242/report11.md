# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t242
- task — task11.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report11.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M11-workbench-release.md
- 执行结果 — done

## 成果与运行指针

本检出执行 `git merge --no-edit main`，快进到含格式化和 notices 的 `90936598`。

- `562c12da` 修正 Notes 的 20 个类名和 35 处 CSS 选择器，同步 10 个 TSX 组件与 Wiki 首次构建 E2E 的定位器。反向替换类名可逐字还原候选 CSS。
- `d6e14084` 用 `require.resolve("tsx")` 查找真实 CLI 子进程的加载器。本机 Knip 的源文件调用解析器验证旧表达式未登记依赖，新表达式将 `tsx` 登记为实际使用。`tsx@4.23.15` 的声明与锁文件一致，无需锁文件改动。
- `b00b3bd9` 追加 M11 实施记录。

Linux 下持共享验证锁 `/home/wta/projects/huhu/temp/dev/verify.lock` 并使用 Node 24.22.1。

| 验证 | 结果 |
| --- | --- |
| `pnpm install --frozen-lockfile` | 退出 0。 |
| `node scripts/check-css-classes.mjs` | Notes 由 35 处降至 0。全脚本剩 SSH 的 `ssh-workspace-tabstrip` 缺少定义，见下节。 |
| `pnpm exec vitest run plugins/notes/test/knowledge-context-client.engine.test.ts` | 1 例通过，覆盖实际 CLI 子进程与 MCP SDK。 |
| `pnpm exec vitest run plugins/notes/test/explorer-deps.test.ts` | 11 例通过。 |
| `pnpm --filter @huhu/plugin-notes run typecheck` | 退出 0。 |
| `pnpm exec oxlint -c oxlint.json <改动的 TS/TSX 文件>` | 退出 0。 |
| `pnpm exec stylelint plugins/notes/src/ui/notes.css`、`pnpm exec oxfmt --check <改动文件>` | 均退出 0。 |

原始输出和探针见 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M11-workbench-release/` 下的 `task11-t242-*`。

## 阻碍与接续

本票无阻碍。全仓类名检查在本候选仍提示 `plugins/ssh/src/ui/WorkspaceLayout.tsx:36` 的 `ssh-workspace-tabstrip` 未定义，归 SSH 范围。Lead 复跑整合候选的全仓 lint、Knip 和 `tests/e2e/knowledge/wiki-first-build.spec.ts`「M09a Wiki 构建可查看准确来源并保留并发编辑草稿」。Worker 未运行这些整体验证或构建、打包。

未验证（用户自测） — Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine、release 打包。

## Lead 验收

done。最终候选 main@cc6b4b6f：lint、knip、format、开发证据、ok-patches、sync-version、notices 全部通过；typecheck、Vitest 2778、test:vendor 9146 通过。保留待全量 E2E。
