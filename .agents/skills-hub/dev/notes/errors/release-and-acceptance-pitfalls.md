# 候选验收与发布的重复陷阱

2026-12-19 的[首次发行构建](https://github.com/NAMEWTA/huhu/actions/runs/50484887556)中，Web 构建和 lint 通过，Windows 与 macOS 构建却都报告 `A 1：ok-root`。宿主日期面板选择器多写了一层编辑器内部类。去掉该限定，让宿主仅使用自己定义的类。共同样式改动在推送发行标签前跑根命令 `pnpm build`，核对真实桌面产物。

早期条目来自 `b423453d` 前后的 11 轮全量候选与 0.0.3-rc.1 发布。阶段三补充了候选 `d16f1475` 的包内验收经验。2026-12-05 按阶段二测量、#22 基线对照及 v0.0.3 标签 CI 复核了整机效率与测试超时的条目。早期补包流程见[历史记录](../../deploy/github/runbook.md)。当前补丁发布按[正式发布手册](../../../ops/projects/huhu/github/runbook.md)执行。

| 现象 | 原因 | 做法 |
| --- | --- | --- |
| 打包验收 15 个模式全部 rc=1，产品没变 | `scripts/accept-linux-candidate.sh` 要求 HEAD 等于候选提交且工作区干净；验收期间有人往同一检出提交了文档 | 全量与打包验收放在独立 detached worktree 中跑；运行期间主检出也不要提交或留下未跟踪文件 |
| 内存耗尽，`systemd-oomd` 杀掉整个任务组 | 类型检查、E2E 与打包叠加，峰值约 27 GiB | 一次只跑一项重负载；启动前查 `MemAvailable`（见根 `AGENTS.md`） |
| 全量里少数用例失败，单独运行结果不同 | 负载、夹具状态或基线缺陷都可能影响结果 | 记录首次失败和同候选定向复跑的次数与结果。复跑最多 3 次，持续失败就用同一用例对照改动前基线。#22 的 B06 拖选在两版均得到空选区，最终套件保留这项失败，并注明归因。[B06 对照与撤回记录](../../../tools/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report06.md) · [E2E 陷阱](electron-e2e-and-ui-pitfalls.md) |
| 验收脚本判失败，但用例都通过 | 脚本或工作流写死了用例数量，新增用例后未更新（web 模式 1→2；preview-platforms 包内 `[4,1,0,0]`→`[5,1,0,0]`） | 新增或删除包内、验收用例时，同步更新 `accept-linux-candidate.sh` 与 `.github/workflows/preview-platforms.yml` 的期望数量 |
| macOS 包内用例 `SSH_AUTH_FAILED`，Linux/Windows 通过 | 测试隔离 `HOME`，macOS 按 `HOME` 找默认钥匙串 | 需要凭据的 macOS 用例保留真实 `HOME`；先打出 `details.reason` 和底层错误再判断，不要先猜签名问题（ad-hoc 签名已实测无效） |
| 标签工作流的 macOS/Windows 打包被 lint 或单测挡住，Release 作业跳过 | `release.yml` 要求三平台全部通过，而 macOS lint、Windows 单测在完整 CI 中仍失败 | Linux 用本机验收的制品发 prerelease，Windows/macOS 用 `preview-platforms.yml` 补包；不要削弱 `release.yml` 门禁 |
| 包内测试缺陷修好了，但标签上的测试还是旧的 | 补包工作流从标签构建 | 工作流从标签构建安装包，用自身提交中的 `tests/e2e` 跑包内测试，前提是 `package.json`、`pnpm-lock.yaml` 与包内测试配置和标签一致；不移动标签 |
| 标签工作流的 Linux CLI 冒烟失败 `CAPABILITY_NOT_EXPOSED` | `scripts/smoke-cli.sh` 调用未开放的 `vault.info` | 已在 `scripts/smoke-cli.sh` 中先往临时 Vault 的 `.huhu/gateway/tool-access.json` 开放 `vault.info` 再调用；写新冒烟脚本同样要显式开放所需能力 |
| `gh release create` 上传大文件报 HTTP 408 | 上传连接空闲超时 | 用 API 确认附件是否已存在，再逐个补传；公开前用 Release API 核对每个附件的 `uploaded`、大小和 `digest` |
| Codex worker 无法建 worktree、装依赖或写记录 | 以 `-s workspace-write` 沙箱启动时 `.git` 和 `.agents` 是只读挂载，pnpm 打不开 store 锁 | 按 `tools-herdr-core` 默认带 `--no-daemon --dangerously-bypass-approvals-and-sandbox` 启动（用户 2026-11-30 确认）；若受环境限制仍用沙箱，则由 Lead 负责建 worktree、跑候选与写 `.agents` 记录 |
| 打包版 Linux 冒烟「25 秒内 Engine 没有启动」，开发版 E2E 全绿 | Engine 新引用的工作区包（`@huhu/ui/git-history`）在 `electron.vite.config.ts` 中仍被当作外部依赖，安装包里没有它 | Engine 新增对工作区包的引用时，同步把包名加入 `externalizeDeps.exclude`（`6e55a899`）；改了依赖关系的候选，至少跑一次 `smoke-linux` |
| 只改了验收用例，旧安装包上所有打包验收都失败 | 打包版内嵌构建提交，`confirmCandidate` 要求它等于 `HUHU_CANDIDATE_GIT_SHA`，脚本又要求等于 HEAD | 用例修好并提交后重新 build、dist，再跑全部打包验收；完整套件可以保留在产品代码相同的上一个提交上，报告写明差异只在用例 |
| 全量 E2E 通过，但换一台环境首次全量就出现新失败 | Codex 派遣与 homecli 实机用例在缺少 `HUHU_CODEX_DISPATCH_BIN`（固定 Codex 二进制）或 `HUHU_HOMECLI_HC_BIN`（本机 herdr-core）时整体 skip，前一轮的「全绿」并未覆盖它们 | 最终候选全量同时设置这两个变量，并对照上一轮 skip 数；Issue #22 加上后多暴露 4 个失败（`temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final2`） |
| 本机全量单测通过，标签工作流的 Linux `pnpm test` 却报派遣候选为空（`cli-missing`） | 用例经 Engine 真实探测 Agent CLI，开发机装有 codex/claude，CI 运行器没有 | 需要「已安装 CLI」的单测在 PATH 最前放假可执行文件（`apps/engine/test/engine.test.ts` 的 `withFakeCodex`，`01a96b26`）；本机可用 `env -i PATH=<仅 node>:/usr/bin:/bin HOME=<空目录>` 模拟运行器复验 |
| 关系图排版的回退用例把超时从 5 秒放宽到 30 秒，标签 CI 仍会卡住 | Worker 超时后才异步加载 ELK。测试把当时已有的计时器跑完后，后加载的包又在假时钟上登记了计时器 | 推进假时钟直到排版 Promise 结束，再核对 Worker 已终止且两条边均保留。`01a96b26` 做了这项修正，发布重跑通过。[回退用例](../../../../../plugins/tasks/test/task-graph-layout.test.ts) · [首次放宽超时的候选](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/21-integration.md) · [发布复验](../../deploy/github/releases/2026-12-05-0.0.3.md) |
| 全量跑完后多出几个 `hc-serve-*`/`hc-hold-*` 单元 | Playwright worker 关闭超时，失败用例的夹具清理没有执行，私有 Core 留了下来 | 全量结束后比对单元数，按环境变量（`HUHU_VAULT` 在 `/tmp/huhu-e2e-*` 或 `/tmp/huhu-auto-*`）确认是本任务留下的，再按单元名和 PID 停止；默认 Core 不动 |
| 推标签前跑了 `lint`/`typecheck`/`build`，普通 CI 仍在 1 分钟内挂在 `knip` 或 `format:check` | 新增按路径分发的 CJS 助手未登记到 `knip.json`，或局部编辑后漏跑 `oxfmt`（`49776420520`、`49809513661`） | 即便用户放宽了全量单测与 E2E，推送前仍须补跑耗时不足 3 秒的 `pnpm format:check` 和 `pnpm knip`；新增通过路径启动的助手同步核对 `knip.json` 与桌面/服务端打包清单 |
| 跨模块单测在远端发行 CI 失败，此前本地只跑了改动包单测 | 前序 `[skip ci]` 提交改动了共享路径校验或 SSH 随库加密契约，未同步跨插件消费者测试（`apps/engine/test/engine.test.ts`、`plugins/mail/test/tool-exposure.test.ts`，`49776432636`）；另有多处启动完整 Engine 的集成用例未设显式超时，在 CI 负载下撞 5 秒默认值（`public-resources.engine.test.ts`、`engine.test.ts`、`workbench-tools.test.ts`） | 改动共享安全校验、路径规范或凭据加密契约时，跨插件检索 `apps/engine/test/` 与其他插件集成测试并同步复测；每个调用 `boot()` 的集成用例显式设置合理超时（通常 `30_000` ms），不要依赖 Vitest 默认 5 秒 |

## 异步测试和采样

- [待办排队用例](../../../../../plugins/tasks/test/persistence-http.test.ts)需要在恢复检查前完成关闭与重开。单独延长周期无法阻止受理和回执监听触发的立即检查。先约束前置状态，再放行原检查并核对最终占用。
- [隧道恢复](../../../../../plugins/ssh/test/forwarding.engine.test.ts)要先确认原端口断开，再将日期推进到排期返回的 `nextAt`。保持调度心跳、套接字和取消计时器真实运行。
- [共享 Engine 采样](../../../../../apps/engine/test/automation-cost.test.ts)须等订阅初次核对完成，避免启动时的终端查询被计入第一组。保留各组查询次数和通知次数的比较。详见[首次失败和复测范围](../../archive/changes/implemented/feature_2026-12-19-explorer-launch/evidence.md)。

## 怎样确认补丁已经发布

- 同一提交可能同时触发分支 CI、标签 CI 和发行工作流。按提交、引用、工作流和运行编号分别记录。归档提交另查一次，遇到未结束的作业留下直达链接和未决项。后来复核时追加最终结果，保留最初判断所依据的时间点。包内子集通过只证明该子集。
- 比较跨平台失败时先确认每个作业走到了哪一步。按测试相对路径、项目和完整标题对齐，必要时用行列区分同名用例。分开报告交集、平台独有、跳过和未执行。以首个失败断言及其前置状态排查，不能用失败用例数推算产品缺陷数。[同批两次普通 CI 对照](../../archive/changes/implemented/process_2026-12-13-program-system-alignment/verification-review.md)

- 记录产品提交、附注标签解引用值、正式发布和归档提交。核对发行工作流的桌面与服务器作业，另查普通 CI。草稿生成后先比对清单、附件名称和五个摘要，发布后再回读公开状态和最新版。参见[现行手册](../../../ops/projects/huhu/github/runbook.md)。
- 混合负载的截止时间内成功数为零时，记录业务结果和超时分布，不能计算整机倍率。补测须固定基线、输入与资源上限。[性能验收](../../archive/changes/implemented/refactor_2026-12-08-whole-system-performance/evidence.md)

<a id="dispatch-checks"></a>
## 受控派遣在 CI 和本机结果不同时

- 先对照同一提供者、可执行文件、启动参数和运行目录。按程序身份、配置隔离、协议探测和本轮受理的顺序定位首次拒绝。若夹具要验证 RPC，但先收到 `provider_binary_changed` 或 `provider_binary_unsafe`，先核对实际解析的程序、权限与摘要。该次运行没有证明 RPC 能力。
- **不要对外置程序或 Node 二进制做 POSIX 写权限位（`0o022n` / `0o002n`）一刀切拒绝。** Ubuntu 默认 `umask 0002` 会产出 `0664`/`0775` 文件（组写位 `0o020`），且 GitHub Actions `ubuntu-22.04` 的 `actions/setup-node` 会以 `0777`（`0o002`）解压 `/opt/hostedtoolcache/node/.../bin/node`；同一代码在 Windows（跳过 POSIX 位检查）和 macOS（`umask 0022`）全绿，却在 Ubuntu 发行 CI 导致三套驱动全挂（`49776432636`、`49809897225`）。对齐 [CodexDispatch](../../../../../plugins/homecli/src/engine/codex-dispatch.ts)：外置程序与助手校验 `realpathSync`、`isFile()`、`dev/ino/size/mtimeNs/ctimeNs` 指纹与 SHA-256；仅对 Huhu 自行创建的私有控制/配置/会话目录、`auth.json` 和 Unix socket 强制检查属主及 `0o077`/`0o600`（`92e21af32`）。
- 自动化扫描已产生 `blocked` 时，再核对 `reason` 和任务、运行抽屉的提示。[包内用例](../../../../../tests/e2e/packaged/packaged.spec.ts)用 `process.execPath` 和 `--help` 模拟带自定义参数的 Codex。对照[目标查询](../../../../../plugins/homecli/src/engine/dispatch.ts)、[执行器分类](../../../../../plugins/tasks/src/engine/agent-dispatch-executor.ts)与[派遣落库](../../../../../plugins/tasks/src/engine/dispatch.ts)区分 `target_unavailable` 和 `target_unsupported`：永久配置拒绝使用专用原因码（如 `controlled_arguments_unsupported`、`dispatch_environment_unavailable`）并列入 `Unsupported`，承载 `ENOENT`/`EMFILE` 等临时 I/O 兜底的通用 `controlled_configuration_unavailable` 保持 `unavailable`（`f4b01a2c9`）。轮询已读到稳定的不同原因码时，延长等待无法验证预期分支。
- 新增通过路径启动的助手时，核对桌面和服务端的分发清单、运行时查找路径及 [knip.json](../../../../../knip.json) 的工作区入口。[工作台改造复盘](../../archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/retrospective.md)记录了三个助手的实际引用。

## 局部提速以后，如何结算整机收益

先固定已经签收的界面与交互作为基线，在同一工作量下比较两个打包版本。阶段二的 Home CLI 在 2,500 条会话中做四次点查，耗时从 86.1 ms 降至 3.83 ms（速度为原来的 22.5 倍）。同一候选在 2k 夹具上的索引就绪时间从 2,144.1 ms 到 2,163.6 ms。整机启动看用户何时能操作，内存看整个进程树，包体看各平台制品的字节数。关系图和动效都属于基线，效率复测还要重放原有操作。[基线决定](../../archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md) · [同候选结算](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/21-integration.md)

比 Linux 内存时用同一夹具、新 profile，交错启动两份 `linux-unpacked`，采整个进程树的 PSS。空库曾测得新候选高 13 MiB。把旧包原样复制到另一个目录再交错测，两个相同版本也相差约 11 MiB。遇到这种小差值，先加做同一制品两个副本的对照，再判断是否来自代码。[桌面测量脚本](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/bench/ab-desktop.mjs) · [同包副本对照](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/21-integration.md#三项目标结算)

## 怎样判断一次整体验收是否足够

- 固定源码、驱动、运行构建和包摘要。平台、显示频率、输入设备与是否仿真分开记录。同一台主机中的隔离网络能验证协议和双向写入，不能证明跨物理机器的链路。
- 在采集基线前先定义输入、业务反馈、显式呈现、过渡结束和延迟退场。早期未埋标记的动作应标不可比。慢帧要核对输入之前的帧起点，按完整区间判定。系统压力同步记录，只能作为相关信息。
- 保留首次失败的调用、界面和回执。点击后只有超时日志时，后续通过不能说明原故障已经定位。固定包重复验证时先核对运行参数与摘要，按完整场景归档，不把多次尝试相加充作覆盖量。
- 主检出并行处理其他事项时，先在独立检出整理已提交的工作。合入前核对目标分支、新提交、暂存区和未跟踪文件。用户只授权开发合并时，发布与关单分别按明确指示处理。
