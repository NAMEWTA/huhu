# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t252
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t252/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t252/report01.md
- 业务验收报告 — 无（evidences 由 Lead 写入）
- 执行结果 — done（九项均已修复并提交；E2E 只写未跑，需 Lead 执行）

## 成果与运行指针

### ① 提交（分支 v001/fix-core，工作树干净）

- `22d48dfc` fix(desktop)：#8 + 第 9 项 P01 E2E。`apps/desktop/src/main/window-chrome.ts`、`apps/desktop/test/window-chrome.test.ts`、`tests/e2e/workflows/window-chrome-select.spec.ts`
- `21cdaf63` fix(automations,tasks)：#6、#7 + 第 9 项 P03 E2E。`plugins/automations/src/ui/{plan-presentation.ts,RunsPanel.tsx}`、`plugins/tasks/src/ui/{TasksModule.tsx,useTaskToday.ts,HomeWidget.tsx}`、`tests/e2e/workflows/tasks-layout.spec.ts`，新增单测 `plugins/automations/test/{plan-presentation.test.ts,runs-panel.test.tsx}`、`plugins/tasks/test/task-today.test.tsx`
- `4e6bb47c` fix(homecli)：#1、#2、非阻塞清理、a11y、shell.spec 六条。`plugins/homecli/src/engine/{workbench-agents.ts,hc-machines.ts,terminal-bridge.ts}`、`packages/herdr-client/src/client.ts`（仅 onClose 契约注释）、`plugins/homecli/src/ui/{WorkbenchSpaces.tsx,WorkbenchAgentTree.tsx}`、测试 `plugins/homecli/test/{target-workspaces.test.ts,terminal-bridge.test.ts}`、`tests/e2e/shell.spec.ts`

### ② 逐条完成情况

1. **#1 跨 Vault 泄漏**：`liveFacts` 在构造 `live` 时用新增导出的 `ownsTerminal(terminal, api.vault.vaultId)` 过滤：带 `huhu.vault` 且不等于当前 Vault 的终端整体排除，所以 Agents、子终端投影和派生 Space 都不再出现其标题、地址和目录。无标签的外部终端与当前 Vault 自己的受控终端不受影响。`target-workspaces.test.ts` 增加其他 Vault 的远端和本机受控终端（带标题和 cwd），断言 agents 与 spaces 里都找不到。原先「attach 其他 Vault 终端得到 PERMISSION_DENIED」改为对当前 Vault 标签终端断言，因为其他 Vault 的终端已经不可见。
2. **#2 本机已管理会话断线**：`terminal-bridge.ts` 的 `t.onClose` 把「无 reason 即 Core 传输丢失」从仅 hcTerminal 扩到所有会话，改为 `ws.close(1011)` 且不发 `closed`。TerminalView 的 socket.onclose 因此进入 lost 态，LiveWorkspaceTerminal 显示「连接已断开」和「重新附着」。带 reason / exit_code 的真实退出仍发 `closed` 并显示已退出。`client.ts` 只在 `onClose` 类型上写明 null 的含义，没有改行为。`terminal-bridge.test.ts` 新增两条：managed 会话 null → 1011 且无 closed；带 reason → closed 加 1000。
3. **清理**：`HcMachines.pruneAttachments(coreId, bindings)`，`liveFacts` 完成时按最终 rows 回收已不在列表的外部附着（核实：进程代次变化后 `machines.terminal` 变为 RUN_UNKNOWN，已加断言）。`confirmedDirectories` 按在线 agent id 回收。`openedSpaces` 保存成功后删除，并限制 32 条（按最早打开淘汰），所以「进程结束后仍可保存」语义保留。桥接 `releaseControl` 把空的 `demoted` 数组直接 delete。未新增针对 demoted 的单测（私有 Map 不可观察）。
4. **a11y**：三处 `<i … aria-label>` 改为 `<span role="img" …>`（`.homecli-status-dot` 是类选择器，样式无需改）。
5. **shell.spec 六条**：确认原因是过时 E2E，不是生产回归。wave2（ef4a71d0）起 `hasPane` 让空 Space 不再预建空分栏，P04 之后历史预览和分栏菜单的结构也变了。
   - 1401 history：`history-resume`、`history-locate` 在预览区 `history-transcript` 内，不在列表行里；改为从预览区点击，预览收起时先 `history-view` 展开（同样修了 Windows Pi 用例的同类选择器，该用例本机跳过，未运行）。
   - 2465 / 2572 / 2673 / 2631：首个终端改为从标签栏「新终端」创建。2673 改为断言找回的终端落在丢失响应里记录的 `placement.leaf`。2631 先建终端，再点关闭并确认「收起分栏」，再断言 `homecli.layout.local.close` 的拦截。
   - 2750：`homecli-review-toggle` 在「分栏更多操作」菜单里，每次切换先开菜单。
   - 第 7 条失败 3068（`HUHU_CODEX_DISPATCH_BIN` 未设置）是环境变量缺失，不在本任务范围，未改。
