# A01 性能基线采集（E1–E3）验收报告

- **原票**：[01-perf-baselines-e1-e3.md](../tasks/01-perf-baselines-e1-e3.md)
- **被测提交**：`f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5`（`git diff 81ed9dc1d..f5f3dffdc --stat -- ':!.agents/'` 为空，与 `v0.0.23` 产品源码零差异；本地重新执行 `pnpm build` 生成对应 `build-info.json`）
- **平台与环境**：`win32 10.0.26300 x64`，12th Gen Intel(R) Core(TM) i7-12700（20 逻辑核），63.69 GiB RAM（采样前空闲 34.59–34.96 GiB），Node `v24.21.0`，pnpm `12.10.1`，Electron `44.9.1`。桌面实验全部运行在 Windows 独立 Win32 桌面（`CreateDesktopW` 不调用 `SwitchDesktop`，零抢占用户桌面）；Web 实验运行在无头 Chromium。
- **统计口径**：升序分位 `ceil(p * n) - 1`；内存分列 Win32 `WorkingSetSize`（含 Chromium 子进程共享 DLL 页）与 `PrivatePageCount`。
- **原始采样文件**（项目根相对路径，本机可复查，不入 Git）：
  - `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/e1-cold-start.json`
  - `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/e2-hot-ops.json`
  - `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/e3-interaction-idle.json`

## 一、实验 E1：资产字节与分阶段冷启动基线

### 1.1 构建入口资产实测（`f5f3dffdc` / `v0.0.23`）

| 产物入口 | 直接引用文件数 | 入口总原始字节 | 入口 JS 原始 / gzip | 入口 CSS 原始 / gzip | 目录总字节 | 字体数 / 总字节 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop `apps/desktop/out/renderer/index.html` | 24 | **9,583,088 B** | 8,887,989 B / **2,018,131 B** | **695,099 B** / 145,983 B | 51,647,913 B | 166 / 6,222,184 B |
| Web `apps/web/dist/index.html` | 24 | **5,039,292 B** | 4,482,563 B / **1,362,592 B** | **556,729 B** / 125,716 B | 36,729,027 B | 166 / 6,222,184 B |

主包 `apps/desktop/out/renderer/assets/index-ByZ6bpKd.js` 为 `4,027,082 B`（未压缩，gzip `887,804 B`），与规格静态审计记录完全一致。

### 1.2 冷启动分阶段耗时与进程树内存（Windows 独立桌面，串行隔离库）

| 场景 | 样本数（成功/失败） | 首次可交互 p50 / p95 (ms) | 索引可搜 p50 / p95 (ms) | 后台同步 settled p50 / p95 (ms) | 热重连 reload p50 / p95 (ms) | WorkingSet p50 (MiB) | Private p50 (MiB) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 空白首启（LaunchPage） | 3（3/0） | 854.6 / 856.0 | — | — | — | 536.0 | 347.0 |
| L1（200 笔记） | 3（3/0） | 5,068.1 / 6,088.5 | 5,215.2 / 6,123.0 | 5,283.5 / 6,237.8 | 112.6 / 125.0 | 762.7 | 566.3 |
| L2（2,001 笔记） | 3（3/0） | 9,817.1 / 12,549.8 | 10,195.6 / 12,941.3 | 10,211.0 / 12,957.4 | 109.7 / 131.1 | 800.0 | 597.9 |
| L3（10,000 笔记） | 2（2/0） | 40,339.5 / 43,541.3 | 42,116.9 / 45,380.5 | 42,132.0 / 45,395.2 | 115.5 / 138.2 | 750.4 | 550.0 |

> 探针说明与首跑记录：首轮运行因探针误写 `window.huhuHost.engineEndpoint()` 报错 0/8，已保留原记录并修正为 `window.huhuHost.engine()` 重跑通过（上述全为修正后同提交数据）。另注：E1 中“编辑保存回读”子探测调用 `notes.write` 返回失败（真实写笔记能力名为 `notes.save`，E3 抓包证实），E1 已另记录 `indexSearchOk: true` 与其余 5 个起止点，后续在 A14/A24 对比脚本中统一校准为 `notes.save` 后对同提交补测对照。

## 二、实验 E2：L3 万级库受限检索、热操作与大包导入基线

