# 09 收回 HomeCLI 与 SSH 前端至 `packages/ui`（含 `xterm`、桌面独注窗与 21 件超限拆解）

- **规格**：[spec.md](../spec.md) S1、S2、S3、S4、S5、S6、S8、S9（AC01、AC02、AC03、AC04、AC05、AC07、AC08、AC09、AC11、AC14、AC15、AC16）；[decisions.md](../decisions.md) D01、D08、D17
- **交付**：将 `plugins/homecli/src/ui/`（76 TS/TSX [16,907 LF]、8 CSS [2,106 LF]、8 测试 + 4 品牌 SVG + 2 LICENSE）、`plugins/ssh/src/ui/`（112 TS/TSX [24,803 LF]、12 CSS [2,205 LF]、30 测试）与原 `packages/ui/src/components/TerminalView.tsx`（721 LF）完整收回至 `packages/ui/src/features/{homecli,ssh}/`、`packages/ui/src/surfaces/{xterm,agent-brands}/`、`packages/client-runtime/{src,test}/domains/{homecli,ssh}/`、`packages/ui/test/features/{homecli,ssh}/` 与 `tests/integration/{homecli,ssh}/`；拆清 SSH 共享视图（保 Web `fileSessionId` hash 会话）与桌面 4 窗 + `SshStartup`（仅由 `app/desktop.tsx` 注入）；保 `TerminalView` 交接时序；拆解全部 **21 个**超限文件；改接 **8 件** SSH 旧客户端引擎测试、拆分全部 **3 个**后端值混合测试（新增纳入 `ssh/web-journey.engine.test.ts` 入 `tests/integration/ssh/`）并同步 4 个 E2E spec；Lead 串行接入 `@noble/hashes@2.4.0` 与 `./domains/{homecli,ssh}` 导出（`client-runtime`）。
- **直接依赖**：
  - [05](05-editor-decycle-and-shared-pierre-surfaces.md)：共享 `surfaces/pierre/`（`WorkbenchChanges`、`WorkspaceFilesPanel`、`FileDirectoryTree` 消费）
- **边界**：
  - 唯一写入范围：`packages/ui/src/features/{homecli,ssh}/**`、`packages/ui/src/surfaces/{xterm,agent-brands}/**`、`packages/client-runtime/{src,test}/domains/{homecli,ssh}/**`、`packages/ui/test/features/{homecli,ssh}/**`、`tests/integration/{homecli,ssh}/**`、原 `plugins/{homecli,ssh}/test/**`（改接 8 件 SSH 旧客户端测试、拆分 3 个后端值混合测试、迁出全部 UI 测试后清理旧副本）、4 个 E2E spec：`tests/e2e/ssh/{window-transfer,terminal-ownership,invited-journey,remaining}.spec.ts`；**Lead 串行依赖锁**（解决 R3 B2）：`@xterm/xterm` 与 `@xterm/addon-fit` 已存在于 `packages/ui/package.json`，Lead 串行向 `packages/client-runtime/package.json` 登记 `@noble/hashes@2.4.0`（同时核查保留 `plugins/ssh` 后端消费）与 `./domains/{homecli,ssh}` 并刷新锁文件；阶段验证消费 `@huhu/plugin-{homecli,ssh}/{shared,manifest}` 使用独立阶段目标解析环境（严禁造 `ui → 旧插件` 环）。
  - **独立与投影硬约束**：`features/homecli/` 与 `features/ssh/` 零互相导入；桌面独占 4 窗与 `SshStartup` 严格置于 `packages/ui/src/features/ssh/desktop-windows/` 且**仅由 `app/desktop.tsx` 懒注入**（共享 `shell/builtin-registry.ts` 零直接/条件导入边）；`surfaces/agent-brands/` 豁免**仅限 4 件已登记品牌 SVG 与 2 份 LICENSE**，相邻普通图形与同名未登记文件绝不继承豁免。全部文件 `<= 450/500/400 LF`。
- **当前代码指针**（观察于 `baee3560`，精确 **21** 个超限文件 + **8** 客户端测试 + **3** 个后端值混合测试）：
  - HomeCLI 9 件：`HcMachinesDialog.tsx (917)`、`TargetWorkspaceCanvas.tsx (847)`、`WorkspaceCanvas.tsx (800)`、`WorkbenchSpaces.tsx (570)`、`history/HistoryPanel.tsx (542)`、`HomecliModule.tsx (530)`、`HomecliSettingsPage.tsx (480)`、`LaunchMenu.tsx (451)`、`homecli.css (702)`
  - SSH 11 件：`HostEditorDialog.tsx (882)`、`WorkspaceRunView.tsx (842)`、`ConnectionWorkspace.tsx (768)`、`WorkspaceLibrary.tsx (758)`、`FilesPanel.tsx (738)`、`SshModule.tsx (670)`、`SshSettingsPage.tsx (605)`、`HostDirectory.tsx (594)`、`MonitorDashboard.tsx (554)`、`RoutePanel.tsx (461)`、`ssh.css (481)`；终端 1 件：`U/components/TerminalView.tsx (721)`、`U/styles/components/terminal.css:1–3`（撤旧 7 层头，保留 `@import "@xterm/xterm/css/xterm.css" layer(vendor)`）
  - 裸观察器 5 处：`homecli/{WorkspaceCanvas.tsx:330, workspace-inspector-layout.ts:54}`、`ssh/{ConnectionWorkspace.tsx:232, file-table-window.ts:127}`、`U/components/TerminalView.tsx:629`
  - 8 件 SSH 旧客户端测试（引 `W/engine-client/client.js`）：`plugins/ssh/test/{candidate-perf.engine:16, file-bookmarks.engine:9, file-properties.engine:8, forwarding.engine:13, host-auth.engine:16, monitor.engine:12, preferences.engine:9, scp-download:9}.test.ts`；**3 个后端值混合测试**：`homecli/test/workbench-tools.test.ts:1–10`、`ssh/test/shortcuts.test.ts:6–26,182–193`、`ssh/test/web-journey.engine.test.ts:17–24,47,234–239,268–296`（同时真实 boot、构造旧 `EngineClient` 与调 UI `browserDownloads`，须迁入 `tests/integration/ssh/` 保留分块写入、完整字节、取消及通道关闭差值断言！）
  - 品牌资产与依赖：`homecli/agent-icons/`（4 SVG + 2 LICENSE、`AgentIcon.tsx:4–7`）；`ssh/{ClientFileUpload.tsx,client-file-download.ts}`（`@noble/hashes`）；`ssh/FileWorkspace.tsx:173–176`（`fileSessionId`）