6. **#6 时间粘连**：`formatMoment` 现在是本地日期时间 + `formatToParts` 取出的偏移，格式如 `2026/12/1 12:05:00 (GMT+8)`，`hourCycle:"h23"`。单测覆盖 Taipei、NY、Kolkata、Chatham 和午夜。
7. **#7 全局时区**：`useTaskToday(zone)` 时区未知返回 null，不再回退浏览器时区。`TasksModule` 拆成外层（读 `useWorkbenchTimeZone`，未取得或读取失败时显示 `WorkbenchTimeZoneStatus` 的等待、错误和重试）与内层工作台，这样设置后台重取时不会卸载内层状态；`HomeWidget` 同样不再用本地时区。`RunsPanel` 与 `TerminalRun` 的时间用 `formatMoment(…, zone)`，zone 未取得显示「—」并带状态条。
8. **#8 符号色**：`color` 始终为 `WINDOW_CHROME_OVERLAY_COLOR`；main 记录每窗口匹配到的主题调色板，`focus` 重绘为 `palette.text`，`blur` 重绘为 `palette.muted`。颜色去重只影响页面推送，不影响焦点重绘；换主题按当前 `isFocused()` 取色。二号方案未启用，实际符号对比仍需 Windows 实机。
9. **E2E**：`window-chrome-select.spec.ts` 的 display / iconDisplay 改为 `/^(inline-)?flex$/`，iconMarginStart 接受 "auto" 或非负像素；加入边框盒内上下留白相等的盒坐标检查，并用 `container: notes-doc` 注入测量 44px 窄容器 `notes-toolbar-mode-select`（宽 44、高 ≥28、内边距对称、flex 居中）。文字与箭头相对中线的 ≤1px 仍无法由 DOM 读出（UA 内部结构），仍需 Lead 截图量取。`tasks-layout.spec.ts` 对 aria-disabled 状态按钮用 `click({ force: true })`。

### ③ 实际运行的验证（均经 `flock …/verify.lock`，每次一个文件）

- vitest 通过：`plugins/tasks/test/task-today.test.tsx`（3）、`plugins/automations/test/plan-presentation.test.ts`（3）、`plugins/automations/test/runs-panel.test.tsx`（2）、`apps/desktop/test/window-chrome.test.ts`（5）、`plugins/homecli/test/terminal-bridge.test.ts`（4）、`plugins/homecli/test/target-workspaces.test.ts`（9）、`plugins/homecli/test/hc-machines.test.ts`（5 通过 1 跳过）、`plugins/homecli/test/workbench-tools.test.ts`（3）、`plugins/homecli/test/workspace-canvas.test.tsx`（5）。
- `pnpm exec oxfmt --check`（改动的 21 个文件）全部通过；`pnpm exec oxlint`（改动的 ts/tsx）无输出。
- 单包 `tsc --noEmit -p .`：@huhu/plugin-homecli、plugin-tasks、plugin-automations、desktop、herdr-client 在改动文件上无错误。输出里只有 vendor/cosmokit 与 vendor/cordis 的既有错误，与本任务无关。

### ④ 需 Lead 执行的 E2E（只写未跑）

- `pnpm e2e tests/e2e/workflows/window-chrome-select.spec.ts -g 'P01 选择框中线、月年导航与原生回退'`：检查点是 display 为 flex、箭头 margin 为 auto 或数值、两侧留白相等、窄容器 44px；另在支持和不支持 base-select 的浏览器各看一次截图中线偏差 ≤1px。
- `pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g 'P03 键盘三态与只读行'`。
- `pnpm e2e tests/e2e/a11y.spec.ts -g 'axe：每个模块主页面没有 serious / critical 违规'`：homecli 的 status-dot 违规应消失。
- `pnpm e2e tests/e2e/shell.spec.ts -g 'homecli 历史：Claude 与 Codex 在原目录创建独立分支|homecli 递归分栏在两个 Space 隔离|homecli 跨标签移动分栏与重排标签|homecli 关窗等分栏保存回执|homecli 的启动响应丢失后|homecli 变更审查（ACC-AG-10）'`：其中 2750 以后的审查流程（review-panel、发送和确认）只修了入口，后续步骤沿用原断言，需要 Lead 实跑确认。
- 视觉检查点：标签栏「新终端」创建首个终端后分栏菜单可开；Space、Agent 树的状态点样式未变（span 与原 i 视觉一致）。

### ⑤ 遵循的 modern-web-guidance

search 了 `format date time timezone`、`accessible status indicator dot`，retrieve 了 `coordinate-global-events`、`accessibility`。采用规则：日期时间按 IANA 时区显式格式化；「Don't put aria-label/aria-labelledby on elements that shouldn't be named … plain span」对应状态点加 `role="img"`。窗口符号色和终端桥属 Electron 主进程与服务端，不适用。没有新增 CSS。

### ⑥ 未运行

Playwright E2E（含 shell.spec 六条、P01、P03、a11y）、build、全量 test、全仓 typecheck/lint、knip、打包、截图；Windows 窗控实机。第 7 条 `HUHU_CODEX_DISPATCH_BIN` 用例未处理。

## 阻碍与接续

无阻塞。需要 Lead 判断两点：
1. 传输丢失与「CLOSE 帧未带 payload」在客户端同为 null，现在都按异常断开处理（和原来的外部 HC 会话一致）。如果 Core 对正常退出也可能发空 CLOSE，需要在 E2E 的退出码用例里确认（`shell：exit 7` 用例就是这个场景）。
2. 终端文字与箭头的 ≤1px 居中只能靠截图量取。

## Lead 验收


- 清单决定：done（2026-12-01，Lead 核对提交 22d48dfc/21cdaf63/4e6bb47c 并双亲合并回 main，lint/CSS 全过，进入独立复核与 E2E 复验）。
