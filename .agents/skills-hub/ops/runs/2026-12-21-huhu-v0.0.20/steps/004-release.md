---
format: ops-step-v1
run_id: 2026-12-21-huhu-v0.0.20
step_id: 004-release
recorded_at: 2026-12-21T05:14:52.549Z
writer: codex
---

# 发布核验

[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50730292331) 的 5 个作业全部成功。Linux 运行 pnpm lint、pnpm typecheck、pnpm test、pnpm build。单测 419 个文件通过、14 个文件跳过，4,547 项通过、48 项跳过、0 项失败。三端下载打包诊断，build-info 均为 0.0.20 与 `8ee5c2ef2503b1bae3546614ceddd3808aa3592b`。每端打包后测试 6 项通过，1 项需额外配置的凭据用例跳过，无重试通过或异常。Linux 桌面与命令行冒烟及独立服务器出包通过。

草稿标题 HUHU v0.0.20，ID 490733089。非预发布。审阅资产后补充中文发布说明并回读核对。公开时间 2026-12-21T05:13:49Z。[公开页面](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.20) 与最新正式版均指向 v0.0.20，远端 main 和标签在公开时同指产品提交。两次下载清单并计算清单 SHA-256，逐件比对 GitHub 的资产摘要。草稿和公开结果相同，仅清单列出的 5 个程序包与清单本身共 6 项。

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| `HUHU-0.0.20-darwin-arm64.dmg` | 321640577 | `ec42396be9a295dcbed5182ea4e79ba3ff5d18d01db435dad06ab63402cff8c7` |
| `HUHU-0.0.20-linux-x64.AppImage` | 323009612 | `43d790a13056af1ac16554dd3ccf338a5e43f0927d2464a53886a712c0ad7b2d` |
| `HUHU-0.0.20-linux-x64.deb` | 249740348 | `2293e5bc97d7228f73d6eba3a7e729a4a824d4fa9bdefa86a435264db05b6511` |
| `HUHU-0.0.20-server-linux-amd64.tar.gz` | 66762949 | `eb66197248f3e302e3837e34ed58a66609bfcb5f84fdb28c2ac29abb0be94d0b` |
| `HUHU-0.0.20-win32-x64.exe` | 268690682 | `f26235b62aa7e77c3f67467139026127ffa0ec672401d8f353978765454e1c0d` |
| `SHA256SUMS.txt` | 480 | `e7354976388df672274afa1b0d5badc651364cd8cc07f36a263b7517b5d4e742` |

截至 2026-12-21 13:14（台北），[主线常规 CI](https://github.com/NAMEWTA/huhu/actions/runs/50730291415) 与 [标签常规 CI](https://github.com/NAMEWTA/huhu/actions/runs/50730292406) 仍在执行。两边的第三方依赖测试和三平台类型检查已通过。常规全量端到端尚无最终结果。 未在本机安装 v0.0.20。
