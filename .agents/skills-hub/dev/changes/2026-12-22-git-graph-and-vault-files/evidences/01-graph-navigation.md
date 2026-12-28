# B01 · B01 进入项目提交图并浏览拓扑 · 验证进展（未签收）

## 2026-12-29 · 完整套件的图谱成本和深页恢复

Windows 独立桌面 `c9c7952d4`，`final488-e2e`。真实 Git 拓扑 `fork20-merge40-octopus-v1`，1440 × 1080。每档 1 次冷操作、1 次预热、30 次热测。共 192/192 成功，0 失败、超时或跳过，未超挂载行数预算。每档 401 次 Git 接口调用均返回 200。HEAD、引用、索引、文件的操作前后快照一致。

进入由按下到 HEAD 行可命中，续页由请求发起至第 101 行可命中，文件由按下到差异首行可命中。时间单位 ms，字节为每项 32 次目标响应的正文总和。

| 提交数 | 操作 | 冷 | 预热 | 热 p50 | 热 p95 | 正文 B |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1001 | entry | 1520.0 | 568.2 | 470.4 | 817.8 | 645440 |
| 1001 | nextPage | 524.4 | 509.9 | 409.5 | 443.0 | 642624 |
| 1001 | file | 382.3 | 380.5 | 283.1 | 329.0 | 8800 |
| 10000 | entry | 1492.2 | 484.8 | 566.9 | 837.9 | 648608 |
| 10000 | nextPage | 437.7 | 427.8 | 427.6 | 475.8 | 645824 |
| 10000 | file | 417.3 | 298.3 | 294.5 | 301.5 | 8800 |

- 1001 条，渲染和引擎进程的峰值工作集分别为 310660 / 212012 KiB。逐页验收 43/43 次定位命中，挂载最多 24 行，最大漂移 0.0010 px。成本附件 SHA-256 `162cc990a879c4bfd69a6e1a0a63bf86389422cd0e993a7925c40838ebd0cf84`，视口附件 `60efa1aa5e00d0ce730dd0c489efe81a986eaa50da381b6e365148577001dc99`。
- 10000 条，渲染和引擎进程的峰值工作集分别为 314092 / 208424 KiB。逐页验收 222/222 次定位命中，挂载最多 24 行，最大漂移 0.0312 px。成本附件 SHA-256 `76afb7ae25b7bb29bb7ab7dfea06eaed3e79b858dcd486c89e432fa09d901635`，视口附件 `808ce9b53df3f3c07a01d83dc680899a325095ba4fb8eca8f4c8bb2dfb0ac8be`。

受邀 Web 的两次跳父、强制刷新、页面重载和断线重连均可命中，滚动位置保持 55659。该结论不替代写入、凭据、同步冲突或其他平台验收。

## 2026-12-28 · 深页刷新回到同一行

Windows 独立桌面与无头 Web。`b261ed80c` 的 w466-recovery 实际空仓和重新载入通过。跳父到第 1001 条后点刷新，仍选中了同一个 OID，但滚动位置从 55659 降到 0，等待五秒后行中心仍不能点击。旧测试只检查选中值不能发现此问题。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w466-recovery | 2 | 1 | 0 | `16026f9bf8f0215537c7a9decc7673152c9134a7350e424858b6a7011b145754` |

`093402505` 在主动刷新时重用重开图谱的定位逻辑。刷新立即清空旧列表，只在新页确认同一 OID 后定位一次，保留刷新键的焦点。`b261ed80c` 加改动的 u468 逐文件 Vitest，选择 12、缩放 1、图谱 9 全通过。`tsc --noEmit` 的 UI 与根配置、格式和 lint 通过。

`5fd82a7be` 干净构建，两端构建、行数与编译样式检查通过。`pnpm e2e` 依次选择 versioning-graph-recovery、versioning-graph-edges 与 versioning-graph-auth、versioning-graph-integration、versioning-ux11。均 1 worker、0 重试。两次跳父、主动刷新、页面重载与断线重连的滚动均为 55659，每段挂载 14 行，中心可命中。另核对同指多引用、1000 条和续页的完整 OID 与父列表，返回后键盘选上一条并确认引用、索引条目和草稿未改。w468-view 1001 条通过，万条未设开关而跳过。随后 `daa2f488a` 只变更测试，沿用上述产物，w469g-view 按 `HUHU_GRAPH_PERF=1` 执行完整 versioning-graph-viewport，1001 条和 10000 条均通过，0 重试。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w468-recovery | 3 | 0 | 0 | `fbb608d58272bb926a982ee64b63e880e4b4c4a4d9b888d9fa888ceb5159deba` |
| w468-edge | 2 | 0 | 0 | `c1c4d63d6cd3188bee628e4afa33e2864ec0557d19260c1c4e1f2f8e7969bb50` |
| w468-journey | 1 | 0 | 0 | `d711d0b4009f407bc6e763f526d2987ecc89f3f25ed07720df99decbd636dd6c` |
| w468-vux | 10 | 0 | 0 | `20b6e2aca72465edaadf8a1cc5c82016d5125289f4d50023f8975624113db606` |

