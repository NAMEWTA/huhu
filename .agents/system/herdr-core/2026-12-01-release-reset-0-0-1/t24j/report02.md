# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1
- terminal_address — t24j
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report02.md
- 业务验收报告 — 无
- 执行结果 — blocked（macOS 与 Windows 发布 job 成功，Linux 单测失败，未发布）

## 成果与运行指针

- [`8bfd694eb388f0f05ab4ed5f7372b38aa0e87904`](https://github.com/NAMEWTA/huhu/commit/8bfd694eb388f0f05ab4ed5f7372b38aa0e87904) 已提交并推送到 `origin/main`，仅包含四个指定文件：`scripts/smoke-cli.sh` 只为隔离临时 Vault 开放 `vault.info`；`tests/e2e/packaged/packaged.spec.ts` 改用 `sshTool` 并补隔离 Core 清理；`packages/vault/src/operations.ts` 处理 Windows NTFS 替换时继承原条目创建时间，保留文件身份和内容校验；`.github/workflows/release.yml` 对齐平台基线，保留三平台打包后 E2E、Linux 开发检查、冒烟及发布校验和门禁。未提交协作文件。
- 锁内本机检查：`sync-version.mjs --check` 确认 `0.0.1`；`sh -n scripts/smoke-cli.sh` 通过；抽取脚本策略块验证缺失时初始化、已有时保留 revision 与其他选择；Vault `operations.test.ts` 46/46 通过；`@huhu/vault` 类型检查、两个改动 TS 文件的 `oxlint`、`check-lint-rules.mjs`、`pnpm format:check`（1680 个文件）通过。`git diff --check` 通过。按仓库 worker 规则未在本机运行全仓 `pnpm lint`（本轮发布 Linux job 已通过该命令），未运行本机全量单测、E2E 或打包。Linux 本机未复现 NTFS tunneling。
- 确认 Release 列表为空、旧 run 已结束后，按授权替换尚未发布的旧附注标签。新 `v0.0.1` 本地与远端对象均为 `711fe7b13e7fcb62695b0b9915894aea19f01265`，解引用为修复提交。最终远端只有 `v0.0.1` 和保留的 `evidence/2026-11-23-workbench-ui`（对象 `3dcd4bee2d3e079a5986f0626a0237d92bc98c55`，指向 `993eaa44bba908e1769cc1b9ceba927c18d1b419`）。

### 发布 CI 终态

[`release.yml` run 46596277954](https://github.com/NAMEWTA/huhu/actions/runs/46596277954) 由新 `v0.0.1` 标签推送触发，源提交匹配，2026-12-01 07:29:09 UTC 完成，结论 `failure`。

| Job | 结果 | 耗时 | 验证 |
| --- | --- | --- | --- |
| [ubuntu-22.04 / linux-x64 · 142466078829](https://github.com/NAMEWTA/huhu/actions/runs/46596277954/job/142466078829) | failure | 18 分 09 秒 | lint、类型检查通过；`Run pnpm test` 失败，打包、CLI/应用冒烟和打包后 E2E 未运行 |
| [macos-26 / darwin-arm64 · 142466079139](https://github.com/NAMEWTA/huhu/actions/runs/46596277954/job/142466079139) | success | 7 分 08 秒 | 打包和校验和生成通过；打包后 E2E 5 通过、1 跳过；Actions 产物 `HUHU-darwin-arm64`（15462375971）已上传 |
| [windows-2022 / win32-x64 · 142466079150](https://github.com/NAMEWTA/huhu/actions/runs/46596277954/job/142466079150) | success | 8 分 40 秒 | 打包和校验和生成通过；打包后 E2E 5 通过、1 跳过；Actions 产物 `HUHU-win32-x64`（15462306938）已上传 |
| [release · 142474254309](https://github.com/NAMEWTA/huhu/actions/runs/46596277954/job/142474254309) | skipped | 0 秒 | Linux package job 未通过；未合并校验和、未生成草稿 |

`gh release list --limit 50` 最终无记录；`gh release view v0.0.1 --json url,isDraft,isPrerelease,assets` 返回 `release not found`。无正式 Release URL、安装包发布资产或合并的 `SHA256SUMS.txt`，未执行草稿转正式发布。独立的 [`ci.yml` main run 46596238083](https://github.com/NAMEWTA/huhu/actions/runs/46596238083) 非本次发布门禁；交回前观察到 macOS 类型检查与 Windows 测试失败，Linux 当时仍在执行，不将独立开发 CI 记作通过。

## 阻碍与接续

- 完整 `gh run view 46596277954 --log-failed` 输出（1026 行）：`/home/wta/projects/huhu/temp/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task02/ci-failed.log`（Git 忽略）。Linux 步骤退出 1，单测 2792 通过、44 跳过、1 失败。
- 失败用例：`@huhu/plugin-notes` 的 `test/knowledge-wiki.engine.test.ts` → `forgetting an exact Wiki passage preserves authored prose and rechecks the other passage in the same document`。`:347` 调用 `vault.exportPackage` 时返回 `VERSION_CONFLICT`（`文件已被修改`，`currentVersion: "8"`）；不是上轮 CLI 冒烟的权限错误。`knowledgePackageSelection` 会在选取备份内容或校验输出时因知识提交序号或文件集合/摘要不一致返回该错误。日志未区分具体触发分支，不能断定是后台发布竞态或文件摘要变化。
- 建议 Lead 在独立任务内定向重跑该用例，观测导出建立快照到 `verifyFiles` 间的知识提交序号和摘要差异，再修复确认的竞态或数据不一致。不要跳过 Linux 单测或放松导出保护。按本任务约定未改 Notes、未重新打第二次标签、未启动其他 agent。
- `gh run watch` 已退出（1），监控终端 `t24m` 已回收；无本任务本地后台程序或额外 worktree。

## Lead 验收

- 清单决定：确认 `task02.md` 的 4 项修复提交（`8bfd694e`）、标签替换与三平台 CI 跟踪均真实准确；`macos-26` 与 `windows-2022` 打包与打包后 E2E 已全部通过并上传产物，Linux 仅单条 `knowledge-wiki.engine.test.ts:347` 命中偶发文件监听 `VERSION_CONFLICT` 竞态（上轮 Run `46590252402` 与本机全量均通过）。记为 `blocked` 并转入 `task03.md`。
- 后续安排：由同一 `pi` worker（`t24j`）对 Run `46596277954` 执行 `gh run rerun --failed` 仅重跑失败的 `ubuntu-22.04` 与后续 `release` job（保留已通过的 macOS/Windows 产物），全部通过并核验三平台资产后正式发布 `HUHU v0.0.1`。
