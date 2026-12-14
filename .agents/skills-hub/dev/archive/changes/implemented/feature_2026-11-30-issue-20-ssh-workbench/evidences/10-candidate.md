# 10 验收 P0、清理旧路径与复核现有监控验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/10-candidate.md)

## 实施记录

**实施完成，待 Lead 在同一候选验收。**

- `b547aa96455473c7417bf74798f2b491ba930f22` 移除旧主机读取、修复标记和未绑定的 SFTP 路径。
- `f062d8c9ccc56c2bf10000116faec64ac497b556` 加入同条件性能驱动、Engine 延迟探针和假拓扑试跑。
- `898777f3a5f0f3a3ffdf972f1fb0aea162e5069e` 把 main@7eff73d3 合入 wave/remote。解决 12 个 SSH 路径冲突，保留现行主机投影、获邀 Web 编辑、原 FileSession 绑定、折叠标签全部关闭及隧道恢复取消。Agent CLI 路径与合并前相同。
- `7362c711e64d962d5d72ebe38df742cd65b6db57` 补 Agent CLI 停用、监控与共享 TerminalView 的回归。
- 沿用 SSH HTTP 能力、TerminalView WebSocket、传输队列、Automations 计划源和 01 的四节点 fake fixture。采样器沿用仓库的 Node 脚本收集原样本。 [四节点夹具](../../../../../../../../plugins/ssh/test/workbench-topology.ts) · [来源台账](../../../../../../../../docs/upstream/ledger.md) · [第三方声明](../../../../../../../../THIRD_PARTY_NOTICES.md)

### G04–G06 清理、保全与回归

