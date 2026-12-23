# t1hk · task05 暂停交回

**按用户额度暂停指令结束调查，整合树和暂存区已交还 Lead。** 未写入产品或测试，无本轮提交、合并、推送或在途进程。Windows 11 Pro，`D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration`，`feat/workbench-delivery-integration`，接手和交回 HEAD 均为 `48f850cd4f3fc6a310887d6c7e26dd1f1d72d4e6`（task04 已交付）。交回时 `git status --short --branch` 仅有 Lead 的 6 份未暂存 .agents 资料，`git diff --cached --name-only` 为空。

## 目前发现

- **工作区图行左缘遮挡已由 Lead 实测。** 主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/w1-graph-r2` 4 过 1 败。核阅 `w1-graph-hit-diag4/out.log`，324px 下按钮从 x=1116 起、宽 314，分隔条从 x=1112 起、宽 9。x=1118 上中下三点均命中分隔条。与 `plugins/homecli/src/ui/workbench-tools.css` 第 658、1316 行的双列布局、绝对定位及负边距吻合。共享分隔条伪元素及粗指针命中范围还需实测。未改变九点、共享行或手柄。
- **首次打开回退有候选原因，尚未证实。** `w1-graph-hit-diag` 和 `diag2` 在 5 秒内未见详情，`diag3` 曾显示“正在读取提交”，之后图谱消失。按 `HomecliModule.tsx` 第 772–817 行，`directoryKey` 包含 `hosts.data?.core?.id`。若打开后才收到 Core ID，即使本机目录相同，`graphKey` 也会变化，随后布局效果清除 `graphScope`。连接状态来自另一查询，单凭“未连接”变为“已连接”无法判定 Core ID 的到达顺序。`toolKey` 也包含窗格、会话、世代及 checkout，实际触发项仍待区分。二次点击只用于上轮诊断。

## 未做项

已核身份、topic、manifest、根指令、指定技能、Modern Web Guidance 检索取文、report03、t1hd/report11 及 A03、A20、B01 原边界。尚未编写反例、运行 Vitest、修改布局或图谱逻辑、补 Playwright。无本轮首败或复验日志，未启动 E2E、截图、构建及全仓验证。

两项缺陷均未关闭。后续若恢复，需先用 `plugins/homecli/test/workbench-motion.test.tsx` 分别控制 Core 信息、布局和工作树到达顺序，核实同源首次打开、未知来源重新读取、真实来源切换与断连撤权隔离、远端只读。由 Lead 复验 hc10 和 U01 原 5 项，含 560/559/324px、图行九点、终端及滚动条边界、鼠标与粗指针拖动、取消、重置、键盘和浮层。原始失败材料均保留。