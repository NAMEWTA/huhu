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
### E1 · 旧版独立进程恢复诊断

L1 见 12:08。L2、L3 主检出 `5f5fa7f6cecb15609a3e9a7599255bdebe990d69`，产品相对正式版未变。Windows 独立桌面，交流电、共享负载，100 Hz，单槽依次运行。各级恢复均为 1 成功、0 失败、0 超时、0 跳过，另有 L1 空白配置 1 成功。报告 stable、eligible、清理均通过。空白首次就绪 1302.89 ms，首次有效操作 1472.98 ms。以下每格一条原始观测，耗时毫秒，RSS 按进程树累计工作集字节，共享页可能重复。末段取最后 min(10 s, 半窗)，可能含编辑和重连，不代表静置首页。热重连从重载起算，其余从启动起算。后台列为首页计数、摘要、非索引状态的首个联合观察上界，不能替代全局同步完成。

| 级别 | Home 就绪 | 首个有效操作 | 热重连 | 可搜上界 | 开始输入 | 保存回读 | 后台上界 | RSS 峰值观测 | RSS 末段中位数 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 200 | 6003.80 | 6148.79 | 661.02 | 5545.04 | 8352.83 | 9291.48 | 6123.73 | 1044705280 | 1043890176 |
| L2 2,001 | 9981.48 | 10136.97 | 516.19 | 10481.98 | 12734.47 | 13178.27 | 10620.80 | 1053007872 | 1052127232 |
| L3 10,000 | 7518.91 | 7695.72 | 504.00 | 11522.44 | 13257.14 | 13695.06 | 11528.83 | 1120923648 | 1120014336 |

L2、L3 参数分别为 `e13-old-l2-d3.json`、`e13-old-l3-d3.json`，实际目录见同名 out.log 首行。原件在 `baselines/calibrated/e13/results/diagnostic/2026-12-23T04-45-22-272Z-cold-desktop-1448a78b-0c60-43fb-8eba-8796d937782a` 和 `2026-12-23T04-46-05-737Z-cold-desktop-669fbfa0-4cb7-4bfb-8a9f-a5776bf0ab77` 下各自的 result.json。导入内存收窄区间的复算结果见主检出总编排临时目录 `rss-old04-window.txt`。

### 旧版 L3 · E2 长文诊断第三轮

`5f5fa7f6c`，Windows 隔离桌面，交流电、共享负载，沿用 10,000 篇笔记、2,000 任务和 50,000 B 目标长文。参数 `old07-editor.json`，原件 `e2/old07-editor-20261223T044847147Z-600cf95b` 中的 events.ndjson 与 report.json。脚本副本 `e2-old07-driver`。客户端相对时间（ms）按事件发生时刻，不能用转发到收集器的时刻倒推操作耗时。

- 工作台 576.66，目标读请求 66559.37，核对正文 91971.71，标题 92378.85，可编辑 146392.62，核对首尾及模式 146423.48。原工作台后 89 秒的标题窗仍超时，不能改判。
- 首个保存请求 147613.10，等待回执超时。没有重发。只读核对接口和磁盘均为原始内容和版本，未取得编辑后的成功回读。自动化流程正常退出并清理不代表业务成功。
- 原始键入 20/20，但回读失败，合格按键 0。样本结算 14 成功、20 失败、2 超时、1 跳过。输入 p95 留空，未证明达到 12 ms。诊断增加 IPC 与观察成本，不能直接参与正式配对。

t1hd/report05 另核第三轮长文。原 89 秒窗口末端，目标读尚未进入 Dispatcher。到达后的处理约 25 ms。应用发起一次保存，进入派发时客户端已等回执超时。现场回读原件是该时刻的观察，不能推断后续一定未写。正式候选仍须独立核验，旧端没有合格的长文输入分母。

### 旧版 E3 · 双端交互诊断

Windows、同一主检出及共享负载，`e13-old-round-web-d3` 与 `e13-old-round-desktop-d3`，诊断原件路径以各自 out.log 首行为准。每端各 1 轮、16 项可达并完成，失败、超时和跳过均为 0。整轮 INP 原始值 Web 56 ms、桌面 112 ms。不得把单轮数值推断为稳定的跨轮 p95。下表为首次反馈，单位 ms，与整轮 INP 分列。

| 操作 | Web | 桌面 |
| --- | ---: | ---: |
| rail-expand | 34.5 | 33.5 |
| rail-collapse | 35.8 | 37.2 |
| switch-tasks | 35.5 | 34.7 |
| switch-settings | 45.9 | 44.2 |
| switch-home | 18.8 | 20.2 |
| palette-open | 29.9 | 31.8 |
| palette-search | 18.4 | 15.3 |
| palette-close | 11.6 | 6 |
| island-open | 14.5 | 14.8 |
| island-close | 12.8 | 11.6 |
| switch-notes | 50 | 61.5 |
| open-editor | 813.2 | 845.9 |
| menu-open | 37.3 | 40.7 |
| menu-dispatch-open-dialog | 193.3 | 212.2 |
| dialog-close | 12.7 | 17.3 |
| return-home | 30.9 | 30.3 |

