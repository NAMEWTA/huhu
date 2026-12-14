# 11 按同一候选完成跨入口、平台和性能验收验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/11-candidate.md)

## 实施记录

**实施完成，待 Lead 在同一候选签收。** 下表引用各票已记录的阶段证据。表中的 E2E 名和实机检查项是本次整合候选的运行入口。

### §13.1 安装与宿主（7 项）

| 项 | 判据 | 阶段证据与同候选复验 |
| --- | --- | --- |
| 1 | 已装 HC，桌面 PATH 不完整时仍发现现有安装 | [03](03-host-runtime.md) `hc-host-runtime.test.ts` 覆盖发现路径及管理器所有权。Lead 用候选 GUI 从不完整 PATH 进入并记录 executable 来源与安装次数。 |
| 2 | 缺 HC 第一次进入、安装进度、取消、失败重试 | [03](03-host-runtime.md) 有隔离 HOME 的官方安装记录和取消、重试用例。Lead 在 Linux 候选以空安装目录复跑。Windows/macOS 及安装包未验证（用户自测）。 |
| 3 | 不可达、权限不足、中断、损坏、同名、多个候选及管理器安装 | [03](03-host-runtime.md) `hc-host-runtime.test.ts` 和候选缺失/重试流程。Lead 对照状态、错误与后续动作逐项检查，故障实机结果待填。 |
| 4 | 已装离线可用，打开 Vault/只读目录/停用均无安装 | [03](03-host-runtime.md) 的只读与停用验证、[10](10-cutover.md) 的冷导出和工具目录。Lead 在隔离网络下复验实际工作台。 |
| 5 | 并行准备只有一次安装，退出回收安装进程 | [03](03-host-runtime.md) 官方安装并发夹具。按现行 SSH 独立规格，SSH 侧验缺 HC 时可远程工作，见 [批次反向半程](../../feature_2026-11-30-issue-20-ssh-workbench/evidences/10-candidate.md)。Lead 核对进程和锁。 |
| 6 | 分辨 executable、daemon、generation，更新保留运行 | [03](03-host-runtime.md) 更新目标、单飞、代次和借用验证。Lead 核对候选更新前后原终端 PID 与输出。真远程更新未验证（用户自测）。 |
| 7 | 安装包与构建不携带随包 HC | [03](03-host-runtime.md) 删除资源链路，[10](10-cutover.md) 同批切换路径。Lead 静态检查 Linux 候选包内目录、帮助和 notices。安装包未验证（用户自测）。 |

### §13.2 远程与隔离（9 项）

