# task02.md 修复三平台 release CI 阻断并重发 v0.0.1 三平台安装包

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/manifest.tsv`
- terminal_address — `t24j`
- 身份核对 — 本机默认 `herdr-core`，worker 进程中 `HC_TERMINAL_ID` 应为 `t24j`（终端名称 `pi-release-reset`）
- 当前任务 — `task02.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task02.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report02.md`
- 业务票据和验收 — 无（发布与 CI 修复协调任务）
- Lead 回告方式 — 外部 Lead（无 `$HC_TERMINAL_ID`）；写完终稿回执后在终端输出终稿回执绝对路径并停止等待
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 前序 `t24j/task01.md` 与 `t24j/report01.md`（Run `46590252402` 已定位 3 平台阻断，`v0.0.1` 尚无任何已发布 Release）

## 目标与输入

修复前序 run `46590252402` 与打包 E2E 排查暴露的 4 项三平台发布阻断，在 `main` 提交并推送，因 `v0.0.1` 尚未生成任何 GitHub Release，经 Lead 明确授权替换未发布的 `v0.0.1` 标签以重新触发 `.github/workflows/release.yml`，跟进三平台打包全部变绿并将 `HUHU v0.0.1` 正式发布。

请严格按以下 5 步执行：

1. **修复 Linux CLI 冒烟脚本 `scripts/smoke-cli.sh`**：
   - 在应用退出、CLI 自行拉起 Engine 之前（约第 23-24 行之间），显式在临时 Vault `$V/.huhu/gateway/tool-access.json` 中开放 `vault.info`：
     使用 `node` 读取 `$V/.huhu/gateway/tool-access.json`（若不存在则初始化 `{ formatVersion: 1, revision: 0, choices: {} }`），设置 `choices["vault.info"] = true` 并写回合法的 `ToolAccessFileSchema` JSON（`formatVersion: 1`，`revision` 非负整数，`choices` 对象，无多余键）。
   - 保持第 24-25 行 `"$HUHU" call vault.info --vault "$V" --json` 及 `"ok": true` 断言不变，不放宽应用默认权限。

2. **对齐打包 E2E `tests/e2e/packaged/packaged.spec.ts`**：
   - 第 17 行从 `../ssh/workbench.js` 同步导入 `sshTool`（`import { desktopCall, sshTool } from "../ssh/workbench.js";`）。
   - 第 258 行将已过时的 `await page.getByRole("button", { name: "工作区", exact: true }).click();` 替换为 `await sshTool(page, "工作区模板");`，与重建后的 `#20` SSH 工作台 UI 对齐（参照 `tests/e2e/ssh/remaining.spec.ts`）。
   - 第 105-113 行 Linux `stop()` 清理逻辑：除现有的 `huhu-*.sock` 外，若 `path.join(env["XDG_RUNTIME_DIR"]!, "herdr-core", "default.sock")` 存在，同样通过 `fixtureCoreCli(core, { ...env, HC_SOCKET: defaultSocket })("server", "stop")` 干净停止隔离夹具的宿主 Core 守护进程。

3. **修复 `packages/vault/src/operations.ts` 在 Windows NTFS File System Tunneling 下的替换回滚校验**：
   - 在 `changeExisting()` 执行 `renameNoReplace(replacement.path, target, step.path)` 后，重新读取 `entryIdentity(target)`；若存在 `retained.replacement` 且 `fileIdentity(target)` 仍与 `retained.replacement.identity` 的 `dev:ino` 一致但 `birthtimeNs` 因 NTFS 文件系统隧道变为旧值，则同步更新 `retained.replacement.identity` 并立即 `this.save(op)`。
   - 同时抽一个小辅助函数 `ownsReplacement(absolute, retained)`（在 `rollbackRetained` 与 `clearStaging` 校验替换条目时使用）：首先匹配 `ownsEntry(absolute, replacement.identity)`；若在 `process.platform === "win32"` 下，也允许匹配 `${replacementDevIno}:${originalBirthNs}`（应对在 `renameNoReplace` 之后、`this.save(op)` 之前崩机的极端边界），仍严格校验 `dev:ino`、`birthtimeNs` 与文件内容版本，不降低安全性。

4. **更新 `.github/workflows/release.yml` 对齐已验证的三平台打包基线（参考 `.github/workflows/preview-platforms.yml`）**：
   - 将 macOS runner 从 `macos-15` 更新为 `macos-26`（与 `preview-platforms.yml` 已在 8 分钟变绿的 Apple Silicon runner 一致）。
   - 在 `package` job 的 `env:` 中加入 `NODE_OPTIONS: --max-old-space-size=4096`，避免 `tsc` / `vite` / `vitest` 触及 Node 默认 2048 MiB 堆上限。
   - 保持 `标签与版本号一致`、`node scripts/sync-version.mjs --check`、`pnpm notices`、`pnpm build`、`electron-builder --publish never`、`node scripts/checksums.mjs`、Linux 冒烟及 **三平台全部 `e2e:packaged`**；将 `pnpm lint`、`pnpm typecheck`、`pnpm test` 限定在 `if: runner.os == 'Linux'`（与 `preview-platforms.yml` 的职责边界一致，完整全平台开发 CI 由 `ci.yml` 独立承载，且用户已明确本阶段仅在 Linux 运行开发单测、三平台重点验证安装包与打包后 E2E）。
   - 在 `打包后 E2E 子集（macOS）` 步骤执行 `pnpm e2e:packaged` 前设置 `export TMPDIR=/tmp`（与 `preview-platforms.yml` 第 126 行一致，避免 macOS Unix 套接字路径超 104 字节上限）。
   - 在 `release` job 保持合并并校验 `SHA256SUMS.txt` 与创建 `HUHU ${GITHUB_REF_NAME}` Release。

