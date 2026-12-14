# 07 通过四类隧道传输真实数据并可回收验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/07-tunnel-rules.md)

## 实施记录

**实施完成，待 Lead 验收。**

- 实施提交 `ec0a312adf8571b92b0aed969d355a74a7a34178`。
- Local、Remote、SOCKS5 和 HTTP CONNECT 均可选择固定端口或自动分配。工作台显示 Engine 实际绑定或远端请求和服务端确认端口，监听与目的地已连通分别呈现。运行时编辑先停止旧监听再保存。
- Remote 在启动未确认时允许取消，迟到的服务器回执用其实际端口取消。已有实例停用和改规则会回收在途流及对应监听，手动停止后恢复计划跳过该规则。
- 恢复用原运行的完整链与出站版本做核对。SSH 隧道恢复计划可以在 Automations 查看、调频、暂停和删除。桌面及获邀 Web 使用同一 Workbench 转发规则，外部工具维持自己主体的连接与现有授权。
- 夹具用 HTTP 431 和 SOCKS5 未完成握手验证输入上限与超时，已建立的连接继续收发。四节点回环每种模式交换 512 KiB，并在停止时验证实际端口不可再连接。

### 复用与来源

[R07 Termix 隧道表单](https://github.com/Termix-SSH/Plugin-Tunnels/blob/9e5bad65e28678a1fcb64d95515d376bf7742180/src/frontend/TunnelForm.tsx) · [R11 ssh2 转发接口](https://github.com/mscdex/ssh2/blob/6b10d5e721304a5ff1403c8533d641cb0ecd4607/README.md)

### Linux 定向验证

下列命令使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀，按文件或包串行执行。

- `pnpm exec vitest run plugins/ssh/test/forwarding.engine.test.ts`，8 通过。[07-forwarding-final.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/07-forwarding-final.log)
- `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'owns fixed, dynamic and acknowledged remote forwards'`，2 通过。[07-owned-forwarding.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/07-owned-forwarding.log)
- `pnpm exec vitest run plugins/ssh/test/forwarding.engine.test.ts -t 'recovers only an interrupted listener'`，1 通过（复测）。30 秒计划到期后恢复同一路由并交换数据，Automations 记录完成。手动停止后端口拒绝连接，计划等待下一次实际中断。[07-scheduled-recovery.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/07-scheduled-recovery.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[07-typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/07-typecheck.log)

### Lead 运行的 Playwright 用例

- `tests/e2e/ssh/forwarding.spec.ts`
  - A10 Workbench forwards bytes in all four modes and releases each loopback listener
  - P07 Workbench ViaShell confirms a TCP exit and cannot be selected for Remote

### 未验证项

- Lead 的实际浏览器场景及上游同状态截图待验收。Linux 夹具验证恢复计划可管理、旧规则版本不可使用且闲置规则保持停止。生产规则保持回环监听，夹具只证实服务器接受的端口和转发路径。
- 未验证（用户自测）Windows、macOS、真实 SSH 主机、真实密钥、真实远程机器和 release 打包。

### Modern Web Guidance

- 我给隧道编辑器的模式、端口和目标保留可见标签，并用原生字段组说明监听方和目的地。依据 forms 指南的 “use visible labels” 和 “use <fieldset> and <legend>”。

### task07 第二轮审查修复

实施完成，待 Lead 验收。修复提交 `5f6cac6b67d67bb858b440b36b78f90f28c135cf`。

自动恢复独立把发生信号接入新实例，覆盖获取 SSH 租约、监听握手和发布前路由校验。取消时回收租约和监听，规则回到可恢复的中断状态。监听启用前解除发生信号与实例生命周期的关联。回归也核对旧请求取消时手动恢复和已交接监听可继续。

复用 Automations 的发生信号以及 ForwardRuns 的监听和租约清理。 [发生执行入口](../../../../../../../../plugins/ssh/src/engine/forward-plans.ts)

命令使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀，逐文件和逐包串行运行。

- `pnpm exec vitest run plugins/ssh/test/forward-runs.test.ts`，5 项通过。[task07-green-forward.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-forward.log)
- `pnpm exec vitest run plugins/automations/test/periodic-plans.test.ts`，1 项通过。[task07-green-periodic.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-periodic.log)
- `pnpm exec vitest run plugins/ssh/test/forwarding.engine.test.ts -t 'Automations manages a tunnel plan'`，1 项通过。[task07-green-forward-engine.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-forward-engine.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[task07-type-ssh.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-type-ssh.log)
- 合并基线上的新增回归复现问题。[task07-red-forward.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-red-forward.log)

Lead 复跑以下 Playwright 用例。

- `tests/e2e/ssh/forwarding.spec.ts` · A10 Workbench forwards bytes in all four modes and releases each loopback listener

未运行 Linux Playwright、截图、构建、打包和全量套件。Windows、macOS、真实 SSH 主机和密钥、真实远程 HC machine 及 release 打包未验证（用户自测）。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`forwarding.engine.test.ts`、`forward-runs.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/ssh/forwarding.spec.ts`、`tests/e2e/ssh/settings.spec.ts`、`tests/e2e/ssh/lifecycle.spec.ts`（`c2-e2e-ssh-1.log`）通过。真实 OpenSSH GatewayPorts 与物理网络转发为未验证（用户自测）。
