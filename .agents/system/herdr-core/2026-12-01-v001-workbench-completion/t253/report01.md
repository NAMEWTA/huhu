# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t253
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t253/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t253/report01.md
- 业务验收报告 — 无（P05 的 evidences 报告由 Lead 写入，worker 未改）
- 执行结果 — done，但 H4.3「原生窗口接管同一 SSH 终端并回放」一条未能定位根因，需 Lead 用 trace 单独复现（见「阻碍与接续」）。E2E 全部未运行。

## 成果与运行指针

### ① 提交与关键文件

- 提交 `da0ac341`（分支 `v001/fix-ssh`，18 个文件，只含 `plugins/ssh/**` 与 `tests/e2e/ssh/**`、`tests/e2e/workflows/ssh-workspaces.spec.ts`；工作区干净）。
- 源码：`ConnectionWorkspace.tsx`、`FloatingMenu.tsx`、`menus.css`、`FileAddressBar.tsx`、`FileWorkspace.tsx`、`FilesPanel.tsx`、`MonitorSidebar.tsx`、`SshModule.tsx`、`files.css`、`workbench.css`。
- 单测：新增 `test/connection-drawer.test.tsx`；改 `floating-menu.test.tsx`、`files-panel.test.tsx`、`ssh-panels.test.tsx`。
- E2E spec：`tests/e2e/ssh/prototype-workbench.spec.ts`、`remaining.spec.ts`、`workbench.ts`、`tests/e2e/workflows/ssh-workspaces.spec.ts`。
- 来源：确认原型 `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype/`（指纹 782f1908）的 `app/mod-ssh.js` drawerTabs、`app/mod-ssh-files.js` follow-terminal、`kit/proto-ui.js` popup() 与 `kit/proto-ui.css` 回退样式；已写入提交信息。未新增依赖，未碰 `packages/**`、`apps/**`、其他插件、锁文件、`.agents/dev/changes/**`。

### ② 逐条对照

1. **阻塞 #3 抽屉四页签（完成）**：`ConnectionWorkspace` 抽屉顶部为「文件 | 隧道 | 监控 | 传输」。监控页签挂载当前活动终端的紧凑 `MonitorSidebar`（复用采样周期、暂停/重试、sudo、服务器工具；固定页签不提供停靠与关闭，为此把 `dock/onDock/onClose` 改为可选）。仅在监控页签且抽屉展开时挂载，离开即卸载以释放采样会话；断线或无终端时给出空态。传输页签挂载 `TransferCenter`，`onOrigin` 经新增 `onTransferOrigin` 回到 SshModule 的 `openTransferOrigin`（与底栏传输中心对话框共用同一函数）。文件页签底栏的「传输中心」入口、运行布局里的监控侧栏均保留。抽屉 aside 的名称按原型改为「SSH 面板」（原「文件与隧道」，已同步 E2E）。
2. **阻塞 #4 目录跟随（完成）**：抽屉 `AttachedFiles` 现在传入活动 Shell（`selected`）与 `followDirectory`，已连接时「终端与目录跟随」可用；先等初始终端就绪（`shellReady`）再绑定文件会话，避免先开无终端会话再重开。显示失真：默认偏好（Shell→文件 开、文件→Shell 关）下菜单项现为 `aria-checked="mixed"`（`MenuItem.checked` 支持 `"mixed"`，标记符号 –），点击后两个方向一起开，再点一起关；SSH 设置里两个独立开关不变。H6.4 的断言已改为 `mixed`。
3. **阻塞 #5 无 Popover API 回退（完成）**：`FloatingMenu` 显式探测 `"showPopover" in HTMLElement.prototype`。无原生 Popover 时：不渲染 `popover` 属性和 `commandfor/popovertarget`，菜单带 `data-fallback="true"`，开合由 React `open` 驱动并写 `data-open="true"`，CSS 默认 `display: none`，打开时脚本 `position: fixed` 翻转并限界（随滚动与缩放更新），文档级外点 `pointerdown` 与 `Esc`（capture，阻止冒泡给抽屉）关闭并回焦触发器，键盘打开进入首项，方向键/Home/End、Space 切换勾选保持打开、Tab 收起、点选先收起回焦再执行动作。锚点定位的 `@supports` 规则限定在 `:not([data-fallback])`。
4. **非阻塞 FileAddressBar 回焦（完成）**：失败后在 `busy` 清零、输入框恢复可用后的 effect 里聚焦并选中原文，保留编辑态与 `aria-invalid`。
5. **P05 E2E 失败项**
   - `p05-proto`（prototype-workbench:152，**真实缺陷已修**）：勾选标记原为 CSS `::before { content: "✓" }`，会进入可访问名称，使 `name: "显示隐藏文件", exact: true` 找不到。改为 `<span class="ssh-menu-mark" aria-hidden="true">`。同一用例新增抽屉四页签、监控/传输切换、目录跟随混合态与可用性的断言。
   - `p05-props`（file-properties A07，**真实缺陷已修**）：`FileWorkspace` 独立文件头部补回 `<h3 class="ssh-file-session-title">{会话名}</h3>`（含主机名），样式在 `files.css`。
   - `p05-rem`：
     - 184「第 1 跳可达」：**过时断言**。HostEditorDialog 路由预览自 4c62db8b 起为「{主机名} · 可达，正式连接时核对指纹」，已改为与实际文案一致。
     - 219 整工作区换窗：**过时断言/流程**。「将工作区移至新窗口」在「分栏操作」菜单里，原先未开菜单就断言 enabled。改为先开菜单、检查 enabled、Esc 收起，点击时「开菜单再点选」，移回后和失败分支同样处理。
     - 610 H5.2「返回 SSH」：**过时断言**。该按钮自 4c62db8b 起不存在（仅 MonitorDashboard 有）。改为 `showRun()` 回到工作区模板里的同一运行。
     - 120 H4.3 原生窗口终端回放：**未解决**，见下。
   - `p05-ws`：`openWorkspace` 改为 `sshTool(page, "工作区模板")`。同文件核查并改了 7 处「返回 SSH」（新增 `showRun`，改为从工作区模板回到同一运行）、2 处「独立文件会话」按钮（改为 `文件 · <主机名>` 页签）、2 处 `complementary 独立文件会话`（同上）。传输中心现在是模态对话框，凡要离开前都先点「完成」（新增 `closeTransferCenter`）；H7.1/H7.2 离开再回来后重开传输中心再断言任务仍在等待；H7.3 回到运行前先关闭「本机 ZIP 归档」对话框。H6.4 的 `aria-checked` 断言改为 `mixed`。其余用例我按源码字符串逐条核对了定位名是否存在（162 个名称，缺失的都是夹具里动态生成的主机/页签名或带插值的 aria-label），但没有运行。
   - `p05-fwd`、`p05-mon`、`p05-set` 本来全过，本次未改相关逻辑。

