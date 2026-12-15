# V03 · 历史失败与条件跳过

[原票](../tasks/03-acceptance.md) · [复测入口和开关](../../process_2026-12-13-program-system-alignment/validation.md)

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

联合原件前缀为 `temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/`。原始运行保留在各 freeze-目录。f1f70fe928f76a0603feb6bdfea52b790b6ac051 的 01–06 检查通过；领域执行见 f2a8496e3 的 07。首轮 09b73372d 的 08-unit 在 Node 83 项后运行 Vitest，IPC 中断，仅产出 8 份文件结果。按同一列表继续其余 421 个文件，首轮 203 项失败、1 份收集错误，原 43 文件逐项复核详见[第三十五轮及之前](../../process_2026-12-13-program-system-alignment/program.md)。使用 1–3 worker。F5 的 08-audit/results.json 与 conditional.tsv 以各文件最后一次完整结果为准，429 文件中 4,338 通过、143 条件跳过。原 vendor 配置未继承根并发上限，首轮记录显示有 8 个文件并行，不采该轮为验收依据。修正后在 F5 单独检核并发至多 3，526 文件、9,148 通过、4 跳。

同一构建的 11-all-e2e/report.json 有 1,438 项，641 过、182 失败、615 跳。单 worker 无重试。3 个退出超时均列为独立异常，对应 knowledge/evidence-ingestion、knowledge/vault-purpose 和 workflows/viewers。dev-f1f70fe92/mapping/skipped.tsv 记录每个条件、原名和位置，含两条原报告未带描述、据 engine-lifecycle.spec.ts 确认仅限 Linux 的常驻 Engine 用例。逐名对照须区分真实系统依赖和临时副本。补测不改变本表首轮统计。

### Windows 影响复验 · 2026-12-15

7eaf33526a990f9eca540f57ae3c1d977303ab72 的 01–06、10 均通过，11-list 仍为 1,438 个唯一标题，mapping/renamed.tsv 两个改名，无新增或流失。11-native 91 条中 74 过、17 失败，三个退出超时用例均通过且无全局退出错误。after-first/rows.json 区分原生和临时凭据副本，11-synthetic 8/9 与之前的副本记录重叠，不加总。SFTP 的主机存储仍失败，补验不能签收真实存储。F6 的 08-audit/results.json 含新增 document-layout 及 10 份文件的定向复验，430 文件、4,349 过、140 跳。合入知识导出修复后 dev-196bc2f31/08-audit 增加真实 Engine 知识包用例，431 文件、4,350 过、140 跳。均为按影响合并的文件级结果。

### Windows 定向补验与历史开关

92ea5b2a91a1307adbdc7c12285aa6a8f6b4a4de 的 01、02、04、05、10 通过。03 首次报 slide-drawer 测试格式，原处格式化后 03-format-r2 通过。11-list 仍为 1,438 项，11-touch 的 8 项通过，1 项限 Linux，11-ssh820 已核实两侧焦点。11-fixture 中 Web 文件传输通过，T3 标题在布局改变后只见 81.557%。p05 修正宽屏双栏操作后通过。08-audit 431 文件、4,351 通过、140 跳。另启用 F11，首次在写入历史时超时，20-f11-r2 的 3 档对账通过，详见[成本](../../refactor_2026-12-08-whole-system-performance/evidences/04-task-detail-and-lists.md)。以上为增量追踪，定向和条件项各留原件，未与全量直接相加。

### F8 全量去向核实

3dffbba2f976e0b8c7fd9b712767efde3c35619a 的 01–05、10 通过，11-list 仍为 193 个文件 1,438 条，mapping/rows.json 逐名及原文件内序号交叉核对，两项重命名，零流失。首轮 182 失败与 3 个 worker 退出异常的 185 条，按最后一次实际环境为 89 条原构建、96 条隔离凭据副本通过。mapping/native.txt 和 fixture.txt 为最初分派清单 91 / 94，归因后 agents/hc09-shared-file-tree.spec.ts:137 和 workflows/t3-ui-06-modules.spec.ts:16 另属凭据依赖。原生系统写入未通过。其余首轮正常完成 638 条，Windows 原生标题栏 6 条中首过 4、复验 2。11-hc 中断与回接已过，hc02 仍待进一步验证自然滚动。08-audit/results.json 定向结果合并 431 份文件，4,353 过、140 跳、未结 0。专项启用结果另列。以上均不是重新从头执行的一次全绿。

旧首轮失败对应的 P04 首扫和桌面焦点走查随现行同名业务断言，Linux 专用 ux-matrix 原 1280×800 DPR1.5 组合未运行。旧两项 Wiki 失败改验新授权契约下发布、并发与故障隔离，见 [W03](../../feature_2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md)。Windows 不复用 Linux 实包结论。

### 7ea92b923 结算

[逐项记录](../../process_2026-12-13-program-system-alignment/source/windows-e2e.tsv)列出首轮异常和条件跳过。原件 freeze-7ea92b923/mapping/rows.json 保存全部 1,438 条和每轮尝试。原构建 638 条正常首过。185 条异常按最后实测 89 条原构建通过、96 条测试凭据副本通过。旧 615 项跳过中，77 条由专项启用原生通过，15 条使用测试凭据，37 条沿用 P7 实际取证，486 条仍跳过，包括一条复跑仍需 XDG Trash。earlier 指同名 P7 取证，以实际原件所记版本为准。57 个 P7 用例均逐名核实，另外 20 个已在常规清单计数。未把旧 visual-audit、visual-stage1、visual-stage3 采集、Linux 固定矩阵、跨机、实体设备或未启用的专项归为通过。26-shots 另有 33 份 Windows 画面，3/3。

[单测条件项](../../process_2026-12-13-program-system-alignment/source/windows-unit-skips.tsv)与 08-audit/results.json 逐文件对照。431 文件、4,493 条，4,353 通过、140 条件跳过、未解决 0。包含 4c1f06286/control-unit 16 通过 1 Linux 跳过。7ea92b923 的 11-ctl 用实机 PowerShell 复验最后一处 ID 检查变更。原始中断和条件缺口保留，不能解释为一次性全绿。

### 2026-12-15 · 发行增量

首轮 4,493 条和 1,438 条的明细仍对应上文各轮，未重计为后续提交整套通过。Windows 新增两种 Wiki 删除情形的对照和补订阅测试，详情见 [W03](../../feature_2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md)。首轮包与发行候选分列，见 [W02](../../feature_2026-12-12-markdown-wiki-memory/evidences/02-distribution.md)。freeze-552bd3722 的 15-packaged 为 4 过、1 跳过、1 因本机凭据存储不可用失败。15-one-time-workspace 用同一二进制及本次密码完成回环连接和文件读回，未验证本机持久保存。详见[发行复验](../../process_2026-12-13-program-system-alignment/evidences/04-acceptance.md#发行复验)。
