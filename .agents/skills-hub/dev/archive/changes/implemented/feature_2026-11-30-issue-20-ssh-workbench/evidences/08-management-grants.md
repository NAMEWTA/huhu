# 08 独立授予与撤销 SSH 配置管理范围验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/08-management-grants.md)

## 实施记录

- 状态 — 实施完成，待 Lead 对整合版本验收。
- 实现提交 — `b43de88b4c55240911fb0b3493c99e4a7fe00b68`（`wave/ux`）。接续 U08、#18 M3 和 #20 04，改动集中于授权合同、网关和 SSH 主机及路由守卫。
- SSH 主机使用范围沿用 `ssh.hosts`。桌面所有者通过 U08 网关授予本机 CLI 或指定 MCP 凭据 `ssh.management`，可以选择长期和 UTC 日期，到期日结束时失效。保存、撤销及恢复都使用 M3 组补丁及策略 revision CAS。受邀浏览器继续使用已选主机授权。
- Engine 对外调用时核对已开放工具、可信主体、Task 的工具委派、逐跳资源与当前版本。新建主机使用配置管理权和稳定意图键，返回主机 ID 及版本。管理操作的回执记录所需范围。已选主机上的密码轮换和同端点复制沿用已有边界。
- CLI 与 MCP 使用相同的 SSH 领域入口。新授权仅绑定指定主体，同凭据下独立 MCP 会话的作业和回执归各自所有。撤权或到期后复核当前资源，配置管理权失效时仍按已选主机授权处理请求。

### 复用

- 授权表、有效范围总览、到期日及撤销恢复取自已确认的本地原型，复用 U01 `DataTable`、`Dialog` 及 U02 `CalendarDateField`。[固定原型](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/prototype/settings.js) · [复用台账](../../../../../../../../docs/upstream/ledger.md)
- Modern Web Guidance 核对 `responsive-table` 的具名可聚焦滚动区（“Add a `tabindex="0"` attribute to the container”）、`forms` 的字段组（“use `<fieldset>` and `<legend>`”）、`dialog` 的安全操作初始焦点（“put `autofocus` on the safe action”）。本次 Electron 基线为 44.9.1 / Chromium 152。

### Linux 实测

以下命令以 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 为前缀，在 `wave/ux` 串行运行。

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run packages/kernel/test/kernel-exposure.test.ts` | 101 项通过。SSH 与知识组双顺序、冲突、重读、局部清空、作用域保护及 UTC 到期边界。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/kernel-exposure.log) |
| `pnpm exec vitest run plugins/ssh/test/domain-exposure.engine.test.ts` | 3 项通过。覆盖空授权和仅已选主机的重开、普通 CLI 与真实 MCP 请求、授予指定凭据、Task 隔离夹具、管理创建和路由版本、原会话撤权与恢复、独立会话作业隔离。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/ssh-domain-final.log) |
| `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'edits SSH routes\|confines host edits\|legacy policy defaults'` | 5 项通过，2 项失败，57 项未选中。CLI 与 MCP 的旧连接关闭断言在候选版本和 `6811b929` 基线均失败。[候选日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/ssh-route-regression.log) · [基线日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/ssh-route-baseline.log) |
| `pnpm --filter <包名> run typecheck`（每包一次） | `@huhu/contracts`、`@huhu/kernel`、`@huhu/plugin-ssh`、`@huhu/engine`、`@huhu/workbench` 均退出 0。[原始日志目录](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/) |

基线复测在 `wave/ux` 运行，读取 `6811b929` 中本次涉及的 12 个运行时源文件的原文。两种版本的失败均位于 `public-resources.engine.test.ts:291`，跳板变更已保存，等待旧连接关闭时计数保持为 0。#20 04 的 `PublicSshProbes.revalidateRoutes` 会跳过已认证的连接。[基线读取记录](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/baseline-6811b929/reads.log)

### Lead 验收

- `tests/e2e/ssh/management-grants.spec.ts` — SSH 网关按 MCP 凭据授予到期管理权、拒绝过期草稿并支持撤销恢复。
- `tests/e2e/ssh/settings.spec.ts` — SSH host grants are editable from desktop and invited browser workbenches。
- 合并后用 M3 实际知识授权数据复验跨组保存。本次交叉顺序用的是 Kernel 合同夹具。

### 未验证

- Linux Playwright、真实 UI 键盘焦点和跨日自动刷新由 Lead 验收。
- Windows/macOS、真实 SSH 主机和密钥、真实远程 HC、发布打包未验证（用户自测）。

### task08 第四批集成复验修复

实施完成，待 Lead 验收。变更提交 `aeea764c86e8fad1aa12f4ad3bd1d7fd67e84034`。原失败使用 `main@283f71b9`，修复基线为 `7eff73d3`。

通过现行 DataTable 行操作与 SSH 专用面板执行。 [管理授权面板](../../../../../../../../packages/workbench/src/gateway/SshHostGrants.tsx)

以下为诊断结果和 Lead 复跑的用例。

- `tests/e2e/ssh/management-grants.spec.ts` 原 L5 · **SSH 网关按 MCP 凭据授予到期管理权、拒绝过期草稿并支持撤销恢复**。用例。撤销在悬停或聚焦才显示的行操作中，原定位直接点击时命中表格单元格。显露操作后用鼠标撤销，保留过期草稿阻止、凭据到期、撤销和恢复断言。 [原失败 e2e-4-7](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-4-7.log)

逐项使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀执行下列命令。

- `pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` · 4 项通过 · [task08-ui.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-ui.log)
- `pnpm exec vitest run packages/kernel/test/kernel-exposure.test.ts -t '管理能力|管理授权'` · 3 项通过 · [task08-exposure.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-exposure.log)

Linux Playwright 与实际界面截图待 Lead 验收。Windows/macOS、真实 SSH 主机和密钥、真实远程机器及 release 打包未验证（用户自测）。

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`public-resources.engine.test.ts`、`domain-exposure.engine.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/ssh/management-grants.spec.ts`（`c12-e2e-grants.log`、`c2-e2e-ssh-1.log`）、`tests/e2e/ssh/settings.spec.ts` 与 `tests/e2e/ssh/owned.spec.ts`（`c2-e2e-ssh-1.log`）通过。真实远程服务与多平台安装包为未验证（用户自测）。
