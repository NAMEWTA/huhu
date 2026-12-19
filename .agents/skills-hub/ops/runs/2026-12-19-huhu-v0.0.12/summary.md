---
format: ops-summary-v1
run_id: 2026-12-19-huhu-v0.0.12
recorded_at: 2026-12-19T12:54:48.906Z
writer: codex
index_targets: NAMEWTA/huhu
index_result: v0.0.12 正式发布，5 个制品摘要一致
---

# HUHU v0.0.12

[正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.12)于 2026-12-19 20:53:12（UTC+8）发布，已核实为当时最新正式版。[产品提交 514d6d4ea](https://github.com/NAMEWTA/huhu/commit/514d6d4eafdf6f921419fd23847115dd61fafec1) 的[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50486108794)成功，Windows、macOS、Linux 桌面及 Linux 服务器共五份制品在草稿和正式版两次核对中均与校验清单一致。点击批注的删除按钮会移除整条讨论，正文保留。使用未签名安装包前请备份资料库。

- [源码与重建](steps/001-source.md)记录首轮失败、修正和未发布标签的更新。[制品核验](steps/002-release.md)列出各平台结果、跳过项和摘要。
- 20:54 核查时，[标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50486108811) 的 Linux 与 macOS 正在执行端到端测试，Windows 仍在跑单测。常规 CI 没有计作已通过。
- [追加提交 795ae251b](https://github.com/NAMEWTA/huhu/commit/795ae251b47da5009c29b532ed0222641b7c20fa) 只更改测试。日期关闭重开和两种批注删除路径在生产 Web 与临时引擎中通过。原始 Electron 运行结果以[后续分支 CI](https://github.com/NAMEWTA/huhu/actions/runs/50489842153)为准。测试和本次归档没有改变已发布的产品。
