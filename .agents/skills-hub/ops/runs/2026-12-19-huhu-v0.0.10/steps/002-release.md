---
format: ops-step-v1
run_id: 2026-12-19-huhu-v0.0.10
step_id: 002-release
recorded_at: 2026-12-19T07:01:32.424Z
writer: codex
---

# 构建、审阅和公开发布

[发行工作流 50455390604](https://github.com/NAMEWTA/huhu/actions/runs/50455390604) 成功。Windows x64、macOS arm64 和 Linux x64 通过打包后 E2E 子集。Linux 还通过全仓类型检查、完整单测、桌面和命令行冒烟。Linux amd64 Server 通过解包后的无桌面启动、Web 登录和公开 MCP 验证。

草稿标题和标签匹配。下载 SHA256SUMS.txt 后逐项比对 GitHub 附件名称、上传状态、大小和 SHA-256。写入功能说明并通过 gh release edit 公开，2026-12-19 15:00:52（UTC+8）生效。再次下载清单并核对附件，结果一致。Latest 指向 v0.0.10，非草稿，非预发布。发布时远端 main 与标签解引用均为 c475f502d9636d949d9afe06243e7a5541142c28。

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| HUHU-0.0.10-darwin-arm64.dmg | 313979829 | 6b797b38a67059dfddd46727c361712f934f759efcb4bdb579971c2b1519f532 |
| HUHU-0.0.10-linux-x64.AppImage | 315377356 | 9704e18ef09ed303cb906847bc204aeeefefd8c0d4f9716e14321cb95cea6af9 |
| HUHU-0.0.10-linux-x64.deb | 240173816 | 5ca5d74490937231a7b6396f84e0ee663109617089d7470f03880caa8f185256 |
| HUHU-0.0.10-server-linux-amd64.tar.gz | 62481904 | 28255e3f0bb0a63d3d5e92b7d48c51d60cccaa627a95e9e3583edf7955f5e182 |
| HUHU-0.0.10-win32-x64.exe | 259311552 | efd238bbc272f2747754f74e1346125daf0f192452d166960852126c0aa42b73 |
| SHA256SUMS.txt | 480 | c25fe063b8771590442f32b8ba44d4bbb3c3d9a009ead34660c97e3b72d0d5ce |
