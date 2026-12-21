---
format: ops-step-v1
run_id: 2026-12-21-huhu-v0.0.19
step_id: 001-source
recorded_at: 2026-12-21T01:48:31.270Z
writer: codex
---

# 核对版本和范围

2026-12-21 Windows，仓库 NAMEWTA/huhu。两次比对 origin/main 与 0435896014cab767023fe4b7bb66493c676133c8 一致，公开最新版 v0.0.18。GitHub 未列出草稿，远端查询未见 v0.0.19，主线没有必需检查或 PR 保护。一次 ls-remote TLS 连接失败，重试原读取后核实主线，未发生写入。

用户本轮授权公开发布补丁版本。以独立工作树实现，根版本升至 0.0.19。node scripts/sync-version.mjs 同步 34 处，--check 成功。需在打标签前确认 Windows 上的根构建、定向界面验收和主线集成，发行后核验三个桌面平台和 Linux 服务端的五个文件。
