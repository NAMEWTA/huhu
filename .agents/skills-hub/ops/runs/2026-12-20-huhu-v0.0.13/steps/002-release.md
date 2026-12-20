---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.13
step_id: 002-release
recorded_at: 2026-12-20T02:40:09.191Z
writer: codex
---

# 发行验收

[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50568716698) 完成全部五个作业。制品来自 [21934805b](https://github.com/NAMEWTA/huhu/commit/21934805b0411232c7dfc8af3c7119c88ed8469f)。

- [Linux 桌面](https://github.com/NAMEWTA/huhu/actions/runs/50568716698/job/156035395480) 通过 lint、全仓类型检查、构建、应用及命令行冒烟。单测 4,526 项通过，48 项跳过。
- [Windows](https://github.com/NAMEWTA/huhu/actions/runs/50568716698/job/156035395442)、[macOS](https://github.com/NAMEWTA/huhu/actions/runs/50568716698/job/156035395268) 与 Linux 桌面打包后各通过 5 项，跳过 1 项。
- [Linux 服务器](https://github.com/NAMEWTA/huhu/actions/runs/50568716698/job/156035395524) 通过干净包首次登录与重启测试。受控派遣需专用环境，跳过 1 项。
- [标签对应的编辑器专项](https://github.com/NAMEWTA/huhu/actions/runs/50568716729/job/156035395368) 通过 9,159 项，跳过 2 项。常规全量 CI 独立运行，发布时仍在进行。

## 附件

草稿和公开版均独立下载清单并计算其 SHA-256。五项文件名唯一，平台、上传状态、大小及清单摘要与 GitHub 附件元数据一致。

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| HUHU-0.0.13-darwin-arm64.dmg | 313979990 | 3df2eab4a6911d1fef38ce548b0e5a6c726535b267d56febd722f6576adce64b |
| HUHU-0.0.13-linux-x64.AppImage | 315355721 | f1cfac66fc92388e9b4d119acc52da6e47e4add1e2b5af23da11158f2698b574 |
| HUHU-0.0.13-linux-x64.deb | 240148512 | 969a6ac57896fdc74d688ac31283d8dbec9979976ad06cbdb37dd8b505d6dfcc |
| HUHU-0.0.13-server-linux-amd64.tar.gz | 62493333 | a2130851a8f7d32280596bca0b3189bd94260d44caee0946e606054c8b94ae96 |
| HUHU-0.0.13-win32-x64.exe | 259336324 | 9a82ee6d0eb7e7e13889644cfc2cb86ca6807fee83e034c6721dd4d2c9febe50 |
| SHA256SUMS.txt | 480 | 40fed7c56823530ce52b093d45a3264a0169760e715bac2cc0a77c255db17ed9 |

审核并更新了文件定位改进、备份和未签名提示。GitHub 于 2026-12-20 10:38:59（UTC+8）发布[正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.13)，ID 489645287。回读确认 latest、非预发布、说明及附件。未在用户设备上安装。
