---
format: ops-step-v1
run_id: 2026-12-19-huhu-v0.0.11
step_id: 002-release
recorded_at: 2026-12-19T09:57:43.590Z
writer: codex
---

# 构建、审阅和公开发布

[发行工作流 50469287497](https://github.com/NAMEWTA/huhu/actions/runs/50469287497) 成功。产品提交为 [4cd008ba8](https://github.com/NAMEWTA/huhu/commit/4cd008ba846afe98fb79a273b45229e89c05b762)。Linux 通过全仓类型检查、完整单测、桌面及命令行冒烟。Windows x64、macOS arm64、Linux x64 通过打包后 E2E 子集，Linux amd64 Server 通过解包启动、Web 登录与公开 MCP 验证。

在草稿阶段核对标题、版本、说明、平台、文件名、大小及上传状态，下载 SHA256SUMS.txt 比对 GitHub 附件摘要。写入中文说明后公开。[正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.11) 于 2026-12-19 17:46:52（UTC+8）生效，Release ID 为 488960339。公开后重新下载清单，5 项摘要一致。Latest 为 v0.0.11，非草稿，非预发布。桌面安装包未签名。

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| HUHU-0.0.11-win32-x64.exe | 259312658 | 91d06d570e157598230bd2d55b16953efeb1873f555991031aa59090326e9326 |
| HUHU-0.0.11-darwin-arm64.dmg | 313990930 | c17593b4ad8a14ff0ba1d9c85cf25958e11d7f554c34418cbc8ef20bea72faf6 |
| HUHU-0.0.11-linux-x64.AppImage | 315347251 | 7d31cb7bfc5be70881daa3e7c32496b9baa08f552f2a6db054ece6a9714f0fde |
| HUHU-0.0.11-linux-x64.deb | 240197564 | 0efcfc4baa91b775a4d5ff2964bd1a32ffdd0326a2dd77cba86cb7950c963c44 |
| HUHU-0.0.11-server-linux-amd64.tar.gz | 62477129 | 1491cb594dbd7ba7bdba6bfef183994bffcf383adfcaa3ccdeadadef2ede5b76 |

清单 SHA-256 为 `04aa4c3e7221ac70dbfb18c205d4d3d106e12f92d52caf87150995bdf4036291`。

发布后 main 追加[窄屏插件列表高度修正](https://github.com/NAMEWTA/huhu/commit/3cfd62036bdd07477657f147ef359698f903f2ab)与[测试时序修正](https://github.com/NAMEWTA/huhu/commit/889999004dc288b0c9c22f1f062a28bfde7d18bc)，远端标签解引用保持 `4cd008ba846afe98fb79a273b45229e89c05b762`。独立的常规 CI 结果和复测边界见[开发验收](../../../../dev/archive/changes/implemented/feature_2026-12-19-explorer-launch/evidence.md)。
