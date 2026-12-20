---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.14
step_id: 002-release
recorded_at: 2026-12-20T04:05:11.983Z
writer: codex
---

# 发行验收与公开回执

[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50576260772) 在 v0.0.14 对应的 [70073c2f8](https://github.com/NAMEWTA/huhu/commit/70073c2f8a3809b5353ebc1b225495d41d3d6d1c) 通过 5 个作业。

| 环境 | 已执行的检查与结论 |
| --- | --- |
| [Linux 桌面](https://github.com/NAMEWTA/huhu/actions/runs/50576260772/job/156059221503) | lint、类型、单测、构建、打包、应用及 CLI 冒烟成功。单测 4,529 项通过、48 项跳过。打包后 E2E 6 项通过、1 项跳过 |
| [Windows x64](https://github.com/NAMEWTA/huhu/actions/runs/50576260772/job/156059221752) | 构建、打包成功。打包后 E2E 6 项通过、1 项跳过 |
| [macOS arm64](https://github.com/NAMEWTA/huhu/actions/runs/50576260772/job/156059221708) | 构建、打包成功。打包后 E2E 6 项通过、1 项跳过 |
| [Linux 服务器](https://github.com/NAMEWTA/huhu/actions/runs/50576260772/job/156059221791) | 干净包首登与重启通过 1 项。需要受控派遣环境的专项跳过 1 项 |
| [发行](https://github.com/NAMEWTA/huhu/actions/runs/50576260772/job/156066449011) | 下载并合并产物，对五份文件运行 sha256sum 校验后生成草稿 |

下载三端 packaged-diagnostics。build-info 的版本与完整提交均一致。三个 packaged-journeys 报告中的“通知从顶部中央展开，关闭回焦并读回已读状态”都通过，均无意外失败和不稳定重跑。各自跳过的独立凭据场景依赖候选包和隔离的 Linux Secret Service 环境。

核对三张 island.png。Windows 和 macOS 的中文、来源图标、未读标记与操作与参考相符。Linux 无头环境的中文显示为方框，图标、数字、交互、布局可查，不能据此验收中文字形。当前主题使用系统中文字体，发行作业未专门安装中文字库。已在发布说明中注明环境要求和 [Ubuntu 22.04 字体包](https://packages.ubuntu.com/en/jammy/fonts-noto-cjk)。未在用户设备上安装或修改系统字体。

[标签的编辑器专项](https://github.com/NAMEWTA/huhu/actions/runs/50576260674/job/156059221236) 9,159 项通过、2 项跳过。发布时[常规主线 CI](https://github.com/NAMEWTA/huhu/actions/runs/50576260143)、[常规标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50576260674) 仍运行，完整桌面旅程的最终状态以各自工作流为准。

## 清单复核

草稿和公开版分别下载 [SHA256SUMS.txt](https://github.com/NAMEWTA/huhu/releases/download/v0.0.14/SHA256SUMS.txt)，对清单本身计算 SHA-256。两次相同，并分别与 GitHub 提供的摘要一致。逐条比对清单中 5 个唯一文件名和 GitHub 的上传状态、大小与附件摘要，全部通过。制品二进制校验由发行作业执行，本机未再下载所有安装包。

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| HUHU-0.0.14-darwin-arm64.dmg | 313993630 | d9c7d6a47c3676e0e3967a0938c50598ee1e9eb2398f3f285dd83c956585fdbb |
| HUHU-0.0.14-linux-x64.AppImage | 315343257 | 5f626112c25c7ab435aca37663a3bd08459e368a196c0710c8aff429427039b4 |
| HUHU-0.0.14-linux-x64.deb | 240150632 | ad5cc1fb1e9c810087676651e752ef75c9c28b9514f31a781346be17cd6dd7cb |
| HUHU-0.0.14-server-linux-amd64.tar.gz | 62493248 | 4b1259deac8704e6f25a8a817b2c54aa68f80fce0a59631ce53a4ad0aefb6bc4 |
| HUHU-0.0.14-win32-x64.exe | 259329256 | 009c4d60bbc454827b701f2e1faabeaf6aca31e8632d3c72b71031515f29bb87 |
| SHA256SUMS.txt | 480 | f5e85d2bfae1c6d233ffa25339f68d8512eed9ab96f622a9514037f1d5834973 |

核对草稿标题、非预发布状态和附件后更新说明，补入入口、批量处理、键盘、未签名、备份和中文字体说明。2026-12-20 12:04:00（UTC+8）公开 [HUHU v0.0.14](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.14)，Release ID 489690333。回读确认 latest、非草稿、非预发布、说明、五份附件与清单均符合预期。