### E2 · 64 MiB 固定包补测

Windows 独立桌面，`5f5fa7f6c`，同包同脚本，同一电源、负载和成功条件。主检出总编排临时目录中保留 e2-rss.py、e2-rss-old08.py、e2-rss-fast.py 三份监控实现及两轮同名参数。进程树按 PID、PPID 及创建时间核对，只统计调用区间内完整扫描，工作集可能重复计算共享页。私有字节另报。两轮均因取消不适用而整组 partial、退出 1，不标成全通过。

- `old08-package-20261223T050015307Z-655fe8c7` 导入 1/1，0 失败，142.4065 ms，旧同步 API 取消跳过 1。离线重算失败，clock or sequence discontinuity。Python 3.12.14 报告原单调时钟分辨率 15.625 ms，高于 12 ms 的采样周期，原件存在长度为 0 的扫描。此轮内存不合格。
- `old09-package-20261223T050206848Z-b051a5c8` 改用 QueryPerformanceCounter 计算间隔，精确系统时钟界定绝对窗，原有连续性、密度与进程归属门槛不变。导入 1/1，0 失败，0 超时，131.305 ms，9/9 文件一致，0 暂存，无法取消跳过 1。传入 e2-rss-fast.py 的参数为 old09-package/process-tree.ndjson、25588、1798002130950、1798002131079。离线复算见 rss-old09-window.txt，8 次合格完整扫描，排除 2 次跨界，间隔中位数 12.536 ms，最大间隔 20 ms，最长扫描 15.0795 ms。三进程观测峰值 RSS 302,817,280 B，私有量 313,126,912 B。更短的峰值可能漏采。监控器发生变化，不把两次耗时之差解释为提速。

### E1 · 两端实际入口

- 旧侧 D3：桌面无库与恢复首页首轮各失败一次。自定义协议在 Resource Timing 中没有对应条目，CDP 已取得 33 和 35 份可逐字节验证的响应。独立 Web 登录和 Home 各 1 成功、0 失败，直达 Notes 1 失败，均已清理。桌面无 Web 登录和启动即直达 Notes，Web 无空白库，分别标为不适用。
- D4 为临时目录 e13-assets-d4。仅当桌面所有被计量项都缺少对应 Resource Timing 时，要求逐个作用域、非缓存、成功结束和响应体逐字节等于构建内容。缺失的 Resource Timing 数据保留为空。两项桌面入口各 1 成功、0 失败，33/33 与 35/35 逐字节一致。Web Notes 再次未通过，独立 Worker 的同源 GET 空 loader，实际状态 200、解码 179 B，构建大小相同。未确认完整归属，交 t1hm/task01 只读诊断。
- 下表只报可操作前入口部分。桌面为现有主进程下禁用缓存重载，Web 为全新无头上下文，不并为冷启动。脚本及资源原件见 e13-old-assets-desktop-d3、e13-old-assets-desktop-d4、e13-old-assets-web-d3 和 e13-old-assets-web-d4 的 out.log 首行。分列入口、首个动作及尾窗，不能推断未归属代码属于某个停用插件。

| 宿主及入口 | JS gzip B | CSS 原始 B | 字体 B | JS 解析或编译 ms | HTML 解析 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop 空白 D4 | 2018131 | 695099 | 423684 | 11.949 | 3.606 |
| Desktop Home D4 | 2018131 | 695099 | 611008 | 16.135 | 2.685 |
| Web 登录 D3 | 1362592 | 556729 | 428668 | 105.871 | 2.041 |
| Web Home D3 | 1362592 | 556729 | 611008 | 138.403 | 3.467 |

### E3 · 旧版双端六态 60 秒实测

Windows 独立桌面与无头 Web，旧侧 `5f5fa7f6cecb15609a3e9a7599255bdebe990d69`，交流电、共享负载、宿主 100 Hz。主检出 A 临时目录 baselines/calibrated/e13/results/formal 下的 idle-desktop 与 idle-web 原件，启动参数在总编排临时目录的 e13-old-* 同名 JSON。表中每格按桌面 / Web 排列。每状态每宿主各 1 次合格，合计 12 次，另 1 次清理失败。请求按半开区间内渲染页实际发起统计。计时器触发和逐帧回调不能等同系统唤醒。数值取单次观察，无分位结论。

