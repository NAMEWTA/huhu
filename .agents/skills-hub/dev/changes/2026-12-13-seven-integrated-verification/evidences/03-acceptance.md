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
