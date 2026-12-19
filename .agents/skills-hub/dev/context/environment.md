# 开发环境与资源复测

评估对象：Huhu `main`（`38236576`，`/home/wta/projects/huhu`），本地执行器 `wta-ubuntu`（Ubuntu 26.04.1 LTS x86_64，VMware 来宾）。2026-12-10 15:49–15:53（UTC+08:00）采样，容量表使用回收后的快照。Huhu Lead 统一管理本机预算；[项目指令](../../../../AGENTS.md)是硬上限的来源，Herdr Core 与 Orca 不提供两者共享的 Huhu 名额限制。

## 使用实测余量

预算上限以根 [AGENTS.md](../../../../AGENTS.md) 为准。下面的 Linux 记录是 2026-12-10 的采样，不能据此直接判断今天的可用会话、worktree 或验证名额。现场复核 `git worktree list --porcelain`、`hc ls --all`、进程、预留和相关卷。

## Windows 复测

在 PowerShell 中确认当前项目、临时目录、依赖仓库和浏览器缓存的实际位置。检查未设置的路径变量时，用工具实际解析出的默认位置。

```powershell
(Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB
Get-PSDrive -PSProvider FileSystem | Select-Object Name, Used, Free
Get-Location
[System.IO.Path]::GetTempPath()
pnpm store path
Get-ChildItem Env: | Where-Object Name -in 'PLAYWRIGHT_BROWSERS_PATH', 'ELECTRON_CACHE', 'ELECTRON_BUILDER_CACHE', 'PNPM_CACHE_DIR'
```

第一行将系统报告的可用物理内存从 KiB 换算成 GiB。卷容量按字节比较，使用率按 `Used / (Used + Free)` 计算。Git for Windows 提供 `df` 时对相关卷复核 `df -h`、`df -i`。NTFS 的 inode 字段为 `-` 时记录为不提供，不能当作零使用率。只在当前任务进程中指定临时目录和缓存位置，重定向后重新核对每一个实际使用的卷。保留共享缓存和其他任务的目录。

核对后台进程时区分启动器、子进程和实际会话。Windows 原生界面或 Electron 无法隔离整个进程树时，按根指令交给 CI。无头 Chromium 可验证 Web 工作台，不能代表桌面安装包。

## Linux 历史样本

**轻量开发可按 1 个 Lead + 最多 6 个其他 Huhu 会话安排。采样时有 2 个 Pi 会话（含 Lead），当时还有 5 个名额。** 只给已就绪的独立任务开 worker；开发、只读调查和审查可以并行，验证共用一个名额。计划同批跑构建、E2E 等重任务时，先保留其 20 GiB 启动余量，再开 worker。

| 项目 | 采样数量 | 上限 | 采样时可新增 | 准入条件 |
| --- | --- | --- | --- | --- |
| Huhu Agent CLI 会话 | 2 个 Orca Pi 会话（含 Lead）；Herdr Core 无活跃终端 | 7 个（含 Lead）；轻量负载已短测到该数量 | **5** | `7 − 存活会话 − 尚未启动的已预留会话`；空闲、顾问和 Core 外会话也占名额。逐个启动，每次检查实际进程、内存和磁盘。 |
| 验证或重负载 | 0 | **1 项**；Vitest 最多 3 个内部 worker，Playwright 1 个 | **1**，只确认启动条件，未验证实际峰值 | 定向单测 12 GiB；E2E、构建、打包、批量安装、开发服务器、全仓检查 20 GiB。均受相同磁盘门槛、cgroup 余量与串行名额约束。 |
| Git worktree | 2：主检出和 `.agents/dev/worktree/four-issue-linux`（detached `40a53f9c`） | 4（主检出 + 3 个额外检出） | **2** 个纯源码检出；初始化需另排队 | 创建前满足 12 GiB 与磁盘门槛；初始化按批量安装计，需 20 GiB、单项串行；两份初始化磁盘预算仅为估算，安装及产物峰值未校准。 |

这些额度共用一份预算。以复核时约 27.0 GiB 可用内存、每个新轻量会话按 0.7 GiB 暂估，增加 5 个会话后约剩 23.5 GiB，高于 20 GiB 启动线。这不是重任务能与满额会话稳定共存的证明；漂移、任务增长或其他会话预留都需先扣除。当前会话数量首先受项目硬上限约束；安排重任务时再由内存和串行验证名额约束。不为凑满名额创建空闲会话或 worktree；需要隔离写入的任务用不同检出，不需要写入的任务可复用现有检出。

## 有效资源与占用

| 维度 | 观测与边界 |
| --- | --- |
| CPU | 8 个逻辑 CPU（Intel Core i7-12700），亲和性和有效 cpuset 均为 `0-7`；Orca Pi 与 Herdr Core worker 路径可见的 cgroup `cpu.max` 无有限值。短轻任务不证明 CPU 密集任务的并行吞吐。 |
| 内存 | RAM 30.29 GiB；回收后 `MemAvailable` 约 27.0 GiB；swap 未使用、不计入可用量。上述任务及可见祖先 `memory.high/max` 为 `max`；内存 PSI `avg10=0.00`。 |
| 磁盘及 inode | 仓库、现有额外检出、`temp/`、`/tmp` 和 pnpm store 均在 `/dev/sda2`：约 117 GiB 可用、使用率 59%，inode 使用率 16%。按历史每个初始化保留检出暂估至多 8 GiB，新增两个预留约 16 GiB，剩约 101 GiB，未计本轮未测的安装/构建瞬时产物；同卷预算只算一次。 |
| 进程 | 当前会话及 Core holder 叶层 `pids.max` 37,169，公共 `user-1000.slice` 为 81,773，采样没有逼近限制。 |

