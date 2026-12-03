# 21 同一候选端到端、四种安装包及目标结算的验收记录

**候选验收通过，三项目标整体未达到。** 阶段二候选 `7ce75818f883baf378eecdcbbdc42912f6dfd1e8`（以阶段一基线 `9eb5a629` 为 A）在 Linux 通过完整套件，阶段一的视觉、交互与动效重放与阶段一一致（D12）。各域保留的优化在同一候选上复测仍有局部收益，但整机冷启动、索引就绪、进程树内存和安装包体积与阶段一持平：速度 1.5× / 100×、内存降 50% / 降到 1%、安装包降 50% / 降到 1% 六个关口一个都没有达到。Windows 与 macOS 未运行。

[实施票](../tasks/21-integration.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

## 候选与完整套件

在验收检出 `.agents/dev/worktree/huhu-s1` 串行运行 `run.sh 7ce75818`（2026-12-04 01:22–03:15）：

| 步骤 | 结果 |
| --- | --- |
| 安装、原生构建、knip、格式、版本、vendor 目录登记 | 通过 |
| 逐包类型检查、lint | 通过 |
| Vitest（≤3 worker） | 通过 |
| 桌面构建、vendor 套件 | 通过 |
| Playwright（1 worker） | 671 通过 / 0 失败 / 397 跳过 |
| Linux 打包、AppImage 与 CLI 冒烟 | 通过 |
| 15 项包内验收 | 14 项一次通过；`rule` 一次运行停在 running 超过 25 秒，同一 AppImage 复跑 3/3 通过 |

[阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand-s2b/summary.txt) · [rule 复跑](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/r23/summary.txt)

前一候选 `2d3caef1` 的失败与处理：`task-graph-layout` 的回退用例在全量并行下超过 5 秒（上限放宽到 30 秒）；`tasks-motion-combo` 依赖完成时间排序，阶段二提速后同秒完成改按 ID 排序（用例跨过一秒再完成其余项）；shell 08 在窄窗读取输入框几何时未等布局（改为轮询最终几何）；mo11 一次 56.1 ms 长任务。最后一项经轨迹核对：切回收件箱的样式重算覆盖约 2,090 个元素，来自去掉 `inert` 引起的子树重算，阶段一同样存在；阶段一的尝试 4、6、7 也出现过单个超预算长任务，本候选 mo11 通过。试改面板隐藏方式没有可测收益，已撤回。冒烟脚本此前只结束 `timeout`，解包后的应用继续运行并持有验证锁，现按进程组结束（`scripts/smoke-linux.sh`），同一 AppImage 复测无残留。[前一候选汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand-s2a/summary.txt)

## D12 等价重放

- **视觉**：阶段一第五轮的 41 个状态在本候选重新截取 Linux Electron 截图，与阶段一候选 7 同 ID 逐像素比较（ImageMagick `compare -metric AE -fuzz 4%`）。11 张完全相同，其余最大 0.22%；`tasks-calendar` 为 0.99%，差异是截取日从 12-03 变为 12-04 后的今日标记与日期文字。[阶段二截图](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/app-s2) · [阶段一截图](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/app)
- **交互**：nx10 的同一任务 ID 旅程（`task-journey.spec.ts`）、阶段一组合场景（`tasks-motion-combo.spec.ts`）与 16 项交互用例都在本候选的完整 Playwright 中通过。
- **动效**：mo11 在 Electron 与独立 Web、小库与大库下全部满足预算。减少动效的 20 张终态截图与阶段一相比最大差 0.27%。

| Vault / 宿主 | 阶段一最差 P95 | 阶段二最差 P95 | 阶段一 / 阶段二最差慢帧 | 长任务 |
| --- | ---: | ---: | --- | --- |
| 小 / Electron | 30.7 ms | 32.6 ms | 0% / 0% | 0 / 0 |
| 小 / Web | 32.7 ms | 33.1 ms | 0% / 0% | 0 / 0 |
| 大 / Electron | 52.1 ms | 49.7 ms | 1.2% / 1.5% | 0 / 0 |
| 大 / Web | 67.6 ms | 63.6 ms | 0.89% / 0.47% | 0 / 0 |

[阶段二 mo11 指标与减少动效终态](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand-s2b/motion-traces)

## 三项目标结算

A 为阶段一候选 7 的 linux-unpacked（`9b593014`，与基线 `9eb5a629` 只差验收脚本），B 为本候选。真实桌面、独立 profile、Xvfb；每档按 A B B A A B B A 交错，各 4 次；稳定值取就绪后第 1/2/3 秒整树 PSS 的中位数，峰值按 250 ms 采样。比值为 A/B，大于 1 表示 B 更好。[探针](../bench/ab-desktop.mjs) · [原始样本](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/ab/results.jsonl)

| 夹具 | 指标 | A 中位（范围） | B 中位（范围） | A/B |
| --- | --- | --- | --- | ---: |
| empty | 首页与 Engine 就绪 ms | 1702.4（1675–5773） | 1690.2（1641–1703） | 1.007 |
| empty | 稳定整树 PSS MiB | 733.0（731–735） | 746.3（743–747） | 0.982 |
| empty | 启动峰值 PSS MiB | 779.7（763–842） | 823.5（800–883） | 0.947 |
| empty | Engine PSS MiB | 171.1（170–172） | 172.1（172–173） | 0.994 |
| 2k | 首页与 Engine 就绪 ms | 2133.4（2112–2244） | 2143.6（2069–2248） | 0.995 |
| 2k | 索引可查 ms | 2144.1（2124–2256） | 2163.6（2082–2258） | 0.991 |
| 2k | 稳定整树 PSS MiB | 767.4（766–770） | 774.7（768–778） | 0.991 |
| 2k | 启动峰值 PSS MiB | 845.2（793–905） | 821.6（817–892） | 1.029 |
| 2k | Engine PSS MiB | 201.9（198–203） | 200.8（198–205） | 1.005 |
| 10k | 首页与 Engine 就绪 ms | 2132.2（2111–2197） | 2126.9（2087–2148） | 1.002 |
| 10k | 索引可查 ms | 2778.0（2716–2876） | 2706.9（2652–2735） | 1.026 |
| 10k | 稳定整树 PSS MiB | 796.2（793–797） | 807.4（804–811） | 0.986 |
| 10k | 启动峰值 PSS MiB | 912.2（850–989） | 882.2（863–901） | 1.034 |
| 10k | Engine PSS MiB | 231.1（231–231） | 231.6（231–232） | 0.998 |

空库稳定 PSS 的 B 高 13 MiB 且区间不重叠。按进程拆分后各类进程都高 1–4 MiB，包括不运行 Huhu 代码的 GPU 与 zygote 进程。把 A 原样复制一份作为 A′ 再交错 8 次，A′ 同样比 A 高 11 MiB（745.2 vs 734.1 MiB），B 与 A′ 持平（744.8 vs 745.2 MiB）。这一差值来自安装目录副本本身，不计为阶段二的回退。[拆分样本](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/ab/roles.jsonl) · [A/A′ 对照](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/ab/roles-aa.jsonl)

| 安装包 | A 字节 | B 字节 | A/B | 减半预算 | 1% 预算 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Linux x64 AppImage | 334,732,968 | 334,733,890 | 1.000 | 167,366,484 | 3,347,329 |
| Linux x64 deb | 256,818,192 | 256,817,164 | 1.000 | 128,409,096 | 2,568,181 |
| Windows x64 NSIS | 未构建 | 未构建 | — | — | — |
| macOS arm64 DMG | 未构建 | 未构建 | — | — | — |

[两版 SHA256SUMS 与 build-info](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/ab)

| 目标 | 关口 | 最差行 | 结论 |
| --- | --- | --- | --- |
| 速度 | 同工作量 1.5× / 100× | 2k 索引可查 0.991× | 未达到 |
| 内存 | 降 50% / 降到 1% | 空库稳定 PSS 0.982×（副本差，见上）；最差峰值 0.947× | 未达到 |
| 安装包 | 降 50% / 降到 1% | AppImage 1.000× | 未达到 |

上界依据：同版 Electron 44.9.1 只有空白窗口的 AppImage 为 125,178,800 字节、deb 为 99,743,900 字节（[空壳探针](../measurement.md#同版-linux-空窗口的分发成本)），分别是 1% 预算的 37.4 倍和 38.8 倍。不更换随包运行时就无法到达 1%。减半在体积上仍有余量（空壳之外约 209 MB 的应用与资源需减到约 42 MB），本轮没有做这类缩减。整机冷启动约 2.1 秒、空库进程树约 0.73 GiB，主要由 Electron 多进程与 Engine 启动构成，各域的热路径优化不在这条关键路径上。100× 与降到 1% 两个关口在当前架构下没有可行路径。

## 各域在同一候选的复测

阶段二改动的 12 个生产源文件在阶段一基线与各 worker 的 A 侧（`d9b3eb9a`/`dd60c31b`）之间逐字相同，`t296` 登记的候选文件散列与本候选一致。Lead 在候选检出（`huhu-program-work`，HEAD `7ce75818`）上重跑各 worker 的 A/B 探针，A 侧仍取探针固定的阶段一提交。[复测输出](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/lead/s2)

| 票 | 场景 | A 中位 | B 中位 | A/B |
| --- | --- | ---: | ---: | ---: |
| 04 | 暖态 250 项周期计划目录 | 11.950 ms | 7.566 ms | 1.58× |
| 06 | 10k 文件路径树物化 | 8.888 ms | 3.170 ms | 2.80× |
| 06 | 10k Vault 就绪 | 2,293 ms | 2,260 ms | 1.01× |
| 07 | 10k 授权语料全文查询 | 97.0 ms | 38.8 ms | 2.50× |
| 11 | 1,000 项「接下来」/ 分类列表 | 457.6 / 414.7 ms | 432.0 / 395.4 ms | 1.06× / 1.05× |
| 12 | 2,500 条会话 1 / 4 / 8 点查 | 23.8 / 86.1 / 161.8 ms | 1.19 / 3.83 / 7.45 ms | 20.0× / 22.5× / 21.7× |
| 15 | 12,000 行报表（未还 / 已还） | 1,080 / 1,098 ms | 1,070 / 1,084 ms | 1.01× / 1.01× |
| 16 | 320 条受管版本读取 | 95.7 ms | 95.0 ms | 1.01× |
| 17 | 保险箱快照登记 | 9.95 ms | 9.86 ms | 1.01× |

17 的导出 7 对成对差中位 +4.5 ms（范围 −23.3 至 +16.3 ms），没有收益也不构成稳定回退。领域不变量检查在本候选通过：10 个插件 640 项能力的归属、16 条计划历史与 9,792 次时间槽判定、Tasks T2/T3 的可达图与准入用例，7 个故意破坏的变体全部被拒绝。[检查输出](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/lead/s2/formal-check.json)

## 未验证与缺口

- Windows x64 NSIS 与 macOS arm64 DMG 未在本机构建，两平台的包体积、内存与冷启动未测。发布仍由 CI 产出三平台安装包。
- 冷文件系统缓存、长期稳态（30 分钟以上）、切库与关闭面板后的 0/5/30 秒释放未在本候选整机复测；各域票内的定向测量见各自报告。
- 三项目标未达到，按 [D1](../decisions.md) 与本票判据不签整体收益。
