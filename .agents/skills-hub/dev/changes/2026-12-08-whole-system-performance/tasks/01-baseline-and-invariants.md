# 01 冻结正确性、资源与整机基线

[基线采集中](../evidences/01-baseline-and-invariants.md)。交付各旅程的同版对照、资源清单、首个故障归因及整机测量协议。先在同一实现上复查自然波动。

**直接依赖**　无。接手时核实当前 `main`、现有功能基线及可运行环境。

**责任与边界**　基线负责人维护输入、独立预期、时钟和测量工具，Lead 调度名额并冻结成品。01 不承担业务修正。可复现的缺陷记录归属及受阻旅程。

**接手资料**　[研究取舍](../breakthrough.md) · [12 月 12 日样本](../research/2026-12-12.md) · [行为规格](../spec.md) · [验收协议](../validation.md) · [交接表](../coordination.md)

**当前判断**　`665e7fff0` 的万篇资料库一次 8,815 ms 超过 6,000 ms，定向复跑 4,688 ms。失败时第二次 Click 占 4,670.68 ms。该跨度要缩短至少 2,815 ms 才能单独解释超额。两个样本未配平，不能判定根因或收益。

**实现与验证入口**　`tests/e2e/perf.spec.ts`、`tests/perf/scale-vault.ts`、`tests/e2e/helpers/launch.ts`、`tests/e2e/helpers/tree.ts`、`tests/e2e/workflows/plugin-cold-start.spec.ts`。另用 `tests/perf/index.bench.ts`、`tests/e2e/motion-perf.spec.ts` 与[历史整机验收](../../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/21-integration.md)核对计量范围。

## 可观察的交付与验收

- [ ] 把[七项补验](../../2026-12-13-seven-integrated-verification/plan.md)的 Web 1280、SSH 首轮超时与旧全量异常登记为前置观测。先保存改变相关路径前的输入和触发条件。工作台交互或知识契约改变后只重取受影响的 A，不能把功能切换当收益。
- [ ] 分列实际 main、七项候选和 A 的完整 SHA、制品与依赖散列、平台、HC、插件、权限、资源及已有 CI 失败、跳过与设备缺口。按桌面、受限 CLI/MCP、Web/H5、空闲与计划、终端和传输逐项登记可用的对照。
- [ ] 先保留原用例的严格模式结果，再从同一份带散列的种子恢复临时副本。将生成、复制与回稳、冷暖缓存、profile 和实际启动分开。独立与固定前序各 5 次起，交错采集逐次耗时、超限次数及中止原因。
- [ ] 分开启动、引擎就绪、切入知识库、根目录返回、可点击、实际派发、子行出现、可编辑和首次真命中。追踪目录与索引请求、背景批次及渲染。错误文件路径、错误命中或错误持久化回执必须能使对照失败。
- [ ] 同一产品阻塞重复出现且规模足够时，将时间线和复现分别交 [03](03-vault-watch-receipts.md) 或 [06](06-web-h5-and-event-delivery.md)。驱动等待先修计量，未复现则登记缺口。不要为过线放宽原阈值。
- [ ] 按协议在看 B 前冻结每组内容、到达序列、期限、可持续指标 G、排空与否决条件。预估 A/A 与独立 A′ 波动，记录正确性、每分钟完成数、CPU、同时刻全树 PSS、磁盘与网络、句柄、后台、维护和恢复开销。交付可供 02–08 分别复用的样本清单。

实际执行后的正式结论归 `evidences/01-baseline-and-invariants.md`，逐次样本、追踪及故障夹具置于项目根 `temp/skills-hub/dev/2026-12-08-whole-system-performance/`。记录实测与未验证范围。
