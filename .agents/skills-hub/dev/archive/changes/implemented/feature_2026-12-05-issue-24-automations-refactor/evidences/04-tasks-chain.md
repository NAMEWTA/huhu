# 04 手动任务扫描按物理 Vault 和已认证主体重查

在真实 WebSessions 中同一 Key 重登会产生新 caller。修正前，两次提交同一意图产生两条扫描发生，第二条将已派遣的任务记为跳过。提交 `95836d9e553636c9552db6b31598f3ed5e349d98` 使扫描与模板采用物理 Vault、共享 stablePrincipal 及意图计算发生 ID。外部扫描的撤权检查和已有派遣的本机归属检查仍各自生效。正常入口的回归通过实际 Dispatcher、Key、Web 会话和 Tasks 受理，观察到相同 Key 取回同一发生和派遣，换 Key 得到独立发生。测试的执行端为可观察的传输夹具。[原票](../tasks/04-tasks-chain.md) · [修正前](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/web-scan-replay-red.log) · [55 项扫描回归](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/web-scan-replay-fixed.log) · [49 项服务回归](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/web-scan-service.log)

扫描与模板的持久发生和新计划核心的直接对接、调度执行权交接、默认计划及来源页按 02/03 的存储与事务入口继续，生产 boot 仍按批次顺序移交。

在隔离检出对 `95836d9e` 运行现有领域形式化检查。T3 覆盖 36 种准入、11 处派遣/回执中断、4 处扫描中断和 1 次撤权，三个 Tasks 故障变体均命中，撤回变体后复验一致。稳定 Web 主体另由实际扫描回归验证。在 `b5ad8a32` 从工作台身份守卫构造类型，复跑三个受影响包的类型检查及扫描回归通过。[有限状态结果](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-95836d9e-formal-domains.log) · [Automations 类型检查](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-b5ad8a32-types-plugin-automations.log) · [工作台回归](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-b5ad8a32-web-scan.log)

## 2026-12-10 Linux Electron 任务链

Lead 重建集成分支的桌面端，产物 build-info 为 `2ce0d26a`。在单 worker 下运行 `pnpm e2e tests/e2e/workflows/automation-tasks-chain.spec.ts --workers=1`，使用回环 Responses 夹具与白名单 Codex 0.170.0（SHA-256 `880819aab735adcf16f36cd628940b9f1e652a36c01d10a5d32f83cc84902971`）。首次只有完成的 To Do 不提醒通过。模板与跟进均已受理，Task 的 session 一直为空。观测 HomeCLI 返回 not_sent / launch_unverified。夹具默认将相对名称 hc 作为显式配置，而启动器要求配置项为可执行文件绝对路径。[首次结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-chain-e2e.log) · [调度结果观测](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/dispatch-reason.ndjson)

测试提交 `6f672715` 复用宿主 HC 定位。以原命令和同一桌面产物重跑，三例全过，耗时 37.9 秒。两次模板时隙分别创建独立任务，同意图重传保留原发生；跟进沿原任务、派遣与原生会话回读。独立 Web、正式包与冻结候选验收待整合。[复验日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-chain-hc.log)

同一开发集成的领域检查 `node .agents/skills/dev-formal-verify-huhu-domains/check.mjs` 返回零，T2 枚举 25 个依赖图、450 次转换；T3 核对 36 个准入场景、11 处派发/回执中断和 4 处扫描中断。四个领域故障变体和三个 Tasks 变体均被拒绝，恢复生产映射后复验通过。该检查不会证明外部进程已受理原生输入。[JSON 与变体结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-domains.log)

## 安装包中的跳过原因和运行身份

工作台创建扫描时预览同一条会话已失效的任务，并显示具体原因。运行后保留该任务 ID 和原因类别，原任务的详情、触发记录、运行抽屉共用同一 runId。测试提交 `04119c4e4`，开发 AppImage 为 `8213f4cf3`。[安装包旅程](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/packaged-scan-restore.log)
