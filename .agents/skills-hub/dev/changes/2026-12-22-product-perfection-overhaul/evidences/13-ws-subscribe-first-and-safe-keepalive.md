# A13 · 首连补偿与保活结算

状态：返修中，未验收。Windows，整合基线 `a4a190e3ea43e696263e3464df6e663187f1db19`，`feat/a13-ws-subscribe-first-and-keepalive`，`wt-slot-2`。明细在主检出[协作记录](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/topic.md)，随 main 汇合。

- 第一轮 `105869133`：实施 `t1gx/report01.md`，独立审查 `t1gz/report01.md` 要求修正 17 项。
- 第二轮 `1ab421c1d9ec03f1ce7db59dbc18aae116aeda23`：`t1gx/report02.md` 逐文件记录 `pnpm exec vitest run <文件>`、场景与首败修复。30 文件 445 通过，3 失败，48 名称筛选跳过。`HUHU_P06=1` 下 `packages/kernel/test/workbench-event-delivery.test.ts` 三例均在出站 ID 断言失败，须保留内部 ID 检查并按主体局部水印复验。Lead 核对提交、40 文件分支差异、与 A12 无同名文件，`git diff --check` 无输出。
- `t1gz/report02.md` 静态复审关闭 10 项；跨日去重、退出先后顺序、看板编辑与习惯输入、断线重同步、结算期间新编辑仍有反例。另需对齐 P06、停用指标卡验收，修复最近扩展命令回读。顾问 `t1h1/report01.md` 已给出八项诊断和定向复验清单。Lead 核对 `freeze` 的活动端点短路与结算中的 `dirty.includes(doc)`，第三轮 `t1gx/task03.md` 按原端点草稿范围和确认内容代次补测，未用静态推演代替实跑。
- 待 Lead：新提交独立复审，保活四槽及第 5 页结算、终端存活、失权清敏、Home/Notes 联动与水印验证，隔离桌面 `tests/e2e/workflows/keepalive-lru-settle.spec.ts` 和 `tests/e2e/shell.spec.ts` 相关用例，独立 Web 复验与 Wave 2 门禁。未合入。

- 第三轮 `e230068aa658e0bbcab96e542def284c4819ec54`，父 `1ab421c1d`。增量 32 文件，累计 53 文件。Lead 核对 A12、A13 分支全量文件交集为空，两个工作树干净。t1gx/report03 报告 24 个文件按末次结果 527 过，0 失败，1 跳过（Windows IPv6 回环）。`A13-r3/{red,probe}-packages_kernel_test_workbench-event-delivery.test.ts.log` 复核 P06 先 3 失败再 3 过，独立复审交 t1gy/task07。仍待整合验证。
- t1gy/report07 复核后仍有三个反例。t1hg/report01 只读诊断确认同一登录打开两页时后写版本可能使原页导出空集，同代重连暂时无法读原件可丢失未结写上下文，预览默认布局后取消可能卸载习惯输入与原键。已由 t1gx/task04 接手，要求真实双页、核对原键和保护登记。静态可达与实际复现分列，未合入。
