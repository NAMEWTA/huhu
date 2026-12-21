# 让通知与调用记录对齐

[实施票](../tasks/02-panel.md) · [行为约定](../spec.md)

对照通知中心空态、过滤后空态与服务端调用记录。原卡片标题距左边框 21 CSS px，筛选和说明距左边框 1 px。去掉标题独有的 padding，复用卡片的 16 px 内边距和 1 px 边框。1430 × 930 时搜索框、筛选、通知提示及记录说明距两侧均为 17 px，标题左侧同为 17 px。320 px 视口不横溢，内容卡片 clientWidth 与 scrollWidth 均为 294。页面边距归 UI 包，既有独立滚动表格与编辑器保留各自边界。

工作台应用单测 22 项覆盖过滤后批量处理、隐藏记录与读回等，日志有 act 提示。Playwright 的 P7 U15、U02 与调用记录 DataTable 用例通过，包含外部调用、200 行以上的虚拟化、键盘与拖列。首轮清除条件误匹配“清除筛选内已读”，按完整名称重跑后焦点回到搜索框。未在用户真实数据中执行清空。

## 验证对象

2026-12-21，在 Windows 独立桌面与无头 Chromium 验收。对象为 043589601 上的 v0.0.19 任务树。命令、测试清单与首次失败按项目本地 `temp/skills-hub/dev/2026-12-21-workbench-navigation/` 下的日志复查。每项单测独立执行 `pnpm exec vitest run <文件>`，Playwright 仅一名 worker。对应的 .log 文件名为 ut-system、baseline-node、screens-node、e-basic-node、e-delivery-node。
