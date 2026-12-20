---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.17
step_id: 003-release
recorded_at: 2026-12-20T11:52:29.576Z
writer: codex
---

# 公开发行 v0.0.17

[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50617783060) 的三项桌面打包、Linux 服务器与草稿汇总全部通过。打包报告 build-info.json 指向 `98a5b3b659425bd16e7d4fc8056a6519ad9e6486`。核对打包应用的通知用例和截图。

win32-x64 通过 6 项，跳过 1 项。darwin-arm64 通过 6 项，跳过 1 项。linux-x64 通过 6 项，跳过 1 项。

[分支常规检查](https://github.com/NAMEWTA/huhu/actions/runs/50617782543)、[标签常规检查](https://github.com/NAMEWTA/huhu/actions/runs/50617782972) 与打包检查独立。记录时，main 的 Windows、macOS、Linux 已通过单测并进入端到端阶段。标签的 Windows、Linux 也进入端到端阶段。[标签 macOS 单测](https://github.com/NAMEWTA/huhu/actions/runs/50617782972/job/156188388211) 4498 项通过、83 项跳过、1 项失败。修改主机配置后启动之前的 SSH 作业，断言期待 VERSION_CONFLICT，实际获得成功回执。反查同一提交 main 的 macOS 单测已通过，Windows 本机 `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t "route edits and a second Vault"` 选中 1 项并通过。v0.0.16 到此版的 SSH 插件仅版本变化。未证明该差异已消除，常规工作流尚在运行时未能重跑该作业。三个打包平台均未启用 HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE，相关的凭据专项均跳过。

草稿和公开版均下载并核对 SHA256SUMS.txt 的摘要。清单的五个唯一文件名与 GitHub 已上传文件完全对应，每项的 SHA-256 均一致。发布后确认正式版为 latest。下列顺序为文件名、字节数、SHA-256，末行为发行标识、时间和清单摘要。

```text
HUHU-0.0.17-win32-x64.exe 268688717 sha256:c9d70a30b40edf13c93538be1ca13c375fa9a0f35eb234b10b75ec653173e065
HUHU-0.0.17-darwin-arm64.dmg 321661951 sha256:b3785387e4094815be6aa7e1c375573394327b2e88c2256ba88fb1d2c9bee3c3
HUHU-0.0.17-linux-x64.AppImage 323003037 sha256:90e92b9237899faf7d0da1e185595cf53bce7389a66daab92d785de8e539a173
HUHU-0.0.17-linux-x64.deb 249720796 sha256:db4623898a1b112f1bcd51aea8a09df8a737d87fb898fb2b7996bb4b99903fc4
HUHU-0.0.17-server-linux-amd64.tar.gz 66758809 sha256:c7f0d821a1b15c5272a2ea30fae0a11827e4407e18d4cf0271819dab9e662c2f
HUHU v0.0.17 489973264 https://github.com/NAMEWTA/huhu/releases/tag/v0.0.17 2026-12-20T11:51:34Z manifest sha256:fce82c6c06f0e8fd2436d1e17e23f8ff06d752ec4cf1c0a292dc281ee1d3becf
```