### ③ 实际运行的定向单测（均 `flock .../verify.lock pnpm exec vitest run <文件>`，一次一个）

- `plugins/ssh/test/connection-drawer.test.tsx`（新增）5 通过：四页签顺序；文件页签传入活动 Shell 与 `followDirectory`，焦点切换后重新绑定；监控挂载/卸载与固定页签无停靠无关闭；传输页签 `onTransferOrigin` 与底栏入口保留；断线空态。
- `plugins/ssh/test/floating-menu.test.tsx` 13 通过：新增混合态与 aria-hidden 标记、无 `showPopover` 的 6 条回退用例（默认关闭与标记、data-open/aria-expanded/fixed 定位、键盘打开与方向键、Esc 回焦不冒泡、外点关闭、点选/Space/Tab）、地址栏失败后回焦并选中原文。
- `plugins/ssh/test/files-panel.test.tsx` 5 通过（新增目录跟随混合态、可用性、一起开/一起关）。
- `plugins/ssh/test/ssh-panels.test.tsx` 6 通过（新增抽屉内监控无停靠/关闭菜单）；`host-sidebar.test.tsx` 3、`file-batch-pointer.test.tsx` 3 通过。
- `pnpm exec tsc --noEmit -p .`（`plugins/ssh`，flock）：`src/` 与 `test/` 无错误，仅 `vendor/cordis|cosmokit` 既有噪声。
- 改动文件 `oxfmt --check`（18 个）、`oxlint -c oxlint.json`（TS/TSX）无报告；`stylelint`（3 个改动 CSS）无报告；`check-css-layers/classes/ownership/duplicates`、`check-ui-colors` 全部通过。

### ④ 需 Lead 执行的 E2E（`pnpm e2e <spec> -g '<用例名>'`，串行，workers=1）

