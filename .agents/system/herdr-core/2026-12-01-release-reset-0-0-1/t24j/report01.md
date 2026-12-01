# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1
- terminal_address — t24j
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report01.md
- 业务验收报告 — 无
- 执行结果 — blocked（清理、版本同步和推送已完成；CI 失败，未发布）

## 成果与运行指针

### 历史 Release 和标签

清理前 `gh release list --limit 100` 列出以下 8 个 Release；`git tag -l` 与 `git ls-remote --tags origin` 均有同名版本标签及一个证据标签。表中 SHA 为清理前远端附注标签对象。

| Release / 标签 | 原状态 | 标签 SHA |
| --- | --- | --- |
| `v0.0.1-rc.1` | Draft | `d22470dc34e236cfbc0d646641c9ef85a051cf65` |
| `v0.0.1-rc.2` | Draft | `68775dfdbf8352b14fd579ec6aa539ad6dc8cc8a` |
| `v0.0.1-rc.3` | Pre-release | `09d1c2a21e0792fe55c279b48c2ee75ba80770c3` |
| `v0.0.1-rc.4` | Pre-release | `7a612d942e5a13abe1542846b1e1e4261544dec2` |
| `v0.0.2-rc.1` | Pre-release | `946a003bb367e84335674d226bae2d507d437b38` |
| `v0.0.3-rc.1` | Pre-release | `00b8d6af6a9abd713ad5da51111a6f86ed4635c8` |
| `v0.0.4-rc.1` | Pre-release | `e9cd072ed86d7692bdb5cbd0be8e48468510ff11` |
| `v0.0.4-rc.2` | Pre-release | `a4e5948f17f79b44ee9d4661bc9ee804a2732fe0` |

逐个执行 `gh release delete <tag> --cleanup-tag --yes`，随后用 `git tag -d` 删除对应本地标签。新标签创建前，`gh release list --limit 100` 和 `--limit 50` 均为空，本地和远端均无 `v*` 标签。`evidence/2026-11-23-workbench-ui` 完整保留在两端，标签对象仍为 `3dcd4bee2d3e079a5986f0626a0237d92bc98c55`，指向 `993eaa44bba908e1769cc1b9ceba927c18d1b419`。最终本地和远端均仅有该证据标签和新标签 `v0.0.1`。

### 版本准备与验证

