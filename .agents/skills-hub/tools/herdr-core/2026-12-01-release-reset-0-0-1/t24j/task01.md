# task01.md 清理所有 Release 与版本 Tag 并发布 v0.0.1 三平台安装包

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/manifest.tsv`
- terminal_address — `t24j`
- 身份核对 — 本机默认 `herdr-core`，worker 进程中 `HC_TERMINAL_ID` 应为 `t24j`（终端名称 `pi-release-reset`）
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report01.md`
- 业务票据和验收 — 无（发布与仓库清理协调任务）
- Lead 回告方式 — 外部 Lead（无 `$HC_TERMINAL_ID`）；写完终稿回执后在终端输出终稿回执绝对路径并停止等待
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 无（首次派发）

## 目标与输入

按用户明确指令完成以下四步：

1. **清理仓库所有 GitHub Release 及其对应的远端与本地版本 Tag**：
   - 使用 `gh release list --limit 100` 查清当前全部 Releases（预期包含 `v0.0.1-rc.1`、`v0.0.1-rc.2`、`v0.0.1-rc.3`、`v0.0.1-rc.4`、`v0.0.2-rc.1`、`v0.0.3-rc.1`、`v0.0.4-rc.1`、`v0.0.4-rc.2`，含 Draft 和 Pre-release）。
   - 逐一执行 `gh release delete <tag> --cleanup-tag --yes` 删除所有 Release 及其远端 tag。
   - 检查 `git ls-remote --tags origin` 与本地 `git tag -l`，删除所有残余的远端和本地版本 tag（`v*`）。
   - **保留**非 release 证据标签 `evidence/2026-11-23-workbench-ui`（它是 Issue #14/#16 引用的历史截图证据 tag，不是 Release），在回执中明确说明已保留该 tag。
   - 确认 `gh release list --limit 50` 为空且远端/本地均无 `v*` tag。

2. **修复 macOS lint 沙箱符号链接问题并同步版本号为 `0.0.1`**：
   - 检查 `.github/workflows/release.yml`：
     - 该工作流在 `push` `tags: ["v*"]` 时触发，构建 `windows-2022`（`win32-x64`）、`macos-15`（`darwin-arm64`）、`ubuntu-22.04`（`linux-x64`）三平台安装包，并在全部通过后创建 `HUHU v0.0.1` Release。
     - 硬门禁要求：`test "v$(node -p "require('./package.json').version")" = "${GITHUB_REF_NAME}"` 与 `node scripts/sync-version.mjs --check`。
   - **关键前置修复**：上一次 `v0.0.4-rc.2` release 在 `macos-15` 上 `pnpm lint` 失败于 `scripts/check-lint-rules.mjs:63`（macOS `tmpdir()` 为 `/var/folders/...` 符号链接，指向 `/private/var/folders/...`，导致 `oxlint` overrides 路径不匹配）。请在 `scripts/check-lint-rules.mjs` 导入 `realpathSync` 并将 `mkdtempSync(...)` 包裹为 `realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-lint-rules-")))`。
   - 修改根 `package.json` 的 `"version"` 为 `"0.0.1"`，运行 `node scripts/sync-version.mjs` 同步全仓 workspace `package.json`、`plugins/*/huhu-plugin.json` 与 `apps/cli/src/main.ts`，并运行 `node scripts/sync-version.mjs --check`。
   - 在验证锁内运行轻量静态检查确认无误：
     ```bash
     flock /home/wta/projects/huhu/temp/dev/verify.lock bash -lc 'set -e; node scripts/sync-version.mjs --check; node scripts/check-lint-rules.mjs; pnpm notices; pnpm format:check'
     ```
     （若 `pnpm notices` 更新了声明文件，先 `pnpm format` 如有必要再复查；不要在本机运行全量 E2E、全量单测或本地打包，避免占用资源）。
   - 将版本同步、notices（如有变化）与 `scripts/check-lint-rules.mjs` 修复在 `main` 分支干净提交（注意：**不要**把 `.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/` 的协作中临时文件一并提交，或者保持工作区只提交目标文件，检查 `git status`）。

3. **推送 `main` 并打 `v0.0.1` tag 触发三平台 CI/CD**：
   - 先执行 `git push origin main`（将当前已合入的 `main` 与本次 `0.0.1` 准备提交推到远端）。
   - 创建附注标签 `git tag -a v0.0.1 -m "HUHU v0.0.1"` 并推送 `git push origin v0.0.1`。
   - 确认 `gh run list --workflow=release.yml --limit 5` 已出现针对 `v0.0.1` 的 workflow run。

