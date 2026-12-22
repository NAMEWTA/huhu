# 保险箱与工作台改动已交付

[HUHU v0.0.23](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.23) 于 2026-12-22 14:09（台北）公开。[产品提交](https://github.com/NAMEWTA/huhu/commit/81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1) 对应 Git 树 `00d55d803d3b2d75d10ca13655785cd0faf0c598`。归档单独提交，发行标签不移动。

- [保险箱](evidences/01-safe.md) 覆盖页头、常驻行操作、触摸删除、账号编辑和回读、锁定和快速切回。用测试资料在 Windows 11 独立桌面比较同一状态。首轮触摸和离场观察失败的处理见分项报告。
- [共享控件](evidences/02-workbench.md) 覆盖导航、主题、复制和同类操作。参考动效、审美意见及取舍见[决策](decisions.md)。
- Windows 本机定向单测 173 项通过。去重后 22 个端到端场景通过，Linux 专用 UX16 跳过。本机未跑全量套件或安装新版本。通过全仓类型、Lint、格式、Knip、根构建、样式冲突、补丁来源与版本检查。
- [发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50982710262) 全部成功。Linux 的 Vitest 4548 项通过，48 项跳过。三平台打包后各 6 项通过、1 项跳过，服务端 1 项通过、1 项跳过。普通 CI 另行记录。[发行记录](../../../../../ops/runs/2026-12-22-huhu-v0.0.23/summary.md) 保存五个包和清单核验结果及常规 CI 查询时间。
