---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.15
step_id: 002-release
recorded_at: 2026-12-20T06:19:13.257Z
writer: codex
---

# 发行和附件校验

2026-12-20，UTC+8。产品为 [684866484](https://github.com/NAMEWTA/huhu/commit/684866484f76bf57d25dbb8f91e831fe60d15232)。标签 v0.0.15 的[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50587061700)五项作业全部成功。

| 作业 | 实测 |
| --- | --- |
| [Linux 桌面](https://github.com/NAMEWTA/huhu/actions/runs/50587061700/job/156092568057) | lint、类型检查及打包成功。单测 4,530 通过，48 跳过。打包应用 6 通过，1 跳过 |
| [Windows 桌面](https://github.com/NAMEWTA/huhu/actions/runs/50587061700/job/156092568389) | 打包应用 6 通过，1 跳过 |
| [Mac 桌面](https://github.com/NAMEWTA/huhu/actions/runs/50587061700/job/156092568298) | 打包应用 6 通过，1 跳过 |
| [Linux 服务端](https://github.com/NAMEWTA/huhu/actions/runs/50587061700/job/156092568319) | 1 通过，1 跳过 |
| [汇总](https://github.com/NAMEWTA/huhu/actions/runs/50587061700/job/156101822955) | 附件与汇总清单生成，SHA-256 复核通过 |

逐端提取构建信息、实测报告与 island.png。三平台均为产品提交，均通过通知用例。亮色真实截图的标题、未读标记、正文与时间清晰，Linux 的中文缺字问题在该示例中已经消失。桌面跳过项为 CLI 与 HTTP MCP 授权、Safe 锁定及恢复备份场景。

## 与发行分开的常规检查

[标签常规检查](https://github.com/NAMEWTA/huhu/actions/runs/50587061685/job/156092567950) 在固定来源目录的 PATCHES.md 报一行文字差异。原 main 的常规检查被新提交取代。文档修正 [08589e695](https://github.com/NAMEWTA/huhu/commit/08589e6958d22f3d0e0d92ee8c93eaf16c4652ca) 仅涉及三份 Markdown。来源校验通过后，[修正后的主线检查](https://github.com/NAMEWTA/huhu/actions/runs/50589688894/job/156100770452) 通过 9,159 项，2 项跳过。其余跨平台常规检查在发布时仍在运行。保留原标签与首个失败，制品对应的运行代码没有变化。

## 五份文件

草稿和公开版 ID 均为 489759182。人工复核标题、平台、大小、说明和正式版状态。两次分别下载 SHA256SUMS.txt，对照清单自身与附件的 GitHub SHA-256。清单只有这五项，全部文件名唯一、逐项一致。

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| HUHU-0.0.15-win32-x64.exe | 268626067 | `bdbe29807c93a27ac84043981748edcf946c0de95318ee1c6830acaf4bb0e47c` |
| HUHU-0.0.15-darwin-arm64.dmg | 321744228 | `d8d018d57f200b0d546709677b0455a5c7103ba1774f4f0f31943571bac4f821` |
| HUHU-0.0.15-linux-x64.AppImage | 323019761 | `e8ff9151b6537d4902a8916b3c963cf032509ba3ff22e9cc3ad381cc5d8fff8a` |
| HUHU-0.0.15-linux-x64.deb | 249767728 | `06ee4ee55b8cbd51a9b21478affa80a054b103165a271efb87eb405583f52041` |
| HUHU-0.0.15-server-linux-amd64.tar.gz | 66758883 | `ea7234ac04dc634b0f2942daf498ad2541fbd0299d81f09e1be53e3bb4f69b38` |

清单摘要 `3554e7ab36b627e435a4e9cae7e2dcaebab53bf044edb86740904f7d823a82bf`。14:16:26 发布 [HUHU v0.0.15](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.15)，回读为最新正式发行。Windows 安装包单独下载并在本机计算，摘要与上表一致，文件版本 0.0.15，未签名。
