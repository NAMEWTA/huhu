# 01 共享主体与入口契约验收

实现提交 `82cea674dcd6610289c0244a36ea12d57cb128f9` 包含五个契约与测试文件。Lead 核对了真实包导出、八组身份样例、Web/Tool 用途、Host 配置、bootstrap 和 15 项路由。两个会话持同一 Web Key 时得到相同的持久归属。换 Key 或换物理 Vault 会改变完整 owner。[原票](../tasks/01-shared-principal-and-contracts.md) · [实施回执](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report01.md)

Linux 定向执行 `pnpm exec vitest run packages/contracts/test/public-host.test.ts`。1 个文件、67 个用例通过，退出码 0。原件为 `temp/dev/2026-12-05-program-issues-21-24-25/runs/packages_contracts_test_public-host.test.ts.1796473448257802490.log`。测试覆盖同 Key 重登、跨物理实例、两种用途、非秘密投影、合法监听地址和路由保留段。

#24 04 可从 `@huhu/contracts` 导入 `stablePrincipal(caller, subject)`。真实双浏览器、Dispatcher 回执归属、任务扫描、路由与独立 Web 包分别在 #21 02–04、07、09、10 和 #24 04 联验。此票未运行全量套件、E2E 或打包。
