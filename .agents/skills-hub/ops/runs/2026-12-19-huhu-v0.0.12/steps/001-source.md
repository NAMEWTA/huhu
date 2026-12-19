---
format: ops-step-v1
run_id: 2026-12-19-huhu-v0.0.12
step_id: 001-source
recorded_at: 2026-12-19T12:16:37.063Z
writer: codex
---

# 产品提交与本机复验

2026-12-19 20:02（UTC+8）推送[初次提交 8f8ac9195](https://github.com/NAMEWTA/huhu/commit/8f8ac91953cb4fed4de8748c42db8d0b7cba0ab8)。[首轮发行](https://github.com/NAMEWTA/huhu/actions/runs/50484887556)的服务器作业成功，Windows 与 macOS 桌面构建、Linux 的三个测试用例均报告宿主样式使用编辑器内部类名。发行步骤跳过，没有草稿。[常规检查](https://github.com/NAMEWTA/huhu/actions/runs/50484887280)还发现一项编辑器测试仍查找英文月份。

删除日期面板规则中的冗余父级选择器，核对实际输入值与笔记 ISO 日期相同。未修改样式检查器。串行复验通过根桌面构建、23 项样式冲突测试、40 项属性面板测试、24 项外壳测试、源码登记、1,545 个文件的字节重放、格式、lint 和文档引用检查。其他定向测试、类型检查、无头浏览器和未运行项详见[工作台验收记录](../../../../dev/archive/changes/implemented/feature_2026-12-19-workbench-actions/evidence.md)。

确认首轮明确失败、没有同名草稿或正式版、远端引用未变后，于 20:15 原子推送[修正提交 514d6d4ea](https://github.com/NAMEWTA/huhu/commit/514d6d4eafdf6f921419fd23847115dd61fafec1)。main 快进，本次新建且未发布的附注标签 v0.0.12 以原对象 `84b753434c3377c7eb8eac38d43da22bd4b2d565` 作为租约，更新至 `28a562e5dfb1c79866fdee6bfadfbf9f7c3a5566`。复查解引用与 main 相同。原提交仍在历史中，既有正式版标签未改动。工作区其他工具技能和导航变更未纳入发行。

GitHub 在 20:15:06 接受[重建](https://github.com/NAMEWTA/huhu/actions/runs/50486108794)、[标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50486108811)与[分支 CI](https://github.com/NAMEWTA/huhu/actions/runs/50486108629)，三者的产品提交相同。
