# P02 · 受限全文与分派基线

[原票](../tasks/02-scoped-search.md) · [夹具交回](../../../../tools/herdr-core/2026-12-13-alignment/t2rp/report03.md)

2026-12-13 在 Linux 主树 `6d6b26276` 上取样，检索实现与开工一致。依次运行 `HUHU_RESTRICTED_PERF=plain` 与 `HUHU_RESTRICTED_PERF=stages` 的 `pnpm exec vitest run packages/kernel/test/search-restricted-perf.test.ts`。原件在 `temp/dev/2026-12-08-whole-system-performance/tasks/02-scoped-search/`，分别为 `plain-ShsUBl`、`stages-rFb8La`，控制台和资源为 `plain-log1`、`stages-log1`。`summarize.py` 按请求 ID 配对，剔除每组一次预热后写出 `result.tsv`。两轮各 252/252 条含预热响应与参考一致，正式各 210 条。

宽词 common 每格 5 次分派的无探针均值。确认策略拒绝 0.861 ms，无守卫 6.051 ms，有守卫无批量拒绝 6.099 ms。

| 可见比例或规则 | 0% | 1% | 10% | 50% | 100% | 半数可见多 100 条规则 | 半数可见加内容校验 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 平均毫秒 | 264.526 | 255.975 | 256.580 | 283.425 | 327.895 | 404.026 | 441.104 |

单服务者要接住每秒 24 次，半数可见宽词每次至少节省 241.758 ms。插桩后总计 394.669 ms，路径同键检查 302.013 ms，其中 realpath 176.565 ms。扫描 32.520 ms，插入 24.665 ms，排名 2.433 ms，审计 0.886 ms。阶段有嵌套，不能相加。多 100 条规则后规则阶段从 23.258 增至 179.562 ms。优先检查同一请求内重复路径求值和按目录缩小规则集，保留文件身份及每次调用的实时授权。只裁扫描字段不足以解释容量差额。

未测改后对照、真实客户端预定到达、Web 保存穿插或撤权竞态。上述为内核入口服务时间，不能外推真实吞吐。P07 外部审计沿用同批读回，不能重复计入。

## Windows 集成基线

2026-12-14，main 779234150b8dc8bad4f0a73f16467cd399dca816，Wiki 第一批已合入。根目录 temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/02-scoped-search/ 下 win-779234150-plain 未设置测试环境变量，跳过 1 项。win-779234150-plain-r1 设置 HUHU_RESTRICTED_PERF=plain，原件 plain-Fxd7zx/manifest.json、samples.ndjson。单文件 245.33 秒，252/252 个含预热样本均符合参考。去掉各格首条预热后，宽词 common 每格 5 条，无守卫 6.879 ms，策略关闭 0.759 ms，无批量拒绝 7.112 ms。可见比例 0%、1%、10%、50%、100% 均值依次 651.305、782.609、982.363、809.185、1368.998 ms。半数可见多 100 条规则 1416.506 ms，核对内容 1958.877 ms。当前半数可见平均单线程服务时间比 24 次/秒的 41.667 ms 窗口多 767.518 ms。仅是当前机器进程内分派，不等价于真实客户端的吞吐。后续需分段和对照。