5. **轻量核验、提交推送、重打 `v0.0.1` 标签并跟进至正式发布**：
   - 在 `/home/wta/projects/huhu/temp/dev/verify.lock` 内串行运行轻量检查：
     ```bash
     flock /home/wta/projects/huhu/temp/dev/verify.lock bash -lc '
       set -e
       node scripts/sync-version.mjs --check
       pnpm exec vitest run packages/vault/test/operations.test.ts
       pnpm --filter @huhu/vault run typecheck
       pnpm lint
       pnpm format:check
     '
     ```
     （若格式有差异先 `pnpm format` 再复查；不要运行全量单测、全量 E2E 或本地打包）。
   - 在 `main` 分支仅提交上述 4 个目标文件（不提交 `.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/` 目录），推送 `git push origin main`。
   - 核实 `gh release list --limit 50` 仍为空（尚无任何 `v0.0.1` Release），删除未发布的旧 `v0.0.1` 标签（`git tag -d v0.0.1 && git push origin :refs/tags/v0.0.1`），在最新 `main` HEAD 上创建附注标签 `git tag -a v0.0.1 -m "HUHU v0.0.1"` 并推送 `git push origin v0.0.1`。
   - 持续跟踪本次新触发的 `release.yml` workflow run 直至三平台 `package` 与 `release` job 全部结束（预计 15–30 分钟）。
   - **全部成功时**：
     - 用 `gh release view v0.0.1 --json url,isDraft,isPrerelease,assets` 核验已包含三平台安装包（`.exe`、`.dmg`、`.AppImage`、`.deb`）与 `SHA256SUMS.txt` 且全部为已上传状态；
     - 执行 `gh release edit v0.0.1 --draft=false` 正式发布；
     - 再次执行 `gh release list --limit 50`、`gh release view v0.0.1`、`git ls-remote --tags origin` 核实仅存在正式发布的 `v0.0.1`（及保留的证据标签 `evidence/2026-11-23-workbench-ui`），执行结果填 `done`。
   - **若任意 job 失败**：
     - 拉取 `gh run view <run-id> --log-failed` 保存到 `/home/wta/projects/huhu/temp/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task02/ci-failed.log`（不提交到 Git），在 `report02.md` 写明完整 run URL、失败 job/步骤与根因，执行结果填 `blocked` 交回 Lead，不再自行重打标签。

## 读写范围与产物

- 可读范围 — 仓库全部文件、`gh` CLI、GitHub Actions 日志
- 可写业务范围 — `scripts/smoke-cli.sh`、`tests/e2e/packaged/packaged.spec.ts`、`packages/vault/src/operations.ts`、`.github/workflows/release.yml`（如有必要可补一条 `packages/vault/test/operations.test.ts` 回归测试）
- 禁止改动 — 不改动其他业务插件代码；不放宽默认能力开放安全边界；不改动 `evidence/2026-11-23-workbench-ui`；不得提交 `.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/` 目录；不得启动其他 agent
- 预期产物 —
  1. 4 项发布修复提交推送到 `origin/main`；
  2. 新附注标签 `v0.0.1` 推送到 `origin` 并触发 `release.yml`；
  3. 三平台（Windows / macOS / Linux）CI/CD 全部通过并正式发布 `HUHU v0.0.1` GitHub Release（含 `.exe`、`.dmg`、`.AppImage`、`.deb`、`SHA256SUMS.txt`）；
  4. 终稿回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report02.md`。

## 验收与验证

- 锁内轻量检查：`sync-version.mjs --check`、`vitest run packages/vault/test/operations.test.ts`、`@huhu/vault typecheck`、`pnpm lint`、`pnpm format:check`。
- 跟踪并记录新 `release.yml` run URL、4 个 job 状态与耗时、最终 `gh release view v0.0.1` URL/状态/全部资产文件名与字节数/校验和摘要。
- 运行附件 — 仅在 CI 失败时写入 `/home/wta/projects/huhu/temp/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task02/ci-failed.log`（不提交 Git）。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID=t24j`、`task02.md`、`active`。
2. 严禁修改 `topic.md`、`manifest.tsv`、`task01.md`、`report01.md`、`task02.md`。
3. 终稿 `report02.md` 先写临时稿并核对身份，再用不覆盖方式发布；发布后在终端输出终稿绝对路径并停止等待 Lead 验收（若使用子终端监控 CI，请在写回执前清理该子终端）。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1
- terminal_address — t24j
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report02.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked，worker 交回不代表验收>

## 成果与运行指针

<列出修复提交 SHA、本地核验结果、重打后的 v0.0.1 标签 SHA、新 release.yml run URL 与四个 job 状态、正式发布后的 v0.0.1 Release URL、全部资产清单及远端 Release/Tag 终态。>

## 阻碍与接续

<无阻碍写无；否则给出失败 job/步骤、完整诊断与恢复建议。>

## Lead 验收

<worker 留空。>
```
