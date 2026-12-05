# 03 数据表与阅读表 — 验收报告

- 票据 — [03-data-and-reading-tables.md](../tasks/03-data-and-reading-tables.md)
- 实施 — Codex `gpt-6.2-sol` xhigh（Core `t2c2`），分支 `t3/ui`（接续 01 的 `4bbf2994`）
- 交回提交 — `c5bf3104` feat(ui): 统一数据表尺寸与虚拟滚动；`1e13c089` feat(ui): 对齐运行记录、账本流水与笔记阅读表；`f70a8db9` fix(notes): 收紧阅读表的 OK 样式作用域
- 执行回执 — [t2c2/report02.md](../../../../../../system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/report02.md)

## 票据阶段结论（2026-12-05，Lead）

通过，进入集成。14 个文件 +1262/−503：DataTable 表头 40px、格 8px、首列同边、数字右齐、末行单边框；>200 展示行才虚拟化（组行与空组提示计入），稳定业务键、实测行高、F2 列宽键盘；运行记录与账本流水五种状态（加载、原始空、过滤空、错误重试、数据）；Notes 阅读表限定在 `vendor.ok-host` 与预览模式。`runs.none` 文案经 Lead 单项授权改为「尚无运行记录。」。

worker 实际运行：shared-layout 7、runs-panel 4、motion-adoption 4 项通过；ui、plugin-automations、plugin-ledger 单包类型检查通过；oxfmt/oxlint/diff --check 通过。

## 待集成验收（Lead 运行）

- `tests/e2e/workflows/t3-ui-03-tables.spec.ts` 三例；回归 `layout-tab-menu.spec.ts`「U01 窄容器数据表…」、`editor-parity-closeout.spec.ts`「B02 同一混合笔记…」
- 构建后 OK 样式守护、视觉与 A08

## 集成验收（Lead，2026-12-05）

通过。上列待集成验收项在整合分支 `t3/frame` 的最终候选 `55d4e8b6` 全量运行中通过，汇总见 [evidence.md](../evidence.md)。