| 状态 | HTTP | WS 事件 | TimerFire | 帧回调 | 稳态进程树 RSS B |
| --- | ---: | ---: | ---: | ---: | ---: |
| 无工作 | 0 / 0 | 0 / 0 | 20 / 19 | 0 / 0 | 794697728 / 570056704 |
| 脏稿 | 24 / 24 | 0 / 0 | 90 / 54 | 0 / 0 | 874962944 / 640040960 |
| 活动终端 | 117 / 0 | 0 / 0 | 136 / 17 | 0 / 0 | 862404608 / 609390592 |
| OAuth 等待 | 60 / 60 | 0 / 0 | 91 / 89 | 0 / 0 | 897859584 / 652242944 |
| 计划到期 | 5 / 2 | 7 / 3 | 22 / 20 | 0 / 0 | 828706816 / 574586880 |
| 断线重连 | 32 / 27 | 6 / 6 | 49 / 44 | 2 / 0 | 802426880 / 576598016 |

- 无工作态两端未观测到请求。脏稿均为 notes.read，保留冲突检查，A19 复核事件与断流处理。两端回环终端均真实活动，桌面为 ssh.fileSessions.directory，须按文件面板可见性另验，不能只据次数认定无用。OAuth 等待均为 mcp.oauth.status。
- 到期前查不到计划实例，到期后仅一条同一实例回执，任务已完成所以跳过，未发通知。仅确认发生区间，未测得精确触发时刻。Web 首轮 e13-old-web-plan_due-01 在 60 秒后关闭 Chromium 超时，清理失败，不入合格样本。原进程退出且后代余数为零，三处监听已复查。核对同名、创建时刻、无重解析点，自动审批策略拒绝递归清理。保留合成夹具 e13/scratch/case-9GCjOA（270817 B）。同条件 e13-old-web-plan_due-02 成功且自动清理。
- 两端断线后在原文档打开第 2 条连接，均收到控制端新增的真实任务事件，非 reload。各次成功记录均复查无外连、无残留进程、目录回收和测量前后身份。未覆盖其他刷新率、低电量、休眠和跨机条件。

### E1 · D5 专用 Worker 取证

依据 t1hm/report01 的只读诊断，保留旧脚本并在 e13-assets-d5 中仅增加观测。e13-old-assets-web-d5，旧 Web Notes 0 成功、1 失败，清理完成。父请求、同页 Resource Timing、专用 Worker 与页面创建事件各 1 次，状态 200，传输 479 B、编码和解码 179 B，非重定向。按原 D4 条件逐项记录，只缺正时长。此轮 startTime 3821.9 ms、responseEnd 3816.2 ms、duration −5.7 ms，同页终点 7084.2 ms，原值保留，不能按绝对值或 0 归算。Worker target ID 与原请求 ID 相符，页面观察到完成，子目标启用 Network 后未收到该请求的完成事件，未取得响应体。保留未归属，未补取脚本。其他 63 项匹配。独立复核见 t1hp/task02。
### E3 · 旧侧固定交互正式采样

Windows 独立桌面和 Web 无头 Chromium，主检出 `5f5fa7f6cecb15609a3e9a7599255bdebe990d69`，交流电、共享负载，宿主设置 100 Hz。页面实际帧间隔见逐项原件，不能据设备设置认定实际动画刷新率。每端 4 批 × 5 轮，桌面与 Web 交替，L1 每轮独立页面，16 项动作，每端 320/320 成功，20/20 轮具备完整计数，0 失败、0 超时、0 删失。原始输入至目标状态的首个 rAF 是绘制前代理。Event Timing 按非零 interactionId 分组，每轮少于 50 个交互取最大值，跨 20 轮取升序第 10 和 19 项，未平均各批分位。

| 指标，单位 ms | 桌面 p50 / p95 | Web p50 / p95 |
| --- | ---: | ---: |
| 整轮 INP | 96 / 112 | 48 / 64 |
| 菜单收起反馈 | 17.3 / 21.7 | 14.9 / 19.9 |
| 点击至弹窗出现 | 183.4 / 191.4 | 181.8 / 189.9 |
| 点击至弹窗可操作 | 185.4 / 194.1 | 183.7 / 192.1 |

两端均 0/20 轮在菜单移除之前出现弹窗，收起反馈在 16 ms 以内分别 8/20、15/20。下表按动作分列首次反馈，分母为每端每项各 20 次。与点击回调起算的时间有差异，不能互换。