## 2026-12-28 · 每隔二十条分叉的实库图谱

`60b355d2d` 将成本夹具与逐边用例一起切换到 `fork20-merge40-octopus-v1`。原夹具每 40 条共用父 19、59 等，不能证明等间隔。Windows 主检出 `ce44a1c95` 先加真实 Git 反例，u459-g-red 在两档都因首个分叉是 19 而失败，另 1 项未选。改后 u460-g-engine、g-fixture、g-ui 合计 13/13。按创建序号检查 1001 和 10000 条中的 49 和 499 个分叉点、25 和 250 次三父合并，再按 Git 排序核对提交、父序与每页边。

`3bc938296` 干净检出，Windows x64 独立桌面及无头 Chromium。用 `pnpm e2e tests/e2e/workflows/<文件>.spec.ts --workers=1 --forbid-only` 串行。view 对应 versioning-graph-viewport，graphs 对应 versioning-graph-appearance，cost 对应 versioning-graph-cost。view 与 cost 设置 HUHU_GRAPH_PERF=1。merge 覆盖 versioning-graph-integration 的窄屏组合与 versioning-ux11 的部分暂存基线、纯推送、拒绝、丢回执及认证失败。11 项均无重试、跳过或超时。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w460-view | 2 | 0 | 0 | `0b93d927226fe30cd2548bba57b7109dec34472579842df3579782ebe129d034` |
| w460-graphs | 1 | 0 | 0 | `e4156d7ef3c6cecf32a6d898f5ca523edc29f916fdfa6dca75cee111706dc400` |
| w460-cost | 2 | 0 | 0 | `002199467267c3dfd3d083f212bf0d036d6a2d4244e36dc4d63ebd228b4a8a6d` |
| w460-merge | 6 | 0 | 0 | `fee40b3a4a461b188c2e35615c511af47e8c95f9c004f53d152293268ca27002` |

桌面 1440 × 1080。每档一次冷操作、一次预热、30 次热测，三项各 32/32，前后 Git 快照一致。各列为冷次 / 热 p50 / 热 p95，单位 ms。进入为按下至 HEAD 行可命中，续页为请求开始至第 101 行可命中，差异为按下文件至首行差异可命中。工作集为所列进程采样最大值，单位 KiB，不代表整个进程树。两档挂载行数越界均为零。

| 提交数 | 进入 | 续页 | 差异 | 渲染 | 引擎 | 峰值挂载行 |
| ---: | --- | --- | --- | ---: | ---: | ---: |
| 1001 | 1168.0 / 621.6 / 1016.7 | 424.4 / 444.5 / 562.4 | 365.9 / 348.1 / 414.5 | 315116 | 217660 | 25 |
| 10000 | 1060.9 / 985.1 / 1252.4 | 491.5 / 529.6 / 624.8 | 364.7 / 364.5 / 449.1 | 313644 | 217564 | 25 |

两份 graph-cost.json 的 SHA-256 如下。

- 1001 条 `e47d895d19e22e9a9bca2878e96618a60bdd81ec49091f568672a14b0448655d`
- 10000 条 `7f5fff4e908c47c51b78ec688bb1145e97f497e509b95b46c638957ec38ca125`

不与旧图直接作速度比较。重连后的选中、焦点和滚动等其余矩阵仍按原票核对。

## 2026-12-28 · 图谱到提交的连续操作

