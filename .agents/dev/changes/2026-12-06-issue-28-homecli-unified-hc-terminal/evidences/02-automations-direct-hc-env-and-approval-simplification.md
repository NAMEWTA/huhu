# 02 自动化固定普通命令的桌面批准与回执

`469b414b` 将固定普通命令登记为用户计划动作，按本地工作区和计划修订核对批准。引擎按原 operationRef 对账 HomeCLI 会话。三个定向用例使用实际 Dispatcher、SpaceStore 和 SQLite，模拟接收启动后丢响应，重开后查回原发生。计划修改、工作区迁址和撤销使原批准失效，过窗产生 missed。[后端回执](../../../../system/herdr-core/2026-12-10-seven-change-release/t2dw/report02.md)

`4a8d8301` 把桌面操作接在原计划详情。实际 Linux 工作台创建启用的固定 sh 命令后，未批准时为受阻。详情展示命令与工作目录，点击批准再立即运行，真实 HC 会话输出测试文本。撤销后同一计划不能受理新运行，保留原发生和会话。开发构建 `56c8c3c2` 复核首页启用计划数增加一、整个过程恰好新增一个会话。两个构建各 1/1 通过。此证据覆盖普通命令。带已存凭据的终端、旧规则退役、CLI/MCP 和发行包结论仍待完成。[首次 Electron](../../../../../temp/dev/2026-12-10-seven-release/fixed-plan-electron.log) · [会话及计划总数复验](../../../../../temp/dev/2026-12-10-seven-release/home-plans-electron.log)
