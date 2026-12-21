---
format: ops-step-v1
run_id: 2026-12-21-huhu-v0.0.21
step_id: 003-release
recorded_at: 2026-12-21T07:14:04.442Z
writer: codex
---

## 发行与回读

[HUHU v0.0.21](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.21)（编号 490821652）于 2026-12-21T07:10:44Z 公开。已用 `gh release view` 和 `releases/latest` 复查，均为 v0.0.21、非草稿、非预发布。附注标签与发行工作流都解析到 `f80e5b5ae6a1121327d0ee46e91433ffa3b28c94`。

- [release #50743315421](https://github.com/NAMEWTA/huhu/actions/runs/50743315421) 的服务端、Windows x64、macOS arm64、Linux x64 和创建草稿共五个作业全部成功。Linux 的 420 个测试文件通过、14 个跳过，4,547 项通过、48 项跳过。三份桌面诊断均为本次产品提交，每个平台 6 项通过、1 项因隔离凭据环境未启用跳过，0 项意外失败。服务端解包与登录等验证通过。
- 草稿与正式版各下载一份校验清单。发布后 GitHub 一次 latest 查询遇到 EOF，另从公开地址独立下载清单并复查 GitHub API。三份清单摘要一致，逐个与 GitHub 记录的 5 份制品名、大小及 SHA-256 核对，均相符。未在用户机安装 0.0.21。

| 附件 | 字节 | SHA-256 |
| --- | ---: | --- |
| `HUHU-0.0.21-darwin-arm64.dmg` | 321647066 | `e8f497b3baff6b2424f8a2bece5a2bfc4bc9ab880aeb216e80b80f4148fa2bbb` |
| `HUHU-0.0.21-linux-x64.AppImage` | 323006261 | `a65988ef44f35302fcd64376245df0a8bbc774c67b00331eec4bcc27fb137854` |
| `HUHU-0.0.21-linux-x64.deb` | 249725356 | `8c78c22fc916f6bddf822614b55127300223c87ad4075b1eed0daebc69240ccb` |
| `HUHU-0.0.21-server-linux-amd64.tar.gz` | 66764855 | `f972662cf75517bf81aa6b736ec9dbd052da6f94545f5635188aca1d5a465ba7` |
| `HUHU-0.0.21-win32-x64.exe` | 268703334 | `1cd4e7a818f48899704779c1d1f566bffb4d4f2238b5a65d3097e2492285b97b` |
| `SHA256SUMS.txt` | 480 | `1d1df09578d3b8df9d60d9dac25f0ca4932694efe7224e49a5b641b450ea0c70` |

## 常规 CI

截至 2026-12-21 15:11（台北），[主线](https://github.com/NAMEWTA/huhu/actions/runs/50743315272) 和 [标签](https://github.com/NAMEWTA/huhu/actions/runs/50743315302) 均在运行。[主线 macOS 作业](https://github.com/NAMEWTA/huhu/actions/runs/50743315272/job/156583469354) 的 SSH 路由版本冲突测试失败，见 `plugins/ssh/test/public-resources.engine.test.ts:3026`。在测试主机配置变更后期待 VERSION_CONFLICT，实收成功。其余 4,507 项通过，83 项跳过。

本次 SSH 变动限于三个文件选择入口、样式与版本元数据，未改 SSH 引擎与该用例。同一提交的 [macOS 标签作业](https://github.com/NAMEWTA/huhu/actions/runs/50743315302/job/156583326879) 单测通过。Windows 以 `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t "route edits and a second Vault"` 定向复验通过，另 64 项未选。GitHub 因主线工作流仍在执行拒绝单独重跑。保留首次失败，不据此宣称全部 CI 通过。