| 动作 | 桌面 p50 / p95 ms | Web p50 / p95 ms | 桌面 / Web ≤16 ms 次数 |
| --- | ---: | ---: | ---: |
| rail-expand | 35.8 / 41.0 | 34.8 / 36.1 | 0 / 0 |
| rail-collapse | 36.6 / 40.9 | 35.7 / 39.2 | 0 / 0 |
| switch-tasks | 27.0 / 35.9 | 25.3 / 34.9 | 0 / 0 |
| switch-settings | 40.0 / 51.5 | 34.4 / 43.9 | 0 / 0 |
| switch-home | 17.4 / 22.4 | 16.1 / 22.7 | 2 / 9 |
| palette-open | 26.0 / 33.3 | 22.2 / 34.0 | 0 / 0 |
| palette-search | 14.1 / 20.6 | 11.2 / 15.0 | 13 / 20 |
| palette-close | 7.3 / 15.9 | 10.4 / 17.3 | 19 / 17 |
| island-open | 14.3 / 19.6 | 15.1 / 20.9 | 17 / 16 |
| island-close | 12.4 / 14.2 | 11.0 / 13.2 | 19 / 20 |
| switch-notes | 34.1 / 49.1 | 30.6 / 45.1 | 0 / 0 |
| open-editor | 747.0 / 779.0 | 568.6 / 797.1 | 0 / 0 |
| menu-open | 21.9 / 33.4 | 22.3 / 31.4 | 0 / 0 |
| menu-dispatch-open-dialog | 185.4 / 194.2 | 183.8 / 192.2 | 0 / 0 |
| dialog-close | 10.1 / 13.5 | 9.2 / 15.1 | 20 / 20 |
| return-home | 19.2 / 31.9 | 20.7 / 31.8 | 0 / 2 |

命令参数为主检出总编排临时目录 e13-old-{desktop,web}-round-0{1,2,3,4}.json，各自输出首行指向 baselines/calibrated/e13/results/formal 下的 result.json。interaction-summary.py 第一次漏拼路径的 results 目录，读文件失败。仅改读路径后汇总成功，round-summary-old-01.json 保留 8 份原件位置及摘要。未重采样。旧版结果只作单侧基线，候选仍需同条件双侧交替对比。

### 旧侧封存目录

主检出 A 临时目录 `baselines/calibrated/catalog-old-1336/` 由总编排临时目录 catalog-calibrated.py 按原件生成，同名的首批汇总仍在原路径。索引记录旧版原件相对位置、SHA-256、失败及适用范围。三份已回读，记录数量指运行文件数，不能用作通过数。

| 文件 | 数量 | SHA-256 |
| --- | ---: | --- |
| e1-cold-start.json | 11 | 58a8dad7c5b3c8eb545ba8f4fe7f751f812661b6ebba121f2cf22d24572d3b8f |
| e2-hot-ops.json | 12 | 1b0c5c5e31456b45b423d5f8599d4fd7c2d4881a4840de824bbd5323471d1c62 |
| e3-interaction-idle.json | 23 | f2900b19a3d1fed89b86104eb3d6d0db26cf5c9210892115dfc4a18c09532574 |

D6 Web Notes 诊断 0 成功、1 失败，目录已回收。主检出 A 临时目录 e13-old-assets-web-d6 指向样本。其余 63 项匹配，专用 Worker 的同次请求出现原目标 dataReceived 和 loadingFinished，但缺完整响应记录且观察会话有 1 个错误。未触发窗后脚本核对。第二次观测 duration 为 −5.2 ms，传输 479 B，解码 179 B。未将等长当逐体匹配，未放宽原条件，交 t1hq/task01 复核。
### E1 · Web Notes 的入口子集与补充证据

t1hq/report01 核对 D6，同一 CDP 时钟的父发起 3558.529 ms、子完成 3570.300 ms，均在入口结束 4047.622 ms 之前。二者相差 11.771 ms，不能当作纯下载耗时。D5/D6 逐体核准子集均有 63 份。另 1 条未配对的 RT 与 Worker 属于同一候选，不能重复算。

为核准该脚本的逐文件 gzip，按两份只读建议在 D7 同窗测量完成后单独读已解析脚本，分开记录取体失败和通信错误。Windows 无头 Web，L1、旧侧 `5f5fa7f6c`，交流电共享负载。原件 `e13-assets-d7/results/diagnostic/2026-12-23T05-40-49-022Z-assets-web-2cf5f5bb-e7b4-4369-bda2-ac0f7ffd8b94/result.json`。诊断 0 成功 1 失败，0 超时，清理通过。仍报 incomplete-loaded-assets，未降低原始覆盖标准。

