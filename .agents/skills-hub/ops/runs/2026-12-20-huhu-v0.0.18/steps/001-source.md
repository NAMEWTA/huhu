---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.18
step_id: 001-source
recorded_at: 2026-12-20T13:17:39.327Z
writer: codex
---

# 发布准备

2026-12-20，Windows 主检出。GitHub 最新正式版为 v0.0.17，没有发行草稿。远端 main 与本地基线均为 c3c96f249，目标标签 v0.0.18 空闲。用户已授权提交当前改动、推送和发布。项目技能文件先与上游包比对并提交为 de4b29241。

根版本升至 0.0.18，`node scripts/sync-version.mjs` 同步 34 处，`--check` 一致。串行运行 `pnpm build`、`pnpm knip`、`pnpm format:check` 通过，两个桌面样式文件冲突检查均为零。详见[主题切换验收](../../../../dev/archive/changes/implemented/feature_2026-12-20-theme-icon/evidences/01-toggle.md)和[剧本反馈归档](../../../../dev/archive/changes/implemented/process_2026-12-20-playbook-upstream-feedback/evidence.md)。跨平台打包和完整套件由 GitHub Actions 分别执行。
