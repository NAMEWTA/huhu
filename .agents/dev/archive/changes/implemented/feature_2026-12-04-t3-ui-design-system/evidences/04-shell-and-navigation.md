# 04 外壳与导航 — 验收报告

- 票据 — [04-shell-and-navigation.md](../tasks/04-shell-and-navigation.md)
- 实施 — Codex `gpt-6.2-sol` xhigh（Core `t2c4`），分支 `t3/shell`，检出 `.agents/dev/worktree/wave-t3-shell`
- 交回提交 — `7b987308` feat(ui): 统一工作台移动导航与命令面板
- 执行回执 — [t2c4/report01.md](../../../../../../system/herdr-core/2026-12-04-t3-ui-design-system/t2c4/report01.md)

## 票据阶段结论（2026-12-05，Lead）

通过，进入集成。12 个文件 +811/−569：工作台功能与设置分类在 <820px 共用左侧模态抽屉（`SlideDrawer variant="navigation"` + `useNarrowNavigation()`），跨断点释放模态并归焦；页边距 24/20/12；命令面板固定图槽、Enter 提示、打开入口归焦；删除 700px 设置浮侧栏、520px 图标折叠等被替换规则（shell.css −689/+…）。插件来源 Segmented 与首页 BrandMark 已登记给 06。

worker 实际运行：`slide-drawer` 13、`app-shell-motion` 20、`command-palette-search` 11 项通过；`@huhu/ui` 类型检查通过；oxfmt/oxlint/diff --check 通过。`@huhu/workbench` 单包类型检查因检出缺少忽略的 vendor 类型产物未能直接运行（worker 用基线对照诊断为 0 新增）——Lead 已将主检出的 `vendor/*/lib` 复制进三个检出，集成时复跑。

## 待集成验收（Lead 运行）

- `tests/e2e/workflows/t3-ui-04-shell.spec.ts`：「T3 工作台及设置左抽屉 819／820、归焦与减少动态」「T3 命令面板图槽、输入法与焦点恢复」
- 回归 `workbench-baseline.spec.ts`「F22 顶栏搜索支持非模态键盘导航、输入法保护与焦点恢复」，`shell.spec.ts` 窄窗保险箱与 Notes 编辑态 Mod+K
- `@huhu/workbench` 类型检查、实包原生窗控、四路抽屉联验（含 05）、视觉并排、A08

## 集成验收（Lead，2026-12-05）

通过。上列待集成验收项在整合分支 `t3/frame` 的最终候选 `55d4e8b6` 全量运行中通过，汇总见 [evidence.md](../evidence.md)。
