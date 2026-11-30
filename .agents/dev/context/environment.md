# 开发环境与并发建议

评估对象：Huhu `main` 检出 `/home/wta/projects/huhu`，HEAD `06684d78`（0.0.3-rc.1）；执行主机 `wta-ubuntu`（VMware 来宾系统，Ubuntu 26.04.1 LTS x86_64），整机为一个资源池。采样时间：2026-11-30 10:04（UTC+08:00）。

负责人及权威记录：Huhu Lead（当前主会话）维护本文件与在途预留。数量上限的规则写在[项目指令](../../../AGENTS.md)，本文件给出依据和准入核对方法。没有原生调度器。

## 当前执行建议

用户 2026-11-30 设定上限：最多 6 个 worker（加 Lead 共 7 个 Agent CLI 会话）、最多 4 个 worktree（主检出 + 3 个额外检出），同机重负载仍为 1 项。按当前余量，这一组合在内存上可行，但 7 个会话全部存活时，可用内存约降到 19–20 GiB，接近重负载的 20 GiB 启动线。因此启动重负载前须先复测，不足时先回收空闲 worker。

| 项目 | 当前数量 | 建议总并发/保留量 | 当前可确认新增 | 证据与适用条件 |
| --- | --- | --- | --- | --- |
| Huhu Agent CLI 会话（含 Lead） | 1（Lead：Claude Code，Herdr Core 终端 `t22h`） | 最多 7（1 Lead + 6 worker），用户上限 | 6 个 worker，带条件：每次启动前 `MemAvailable` ≥ 12 GiB | 会话常驻 RSS 实测 Claude Code ≈ 0.57–0.62 GiB、Codex ≈ 0.32 GiB（见负载样本）。按每会话 0.7 GiB 估算，6 个 worker 约占 4.2 GiB。 |
| 同时运行的重负载（单测、E2E、类型检查、构建、打包、批量安装、开发服务器） | 0 | 1 项；Vitest `maxWorkers` 3，Playwright 1 个 worker | 1 项，带条件：启动时 `MemAvailable` ≥ 20 GiB | 2026-11-22 类型检查、E2E 与打包叠加峰值约 27 GiB，触发 `systemd-oomd`。单项峰值尚未校准。 |
| Git worktree | 1（主检出） | 最多 4（主检出 + 3 个额外检出），用户上限 | 3 个，带条件：每次创建后各相关卷仍有 ≥ 40 GiB 可用、使用率 ≤ 85% | 主检出不含 `temp/` 约 3.5 GiB，其中 `node_modules` 1.5 GiB。按每个已初始化检出 ≤ 8 GiB 估算，3 个约 24 GiB，卷可用 145 GiB。 |

各行共用同一份内存与磁盘预算，不能同时按满额独立使用。worktree 数量不增加会话或重负载名额。本次没有新增会话、重负载或 worktree。

**主要瓶颈。** 内存：7 个会话与 1 项重负载同时存在时，重负载的 20 GiB 启动线是第一个约束。磁盘与 CPU 都不是当前瓶颈。

**排队安排。** 重负载一律串行。重负载启动前若 `MemAvailable` < 20 GiB，先关闭已交付的空闲 worker，不调高并发。

**最小待补测项。** 单项类型检查、单个 E2E spec、桌面打包的进程树峰值。下一次实际执行这些任务时顺带采样，无需专门校准。

**已验证运行规模。** 2026-11-29 本项目实际同时存活过 3 个 Agent CLI 会话（Lead、1 个 Claude Code Haiku worker、用户自开的 1 个 Codex 会话），没有内存压力记录。6 个 worker 的组合未实际运行过，是用户设定的上限加上述估算，不是已验证规模。

## 有效资源与计算依据

| 维度 | 有效容量/限制 | 当前剩余与占用口径 | 保护余量 | 可新增预算 | 来源 |
| --- | --- | --- | --- | --- | --- |
| CPU | 8 个逻辑 CPU；可见祖先 cgroup 的 `cpu.max` 均为 `max` | 采样时空闲 | 重负载内部 worker 已限定（Vitest 3、Playwright 1） | 不构成会话瓶颈 | `nproc`，cgroup v2 |
| 内存 | 30.29 GiB；可见祖先 `memory.max`、`memory.high` 均为 `max` | `MemAvailable` 22.92 GiB（已含 Lead 与其他程序占用）；内存 PSI avg10=0；swap 已用 0.37 GiB，不计入可用 | 会话启动线 12 GiB，重负载启动线 20 GiB，运行中低于 6 GiB 停止（项目指令） | 22.92 − 4.2（6 个 worker）≈ 18.7 GiB，低于重负载启动线；回收 2 个 worker 后约 20.1 GiB | `/proc/meminfo`、`/proc/pressure/memory` |
| 磁盘 | `/dev/sda2` ext4 295 GiB；仓库、依赖缓存、`temp/` 与 `/tmp` 同卷 | 可用 145 GiB，使用率 49% | 每卷 ≥ 40 GiB、使用率 ≤ 85% | 约 105 GiB 可增长空间；3 个额外检出约 24 GiB | `df -h` |
| inode | 1966 万 | 已用 15%，可用 1682 万 | 使用率 ≤ 90% | 充足 | `df -i` |
| 进程数 | 当前 holder cgroup `pids.max` 37,169；`user-1000.slice` 81,773 | 未紧张 | — | 不构成瓶颈 | cgroup v2 |

