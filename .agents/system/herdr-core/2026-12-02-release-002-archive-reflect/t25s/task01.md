# task01 — 分支/工作树核对合并、工作区完整提交、版本号 0.0.1 → 0.0.2 并推送 main

- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-release-002-archive-reflect`
- **目标终端地址**：`t25s`（请先核对 `HC_TERMINAL_ID`）
- **Lead 回信地址**：`t24v`
- **工作目录**：`/home/wta/projects/huhu`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-release-002-archive-reflect/t25s/report01.md`

## 执行步骤

1. **分支、Worktree 与远端核对**
   - 检查 `git worktree list --porcelain`、`git branch -a`、`git stash list`、`git fetch origin` 与 `git status --short`。
   - 若发现任何未合入的分支或额外 worktree，先按 `dev-worktree` 解决冲突以 `--no-ff` 合入 `main` 并清理；若已全部合入仅剩 `main`，在回执中如实记录。

2. **工作区待提交改动核验与提交**
   - 检查当前工作区未暂存的 12 个修改文件（`apps/engine/src/boot.ts`、`packages/vault/...`、`plugins/inbox/...`、`plugins/notes/...`、`plugins/tasks/...`、`.agents/dev/notes/context/knowledge-editor.md`）与 2 个未跟踪目录（`.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/`、`.agents/skills/dev-formal-verify-huhu-domains/`）。
   - **不要暂存** `.agents/system/herdr-core/2026-12-02-release-002-archive-reflect/`（留到最终步骤统一提交）。
   - 将上述 12 个修改文件与 2 个目录暂存（`git add`），在 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 内运行：
     - `node scripts/check-development-evidence.mjs`
     - `pnpm format:check`（若有格式问题先 `pnpm format` 再 `pnpm format:check`）
     - `pnpm lint`
     - `pnpm knip`
   - 若全部通过，提交到 `main`，提交信息清楚说明内容（例如 `feat(efficiency): commit whole-project-efficiency slices 01/03/05/06/10 and formal-verify skill`）。

3. **版本号递增 0.0.1（`0.0.1` → `0.0.2`）**
   - 将根目录 `package.json` 的 `"version"` 从 `"0.0.1"` 改为 `"0.0.2"`。
   - 运行 `node scripts/sync-version.mjs` 同步全仓 workspace `package.json`、内置 `plugins/*/huhu-plugin.json` 与 `apps/cli/src/main.ts`（参照历史提交 `0220d389`）。
   - 检查 `packages/kernel/src/mcp-sources/runtime.ts:128` 与 `packages/kernel/src/server/mcp-http.ts:302` 是否需要同步或保持不变（核对 `git show 0220d389` 与单测，保持与 `0220d389` 一致且确保 `node scripts/sync-version.mjs --check` 通过）。
   - 在 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 内运行：`node scripts/sync-version.mjs --check`、`pnpm format:check`、`pnpm lint`。
   - 暂存全部版本改动并提交：`chore(release): bump version to 0.0.2`。

4. **推送 `origin/main` 并核实**
   - 执行 `git push origin main`（**不要**创建或推送 `v0.0.2` git tag，仅推送 `main` 分支）。
   - 执行 `git ls-remote origin refs/heads/main` 与 `git rev-parse HEAD`，确认远端与本地 SHA 完全一致。

5. **写入回执并回告**
   - 将完整核对结果（分支/worktree 状态、两次提交 SHA、校验命令输出摘要、push 前后 `origin/main` SHA）写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-release-002-archive-reflect/t25s/report01.md`。
   - 写完后执行：`hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-release-002-archive-reflect/t25s/report01.md"`，然后等待下一条任务（不要自行开始归档）。