- **L3（10,000 文档）受限检索 `SearchIndex.query`（每档 10 查询，全量 BM25 参考索引严格等价验证通过）**：
  - 建索引耗时：`558.63 ms`，SQLite 内存存储：`4,644,864 B`（4.43 MiB）。
  - 0% 可见（0 篇）：10/10 成功，BM25 等价 `true`，p50 `26.34 ms` / p95 `38.14 ms`
  - 1% 可见（100 篇）：10/10 成功，BM25 等价 `true`，p50 `29.04 ms` / p95 `65.57 ms`
  - 10% 可见（1,000 篇）：10/10 成功，BM25 等价 `true`，p50 `30.13 ms` / p95 `55.53 ms`
  - 50% 可见（5,000 篇）：10/10 成功，BM25 等价 `true`，p50 `54.60 ms` / p95 `84.16 ms`
  - 100% 可见（10,000 篇）：10/10 成功，BM25 等价 `true`，p50 `96.27 ms` / p95 `132.48 ms`（远超 ≤ 25 ms 目标）
- **L3 Engine（10,000 笔记 + 2,000 任务）热操作**：
  - `boot()` 耗时：`4,259.74 ms`，启动后 Engine RSS `247.7 MiB`。
  - `notes.read`（30/30 成功）：p50 `16.78 ms` / p95 `35.46 ms` / max `59.00 ms`。
  - `tasks.list`（2,000 任务，3/3 成功）：p50 `13.05 ms` / p95 `14.19 ms`。（注：`tasks.read` 探针 0/30 因传入参数格式不匹配未命中，A12/A24 复测按真实 `tasks.get` / `tasks.read` schema 对齐补采）。
  - **2,000 外部文件变更事件循环阻塞**（20ms 采样器，93 样本）：总耗时 `5,745.08 ms`，阻塞 p50 `10.96 ms` / p95 `108.75 ms` / **max `1,457.45 ms`**（严重超出 < 50 ms 目标）。
  - **长文键入探针（50 KB 笔记）**：L3 索引期间 25s 内 ProseMirror 未挂载完成（`editorReady: false`），侧面印证 L3 大库首屏阻塞严重。
  - **5,000 行未虚拟化 SFTP 表格基线首绘**：`322.20 ms`（5,000 DOM 行，远超 ≤ 50 ms 目标）。
- **固定 64 MiB 大包导出与同步 `importPackage`（`readFileSync + unzipSync`）**：
  - 导出 `2,100.71 ms`（zip `67,127,283 B`），导入 `186.58 ms`（9 文件，1/1 成功），RSS 由 `274.06 MiB` 升至峰值 `386.84 MiB`（单次峰值增量 **+112.77 MiB**）。

## 三、实验 E3：交互响应 INP 与 6 态 60 秒空闲基线

### 3.1 高频交互单次首次反馈与整轮 INP（Desktop 29/29 成功、Web 31/31 成功）

| 交互场景 | Desktop 首次反馈 p50 / p95 (ms) | Desktop round INP p50 / p95 (ms) | Web 首次反馈 p50 / p95 (ms) | Web round INP p50 / p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| 模块切换（Home/Notes/Tasks/Settings） | 17.7 / 46.4 | 93.7 / **162.6** | 20.8 / 135.5 | 32.0 / **160.0** |
| Rail 展开/收起 | 9.7 / 12.5 | 288.5 / **305.9** | 11.0 / 32.1 | 32.0 / **65.4**（wall p95 346.5） |
| 命令面板开合（`Ctrl+K` / `Esc`） | 18.0 / 31.7 | 40.6 / **50.1** | 13.9 / 138.8 | 32.0 / **176.0** |
| ActionMenu 打开 | 11.9 / 13.9 | 16.0 / **81.2** | 9.2 / 29.4 | 32.0 / **86.5** |

### 3.2 6 态 60 秒后台空闲请求与进程树内存采样（Desktop + Web 无工作对照）

| 状态（每态 60s） | API 请求总数 | 请求分布 | WorkingSet p50 / max (MiB) | Private p50 / max (MiB) |
| --- | ---: | --- | ---: | ---: |
| 1. `idle_clean`（Home 无工作） | 0 | 无 | 838.1 / 1,036.9 | 627.8 / 832.9 |
| 2. `dirty_draft`（Notes 脏稿） | **7** | `notes.save:1, home.summary:1, home.notes.recent:1, wiki.pages:1, knowledge.search:1, vault.list:1, notes.list:1` | 793.3 / 851.2 | 581.2 / 643.0 |
| 3. `active_terminal`（启用 HomeCLI） | 0 | 无 | 792.5 / 793.2 | 580.2 / 580.9 |
| 4. `oauth_mcp_view`（设置页） | **8** | `tasks.list:3, vault.list:3, notes.list:2` | 802.2 / 819.8 | 589.3 / 608.0 |
| 5. `plan_due`（自动化页） | 0 | 无 | 784.4 / 811.9 | 568.7 / 597.4 |
| 6. `disconnect_reconnect`（重载重连） | **6** | `gateway.get:1, home.summary:1, home.focus.get:1, tasks.list:1, settings.get:1, home.notes.recent:1` | 763.7 / 837.0 | 548.4 / 622.7 |
| Web `idleClean60s`（无头 Chromium） | 0 | 无 | — | — |

