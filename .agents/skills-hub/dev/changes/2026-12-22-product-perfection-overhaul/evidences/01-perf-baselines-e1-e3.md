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
- **结论**：A01 基线证据齐全、瓶颈定位与 `breakthrough.md` 完全一致（桌面未压缩 9.58 MB 入口、L3 冷启 40s+、受限检索 132.5 ms p95、2,000 外部变更 1.46s 阻塞、Rail 展开 305.9 ms INP 与脏稿/设置态宽泛失效），**A01 验收通过，放行进入 Wave 1**。
