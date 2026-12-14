# 06 区分收起视图、中断命令与终止进程 · 验收报告

**整合候选验收通过（Linux），A16 菜单已接线并复验，原型截图对照完成。** 实现位于 `hc/controls` 的 `be4ed89d`（功能）与 `9e17d2bc`（重复状态播报修复与用例更新）。

## 分支定向验证（2026-12-04，Linux，Lead）

在 `9e17d2bc` 上构建桌面后，运行 `homecli-terminal-canvas.spec.ts` 及 `shell.spec.ts` 的相关用例，共 10 通过、1 失败。[运行摘要](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/t2bn-03/summary.txt)

| 条件 | 结果 |
| --- | --- |
| 收起最后一栏、接回原进程 | A6 通过。收起前后 PID 与 HC 地址一致，原 Shell 可继续输入。 |
| 中断、单项和批量终止、取消、部分执行 | A6 与批量终止用例通过。确认框默认焦点在取消，结果按真实读回逐项显示。中断提示原先同时写入画布和底栏两个 `role=status` 节点，会重复播报；`9e17d2bc` 改为只保留底栏，定向单测与 E2E 均要求全页只有一个。 |
| 单写者接管、任务入口 | 定向单测覆盖观察者、旧凭据和受控派遣会话的写入拒绝。Web G7.2 由最终候选的 `web-terminal` 模式运行。 |
| 从非当前 Space 收起全部视图 | 引擎与确认对话框已交付，定向单测覆盖另一 Space 的布局和进程保留。菜单项属于 hc01 的 Space 菜单，所以本分支上的 A16 用例停在「收起全部视图」按钮（预期失败）。整合后接上 `requestCloseAllViews(space, from)`，再重跑该用例。 |

既有 `shell.spec.ts` 中的 ACC-AG-08、exit 后结束、递归分栏和关窗等待布局回执等用例都在新的 × 收起路径上通过。运行前后 `hc-serve-*`/`hc-hold-*` 单元数均为 2，默认 Core PID 未变。

## 整合候选验收（`1cf89f5d`，2026-12-04，Linux，Lead）

- A16 接到 Space 菜单后，「A16 从非当前 Space 收起全部视图保留两个 Space 的原进程和当前工作位置」与 `homecli-terminal-canvas.spec.ts` 全文件在 `6e55a899` 上通过。[运行](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/fx-a/summary.txt)
- 全量运行发现 `be4ed89d` 把「曾经受控」的会话一律拒绝结束，任务停止后无法结束原会话（TW6）。规格要求受控任务沿用原有保护规则，`6e55a899` 改回只在任务实际持有输入权时拒绝，收起对话框的受控保护不变。TW6 与本票用例复验通过。
- 终端回滚查找改为浮在右上角，打开查找与显示结果都不再改变终端网格，原进程不会因查找收到尺寸变化（A06 SSH 回滚查找复验通过）。
- 原型 v5 对照：`stage3-close-all` PASS，`stage3-terminate` P1（弹窗略宽、留白略小）。[第八轮评审](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r8/b3.md)
- G7.2 由候选 `web-terminal` 模式运行，结果见 [08 组合验收](08-integrated-acceptance.md)。

[任务与验收条件](../tasks/06-terminal-controls.md)
