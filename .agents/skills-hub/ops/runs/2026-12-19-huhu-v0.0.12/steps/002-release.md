---
format: ops-step-v1
run_id: 2026-12-19-huhu-v0.0.12
step_id: 002-release
recorded_at: 2026-12-19T12:53:57.368Z
writer: codex
---

# 构建、制品与正式发布

[发行工作流 50486108794](https://github.com/NAMEWTA/huhu/actions/runs/50486108794) 于 2026-12-19 20:51:20（UTC+8）完成，产品提交为 [514d6d4ea](https://github.com/NAMEWTA/huhu/commit/514d6d4eafdf6f921419fd23847115dd61fafec1)。四个作业均成功。

| 作业 | 核对结果 |
| --- | --- |
| [Linux x64 桌面](https://github.com/NAMEWTA/huhu/actions/runs/50486108794/job/155778403281) | lint、全仓类型、单测及应用冒烟通过。Vitest 4,526 项通过，48 项跳过。打包后 5 项通过，1 项跳过。 |
| [Windows x64](https://github.com/NAMEWTA/huhu/actions/runs/50486108794/job/155778403306) | 构建和打包通过。打包后 5 项通过，1 项跳过。 |
| [macOS arm64](https://github.com/NAMEWTA/huhu/actions/runs/50486108794/job/155778403299) | 构建和打包通过。打包后 5 项通过，1 项跳过。 |
| [Linux amd64 服务器](https://github.com/NAMEWTA/huhu/actions/runs/50486108794/job/155778403070) | 干净服务包首登、重启测试通过，受控派遣用例因缺少专用环境跳过。 |

三端桌面均未启用隔离凭据专项验收。另行执行的[标签编辑器测试](https://github.com/NAMEWTA/huhu/actions/runs/50486108811/job/155778528005)覆盖 526 个文件，9,158 项通过，2 项跳过。常规 CI 与发行工作流独立。

## 制品核验

草稿与公开版分别核对版本、标题、说明、平台、上传状态、数量及大小。两次独立下载清单，其自身 SHA-256 一致，清单中的五个唯一文件名及每项摘要均与 GitHub 附件元数据相符。没有在用户机器安装或运行这些发行包。

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| [HUHU-0.0.12-win32-x64.exe](https://github.com/NAMEWTA/huhu/releases/download/v0.0.12/HUHU-0.0.12-win32-x64.exe) | 259338377 | `13eeb504d642aaa80e5e88f4b0d051d339ce48cd25c5dfdba555f80b9e104db5` |
| [HUHU-0.0.12-darwin-arm64.dmg](https://github.com/NAMEWTA/huhu/releases/download/v0.0.12/HUHU-0.0.12-darwin-arm64.dmg) | 313983200 | `94ec30521ca3df5d5b041a2e28b1edc822835cc3cfa4591226d3bdf07a7ffa61` |
| [HUHU-0.0.12-linux-x64.AppImage](https://github.com/NAMEWTA/huhu/releases/download/v0.0.12/HUHU-0.0.12-linux-x64.AppImage) | 315360460 | `8f0205f7129a476857cb7cadbf5a8b953e4933bb86a56e5a0561199f813aab95` |
| [HUHU-0.0.12-linux-x64.deb](https://github.com/NAMEWTA/huhu/releases/download/v0.0.12/HUHU-0.0.12-linux-x64.deb) | 240156676 | `387c9553833d6f57a3c11e312cae4ad98e20b97864456770ad2bb80e977c1996` |
| [HUHU-0.0.12-server-linux-amd64.tar.gz](https://github.com/NAMEWTA/huhu/releases/download/v0.0.12/HUHU-0.0.12-server-linux-amd64.tar.gz) | 62488060 | `22f75de7b9880fc21b8ec5171c270c939e3a82eee5431584b7ecdc6e17cd7d22` |
| [SHA256SUMS.txt](https://github.com/NAMEWTA/huhu/releases/download/v0.0.12/SHA256SUMS.txt) | 480 | `6391632211ab751dd519f2be2e3be83bd45a7a7555eef485ed67bd300acfa640` |

在草稿中替换默认提示，写明工作台变化、批注删除范围、备份和未签名状态。发布前核对 main 与解引用标签仍指向产品提交。GitHub 记录[正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.12)于 2026-12-19 20:53:12（UTC+8）发布，ID 为 489084341。复核 latest、正式版标记、发布说明和附件一致。