- 主机目录使用现行 ModuleCredentials。删除旧 `stateDir/ssh/hosts/*.json` 的读取、旧主机投影、修复徽标和链路特判。旧跳板、连接和规则引用报告主机缺失。合成资料试验逐字节核对旧主机、Safe 元数据和密封文件，三份原件保持原样。
- 普通 SFTP 读写、列目录和传输取消要求绑定原 `fileSessionId`。清理按 `hostId` 选择当前连接的请求和管理器支线。浏览器下载、CLI/MCP 分块、桌面文件会话、SCP 和 sudo 沿用已有服务。
- 依照本 Change 的数据处置决定，旧 SSH 资料由原所有者保存在仓库外受保护位置。需要重录旧地址、端口、账号、直接跳板、密码或身份文件以及受影响的规则、布局和授权时，先保全并核对指纹，再在现行 SSH 主机编辑器重新配置。实际用户资料外部保全与重配为未验证（用户自测）。[不做兼容决定](../decisions.md#2026-11-30-用户补充不做兼容)
- SSH 本机 HC 装配和专用能力已退出。真实 CLI/MCP 夹具在 Agent CLI 停用时测试四跳、Shell、Exec、文件和四种监听。共享 TerminalView 覆盖 SSH ACK 与 HomeCLI 默认协议。监控夹具核对停用后停止采样、释放原连接，并保留 Automations 计划与笔记。

### G03/G07 可重复测量

- [性能驱动](../../../../../../../../scripts/measure-ssh-workbench.mjs) 和 [Engine 进程探针](../../../../../../../../scripts/ssh-workbench-perf-probe.mjs) 沿用 [01 测量口径](../../../../../../../../plugins/ssh/test/workbench-baseline.md#四节点夹具与性能复测)。默认档预热 5 次、测量 30 次、4 个终端、250 ms 慢观察、100 次输入、64 MiB UTF-8、1 GiB 双向各 3 次、10,000 项目录。阶段窗口依次为空闲 30 秒、覆盖完整压力且至少 60 秒、空闲 30 秒。输出原样本、中位、P95、每秒 Engine/renderer RSS、20 ms Engine 循环延迟及按字节计算的吞吐。首个文件进度按 100 ms 状态轮询观测。
- 生命周期覆盖建连和关闭、SFTP 取消、Engine 回环监听启停、插件停用和重启，以及显式选择的测试 Engine/Vault 关闭。输出 0/1/5/30 秒的 socket FD、监听、子进程及活动 SSH 对象。真实 OpenSSH 的服务端日志、各 namespace 内的 socket 和逐段可达性由运行者保存。
- fake 档在 Agent CLI 停用的 Engine 上完成小规模运行。四台隔离服务、四个终端、两次计入测量的重连、三次回显、96 KiB 输出、768 KiB 双向文件及 8 项目录。四台服务的连接及 D 的 SFTP/终端通道都关闭，取消目标未发布。[fake-smoke-paced.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/fake-smoke-paced.log) · [采样 JSON](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/fake-smoke-paced.json)

#### Lead 运行方式

在同一 Linux 主机依序启动只用于验收的基线和候选。基线为 `9cfd322c374bad1cd01dea1a8f464e2f78145c22`。保持 Node 24.22.1、OpenSSH、磁盘、renderer 版本和窗口负载一致。给 A/B/C/D 各配独立的合成账号和已核对的指纹，仅相邻两节点可达。每段 100 Mbit/s、单向 10 ms、0% 人工丢包。在隔离环境另备一条含 KBI 的四跳线路。D 的独占目录准备 10,000 个同大小普通文件，名称 `entry-00000` 至 `entry-09999`。留存实际逐段 RTT、吞吐与连通性。

用生产 Engine 入口启动测试 Vault。仅给被测 Engine 设置 `HUHU_SSH_PERF_EVENT_LOOP_LOG` 为新探针文件路径、`HUHU_SSH_PERF_ENGINE_ENTRY` 为入口绝对路径，并用 `NODE_OPTIONS=--import=/绝对路径/scripts/ssh-workbench-perf-probe.mjs` 加载探针。先保存四跳合成配置，保留首次信任状态。每轮配置使用权限为 0600 的 JSON 文件。

| 字段 | 输入 |
| --- | --- |
| `label`、`sha`、`endpoint`、`rendererToken` | 轮次名称、整提交号、测试 Engine 的 HTTP 回环入口与桌面会话令牌。令牌保留在本地配置。 |
| `hostId`、`fingerprints`、`keyboard` | 已保存的 D、按 A/B/C/D 排列的指纹。KBI 为 `{hostId, fingerprints, rounds}`，`rounds` 按跳点编号给出 `{questions, answers}` 数组。 |
| `enginePid`、`rendererPids`、`renderer`、`eventLoopLog` | 实际 PID、renderer 版本和测量场景，以及该 Engine 的探针文件。 |
| `serverPids`、`network` | 可选 OpenSSH PID。`network.conditions` 含 `bandwidthMbit: 100`、`oneWayDelayMs: 10`、`lossPercent: 0` 及不变的 OpenSSH、磁盘、cgroup 和拓扑配置。`network.observations` 记录实际 RTT、吞吐与可达性。 |
| `dir`、`dataRoot`、`forwardPort`、`stopEngineAtEnd` | D 独占目录、本机 Engine 可读写的临时文件目录、两版共同的空闲固定回环端口。仅允许独占的测试 Engine/Vault 退出时设置 `stopEngineAtEnd: true`。 |

每轮依项目资源门槛检查并持锁运行，输出使用新路径。

```sh
flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 node scripts/measure-ssh-workbench.mjs "$baseline_config" "$baseline_report"
flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 node scripts/measure-ssh-workbench.mjs "$candidate_config" "$candidate_report"
volta run --node 24.22.1 node scripts/measure-ssh-workbench.mjs --compare "$baseline_report" "$candidate_report"
```

脚本通过 WebSocket 发起固定压力并测量回显。renderer PID 提供单独的 RSS 样本。需据此评估 renderer 负载时，两版应在实际 renderer 维持同一活跃工作区与消费负载，并记录这一条件。Lead 另用 Playwright 核对界面分栏、输入和显示。

### 本机验证

逐文件和逐包持 `/home/wta/projects/huhu/temp/dev/verify.lock`，使用 Node 24.22.1。

- `pnpm exec vitest run plugins/ssh/test/workbench-baseline.test.ts`，6 通过。[baseline-final.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/baseline-final.log)
- `pnpm exec vitest run plugins/ssh/test/monitor.engine.test.ts -t 'dashboards share|plugin disable'`，2 通过。[monitor-verified.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/monitor-verified.log)
- `pnpm exec vitest run packages/ui/test/terminal-view.test.tsx`，2 通过。[terminal-final.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/terminal-final.log)
- `pnpm exec vitest run apps/cli/test/ssh-client-journey.test.ts`，2 通过。[external-final.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/external-final.log)
- `HUHU_SSH_PERF_TEST_LOG=<采样 JSON 路径> pnpm exec vitest run plugins/ssh/test/candidate-perf.engine.test.ts`，1 通过。[fake-smoke-paced.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/fake-smoke-paced.log)
- `pnpm --filter @huhu/ui run typecheck`，0 错误。[typecheck-ui.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/typecheck-ui.log)
- `pnpm --filter @huhu/cli run typecheck`，0 错误。[typecheck-cli.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/typecheck-cli.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[merge-typecheck-ssh.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-typecheck-ssh.log)
- `pnpm exec vitest run plugins/ssh/test/host-auth.engine.test.ts -t '旧主机文件|SFTP 拒绝|separate keyboard|protected credential failure'`，4 通过。[merge-host-auth.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-host-auth.log)
- `pnpm exec vitest run plugins/ssh/test/forward-runs.test.ts`，5 通过。[merge-forward-runs.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-forward-runs.log)
- `pnpm exec vitest run packages/ui/test/shared-layout.test.tsx -t '折叠的纵向标签'`，1 通过。[merge-tab-close.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-tab-close.log)
- `pnpm exec vitest run plugins/ssh/test/route-edits.test.ts`，9 通过。[merge-route-edits.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-route-edits.log)
- `pnpm exec vitest run plugins/ssh/test/directory.test.ts -t '通过 Engine HTTP'`，1 通过。[merge-directory.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-directory.log)
- `pnpm exec vitest run plugins/ssh/test/draft-and-keys.test.ts -t '草稿|OpenSSH|密钥库'`，5 通过。[merge-draft.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-draft.log)
- `pnpm exec vitest run plugins/ssh/test/sftp.test.ts`，14 通过。[merge-sftp.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-sftp.log)
- `pnpm exec vitest run plugins/ssh/test/web-journey.engine.test.ts`，1 通过。[merge-web.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-web.log)
- `Node 24.22.1 用 --import 加载 Engine 延迟探针并运行 1.1 秒进程夹具`，54 个采样。[probe-smoke.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/probe-smoke.log)

合并相关验证覆盖 8 个定向测试入口。保留红灯日志以核对旧路径原行为。[旧路径修改前](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/legacy-before.log) · [12 处合并冲突原日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-main.log)

### 44 项 P0 验收索引

索引对应 [Issue §16](../source/issue-20.md#16-验收矩阵)。本票完成实施与证据定位。同一候选的 P0 签收由 Lead 填写。

| ID | 验收点 | 实施证据与候选复验 |
| --- | --- | --- |
| A01 | SSH 独立于 Go、HC 和 Agent PTY | [02](02-independent-runtime.md) [本票 fake 试跑](../../../../../../../../plugins/ssh/test/candidate-perf.engine.test.ts) [真实 CLI/MCP 协议四跳夹具](../../../../../../../../apps/cli/test/ssh-client-journey.test.ts)。Agent 停用下覆盖 Shell、Exec、SFTP 和四种转发。Lead 重跑 [Agent 停用的有界 Exec](../../../../../../../../tests/e2e/ssh/independent-runtime.spec.ts)、[A10 四模式交换字节并回收监听](../../../../../../../../tests/e2e/ssh/forwarding.spec.ts)、[CLI、HTTP MCP manages SSH authentication, transfers and versioned route edits](../../../../../../../../tests/e2e/ssh/entry-parity.spec.ts)。无预装二进制的安装包为未验证（用户自测）。 |
| A02 | 密码草稿、存储不可用、Safe 状态 | [04](04-password-route.md) [Safe 三态与保护存储夹具](../../../../../../../../plugins/ssh/test/host-auth.engine.test.ts)。Lead 重跑 [A02 草稿测试及保存/连接](../../../../../../../../tests/e2e/ssh/host-records.spec.ts)。 |
| A03 | 快连空密码及明确选择 Agent | [04](04-password-route.md) [09](09-client-journey.md) [空密码与一次性认证](../../../../../../../../plugins/ssh/test/host-auth.engine.test.ts)。Lead 重跑 [A03 快连空密码并回收终端](../../../../../../../../tests/e2e/ssh/trust.spec.ts)。真实 SSH Agent/密钥为未验证（用户自测）。 |
| A04 | 改资料与认证补丁、秘密不出投影 | [04](04-password-route.md) [保护失败与版本冲突保持原凭据](../../../../../../../../plugins/ssh/test/host-auth.engine.test.ts)。Lead 重跑 [SSH 保存版本、失败草稿、复制和认证补丁](../../../../../../../../tests/e2e/ssh/host-records.spec.ts) 与 [H12.1 停用插件、切换 Vault 与异常退出](../../../../../../../../tests/e2e/ssh/lifecycle.spec.ts) 中的新格式备份用例。 |
| A05 | password、KBI 多问多轮、OTP 与拒绝 | [04](04-password-route.md) [09](09-client-journey.md) [独立认证轮次](../../../../../../../../plugins/ssh/test/host-auth.engine.test.ts) [四跳隔离、失败点与迟到流夹具](../../../../../../../../plugins/ssh/test/workbench-baseline.test.ts)。Lead 重跑 [B01 B03 B04 四跳逐节点指纹与 C 的两轮认证](../../../../../../../../tests/e2e/ssh/trust.spec.ts) 与 [CLI、HTTP MCP manages SSH authentication, transfers and versioned route edits](../../../../../../../../tests/e2e/ssh/entry-parity.spec.ts)。真实后端认证和 OTP 为未验证（用户自测）。 |
| B01 | A→B→C→D 逐段账号及不可直达 | [01](01-baseline.md) [四跳隔离、失败点与迟到流夹具](../../../../../../../../plugins/ssh/test/workbench-baseline.test.ts) [真实 CLI/MCP 协议四跳夹具](../../../../../../../../apps/cli/test/ssh-client-journey.test.ts)。Lead 重跑 [SSH Engine 从空配置逐跳连接四个隔离夹具](../../../../../../../../tests/e2e/ssh/workbench-baseline.spec.ts) 与 [B01 B03 B04 四跳逐节点指纹与 C 的两轮认证](../../../../../../../../tests/e2e/ssh/trust.spec.ts)。真实 OpenSSH 四节点网络为未验证（用户自测）。 |
| B02 | D 上的 Shell、Exec、SFTP、L/R/D/CONNECT | [07](07-tunnel-rules.md) [09](09-client-journey.md) [真实 CLI/MCP 协议四跳夹具](../../../../../../../../apps/cli/test/ssh-client-journey.test.ts) [四跳四模式交换 TCP 数据](../../../../../../../../plugins/ssh/test/forwarding.engine.test.ts)。Lead 重跑 [B02 F06 F08 获邀 Web 四跳主线](../../../../../../../../tests/e2e/ssh/invited-journey.spec.ts) 和 [A10 四模式交换字节并回收监听](../../../../../../../../tests/e2e/ssh/forwarding.spec.ts)。真实 OpenSSH 四节点为未验证（用户自测）。 |
| B03 | 每跳指纹、错误密码和取消 | [04](04-password-route.md) [四跳隔离、失败点与迟到流夹具](../../../../../../../../plugins/ssh/test/workbench-baseline.test.ts)。Lead 重跑 [B01 B03 B04 四跳逐节点指纹与 C 的两轮认证](../../../../../../../../tests/e2e/ssh/trust.spec.ts)、[SSH 指纹变化阻断准确跳点](../../../../../../../../tests/e2e/ssh/trust.spec.ts)。真实服务器指纹为未验证（用户自测）。 |
| B04 | 环路与缺失边、依赖预览及 CAS | [04](04-password-route.md) [环路、依赖与并发写入](../../../../../../../../plugins/ssh/test/route-edits.test.ts)。Lead 重跑 [B04 B05 修改共享跳板](../../../../../../../../tests/e2e/ssh/host-records.spec.ts)。 |
| B05 | 新旧路由与密码修订、显式重连 | [04](04-password-route.md) [启停保留运行路径](../../../../../../../../plugins/ssh/test/route-edits.test.ts) [重连和认证租约](../../../../../../../../plugins/ssh/test/manager.test.ts)。Lead 重跑 [H3.2 路由批量关联、覆盖和启停](../../../../../../../../tests/e2e/ssh/remaining.spec.ts)、[H10.2 非预期断线并取消自动重连](../../../../../../../../tests/e2e/ssh/settings.spec.ts)。 |
| B06 | 取消和迟到回调、中间跳断开 | [04](04-password-route.md) [05](05-terminal-workspace.md) [四跳隔离、失败点与迟到流夹具](../../../../../../../../plugins/ssh/test/workbench-baseline.test.ts) [中间跳失败后的自动/显式恢复](../../../../../../../../plugins/ssh/test/forwarding.engine.test.ts)。Lead 重跑 [B01 B03 B04 四跳逐节点指纹与 C 的两轮认证](../../../../../../../../tests/e2e/ssh/trust.spec.ts) 与 [H12.1 停用插件、切换 Vault 与异常退出](../../../../../../../../tests/e2e/ssh/lifecycle.spec.ts)。 |
| C01 | 新增、分栏、比例、交换、焦点和 Tab | [05](05-terminal-workspace.md) [分栏版本和 Shell 绑定](../../../../../../../../plugins/ssh/test/workspace-pane-edits.test.ts)。Lead 重跑 [A05 新增分栏、A06 拖动及标签操作](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts) 和 [交换、最大化、关闭分栏且其他会话不换代](../../../../../../../../tests/e2e/ssh/remaining.spec.ts)。 |
| C02 | 终端应用、Ctrl-C、IME、宽字、复制与 resize | [05](05-terminal-workspace.md) [ACK 与 Ctrl-C](../../../../../../../../plugins/ssh/test/terminal-runtime.test.ts) [宽字、搜索与复制范围](../../../../../../../../packages/ui/test/terminal-content.test.ts)。Lead 重跑 [H5.1 分页器、A06 中文 IME](../../../../../../../../tests/e2e/ssh/remaining.spec.ts) 和 [A06 scrollback search and terminal links](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts)。真实远端 vim/top、各平台 IME 为未验证（用户自测）。 |
| C03 | 工具栏与独立 SFTP 绑定，切 Tab 保留 | [05](05-terminal-workspace.md) [06](06-file-transfers.md) [传输会话替换与来源不变](../../../../../../../../plugins/ssh/test/transfer-publication.test.ts)。Lead 重跑 [H6.1 附属文件跟随与独立双栏、H7.1/H7.2 传输中心](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts)。 |
| C04 | 关闭 Pane 保留其它租约，断开才回收 | [05](05-terminal-workspace.md) [07](07-tunnel-rules.md) [保留借用连接和停止监听](../../../../../../../../plugins/ssh/test/forwarding.engine.test.ts)。Lead 重跑 [A07 外置文件窗口保留原分栏](../../../../../../../../tests/e2e/ssh/file-properties.spec.ts) 与 [H12.1 停用插件、切换 Vault 与异常退出](../../../../../../../../tests/e2e/ssh/lifecycle.spec.ts)。 |
| C05 | 连接各状态和主题、键盘、窄窗口 | [03](03-experience-prototype.md) [04](04-password-route.md) [05](05-terminal-workspace.md)。Lead 重跑 [B01 B03 B04 四跳逐节点指纹与 C 的两轮认证](../../../../../../../../tests/e2e/ssh/trust.spec.ts)、[首次指纹待答/拒绝/仅本次](../../../../../../../../tests/e2e/ssh/trust.spec.ts) 与 [A06 键盘调宽与标签操作](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts)，并按原型同状态查 Linux 主题、焦点、窄屏和高缩放。Windows/macOS 为未验证（用户自测）。 |
| C06 | 文件旁栏、传输中心及高级入口可发现 | [03](03-experience-prototype.md) [06](06-file-transfers.md)。Lead 重跑 [H6.1 附属文件与 H7.1/H7.2 传输中心](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts) 和 [A12 导航与录制设置](../../../../../../../../tests/e2e/ssh/settings.spec.ts)，同状态对照 R05/R06。 |
| D01 | 零字节、非 ASCII 路径、大文件和递归 | [06](06-file-transfers.md) [路径、二进制和上传下载](../../../../../../../../plugins/ssh/test/sftp.test.ts) [递归目录与禁止越界链接](../../../../../../../../plugins/ssh/test/transfer-publication.test.ts) [本票 fake 试跑](../../../../../../../../plugins/ssh/test/candidate-perf.engine.test.ts)。Lead 重跑 [D01 D04 D05 获邀 Web 文件及取消](../../../../../../../../tests/e2e/ssh/client-files.spec.ts)、[H7.1–2 批量目录及链接拦截](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts)。真实 OpenSSH 四节点与 GiB 正式对照为未验证（用户自测及 Lead 正式采样）。 |
| D02 | 四种冲突决定、错误不破坏原目标 | [06](06-file-transfers.md) [覆盖、续传、取消与断开](../../../../../../../../plugins/ssh/test/transfer-publication.test.ts)。Lead 重跑 [H7.1/H7.2 传输中心和 H7.2 前缀续传](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts)。实际远端磁盘写满为未验证（用户自测）。 |
| D03 | 切面板仍见传输，暂停/恢复保留绑定 | [06](06-file-transfers.md) [09](09-client-journey.md) [暂停、恢复和连接代次](../../../../../../../../plugins/ssh/test/transfer-publication.test.ts)。Lead 重跑 [H7.2 双端续传](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts) 和 [D01 D04 D05 获邀 Web 文件及取消](../../../../../../../../tests/e2e/ssh/client-files.spec.ts)。 |
| D04 | 编辑冲突、权限、路径和链接 | [06](06-file-transfers.md) [版本、拒绝与绑定属性](../../../../../../../../plugins/ssh/test/file-properties.engine.test.ts)。Lead 重跑 [H6.3 版本冲突保留草稿、H7.1–2 链接逃逸](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts)。OpenSSH 服务端 rename 一致性为未验证（用户自测）。 |
| D05 | Desktop、Web、Engine、CLI 文件来源 | [06](06-file-transfers.md) [09](09-client-journey.md) [客户端路径与 Engine 边界](../../../../../../../../apps/cli/test/ssh-client-files.test.ts)。Lead 重跑 [D01 D04 D05 获邀 Web 文件及取消](../../../../../../../../tests/e2e/ssh/client-files.spec.ts)、[B02 F06 F08 获邀 Web 四跳主线](../../../../../../../../tests/e2e/ssh/invited-journey.spec.ts) 和 [CLI、HTTP MCP manages SSH authentication, transfers and versioned route edits](../../../../../../../../tests/e2e/ssh/entry-parity.spec.ts)。Windows/macOS 原生选择器和物理异机为未验证（用户自测）。 |
| D06 | SFTP 禁用、SCP 与 sudo 各自限制 | [06](06-file-transfers.md) [无 SFTP 的 SCP 夹具](../../../../../../../../plugins/ssh/test/scp-download.test.ts)。Lead 重跑 [A09 SCP 回退和实际 sudo SFTP](../../../../../../../../tests/e2e/ssh/file-properties.spec.ts)。真实服务端能力和权限为未验证（用户自测）。 |
| E01 | 四种转发实际拨流，显示监听设备及端口 | [07](07-tunnel-rules.md) [09](09-client-journey.md) [四跳四模式实时数据](../../../../../../../../plugins/ssh/test/forwarding.engine.test.ts) [真实 CLI/MCP 协议四跳夹具](../../../../../../../../apps/cli/test/ssh-client-journey.test.ts)。Lead 重跑 [A10 四模式交换字节并回收监听](../../../../../../../../tests/e2e/ssh/forwarding.spec.ts) 与 [B02 F06 F08 获邀 Web 四跳主线](../../../../../../../../tests/e2e/ssh/invited-journey.spec.ts)。真实远端绑定策略为未验证（用户自测）。 |
| E02 | 固定/自动端口冲突、拒绝和重复启动 | [07](07-tunnel-rules.md) [端口冲突、拒绝、分配与去重](../../../../../../../../plugins/ssh/test/forwarding.engine.test.ts) [真实 CLI/MCP 协议四跳夹具](../../../../../../../../apps/cli/test/ssh-client-journey.test.ts)。Lead 重跑 [A10 四模式交换字节并回收监听](../../../../../../../../tests/e2e/ssh/forwarding.spec.ts)。 |
| E03 | 保存不启动、改/删/停收回且保持停止 | [07](07-tunnel-rules.md) [持久化与运行生命周期](../../../../../../../../plugins/ssh/test/forwarding.engine.test.ts)。Lead 重跑 [A10 四模式交换字节并回收监听](../../../../../../../../tests/e2e/ssh/forwarding.spec.ts) 与 [H12.1 停用插件、切换 Vault 与异常退出](../../../../../../../../tests/e2e/ssh/lifecycle.spec.ts)。 |
| E04 | Remote 监听、取消和在途流处理 | [07](07-tunnel-rules.md) [Remote 延迟确认与 unforward](../../../../../../../../plugins/ssh/test/forwarding.engine.test.ts)。Lead 重跑 [A10 四模式交换字节并回收监听](../../../../../../../../tests/e2e/ssh/forwarding.spec.ts)。真实 OpenSSH GatewayPorts 为未验证（用户自测）。 |
| E05 | SOCKS/CONNECT 解析、超时和背压 | [07](07-tunnel-rules.md) [四类运行、慢流和监听边界](../../../../../../../../plugins/ssh/test/forwarding.engine.test.ts)。Lead 重跑 [A10 四模式交换字节并回收监听](../../../../../../../../tests/e2e/ssh/forwarding.spec.ts)；协议边界见 07 的定向测试。 |
| E06 | 断线恢复绑定原路由、计划由 Automations 管理 | [07](07-tunnel-rules.md) [Automations 管理恢复计划且不重复监听](../../../../../../../../plugins/ssh/test/forwarding.engine.test.ts)。Lead 重跑 [A10 四模式交换字节并回收监听](../../../../../../../../tests/e2e/ssh/forwarding.spec.ts) 和 [H10.2 重连状态](../../../../../../../../tests/e2e/ssh/settings.spec.ts)。 |
| F01 | 受授予 CLI 从空配置完成四跳 | [08](08-management-grants.md) [09](09-client-journey.md) [真实 CLI/MCP 协议四跳夹具](../../../../../../../../apps/cli/test/ssh-client-journey.test.ts) 的 CLI 用例。Lead 重跑 [CLI、HTTP MCP manages SSH authentication, transfers and versioned route edits](../../../../../../../../tests/e2e/ssh/entry-parity.spec.ts) 中 CLI。真实远程和未安装构件的环境为未验证（用户自测）。 |
| F02 | 真实 MCP SDK 完成同一流程 | [08](08-management-grants.md) [09](09-client-journey.md) [真实 CLI/MCP 协议四跳夹具](../../../../../../../../apps/cli/test/ssh-client-journey.test.ts) 的 MCP 用例。Lead 重跑 [CLI、HTTP MCP manages SSH authentication, transfers and versioned route edits](../../../../../../../../tests/e2e/ssh/entry-parity.spec.ts) 中 HTTP MCP。真实远程为未验证（用户自测）。 |
| F03 | 旧令牌、未授权端点与其它主体隔离 | [08](08-management-grants.md) [外部资源、输入绑定与所有者](../../../../../../../../plugins/ssh/test/public-resources.engine.test.ts) [既有与新授予凭据对照](../../../../../../../../plugins/ssh/test/domain-exposure.engine.test.ts)。Lead 重跑 [到期管理授权、拒绝过期草稿和撤销恢复](../../../../../../../../tests/e2e/ssh/management-grants.spec.ts) 和 [CLI、HTTP MCP isolates SSH terminals, files, imports and forwarded listeners](../../../../../../../../tests/e2e/ssh/owned.spec.ts)。 |
| F04 | 撤权、关闭工具及插件后旧会话失效 | [08](08-management-grants.md) [09](09-client-journey.md) [外部资源、输入绑定与所有者](../../../../../../../../plugins/ssh/test/public-resources.engine.test.ts) [真实 CLI/MCP 协议四跳夹具](../../../../../../../../apps/cli/test/ssh-client-journey.test.ts)。Lead 重跑 [到期管理授权、拒绝过期草稿和撤销恢复](../../../../../../../../tests/e2e/ssh/management-grants.spec.ts)、[CLI、HTTP MCP isolates SSH terminals, files, imports and forwarded listeners](../../../../../../../../tests/e2e/ssh/owned.spec.ts) 与 [H12.1 停用插件、切换 Vault 与异常退出](../../../../../../../../tests/e2e/ssh/lifecycle.spec.ts)。 |
| F05 | Exec unknown、取消和输出游标 | [02](02-independent-runtime.md) [断线终态、可取消与有界输出](../../../../../../../../plugins/ssh/test/manager.test.ts)。Lead 重跑 [Agent 停用时 Exec unknown](../../../../../../../../tests/e2e/ssh/independent-runtime.spec.ts)、[CLI、HTTP MCP manages SSH authentication, transfers and versioned route edits](../../../../../../../../tests/e2e/ssh/entry-parity.spec.ts)。 |
| F06 | UI 和外部客户端共用修订及执行器 | [04](04-password-route.md) [09](09-client-journey.md) [真实 Web 会话和跨入口冲突](../../../../../../../../plugins/ssh/test/web-journey.engine.test.ts)。Lead 重跑 [B02 F06 F08 获邀 Web 四跳主线](../../../../../../../../tests/e2e/ssh/invited-journey.spec.ts) 与 [CLI、HTTP MCP manages SSH authentication, transfers and versioned route edits](../../../../../../../../tests/e2e/ssh/entry-parity.spec.ts)。 |
| F07 | 跨文件系统 CLI，MCP 分块及路径保护 | [06](06-file-transfers.md) [09](09-client-journey.md) [两个独立目录、CLI 子进程和真实 MCP 双向校验](../../../../../../../../apps/cli/test/ssh-client-files.test.ts)。Lead 重跑 [CLI、HTTP MCP manages SSH authentication, transfers and versioned route edits](../../../../../../../../tests/e2e/ssh/entry-parity.spec.ts) 与 [CLI、HTTP MCP isolates SSH terminals, files, imports and forwarded listeners](../../../../../../../../tests/e2e/ssh/owned.spec.ts)。独立物理卷/异机为未验证（用户自测）。 |
| F08 | 获邀 Web 四跳、文件与 Engine 监听、多域策略 | [08](08-management-grants.md) [09](09-client-journey.md) [Cookie、WebSocket、SFTP 及监听夹具](../../../../../../../../plugins/ssh/test/web-journey.engine.test.ts)。Lead 重跑 [B02 F06 F08 获邀 Web 四跳主线](../../../../../../../../tests/e2e/ssh/invited-journey.spec.ts)、[D01 D04 D05 获邀 Web 文件及取消](../../../../../../../../tests/e2e/ssh/client-files.spec.ts) 与 [SSH host grants are editable from desktop and invited browser workbenches](../../../../../../../../tests/e2e/ssh/settings.spec.ts)。 |
| G01 | 大或超长 Exec 的 UTF-8 与有界保留 | [02](02-independent-runtime.md) [两条输出流和有界 UTF-8 帧](../../../../../../../../plugins/ssh/test/manager.test.ts) [本票 fake 试跑](../../../../../../../../plugins/ssh/test/candidate-perf.engine.test.ts)。Lead 重跑 [有界 Exec 并显示未知终态](../../../../../../../../tests/e2e/ssh/independent-runtime.spec.ts)，正式 64 MiB 由 [同条件复测](../../../../../../../../scripts/measure-ssh-workbench.mjs) 采样。 |
| G02 | 背压、迟到 ACK、慢观察者不拖累控制 | [05](05-terminal-workspace.md) [控制/观察切换与慢终端](../../../../../../../../plugins/ssh/test/terminal-runtime.test.ts) [共享终端 SSH/HomeCLI 回归](../../../../../../../../packages/ui/test/terminal-view.test.tsx)。Lead 重跑 [A06 隐藏及恢复分栏](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts) 并按 [同条件复测](../../../../../../../../scripts/measure-ssh-workbench.mjs) 复测。 |
| G03 | 大文件、大目录、并发 Pane 的 RSS/响应/吞吐 | [01](01-baseline.md) [同条件复测](../../../../../../../../scripts/measure-ssh-workbench.mjs) [本票 fake 试跑](../../../../../../../../plugins/ssh/test/candidate-perf.engine.test.ts)。夹具证明驱动可执行。正式参数、数据与同条件对照由 Lead 采集，真实 OpenSSH 四节点为未验证（用户自测）。 |
| G04 | 启停、插件/Vault 回收及无关资源继续可用 | [02](02-independent-runtime.md) [07](07-tunnel-rules.md) [本票 fake 试跑](../../../../../../../../plugins/ssh/test/candidate-perf.engine.test.ts) [监控与 Automations 回归](../../../../../../../../plugins/ssh/test/monitor.engine.test.ts)。Lead 重跑 [H12.1 停用插件、切换 Vault 与异常退出](../../../../../../../../tests/e2e/ssh/lifecycle.spec.ts) 并在 [同条件复测](../../../../../../../../scripts/measure-ssh-workbench.mjs) 记录实际 socket/监听/子进程。 |
| G05 | 移除旧主机、SFTP、SSH 本机 HC 与旧入口 | [02](02-independent-runtime.md) [旧主机与 SFTP Engine 回归](../../../../../../../../plugins/ssh/test/host-auth.engine.test.ts)。Lead 重跑 [H12.1 旧主机界面与原件用例](../../../../../../../../tests/e2e/ssh/lifecycle.spec.ts) 及 [H12.1 新格式备份恢复及重配设备凭据](../../../../../../../../tests/e2e/ssh/lifecycle.spec.ts)。真实用户资料外部保全与重配为未验证（用户自测）。 |
| G06 | 监控、密钥/证书及共享终端消费者 | [04](04-password-route.md) [05](05-terminal-workspace.md) [监控与 Automations 回归](../../../../../../../../plugins/ssh/test/monitor.engine.test.ts) [共享终端两种协议](../../../../../../../../packages/ui/test/terminal-view.test.tsx)。Lead 重跑 [H9.3、桌面后台面板、独立 Web 与 Docker](../../../../../../../../tests/e2e/ssh/monitoring.spec.ts)、[PuTTY/OpenSSH 及系统 Agent](../../../../../../../../tests/e2e/ssh/trust.spec.ts) 和 [G7.2 HomeCLI Web 观察与接管](../../../../../../../../tests/e2e/workflows/web-terminal-widgets.spec.ts)。真实密钥、主机、Docker 环境为未验证（用户自测）。 |
| G07 | 同一候选的四入口、来源、帮助及平台覆盖 | [01](01-baseline.md) [03](03-experience-prototype.md) [09](09-client-journey.md) [台账](../../../../../../../../docs/upstream/ledger.md) [第三方声明](../../../../../../../../THIRD_PARTY_NOTICES.md) [MCP](../../../../../../../../docs/mcp.md)。Lead 冻结 SHA，串行 Desktop、独立 Web、CLI、MCP 与标准验收。三平台安装包、Windows/macOS 与真实服务为未验证（用户自测）。 |

### Lead 定向 Playwright

- `tests/e2e/ssh/lifecycle.spec.ts`
  - H12.1 旧主机保留原件且不会显示在 SSH 工作台
  - H12.1 新格式备份恢复主机和跳板路由，重配设备凭据后可连接
  - H12.1 停用插件回收活跃 SSH 对象并拒绝旧代答复
  - H12.1 切换 Vault回收活跃 SSH 对象并拒绝旧代答复
  - H12.1 Engine 异常退出释放转发并留下唯一传输终态，原工作区可重新连接
- `tests/e2e/ssh/independent-runtime.spec.ts`
  - SSH 工作台在 Agent 停用时运行有界 Exec 并显示未知终态
- `tests/e2e/ssh/remaining.spec.ts`
  - H5.2 终端工具栏移动与设备偏好不重连，纵向按同目标分组
- `tests/e2e/ssh/workbench-baseline.spec.ts`
  - SSH Engine 从空配置逐跳连接四个隔离夹具并回收连接
- `tests/e2e/ssh/monitoring.spec.ts`
  - H9.3 原生服务器工具复用原窗口并只取消自身查询
  - Workbench monitors a saved panel in the background and controls the active Pane separately
  - A11 独立 Web 查看两个主机的桌面采样，采样控制由桌面管理
  - A11 native server tools keep the original shell and query the actual Docker socket
- `tests/e2e/workflows/web-terminal-widgets.spec.ts`
  - G7.2 同包 Web Agent 观察、接管并刷新原 shell 会话
- `tests/e2e/agents/homecli-terminal-canvas.spec.ts`
  - #19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次
  - #19 08 批量关闭只弹一次，安全焦点和取消返回后可收起视图
- `tests/e2e/ssh/host-records.spec.ts`
  - A01 SSH 主机目录在桌面和 Web 按账号标签筛选，网格保留选区并移动所选
  - A01 SSH 目录右键保留选区，手动排序与部分删除可回读
  - B04 B05 更换共享跳板先列出目标、工作区模板和规则
  - SSH 保存版本、保持编辑失败草稿、复制与显式修改认证补丁
- `tests/e2e/ssh/trust.spec.ts`
  - A01 PuTTY v2, encrypted PuTTY v3 and OpenSSH keys connect after desktop trust
  - A01 desktop SSH agent authenticates with its isolated system socket
  - A03 快连空密码在核对指纹后询问，结束时回收临时终端及连接
  - B01 B03 B04 四跳连接分别核对指纹及 C 的两轮回答，断开清理所有跳点
- `tests/e2e/ssh/forwarding.spec.ts`
  - A10 Workbench forwards bytes in all four modes and releases each loopback listener
- `tests/e2e/ssh/client-files.spec.ts`
  - D01 D04 D05 Web 从客户端分块上传和下载，保留同名远端原件
- `tests/e2e/ssh/invited-journey.spec.ts`
  - B02 F06 F08 获邀 Web 从空配置连接四跳，核对冲突和客户端文件边界
- `tests/e2e/ssh/entry-parity.spec.ts`
  - CLI manages SSH authentication, transfers and versioned route edits
  - HTTP MCP manages SSH authentication, transfers and versioned route edits
- `tests/e2e/ssh/owned.spec.ts`
  - CLI isolates SSH terminals, files, imports and forwarded listeners
  - HTTP MCP isolates SSH terminals, files, imports and forwarded listeners

### 同一候选登记

| 入口或环境 | 状态 |
| --- | --- |
| Linux Desktop | Lead 在整合 SHA 运行定向 E2E 和整体验收。 |
| Linux 独立获邀 Web | Lead 验证实际浏览器、文件及策略结果。 |
| Linux CLI | 本票已跑隔离夹具，Lead 在整合 SHA 重跑。 |
| Linux HTTP MCP | 本票已跑真实 SDK 和隔离夹具，Lead 在整合 SHA 重跑。 |
| 正式 RSS、输入、吞吐和重复回收 | Lead 采集基线和候选。fake 结果用于核对驱动。 |
| 真实主机、真实密钥、OpenSSH 四节点网络、真实远程机器、物理异机文件系统 | 未验证（用户自测）。 |
| Windows、macOS，以及 Linux x64、Windows x64、macOS arm64 release 安装包 | 未验证（用户自测）。 |

### 第三轮审查复核（task07）

实施提交 `7d1baf0448eaec173c2b9b615d7914bece32e9fd`。并发阶段沿用 SSH 插件的 `socks` 客户端，终端实际收到至少 4096 字节负载后，向 Engine 的 SOCKS5 监听发送 CONNECT，经 D 把 32 字节随机挑战送达夹具服务。夹具回应 `HUHU-PROBE:` 加挑战原文后关闭连接。采样器逐字节核对 43 字节回执，记录请求和回执的 SHA-256，并要求回执早于终端结束标记。回环端口启停仍使用原 TCP 监听检查。

在基线与候选的采样 JSON 加同一 `forwardTarget` 对象，含 D 可达的 `host` 和 `port`。专用应答端读满 32 字节后回送上述前缀和原文，再关闭连接。保持同一端点和相同路由条件，`--compare` 会比较配置条件并列出两侧探针结果。

Linux 四跳 fake 验证目标只由 D 映射到 Unix socket，核对目的端收到的挑战、两份摘要和压力窗口中的回执。1 次试跑中回执在终端送出结束标记前返回，样本只用于确认脚本可用。

- `HUHU_SSH_PERF_TEST_LOG=<采样 JSON 路径> pnpm exec vitest run plugins/ssh/test/candidate-perf.engine.test.ts`，1 通过。[review03-perf-final.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-perf-final.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[review03-ssh-typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-ssh-typecheck.log)

原脚本只报告监听端口，新增断言在修复前失败。[review03-perf-red.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-perf-red.log) · [包含 32 字节载荷和 43 字节回执的采样](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-perf-final.json)

同一候选的正式延迟、吞吐、RSS 和真实 OpenSSH 四节点网络仍待采集。真实 SSH、Windows/macOS 和发布包为未验证（用户自测）。

### 第五批整合 E2E 失败复核（task08）

**实施完成，待 Lead 在同一候选验收。** 修复提交 `5dd7e9520007a16cd42db31d82fb4abba21eaff2`。逐项核对 Lead 在 `main@7eff73d3` 记录的 9 个失败用例。下载沿用 Workbench `EngineClient` 和原传输的会话与取消接口。转发下拉框复用 Huhu 的 Field。其余场景按当前规格修正测试前提或定位，保留业务断言。

| 上轮日志 | 定位与本轮处理 | Lead 复跑 |
|---|---|---|
| [e2e-5-8.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-8.log) | 测试点击已被环路校验禁用的保存按钮，尚未进入删除流程。现在检查即时环路提示、保存禁用和原路由，再执行引用编辑、解绑、取消与删除。 | `tests/e2e/ssh/host-records.spec.ts` · SSH 删除前列出引用并进入编辑，解绑后可取消或确认删除 |
| [e2e-5-11.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-11.log) | 两个显式打开的 FileSession 持有各自连接。关闭第一个运行后验证其文件会话仍可读，关闭该文件会话后验证仅一条连接释放，第二个运行和文件会话仍可用。 | `tests/e2e/workflows/ssh-workspaces.spec.ts` · A12 disabling connection sharing isolates same-host workspace shells |
| [e2e-5-12.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-12.log) | 保存前修改用户名会把草稿测试标为过期。断言完整的重测提示和零主机、零 Shell、零连接。 | `tests/e2e/ssh/remaining.spec.ts` · SSH 密钥库生成公开摘要，草稿测试可达后由字段修改清除 |
| [e2e-5-12.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-12.log) | 停用跳板后，直连的主机指纹作用域不同。用夹具指纹确认直连的第 0 跳，验证直连路径、旧 Shell 绑定及重新启用后的跳板链。 | `tests/e2e/ssh/remaining.spec.ts` · H3.2 路由页批量关联、覆盖与启停，旧 Shell 保留原连接路径 |
| [e2e-5-12.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-12.log) | 共享 TabStrip 用 `aria-owns` 将语义 Tablist 与同级按钮关联。测试在工作区内定位实际 Tab 和组标题，继续验证方向、键盘焦点、会话不重连、折叠组全部关闭。 | `tests/e2e/ssh/remaining.spec.ts` · H5.2 终端工具栏移动与设备偏好不重连，纵向按同目标分组 |
| [e2e-5-13.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-13.log) | 快照中的下载警报为「写入与执行类能力必须提供 idempotencyKey」。`acb06e3b` 已补整文件校验，但分页客户端仍漏 `write: true`。本轮修复幂等键生成，保留原取消信号与单一 FileSession。浏览器用例检查中文下载文件名、精确字节、跨标签进度、取消和同长度内容变更拦截。 | `tests/e2e/ssh/client-files.spec.ts` · D01 D04 D05 Web 从客户端分块上传和下载，保留同名远端原件 |
| [e2e-5-14.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-14.log) | 隐式标签中继下拉框的选项文字含「SSH 主机」。主机、转发模式和中继改用共享 Field 与显式标签，测试精确选择每个下拉框并继续验证获邀 Web 四跳、冲突、文件边界和监听。 | `tests/e2e/ssh/invited-journey.spec.ts` · B02 F06 F08 获邀 Web 从空配置连接四跳，核对冲突和客户端文件边界 |
| [e2e-5-16.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-16.log) | 远端监听已经返回服务端确认的 `port`。固定端口场景同时精确核对 `requestedPort` 与 `port`，保留 TCP 握手、归属隔离和撤销检查。 | `tests/e2e/ssh/owned.spec.ts` · CLI isolates SSH terminals, files, imports and forwarded listeners ｜ HTTP MCP isolates SSH terminals, files, imports and forwarded listeners |

修复前，新增获邀 Web 夹具使用实际 `EngineClient` 和邀请会话请求首块，停在 0 字节并进入失败状态。上轮页面快照记录引擎拒绝原因。修复后同一夹具经四跳读取 256 KiB 和 44 KiB 两页，核对全部字节并关闭浏览器写入器。原有夹具继续验证单一 SFTP 通道、取消回收及同大小同秒级修改时间的内容变更。 [修复前夹具日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-web-journey-before.log) · [第五批下载快照](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/results/e2e-5-13/ssh-client-files-D01-D04-D05-Web-从客户端分块上传和下载，保留同名远端原件/error-context.md:137)

Linux 验证按文件和包串行持 `/home/wta/projects/huhu/temp/dev/verify.lock`，使用 Node 24.22.1。

- `pnpm exec vitest run plugins/ssh/test/web-journey.engine.test.ts`，1 通过。[原始日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-web-journey.log)
- `pnpm exec vitest run plugins/ssh/test/manager.test.ts`，37 通过。[原始日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-manager.log)
- `pnpm exec vitest run plugins/ssh/test/route-edits.test.ts`，9 通过。[原始日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-route-edits.log)
- `pnpm exec vitest run plugins/ssh/test/draft-and-keys.test.ts`，13 通过。[原始日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-draft-and-keys.log)
- `pnpm exec vitest run plugins/ssh/test/forwarding.engine.test.ts`，8 通过。[原始日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-forwarding.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[原始日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-ssh-typecheck.log)

本轮 Linux Playwright 和真实浏览器保存选择器待 Lead 验收。真实 SSH 主机和密钥、真实远程机器、Windows/macOS 与 release 打包为未验证（用户自测）。

### 全量 Vitest 与静态检查回归（t246 task01）

**实施完成，待 Lead 在整合候选验收。** 从 `6c19d729` 快进到 `0babd8fe`。Lead 全量日志中的七个失败均可逐文件复现。[全量原始日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/final-vitest.log)

- Vault 包导出对 Mail 和 SSH 的便携定义校验摘要。知识库的分享筛选原先排除了整个模块凭据目录，造成这些文件未入包。Engine 现在用同一组精确路径配置知识库筛选和外部包选择，再逐项校验摘要。CLI 和 HTTP MCP 的夹具验证恢复账号、SSH 主机、受管邮件附件与 Safe，且导出不包含设备秘密和未列入的模块文件。
- SSH 能力目录逐名核对新增的七个快连和四个分块上传能力，继续断言默认关闭。密码测试验证 Web 拒绝 Engine 本机身份文件，且拒绝后主机目录只有原记录。既有获邀 Web 四跳夹具验证浏览器可以保存密码主机。
- 转发夹具先删除转发规则，再移除引用的主机。只修清理后，两条用例从 `ssh.hosts.remove: INVALID_INPUT` 定位到创建规则需要管理授权。用例继续验证授权路由内可重放休眠规则的重命名和删除、运行中拒绝，以及授权收回后的行为。[只修清理后的诊断日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-probe-ssh-resources.log)
- Versioning 补配用例精确断言持久化的四个默认排除目录，同时核对补配前零联网、Safe 原件和补配后只恢复一次同步。SSH 另删除三处无用导入和两处多余展开。沿用 Huhu 的描述符、备份快照、路由守卫和现有测试夹具。

修复提交 `92bfc0245eb8ee88c74675711c238b559dc43a6c`、`155a81f7c77aaafd89c50b9c68cf57710572b3b8`、`537d67d74fa942eb10f17c92a3a6e4ea4f293e1b`。下列命令以 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run` 为前缀，逐文件执行。

| Vitest 路径与筛选 | 修复前 | 修复后 |
| --- | --- | --- |
| `plugins/ssh/test/domain-exposure.engine.test.ts` | [2 失败，1 通过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-before-ssh-exposure.log) | [3 通过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-exposure.log) |
| `plugins/ssh/test/host-auth.engine.test.ts` | [1 失败，10 通过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-before-ssh-auth.log) | [11 通过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-auth.log) |
| `plugins/ssh/test/public-resources.engine.test.ts -t 'scopes forwarding reads and dormant configuration edits to current authorized routes'` | [2 失败，63 项按名称跳过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-before-ssh-resources.log) | [2 通过，63 项按名称跳过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-resources.log) |
| `plugins/mail/test/tool-exposure.test.ts` | [2 失败，3 通过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-before-mail.log) | [5 通过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-mail.log) |
| `plugins/versioning/test/remote-auth.engine.test.ts` | [1 失败，5 通过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-before-versioning.log) | [6 通过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-versioning.log) |


- `pnpm exec vitest run plugins/ssh/test/web-journey.engine.test.ts`，[1 通过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-web.log)。
- `pnpm exec vitest run plugins/ssh/test/forwarding.engine.test.ts -t 'Automations manages a tunnel plan and recovers only an interrupted listener'`，[1 通过，7 项按名称跳过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-forwarding.log)。
- `pnpm exec vitest run plugins/ssh/test/terminal-runtime.test.ts`，[5 通过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-terminal.log)。
- `pnpm exec vitest run plugins/notes/test/knowledge-vault-purpose.engine.test.ts`，[2 通过](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-notes-export.log)。
- `pnpm --filter @huhu/engine run typecheck`，[0 错误](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-engine-types.log)。
- `pnpm --filter @huhu/plugin-notes run typecheck`，[0 错误](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-notes-types.log)。
- `pnpm --filter @huhu/plugin-ssh run typecheck`，[0 错误](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-types.log)。
- `pnpm --filter @huhu/plugin-versioning run typecheck`，[0 错误](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-versioning-types.log)。
- `pnpm exec oxlint -c oxlint.json` 检查本轮 11 个 TypeScript 改动文件，退出码 0。 `git diff --check` 通过。[定向 Oxlint 日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-oxlint.log)

Lead 在整合候选上复查现有 Playwright 用例。

- `tests/e2e/ssh/lifecycle.spec.ts` · H12.1 新格式备份恢复主机和跳板路由，重配设备凭据后可连接
- `tests/e2e/ssh/invited-journey.spec.ts` · B02 F06 F08 获邀 Web 从空配置连接四跳，核对冲突和客户端文件边界

全量 Vitest、全仓 lint（含 Stylelint 和 CSS 检查）、Knip、整合候选的 Playwright 与 44 项签收由 Lead 完成。Windows、macOS、真实 SSH 主机与密钥、真实远程机器、release 打包为未验证（用户自测）。

### SSH 模板预览类名检查（t246 task02）

**实施完成，待 Lead 验收。** `wave/remote` 快进到候选 `90936598`。运行视图接入 Huhu 共享 TabStrip 时，`def1a3c1` 删除了原 `ssh-workspace-tabstrip` 选择器。修复提交 `50ca318001eafaee2de508c3272ce73419085564` 移除模板预览中的唯一残留引用。[模板预览组件](../../../../../../../../plugins/ssh/src/ui/WorkspaceLayout.tsx)

- `node scripts/check-css-classes.mjs` 修复前报 36 项，修复后报 35 项。逐条对照确认只有本票对应的诊断消失。[修复前](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-task02-css-before.log) · [修复后](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-task02-css-after.log)
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/ssh/test/workspace-device-layout.test.ts`，11 通过。[单测日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-task02-workspace-test.log)
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。`git diff --check` 通过。[类型检查日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-task02-ssh-typecheck.log)

Lead 候选验收入口为 `tests/e2e/workflows/ssh-workspaces.spec.ts` · H4.1 工作区模板保存顺序与自定义布局，跨应用重开并删除。Windows、macOS、真实 SSH 主机与密钥、真实远程机器和 release 打包为未验证（用户自测）。

### 最终候选的四个 SSH Playwright 用例（t247 task01）

**实施完成，待 Lead 验收。** 以 `main@cc6b4b6f` 为基线。修复提交 `d119476628c74a1e10a4a553849cee703be3ce4e`。四例的首个失败均为 Playwright 预期过期。此次沿用现有的 SSH 状态栏、原生表单校验及获邀 Web 入口。[SSH 规格 §1、§2、§5](../spec.md) · [确认原型](../prototype-review.md)

| Lead 复跑入口及用例 | 失败观察与本轮调整 |
| --- | --- |
| `tests/e2e/shell.spec.ts` · 远程连接：使用模块密码完成指纹确认、Exec、交互终端和 SFTP | 标准输出已有「来自远端」。依规格 §2 在独立的状态区精确核对「退出码 0」，继续核对指纹落盘、交互回显、SFTP 预览和上传后的远端内容。[原始日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-root-1.log#L239) |
| `tests/e2e/ssh/import.spec.ts` · SSH Web 入口可查看已保存主机和分组，导入入口仅出现在桌面 | 桌面已完成导入，Web 已显示同一主机及分组，随后旧断言发现 Web 有新增按钮。依规格 §5 及既有获邀 Web 管理流程，断言新建与编辑可见。继续核对导入、复制和删除入口在 Web 缺席。[原始日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-ssh-1.log#L32) |
| `tests/e2e/workflows/acceptance.spec.ts` · ACC-SH-04 远程连接：编辑主机、从已有主机里按顺序选跳板；跳板链不能形成循环 | 首次保存并显示有效路径，反向建环后点击已禁用的保存按钮超时。依规格 §1 和确认原型的路由规则，核对即时环路提示、两个保存操作均禁用，以及原直接跳板仍为空。[原始日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-workflows-1.log#L131) |
| `tests/e2e/workflows/acceptance.spec.ts` · 远程连接：认证方式可选 密码 / SSH 私钥 / 系统 ssh-agent；选 ssh-agent 不需要保险箱与口令 | 默认密码留空时可保存，提示连接时输入。空私钥由浏览器在提交时拦截，测试点击保存后核对焦点与零主机写入。随后在 Safe 未初始化、无密码或私钥口令字段时，核对 agent 主机成功保存且认证方式为 `agent`。[原始日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-workflows-1.log#L242) |

Linux 本机在 Node 24.22.1 下逐文件持锁验证。命令前缀为 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run`。

- `plugins/ssh/test/manager.test.ts`，37 通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-manager.log)
- `plugins/ssh/test/host-import.test.ts`，11 通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-host-import.log)
- `plugins/ssh/test/route-edits.test.ts`，9 通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-route-edits.log)
- `plugins/ssh/test/host-auth.engine.test.ts`，11 通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-host-auth.engine.log)

`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-ssh run typecheck` 通过。三份变更的 spec 通过定向 Oxlint 和 Oxfmt，提交通过 `git diff --check`。[类型检查日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-ssh-typecheck.log)

上述四个 Playwright 用例与最终候选整体验收由 Lead 复跑。本轮未测 Windows、macOS、真实 SSH 主机与密钥、真实远程机器及 release 安装包，按批次约定登记为未验证（用户自测）。

#### Lead 复跑 `70102ff1` 后的认证表单调整

Lead 复跑的四个 SSH 用例中，Exec/SFTP、Web 导入入口和跳板环路三例通过。认证用例在默认密码已选中、输入框为空时，等不到提示文字可见。[复跑日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c3-e2e-rest.log)

共享样式将 `.hu-field-description` 设为 `display: none`。主机编辑器仍渲染提示，密码输入框以 `aria-describedby` 引用。规格 §1 要求连接时补输口令，确认原型允许保存时选择「暂不设置」。本轮断言密码输入框可留空、可访问描述与保存入口可用，并保留空私钥拦截与 agent 保存读回。[共享样式](../../../../../../../../packages/ui/src/styles/components/core.css) · [主机编辑器](../../../../../../../../plugins/ssh/src/ui/HostEditorDialog.tsx) · [W3C 可访问描述计算规则](https://www.w3.org/TR/accname-1.2/#computation-steps)

Linux 定向执行 `plugins/ssh/test/host-auth.engine.test.ts` 内空密码及隔离 ssh-agent 两例，2 通过、9 项按名称跳过。该 spec 的 Oxlint、Oxfmt 及 `git diff --check` 通过。认证表单 Playwright 用例待 Lead 在新候选上复跑。[定向单测日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-c3-host-auth.log)

## Lead 验收

**Linux 整合候选通过；真实 OpenSSH 四节点性能对比与三平台安装包待用户自测**（2026-12-01，Lead）`main@544b6629` 统一候选：静态/类型/构建/全量 Vitest（2783/2783）与 Vendor（9148/9148）全通过；E2E 覆盖全部 SSH spec（`c2-e2e-ssh-1.log` 59 passed + `import.spec.ts` 于 `c3-e2e-rest.log` 通过、`c2-e2e-ssh-2.log` 12/12 passed、`c12-e2e-combined.log` 无 HC 独立运行通过、`c12-e2e-grants.log` 授权通过、`u09c-8.log` SSH 矩阵 18/18 通过），四跳 fake 性能驱动与 SOCKS 探针通过（`candidate-perf.engine.test.ts`）。未验证（用户自测）：真实 OpenSSH 四节点网络与基线/候选正式性能对照、真实主机与密钥/证书、Windows x64 / macOS arm64 / Linux x64 release 安装包及真实用户旧资料外部保全。
