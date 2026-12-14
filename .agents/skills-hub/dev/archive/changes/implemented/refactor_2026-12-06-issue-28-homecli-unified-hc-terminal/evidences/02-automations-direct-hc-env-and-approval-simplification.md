# 02 自动化固定普通命令的桌面批准与回执

`469b414b` 将固定普通命令登记为用户计划动作，按本地工作区和计划修订核对批准。引擎按原 operationRef 对账 HomeCLI 会话。三个定向用例使用实际 Dispatcher、SpaceStore 和 SQLite，模拟接收启动后丢响应，重开后查回原发生。计划修改、工作区迁址和撤销使原批准失效，过窗产生 missed。[后端回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dw/report02.md)

`4a8d8301` 把桌面操作接在原计划详情。实际 Linux 工作台创建启用的固定 sh 命令后，未批准时为受阻。详情展示命令与工作目录，点击批准再立即运行，真实 HC 会话输出测试文本。撤销后同一计划不能受理新运行，保留原发生和会话。开发构建 `56c8c3c2` 复核首页启用计划数增加一、整个过程恰好新增一个会话。两个构建各 1/1 通过。此证据覆盖普通命令。带已存凭据的终端、旧规则退役、CLI/MCP 和发行包结论仍待完成。[首次 Electron](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/fixed-plan-electron.log) · [会话及计划总数复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/home-plans-electron.log)

## 12 月 10 日按用户定案复验

`2bc45e99e` 以同一发生日志记录固定命令，桌面批准绑定计划修订、命令和工作区。丢失响应和重开 SQLite 后核对原会话。[固定命令 3/3](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ordinary-fixed-plan-migrated.log)。在 `f55e02d1b` 的桌面制品执行批准、运行、撤销后拒绝再次启动，并核对只有一个新 sessionId。[Electron 固定命令与任务键盘 2/2](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ordinary-host-ux.log)。

## 12 月 10 日集成复验

通过真实 CLI 和 HTTP MCP 核对已经删除的凭据入口不可发现、不可调用；桌面固定命令批准入口对这两种工具返回未开放。重启后同一提醒意图读回原计划。定向 3/3。[工具回执](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ordinary-tool-plan-per-entry.log)

## Linux AppImage 固定命令

开发制品来自 `8213f4cf39650e86065ae607470062739a91814b`。固定命令按桌面批准在普通环境启动一次，撤销之后无法重新派发，已受理会话可回读。[安装包运行记录](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/appimage-editor-sheet-rule.log)