1. `tests/e2e/ssh/prototype-workbench.spec.ts` — `P05 抽屉高度、菜单回焦与独立文件页签`（含新增的四页签/监控/传输/混合态检查，请带上几何附件）。
2. `tests/e2e/ssh/file-properties.spec.ts` — `A07`（重点 `A07 外置原生文件窗口`）。
3. `tests/e2e/ssh/remaining.spec.ts` — `SSH 密钥库生成公开摘要`、`H4.3 整工作区换窗`、`H5.2 终端工具栏移动`、`H4.3 原生窗口接管`（最后一条预期仍可能失败，见下）。
4. `tests/e2e/workflows/ssh-workspaces.spec.ts` — 先 `H6.4`、`H4.1`，再 `H6.1 附属文件`、`H7.1/H7.2 传输中心`、`H7.2 两个回环`、`H7.1–2 批量目录`、`H7.3 ZIP`，最后 `A05|A06|A12|H4.2|H6.3`。该文件此前每条都卡在 `openWorkspace`，后面的步骤第一次真正执行，请预期还会暴露我静态看不出的定位问题。
5. 回归：`tests/e2e/ssh/monitoring.spec.ts`（`Workbench monitors`）、`forwarding.spec.ts`（`A10 Workbench forwards`），确认抽屉改动不影响运行布局监控侧栏与转发。

视觉验收检查点（380/420px，明/暗）：抽屉顶部四页签一行放得下且选中态清晰；监控页签指标卡无多余边框与内边距；传输页签行末主操作与 ⋮ 对齐；文件页签目录跟随项显示 –（混合）并可点；无 Popover API 的浏览器里菜单在触发器下方、不出视口；独立文件页签头部主机名标题不挤占操作图标。

### ⑤ 遵循的 modern-web-guidance 规则（`--skill-version 2026_11_16-268fb9ea`，search/retrieve：menu、viewport-aware-dropdowns、tabs）

- **menu**：Popover 为 Newly available，指南要求有回退；没有原生 Popover 时由脚本开合并保持同一键盘契约（"Esc in a top-level menu closes it and restores focus to its trigger"；"Tab leaves the menu system"）。勾选标记不再放进伪元素，避免进入可访问名称。
- **viewport-aware-dropdowns**：锚点定位规则仍在 `@supports (position-area: block-end)` 内，且只作用于非回退菜单；回退菜单脚本放置（"position the menu from script when it fails … flipping … and clamping to the viewport"）。
- **tabs**：四个页签沿用共享 `Segmented`（`tablist/tab`）；非活动页签用 `hidden` 隐藏，监控与传输按需挂载。

### ⑥ 未运行项

- 全部 Playwright E2E、build、打包、全仓 typecheck/lint、`knip`、截图/视觉取证均未运行。
- `plugins/ssh/test/workspace-device-layout.test.ts` 未跑（本机 Node 实验性 `localStorage` 使其整体失败，t24z 回执已记录，与本次无关）。
- 抽屉监控/传输在真实 Electron 下的采样与队列行为只有 jsdom 单测（子组件 mock），实际渲染依赖 Lead 的 E2E 与视觉验收。

## 阻碍与接续

1. **H4.3「原生窗口接管同一 SSH 终端并回放」（remaining.spec.ts:120）未能归因**：失败点是新窗口 `ssh-terminal-window` 的 `.xterm-rows` 为空，`toContainText("handoff-history")` 超时。我核对了 `SshTerminalWindow`/`SshTerminal`/`TerminalView` 的接管路径、`ssh.css` 与 P05 的 diff：P05 没有触碰这条路径，`TerminalView` 只多了 `onConnectionStateChange`/`focusRequest`（P04），`apps/desktop` 只有 P01 的透明窗控叠层。静态上看不出因果，禁止运行 E2E，所以我没有改动代码或放宽断言。请 Lead 对这一条单独跑并保留 trace（看新窗口 ws 是否带 `handoffId` 连上、`.xterm-rows` 是否因窗口未显示/尺寸为 0 而无字），并与 e6d3017e 基线对照；若基线也失败，则为既有问题，不应记在 P05 头上。需要的话我可以按 trace 继续。
2. 抽屉文件页签改为等初始终端就绪后才绑定文件会话；未激活的后台连接标签要到首次激活才会创建附属文件会话。若某用例依赖后台连接标签的「文件 N」租约计数，请注意这一点。
3. 菜单勾选标记现在是 DOM 文本（aria-hidden），`textContent` 里会带 ✓/–；仓库内只有三处单测依赖 `textContent`，已改为读取标签文字节点。

## Lead 验收

（由 Lead 填写）

- 清单决定：done（2026-12-01，Lead 核对提交 da0ac341 并双亲合并回 main，lint/CSS 全过，进入独立复核与 E2E 复验，并由 Lead 复核 H4.3 窗口回放）。