## 四、合规核验与结论

- `git status --short` 核实产品源码零修改；采样期间空闲 RAM 始终 ≥ 34 GiB、D 盘剩余 249.93 GiB、C 盘未新增明显占用，未触发任何资源红线。
- 未覆盖限制：本轮全部为 Windows 11 宿主实测；Linux 真实桌面与 macOS 数据待 CI 或对应环境补充。
- **前次裁定更正（2026-12-23）**：已按原数据进入 Wave 1，但不具备 A01 全项通过证据。原始数据不覆盖。E1 的 `notes.write` 不是保存入口；E2 仅直接调用 `SearchIndex`，只对一种查询比对路径和近似分数，任务读取全失败，列表未核实 2,000 条，外改在采样线程同步写入，长文未就绪，SFTP 为脚本临时表格。E3 的启用 HomeCLI、设置或自动化页、reload 分别不能单独证明活动终端、OAuth 在途、计划到期、实际断线重连；Web 仅有无工作态。这些数据只反映原脚本实际操作，不用于相应产品目标的提速或达标结论。
- **补采**：以主检出 `a00bde66f`（`git diff 81ed9dc1d a00bde66f -- ':!.agents/'` 为空）的产品和可核实构建为旧侧，修正驱动另存 `baselines/calibrated/`，同一驱动测新侧，按真实回读和状态证据统计。未补齐前保留缺口。

## 2026-12-23 校准后旧侧分项实测