- 入口 63 份逐体匹配，JS gzip 2,772,110 B，CSS 918,165 B，字体 612,220 B（11 个，加载 p50/p95 623.552/668.369 ms）。主线程 JS 解析或编译 322.356 ms，HTML 解析 3.412 ms。
- 同源 Worker 在入口发起，Playwright 同一请求在封窗前完成，状态 200。RT start 3674.5 ms、responseEnd 3670.4 ms，保留 duration −4.1 ms。封存 trace 和内存后核对原目标的唯一上下文、外部模块、脚本 ID 与全 URL，未暂停或补发请求。解析源码按 UTF-8 逐字节匹配构建，179 B，gzip 149 B。加入这项不同来源的字节后 JS 共 8,821,963 B，逐文件 gzip 2,772,259 B。没有网络逐体证明，未测执行量、运行时依赖和 Worker 解析时间。不能据此签认同候选性能通过。
含 D7 的最新只读索引 `baselines/calibrated/catalog-old-1348/` 保留相同原始记录，E1 增至 12 份，e1-cold-start.json 的 SHA-256 为 `4508886a11e13a2eb95a1811ce03ff088fdacfb6a6ba20276da2acc663c306d9`。E2、E3 数量和摘要均与 13:36 版一致。
### A12 前同探针复采旧侧 · Windows

2026-12-23 14:09–14:16 UTC+8，主检出 b2897753db77f132313ee6fcda4ee62625c5f18c 相对 v0.0.23 仅 .agents 差异，起止提交一致，产品干净。old04 之后 editor、engine、run、sftp-entry 四个 mjs 曾变动。为复测同条件另存 a12-old-cal1-20261223T060903221Z-c1ef08af，旧件不覆盖。独立桌面、Node 24.21.0、交流电、共享负载，未清操作系统缓存。基线目录的 e2/run.mjs --root D:/Document/code/huhu --phase dispatcher,index,reads,restricted,watch --label a12-old-cal1 --power ac --idle shared --timeout-sec 1800。五个独立进程串行，含准备、核实共 592 成功、0 失败、0 超时、0 跳过。各耗时为成功样本最近秩 p95，单位 ms。内存列按各阶段 Node 进程 maxRSS 计字节，不含监督进程和子进程，不能作为桌面总体内存结论。

| 阶段 | 成功 | 进程峰值 B | 选列 |
| --- | ---: | ---: | --- |
| dispatcher | 255 | 364548096 | 五档 rare 热读各 5 成，74.93 / 88.41 / 414.30 / 1254.44 / 2631.19 |
| index | 51 | 235716608 | 原查询 0/1/10/50/100% 各 10 成，43.92 / 49.51 / 50.93 / 94.13 / 177.15 |
| reads | 75 | 602492928 | 1 万篇笔记、2 千项任务。笔记与任务单读各 30 成，20.95 / 1612.98。列表各 3 成，45.04 / 1812.24 |
| restricted | 200 | 595333120 | 零可见拒绝 30 成，2.65。其余四档笔记单读各 30 成，12.35 / 10.18 / 10.09 / 12.45。工具任务读 30 成，1292.52 |
| watch | 11 | 597716992 | 2000 外改全部到达 4906.07，可搜 5795.54，各 1 成。0 漏、0 重，20ms 采样 28 点，延迟 p95 1198.67、max 3643.40 |

原始 report.json SHA-256 为 8df74cb990ca6ca45c7cb4bf3477e5d77c8ae1843e164b0095d4d19ddab63b4e，events.ndjson 为 e0ed5e256e8c40038c5ada0e50822b89eeca4e73c1683c51fff96ce056d16801。主检出总编排临时目录 readback-stats.py 重算分位、计数、输入序列与退出状态，metrics-a12-old-cal1.json 未见不一致。待新侧同探针交叉核对，不据本轮判断提速。

### 2026-12-24 同一 Dot Linux 旧基线补采（A01 未结束）

