---
format: ops-step-v1
run_id: 2026-12-21-huhu-v0.0.20
step_id: 001-source
recorded_at: 2026-12-21T04:34:26.070Z
writer: codex
---

# 候选版

核对 NAMEWTA/huhu。远端 main 在 86ccdfe0e250630c01b6d31d5a8935f176ff1c43，最新正式版 v0.0.19，开始前未见 v0.0.20 标签或草稿。主检出干净，从同一提交建立独立检出 `refactor/2026-12-21-ledger-experience`。本次授权覆盖补丁发布，不安装到用户电脑。

根版本改为 0.0.20，运行 node scripts/sync-version.mjs，同步包、插件清单和 CLI；--check 通过。交互变更在 plugins/ledger，未修改交易合同、存储方案或授权。Windows 使用临时资料库和独立测试桌面，串行执行账本测试与构建。其余平台交给 CI 和发行工作流。
