# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report09.md
- 业务验收报告 — [09 工作台工具](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/09-workbench-tools.md) 与 [11 候选](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/11-candidate.md)
- 执行结果 — done

## 成果与运行指针

- `git merge --no-edit main` 在 `wave/remote` 快进到第七批基线 `06922041`。实现提交 `75a68f220847bd9ee4a1f0d0d97dc198a3ca1bdf`，验收记录提交及当前 HEAD 为 `c43f08ad6d171e69ce1dfd6cd6eba5340aa845be`。
- #19 09 的“提交说明”此前缺少输入框关联。为共享 `Field` 和输入框分配同一个 React `useId`，使原生标签可聚焦输入框，现有 E2E 继续使用可访问名称及原有的确认拒绝断言。 [原日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-7a-7.log)
- #19 11 的失败快照显示 Space 已打开，选中的仍是“空分栏”。用例现在显式选择该 Space 的 Agent 标签，从同名面板验证终端状态、断流后重挂、回显、进程代次和历史隔离。 [原日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-7a-9.log) · [快照与 trace](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/e2e-7a-9/)

Linux 使用共享验证锁及 Node 24.22.1 逐项验证。 [运行附件](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/11-candidate/)

| 命令 | 结果 |
| --- | --- |
| `pnpm --filter @huhu/plugin-homecli run typecheck` | 通过，`07-e2e-homecli-typecheck.log`。 |
| `pnpm exec vitest run plugins/homecli/test/workbench-tools.test.ts` | 3 项通过，`07-e2e-workbench-tools.log`。 |
| `pnpm exec vitest run plugins/homecli/test/terminal-bridge.test.ts` | 2 项通过，`07-e2e-terminal-bridge.log`。 |
| `HUHU_TEST_HOMECLI_HC=/home/wta/.local/bin/hc pnpm exec vitest run plugins/homecli/test/hc-machines.test.ts` | 6 项通过，含官方 HC 0.1.22 隔离转发与重挂，`07-e2e-hc-machines.log`。 |
| 以 `typescript.transpileModule` 检查双机和变更两份 E2E spec 语法，另执行 `git diff --check` | 均通过，语法日志为 `07-e2e-spec-syntax.log`。 |

Lead 待复跑两例。

- `tests/e2e/agents/homecli-workbench-tools.spec.ts`「#19 09 同一文件再次保存后，旧的提交确认会被拒绝」。
- `tests/e2e/agents/homecli-candidate.spec.ts`「#19 11 停用 SSH 后用两台隔离 HC 启动 Agent，断流重挂并区分同名历史」。

实施者未运行 Playwright、构建、打包或截图取证。真实远程 HC、真实 SSH 和密钥、Windows/macOS 及发布打包未验证（用户自测）。

## 阻碍与接续

无。

## Lead 验收

done。main@02cea646 第七批 e2e-7d-1 homecli-workbench-tools.spec.ts、e2e-7d-2 homecli-candidate.spec.ts 均通过。保留 worker 待最终全量验收。