实际旧产品 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1` 与原测量锚点 `f5f3dffdc` 排除 .agents 无产品差异，独立旧 frozen lock=1698政策项通过。Node 24.24.0、pnpm12.10.1、Linux6.18.64 x64/AMD EPYC 9 VCPU、10,451,402,752 B物理内存，无 swap；供电/独占状态按 unknown 报告，实际每时单任务。用户批准仅此 Dot 的显式 per-run resourceBudget 6,2,6,3 GiB，仍85%/90%；旧与最终候选必同一驱动与条件。驱动来自 `0a227413c` 的 reproduction，11个 .mjs 逐 SHA256 固定；supervisor run.mjs SHA256 `74b12482238dc4677244ec5f0498a7850f32cdc3312680e70514c4b2a6349cfd`。原正式负载、操作时窗、输入规模和实读/保存资格不变。临时独占目录的每阶段 report.json 与 events.ndjson 留存，使用原增强 readback-stats.py 独立核对。

| 原阶段 | 旧侧真实状态 | 固定报告ID |
| --- | --- | --- |
| 正式索引10000文档 | 51通过、0失败/跳过 | old-index-20261224T065025774Z-f7fd2221 |
| 正式Dispatcher等价10000文档 | 255通过、0失败/跳过 | old-dispatcher-20261224T065031866Z-54961057 |
| 固定64MiB包 | prepare/import各1通过；旧同步 cancel 不适用，1跳过，运行 partial，不得算全部通过 | old-package-20261224T065140964Z-82904517 |
| 真实loopback engine 单读10000笔记+2000任务 | 75通过 | old-reads-20261224T065147022Z-a090f098 |
| 同一原 corpus/pct 受限查询 | 200通过 | old-restricted-20261224T065211081Z-d26b3319 |
| 原2000文件外改 | 11通过，回读完整 fullReadback=true | old-watch-20261224T065238199Z-cf9c4b01 |

五份 complete 原报告 analyzer errors为空；package analyzer 非零，明确 `run` 与 `cancel/package.cancel`（旧同步不适用），prepare/import原数据、回读仍有实证。合计594成功、0执行失败、1按原适用性跳过，仅旧侧，**不作提速判断、不勾E2最终资格**。原长文 editor/SFTP浏览器场景尚未运行：普通系统 chromium 指向不存在的 binary，项目 Playwright 1.65.0 锁定 Chromium v1254 的官方 CDN 下载在本机授权命令中反复403 Site Unavailable，39.09s exit1；原 A13/HC 宿主具备普通合成 AF_UNIX listen EPERM 的直接证据。需要可执行 Chromium 与真正目标宿主/合格非发布CI重采缺项，不能用静态文件解析或mock假冒D8/E1/E3。当前已恢复正常 main lock，未修改用户资料。最终候选的全部旧/新配对及同提交终验仍待。

## 2026-12-26 · Windows 补充实测

旧端 v0.0.23，81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1，Windows x64 / Node 24.21.0，电源与刷新率未知，共享负载。独立桌面和合成库。各组单独保留驱动和结果摘要。单轮观察不作 p95 结论，不推断新旧差异。

- [E1 与 E3](../../2026-12-22-workbench-delivery-program/source/windows-e13-81ed9dc1d.json) 运行 E13 的 cold、assets、interactions、idle 正式模式。200、2001、10000 篇各一轮空白与恢复均成功，恢复 ready 分别 7495.238、13027.688、10714.545 ms。L3 首次未启动另存。检索就绪、实际编辑保存、热重连、后台和内存见逐阶段记录。L1 适用入口 5/5。桌面和 Web 各一轮 16 个动作，两个整轮 INP 分别 112 和 64 ms。单动作首次反馈与稳定结果分列。
- E3 桌面 60 秒窗口首轮无工作、脏稿、活动终端有效，各自请求数 0、24、117，进程树稳态工作集约 768、834、817 MiB。首轮 OAuth 等待态出现 2 次内存采样异常，计划到期虽在 51 秒观察到 1 条记录却未通过回执断言，断开后重新握手成功但匹配事件超时。失败窗口不计有效。Web 六态及配对复验仍待。
- E2 的 [reads、restricted、package、editor、sftp](../../2026-12-22-workbench-delivery-program/source/windows-e2-reads-81ed9dc1d.json) 在固定 10000 篇笔记、2000 个任务、50000 字节正文规模执行。热笔记、任务读取各 30/30，p95 16.899 和 1530.654 ms。长文保存回读超时，20 次按键失败，旧定位超时。5 次 SFTP 首屏 p95 为 1778.5 ms。导入结果与旧端不适用的取消单列。
- [dispatcher 与 watch](../../2026-12-22-workbench-delivery-program/source/windows-e2-dispatch-81ed9dc1d.json) 含撤权共 255/255 与 11/11。按每档 40 次取升序第 38 项，0/1/10/50/100% 可见 p95 分别为 69.835/148.771/413.579/1538.632/2363.728 ms。2000 文件观测最差定时延迟 1883.969 ms。没有把工具调用混入应用读取。两侧须在同机以相同动作、规模和划界分别复验。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

旧侧 81ed9dc1d 的[双端六态原始采样](../../2026-12-22-workbench-delivery-program/source/windows-e13-81ed9dc1d.json)已保留各次失败。Windows，开发机共享负载，电源未知。每态 60 秒，末 10 秒进程树工作集和的 p50（MiB，含共享页重复计数）按净空、脏稿、活动终端、OAuth 等待、计划到期、重连排列，桌面为 767.9、833.8、817.3、856.0、772.8、773.3，Web 为 544.5、672.3、584.3、617.9、552.6、556.1。首次桌面 3 过 2 败 1 超时，Web 4 过 2 败，单项各按原口径复跑 3/3 和 2/2。两端脏稿均有 24 次 notes.read。未将流量归类为必要或冗余，未宣称提速。 [长文两端共用探针的旧端复测](../../2026-12-22-workbench-delivery-program/source/windows-e2-editor-81ed9dc1d.json) 实际响应命中 index.html 字节，单次写入，回读源时间差 88.615 秒超过 65 秒。迟到的 API 与磁盘均匹配 50020 字节且版本变化。保留 14 成功、20 失败、2 超时、1 跳过。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

Windows 同编译 cad96c923，用 [E1/E3 原采样](../../2026-12-22-workbench-delivery-program/source/windows-e13-cad96c923.json) 与 [旧端](../../2026-12-22-workbench-delivery-program/source/windows-e13-81ed9dc1d.json) 分档。恢复首页 L1/L2/L3 就绪单次 10109.5、19612.5、18345.6 ms，三档均未达预算。L2、L3 首次分别在最后的 RSS 汇总失败，保留原读数并在相同条件单跑恢复成功。独立进程、空白首开、可检索、热重连、保存回读、后台同步见 phases。单轮不计 p95。另见 [L3 单读和大包](../../2026-12-22-workbench-delivery-program/source/windows-e2-hot-cad96c923.json)、[长文未发出正文请求](../../2026-12-22-workbench-delivery-program/source/windows-e2-editor-cad96c923.json)及[监听](../../2026-12-22-workbench-delivery-program/source/windows-e2-watch-cad96c923.json)。 两宿交互都在第一项 rail-expand 超时，未取得 INP。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

[交互与六态](../../2026-12-22-workbench-delivery-program/source/windows-e13-9bec8ab27.json) 适配浮动导航真实展开与动画轨道，原时限未变。Windows 桌面、Web 各 1 轮 16 步成功，均有 23 次可信输入，单轮 INP 分别 80 和 40 ms，不计多轮 p95。两宿空闲与到期计划各缺一次内存采样。授权等待状态请求另有失败。见[长文保存失败](../../2026-12-22-workbench-delivery-program/source/windows-e2-editor-9bec8ab27.json)。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

Windows L3 Web [50,000 字节长文](../../2026-12-22-workbench-delivery-program/source/windows-e2-editor-af29cfd2e.json) 37/37。20 次输入 p95 4.1 ms，实际保存 1 次，在线及退出后接口、磁盘均与 50,020 字节期望值匹配，版本改变且摘要一致。保存回读分段 40913.613 ms，未与输入合计。前次 9bec8ab27 的失败仍在。此处为候选观察，不能补作旧端基线。

## 2026-12-26 · Windows 两宿主六十秒与入口 af29cfd2e

[Windows L1 空闲、计划、授权和入口](../../2026-12-22-workbench-delivery-program/source/windows-e13-af29cfd2e.json)。桌面与 Web 的空闲、授权待定各一轮 60 秒通过。计划到期 Web 收到 task-completed，桌面两次均只核实历史从 0 到 1，回执断言失败。入口四段可计，Web 直达笔记因独立 Worker 计时不全失败，按入口判定还有三项宿主不适用。旧端与本次结果严格分开。

## 2026-12-26 · Windows 长文 62aff085f

[Windows L3 工作台](../../2026-12-22-workbench-delivery-program/source/windows-e2-editor-62aff085f.json) 37 成 0 败 0 超时 0 跳过。50000 字节长文实际输入 20 次，输入 p50/p95 为 3.2/6.1 ms。保存一次，在线与结束后接口、磁盘均读回 50020 字节，摘要相同且版本变化。打开耗时 40894.641 ms，保存和回读 42275.917 ms，不计入按键延迟。两段仍慢，不作提速结论。

## 2026-12-27 · 首建与独立桌面 e300ddd1b

A01 与 A14 [旧端](../../2026-12-22-workbench-delivery-program/source/windows-e13-81ed9dc1d.json)和[本次整合](../../2026-12-22-workbench-delivery-program/source/windows-e13-e300ddd1b.json)同一驱动，11 个文件 SHA-256 为 `cfd1a084ba5e417117969f0f39c31b6b7af120470f80a50f627319db03fa64ff`。Windows 独立桌面，电源与刷新率未知、共享负载，未清系统缓存。新端桌面 L1、L2、L3 无库和恢复 6/6，每档各 1 轮，均记录 6 段。恢复首个有效操作 10036.8、10058.2、14821.8 ms，进程树工作集峰值分别 937484288、970747904、1057624064 字节，含共享页重复计数。L3 旧端对应 10886.8 ms，新端单轮耗时较大。不能推断整体趋势。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

在 `0690ece67` 做了[三项定位取样与字体布局诊断](../../2026-12-22-workbench-delivery-program/source/windows-profile-0690ece67.json)。长文原驱动加采样的结果含失败、超时、跳过，不能与无采样热测合并。保留冷开到可操作、保存到完整核对的边界。

## 2026-12-27 · 09:04 桌面六态、技能安装与同步反例

部分。d3ba3add8 三档桌面冷启与恢复 6/6，L3 恢复到首次操作 13339.4 ms。现行浮层探针双端各 16 步通过，单轮 INP 88/40 ms。超目标，未作提速判断。 [Windows 单轮](../../2026-12-22-workbench-delivery-program/source/windows-e13-d3ba3add8.json)

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

[旧版和中间版逐段复核](../../2026-12-22-workbench-delivery-program/source/windows-e1-pair-81ed9dc1d.json)确认原始 f5f3dffdc 和 v0.0.23（81ed9dc1d）除 .agents 外一致。保留原始 E1/E2 文件摘要。旧端 L3 首次未启动，补跑后桌面 L1 至 L3 的空库、恢复、可搜、后台、编辑保存读盘、暖重连均有读数。桌面空库及首页、独立 Web 登录及首页和直达笔记共 5 条适用入口实取脚本、样式与字体。进程树工作集重复计共享页，未清系统缓存。单轮恢复到首个有效操作为 7691.17、13179.70、10886.75 ms。d3ba3add8 中间样本为 7716.90、8447.94、13339.36 ms，未推断趋势。[原任务单读重采](../../2026-12-22-workbench-delivery-program/source/windows-e2-reads-81ed9dc1d.json)30/30，但长文阶段仍有 20 败、2 超时与 1 跳过。两次失败不靠单读成功抵消。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[E2 双侧复算](../../2026-12-22-workbench-delivery-program/source/windows-e2-pairs-81ed9dc1d.json)保留六份输入摘要、成功与未完成样本。热操作 40 组和单读按同驱动分别对照，任务单读 30/30 对 30/30。旧版长文唯一一次写入在 65 秒期限外 23.604 秒才由 API 和磁盘一起证实。20 次无按时确认的键入不能进成功分位。新版 20/20，p95 6.1 ms。取消未执行和工作进程 RSS 另计，不推算全树峰值。

## 2026-12-27 · 16:41 · A01 长文同条件回读与 A23 四分片清点

[旧版 L3 汇总](../../2026-12-22-workbench-delivery-program/source/windows-e2-hot-ops-81ed9dc1d.json)与本机 `temp/skills-hub/dev/2026-12-26-delivery-0948/baselines/e2-hot-ops.json` 同字节。保留 12 月 22 日原件。单读笔记、任务各 30/30，p95 各 16.90、1530.65 ms。五档 40 组受限热查、两千文件最长间隔 1903.969 ms、五千行 SFTP 首屏 5/5、固定包导入 1 成功 0 失败，导入工作进程峰值 279871488 字节，另列取消跳过 1。只确认已测基线。

[三轮长文原始分位与超时](../../2026-12-22-workbench-delivery-program/source/windows-l3-typing-eaf77a8f0.json)。独立桌面，电源未知和共享负载。旧端 81ed9dc1d、新端 eaf77a8f0 相邻运行，均为 10000 笔记、2000 任务、50000 字节长文，输入与磁盘摘要相同。临时监督器仅将附加磁盘启动余量由 1 GiB 调至 0.75 GiB，仍检查两卷 40 GiB 停止线及内存 20/6 GiB，测量模块、读写时限和样本接受条件均未改。仓库深目录[旧](../../2026-12-22-workbench-delivery-program/source/windows-e2-old192-81ed9dc1d.json)和[新](../../2026-12-22-workbench-delivery-program/source/windows-e2-new192-eaf77a8f0.json)均回读超时，各 0/20。D 盘三级临时目录[旧](../../2026-12-22-workbench-delivery-program/source/windows-o195-81ed9dc1d.json)仍超时，[新](../../2026-12-22-workbench-delivery-program/source/windows-n195-eaf77a8f0.json)20/20，p95 4.3 ms。两级目录[旧](../../2026-12-22-workbench-delivery-program/source/windows-o196-81ed9dc1d.json)和[新](../../2026-12-22-workbench-delivery-program/source/windows-n196-eaf77a8f0.json)各 20/20，输入 p95 为 4.5、7.1 ms，回读 58000.07、44334.43 ms，API、磁盘和修订均核对通过。每个位置仅一轮，不能归因或声称提速。深目录仍需修复。

## 2026-12-27 · 16:49 · 深目录保存与图谱外观首测

[深目录补测](../../2026-12-22-workbench-delivery-program/source/windows-l3-typing-72e459533.json)保留 eaf77a8f0 回读超时。72e459533 同条件 20/20，输入 p95 6.4 ms。仅此一轮，未证明稳定提速。
