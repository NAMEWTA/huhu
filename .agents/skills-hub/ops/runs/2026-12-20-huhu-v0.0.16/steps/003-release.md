---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.16
step_id: 003-release
recorded_at: 2026-12-20T09:18:30.267Z
writer: codex
---

# 公开发行 v0.0.16

[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50603100586) 的三项桌面打包、Linux 服务器与草稿汇总全部通过。打包报告 build-info.json 指向 `8fa1646f16182b58caa01ad64b00c8e8978250d2`。核对打包应用的通知用例和截图。

win32-x64 通过 6 项，跳过 1 项。darwin-arm64 通过 6 项，跳过 1 项。linux-x64 通过 6 项，跳过 1 项。

常规 CI 与发行独立。main [Linux 首轮](https://github.com/NAMEWTA/huhu/actions/runs/50603100213/job/156142358703) 通过 4540，跳过 40，1 项失败。SSH 的 monitor.engine.test.ts 第 199 行等待原连接上的 sudo 命令超时，未改动这段引擎代码。同提交发行与标签的 Linux 单测通过。记录时其他平台仍在执行，GitHub 拒绝在整次常规工作流结束前单独重跑。

草稿和公开版均下载并核对 SHA256SUMS.txt 的摘要。清单的五个唯一文件名与 GitHub 已上传文件完全对应，每项的 SHA-256 均一致。发布后确认正式版为 latest。下列顺序为文件名、字节数、SHA-256，末行为发行标识、时间和清单摘要。

```text
HUHU-0.0.16-win32-x64.exe 268698656 sha256:b21280753c4ce9f6812a912c999cc7a63f8ec5432d72d0460a708f441b4c296c
HUHU-0.0.16-darwin-arm64.dmg 321689626 sha256:be0ee523e2f0c8391222a92edc8ff56fd0968ade49953329431c365bb8ede07b
HUHU-0.0.16-linux-x64.AppImage 322986822 sha256:36f0e37ecfabaaf9edb8a2e024033bc1b21797b2e50e4cdd45c93b510ed3189c
HUHU-0.0.16-linux-x64.deb 249720384 sha256:fcc1bf2ff35c8a6799c70c3e7e1359a69b33b8b8369b9faf6e7bce709b70426b
HUHU-0.0.16-server-linux-amd64.tar.gz 66758271 sha256:9d443bfaa0cdae5cb4e39b524a40b7e3e5dbf3c3a3e96b2e66ec28aae7b617c4
HUHU v0.0.16 489866638 https://github.com/NAMEWTA/huhu/releases/tag/v0.0.16 2026-12-20T09:17:59Z manifest sha256:aadc5761d5e51a280a6e044bc00b41a1e997f2a7ee7779f2e72f720e53b9e15a
```