| 项 | 判据 | 阶段证据与同候选复验 |
| --- | --- | --- |
| 1 | 本机及双机工作区、CLI、Shell/Agent、观察、输入、中断、关闭 | [02](02-remote-transport.md)、[04](04-target-workspaces.md)、[08](08-terminal-canvas.md)。Lead 用 `homecli-candidate.spec.ts` 连贯启动双 Agent 并重挂，另跑 `homecli-machines.spec.ts` 的 Shell 和真实终端测试。真实远程 HC machine 未验证（用户自测）。 |
| 2 | 重名 cwd、裸终端、原生 ID 不串布局、输入和 Task | [01](01-baseline.md) 固定对象键，[04](04-target-workspaces.md)、[05](05-native-history.md)、[06](06-controlled-runs.md) 分别证明布局、历史与 attempt。双机 E2E 核对同 cwd、同裸地址与同原生 ID。 |
| 3 | cwd、files、Git、history 在选定目标执行，失败无本机回退 | [04](04-target-workspaces.md) `target-workspaces.test.ts` 和 [05](05-native-history.md) `history-evidence-window.test.ts`。Lead 复跑 `homecli-machines.spec.ts` 的同路径双机预览、提交与历史用例。真实远端未验证（用户自测）。 |
| 4 | SSH 来源、密钥、信任库、多跳和认证变化 | 原 Issue 共享 SSH 插件凭据方案由[现行决定](../decisions.md#2026-11-30-用户决定homecli-远程机器与-ssh-插件分开)替换为 HC 官方 machine、宿主 OpenSSH 或 `--via`。[02](02-remote-transport.md) 覆盖 Host、显式目标、协议登录与指纹提示。真实 SSH/密钥及多跳未验证（用户自测）。 |
| 5 | 打包入口、中继字节、退出、背压、取消 | [02](02-remote-transport.md) 的正式 HC 双本机中继、字节/帧与断流夹具。现行走官方 `--via`。Lead 复验新双机用例的 loopback 断流。Windows/macOS、安装包与真实 SSH 未验证（用户自测）。 |
| 6 | 正确目标安装/更新，断开和移除保留运行 | [02](02-remote-transport.md) maintenance 入口与 [04](04-target-workspaces.md) 目标归属。Lead 在隔离 Core 检查断开/移除不杀保留进程。真实机器安装与更新未验证（用户自测）。 |
| 7 | 断网、Engine 重连、HC 更新、重启后维持正确状态和无重放 | [02](02-remote-transport.md)、[03](03-host-runtime.md)、[06](06-controlled-runs.md) 有重挂、重新握手与 uncertain attempt 证据。新双机用例断开 loopback relay 后核对原 PID 和新输入。真实 remote reboot 未验证（用户自测）。 |
| 8 | 借用 Core、SSH 停用独立、跨 Vault 隔离 | [02](02-remote-transport.md) lease、[03](03-host-runtime.md) 停用 homecli 且缺 HC 的 SSH 运行、[08](08-terminal-canvas.md) 布局与身份。Lead 在同批候选运行双机断流半程及 #20 反向半程。 |
| 9 | 不支持的认证、provider 或保护环境准确反馈 | [02](02-remote-transport.md) 的可见登录与失败用例，[06](06-controlled-runs.md) `agent-dispatch-executor.test.ts` 的拒绝和待核对。Lead 覆盖不支持的 provider 及环境授权。真实认证/密钥未验证（用户自测）。 |

### §13.3 交互与终端（9 项）

| 项 | 判据 | 阶段证据与同候选复验 |
| --- | --- | --- |
| 1 | §7 工作台功能逐项 parity | [01](01-baseline.md) 协议映射，[07](07-workbench-prototype.md) 原型走查，[08](08-terminal-canvas.md)、[09](09-workbench-tools.md) 实现证据。Lead 补同状态上游与产品截图、动作和本机与 Web 效果。 |
| 2 | 分栏、跨 Tab、中心、排序、zoom、键盘、Escape 精确落点 | [08](08-terminal-canvas.md) `split-layout.test.ts`、`workspace-canvas.test.tsx` 及 `homecli-terminal-canvas.spec.ts` 两例。Lead 在候选核对真实 xterm 和预览。 |
| 3 | 布局仅变视图，隐藏不抢焦点，恢复尺寸，进程/输入保持身份 | [08](08-terminal-canvas.md) `workspace-lifecycle.test.ts` 和 `terminal-view.test.tsx`，[09](09-workbench-tools.md) 画布使用情况。Lead 复跑 `workbench-baseline.spec.ts`「UX08 实际 PTY 随分栏、视口和字号同步，末行完整可见」。 |
| 4 | 窄容器、800×600、常用窗口、125/150/200% 及跨 DPR | [07](07-workbench-prototype.md)、[09](09-workbench-tools.md) 的原型和 `homecli-workbench-tools.spec.ts` 窄屏档。Lead 补平台、容器宽度、缩放和显示器记录。Windows/macOS 未验证（用户自测）。 |
| 5 | 中文 IME、宽字符、剪贴板、多行、Ctrl+C、alternate screen、scrollback、主题字体 | [08](08-terminal-canvas.md) 共享终端及真实 PTY 入口，[09](09-workbench-tools.md) 内容和粘贴测试。Lead 核对 Linux IME、键位与长滚动实际终端。真实远端及 Windows/macOS 未验证（用户自测）。 |
| 6 | 搜索归属、鼠标模式、链接、拖放与图片粘贴，失败无错路径或回车 | [09](09-workbench-tools.md) `terminal-content.test.ts`、`terminal-paste.test.ts`、窄终端 Playwright 和双机文件入口。真实远端及平台剪贴板未验证（用户自测）。 |
| 7 | 拖动期间窗口/侧栏变化、移出、失焦和取消 | [08](08-terminal-canvas.md) 画布与 Escape 回归。Lead 做实际窗口变更、取消和性能脚本的拖动档，记录尺寸收敛、保存代次与 capture。 |
| 8 | settle、park、keep、分栏关闭、断开/退出、Task 输入与观察者语义 | [01](01-baseline.md) 处置表、[06](06-controlled-runs.md) 输入所有权及 [08](08-terminal-canvas.md) 生命周期。Lead 运行「批量关闭只弹一次」及 Web 观察/接管测试，检查真实终止集合。 |
| 9 | 版本冲突、延迟/过期回调、快速切换保持新目标 | [04](04-target-workspaces.md) 布局 CAS、[08](08-terminal-canvas.md) 当前控制证据、[10](10-cutover.md) 同对象版本冲突和撤权。Lead 用新双机用例切换后重挂，并复验网络故障档。 |

### §13.4 公共能力与跨模块（6 项）

| 项 | 判据 | 阶段证据与同候选复验 |
| --- | --- | --- |
| 1 | Desktop、邀请 Web、CLI、MCP 对象、schema、结果及错误一致 | [10](10-cutover.md) `tool-exposure.test.ts` 四入口实测。Lead 跑 `web-share.spec.ts` 的 #19 10 用例，交叉核对实际 CLI 与 MCP SDK 目录。 |
| 2 | 停用、撤权及旧名称拒绝重试 | [05](05-native-history.md) 来源撤权窗，[10](10-cutover.md) 同意图、Web 会话及旧名回归。Lead 复验真实 SDK 与终端重挂。 |
| 3 | Task 新建/复用/恢复、应答/停止、unknown 与可信回执，同 worker 多任务 | [06](06-controlled-runs.md) `remote-task-dispatch.test.ts`、`agent-dispatch-executor.test.ts`；Lead 跑 `task-journey.spec.ts` 中 T7.2 AU13、停用仍收尾，以及 supported provider 的 `external-agent-desktop.spec.ts`。真实远端原生受理未验证（用户自测）。 |
| 4 | Agent/Host 周期观察由 Automations 编辑、暂停、删除 | [06](06-controlled-runs.md)、[10](10-cutover.md) `hc-observation-plans.test.ts`。Lead 跑 `homecli-machines.spec.ts`「自动化中心可切换 HC 观察目标并暂停、删除计划」。 |
| 5 | 知识库读取带 host 授权的原生历史，无同名串源 | [05](05-native-history.md) 双机源修订、撤权和工具回执，[10](10-cutover.md) Notes 摄取 10 项。Lead 以同候选运行 M11 组合读取与独立来源撤权。真实远端 HC machine 未验证（用户自测）。 |
| 6 | 清理生产原包、路由、CSS、查询、文档和包内路径，来源可查 | [10](10-cutover.md) 切换、104 个描述符、旧名扫描、保留外部历史。Lead 冻结制品并回读 notices、帮助、包目录。安装包未验证（用户自测）。 |

### §13.5 验证入口和证据范围

- 本票新增 [双机组合 E2E](../../../../../../../../tests/e2e/agents/homecli-candidate.spec.ts)「#19 11 停用 SSH 后用两台隔离 HC 启动 Agent，断流重挂并区分同名历史」。两台目标用本机隔离 HC socket、独立 HOME/状态及一样的 cwd、裸终端和 Codex native ID。两条 official `--via` 通道互相隔离，断流只关闭选定通道。脚本化 Codex 产生真 PTY 输入输出和独立原生历史文件。Lead 用 `HUHU_HOMECLI_HC_BIN` 指定冻结的 HC，为包候选同时提供项目通用的候选制品变量。
- [08](08-terminal-canvas.md) 的画布单测能证明 DOM、布局与焦点。图形真实度和操作系统输入由 Electron、获邀 Web、实际 PTY、上游截图和真机附件证明。各票历史结果按其原提交理解，最终合格结果使用同一冻结候选。
- Linux x64 的隔离 HC、命令参数和基础 smoke 有本机证据。Linux 候选包与正式图形采样待 Lead 运行。Windows x64、macOS arm64、真实远程 HC machine、真实 SSH/密钥、实际发布安装包未验证（用户自测）。真实 provider 回执与系统输入记录分平台保留。

### §13.6 性能与回收采样

[性能脚本](../../../../../../../../scripts/measure-homecli-workbench.mjs)复用现有 `tests/e2e/perf.spec.ts` 的真实终端尾标与渲染帧采样做法，以及 [P0](01-baseline.md#测量口径与用户报告的适配场景) 的固定负载。工作负载由本机私有 HC 里的 PTY 进程生成。脚本为每轮写入实测样本、合成生成量、异常及输出顺序线索。正式模式需要 Lead 冻结并提供已构建的桌面可执行文件。

- 默认固定 1280×800 窗口并采实测 viewport、容器宽度及 DPR。每个可执行文件按 1、4、8 pane 各 5 轮，使用同一平衡树、每 pane 10,000 行、10 秒预热、30 秒静态和 60 秒持续输出。每 pane 每秒 100 行，每行 128 字节。每窗口计划至少 100 个键入目标，逐条记录实际回显、缺标、错 pane、重复和程序侧重放。
- 冷态从打开模块时启动已装的隔离借用 Core，并核对握手、第一次 xterm 标记与实际输入。热态保留 Engine/Core，在重新打开及工作区切回时取数。真实拥有者自动发现和缺失时官方下载安装的三次独立采样按 [03](03-host-runtime.md) 交 Lead。
- 4/8 pane 对可见内部分隔条测 10 次每次 1 秒、240 CSS px，记录帧、长任务原始样本和布局 revision，第十次 Escape。1 pane 需要实际露出的辅助区域分隔条，脚本在缺少可见控件时记录该档未测。
- 回收档做 20 轮隐藏和恢复，核对 xterm 可见与挂载数、终端 WebSocket、当前附着、CDP 事件监听量、Core/Engine/renderer CPU 与 RSS 和进程。关闭后每秒采样 30 秒，保留剩余工作进程证据。
- `--relay` 使用隔离 Unix relay。双向每批 40 ms 延迟，按种子 17 在每 100 个合格终端 DATA 帧丢一个。第 20 秒主动断流 5 秒后恢复。控制报文和握手通过，DATA 帧丢失、重新连接及恢复输入的证据独立记录。该档与物理 SSH 分表。
- 结果按组报告次数、p50/p95、范围与 MAD。各侧须同机、同 HC、字体/主题与尺寸固定。脚本将每侧的 p95 中位加 2×MAD 列作该侧预算候选。pre-cutover 基线仅在共同支持能力与 HC 版本时可对比，历史 0.1.19 单列。没有同条件报告前无性能结论。

Lead 使用共享验证锁分别运行直连和 relay 档。示例中的可执行文件和输出路径使用冻结候选的绝对路径，原始输出保存在本票运行附件目录。

```sh
flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec node \
  scripts/measure-homecli-workbench.mjs --hc /path/to/hc \
  --desktop /path/to/candidate/huhu --revision CANDIDATE_FULL_SHA --out /path/to/11-candidate/electron-local.json
flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec node \
  scripts/measure-homecli-workbench.mjs --hc /path/to/hc --relay \
  --desktop /path/to/candidate/huhu --revision CANDIDATE_FULL_SHA --out /path/to/11-candidate/electron-relay.json
```

### 实施提交与本机证据

- `6780eb1deea45d1995fff45e4978f9781525d0e7` 提供性能脚本、隔离 Core、双机组合与四入口 E2E 清理回归。
- 布局文档键的长度修正随共享提交 `873f9f3e` 落地。homecli 命名空间进入哈希，最终键保持 HC 允许的 32 字符。
- `92aa45ff` 纳入 `main@04266e9f`。`ef0cd58dc5620e74e78d9b499a60fe2a13b99a72` 更新 Knip、PTY 验证、notices、UX 矩阵和候选入口。打包校验要求制品中没有随包 HC，并使用宿主官方 HC。Lead 可用 `scripts/accept-linux-candidate.sh homecli` 运行双机包候选。
- Vault 分别保留 homecli 的 Space、布局快照及 Notes 的受管版本，剔除现行 homecli 的会话、启动请求、派遣记录与输入和停止意图。退役路径只作为 ZIP 进出过滤条件和 Engine 冷导出负例。过滤器在遍历前跳过目录，保留源文件，避免归档中的机器身份和绝对路径泄漏。M11 已合入的历史夹具路径复核为 `plugins/homecli/test/fixtures/hc-history-core.ts`。

| Linux 持共享锁执行 | 结果 |
| --- | --- |
| `volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli run typecheck` | 通过，合并后复验通过。 |
| `pnpm --filter @huhu/vault run typecheck`、`pnpm --filter @huhu/engine run typecheck` | 合并后各通过，使用同一 Node 与共享锁。 |
| `pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts` | 6 项通过，含 HC 文档键、目标布局和确认内容回归。 |
| `HUHU_TEST_HOMECLI_HC=/home/wta/.local/bin/hc pnpm exec vitest run plugins/homecli/test/hc-machines.test.ts` | 6 项通过，含两套隔离的官方 HC 0.1.22 之间 `--via` 转发与重挂。 |
| `pnpm exec vitest run packages/vault/test/package.test.ts` | 合并后 19 项通过。 |
| `HUHU_AGENT_LAUNCH_TEST_BIN=/home/wta/.local/bin/hc pnpm exec vitest run apps/engine/test/agent-workspace.test.ts -t '冷导出\|数据包'` | 合并后 4 项通过，3 项未被过滤器选中。 |
| `pnpm exec vitest run plugins/homecli/test/spaces-package.test.ts` | 合并后 2 项通过。 |
| `pnpm exec node scripts/measure-homecli-workbench.mjs --smoke --hc /home/wta/.local/bin/hc --out <运行附件>/perf-smoke.json` | 隔离 HC 0.1.22，1 pane，24 行预填、90 行持续输出、6 个有标记 CLI 往返，确认尾标、输入顺序、worker 退出和 socket 移除。该档用于确认采样工具可用。 |
| 独立语法与引用检查 | `node --check`、`bash -n`、E2E TS 语法及新夹具路径检查、`git diff --check` 通过。 |

原始输出在 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/11-candidate/`。正式 1/4/8 pane Electron 采样、Playwright、同版上游截图、候选安装包和物理机器仍待相应验收。Lead 另跑 `tests/e2e/workflows/ux-matrix.spec.ts -g 'U09 W1 homecli 工作台'` 和 `tests/e2e/workflows/web-share.spec.ts -g '#19 10 桌面、获邀 Web、CLI 和 MCP SDK'`。

### 第六批 E2E 后续修复（2026-12-01）

`git merge --no-edit main` 确认本分支已含 Lead 的 `main@ba5104c0`。实现提交 `b1868c5f6d533f9b1fe6f2e8154133d38ed1c5f2`。Lead 的日志位于批次 `lead/e2e-6-21.log` 至 `e2e-6-24.log`。

| 批次 | 观察与修复 |
| --- | --- |
| 6-21，6-22 的机器入口 | 两例工具用例和五例机器用例被宽度为 0 的 homecli 查询容器裁剪。外层取 shell 的可用宽度后控件回到命中区域。自动化观察用例在原 6-22 批次已通过。 |
| 6-22 的同路径双机与 Agents | 直接调用的启动请求缺少布局 `baseVersion` 和 `target`。先按当前 Space 读取布局，再明确放入新 Tab。产品和双机候选调用的布局字段已逐处核对。 |
| 6-23，双机候选实机夹具 | 实机进程身份查询创建了 `HerdrClient`，随后直接发 RPC。夹具先连接目标 Core 的私有 socket，再用同一超时读进程代次。终端断流、重挂及输入断言按目标工作区定位。 |
| 6-24，四入口切换 | Vault 初始化已给根目录建立默认 Space。夹具使用新建子目录作为四入口共用 Space，保留生产目录唯一性。 |

Linux 使用 `volta run --node 24.22.1 pnpm` 和共享验证锁逐项执行。定向单测共 20 项，homecli 类型检查通过。

| 命令参数 | 结果 |
| --- | --- |
| `--filter @huhu/plugin-homecli run typecheck` | 通过。 |
| `exec vitest run plugins/homecli/test/target-workspaces.test.ts` | 6 项通过。 |
| 设置 `HUHU_TEST_HOMECLI_HC=/home/wta/.local/bin/hc` 后执行 `exec vitest run plugins/homecli/test/hc-machines.test.ts` | 6 项通过，含两套本机真实 HC 的转发与重挂。 |
| `exec vitest run plugins/homecli/test/workbench-tools.test.ts` | 3 项通过。 |
| `exec vitest run plugins/homecli/test/workspace-canvas.test.tsx` | 4 项通过。 |
| `exec vitest run plugins/homecli/test/tool-exposure.test.ts -t '四种入口共享 homecli'` | 1 项通过。 |

持锁运行的 Chromium 几何夹具加载 shell 与 homecli 样式。旧版本在两个尺寸下宽度均为 0，三个入口的点击中心都被裁剪。修复后分别填满 1280 px 和 800 px，两档均命中全部三个控件。四份 spec 的 TS 语法与 `git diff --check` 通过。附件在 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/11-candidate/`，文件名以 `06-e2e-` 开头。

**Lead 复跑范围**

- `tests/e2e/agents/homecli-workbench-tools.spec.ts`，狭窄终端拖入文件和粘贴图片、旧提交确认拒绝，共两例。
- `tests/e2e/agents/homecli-machines.spec.ts`，全文件七例，包含同路径双机及 Agents、搜索定位。
- `tests/e2e/agents/homecli-candidate.spec.ts`，「#19 11 停用 SSH 后用两台隔离 HC 启动 Agent，断流重挂并区分同名历史」。
- `tests/e2e/workflows/web-share.spec.ts`，筛选「#19 10 桌面、获邀 Web、CLI 和 MCP SDK 发现同一 homecli 工作区并按入口撤权」。

实现者未运行 Playwright、构建和打包。真实远程 HC、真实 SSH/密钥、Windows/macOS、发布包未验证（用户自测）。

### 第七批 E2E 后续修复（2026-12-01）

`git merge --no-edit main` 快进到 Lead 第七批基线 `06922041`。实现提交 `75a68f220847bd9ee4a1f0d0d97dc198a3ca1bdf`。第七批的七项机器用例、四入口切换和终端上传已由 Lead 跑通。 [提交确认修复](09-workbench-tools.md#第七批-e2e-后续修复2026-12-01)

`e2e-7a-9` 的页面快照显示 `box 项目` 已打开，`空分栏` 仍为选中标签，已启动的 `Agent · box` 位于另一个标签。用例在首次附着前找不到终端节点。现在用例进入目标 Space 后显式选择同机 Agent 标签，并从同名面板定位终端，首次附着、切换到另一台以及重挂时都使用这一入口。双机地址、PID 与进程创建时间、断流、重挂输入回显及历史隔离断言保留。 [Lead 日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-7a-9.log) · [页面快照及 trace](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/results/e2e-7a-9/)

Linux、Node 24.22.1 持共享锁逐项执行。以下日志位于本票运行附件目录。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/11-candidate/)

| 命令 | 结果 |
| --- | --- |
| `pnpm --filter @huhu/plugin-homecli run typecheck` | 通过，`07-e2e-homecli-typecheck.log`。 |
| `pnpm exec vitest run plugins/homecli/test/workbench-tools.test.ts` | 3 项通过，`07-e2e-workbench-tools.log`。 |
| `pnpm exec vitest run plugins/homecli/test/terminal-bridge.test.ts` | 2 项通过，含中继断流后关闭原附着并停止输入，`07-e2e-terminal-bridge.log`。 |
| `HUHU_TEST_HOMECLI_HC=/home/wta/.local/bin/hc pnpm exec vitest run plugins/homecli/test/hc-machines.test.ts` | 6 项通过，含官方 HC 0.1.22 两个本机隔离 Core 转发和重挂，`07-e2e-hc-machines.log`。 |
| 两份 spec 使用 TypeScript `transpileModule` 检查语法 | 通过，`07-e2e-spec-syntax.log`。 |

Lead 复跑 [homecli-candidate.spec.ts](../../../../../../../../tests/e2e/agents/homecli-candidate.spec.ts) 的「#19 11 停用 SSH 后用两台隔离 HC 启动 Agent，断流重挂并区分同名历史」，以及 [09 工作区变更](09-workbench-tools.md#第七批-e2e-后续修复2026-12-01) 的旧提交确认用例。实施者未运行 Playwright、构建、打包或截图取证。真实远程 HC、真实 SSH 和密钥、Windows/macOS 及发布打包未验证（用户自测）。

### 全量 Vitest 与静态检查后续修复（2026-12-01）

本分支将 `main@6c19d729` 快进合入，并在共享分支上纳入 `0babd8fe` 静态检查基线。自动化夹具用退役的能力名判断无幂等键的只读调用，导致 Space 查询和原会话对账被夹具拒绝。看板夹具期望已退役的 `widget:kernel:agent` 自动转换，单跑日志实际报的是 `widgetType` 差异。两处按现行合同更新夹具，继续断言启动、取消、重启对账与备份恢复原值。 [Lead 全量日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/final-vitest.log) · [06 自动化](06-controlled-runs.md#整合候选自动化回归2026-12-01) · [10 命名切换](10-cutover.md#整合候选命名与静态检查2026-12-01)

Lead 补充的四项 oxlint、两项 Knip 以及 CSS 前缀问题已处理。文件传输的技术定时器只重试失败的暂存目录清理，并随 homecli 停用清理，按调度规则为该语句注明用途。删除未使用的导入和类型。双机用例用 `test.info().attach()` 记录证据，登录用例比较实收的完整 `argv`。CSS 前缀登记使用 `homecli-`，Windows `taskkill.exe` 登记在 homecli 工作区。 [Lead 静态检查明细](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/pre-lint-t244.txt)

测试夹具提交 `f4e87e5424180c2be7379c3e05e90678d87213c8`，静态检查修复提交 `0a7590e80e0893bdcaef1d8cc8fdb045b9ed1627`。Linux、Node 24.22.1 持共享验证锁逐项执行。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/11-candidate/)

| 命令或检查 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/automations/test/service.test.ts` | 25 项失败复现，修复后 49 项通过，`10-automations-{red,green}.log`。 |
| `pnpm exec vitest run apps/engine/test/dashboard-recovery.test.ts` | 1 项失败复现，修复后 6 项通过，`10-engine-{red,green}.log`。 |
| `pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts` | 6 项通过，`10-target-workspaces-green.log`。 |
| 分别运行 `pnpm --filter <包> run typecheck` | `@huhu/plugin-automations`、`@huhu/engine`、`@huhu/plugin-homecli` 均通过，`10-{automations,engine,homecli}-types.log`。 |
| `pnpm exec oxlint -c oxlint.json --format json <本任务文件>` | 8 个文件、0 条诊断、退出 0，`10-oxlint-result.log`。 |
| 定向 CSS 与 Knip 配置探针 | 91 个现行类名获前缀规则接受，插件源代码的 83 个类名引用均找到定义，确认 Windows 二进制配置的工作区范围。见 `10-css-knip-probe.log` 和 `10-css-reference-probe.log`。 |

Lead 在整合候选复跑全量 Vitest、lint、Knip，并复验 [双机重挂及历史](../../../../../../../../tests/e2e/agents/homecli-candidate.spec.ts) 与 [可见的官方登录终端](../../../../../../../../tests/e2e/agents/homecli-machines.spec.ts) 两例。实施者未执行上述全量检查、Playwright、构建、打包或截图取证。真实远程 HC、真实 SSH 和密钥、Windows/macOS 及发布打包未验证（用户自测）。

### 最终候选全量 E2E 后续修复（2026-12-01）

`wave/remote` 通过 `git merge --no-edit main` 快进至 `cc6b4b6f`。homecli 用例提交 `968b976409cd8988e4ceababafb36d4dc4319c03`，与 SSH worker 分开提交共享 spec。逐例核对首个 Playwright 错误、trace、现行实现和规格 §2、§4 后，九个首错均判定为 spec 过期。 [根目录批次日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-root-1.log) · [工作流批次日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-workflows-1.log)

| Lead 复跑入口 | 判定与改动 |
| --- | --- |
| `perf.spec.ts`「终端吞吐：10 MiB 输出期间界面输入响应 p95 ≤ 100 ms」 | 等待旧页脚文案。使用 `homecli.runtime.coreStatus` 确认 `connected`，然后通过 Agents 打开真实历史搜索框。10 MiB 满速输出、尾标、窗内按键采样和 100 ms 阈值保持原样。 |
| `shell.spec.ts` ACC-AG-08，退出 HUHU 后重连同一 Vault | 等待旧页脚文案。改查 Core 状态，恢复后读出退出前在原 shell 写入的变量并核对回显，验证同一进程继续运行。 |
| `shell.spec.ts` ACC-AG-04，启动 Shell、输入及切回 | 等待旧页脚文案。改查 Core 状态，切回后用原 shell 变量核对输入和回显。 |
| `shell.spec.ts` 两个 Space 的文件面板与 worktree | 从旧“工作区文件”按钮查找模态框。改走 `Files` 辅助栏，分别核对工作目录、选中文件与内容。保留 Escape 关闭及焦点归还，按 Git worktree 的真实路径定位打开动作。 |
| `shell.spec.ts` Shell 退出码及另一个会话 | 等待旧页脚文案。改查 Core 状态，进一步检查退出分栏已无终端且另一个会话仍可打开。 |
| `shell.spec.ts` ACC-AG-10，变更审查及意见送达 | 等待旧页脚文案。改查 Core 状态，继续核对非 Git 提示、行级差异、意见确认及原终端回显。 |
| `workflows/acceptance.spec.ts` ACC-AG-05，历史按 Space 隔离且搜索清空 | 按常驻历史栏查列表。改从 Agents 打开历史，核对两次选中的 Space、唯一条目和切换后清空搜索。 |
| `workflows/acceptance.spec.ts` 历史固定、取消与落盘 | 按常驻历史栏查列表。首次和重新加载后均打开历史，保留固定排序、落盘内容、重新进入和只读原句断言。 |
| `workflows/acceptance.spec.ts` Space 改名和删除 | 改名后再次点击已展开的操作项，关闭了编辑入口。按目标 Space 行定位，只在编辑按钮隐藏时展开；删除后读回原文件内容。 |

Linux、Node 24.22.1 持共享锁逐项执行。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/11-candidate/)

| 命令或检查 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/homecli/test/workspace-lifecycle.test.ts` | 3 项通过，`11-workspace-lifecycle.log`。 |
| `pnpm exec vitest run plugins/homecli/test/history.test.ts` | 17 项通过，`11-history.log`。 |
| `pnpm exec vitest run plugins/homecli/test/review.test.ts` | 11 项通过，`11-review.log`。 |
| `HUHU_AGENT_LAUNCH_TEST_BIN=/home/wta/.local/bin/hc pnpm exec vitest run apps/engine/test/agent-workspace.test.ts` | 7 项通过，含本机隔离 Core 的三例，`11-engine-workspaces-real.log`。 |
| 三份 spec 与共享 helper 的定向 oxlint、oxfmt、TS 语法检查 | 均通过。见 `11-oxlint.log`、`11-oxfmt-final.log`、`11-spec-syntax.log`。 |

本轮改动限于 Playwright spec 和测试 helper，包级类型检查无受影响的包。实施者未运行 Playwright、构建、打包或截图取证。Lead 复跑上表九例后记录 E2E 与 10 MiB 性能结果。Windows/macOS、真实远程 HC、真实 SSH 和密钥及发布打包未验证（用户自测）。

### 第三轮候选复跑补充（2026-12-01）

基线 `main@70102ff1`。10 MiB 负载测量已达标，38 个窗内样本的 p95 为 32.8 ms，最大 35.0 ms，尾标可见。该次测试失败发生在夹具回收。关闭请求约 1.7 秒后收到保存完成回执，Engine 的 15 秒停机窗口结束后 Electron 退出。原夹具于 12 秒先行报错，保留了包含 Engine 描述符的目录。此次补丁按桌面保存与停机预算等待，随后核对 Electron 与 Engine 的 PID 已退出。继续独立确认 Core 与 holder 回收，再清理目录，附件记录 Engine 描述符是否由应用正常删除。日志可定位到 Engine 停机阶段，尚未定位该轮用尽停机窗口的内部步骤。 [Lead 日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c3-e2e-rest.log)

- Claude/Codex 分支与恢复用例点击“定位”后，原分栏可以已处于选中状态。trace 显示测试在异步定位收起历史前检查面板可见性，随后没有重新打开。现在等待定位动作收起历史，再核对目标分栏并从原入口重新打开历史。 [trace](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/results/c3-e2e-rest/shell-homecli-历史：Claude-与-Codex-在原目录创建独立分支，恢复原会话并定位分栏/)
- ACC-AG-05 的快照已显示空间乙被选中、当前项目目录和历史搜索框可见。Space 名与路径属于同一段文本，精确匹配单独的“空间乙”无结果。用例以 Spaces 的选中状态和历史栏中实际显示的规范化路径核对作用域，继续检查唯一历史条目与搜索清空。

补丁提交 `c3b829d43ecdfce060088a4e1c290408486eed56`。Linux、Node 24.22.1 持共享锁分别执行 `pnpm exec vitest run apps/desktop/test/engine-supervisor.test.ts` 和 `pnpm exec vitest run plugins/homecli/test/history.test.ts`，分别 7 项和 17 项通过。三个 spec 的定向 oxlint、oxfmt 与 `git diff --check` 通过。清理探针覆盖实际关闭耗时所需预算、两个 PID 的退出核对、Engine 仍存活时拒绝成功，以及描述符无效时仍调用 Electron 关闭。日志以 `11-c3-` 开头。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/11-candidate/)

Lead 在同一候选复跑 `tests/e2e/perf.spec.ts` 的 10 MiB 吞吐用例、`tests/e2e/shell.spec.ts` 的 Claude/Codex 分支恢复用例、`tests/e2e/workflows/acceptance.spec.ts` 的 ACC-AG-05。实施者本轮未运行 Playwright。Windows/macOS、真实远程 HC、真实 SSH 和密钥、发布打包未验证（用户自测）。

### Engine 停机定位（task12）

基线 `1d35470f`。Lead 的 C6 三例复跑通过，吞吐 p95 为 31.9 ms，共 35 个窗内样本。该次保存回执后 80 ms 已移除端点描述符，139 ms 后确认 Engine 退出。C3 的 15 秒停机窗口因此不能解释为 Core 的固定排空时长。 [C6 日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c6-e2e-hc.log)

Linux 的 Engine 级探针使用私有 0.1.22 Core，经实际终端 WebSocket 收满 10 MiB 和尾标，同时连接工作台事件流并发起 42 次历史读取。六轮普通负载的 Engine 停机耗时为 13–23 ms，端点描述符均移除，原终端仍为 `live`。随后在相同负载下保留一条等待请求断开才返回的 HTTP 读取。homecli 插件在 12–14 ms 完成回收，`server.close()` 在 21 ms 开始。到 3 秒时唯一阻塞连接为活动的 `POST /api/v1/call`，探针主动回收连接后端点描述符和 Vault 才完成清理。该路径能使停机等待外部连接，C3 的具体请求在旧 trace 中无法确认。 [原始阶段日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/11-candidate/)

Engine 的回环监听器复用已有的 `closeHttp`。关闭 MCP 和 WebSocket 后一并结束尚未完成的 HTTP 连接，重复关闭共用一次结果。Kernel 回归使用真实 HTTP 请求和事件 WebSocket，确认关闭完成、请求和事件连接断开，以及请求收到取消信号。修复前，关闭完成断言在 1 秒内一直为假，见 `12-http-shutdown-red.log`。

吞吐用例在回收时还须确认 Engine 已移除端点描述符。外层 24 秒仍覆盖 Electron 保存流程与停机窗口，端点残留会使测试失败。10 MiB 负载、采样和 100 ms 阈值沿用原判据。

修复提交 `010d1aaf61b1173f7e753ced601823558182de62`。Linux、Node 24.22.1 在共享锁下逐项验证。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/11-candidate/)