同机还有不属于 Huhu 的负载：Orca IDE（多个 renderer，合计 RSS 约 3 GiB）、另一个项目（`/home/wta/projects`）的 Codex 会话（约 0.32 GiB）。它们已经反映在 `MemAvailable` 里，不重复扣减，但也不归 Huhu 调度。

## 负载样本与适用范围

| 负载 | 常驻或附加成本 | 观测值 | 性质与来源 | 适用范围 |
| --- | --- | --- | --- | --- |
| Claude Code 会话 | 常驻 | RSS 0.57–0.62 GiB（`claude` 主进程，运行 2 天 15 小时的 Lead） | 实测，2026-11-30 `ps` | Claude Code 2.1.332；不含其子进程瞬时占用 |
| Codex 会话 | 常驻 | RSS 0.32 GiB（另一项目的 Codex 0.172.0，运行 16 小时） | 实测，2026-11-30 `ps` | 未计 `codex-code-mode-host` 等子进程 |
| 类型检查 + E2E + 打包叠加 | 附加 | 峰值约 27 GiB，触发 OOM | 实测，2026-11-22（见项目指令） | 证明不能叠加；单项峰值未知 |
| Vitest 定向单测 | 附加 | 未校准 | — | `maxWorkers: 3`（[vitest.config.ts](../../../vitest.config.ts)） |
| Playwright E2E | 附加 | 未校准 | — | `workers: 1`（[playwright.config.ts](../../../playwright.config.ts)），含 Electron |

## 运行时、账户与任务约束

- 会话数、worktree 数和重负载数是项目规则，由 Lead 启动前核对执行，没有宿主强制机制。核对入口：`hc ls --all`、`pgrep -af 'claude|codex|pi'` 加 `/proc/<pid>/cwd`、`git worktree list --porcelain`。
- 项目外的 Agent 会话不占 Huhu 的名额，但占同一份内存。启动前按 `MemAvailable` 判断，不能各按一份全机余量使用。
- 模型额度和 API 速率没有可用数据，不换算成会话数。额度耗尽时按[团队文件](team/huhu-development.md)的兜底分工处理。

## 项目环境与执行位置

| 项目 | 本机核验 | 要求及来源 | 状态 |
| --- | --- | --- | --- |
| Node / pnpm | Node `26.11.1`（另装 `24.22.1` 对齐 CI），pnpm `12.10.1` | `>=24`；pnpm 版本固定于 [package.json](../../../package.json) | 满足 |
| Go | `1.27.1` | 原生 PTY 最低 `1.26.0`（[go.mod](../../../native/agent-pty/go.mod)），发布 CI 固定 `1.26.7` | 满足 |
| Agent CLI | Codex `0.172.0`、Claude Code `2.1.332`、Pi `1.7.0` | 团队文件所列 CLI | 可执行 |
| Herdr Core | 宿主官方 `hc 0.1.22`（`/home/wta/.local/bin/hc`）；仓库内随包 HC 与 `scripts/herdr.lock.json` 已随 #19 03 移除 | #19 统一使用宿主官方 HC | 满足（2026-12-01 核验） |
| 桌面与测试 | `xvfb-run`、`xauth` 可用；Electron 44.9.1、Playwright、Vitest 已安装 | [package.json](../../../package.json) | 满足（2026-11-24 核验，依赖未变） |
| 新 worktree | 需要 `pnpm install`（计入重负载名额）后才能跑测试或构建 | 项目指令 | 只检出不安装时不占重负载名额 |

## 在途预留与释放

| 任务/所有者 | 位置 | 实例 | 预算 | 状态与释放条件 |
| --- | --- | --- | --- | --- |
| 当前无活跃 wave worker 或额外 worktree | 主检出 `/home/wta/projects/huhu`（`main`） | 仅当前主会话（Lead） | 1 个会话名额、1 个主检出 | 2026-12-01 已回收工作台第二波全部临时 worker（`t240`–`t247`）及三个额外 worktree（`wave-knowledge`、`wave-remote`、`wave-ux`），`MemAvailable` 22 GiB、磁盘可用 140 GiB（51%）、inode 16%。 |

2026-11-24 记录中的两套旧验收 Electron/Codex 进程树已不存在（本次进程列表中没有对应 PID），预留已释放。没有额外 worktree。

## 刷新、压力处理与未覆盖范围

- **每次启动前复测。** 新开 worker、创建 worktree、运行定向单测前：`MemAvailable` ≥ 12 GiB。启动 E2E、构建、打包、批量安装、开发服务器或全仓检查前：`MemAvailable` ≥ 20 GiB，且 `df -h`、`df -i` 满足磁盘门槛。重负载运行中可用内存低于 6 GiB、出现 OOM 告警或磁盘跌破门槛时，Lead 停止本任务的重负载，保留日志与改动。
- **失效条件。** 换机、依赖或 CLI 大版本变化、发生 OOM、#19 切换到宿主 HC 之后，重写本文件对应行。
- **未覆盖。** 各重负载的单项峰值；6 个 worker 实际同时运行的内存曲线；VMware 宿主侧配额；Windows 与 macOS 开发机（本文件只描述 `wta-ubuntu`）。补证据的方法：下一次实际执行时用 `/usr/bin/time -v` 或按进程树采样 RSS。
