---
format: ops-step-v1
run_id: 2026-12-21-huhu-v0.0.19
step_id: 004-release
recorded_at: 2026-12-21T03:36:44.612Z
writer: codex
---

# 公开发行与制品回查

[发行运行 50718630594](https://github.com/NAMEWTA/huhu/actions/runs/50718630594) 成功，提交 `f101e870677b3adac6892815c5e6d457b1d24b8c`，附注对象 `fe38ec111406a3b298f8f32c5498985c75525b26`。核对前一版 v0.0.18、远端 main、标签解引用及 GitHub 作业元数据。Linux 桌面全仓 lint、类型检查与单测通过。

| 目标 | 作业 | 结果 |
| --- | --- | --- |
| Windows x64 | 156505497983 | 打包后 6 项通过，1 项跳过 |
| macOS arm64 | 156505497693 | 打包后 6 项通过，1 项跳过 |
| Linux x64 | 156505498042 | 启动、CLI 冒烟通过，打包后 6 项通过，1 项跳过 |
| Linux amd64 服务器 | 156505498118 | 解包、Web 登录、公开 MCP 验证成功 |
| 草稿 | 156516009629 | 创建 490665855，包含五个制品与一份清单 |

下载并检查第二轮三个 packaged-diagnostics 的 build-info.json、packaged-journeys.json。三端均为 0.0.19 和本次修复提交，0 意外失败、0 不稳定。三次跳过均为同一项 CLI、HTTP MCP、保险箱锁定期间读取邮件与备份恢复专项。正式流程未设置 HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE=1，未把该项记成通过。首轮文件未复用。

在草稿阶段以 `gh release view` 检查版本、标题、正式版标志、上传状态、附件及大小。下载 SHA256SUMS.txt 并哈希，要求五个文件名唯一且与其余附件一一对应。逐一比对清单与 GitHub 资产的 SHA-256。经审阅更新中文发布说明，回读全文及附件，再执行 `gh release edit v0.0.19 --draft=false --latest`。于 2026-12-21 03:35:50 UTC [公开](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.19)。公开后重复上述摘要核验，最新正式版为 v0.0.19。未下载五个完整二进制到本机，未安装。

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| HUHU-0.0.19-darwin-arm64.dmg | 321671874 | `552068620640399c4f4db38283e65e336c4d1b613fd363776aa04fe65d2f5512` |
| HUHU-0.0.19-linux-x64.AppImage | 322997137 | `e060e462ff8f47e78d71115f658321e4efc8f188fdcd2104604f434debe20e0a` |
| HUHU-0.0.19-linux-x64.deb | 249738120 | `c1256708a9288b2671fe0f37a6415f1b0377601ecc9d86fd880458a686ceaa84` |
| HUHU-0.0.19-server-linux-amd64.tar.gz | 66761618 | `cd2c0bbae36d6d5b6de8626c3b186bed7e89b196f0ca62192f7b48f350500b96` |
| HUHU-0.0.19-win32-x64.exe | 268685159 | `5e18b356c5f01a8588e142dbd20b8d6f6535f6ee4f6460f9dc892c3fed17dcbe` |
| SHA256SUMS.txt | 480 | `9aefc8dfc4e70e6ea2b7bdc0f396498bc7c0cd5eff06b5cca0500031b026d34f` |

截至 2026-12-21 11:36（台北），分支和标签常规 CI 仍在执行。两条流水线的 Linux 与 macOS 单测通过，Windows 单测仍在运行，完整端到端套件尚无最终结论。独立查看[分支 CI](https://github.com/NAMEWTA/huhu/actions/runs/50716101544)和[标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50718630595)。发布后另行归档，不再移动产品标签。