开始盘点时有 3 个 Orca Pi 会话，其中两个在首次新启动前已退出，随后另一个 Pi 会话启动；每次准入按最新进程重算，没有复用首次快照。回收后确认仍为 2 个 Pi 会话。进程计数以 `hc ls --all`、`ps`/`pgrep`、`/proc/<pid>/cwd`、父子关系与终端身份交叉核对；一个启动器及其 CLI/辅助子进程不重复算会话。其他项目、系统服务和桌面进程已计入 `MemAvailable`，但不占 Huhu 会话名额，也不归本项目回收。未发现本轮之外的 Huhu 重负载或在途预留；保留原有两个 worktree 和两个既有 Pi 会话。

## 实测规模与未覆盖范围

| 样本 | 结果与适用范围 |
| --- | --- |
| 2026-12-10：Herdr Core 0.1.22，Codex 0.174.0 / GPT-6.2-Sol `low`（Standard），同一检出 `38236576` | 新开 **5 个**交互 worker，与 2 个既有 Pi 会话共同达到 **7 个存活会话**。5 个短查询均完成，覆盖配置、版本、worktree 和准入核对，任务运行时间有重叠。满额抽样最低 `MemAvailable` 约 **26.45 GiB**，内存 PSI `avg10=0.00`；同一 Core holder cgroup 含这批进程和终端开销，`memory.current` 抽样约 1.27 GiB（非峰值）。观察结束后逐个核实终端已退出且移除，无本轮残留 CLI。 |
| 2026-11-30：同主机常驻会话 | Claude Code 2.1.332 单个主进程 RSS 约 0.57–0.62 GiB；Codex 0.172.0 单个主进程约 0.32 GiB。未完整覆盖任务子进程或活跃上下文。保留 0.7 GiB/新轻量会话作为保守规划值，不当作运行时上限。 |
| 2026-11-22：类型检查 + E2E + 打包叠加 | 历史峰值约 27 GiB，触发 `systemd-oomd`，因此不得叠加。单个测试、E2E、类型检查、打包的附加峰值仍未校准。 |

本轮按实际占用逐个启动，不超过 7 个存活会话，采用更保守的 20 GiB 试运行停止线；只运行轻量只读查询，不创建 worktree、不安装、不构建、不跑测试。原始采样和回收证据保存在本机 `temp/dev/dev-setup-2026-12-10/`（不入 Git）。本轮证明的是短时的 **7 个会话存活**、本机当前账户能完成这批轻量调用，不证明 7 个会话一直满负荷运行、6 个相同 worker 同时长时开发、满额加重任务、API 长期配额或吞吐最优。下次在正常开发中随实际任务测单项定向单测、E2E spec、类型检查或打包的完整进程树；VMware 宿主侧及其他机器未核验。

## 项目环境

| 项目 | 本机核验 | 仓库要求或入口 |
| --- | --- | --- |
| Node / pnpm | Node `24.22.1`，pnpm `12.10.1` | [`.node-version`](../../../../.node-version) 与 [`package.json`](../../../../package.json)：Node 24 / `>=24`，pnpm `12.10.1`。 |
| Agent CLI 与协调 | Pi `1.8.0`、Codex `0.174.0`、Claude Code `2.1.337`；宿主官方 `hc 0.1.22` | 本轮只验证所用 Pi/Codex/HC；其余额度、模型和角色按任务选定的团队文件，不因本报告切换。 |
| 桌面与验证 | 主检出存在 Electron `44.9.1`、Vitest、Playwright 的本地入口，以及 `xvfb-run`、`xauth`；未运行应用 | [`vitest.config.ts`](../../../../vitest.config.ts) `maxWorkers: 3`；[`playwright.config.ts`](../../../../playwright.config.ts) `workers: 1`；根 `pnpm typecheck` 两阶段显式用 `--workspace-concurrency=1`。 |
| 额外检出 | `four-issue-linux` 有 `node_modules` 目录，依赖可用性未验证；新检出默认不继承已安装依赖 | 安装前按实际卷、lockfile 与初始化成本复测，不能用主检出依赖状态作替代。 |

## 派发前复测与停启

1. **先数项目会话，再检查资源。** Lead 核对当前及尚未启动的预留、项目 worktree、验证进程；同一台机器上的派发依次放行。已运行实例不重复扣内存，只扣尚未兑现的预留或额外峰值。外部会话无法确认归属或协调时，不按旧数字继续扩张。
2. **保留启动门槛。** 核对 `MemAvailable`、实际进程所在 cgroup 各有限层级的剩余额度，以及仓库、缓存、产物与临时目录所在卷。新会话、worktree 和定向单测需 ≥ 12 GiB；E2E、构建、打包、批量安装、开发服务器和全仓检查需 ≥ 20 GiB。各卷可用 ≥ 40 GiB，使用率 ≤ 85%，inode 使用率 ≤ 90%，预计写入后也满足。验证只准一项；未测峰值的重任务不要与新增 worker 同时启动。
3. **不足就排队。** 重任务启动余量不足，先回收本任务已交付的空闲 worker，确认结束再重算。重任务期间可用内存低于 6 GiB、出现 OOM 告警或磁盘越线，停止本任务重负载并保留证据；不动其他任务。持续压力时暂停新增，连续复测恢复后再逐个放行。换机、依赖/CLI 或任务规模变化、回收和压力事件后，用新快照替代本表。
