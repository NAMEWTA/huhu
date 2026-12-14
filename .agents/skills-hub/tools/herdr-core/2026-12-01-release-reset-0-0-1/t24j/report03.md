# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1
- terminal_address — t24j
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report03.md
- 业务验收报告 — 无
- 执行结果 — blocked（Linux 打包后 E2E 失败，未发布）

## 成果与运行指针

在确认第 1 次尝试已经结束且无 Release 后，执行一次 `gh run rerun 46596277954 --failed --repo NAMEWTA/huhu`。[第 2 次尝试](https://github.com/NAMEWTA/huhu/actions/runs/46596277954/attempts/2) 使用原提交 `8bfd694eb388f0f05ab4ed5f7372b38aa0e87904`，于 2026-12-01 07:58:27 UTC 完成，结论 `failure`。macOS 和 Windows 沿用第 1 次尝试的执行时间、成功结果和 Actions 产物，只重新执行了 Linux 打包 job；下游 `release` job 已评估并跳过。

| Job | 结果 | 耗时 | 备注 |
| --- | --- | --- | --- |
| [ubuntu-22.04 / linux-x64 · 142476727113](https://github.com/NAMEWTA/huhu/actions/runs/46596277954/job/142476727113) | failure | 23 分 55 秒 | 单测、构建、打包、校验和生成、应用冒烟与 CLI 冒烟均通过；打包后 E2E 失败（4 通过、1 失败、1 跳过） |
| [macos-26 / darwin-arm64 · 142476729896](https://github.com/NAMEWTA/huhu/actions/runs/46596277954/job/142476729896) | success | 7 分 08 秒 | 保留原产物 `HUHU-darwin-arm64`（15462375971） |
| [windows-2022 / win32-x64 · 142476728769](https://github.com/NAMEWTA/huhu/actions/runs/46596277954/job/142476728769) | success | 8 分 40 秒 | 保留原产物 `HUHU-win32-x64`（15462306938） |
| [release · 142488015014](https://github.com/NAMEWTA/huhu/actions/runs/46596277954/job/142488015014) | skipped | 0 秒 | Linux 未达门禁，未合并产物或创建草稿 |

`gh release list --limit 50 --repo NAMEWTA/huhu` 无结果，`gh release view v0.0.1` 返回 `release not found`。没有正式 Release URL、GitHub Release 资产或合并后的 `SHA256SUMS.txt`，未执行 `gh release edit`。Linux 上传了 Actions 诊断产物 `packaged-diagnostics-8bfd694eb388f0f05ab4ed5f7372b38aa0e87904-linux-x64`（15464328410），未上传 `HUHU-linux-x64` 安装包产物。

最终 `git ls-remote --tags origin`：

```text
3dcd4bee2d3e079a5986f0626a0237d92bc98c55  refs/tags/evidence/2026-11-23-workbench-ui
993eaa44bba908e1769cc1b9ceba927c18d1b419  refs/tags/evidence/2026-11-23-workbench-ui^{}
711fe7b13e7fcb62695b0b9915894aea19f01265  refs/tags/v0.0.1
8bfd694eb388f0f05ab4ed5f7372b38aa0e87904  refs/tags/v0.0.1^{}
```

## 阻碍与接续

- 失败步骤 `打包后 E2E 子集（Linux）`：`tests/e2e/packaged/packaged.spec.ts:218` 的回环 SSH 用例，在 `:251` 调用 `ssh.hosts.configure` 时返回 `SSH_AUTH_FAILED: 本机受保护的凭据存储不可用`，尚未进入 SSH 连接或 UI 检查。本轮未复现前序 Wiki 导出的 `VERSION_CONFLICT`；前序 CLI 冒烟的能力开放问题也未复现。
- 发布 workflow 仅以 `xvfb-run` 启动 Linux 打包后 E2E，没有像现有 `.github/workflows/ci.yml` 那样安装 `gnome-keyring` 并在独立 D-Bus 会话启动、解锁 Secret Service。这与凭据存储不可用的失败一致。建议 Lead 另行授权复用开发 CI 的隔离钥匙串前置并定向复验该用例；不要改用明文凭据或跳过 E2E。
- 失败日志（`gh run view 46596277954 --repo NAMEWTA/huhu --attempt 2 --log-failed`，48 行）：`/home/wta/projects/huhu/temp/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task03/ci-failed.log`（Git 忽略）。
- 未改代码、提交或标签，未继续重跑，未启动其他 agent。`gh run watch` 已退出，临时监控终端 `t24n` 已回收；无本任务本地后台进程。

## Lead 验收

- 清单决定：确认 Run `46596277954` attempt 2 的 Linux 单测、构建、打包、应用冒烟和 CLI 冒烟均已通过，仅 `打包后 E2E 子集（Linux）` 因缺少 `gnome-keyring` + `dbus-run-session` 导致 SSH 凭据存储不可用；记为 `blocked` 并转入 `task04.md`。
- 后续安排：由同一 `pi` worker（`t24j`）按 `t24j/task04.md` 为 `.github/workflows/release.yml` 的 Linux 打包后 E2E 补齐与 `ci.yml` 一致的隔离 Secret Service 前置，提交推送 `main`、替换未发布的 `v0.0.1` 标签，跟进新一轮三平台 CI/CD 至全绿并正式发布 `HUHU v0.0.1`。
