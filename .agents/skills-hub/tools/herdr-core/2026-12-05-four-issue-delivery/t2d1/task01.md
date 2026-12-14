# #25 03 首次加载只展示当前 Vault 已知可用的贡献

Lead t2cw，执行终端 t2d1，共享检出 /home/wta/projects/huhu。依 [03 票第 4 项](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/tasks/03-management-projection-and-dependencies.md) 和 D07/P30 的加载阶段实施。01 期望与投影契约 8edc33d4，02 偏好 ac85bc5e、硬依赖守卫 d52828b6。真实 Linux 浏览器经公开 Host 打开已停用账本的实际 Engine，拦住 plugins.list 时首屏的“账本”按钮仍可见，实际响应返回后才消失。基线 d1d69497，日志 temp/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-before.log。该错误在任何 K2 矩阵均成立。此项完成后，03 的完整状态、真实启动与外部安装仍依原交接顺序，#21 02 不据此接手共享文件。

请在已有 ContributionRegistry、WorkbenchApp/PluginFilter、必要的首页投影与直接受影响的单测内，使当次工作台尚未收到当前 Vault 的可用列表时只放出 kernel 的模块、命令、设置与可执行卡片。固定卡片按现有加载样式；核对当前 Vault 切换/重连时旧快照是否会短暂放出旧贡献，有证据才修正，常规后台刷新应保持已确认展示。验证当前正常数据到达后正确展示。保留外观绑定、已有导航与卡片定义，实际 plugins.list 及新管理 DTO/RPC 的整体替换归 02→03 生产接线；不引入旧新字段双读、不替用户决定矩阵、不改插件中心原型或新布局。消费方为当前真实生产代码。根据旧单测对 null 的旧预期直接换成新契约并验证。不要给所有测试全开或更改无关文件。若实现无法获得某一项真实上游，将具体边界写回，不伪造状态。

先读取 zh-modern-web-guidance；Lead 已执行本轮 search/retrieve，记录在 temp/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-guidance-search.log 和 plugin-pending-web-guidance.log。实施者只用同目录 unit-one 每次一份受影响 Vitest，E2E 只写不跑。此票不要改 web-share.spec、engine-client/client.ts 或 SSH 的 workbench-motion.test.tsx，后两处本轮归 t2d0。不得另开 agent/worktree 或操作 Git。回执 report01.md 列变更路径、测试/计数、交接及未跑项。完成后仅向 t2cw 送达回执路径。