## 实施要点

1. **纯逻辑下沉与能力位驱动**：
   - 会话/多机投影、历史筛选、SSH 目标窗 Hash 解析、文件表窗口分片、路由与监视器模型及 `@noble/hashes` 校验迁入 `packages/client-runtime/{src,test}/domains/{homecli,ssh}/`；HomeCLI 统一读取 `AgentProviderCapabilities`，验证同类型多实例不串数据。
2. **终端专业表面拆解与 `claim-handoff` 时序（`surfaces/xterm/`）**：
   - 拆解 721 行 `TerminalView.tsx` 与 `MobileTerminalControls.tsx` 至 `<= 450 LF`，样式归 `@layer surfaces`（撤 `terminal.css:1` 旧 7 层头，保留 `@import "@xterm/xterm/css/xterm.css" layer(vendor)`），保 `--terminal-font`、`minimumContrastRatio: 4.5`、`Mod+T` 透传；
   - 保留隐藏连接、拿到 `control` 后才可输入与就绪、失败回原窗、掉线不重领、隐藏不压 `2×1`、返回仍单写者；清裸 `ResizeObserver` 改 `foundation/observeResize`。
3. **SSH 共享文件会话 vs 桌面 4 窗 + `SshStartup` 彻底隔离（解决 R2 RB05）**：
   - 拆出共享组件（`AttachedFiles`、`MovableSshTerminal`、共享 `FileWorkspace`）留 `features/ssh/`；桌面独占 4 窗 + `SshStartup` 置 `features/ssh/desktop-windows/` 并仅由 `app/desktop.tsx` 懒注入（桌面启用时每客户端恢复一次，切库与停用中止迟到回调）；
   - **保护原 Web 文件 hash 体验**：Web 正确 `fileSessionId` hash 打开对应共享文件会话，错误库或失效 session 明确拒绝，绝不调用原生开窗；桌面独立窗包在 `OwnerWindowContext` 下，弹层/测量/焦点归属子窗。
4. **21 件超限拆解、品牌资产严格限定与 8+3 后端/混合测试重构（解决 R3 B2/M1/M3）**：
   - 拆解全部 21 件超限文件，清零 5 处裸 `ResizeObserver`（含 `workspace-inspector-layout.ts:54`）、将 `ConnectionWorkspace.tsx:473` 宽度迁布局、清全部业务断点；4 件品牌 SVG + 2 份 LICENSE 迁 `surfaces/agent-brands/`（仅此 6 文件受豁免，附相邻普通 SVG 必败反例）；路径/主机/命令全用 `<PathText dir="ltr">`/`<MiddleTruncate>`；20 原 CSS 收敛为纯结构 `.layout.css`；
   - 将 **8 件** SSH 引擎测试改接票 01 的 `@huhu/client-runtime/engine-client` 与 `fake-transport`（保持真实引擎、错误类型与传输断言，不平移后端断言到 UI）；拆分全部 **3 个**后端值混合测试：`homecli/workbench-tools.test.ts`、`ssh/shortcuts.test.ts` 与 **`ssh/web-journey.engine.test.ts`**（将真实 boot + 新客户端 + `browserDownloads` 分块写入/完整字节/取消/通道关闭差值断言迁入 `tests/integration/ssh/`）；迁入其余全部 8 + 30 项 UI 测试并清理原已迁出旧副本；同步更新 4 个 SSH E2E（含 `invited-journey.spec.ts:2`、`remaining.spec.ts:7` 的 Host 类型与 `window-transfer`/`terminal-ownership`）。

## 验收

- [ ] `packages/ui/src/{features/{homecli,ssh},surfaces/{xterm,agent-brands}}/**` 与 `packages/client-runtime/src/domains/{homecli,ssh}/**` 通过阶段 `oxlint`、`check-import-graph.mjs <本票目标路径>`（两域零互相依赖、共享 SSH 入口零静/动态边指向 `desktop-windows/`、`agent-brands/` 仅限 4 SVG + 2 LICENSE，且在独立阶段解析环境下验净 `@huhu/plugin-{homecli,ssh}/{shared,manifest}`）与 `check-css-governance.mjs <本票目标路径>`（0 错误）。
- [ ] 迁入的 8 HomeCLI + 30 SSH UI 测试、纯 Node 域测试、**改接后的 8 件 SSH 引擎客户端测试**、拆分后的 3 个后端与 `tests/integration/{homecli,ssh}/` 跨包测试（含 `web-journey.engine` 分块/取消/关通道）、Web `fileSessionId` 正常/错误库/失效会话测试与 `TerminalView` 交接时序单测全绿。
- [ ] 全部 21 个超限文件均已拆解，所有新文件满足 `<= 450/500/400 LF`。
