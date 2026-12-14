# task01 回执 · HUHU v0.0.2

**状态** `done`

**任务身份** `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-release-v002-close-issues` · `t25t` · [task01.md](task01.md)

## 标签与发布

- 附注标签 `v0.0.2` 对象 `24d290353151e786c1a908721362a96e69d9b064`，解引用到 `df59a4262ebfc7c8edba386fc43aaeb1f005f4d6`。推送前本地与远端均无该标签，两处 `package.json` 版本均为 `0.0.2`，GitHub 上一正式版为 `v0.0.1`。仅推送了 `refs/tags/v0.0.2`，推送后核对本地与远端标签对象及解引用提交一致。[tag-remote.tsv](../../../../../../temp/skills-hub/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/tag-remote.tsv)
- `release.yml` 由 `v0.0.2` 标签推送触发，Run ID `46790141806`，`head_sha` 与标签解引用提交一致，最终结论 `success`。[Actions 运行](https://github.com/NAMEWTA/huhu/actions/runs/46790141806) · [release-run.json](../../../../../../temp/skills-hub/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/release-run.json) · [release-run-watch.log](../../../../../../temp/skills-hub/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/release-run-watch.log)
- Release ID `465719745` 于 `2026-12-02T02:12:50Z` 公开，API 确认 `draft=false`、`prerelease=false`，五项资产与草稿的 ID、字节数和摘要一致。[HUHU v0.0.2](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.2) · [release-draft.json](../../../../../../temp/skills-hub/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/release-draft.json) · [release-published.json](../../../../../../temp/skills-hub/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/release-published.json)

## Actions 作业

起止时间均为 UTC。

| 作业 | Job ID | 开始 | 结束 | 耗时 | 结论 |
| --- | --- | --- | --- | --- | --- |
| package (ubuntu-22.04, linux-x64) | [143150189432](https://github.com/NAMEWTA/huhu/actions/runs/46790141806/job/143150189432) | 2026-12-02T01:48:33Z | 2026-12-02T02:11:15Z | 22 分 42 秒 | `success` |
| package (macos-26, darwin-arm64) | [143150189753](https://github.com/NAMEWTA/huhu/actions/runs/46790141806/job/143150189753) | 2026-12-02T01:48:35Z | 2026-12-02T01:55:28Z | 6 分 53 秒 | `success` |
| package (windows-2022, win32-x64) | [143150189804](https://github.com/NAMEWTA/huhu/actions/runs/46790141806/job/143150189804) | 2026-12-02T01:48:34Z | 2026-12-02T01:57:16Z | 8 分 42 秒 | `success` |
| release | [143160326601](https://github.com/NAMEWTA/huhu/actions/runs/46790141806/job/143160326601) | 2026-12-02T02:11:17Z | 2026-12-02T02:12:07Z | 0 分 50 秒 | `success` |

作业与步骤证据见 [release-run-jobs.json](../../../../../../temp/skills-hub/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/release-run-jobs.json)。

## 发布资产

五项资产均为 `uploaded`。四个安装包的 GitHub Release API SHA-256 均与 [SHA256SUMS.txt](../../../../../../temp/skills-hub/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/SHA256SUMS.txt) 对应条目逐字节一致。下载的校验文件字节数和 SHA-256 也与 Release API 一致。[release-assets-verified.json](../../../../../../temp/skills-hub/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/release-assets-verified.json)

| 资产 | 字节数 | SHA-256 |
| --- | ---: | --- |
| `HUHU-0.0.2-darwin-arm64.dmg` | 324,523,154 | `f7767ab6fdc73aeba914ef36c82dcc5f96f111f36fefa49fc13192776e677ef0` |
| `HUHU-0.0.2-linux-x64.AppImage` | 329,531,135 | `f65af0081b7a473f768640a824fa31ec2ca95733127628cefb5159a8a7f7eaa1` |
| `HUHU-0.0.2-linux-x64.deb` | 250,470,328 | `390b306785619240716cd257a4978e650134d5f6a063fe068078e9f2095bcf0f` |
| `HUHU-0.0.2-win32-x64.exe` | 268,174,906 | `dee98a03dcd633d3017e14f2652f0f64cfc6f449a49511086af9b04000f71125` |
| `SHA256SUMS.txt` | 372 | `0bfdaeff6c4830a976a69dd8129ac9997f01a53a224b413b6adeec8c818367a4` |

## Issue 结单

正式 Release 核验完成后，复核开放列表恰好为 #18、#19、#20，逐项以 `completed` 关闭并发送中文结单。重新读取三条 Issue 的状态、关闭时间和评论，开放列表为 0 条。[issues-open-before.json](../../../../../../temp/skills-hub/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/issues-open-before.json) · [issues-closed.json](../../../../../../temp/skills-hub/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/issues-closed.json) · [issues-open-after.json](../../../../../../temp/skills-hub/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/issues-open-after.json)

| Issue | 状态 | 关闭原因 | 关闭时间（UTC） | 结单说明 |
| --- | --- | --- | --- | --- |
| [#18](https://github.com/NAMEWTA/huhu/issues/18) | `CLOSED` | `completed` | 2026-12-02T02:13:15Z | [评论](https://github.com/NAMEWTA/huhu/issues/18#issuecomment-7332600410) |
| [#19](https://github.com/NAMEWTA/huhu/issues/19) | `CLOSED` | `completed` | 2026-12-02T02:13:24Z | [评论](https://github.com/NAMEWTA/huhu/issues/19#issuecomment-7332603247) |
| [#20](https://github.com/NAMEWTA/huhu/issues/20) | `CLOSED` | `completed` | 2026-12-02T02:13:34Z | [评论](https://github.com/NAMEWTA/huhu/issues/20#issuecomment-7332606165) |

## 未运行验证

- 本机未运行构建、打包、单测或 E2E。三平台构建、打包和包内 E2E 子集均在 GitHub Actions 执行，Linux 作业还运行了单测和冒烟检查。
- 用户自测范围见各结单说明，包含 Windows/macOS 实机体验、发布包内知识库原生向量扩展、真实外部模型和远程 HC 历史摄取、远程 HC/OpenSSH 登录与 1/4/8 pane 性能基线，以及真实 SSH 认证和四节点网络性能对比。

## Lead 验收

- 验收结论：通过（2026-12-02）
- Lead 独立核验：
  - GitHub Release API `repos/NAMEWTA/huhu/releases/tags/v0.0.2` 确认 `draft=false`、`prerelease=false`、`published_at=2026-12-02T02:12:50Z`，全部 5 项资产（`.dmg`、`.AppImage`、`.deb`、`.exe`、`SHA256SUMS.txt`）均为 `uploaded` 且字节数与 SHA-256 摘要与回执完全一致。
  - 远端附注标签 `refs/tags/v0.0.2`（`24d29035`）解引用提交为 `df59a4262ebfc7c8edba386fc43aaeb1f005f4d6`，未触碰其他会话的本地未推送提交 `6938a945` 及活跃 Change 目录。
  - GitHub Issues `#18`、`#19`、`#20` 均已按 `completed` 关闭（开放列表为 0 条）。
- 已将 `manifest.tsv` 标记为 `done`，补记部署记录 `.agents/dev/deploy/github/releases/2026-12-02-0.0.2.md`，并回收临时 worker `t25t`。
