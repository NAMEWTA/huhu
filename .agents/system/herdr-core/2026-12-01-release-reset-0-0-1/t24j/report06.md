# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1
- terminal_address — t24j
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report06.md
- 业务验收报告 — 无
- 执行结果 — done（worker 交回不代表 Lead 验收）

## 成果与运行指针

- 采用 Lead 已记录的本机打包 E2E 验收：`5 passed / 1 skipped / 0 failed`（20.8 秒，SSH 回环用例 2.7 秒）；本 worker 未重跑本机测试、构建或打包。
- 修复提交 [`a0ffef81b9f6901e734d7bb8070e0fa46cefee20`](https://github.com/NAMEWTA/huhu/commit/a0ffef81b9f6901e734d7bb8070e0fa46cefee20) 已推送并核对 `origin/main`。只提交 `tests/e2e/packaged/packaged.spec.ts:269` 新增的 `await terminal.scrollIntoViewIfNeeded();`。未提交协作文件。
- 确认前序 Run `46603766448` 已结束、Release 列表为空后，按授权和旧标签对象的 lease 替换未发布的 `v0.0.1`。新附注标签对象 `3ceaa85c4b74034c8f004ea5f8a993687ec739c4`，本地和远端均指向上述修复提交。

### 发布 CI

[`release.yml` run 46611208000](https://github.com/NAMEWTA/huhu/actions/runs/46611208000) 由 `v0.0.1` 标签推送触发，源提交匹配；attempt 1 于 2026-12-01 09:12:30 UTC 完成，结论 `success`。

| Job | 结论 | 耗时 | 验证 |
| --- | --- | --- | --- |
| [macos-26 / darwin-arm64 · 142516627184](https://github.com/NAMEWTA/huhu/actions/runs/46611208000/job/142516627184) | success | 5 分 20 秒 | 打包后 E2E 5 通过、1 跳过 |
| [windows-2022 / win32-x64 · 142516627260](https://github.com/NAMEWTA/huhu/actions/runs/46611208000/job/142516627260) | success | 8 分 23 秒 | 打包后 E2E 5 通过、1 跳过 |
| [ubuntu-22.04 / linux-x64 · 142516626633](https://github.com/NAMEWTA/huhu/actions/runs/46611208000/job/142516626633) | success | 17 分 42 秒 | 单测及应用和 CLI 冒烟通过；打包后 E2E 5 通过、1 跳过，SSH 回环用例 2.3 秒通过 |
| [release · 142526390576](https://github.com/NAMEWTA/huhu/actions/runs/46611208000/job/142526390576) | success | 40 秒 | 合并产物，`sha256sum -c SHA256SUMS.txt` 四项均 `OK`，创建草稿 |

### 正式 Release 与资产

[HUHU v0.0.1](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.1)（Release ID `464516511`）已正式发布：`isDraft: false`、`isPrerelease: false`、`publishedAt: 2026-12-01T09:13:47Z`。草稿阶段通过 `gh release view` 和 GitHub REST API 核对 5 项资产均为 `uploaded`、大小非零；下载 `SHA256SUMS.txt` 后，其四条安装包摘要逐项匹配 REST `digest`，清单文件本身的下载字节数及 SHA-256 也匹配 REST。执行 `gh release edit v0.0.1 --draft=false` 后，复核五项资产的 ID、名称、大小、状态与摘要均未改变。

| 资产 | 字节数 | SHA-256 |
| --- | ---: | --- |
| `HUHU-0.0.1-win32-x64.exe` | 268169726 | `444c2ef685ca428f63f89cac215b233c350eabca5f78b296dc4128919c02243d` |
| `HUHU-0.0.1-darwin-arm64.dmg` | 324490822 | `80b033ed968118f23dfeb334e270d9ce0418dd1ab22aa7005263fbe57caa2e06` |
| `HUHU-0.0.1-linux-x64.AppImage` | 329407971 | `6ac5f0fb2cf4cda64a6f6b60425ebd29715f271778f184babd97c9394cc85b2c` |
| `HUHU-0.0.1-linux-x64.deb` | 250411524 | `9b36cf6afbcedf81d1393cf8738f17c327068411e564ca4708c05ad5c659403b` |
| `SHA256SUMS.txt` | 372 | `175b365501feb758938f0f216e7faf1f773b34641bde210cc989420a954eafda` |

`SHA256SUMS.txt` 原文：

```text
80b033ed968118f23dfeb334e270d9ce0418dd1ab22aa7005263fbe57caa2e06  HUHU-0.0.1-darwin-arm64.dmg
6ac5f0fb2cf4cda64a6f6b60425ebd29715f271778f184babd97c9394cc85b2c  HUHU-0.0.1-linux-x64.AppImage
9b36cf6afbcedf81d1393cf8738f17c327068411e564ca4708c05ad5c659403b  HUHU-0.0.1-linux-x64.deb
444c2ef685ca428f63f89cac215b233c350eabca5f78b296dc4128919c02243d  HUHU-0.0.1-win32-x64.exe
```

`gh release list --limit 50 --repo NAMEWTA/huhu` 最终仅一条：`HUHU v0.0.1  Latest  v0.0.1  2026-12-01T09:13:47Z`。最终 `git ls-remote --tags origin`：

```text
3dcd4bee2d3e079a5986f0626a0237d92bc98c55  refs/tags/evidence/2026-11-23-workbench-ui
993eaa44bba908e1769cc1b9ceba927c18d1b419  refs/tags/evidence/2026-11-23-workbench-ui^{}
3ceaa85c4b74034c8f004ea5f8a993687ec739c4  refs/tags/v0.0.1
a0ffef81b9f6901e734d7bb8070e0fa46cefee20  refs/tags/v0.0.1^{}
```

证据标签保持不变。发布监控 `t24q` 已正常退出并回收，没有本任务后台进程、额外 worktree 或子 Agent。

## 阻碍与接续

无。

## Lead 验收

- 清单决定：Lead 已独立复核 `gh release list`、`gh release view v0.0.1`、远端标签及 Run `46611208000` 全部 4 个 job 状态，确认历史 8 个 Release 及旧 `v*` 标签已清空、`HUHU v0.0.1` 已正式发布且三平台全部 4 个安装包与 `SHA256SUMS.txt` 完整已上传，验收通过，清单状态置为 `done`。
- 后续安排：按 `system-herdr-core` 回收临时 `pi` worker `t24j`（保留协调记录与 task/report，不触碰 `t23z`）。
