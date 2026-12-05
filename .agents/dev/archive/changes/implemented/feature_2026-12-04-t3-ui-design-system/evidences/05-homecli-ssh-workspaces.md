# 05 homecli 与 SSH 工作区 — 验收报告

- 票据 — [05-homecli-ssh-workspaces.md](../tasks/05-homecli-ssh-workspaces.md)
- 实施 — Codex `gpt-6.2-sol` xhigh（Core `t2c4`），分支 `t3/shell`（04 + Lead 合入的 01）
- 交回提交 — `dbc4c49a` feat(ui): 对齐 Home CLI 与 SSH 工作区
- 执行回执 — [t2c4/report02.md](../../../../../../system/herdr-core/2026-12-04-t3-ui-design-system/t2c4/report02.md)

## 票据阶段结论（2026-12-05，Lead）

通过，进入集成。31 个文件 +1302/−473：homecli 会话行图/标题/时间/状态同列，历史行尾固定列；文件、Git、预览、审查共框并显示计数；路径前缀收缩、`CopyFeedbackButton` 同槽 Check；SSH 连接/下拉/搜索/SFTP 同尺寸，概览 Server/Globe/Clock；两模块 <820px 接入共享左抽屉。删除 SSH 900px 独立抽屉测量与旧开关、若干死选择器。

worker 实际运行：workspace-canvas 9、homecli workbench-motion 40、host-sidebar 6、ssh workbench-motion 11 项通过；plugin-homecli、plugin-ssh、workbench 单包类型检查通过；oxfmt/oxlint/diff --check 通过。

## 待集成验收（Lead 运行）

- `tests/e2e/workflows/t3-ui-05-workspaces.spec.ts` 两例
- 回归：`ssh/prototype-workbench.spec.ts`「SSH 主机目录在 819px…」、`ssh/file-properties.spec.ts`「A07 …」、`workflows/acceptance.spec.ts`「homecli 历史固定…」、`agents/homecli-machines.spec.ts`「homecli 同名远端历史…」、`workbench-baseline.spec.ts`「UX08 …」（需打包目录）

## 集成验收（Lead，2026-12-05）

通过。上列待集成验收项在整合分支 `t3/frame` 的最终候选 `55d4e8b6` 全量运行中通过，汇总见 [evidence.md](../evidence.md)。
