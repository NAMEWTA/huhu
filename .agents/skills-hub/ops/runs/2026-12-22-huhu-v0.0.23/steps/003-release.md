---
format: ops-step-v1
run_id: 2026-12-22-huhu-v0.0.23
step_id: 003-release
recorded_at: 2026-12-22T06:10:55.378Z
writer: codex
---

[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50982710262) 已于 2026-12-22T06:07:47Z 完成，5 个作业全部通过。发行工作流的全量单测由 Linux 作业执行，Vitest 419 个文件通过、14 个跳过，共 4548 项通过、48 项跳过。Windows、macOS、Linux 各自构建，打包后测试各 6 项通过、1 项跳过。macOS 上传一度超时，自动重试后成功。Linux 服务端解包测试 1 项通过、1 项跳过。

审阅草稿 492335227 后写入中文说明，2026-12-22T06:09:16Z 公开为 [HUHU v0.0.23](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.23)。确认非草稿、非预发布，latest 指向 v0.0.23。两次下载 SHA256SUMS.txt，遇到 EOF 后重读。公开前后清单的 SHA-256 均为 `eef62ac59b20caecb5c7f9019d97c4ee9b3ae1e6a487245b148f4462812a1dbc`。清单中 5 个唯一条目与 GitHub 所报的文件名和摘要逐一一致。没有重新下载五个程序包。

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| HUHU-0.0.23-win32-x64.exe | 268699466 | `2becbee22e7fcd9593c181a8542246837399e19c792a49bf65eb69c9a8a59487` |
| HUHU-0.0.23-darwin-arm64.dmg | 321647201 | `b6aab7b4004d3f3f5a82941f2374079e096c22c0f01feec14adbced381849ec1` |
| HUHU-0.0.23-linux-x64.AppImage | 323007452 | `8cd28e0a037e0e56f54c14a9b0515d4c605b41cbffd1da53bfdc880086d6326b` |
| HUHU-0.0.23-linux-x64.deb | 249745768 | `67853cf9b891b7660fa9c4d46ae7e3e1e87ba4d594f8df54abb668d8f807db7d` |
| HUHU-0.0.23-server-linux-amd64.tar.gz | 66769518 | `7fece2cda6ca334e3179b40ab499d1986868b3141ada6c1d3aecacc18ba96c45` |
