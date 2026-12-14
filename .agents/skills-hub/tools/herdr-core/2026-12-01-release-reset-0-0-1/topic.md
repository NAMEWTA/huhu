# 2026-12-01 清理历史 Release 与 Tag 并发布 v0.0.1 三平台安装包

由 Lead（Antigravity 主会话）通过 `system-herdr-core` 派发 `pi` worker 完成仓库 GitHub Release 与旧版本 Tag 清理、版本重置为 `0.0.1`、推送 `main` 与 `v0.0.1` 标签，并跟进 GitHub Actions 三平台（Windows / macOS / Linux）CI/CD 发布。

## 目标与验收

- **目标** —
  1. 清理当前 GitHub 仓库（`NAMEWTA/huhu`）中所有现有 Release（含 Draft 与 Pre-release）及其对应的远端与本地版本 Tag（`v*`）。保留与 Release 无关的证据标签 `evidence/2026-11-23-workbench-ui` 并在报告中注明。
  2. 修复 `scripts/check-lint-rules.mjs` 在 macOS `os.tmpdir()` 符号链接下的已知失败问题（`realpathSync`），将仓库版本号同步为 `0.0.1`（`package.json`、`scripts/sync-version.mjs`、`pnpm notices`），提交并推送 `main`。
  3. 在最新 `main` 上创建附注标签 `v0.0.1` 并推送到 `origin`，触发 `.github/workflows/release.yml` 三平台（Windows x64、macOS arm64、Linux x64）CI/CD 打包与 Release 创建。
  4. 持续跟踪 `release.yml` 运行结果：全部通过并核验三平台资产与 `SHA256SUMS.txt` 完整后，将草稿 Release 转为正式发布（`gh release edit v0.0.1 --draft=false`）；若 CI 失败则收集完整日志与根因交回 Lead。
- **验收** —
  1. `gh release list --limit 100` 仅保留新发布的 `v0.0.1`，无任何历史 `v0.0.1-rc.*` ~ `v0.0.4-rc.*` Release 或版本 Tag（本地与远端均核对）。
  2. `node scripts/sync-version.mjs --check` 返回版本号一致 `0.0.1`，`node scripts/check-lint-rules.mjs` 通过。
  3. GitHub Actions `release` workflow run 链接、三个平台 job 状态及最终 `gh release view v0.0.1` 资产清单均可复查。
- **约束** —
  - 遵守 `AGENTS.md`：不越界修改无关业务代码；不在本机重复跑重型 E2E/打包；任何本地检查命令通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 串行运行；worker 不得再派发子 agent。
  - 若 CI 某平台失败，保留完整日志与根因并将报告标记为 `blocked` 交回 Lead，不得私自跳过测试/门禁或擅自强推覆盖历史。

## 共享位置与负责人

- Lead — Antigravity 主会话（外部 Lead，无 `$HC_TERMINAL_ID`；通过 `hc get`、`hc read` 与检查 `reportNN.md` 终稿收取回执）
- Core 连接 — 本机默认 `herdr-core`（本地机器默认 session）
- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `/home/wta/projects/huhu`（无独立 Change 业务票，属发布运维协调任务）
- 路径及身份核对 — Lead 侧与 worker 侧共享同一本地文件系统 `/home/wta/projects/huhu`；worker 启动地址由 `hc run --json` 返回为 `t24j`（名称 `pi-release-reset`），执行前核对自身 `HC_TERMINAL_ID=t24j`。

## 决定与交接

- 2026-12-01：Lead 前置核查发现 `.github/workflows/release.yml` 仅监听 `refs/tags/v*` 且硬校验 `v$(package.json.version) == GITHUB_REF_NAME` 及 `scripts/sync-version.mjs --check`；同时发现 `v0.0.4-rc.2` release CI 在 `macos-15` 因 `scripts/check-lint-rules.mjs` 未对 `mkdtempSync(tmpdir())` 做 `realpathSync` 导致 `oxlint` overrides 在 `/var` -> `/private/var` 下失配。已将上述前置信息写入 `t24j/task01.md`。
- 2026-12-01：远端与本地存在非 release 证据标签 `evidence/2026-11-23-workbench-ui`（用于 Issue #14/#16 截图链接），本轮仅清理全部 Release 及其版本标签 `v*`，保留该证据标签并在最终结果中明确告知用户。
- 2026-12-01 `task01.md` 结项转 `task02.md`：`t24j` 已清空全部 8 个历史 Release 及对应本地/远端 `v*` 标签、同步版本到 `0.0.1`（`0220d389`）并触发 `release.yml` run `46590252402`。该次 run 暴露 4 项具体发布阻断，均已定位根因：
  1. Linux `scripts/smoke-cli.sh` 未在临时 Vault 的 `.huhu/gateway/tool-access.json` 中显式开放 `vault.info`，触发默认拒绝 `CAPABILITY_NOT_EXPOSED`；
  2. `tests/e2e/packaged/packaged.spec.ts` 仍保留旧 SSH UI 选择器 `button "工作区"`（已迁入 `sshTool(page, "工作区模板")`），且 Linux 清理未停止默认宿主路径 `herdr-core/default.sock`；
  3. `packages/vault/src/operations.ts` 在 Windows NTFS File System Tunneling 下覆盖重命名后 `birthtimeNs` 被隧道回写为原条目值，导致 `rollbackRetained` 校验失败；
  4. `.github/workflows/release.yml` 仍在 `macos-15` 以默认 2 GiB 堆运行 `tsc` OOM、在非 Linux 重复跑 POSIX 假定的全量单测、且 macOS `e2e:packaged` 缺少 `preview-platforms.yml` 已验证的 `macos-26` + `TMPDIR=/tmp`。
  因 `v0.0.1` 尚未生成任何 GitHub Release，Lead 授权 `t24j` 在 `task02.md` 修复上述 4 项、推送 `main`、替换未发布的 `v0.0.1` 标签并跟进三平台 CI/CD 至正式发布。
