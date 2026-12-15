# P02 · 受限全文与分派基线

[原票](../tasks/02-scoped-search.md) · [夹具交回](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rp/report03.md)

2026-12-13 在 Linux 主树 `6d6b26276` 上取样，检索实现与开工一致。依次运行 `HUHU_RESTRICTED_PERF=plain` 与 `HUHU_RESTRICTED_PERF=stages` 的 `pnpm exec vitest run packages/kernel/test/search-restricted-perf.test.ts`。原件在 `temp/dev/2026-12-08-whole-system-performance/tasks/02-scoped-search/`，分别为 `plain-ShsUBl`、`stages-rFb8La`，控制台和资源为 `plain-log1`、`stages-log1`。`summarize.py` 按请求 ID 配对，剔除每组一次预热后写出 `result.tsv`。两轮各 252/252 条含预热响应与参考一致，正式各 210 条。

宽词 common 每格 5 次分派的无探针均值。确认策略拒绝 0.861 ms，无守卫 6.051 ms，有守卫无批量拒绝 6.099 ms。

| 可见比例或规则 | 0% | 1% | 10% | 50% | 100% | 半数可见多 100 条规则 | 半数可见加内容校验 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 平均毫秒 | 264.526 | 255.975 | 256.580 | 283.425 | 327.895 | 404.026 | 441.104 |

单服务者要接住每秒 24 次，半数可见宽词每次至少节省 241.758 ms。插桩后总计 394.669 ms，路径同键检查 302.013 ms，其中 realpath 176.565 ms。扫描 32.520 ms，插入 24.665 ms，排名 2.433 ms，审计 0.886 ms。阶段有嵌套，不能相加。多 100 条规则后规则阶段从 23.258 增至 179.562 ms。优先检查同一请求内重复路径求值和按目录缩小规则集，保留文件身份及每次调用的实时授权。只裁扫描字段不足以解释容量差额。

未测改后对照、真实客户端预定到达、Web 保存穿插或撤权竞态。上述为内核入口服务时间，不能外推真实吞吐。P07 外部审计沿用同批读回，不能重复计入。

## Windows 集成基线

2026-12-14，main 779234150b8dc8bad4f0a73f16467cd399dca816，Wiki 第一批已合入。根目录 temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/02-scoped-search/ 下 win-779234150-plain 未设置测试环境变量，跳过 1 项。win-779234150-plain-r1 设置 HUHU_RESTRICTED_PERF=plain，原件 plain-Fxd7zx/manifest.json、samples.ndjson。单文件 245.33 秒，252/252 个含预热样本均符合参考。去掉各格首条预热后，宽词 common 每格 5 条，无守卫 6.879 ms，策略关闭 0.759 ms，无批量拒绝 7.112 ms。可见比例 0%、1%、10%、50%、100% 均值依次 651.305、782.609、982.363、809.185、1368.998 ms。半数可见多 100 条规则 1416.506 ms，核对内容 1958.877 ms。当前半数可见平均单线程服务时间比 24 次/秒的 41.667 ms 窗口多 767.518 ms。仅是当前机器进程内分派，不等价于真实客户端的吞吐。后续需分段和对照。

## Windows 分段检查

2026-12-14，e4fd51990，win-stages / stages-Uw4CG7，204.90 秒。与基线相比，kernel 探针和访问路径无变更。14 组 × 3 种检索 × 6 次，另有别名等准备记录。内核分派、权限结果和审计读回断言通过。宽词去预热后各 5 次均值，毫秒。

| 条件 | 分派总计 | 实时路径解析 | 规则筛选 | 扫描 |
| --- | ---:| ---:| ---:| ---:|
| 半数可见 | 824.0 | 526.8 | 22.9 | 40.6 |
| 半数可见，增加 100 条规则 | 1133.0 | 570.9 | 238.8 | 47.2 |

分段包含计时开销，不能与未插桩的基线直接相减。一次受限扫描核验一万个文件及各自根目录，共两万次路径解析。优先试验本仓 Vault 已使用的 Windows 原生解析，保留逐次核对。阶段数据不代表端到端容量。

### Windows 原生解析实验 · 撤回

