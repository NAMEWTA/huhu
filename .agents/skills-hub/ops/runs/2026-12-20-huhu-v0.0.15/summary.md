---
format: ops-summary-v1
run_id: 2026-12-20-huhu-v0.0.15
recorded_at: 2026-12-20T06:22:09.587Z
writer: codex
index_targets: NAMEWTA/huhu v0.0.15
index_result: 已公开发布并核验五份制品，本机更新等待管理员授权
---

# HUHU v0.0.15 发布结果

[正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.15) 于 2026-12-20 14:16:26（UTC+8）发布并核实为最新正式版。产品为 [684866484](https://github.com/NAMEWTA/huhu/commit/684866484f76bf57d25dbb8f91e831fe60d15232)，五份制品的名称、平台与 SHA-256 在发布前后均与清单相符。通知灵动岛跟随工作台主题，工作台、编辑器与插件界面统一使用 Noto Sans SC。

[代码与验证](steps/001-source.md) · [发行核验与摘要](steps/002-release.md) · [本机准备](steps/003-local-prepare.md) · [设计及验收](../../../dev/changes/2026-12-20-island-theme-typography/brief.md)

三平台均实测了打包应用的通知交互，均核对了中文显示。标签的常规检查发现上游文档改变，单独在 main 的 08589e695 恢复该行，无程序改动。修正后的来源校验及上游测试通过，发行工作流五项全部成功。

本机的 v0.0.14 已正常退出。新版安装程序已下载并复核，原安装包和随包演示库已备份。Windows 的管理员授权窗口返回操作取消，版本仍为 v0.0.14。更新步骤未完成。
