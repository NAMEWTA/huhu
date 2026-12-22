---
format: ops-step-v1
run_id: 2026-12-22-huhu-v0.0.22
step_id: 004-release
recorded_at: 2026-12-22T04:16:52.753Z
writer: codex
---

## 工作流与公开版

[发行 #50965624673](https://github.com/NAMEWTA/huhu/actions/runs/50965624673) 成功。Linux 桌面单测 419 个文件通过、14 个跳过，4,548 项通过、48 项跳过。日志明确包含主线首次失败的常驻引擎改期用例及其成功结果。Linux 构建版本为 `0.0.22 fa4d6ed`。Windows x64、macOS arm64 与 Linux x64 打包后 E2E 各 6 项通过、1 项跳过。Linux amd64 服务包解包后首登与重启通过，依赖受控派遣的用例跳过。三平台打包、服务器与草稿共五个作业均成功。

草稿标题 HUHU v0.0.22，编号 492241743，非预发布。桌面包未签名。审阅说明、类型与大小，补充这次知识库修改及下载核验提示后，使用 `gh release edit` 于 2026-12-22T04:14:54Z 发布。对 [公开版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.22) 和 `releases/latest` 回读确认编号、版本、6 份附件、非草稿、非预发布。远端主线与解引用标签此时均为产品提交。

发布前后分别下载 [SHA256SUMS.txt](https://github.com/NAMEWTA/huhu/releases/download/v0.0.22/SHA256SUMS.txt)，文件均为 480 字节，摘要均为 `40a87e784e5b7e341a260742ae77f3964c47cd584fab4830151fbeb6f6c0f05a`。五个唯一文件名逐项对应 GitHub 已上传制品的 SHA-256 和大小。

| 附件 | 字节 | SHA-256 |
| --- | ---: | --- |
| HUHU-0.0.22-darwin-arm64.dmg | 321651154 | `7c6f1571eb7cd8aa9cec1c7d0967c1e249cdc68da870e3acb67e4b2393df5871` |
| HUHU-0.0.22-linux-x64.AppImage | 323003130 | `0c46203894a69bd2b51c90834582e23bb4cb08d17fcabf0d161bd3eb7ee4a4a7` |
| HUHU-0.0.22-linux-x64.deb | 249723004 | `a7ca1c60b67f7973068bb808eca99353454b02153ae054885a555c497d15a745` |
| HUHU-0.0.22-server-linux-amd64.tar.gz | 66768422 | `25a51ceee6a283ac1640faa90253bf2573af4b2334f630934f6d942c25f470c3` |
| HUHU-0.0.22-win32-x64.exe | 268704290 | `6a2782da6f0fd57572680e2d98365021c0b716b51df73270edf234266ec9f18f` |

截至 12:16（台北），常规 [main](https://github.com/NAMEWTA/huhu/actions/runs/50965623861) 和 [标签](https://github.com/NAMEWTA/huhu/actions/runs/50965624765) 都在运行。上游测试作业均成功。主线 Linux 失败见上一步。标签 Linux 和 macOS 已通过单测并开始 E2E，主线 macOS 和两份 Windows 正在运行单测。本次未升级本机应用，磁盘程序仍为 v0.0.21。