Windows x64 独立桌面，干净提交 `639cf5c36`。w391-g1 与 w391-g1c 分别使用 D、C 卷临时目录。两次从窄屏图谱切父核对改名，到同一路径部分暂存、发送、范围同步和取消冲突的完整旅程均通过。w391-refs 中浅克隆与分离 HEAD 的缺父提示、切换文件与工作树保留通过。没有重测高负载 32 轮。[组合及哈希](../../2026-12-22-workbench-delivery-program/evidence.md#两卷图谱与双资料库复验)。

## 2026-12-28 · 千条与万条实际拓扑

Windows 独立桌面，`75c7f1b82`。w385-graph 设置 HUHU_GRAPH_PERF=1，运行 `pnpm e2e tests/e2e/workflows/versioning-graph-viewport.spec.ts --workers=1`，2 过、0 败、0 跳过。完整检验各页 OID 和父边。两份 graph-viewport.json 分别为 43 和 222 次视口核查，加载最大值分别为 1001 和 10000，最多各挂载 24 行，超限与未命中均为 0。漂移绝对值最大分别为 0.001 与 0.03125 px。两档各自另在 320×568 下进行 100% 与 200% 缩放，每档每种缩放核对 8 个控件命中和可见范围，32/32。该项不替代 30 轮成本测量。

## 2026-12-28 · 图谱与可达性

Windows 独立桌面 `75c7f1b82`，命令、筛选、计数和原件摘要见[组合旅程复核](../../2026-12-22-workbench-delivery-program/evidence.md#组合旅程复核)。w385-refs 的浅克隆分离 HEAD、缺父和切换时不回闪通过。w385-looks 在受邀 Web 的四主题明暗八组中，先见工作区，长中文双父详情可键盘滚动与回焦。w384-g1 已完成切父和 HomeCLI 设备核对，后段推送回读断言失败，详见 [B04](04-push-and-sync.md)。

## 2026-12-28 · 图谱规模复验

Windows x64 独立桌面，干净检出 `d8fa61d70fc1ddfea9b2fbe1b8f573dfba8761ae` 及对应桌面构建，1440×1080，电源及外部空闲状态未知。相同输入、命令和时限，临时目录改用 C 盘。读取合并对象尺寸查询，复位补查两种范围的页长、无游标、新请求与业务返回。不能将耗时差值仅归因于代码。原始记录位于本机 temp/skills-hub/dev/2026-12-26-delivery-0948/w317-graph-files 下两组 graph-cost.json。

| 提交数 | 操作 | 冷 / 预热 ms | 热测 p50 / p95 ms | 全部目标响应正文 B |
| ---: | --- | ---: | ---: | ---: |
| 1001 | 进入 | 1099.30 / 1003.70 | 835.00 / 983.80 | 645440 |
| 1001 | 续页 | 456.84 / 427.29 | 428.50 / 509.79 | 642624 |
| 1001 | 差异 | 316.20 / 331.60 | 317.10 / 398.20 | 8800 |
| 10000 | 进入 | 1072.10 / 518.10 | 551.90 / 1055.70 | 648608 |
| 10000 | 续页 | 475.39 / 445.81 | 461.13 / 608.54 | 645824 |
| 10000 | 差异 | 330.60 / 332.30 | 315.40 / 384.10 | 8800 |

2/2 通过。每档完整 32 轮，三项热测分别成功 30/30，失败、超时和未跑均 0。升序取 ceil(p×n)。各 64 次复位均经过范围请求与差异核对。每档 history、commit、file 各 128 次，均收到传输完成事件。续页与选文件窗口每次各取一次。两档前后 HEAD、引用、索引和正文一致。峰值挂载 25 行，超界 0，帧间隔峰值 62.1 / 59.0 ms，长帧阻塞和长任务均 0。生命期工作集峰值为渲染器 307224 / 314704 KiB、引擎 215564 / 217984 KiB。两档原件 SHA-256 为 `ca486f6a3ce92cb82a183321f4c5c3325dfc8fd0059d136fb21afba961f4170e` 和 `9172094c7c47881f1c62753d21132395a04d2279c0b6d9a8082514408eefd444`。未替代统一候选的组合终验。

## 2026-12-28 · Windows 图谱规模首轮

干净检出 `d06579da78fb55c6fcdbb35b7a2e60d2ef428ba6`，Windows x64 独立桌面，1440×1080，电源与外部空闲状态未知。桌面重建及样式冲突检查通过。先运行组合 1 的 versioning-graph-integration、versioning-ux11 共 6/6。再设 HUHU_GRAPH_PERF=1，用一个 worker 执行 `pnpm e2e tests/e2e/workflows/versioning-graph-cost.spec.ts`，1 通过、1 失败，0 跳过。两档 HEAD、引用、索引及两份正文前后摘要一致。原始记录在本机 temp/skills-hub/dev/2026-12-26-delivery-0948/w308-graph-files 下各组的 graph-cost.json。

| 真实提交数 | 操作 | 冷启动 ms | 预热 ms | 热测成功 / 失败 / 超时 / 未跑 | 热测 p50 / p95 ms | 全部目标响应正文合计 B |
| ---: | --- | ---: | ---: | --- | --- | ---: |
| 1001 | 进入 | 1291.90 | 486.50 | 14 / 0 / 0 / 16 | 903.90 / 1052.30 | 322720 |
| 1001 | 续页 | 511.48 | 509.72 | 14 / 0 / 0 / 16 | 441.79 / 526.04 | 321312 |
| 1001 | 差异 | 421.90 | 366.40 | 14 / 0 / 0 / 16 | 348.60 / 431.80 | 4400 |
| 10000 | 进入 | 1107.90 | 517.30 | 30 / 0 / 0 / 0 | 968.20 / 1107.40 | 648608 |
| 10000 | 续页 | 638.43 | 443.85 | 30 / 0 / 0 / 0 | 476.33 / 604.89 | 645824 |
| 10000 | 差异 | 465.40 | 348.60 | 30 / 0 / 0 / 0 | 367.00 / 447.50 | 8800 |

分位按成功值升序取 ceil(p×n)。进入和差异从实际按下计至目标命中，续页从请求发出计至第 101 行可点。1001 档第 16 轮三项计时完成，范围从 @head 切回 * 后 100 行可见，等待 a.txt 差异超过 5000 ms。实际完整热轮仅 13，另 1 轮复位超时、16 轮未跑。旧探针记录到 history、commit、file 请求，无足够响应信息判断根因。10000 档完整 32/32。两档的续页和差异每次各 1 个读取，挂载最多 25 行，超界 0 次。最长帧间隔分别为 60.2 和 83.5 ms，最长帧阻塞 0 和 9.7 ms。按各进程生命期记录的工作集峰值分别为渲染器 283804 / 318336 KiB、引擎 207856 / 214632 KiB，不可相加为同时峰值。

原始样本 SHA-256 按 1001、10000 顺序为 `afefdf0a725cb62884f04683c7eba693598cc0a5287ca00e41c09c302c99aef6` 与 `913f2da19c55d7f0b5cfaec03224139204e770ef60041ac9bff07cc5ce533060`。本轮未覆盖 A 进入 B 前的对照，未作提速结论。

原票：[同名任务](../tasks/01-graph-navigation.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation partial（非当前已通过）。原要求：真实图首屏/390px、1000/1001与父关系、键盘/滚动/换库。
- 当前具体收口：冻结含默认真实工作树图与分页布局，#483 graph/model/selection/target/local 普通 scoped pass；真实 workspace/sync U01 两case未跑。旧#477 workspace U01实际断言红，不能用旧sync成功冒称新分页/窄栏。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b01-graph-default-entry-20261225 → [b4d4487305f7698fa97c0895f907d293bce5a3c9](https://github.com/NAMEWTA/huhu/commit/b4d4487305f7698fa97c0895f907d293bce5a3c9)；tree d02ce70ab75ffdd5d47af048ebe35345bbcfde15；Git原始父链顺序 54e266fbfbfe91d5b29ebd2f4c7b2718a3bcbb20；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [b4d4487305f7](https://github.com/NAMEWTA/huhu/commit/b4d4487305f7698fa97c0895f907d293bce5a3c9) 的普通测试登记：plugins/versioning/test/workbench-motion.test.tsx；登记不代表执行。
  - 叶/直接前置提交 [54e266fbfbfe](https://github.com/NAMEWTA/huhu/commit/54e266fbfbfe91d5b29ebd2f4c7b2718a3bcbb20) 的普通测试登记：plugins/versioning/test/versioning-entry.test.tsx；登记不代表执行。
- 实际本机 remote-tracking feat/b01-graph-layout-and-paging-20261225 → [f408436248a2a06e5a6f124af4bb8e7e545061ba](https://github.com/NAMEWTA/huhu/commit/f408436248a2a06e5a6f124af4bb8e7e545061ba)；tree 04dafceeeb77bde7fddef20f86c0de9ab10f672d；Git原始父链顺序 f8fccb74d0394f5cd42a13551bf0aa02e8024aa3；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [f408436248a2](https://github.com/NAMEWTA/huhu/commit/f408436248a2a06e5a6f124af4bb8e7e545061ba) 的普通测试登记：packages/ui/test/commit-graph-resize.test.tsx, packages/ui/test/commit-graph-selection.test.tsx, packages/ui/test/commit-graph.test.ts, packages/workbench-app/test/keepalive-business.test.tsx, plugins/homecli/test/target-workspaces.test.ts, plugins/homecli/test/workbench-motion.test.tsx, plugins/homecli/test/workbench-tools.test.ts, plugins/versioning/test/workbench-motion.test.tsx；登记不代表执行。
  - 叶/直接前置提交 [f8fccb74d039](https://github.com/NAMEWTA/huhu/commit/f8fccb74d0394f5cd42a13551bf0aa02e8024aa3) 的普通测试登记：plugins/versioning/test/git-history-pagination.engine.test.ts；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-graph-model：passed；total=5，passed=5，failed=0，skippedOrOther=0；packages/ui/test/commit-graph.test.ts（源码 SHA256 6daffbe6b798fa123aece2f8b3a90f29840adf1f9b4d6e6467df43129bb0d42c）。
  - unit-graph-selection：passed；total=8，passed=8，failed=0，skippedOrOther=0；packages/ui/test/commit-graph-selection.test.tsx（源码 SHA256 643a3b2df0dc68b2d987812881df87df6cfe9893ebd5c6491bac06b115acbe16）。
  - unit-versioning-motion：passed；total=30，passed=30，failed=0，skippedOrOther=0；plugins/versioning/test/workbench-motion.test.tsx（源码 SHA256 d4512dc48597bd857b9c2aa78dc35a8ca3f858429b92ec06ef887214675bd3a8）。
  - unit-graph-local-worktree：passed；total=1，passed=1，failed=0，skippedOrOther=0；plugins/homecli/test/workbench-tools.test.ts（源码 SHA256 4b3b7ac54e9fd05644f37d825fcb68339fd4ec00f94dde8de2bfd43186a46048）；另 3 个原登记未选中/未执行。
  - unit-graph-target-worktree：passed；total=1，passed=1，failed=0，skippedOrOther=0；plugins/homecli/test/target-workspaces.test.ts（源码 SHA256 06893c587c76913520f2bedcb97275fb5dcbdb42aeaf460c59f2c3c9ef0e2b16）；另 22 个原登记未选中/未执行。
  - browser-workbench-graph：not run；原选择 2 项，实际0；agents/u01-commit-graph.spec.ts（源码 SHA256 1a513e8f8d60a3daf9e03a84751ae2326f517ed70a3d5531d1bd5bf9d6c16dec）。

## 历史独立回执（用途受限，不替代当前）
[历史 Linux #477](https://github.com/NAMEWTA/huhu/actions/runs/51715831891) 总结 failure；产品 fe4fa6a76859cd9b51d3dff878534b32eda891b6，不是 f542 或5ebc。历史原件 SHA256 662feca7edb8bb4acc41f6f75e03f7089c70610ac4cecf6897e4e8be5cb121ff。仅引用已真实运行的范围：
- unit-graph-model：passed；total=4、passed=4、failed=0、skippedOrOther=0；exactInventory=True。
- unit-graph-selection：passed；total=7、passed=7、failed=0、skippedOrOther=0；exactInventory=True。
- browser-workbench-graph：incomplete；原见证 2/2；real Electron two independent ordinary entry cases；exactInventory=True。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：packages/ui/test/commit-graph-selection.test.tsx；versioning-ux11/U01原普通入口；B01新真实大图夹具。
- 原后续缺口（历史记录，不替代已知新事实）：独立 B01 正在推进；待确切新候选原生入口和全部页；可与B02同产品普通图入口。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

图谱行数回归 首次在 100 条提交时挂满 100 行。e4039df34 复用现有虚拟化依赖和等高行，保留首尾、焦点和选中邻接行、原表头及全量拓扑。图谱选择、调整、拓扑及双父真实仓库共 18/18，其中万条视口测试使用模拟布局。放大字号、深页命中和两端宿主仍须实际运行。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

真实桌面 1001 项 11 次分页按 Git 核对全部原始 OID 和父序，20 次位置核验，最多 24 行。18px 字号、125% 缩放、三父边、跳至最后一条、390px 搜索和键盘回焦通过。成本取证与首败 1001 项完整，10000 项第 23 个热样本后恢复全部分支时等待 100 项超过 5 秒。原时限复验 10000 项完整。各冷 1、预热 1、热 30，进入和续页热 p95 两档分别 1268.5/669.915 ms、1441.1/753.711 ms，挂载峰值均 25。各轮引用、索引和目标文件前后相同。成本取证只覆盖前两页。100 页深度另验。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

百页原件与实际用例。真实 1001 条 11 页、10000 条 100 页，按 Git 校验拓扑及逐页请求，37 和 216 个位置全部命中，最多挂载 24 行，中心偏差最大 0.015625 px。首败与热测在 cad96c923 另列。

## 2026-12-27 · 08:22 存储与 Git 回执复验

部分。1c1fae42d 实机 1001 与 10000 条图逐页、窄屏、深页命中通过。待同版终验。 Windows 实机

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

图谱和窄屏复验含 390px 工作区起步、切父与双设备。跨页含 1001 与 10000 规模。仍需分离 HEAD、浅克隆、换库和重连实机。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

1001 条跨页和窄屏通过，万条默认跳过。显式开启 HUHU_GRAPH_PERF=1通过万条图谱逐页、命中和回返。浅克隆分离 HEAD 缺父与 Esc 回焦通过。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

页边 3 过，双宿主和回程首败。原产品补反例和实机证实详情仅有标题，另保留既有 Git 超时。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

入口 8 项、实仓图 3 项与选择、U01 与独立仓库来回切换核对当前目标、换库与多父分页。6590a70e6 只在选择后读正文，保留完整 OID、作者与原时区。5fbc504e6 补非默认编码与首行空白。长场景进入写操作后超时，未算整条通过。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

93e78b192 同一版本复验独立桌面通过，时长 54.8 秒，保留此前两轮失败。窄屏首行、切父、改名比较、键盘回焦与工作区交叉覆盖，用例超时与产品无改动。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

1001 条提交在 320×568、18px 下首次无法点击刷新。实际高度和命中显示图谱容器 273px，标题 204px，工具栏 162px，列表为零。 223a6ee27 的构建保留版本导航并把列表最小高度提至可滚动，搜索和刷新命中，但第 851 行中心不在视口。几何对照确认路径把分支挤成 20px 宽、83px 高。92ef665c6 优先分配分支宽度，路径和长分支省略并保留完整提示。静态检查通过，临时样式诊断与构建实测分列。

## 2026-12-27 · 14:39 短窗与回焦复验、存储权限首败

桌面和 Web 构建后，Windows 独立桌面重新运行原用例。图谱几何中 1001 提交、18px、320×568、100% 和 200% 各 8 个命中检查均通过，列表高 134px。分别选择 855、859 后从详情返回，焦点、滚动、选中与真实 Git 读取次数通过，仓库摘要不变。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

34a815b94 桌面 1001 条跨页重验通过。见视口与缩放命中。本次未启用万条开关。

## 2026-12-27 · 16:49 · 深目录保存与图谱外观首测

4051bdf42 本机构建与检查通过，含桌面编辑器样式、Web、根 tsconfig 工程、lint、格式和行数。1897e6f70 增加八个受邀 Web 组合。首跑失败在首个浅色场景，预期颜色 #ffffff，生产构建的自定义属性序列化为等值 #fff。按实际色值修正后重验，不能据此确认余下场景。

## 2026-12-27 · 17:11 · 提交图和存储规则的窄屏复验

4051bdf42 的首测先遇到白色表示法差异，改用既有 hex 归一后，Notion 浅色 320×568、18px 触控档仍失败。首行顶部 536.95、行高 63，中心超出屏幕。5d44fbb47 经 aa1cab194 合入，窄窗的范围和检索同行，实测首行顶部回到 488.95。受邀 Web 核对八组外观及 123 处命中，包括长中文、换父版本、选文件、键盘返回、滚动恢复和窄窗检索清除。另有桌面 1001 条双档缩放与 Web 两项。普通浏览未改变 HEAD、暂存区与草稿。

首轮门禁中，样式归属规则仍指定 SyncPage.tsx，实际消费方为 SyncComparisonView.tsx。图选择 12 条断言虽通过，销毁后仍有虚拟滚动防抖回调访问 window，进程失败。2190af309 经 395840913 合入，更新消费方断言，等偏移量稳定再卸载。归属 4/4、选择两轮各 12/12 与类型、格式、行数通过。

Windows 独立桌面启动宿主，合成资料库。八组取样覆盖四主题明暗、320 至 1920 六档宽度、568 和 800 高度、字号 12/14/18、三密度和降动效。仅证明这些组合及所跑操作，同版的 U、P 与跨场景验收仍开放。