4. **跟进 GitHub Actions `release` 工作流并发布 Release**：
   - 持续跟踪该 `v0.0.1` `release.yml` run 直至完成（使用 `gh run watch <run-id>` 或轮询 `gh run view <run-id>`，注意 `macos-15` / `windows-2022` / `ubuntu-22.04` 可能需要 15~30 分钟，请耐心等待至最终状态）。
   - 若所有 job（三平台 `package` + `release`）均成功：
     - 用 `gh release view v0.0.1 --json url,isDraft,isPrerelease,assets` 核实已包含三平台安装包（`.exe`、`.dmg`、`.AppImage`、`.deb`）与 `SHA256SUMS.txt`。
     - 因 `release.yml` 默认以 `--draft` 创建草稿，确认资产完整后执行 `gh release edit v0.0.1 --draft=false` 正式发布，并再次 `gh release view v0.0.1` 复核 `isDraft: false` 与完整资产清单。
   - 若任意 job 失败：
     - 用 `gh run view <run-id> --log-failed` 收集失败 job ID、失败步骤和关键报错日志。
     - **不要**擅自跳过 CI 门禁、不要擅自删除/重打远端 `v0.0.1` tag，直接将完整 run URL、失败详情与建议写入回执，执行结果标为 `blocked` 交回 Lead 决策。

## 读写范围与产物

- 可读范围 — 仓库全部文件、`gh` CLI、GitHub Actions 日志
- 可写业务范围 — `package.json`、`scripts/sync-version.mjs` 同步到的各 workspace `package.json` / `plugins/*/huhu-plugin.json` / `apps/cli/src/main.ts`、`pnpm notices` 产物（如有变化）、`scripts/check-lint-rules.mjs`
- 禁止改动 — 不改动任何业务插件逻辑与 `.github/workflows/release.yml`（除非发现明确阻断且仅记录于 `blocked` 回执交回 Lead）；不得再启动任何子 agent；不得触碰 `t23z` 或其他协作目录；不得提交 `.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/` 目录中的文件
- 预期产物 —
  1. 历史 8 个 Release 及对应本地/远端 `v*` tag 清空；
  2. `main` 最新版本提交推送到 `origin/main`，`v0.0.1` 附注标签推送到 `origin`；
  3. GitHub Actions `release.yml` 三平台打包与 `HUHU v0.0.1` Release（正式发布或明确 `blocked` 诊断）；
  4. 终稿回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report01.md`。

## 验收与验证

- 清理前后分别记录 `gh release list --limit 100` 与 `git tag -l` / `git ls-remote --tags origin`。
- 版本同步前后记录 `node scripts/sync-version.mjs --check`、`node scripts/check-lint-rules.mjs`、`pnpm format:check` 输出与 `git rev-parse HEAD`。
- 跟踪并记录 `release.yml` run URL、三个平台 job 结果及最终 `gh release view v0.0.1` 资产清单。
- 运行附件 — 无（长日志仅需将关键结果摘要写入回执，若失败可把失败日志存到 `/home/wta/projects/huhu/temp/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task01/ci-failed.log` 并在回执引用，不得提交到 Git）。

## worker 执行约定

1. 读 topic 和 manifest，核对实际 Core、Lead 侧共享根、完整地址与任务文件名。核对自身 `HC_TERMINAL_ID` 为 `t24j`。
2. 先查准确的报告路径。无终稿且 manifest 当前行匹配且为 `active` 时开始执行。
3. 在给定范围内写产物并验证；不得编辑 `topic.md`、`manifest.tsv`、`task01.md`。
4. 按下方格式完成回执。先写完整临时稿（如 `report01.md.tmp`）并核对身份，再用不覆盖目标的方式（如 `fs.linkSync` + `fs.unlinkSync` 或 `mv -n`）发布终稿 `report01.md`。
5. 终稿发布后在终端输出终稿绝对路径并停止等待 Lead 验收。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1
- terminal_address — t24j
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked，worker 交回不代表验收>

## 成果与运行指针

<列出已清理的 Release/Tag、版本同步 commit SHA、v0.0.1 tag SHA、GitHub Actions release run URL 与三平台 job 状态、最终 v0.0.1 Release URL 与资产清单。>

## 阻碍与接续

<无阻碍写无；否则给出失败 job/步骤、完整诊断与恢复建议。>

## Lead 验收

<worker 留空。>
```