win-native / plain-YXHWU6，规则与数据同基线，252 次通过，去预热后半数可见宽词均值 1126.7 ms，多 100 条规则 1670.3 ms。比早先的 809 和 1417 ms 更慢。采样时系统负载未完全隔离，不能据此声称存在确定回退率。没有正向证据，撤回原生解析方案，原件保留 candidate.patch。下一组试验缩小重复筛选的集合并对逻辑名明确拒绝的行提前停止。win-guard 5/5，新增同级文件、大小写归一的冲突规则、不同用途和实时失效检查。

### Windows · 限制到本次 guard 的描述符匹配

A 为 d4f07317f1e868389a3da79e78b957e9f0fb00a8，B 为 7d00ddfc0251d26ddffbc050d385013e8ef04ad5。B1 在 A 上叠加对应 3 个内核文件，B2 为已提交版本。Windows x64、Node 24.21.0。A 在独立检出，B 在主检出，均用 D 盘同一临时根生成隔离资料库。原件位于 temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/02-scoped-search/。按 win-adjacent-a、win-adjacent-b、win-reverse-b、win-reverse-a 顺序执行，均为 HUHU_RESTRICTED_PERF=plain 下 pnpm exec vitest run packages/kernel/test/search-restricted-perf.test.ts --reporter=verbose。两对之间另跑 stages-yDnqJg，不混入计时。A 原件从独立检出逐文件比对 SHA256 后复制到主树临时目录。

在原件根下，给 [compare-scoped.cjs](../source/compare-scoped.cjs) 顺序传入 plain-viCTUV、plain-cHNFg6、plain-bVtFmY、plain-TLwOh5 四个目录。回读 win-reverse-a/compare.tsv。四轮语料 SHA256 均为 3fe4c3c9cf3f52aabd0ea3ffea1d1f433146e36e9ec09abf620e110008570fb7，场景摘要相同。每轮 14 组 × 3 种词 × 含预热 6 次，全部 1008 次结果、独立预期和跨轮比对通过。下表列宽词去预热后每轮五次均值，单位 ms。

| 可见比例或变体 | A1 | B1 | B2 | A2 |
| --- | ---: | ---: | ---: | ---: |
| 0% | 736.1 | 30.3 | 49.7 | 802.6 |
| 1% | 682.7 | 35.1 | 66.0 | 1690.3 |
| 10% | 685.8 | 91.9 | 95.3 | 1508.4 |
| 50% | 594.1 | 302.9 | 401.5 | 1388.2 |
| 100% | 706.5 | 877.7 | 667.0 | 1183.1 |
| 50% 加百条规则 | 812.4 | 387.7 | 301.6 | 1312.3 |
| 不启用守卫 | 13.0 | 6.4 | 5.3 | 8.7 |

机制核对用 stages-Uw4CG7 与 stages-yDnqJg，后者独立校验 252 次通过。取 visible-50-common-1，允许和拒绝数都为 5010、5000，realpath 从 20020 降至 10020，lstat 从 10010 降至 5010。全可见仍为 20020、10010。more-rules-common-1 的规则数组筛选比较从 1041040 降至 624，计数不包含 Map 查找。仅同一守卫内按父目录复用规则描述符，精确规则按原序合并，仍逐项核验实际路径、硬链接、授权和动态回调。Windows 未建符号链接，保留硬链接用例。

暂保留低可见比例的减工作量改动。全可见一轮回退，另一轮改善。无守卫对照及同版 A 也有较大波动，不能将均值比视为稳定加速或容量 G。只有两对独立运行，不估计 P95、置信下界或跨客户端收益。此处测分派器及本地索引，真实 CLI、MCP 及混合负载另验。

## 普通文档分类复用 · 交回待验

[原票](../tasks/02-scoped-search.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dh/report02.md)

2026-12-14。已核对派遣、提交范围和 git show --check。31a00490ed3fe1ccad2643e1d2fbda8542fd6136 只记录静态分类为普通的内容摘要，上限 4096，动态转链、路径和墓碑仍逐次核对。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 文档分类

merge-wiki7 树 7c1d8ce8f102ffe9b7a677d9c19e5904da08c5ca，document-policy 6/6、knowledge-access 5/5、notes 类型检查通过。覆盖等长替换、动态转链、登记和隔离、外发、墓碑及摘要淘汰。主线另测 path-compare/bench.cjs，200 个实际文件循环十次逐个校验根与路径，Node realpathSync 和 native 以 ABBA 测得 261、213、215、260 ms。尚不能推定整库耗时改善，未替换路径实现。
