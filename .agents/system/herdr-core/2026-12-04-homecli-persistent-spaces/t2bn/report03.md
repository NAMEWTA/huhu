# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/06-terminal-controls.md
- 执行结果 — done

## 成果与运行指针

- `hc/controls` 提交 `9e17d2bc1cdc4c5d9d753d00b7426a1a068dcbd3`（`fix(homecli): 去重终端提示并修正收起视图验收用例`），提交后工作区干净。

### 根因与改动

1. **A6 中断反馈重复。** 接回终端后，同一个 `notice` 同时传给画布内的 `<p role="status">` 和底栏的 `<span role="status">`。Lead 的严格模式错误与新增 DOM 单测均复现了两个节点。 `plugins/homecli/src/ui/HomecliModule.tsx` 将成功通知集中在原有底栏，底栏状态节点在通知到达前已挂载。 `plugins/homecli/test/workbench-motion.test.tsx` 通过真实中断按钮验证唯一状态节点，E2E 仍要求全页只有一条该状态。参考 [原型 v5 底栏通知](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/index.html#L393-L401) 与 [中断通知动作](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L562-L566)。按 Modern Web Guidance 核对了唯一、预挂载的状态区域，实际 Electron 为 44.9.1，Chromium 为 152.0.7977.167。
2. **A16 第二个 Space 缺行。** 旧用例直接通过 Engine 保存成功，随后用返回的 Space ID 查侧栏行超时。原测试绕过了桌面创建表单保存成功后的选择和查询失效，已挂载的侧栏仍使用原列表。 `tests/e2e/agents/homecli-terminal-canvas.spec.ts` 改从创建表单建「当前项目」，等待该行进入选中状态，再核对非当前 Space 的确认文案、取消、收起、三个原进程和当前窗格实例。
3. **两条 Shell 用例仍在等旧确认。** Lead 日志分别停在弹框和「收起分栏」按钮。 `tests/e2e/shell.spec.ts` 仅更新指定两条用例。递归分栏用例点击 × 后等待成功的布局写入回执，再核对五个分栏、重开后的原分栏身份与比例。关窗用例在点击 × 后立即拦截回执，新增 `terminate: false` 请求断言，保留持住回执时窗口不能提前关闭以及重开后空布局的检查。

### 已运行

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` — 9 项通过。新增用例在修复前确认同时渲染两个通知节点，修复后确认只更新原底栏节点。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` — 通过。
- 四个改动文件的 `oxfmt --check` 与 `oxlint`、`git diff --check` 均通过。
- [本次验证日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task03/) · [Lead 终端画布失败证据](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bn-02/) · [Lead Shell 失败证据](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bn-02b/)

### 需 Lead 重跑

- `tests/e2e/agents/homecli-terminal-canvas.spec.ts` —「A6 收起接回原 Shell，中断前台后单独确认终止」「A16 从非当前 Space 收起全部视图保留两个 Space 的原进程和当前工作位置」。
- `tests/e2e/shell.spec.ts` —「homecli 递归分栏在两个 Space 隔离，终端身份、比例和收起的会话在重开后保留」「homecli 关窗等分栏保存回执，再打开看到已提交布局」。

### 未运行

- Playwright E2E、读屏实机检查及视觉截图。
- 构建、打包、全量单测、全仓类型检查与 lint、`pnpm knip`。

## 阻碍与接续

A16 保留对最终菜单文案「收起全部视图」的断言。按 task02 回执，在接入 hc01 菜单项的候选版本重跑。其余无阻碍。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：分支验收通过。在 `9e17d2bc` 上运行 10 通过；A16 停在 hc01 菜单项（预期），留到整合时重跑。[运行摘要](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bn-03/summary.txt)。业务结论写入 evidences/06-terminal-controls.md。t2bn 暂无后续分支任务，保留以备整合修复。
