# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/06-terminal-controls.md
- 执行结果 — done

## 成果与运行指针

- `hc/controls` 提交 `be4ed89d189dfe072b1898571550ea2a1d7efc79`（`feat(homecli): 区分收起视图、中断命令和终止进程`），提交后工作区干净。业务票进度更新为待 Lead 合并接线和验收。
- 采用已确认的 v5 目录指纹 `fd8aa7a87fe9d71480f00c10b0bf49c6f592b3a4deacf0af00b65ad19aa07c6a`。沿用 Huhu 的预览、布局版本、进程身份与输入租约接口，以及现有原生 Dialog 封装。Modern Web Guidance 的检索与获取用于确认模态行为和取消焦点，本机 Electron 44.9.1 捆绑 Chromium 152.0.7977.167。参考 [原型的窗格操作、终止确认](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L174-L208)、[原型的全部收起确认](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L477-L488) 和 [HC 0.1.22 中断实现](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/crates/herdr-core/src/api.rs#L565)。

### 四条验收条件

| 条件 | 实现位置与验证 |
| --- | --- |
| 收起最后一栏、从原入口接回、自然退出与 Space 保留 | `WorkspaceCanvas.tsx` 的 × 直接调用本机或目标机布局收起，`HomecliModule.tsx` 和 `LiveWorkspaceTerminal.tsx` 从 Agents 接回原连接。已有 park/keep 路径继续使用各自的 HC 操作。定向单测核对收起后可按原身份预览和终止，桌面 A6 用例核对收起前后 PID 与 HC 地址。自然退出、关窗重开与切换机器留给 Lead 用既有用例和 hc08 组合验收。 |
| 中断、单项和批量终止、取消及部分执行 | 本机中断验证控制凭据后调用 `terminal.interrupt`，远端沿用 `paneAction`。 `WorkspaceCloseDialog.tsx` 显示机器、地址和受影响子项，初始焦点在取消。 `workspace-layout.ts` 和 `target-workspaces.ts` 在保存布局前复核确认范围，发出命令前复核进程、子项归属和控制权，并按实际读回结果区分已退出、仍运行与待核对。定向单测覆盖取消前无写入、范围变化、受保护子项和部分退出。桌面 A6 验证原 Shell 可继续输入、取消与批量结果。 |
| 桌面与获准 Web 单写者、任务与外部权限 | `terminal-bridge.ts` 拒绝观察者、旧 socket 与受控派遣会话写入，已释放凭据不能发起中断。 `HomecliModule.tsx` 的「打开原任务」对接原 Tasks run，Automations 计划沿用现有入口。定向单测核对旧写者、观察者、受控派遣及外部能力边界，Web G7.2 核对同一 Shell 接管及旧凭据失效。 |
| 在非当前 Space 取消或确认收起全部视图 | `HomecliModule.tsx` 的 `requestCloseAllViews(item, from?)` 按菜单传入的 Space 请求确认，显示项目、机器、目录与影响标签数，并用预览版本只更新该 Space 的布局。定向单测核对另一 Space 的布局和全部进程保留。桌面 A16 核对取消以及确认后的当前窗格实例和会话身份。 |

### 改动文件

- 引擎 — `plugins/homecli/src/engine/{capabilities,index,sessions,target-workspace-capabilities,target-workspaces,terminal-bridge,workspace-layout}.ts`
- 界面 — `plugins/homecli/src/ui/{HomecliModule,LiveWorkspaceTerminal,TargetWorkspaceCanvas,WorkspaceCanvas,WorkspaceCloseDialog}.tsx`、`plugins/homecli/src/ui/i18n.ts`
- 回归 — `plugins/homecli/test/{workspace-lifecycle,target-workspaces,terminal-bridge}.test.ts`、`tests/e2e/agents/homecli-terminal-canvas.spec.ts`、`tests/e2e/workflows/web-terminal-widgets.spec.ts`
- 票据进度 — `.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/06-terminal-controls.md`

### 已运行

- 定向单测逐文件串行执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。 `plugins/homecli/test/workspace-lifecycle.test.ts` 7 项、`target-workspaces.test.ts` 10 项、`terminal-bridge.test.ts` 5 项、`workspace-canvas.test.tsx` 6 项、`tool-exposure.test.ts` 13 项，合计 41 项通过。
- 部分终止用例先复现整批返回未知而缺少逐项结果。子项竞态用例先复现在布局保存后归属其他 Vault 的子进程仍被列入执行，修复后两组定向用例均通过。
- Home CLI 单包类型检查 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` 最终退出码 0。修改文件的 `oxfmt --check`、`oxlint` 与 `git diff --check` 通过。
- [运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task02/) 包含失败基线、定向单测、类型检查、静态检查和系统单元清单。检查时只看到默认 Core 的 serve 与 holder。

### 需 Lead 运行的 E2E

- `tests/e2e/agents/homecli-terminal-canvas.spec.ts` —「A6 收起接回原 Shell，中断前台后单独确认终止」「A6 批量终止显示原 Shell 的逐项退出结果」「#19 08 批量关闭只弹一次，安全焦点和取消返回后可收起视图」「A16 从非当前 Space 收起全部视图保留两个 Space 的原进程和当前工作位置」。
- `tests/e2e/workflows/web-terminal-widgets.spec.ts` —「G7.2 同包 Web Agent 观察、接管并刷新原 shell 会话」，通过候选包装器的 `web-terminal` 模式运行。
- `tests/e2e/shell.spec.ts` —「ACC-AG-08：有运行中的会话，退出 HUHU 再打开同一 Vault，会话仍在运行并可重新连接」「homecli：shell 里 exit 之后，会话标记为已结束（带退出码），不再提供终端；其他会话不受影响」。

### 未运行

- Playwright E2E、Linux 真实截图比对、全量单测、全仓类型检查与 lint、构建、打包、安装包验收、`pnpm knip`。

## 阻碍与接续

- hc01 的 A16 菜单项「收起全部视图」调用现有 `actions.close(space)` 即可。 `HomecliModule.tsx` 已将它接到 `requestCloseAllViews(space, from?)`。合并时若菜单能提供实际触发元素，也可传入 `from` 以在取消时归还焦点。两端沿用 `homecli.layout.local.closePreview/close` 或 `homecli.layout.closePreview/close`，入参使用 `selection: { kind: "space" }`、受核对的 Space 修订与布局版本，确认提交 `confirmation` 和 `terminate: false`。
- `tests/e2e/shell.spec.ts` 约第 2719 与 2834 行的两个既有用例仍在点 × 后等待旧「收起分栏」按钮。请 Lead 在合并时更新「homecli 递归分栏在两个 Space 隔离，终端身份、比例和收起的会话在重开后保留」及「homecli 关窗等分栏保存回执，再打开看到已提交布局」，点击 × 后直接等待布局写入或已有请求拦截。该 spec 由本票写入范围之外的集成流程维护。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：验收未结。在 `be4ed89d` 上构建后运行 `homecli-terminal-canvas.spec.ts` 4 通过、2 失败：:136 A6 中断后「已向原进程发送中断。」同时出现在模块内 `<p role="status">` 与底栏 `homecli-footer-notice`，严格模式定位冲突；:207 A16 在 :218 等不到刚保存 Space 的 `homecli-space-item` 行。`shell.spec.ts` 选定 4 项 2 通过（ACC-AG-08、exit 后结束），:2633 与 :2811 仍等旧「收起分栏」确认（回执已预告）。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bn-02/summary.txt) · [shell 运行](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bn-02b/summary.txt)。单元数前后均为 2，默认 Core PID 10124 不变。修复转 task03。