| 命令或检查 | 结果 |
| --- | --- |
| `pnpm exec vitest run packages/kernel/test/server.test.ts` | 修复后 21 项通过，`12-http-shutdown-green-final.log`。 |
| `pnpm exec vitest run apps/engine/test/endpoint-contract.test.ts` | 4 项通过，含复用端点、端口冲突、Vault 隔离，`12-endpoint-contract.log`。 |
| 持有 HTTP 读取的 10 MiB 探针复跑三轮 | HTTP 关闭约 1 ms，停机至 Vault 清理完成 13–29 ms。守护超时均未触发，端点描述符已移除，原终端保持 `live`。日志为 `12-flood-probe-fixed-final.log`，探针源码在 `12-terminal-shutdown.probe.test.ts`。 |
| `pnpm --filter @huhu/kernel run typecheck` | 测试能力补齐显式授权字段后通过，`12-kernel-types-final.log`。 |
| 三个改动文件的定向 oxlint、oxfmt 和 `git diff --check` | 通过，`12-oxlint-final.log`、`12-oxfmt-final.log`。 |

Lead 在包含该提交的候选上复跑 `tests/e2e/perf.spec.ts`「终端吞吐：10 MiB 输出期间界面输入响应 p95 ≤ 100 ms」，同时核对 p95、`engineDescriptorRemoved` 和夹具目录删除。实施者未运行 Playwright、构建、打包或截图取证。Windows/macOS、真实远程 HC、真实 SSH 和密钥及发布打包未验证（用户自测）。

## Lead 验收

**Linux 整合候选通过；三平台安装包、真实远端与正式 1/4/8 pane 性能对比待用户自测**（2026-12-01，Lead）`main@544b6629` 统一候选：静态/类型/构建/全量 Vitest（2783/2783）与 Vendor（9148/9148）全通过；E2E `tests/e2e/agents/homecli-candidate.spec.ts` 与 `tests/e2e/ssh/independent-runtime.spec.ts`（`c12-e2e-combined.log`）、`tests/e2e/perf.spec.ts` 10 MiB 吞吐与 Engine 停机回收（`c9-e2e-flood.log`，p95 31.9 ms ≤ 100 ms）、`tests/e2e/workflows/ux-matrix.spec.ts` W1 18/18（`u09c-7.log`）、`c2-e2e-agents-1.log`、`c6-e2e-hc.log` 均通过。性能驱动已完成 smoke 验证（`perf-smoke.json`）。未验证（用户自测）：Windows x64 / macOS arm64 / Linux x64 release 安装包、真实远程 HC machine、真实 SSH/密钥、1/4/8 pane 正式多轮 Electron 性能基线对比与上游实机截图对照。
