---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.18
step_id: 003-release
recorded_at: 2026-12-20T14:20:44.839Z
writer: codex
---

# HUHU v0.0.18 正式发布

产品提交 `c50f8c5409ecf1aa09fab060e28e7b8982d9da51`。[第二轮发行](https://github.com/NAMEWTA/huhu/actions/runs/50630239116/attempts/2)在 2026-12-20 14:17:47 UTC 成功。重跑的 Linux 桌面作业单测 4541 项通过、48 项跳过，没有失败。Windows x64、macOS arm64、Linux x64 的 build-info 均记录同一产品提交和 0.0.18。核对三份打包报告及通知截图，各平台均通过 6 项、跳过 1 项。未开启需要单独环境的 HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE。Linux 服务器解包、Web 登录和公开 MCP 验证通过。

## 正式版与制品

核对草稿标题、版本、预发布标记、上传状态和文件大小，更新中文发行说明并回读。公开前后分别下载 SHA256SUMS.txt 并计算文件摘要，两个清单完全一致。五个唯一文件名与 GitHub 资产逐项匹配，按 GitHub 提供的 SHA-256 核验全部五项。

2026-12-20 14:19:24 UTC [正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.18)已公开，API 最新版本为 v0.0.18。远端标签解析到本次产品提交。下面列出文件、字节数及摘要，末行标识发行记录和清单。

```text
HUHU-0.0.18-win32-x64.exe 268691219 sha256:80d26826e49c2747b0babaa34c554b8720444069852b655a8e48d9ebb3c86d67
HUHU-0.0.18-darwin-arm64.dmg 321676353 sha256:af1185cbaaf3681641cc5c62931c67d0c9e8228f6424803d229c9021ee08599f
HUHU-0.0.18-linux-x64.AppImage 322997202 sha256:bdfff04d8b96d3971d0e2e911cd847794e635e43b6700bd09cc80dbb5d4c6285
HUHU-0.0.18-linux-x64.deb 249734212 sha256:f5bc189324a6cddafee8d6f83a53bc5646fd8d1abe7acf79cf269677c584342e
HUHU-0.0.18-server-linux-amd64.tar.gz 66760546 sha256:a522c76f06b3bac5a2bd6c4915fcc33e258d8c44d6f7c90858674f957127ff14
HUHU v0.0.18 490087317 https://github.com/NAMEWTA/huhu/releases/tag/v0.0.18 2026-12-20T14:19:24Z manifest sha256:cc5917d6742d494b218a18dac30aeb62fb58350c44a495374c1228c655c4b921
```

## 常规检查

2026-12-20 14:20 UTC，[标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50630239136)三个平台的单测均通过，正在跑 E2E。[main CI](https://github.com/NAMEWTA/huhu/actions/runs/50630239066)的 Linux E2E 仍在运行，两项独立失败如下。

- [macOS 作业](https://github.com/NAMEWTA/huhu/actions/runs/50630239066/job/156227266653)的 SSH 路由变更用例第 3026 行期望 VERSION_CONFLICT，实际返回成功。与 v0.0.17 相同，SSH 本次只有版本变更。相同 SHA 的标签 macOS 单测通过。本机 Windows 的 `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t "route edits and a second Vault"` 选中 1 项通过、其余 64 项未选。GitHub 未接受该作业单独重跑，差异仍需排查。
- [Windows 作业](https://github.com/NAMEWTA/huhu/actions/runs/50630239066/job/156227266805)记录 4445 项通过、141 项跳过，Vitest worker 的 onTaskUpdate 超时导致退出码 1。未确认超时原因。

未在本机安装此版，未调整任何已推送标签。