- 基线 `git rev-parse HEAD`：`33074bc9a5934cfcda36298d12136d4a1a735c9e`。锁内基线检查：`sync-version.mjs --check` 输出 `版本号一致：0.0.4-rc.2`；普通临时目录下 lint 样例通过；`pnpm format:check` 通过（1680 文件）。用符号链接作为 `TMPDIR` 时，lint 样例复现 `生产配置与 lint 样例不符`，多条目录限定规则未触发。
- `scripts/check-lint-rules.mjs` 用 `realpathSync` 规范化临时沙箱路径；根版本改为 `0.0.1`，`node scripts/sync-version.mjs` 同步其余 33 处。
- 在 `/home/wta/projects/huhu/temp/dev/verify.lock` 内复查通过：`sync-version.mjs --check` 输出 `版本号一致：0.0.1`；普通目录和符号链接 `TMPDIR` 下 `check-lint-rules.mjs` 均输出 `lint 规则拦截样例及调度门禁删除反证：OK`；`pnpm notices` 确认 1473 个运行时依赖、声明文件无差异；`pnpm format:check` 通过（1680 文件）。`git diff --check` 通过。未在本机运行全量 lint、类型检查、全量单测、E2E、构建或打包。
- 发布提交：[`0220d389e31a225d89f3cec1f474a162df3e92b0`](https://github.com/NAMEWTA/huhu/commit/0220d389e31a225d89f3cec1f474a162df3e92b0)，35 个目标文件。`main` 已推送，`origin/main` 核对同一 SHA；没有提交协作文件，没有修改 `release.yml` 或业务插件逻辑。
- `v0.0.1` 附注标签（`HUHU v0.0.1`）已推送；本地与远端标签对象均为 `173697172569e177cb3792acb5284abb8499277d`，解引用均为上述发布提交。

### CI 与 Release

[`release.yml` run 46590252402](https://github.com/NAMEWTA/huhu/actions/runs/46590252402) 由 `v0.0.1` 的 tag push 触发，与上述提交匹配；2026-12-01 06:53:31 UTC 完成，结论 `failure`。三平台均通过版本门禁和 `pnpm lint`。

| Job | 结论 | 失败步骤 / 进度 |
| --- | --- | --- |
| [macos-15 / darwin-arm64 · 142446061040](https://github.com/NAMEWTA/huhu/actions/runs/46590252402/job/142446061040) | failure | `Run pnpm typecheck`；上一轮 macOS lint 阻断已消除 |
| [windows-2022 / win32-x64 · 142446061427](https://github.com/NAMEWTA/huhu/actions/runs/46590252402/job/142446061427) | failure | 类型检查通过，`Run pnpm test` 失败 |
| [ubuntu-22.04 / linux-x64 · 142446061377](https://github.com/NAMEWTA/huhu/actions/runs/46590252402/job/142446061377) | failure | 类型检查、单测、打包和应用冒烟通过；`命令行冒烟（Linux）` 失败，后续打包 E2E 和安装包产物上传未运行 |
| [release · 142458385689](https://github.com/NAMEWTA/huhu/actions/runs/46590252402/job/142458385689) | skipped | 依赖的三平台打包 job 未全部成功 |

`gh release view v0.0.1 --json url,isDraft,isPrerelease,assets` 返回 `release not found`（退出 1）；最终 Release 列表仍为空。没有 Release URL 或可验收的 `.exe`、`.dmg`、`.AppImage`、`.deb`、`SHA256SUMS.txt` 发布资产；未执行 `gh release edit`。

## 阻碍与接续

完整 `gh run view 46590252402 --log-failed` 输出（278 行）：`/home/wta/projects/huhu/temp/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task01/ci-failed.log`（Git 忽略）。

- **macOS**：`plugins/automations` 的 `tsc --noEmit -p tsconfig.json` 在约 2 GiB V8 堆上限触发 `FATAL ERROR: Ineffective mark-compacts near heap limit Allocation failed - JavaScript heap out of memory`，子命令退出 134，CI 步骤退出 1。建议 Lead 在 macOS runner 上诊断该包的类型检查内存占用，再决定缩减编译输入/类型负担，或按实测 runner 余量调整类型检查的 Node 堆上限。
- **Windows**：Vitest 的 Tinypool `ProcessWorker.send` 报未处理的 `Error: Channel closed` / `ERR_IPC_CHANNEL_CLOSED`，步骤退出 1；当前日志未说明测试子进程先退出的原因。建议保留子进程退出码和内存诊断，在 Windows CI 降低测试并发作对照并定位最后活跃测试，不把 IPC 报错直接认作 OOM。
- **Linux**：`scripts/smoke-cli.sh` 中 `huhu call vault.info` 返回 `CAPABILITY_NOT_EXPOSED` / `能力未对外开放：vault.info`。冒烟脚本在新建临时 Vault 后未配置该能力，而现有 CLI 正向测试在调用前显式执行 `allowTools(e, "vault.info")`。建议 Lead 使冒烟测试通过受支持方式在临时 Vault 显式开放测试能力，保留“打包 CLI 可拉起 Engine 并成功调用”的断言，不放宽应用默认权限。
- 未跳过 CI 门禁，未删除或重打已推送的 `v0.0.1` 标签。由 Lead 决定修复与后续标签策略。CI 观察命令已退出，临时观察终端 `t24k` 已回收；无本任务后台进程或额外 worktree。

## Lead 验收

- 清单决定：确认 `task01.md` 的清理、版本同步、`main` 与 `v0.0.1` 推送及失败日志取证均完成且真实可查；因三平台 CI 阻断记为 `blocked` 并转入 `task02.md`。
- 后续安排：由同一 `pi` worker（`t24j`）按 `t24j/task02.md` 修复 4 项三平台发布阻断（`scripts/smoke-cli.sh`、`tests/e2e/packaged/packaged.spec.ts`、`packages/vault/src/operations.ts` NTFS 隧道回滚、`.github/workflows/release.yml`），重打尚未发布的 `v0.0.1` 标签并跟进三平台 CI/CD 至正式发布。
