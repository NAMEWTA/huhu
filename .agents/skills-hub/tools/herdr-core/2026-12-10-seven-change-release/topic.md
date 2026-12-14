# 七项 Change 实施与交接

本机默认 Core，Lead 地址 t2dd。共享根为 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release 。各检出均通过此绝对路径访问派发与回执。交付范围、依赖与放行条件见[正式 Goal](../../../dev/archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/goal.md)。Lead 统一安排验证时段。

Gemini 顾问 t2dg 在 turn 1 返回 HTTP 400 FAILED_PRECONDITION，服务不支持当前地区。Lead 从 hc get 与 hc read 复核，未收到顾问报告。

t2dn 在任务输入界面就绪前由 Codex 更新提示启动全局 npm 更新后退出；hc get 为 finished/0、turn 0，未执行任务。后续投递前先核实 CLI 输入界面。

2026-12-10 用户取消三个顾问节点，仅保留独立 GPT 终审。UX02 承接原型签收。t2dt 因 CLI 更新自行退出，已回收；实际实施者为 t2dv。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-10-seven-change-release/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-10-seven-change-release/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
