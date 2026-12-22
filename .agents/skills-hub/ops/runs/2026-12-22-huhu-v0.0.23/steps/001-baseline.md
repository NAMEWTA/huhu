---
format: ops-step-v1
run_id: 2026-12-22-huhu-v0.0.23
step_id: 001-baseline
recorded_at: 2026-12-22T05:19:15.656Z
writer: codex
---

2026-12-22 核对初始检出与远端 main 均为 30104cec0b6b4cbebab9f75a2ea8c8e550f1640a。原工作区干净，仅一个检出。最新正式版 v0.0.22，近期发行无草稿，v0.0.23 标签不存在。根版本调整后 `node scripts/sync-version.mjs` 同步 34 处，`--check` 一致。Windows 本机负责针对性联验、静态检查和桌面根构建。各平台整套单测和安装包交给 release，常规 CI 另查。
