# #27 03 分类范围内可提交的批选

本机 t2cx。上游 #27 01 `d9a01b768d39900a8d3eec41c52163010830e805` 和 02 `f456ee71bc21b8bcca021e38ef51bfe02f85c272` 已验收。按[03](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-27-task-tree-and-detail/tasks/03-tree-graph-and-selection.md)实际票据中「纯读模型和批选判据可先准备」的范围落实 T03。沿已有批选输入走读取集合和生成批操作输入的路径，复用 01 的 folderTasksInScope / 范围模型和既有校验。核对当前范围、当前渲染/状态所允许的项，与用户显式勾选取交集，保留单勾项，范围切换清除不合资格的项，图外部邻居不入选。验证拒绝混合分类重排或非法操作后原始任务未改。若既有后端已经保证该点，给出现有定向证据即可。按实际文件名修正此票的来源链接。

仅领取上述纯行为与定向回归；如需接上现有纯数据消费行，可在不切换现有界面交互的条件下完成。界面树、排序控件和卡片等在用户确认后接线。先执行项目要求的 zh-modern-web-guidance search/retrieve。共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery，工作在主检出。不操作 Git 或另派发。定向单文件只走 temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one。记录路径与后续真实调用点到 t2cx/report06.md 并通知 t2cw。