主检出 `a00bde66f9691d69227522265ed4734abd863f3b`，与 `81ed9dc1d` 在 `.agents` 外无差异，Windows x64，交流供电，非独占 CPU、验证名额独占。目录前缀 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/calibrated/e2/`。由独立桌面启动 `node run.mjs --root D:/Document/code/huhu --phase reads,package --label old01 --power ac --idle shared --timeout-sec 900`（脚本相对上述前缀）。`old01-20261223T032758406Z-1b780dcf/{events.ndjson,report.json}` 记录各次原始值、输入/脚本摘要与分位。产品前后干净，最低可用内存 32.38 GiB，最低卷余量 42.48 GiB。分位只含成功，升序 `ceil(p × n) - 1`。

| 入口 | 成功/失败/超时 | p50 / p95 毫秒 |
| --- | --- | --- |
| L3 notes.read | 30/0/0 | 14.60 / 21.74 |
| L3 tasks.read | 30/0/0 | 1236.33 / 1759.05 |
| notes.list 全 10,000 笔记 | 3/0/0 | 42.03 / 54.18 |
| tasks.list 全 2,000 任务 | 3/0/0 | 1449.17 / 1601.19 |

- 真实回环 HTTP 至解码，计时外校验正文和条目，列表预检总数及去重集合。含播种、启动、等待索引和预检，reads 共 75 次成功。旧侧两项单读 p95 均高于 15 ms，尚无新侧结论。
- 确定性 64 MiB 载荷包 SHA-256 `526b0c2406f002e7d64d226a5aa58f6aac7b5f6bd807a9dbef4b2a18fe3c07ab`。准备 1/1；同步导入 1/1，164.67 ms，工作进程累计峰值 RSS 270,778,368 B（导入返回时，另进程准备），9/9 摘要吻合，暂存 0。失败、超时均 0。取消 1 项跳过（旧同步接口无中途取消窗口），故驱动返回 `partial`、退出码 1，非通过取消测试。

`--phase dispatcher,index --label old02 --timeout-sec 1800`：`old02-20261223T033107496Z-8d0be394/{events.ndjson,report.json}`。CLI 真实 Dispatcher 共 250 成功、失败/超时/跳过均 0（夹具 1、策略后首查 5、预热 40、热查 200、控制 4）。逐次对纯可见集合核对命中、分数、顺序、限额和审计；控制含撤权、互补主体与工具关闭。下表单位 ms，热查混合固定 8 种查询各 5 次，不含首查、预热和对照校验，分查询见原始 series。另单测 `SearchIndex` 夹具 1 + 查询 50 均成功，不并入 Dispatcher。

| 可见度 | 首查 rare | 热查成功 | p50 | p95 |
| --- | ---: | ---: | ---: | ---: |
| 0% | 82.60 | 40 | 62.28 | 83.28 |
| 1% | 163.84 | 40 | 101.89 | 136.31 |
| 10% | 304.01 | 40 | 401.74 | 511.51 |
| 50% | 1654.29 | 40 | 1498.80 | 2007.05 |
| 100% | 2640.04 | 40 | 2813.84 | 4022.99 |

本轮为旧侧探查。[E2 独立复核](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gy/report04.md) 重算以上读数一致，但轮换后的审计只看长度、末条属性和内存/磁盘一致，不能证明每条均前进；纯库和被测入口共用检索代码，仍需独立哨兵。不能据此认定完整授权矩阵或新侧达标。

`--phase editor,sftp,watch --label old03 --timeout-sec 900`：`old03-20261223T033816768Z-08f0876f`。L3 编辑器准备及工作台 10 项成功，打开 50,000 B 长文超时 1（169,584.96 ms），未到达按键 20 项和保存 1 项。真实 FileTable 首屏双帧代理 5/5、p50 643.10 / p95 711.80 ms，未证明 5,000 项中段完整性。外改独立 PID，准备与测量 10/10，首事件 520.89 ms、2,000 唯一事件到齐 6,141.68 ms、重复 0、索引核对 2,000 项，20 ms tick 超额最大 3,761.60 ms，不当作单个回调耗时。三阶段合计 26 成功、0 失败、1 超时、21 跳过。保留原驱动在同级 `../old01-03-driver/`（9 个摘要核对相等）。`t1h3/task02.md` 校准后重测。

E1/E3 原驱动副本 `../e13-d1-driver/`。原构建 Desktop、Web 各 24/24 直接引用文件名、长度及两目录总字节与旧记录吻合。Windows 桌面 `--mode diagnostic --suite cold --case all --tier L1 --runs 1`，系统显示设备报告 100 Hz，非 60/120，旧驱动只可标 unknown。`../e13/results/diagnostic/2026-12-23T03-47-51-872Z-cold-desktop-787a8788-a723-4277-901c-902bfeef911a/result.json`：空白操作成功但清理失败导致该轮无效，恢复 1 轮未启动。确认无该轮 Electron/Node 残留且临时目录无链接后，仅回收该轮 8,287,512 B 的 scratch。结合 [E1/E3 独立审查](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gz/report05.md) 交 `t1hc/task01.md` 校准，不能据诊断记录宣布通过。

### 12:08 · 旧版 Windows 独立桌面复测

`t1hc/report01.md` 校准退出前捕获进程、六阶段与事件采样，九个脚本逐一核对。主检出 `a00bde66f` 产品等同 `v0.0.23`，构建与上轮一致。主检出 `temp/skills-hub/dev/2026-12-22-workbench-delivery-program/` 下的 `e13-old-cold-d2.json` 经 `with-verify-slot.mjs`、`lead-run.py` 和 Win32 隔离桌面执行。交流电、共享负载，设备报告 100 Hz。原件 `baselines/calibrated/e13/results/diagnostic/2026-12-23T04-08-06-435Z-cold-desktop-599b0795-e8ef-4f5a-887b-8f58d3f083f2/result.json`。L1 无库首启及自动恢复各 1/1，0 失败、超时、跳过，均 eligible，所见后代无残留，临时目录已删除。此为排障样本，不能代表正式分位或提速。

### 旧版 L3 · E2 第二版探针

沿用 Windows 主检出、独立桌面、交流电及共享负载，入口 SHA-256 `55a5759c126d926068f3efcebe4a7b291936d12fbb87ffcfa656fd18e035c66c`。完整脚本摘要及参数见 `baselines/calibrated/e2/old04-*/report.json`。保留每项的 `events.ndjson`。

- `--phase editor` 使用真实 Web 直达 50,000 B 长文。登录、路由及工作台确认成功。定位 89,006.47 ms 超时，最后 4.66 s 才观察到 notes.read 请求，未确认返回。12 成功，1 超时，23 未到达，含键入及保存。未残留 scratch。两轮未达，交 t1hf/task01 诊断。
- `--phase restricted` 按 CLI 主体执行 200 项检查，200 通过，失败、超时、跳过均为 0。0% 可见时 30 项正确拒绝。1%、10%、50%、100% 下 notes.read 各 30 项，p95 分别为 10.37、10.37、11.54、12.05 ms。tasks.read 不适用笔记可见度，按同五种上下文共 30 项，p50 为 1123.92 ms，p95 为 1461.28 ms，独立于桌面热读。另验证边界、撤权、关闭工具与审计窗口前进。
- `old04-search-20261223T041340223Z-c0abdba3`，`--phase dispatcher,index`。调度组 255/255，微基准组 51/51，失败、超时、跳过均为 0。另以主检出批次临时目录的 `dispatch-check.py old04-search` 逐条核对 200 次热查询的成功状态、结果摘要、纯可见语料等价性及审计窗口前进。每档 8 种查询各 5 次，以下按档混合取分位（毫秒，首查、预热、对照校验另计）。仅旧端探查。

| 可见度 | 成功 | p50 | p95 | 最小–最大 |
| --- | ---: | ---: | ---: | ---: |
| 0% | 40 | 49.54 | 69.19 | 29.95–74.98 |
| 1% | 40 | 74.37 | 121.10 | 53.56–134.51 |
| 10% | 40 | 291.29 | 439.59 | 236.17–451.69 |
| 50% | 40 | 1335.43 | 1668.05 | 1084.19–1828.15 |
| 100% | 40 | 2500.28 | 2974.90 | 2187.73–3136.56 |
### 旧版 L3 · 读、外改、导入与 SFTP

原件根同上，Windows 独立桌面，单个验证槽，启动参数见总编排同名 JSON，进程监控与输出在本票临时目录各运行名下。主检出未换版。这里的 p95 按成功样本升序取 ceil(0.95n) 项。

- `old04-ops-20261223T041900975Z-6fdb8f7e` 的 reads 组 75/75，0 失败。桌面 notes.read 和 tasks.read 各 30/30，p50、p95 分别 16.30、21.23 ms 和 1206.49、1708.20 ms。与 CLI 权限组分列。
- 同次 watch 11/11，0 失败。2,000 项外改首项 645.54 ms，全部到达 4216.14 ms，最终检索确认 2,000。45 拍中最大计时器延迟 2712.19 ms，不折算为某个回调的连续阻塞。
- 同次导入 64 MiB，包 SHA-256 `526b0c2406f002e7d64d226a5aa58f6aac7b5f6bd807a9dbef4b2a18fe3c07ab`，1 成功、0 失败，169.48 ms，9/9 文件摘要相符，0 暂存残留。旧同步 API 无中途取消，跳过。进程树 RSS 含共享页、可能重复计算，观察值 298,905,600 B，私有 312,041,472 B。导入窗口仅 1 次完整扫描，耗时 104 ms，最大间隔 107 ms，可能漏峰。t1hd/report03 提醒校正边界。按单调时钟向内取整后，复查用批次临时目录 e2-rss.py，参数为 old04-ops/process-tree.ndjson、38808、1797999708105、1797999708272。原件第 2125 行，扫描从 1797999708165 到 1797999708269，根进程创建于 1797999707333，两个后代也在导入前已创建。相邻两次扫描均跨界，不能算进来。仅报告观测值，不能推定真实峰值。
- SFTP 的 old04-ops 和 old05-frame 各 5 轮首屏均失败。原断言把跨行组间隙限制为 3 px，实际表头底边 34，首行上边 38。按实际样式的 border-spacing 核对跨组两段及组内一段间隙，保留行号、顺序、位置与返回断言。驱动副本在 calibrated 目录的 e2-old04-driver、e2-old05-driver、e2-old06-driver。
- `old06-geometry-20261223T042532828Z-97d3e53b` 组内 11/11，5 轮操作 5 成功、0 失败。每轮向表格传入 5,000 个文件，旧版挂载全部 5,000 行并核序，首屏与视口相交 19 行（第 19 行部分可见）。另查中段、末尾与返回顶部。不含远端传输、解析、构建和浏览器启动。双帧回调首屏代理 1610.9、1634.8、1697.8、1807.9、1961.7 ms，p50 1697.8，p95 1961.7 ms。小样本只作排障。
- E1 Web 登录实取资源 1 成功、0 失败。原件 `e13/results/diagnostic/2026-12-23T04-22-57-940Z-assets-web-c58ce1b4-e969-4971-a080-338deaf3eb39/result.json`。长文两次超时已由 t1hf/report01.md 给出诊断，保留失败和旧窗判定，拆开读请求、响应与编辑器挂载。