- 2026-12-01 `task02.md` 结项转 `task03.md`：Run `46596277954` 中 `macos-26`（7m 08s）与 `windows-2022`（8m 40s）已全部通过打包与 5/5 打包后 E2E 并上传产物；`ubuntu-22.04` 仅在 `knowledge-wiki.engine.test.ts:347` 触发一次偶发后台监听与 `vault.exportPackage` 的 `VERSION_CONFLICT`（上轮 Run `46590252402` 同代码 Linux 全量测试通过）。Lead 授权 `t24j` 通过 `gh run rerun 46596277954 --failed` 重跑失败 job，跟进 `ubuntu-22.04` 与 `release` job 变绿并正式发布 `HUHU v0.0.1`。
- 2026-12-01 `task03.md` 结项转 `task04.md`：Run `46596277954` attempt 2 中 Linux 单测（2793+）、构建、打包、应用冒烟和 `smoke-cli.sh` 均通过，仅 `打包后 E2E 子集（Linux）` 的 SSH 用例因 `release.yml` 未启动隔离 `gnome-keyring` + `dbus-run-session` 而报 `SSH_AUTH_FAILED: 本机受保护的凭据存储不可用`（与 `ci.yml` 差异）。Lead 授权 `t24j` 在 `task04.md` 补齐该 3 行 Secret Service 前置、推送 `main`、替换未发布的 `v0.0.1` 标签并跟进三平台 CI/CD 至全绿正式发布。
- 2026-12-01 `task04.md` 结项转 `task05.md`：Run `46603766448` 中 `macos-26`（7m 04s）与 `windows-2022`（7m 31s）均全绿，Linux 隔离 Secret Service 生效且前 4 项打包 E2E 通过，仅 SSH 打包 E2E 在 `:269` 报 `.xterm-rows` 为 `" "`。Lead 本机复现并证实：800px 默认窗口下 Linux 字体行高使终端顶部位于 `y=783px`（视口外），`@xterm/xterm` 的 `IntersectionObserver` 在入视口前不绘制 DOM 行；`scrollIntoViewIfNeeded()` 移至 `y=492px` 后立即渲染 `packaged-shell-ready`。Lead 授权 `t24j` 在 `task05.md` 于 `tests/e2e/packaged/packaged.spec.ts` 增加 `await terminal.scrollIntoViewIfNeeded()`、先用本机已解包产物验证 5/5 通过，再提交推送并替换未发布的 `v0.0.1` 标签完成三平台正式发布。
- 2026-12-01 `task05.md` 结项转 `task06.md`：`t24j` 已完成 `tests/e2e/packaged/packaged.spec.ts:269` 改动与静态检查，Lead 已在隔离 Secret Service 下对 `apps/desktop/release/linux-unpacked/huhu` 实证全套 `e2e:packaged` **5 passed / 1 skipped / 0 failed（20.8s）**（SSH 2.7s 通过）。Lead 派发 `task06.md` 给 `t24j` 提交推送、替换未发布的 `v0.0.1` 标签并跟进三平台 CI/CD 至正式发布 `HUHU v0.0.1`。
- 2026-12-01 `task06.md` 验收通过并结项：`a0ffef81` 已推送至 `origin/main`，新附注标签 `v0.0.1`（`3ceaa85c`）触发 Run `46611208000` 四个 job 全绿（`macos-26` 5m20s、`windows-2022` 8m23s、`ubuntu-22.04` 17m42s、`release` 40s），正式发布 `HUHU v0.0.1`（`https://github.com/NAMEWTA/huhu/releases/tag/v0.0.1`，`isDraft: false`、`isPrerelease: false`），全部 5 项资产已上传并通过 `SHA256SUMS.txt` 校验；`manifest.tsv` 已置 `done` 并回收临时 worker `t24j`。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-01-release-reset-0-0-1/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
