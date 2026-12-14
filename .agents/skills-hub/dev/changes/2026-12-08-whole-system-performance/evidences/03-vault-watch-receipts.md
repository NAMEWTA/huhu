# P03 · 外部附件回执与启动索引

[原票](../tasks/03-vault-watch-receipts.md) · [测量方法](../../../../tools/herdr-core/2026-12-13-alignment/t2rp/report02.md) · [独立审查](../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report03.md)

## 2026-12-13 第一次受控比较

原实现逐路径读取、散列后才查找回执。B 在读前排除无回执和全过期路径，保留读后过期检查和版本比对。第一次测试探针在 ESM 上不能替换命名导出，`watch-red/` 为探针失败。改为 Vitest 模块委托后，`watch-red-probe/` 复现 2 MiB 大附件被读。提交 `213f6ede74abbae601d07d1e68139dd91820b175` 的 watcher 13、operations 46、watch-receipts-perf 9、vault-index 23 均通过。单文件命令为 `pnpm exec vitest run packages/vault/test/<名称>.test.ts`。

A 的测量文件提交 `f31bb59254b0aca4a347e27ec5a4c65b272507a6`，此前的 5 对 A/A 为同一工作树和同一文件摘要。第 6–10 对在主树与 `alignment/integration` 独立副本间交错。正式 10 对按奇数 AB、偶数 BA，以集成树 A 和主树 B 配对，均 10/10 通过。每轮仅一个进程，四种状态和三种尺寸。读取原件 `temp/dev/2026-12-08-whole-system-performance/tasks/03-vault-watch-receipts/` 内的 manifest.json 和 samples.jsonl。运行指令和退出记录在主检出的 log-配对号目录，独立副本原件位于其检出内同相对目录，回收前归集。`compare.py` 核对 40 份摘要和 480 条正式样本，输出 `comparison/run.log`，按配对抽样 10,000 次，种子 1213。

| 空回执 | 判定读量 A → B | 判定中位 ms A → B | 至独立读回中位 ms A → B | 判定节省中位数 95% 区间 ms |
| --- | --- | --- | --- | --- |
| 1 MiB | 1 MiB → 0 B | 1.028 → 0.026 | 3.382 → 2.547 | 0.913–1.272 |
| 8 MiB | 8 MiB → 0 B | 7.679 → 0.022 | 18.594 → 10.593 | 7.291–8.148 |
| 32 MiB | 32 MiB → 0 B | 30.374 → 0.027 | 71.027 → 38.479 | 29.549–31.912 |

所有过期回执的判定也为 0 B。有效和错版都整读核对。1 MiB 快照仍读取 1 MiB，另外两种尺寸快照不读正文。独立读回三种尺寸均读原始字节。此处统计逻辑读取。真实磁盘、原生通知尾延迟与整机收益不可据此推断。有效及错版的 8 MiB 样本中位耗时上升，配对节省区间分别为 −3.725 至 −2.176、−2.797 至 −1.442 ms。须独立分状态验证是否受同进程前序分配、垃圾回收或检出干扰。暂不签收 B。启动分支仍由 P01 定位，未修改索引策略。

## Windows 8 MiB 分状态复核方案

前一轮有效和错版的读量不变，仍需判断耗时是否实际回退。Windows 新样本独立成组。A 使用 alignment/ui 与 f31bb5925 相同的 vault/src、contracts/src 和锁文件，B 使用 main。两侧统一测量脚本，核对清单 SHA-256。按 HUHU_WATCH_ISOLATE 分 live、mismatch，每次在新进程用同状态同尺寸热身一次再测一次，文件刚写入，不清页缓存。带 HUHU_WATCH_RECEIPTS_PERF=1、HUHU_WATCH_PAIR 按顺序逐次运行 pnpm exec vitest run packages/vault/test/watch-receipts-perf.test.ts -t P03。默认路径仍跑原三种尺寸与四种状态。

每状态先做 10 对 A/A，再做 10 对奇 AB 偶 BA。以首轮 poll 的 classification 时间为主指标，同时检查首次独立读回时间、字节、哈希、送达次数和内容。预期两侧均精确读 8 MiB。按配对抽样 10000 次，种子 1213。若 A 减 B 中位数的 95% 区间低于零并超过同指标 A/A 配对绝对差的中位值，视为复现并调查。差异在噪声内或跨零不宣称改善，失败、缺样本和不可比轮次单列。分状态结果不能替代混合顺序、原生通知及整体容量。另跑诊断收集计数，排除在正式样本外。
