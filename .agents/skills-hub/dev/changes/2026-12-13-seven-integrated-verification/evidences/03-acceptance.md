# V03 · 历史失败与条件跳过

[原票](../tasks/03-acceptance.md) · [复测入口和开关](../../2026-12-13-program-system-alignment/validation.md)

## 初始对账

2026-12-13 从本机 `temp/dev/2026-12-10-seven-release/frozen-758a21e44f124156a35f8b345d07e142fe7f44f2/` 回读首轮和复跑。按 journey-index.tsv 的 status 列筛出所有非 expected 行，保留路径、行号、标题、状态和原始注解，在 `temp/dev/2026-12-13-seven-integrated-verification/tasks/03-acceptance/initial-758a21e44/follow-up.tsv` 查阅，旁列 source.sha256 记录输入指纹。E2E 首轮 1,185 过、4 失败、63 跳。Vitest 首轮 4,122 过、2 失败、9 跳。以下读数只适用于原版。

| 原路径 | 首轮 | 同版复跑 | 本批责任 |
| --- | --- | --- | --- |
| perf.spec.ts 第 111 行 | 1 MiB 文档到可编辑 518 ms | 485 ms | U04、P06 |
| perf.spec.ts 第 173 行 | 5,000 行输入 P95 19.7 ms，80 样本 | 16.0 ms，80 样本 | U04、P06 |
| shell.spec.ts 第 4026 行 | P04 三个清单首扫失败 | 通过 | U02、U12 |
| ux-matrix.spec.ts 第 700 行 | SSH 1280×800、DPR 1.5 浅色 100% 失败 | 通过 | U10 |
| knowledge-wiki.engine.test.ts 第 170 行 | 期望发布成功，仍为 running | 两轮全文件 6/6 | W03、W04、W07 |
| 同文件第 252 行 | 隔离并发构建读回 NOT_FOUND | 同上 | W03、W04、W07 |

E2E 复跑取自 integrated-rechecks/run.log 的四项，单测取自 tests.log 及 recheck-1、2 两份知识文件日志。原案的等待阈值保持不变。Wiki 切到新契约后分别核实完整发布、过时缺口和人工内容保护。

Vitest 九个条件项逐文件回查。CLI headless-engine 中 Safe 锁定和未锁定各一项，SSH identity-certificate 的客户端配对、主机 CA 与重协商各一项，hc-machines 经 via 重新附着、hc-host-runtime 隔离安装各一项，这六项在两版 unit-extra-status.tsv 对应四个命令退出码均为 0。另有 Windows 批处理参数传递一项、attach.live 的隔离终端洪流一项、activity-reconciliation 对 0、1,000 和 10,000 个已结束派遣一项。Windows 原生行为本机 Linux 无法运行，未计通过。专项的实际用例数、其余条件与最终候选仍待逐项对照。

## Windows 整合首轮 · 2026-12-15

联合原件前缀为 `temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/`。原始运行保留在各 freeze-目录。f1f70fe928f76a0603feb6bdfea52b790b6ac051 的 01–06 检查通过；领域执行见 f2a8496e3 的 07。首轮 09b73372d 的 08-unit 在 Node 83 项后运行 Vitest，IPC 中断，仅产出 8 份文件结果。按同一列表继续其余 421 个文件，首轮 203 项失败、1 份收集错误，原 43 文件逐项复核详见[第三十五轮及之前](../../2026-12-13-program-system-alignment/program.md)。使用 1–3 worker。F5 的 08-audit/results.json 与 conditional.tsv 以各文件最后一次完整结果为准，429 文件中 4,338 通过、143 条件跳过。原 vendor 配置未继承根并发上限，首轮记录显示有 8 个文件并行，不采该轮为验收依据。修正后在 F5 单独检核并发至多 3，526 文件、9,148 通过、4 跳。

同一构建的 11-all-e2e/report.json 有 1,438 项，641 过、182 失败、615 跳。单 worker 无重试。3 个退出超时均列为独立异常，对应 knowledge/evidence-ingestion、knowledge/vault-purpose 和 workflows/viewers。dev-f1f70fe92/mapping/skipped.tsv 记录每个条件、原名和位置，含两条原报告未带描述、据 engine-lifecycle.spec.ts 确认仅限 Linux 的常驻 Engine 用例。逐名对照须区分真实系统依赖和临时副本。补测不改变本表首轮统计。
