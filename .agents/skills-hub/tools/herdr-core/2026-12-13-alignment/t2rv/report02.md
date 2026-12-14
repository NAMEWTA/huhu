# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rv
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rv/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rv/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md
- 执行结果 — done

## 成果与运行指针

工作目录 `/home/wta/projects/huhu`，开工主干 `429675fd3cbb01436078e01055377609d304f8d3`。本轮读取与交回时 main 的 HEAD 为 `c7c9813e7f0bef78c4ffaa98d560f607449a9ef9`。三个新增文件留在共享工作区，未暂存、提交或推送。未改产品、P7、上轮源码和业务报告。

- `tests/perf/process-tree.ts` 为 Linux、Node 24 原生入口。直接启动一条命令，继承标准流，采样器不读 cmdline、environ，不记录命令、参数、原始进程名、可执行路径、凭据或子进程输出。输出目录须为新目录。默认 1 秒一轮，`--interval-ms` 可设 100 至 60000 毫秒。普通退出沿用退出码，信号退出转发原信号，找不到命令返回 127，其他异步启动失败为 126，参数或预备失败为 125。
- `tests/perf/process-tree-sample.ts` 沿用 `temp/dev/2026-12-01-whole-project-efficiency/t298/probe.sampled.mjs` 的 smaps_rollup Pss 取法与 FD 枚举，以及 `scripts/measure-homecli-workbench.mjs` 的 CLK_TCK、stat 字段解析。采样器在树外，读取目标 FD 时无需减去自读目录。参考 `apps/engine/test/automation-cost.test.ts` 的上下文切换观测，单列真正唤醒。逐线程读取 I/O 的依据见 [Linux v6.12 的 do_io_accounting](https://github.com/torvalds/linux/blob/v6.12/fs/proc/base.c#L2857-L2922) 和本机 proc_pid_io(5)，避免进程级计数含已回收子进程产生重复。
- `tests/perf/process-tree.test.ts` 使用固定无密钥的临时 procfs 数据和短命令，覆盖错峰 PSS、退出、会话与重新托管、PID/TID 复用、I/O 与 CPU、缺项、倒退、主机网络、保留退出码和信号、拒绝覆盖目录与输出脱敏。仅源码阅读自检，终端交回观察，无实测原件。

### 交给 Lead 的串行验证

由 Lead 先核对 AGENTS.md 单项名额、内存及各级 cgroup、磁盘和 inode。下列命令各自独立，校准确认后再跑正式档。已用目录换新编号。单测也可单独用 Node 24 的 `node --test tests/perf/process-tree.test.ts` 运行。复用上轮 E2E 的两个用例，不需给产品另加入口。

```bash
cd /home/wta/projects/huhu
pnpm exec vitest run tests/perf/process-tree.test.ts
base="$PWD/temp/dev/2026-12-08-whole-system-performance/tasks/01-baseline-and-invariants"
HUHU_MIXED=calibrate HUHU_MIXED_OUT="$base/mixed-cal-02" node tests/perf/process-tree.ts --out "$base/tree-cal-02" -- pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed calibration' --workers=1 --retries=0
HUHU_MIXED=measure HUHU_MIXED_G=1 HUHU_MIXED_WARMUP_SECONDS=60 HUHU_MIXED_MEASURE_SECONDS=300 HUHU_MIXED_OUT="$base/mixed-A-g1-02" node tests/perf/process-tree.ts --out "$base/tree-A-g1-02" -- pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed workload' --workers=1 --retries=0
```

P09 和其他单项用相同入口替换双横线后的命令与参数，直接测产品可加 `--root product`。默认根按 driver 处理，Electron、Huhu、已知浏览器、HC 和 Engine 可执行名及其后代归 product，无父链且无已知归属者归 unknown。按 `setup.ndjson` 核对驱动、桌面 PID。别名、同一 PID 跨 exec 或仅凭 Node 可执行名无法准确分工，需检查 roleChanged、unknown 和原始父链。生命周期汇总用最后归属。

### 原件与判读

1. `run.json` 记录平台、起点、频率、初始主机读数和范围。`samples.ndjson` 逐轮留单调时间、墙钟和轮宽。将 epochMs 对齐混合驱动 `clock.json` 的 epoch，按协议划分准备、预热、正式、排空和退出。总成本含各段，按同计划量和正确组数另算，不能把校准或退出后观测当作正式吞吐。
2. `summary.json` 的 totals 按 all、driver、product、unknown 分列。PSS KiB、线程、FD 按同轮已发现成员求和，组内有缺值则该项本轮为空，峰值带轮号。顺序读取存在轮宽，无法保证原子快照。CPU 秒按各 PID/出生 tick 的 utime + stime 最后观测高值除以 CLK_TCK，不加子进程时间。线程按 TID/出生 tick 留计数，逻辑字符字节、存储层读写字节、取消写、切换、唤醒分别汇总。schedstats 关闭或无字段时唤醒缺测。observed 只累加已知项，结合 missing、regressions、partialTaskSweeps、raced、unreadableStats 判读。
3. 根命令独立会话，沿父链、已见会话和出生身份跟踪，保留退出者最后读数。disappeared 表示该轮未再看见。退出后连续两轮空或约 5 秒结束，survivors 列尚存的非僵尸身份。信号转送根进程组，未自动强杀脱离组的服务。Lead 须核对余留及归属。采样失败、缺原件、角色不明或观察不全的项目留待补证。核对 sampler 的 CPU、RSS、轮耗时、跳过次数和失败数，对照双方保持相同频率并做 A/A。
4. 主机不可用内存按 MemTotal 减 MemAvailable 估算峰值。网络仅为采样器网络命名空间，回环与其他接口分列，含无关流量，接口增删或重置可能影响差值。树外既有服务、首轮前已脱离的子树、轮间短命线程和进程、末次读数到退出间的消耗均可能漏计。匿名和文件 PSS 无法独立归因 SQLite 页、插件或原生分配。临时及常驻盘占用、外部请求和模型 token 等需另取证。

### 未运行的验证

Lead 独占验证名额。本终端未运行单测、命令包装实测、E2E、类型检查、lint、构建、安装、服务器或性能实验。尚未验证主机权限、采样开销、唤醒可用性、进程覆盖及校准、A/A、A′、AB/BA、持续档结果。

## 阻碍与接续

源码交回无阻碍。按上列入口交 Lead 验证，实际业务验收与 P09 整机结论由 Lead 维护。

## Lead 验收


已核对全树采样入口和进程分类，接收源码。Lead 继续验证短进程和真实混合使用场景，见 [P01](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md)。
