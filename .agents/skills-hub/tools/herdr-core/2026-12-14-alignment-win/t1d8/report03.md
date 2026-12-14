# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task03.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task03.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report03.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\10-remote.md（原票同名预定位置，交回时尚未创建，留给 Lead 维护）
- 执行结果 — done（U10 实施交回，待 Lead 验证与验收）

## 成果与运行指针

Windows 本机默认 Core，HC_TERMINAL_ID=t1d8。已核对 topic.md、manifest.tsv 的 active 行及本轮派发。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。派发基准 dec2140225f694db4b942df912fc0a4daed8f47b，共享检出实际父提交 e2303e51af52824e418114a364e6b23e5c68563e。本轮提交 **87ed3cc2ee29d974e273f64a8e03b1d2355b677a**。按 git -c core.symlinks=false commit --only -- 逐项列名。git show 所列 13 个文件如下，提交后这些路径无未提交改动。观察经终端及本回执交回，无附件。未访问真实主机、连接或凭据，未修改后端、认证与信任决策、业务报告或其他写者文件，未推送或合并。

- plugins/ssh/src/ui/ConnectionWorkspace.tsx
- plugins/ssh/src/ui/FileColumnResize.tsx
- plugins/ssh/src/ui/HostEditorDialog.tsx
- plugins/ssh/src/ui/HostKeyDialog.tsx
- plugins/ssh/src/ui/HostOverview.tsx
- plugins/ssh/src/ui/HostSidebar.tsx
- plugins/ssh/src/ui/SshModule.tsx
- plugins/ssh/src/ui/TransferCenter.tsx
- plugins/ssh/src/ui/ssh.css
- plugins/ssh/src/ui/workbench.css
- plugins/ssh/test/connection-drawer.test.tsx
- plugins/ssh/test/workbench-motion.test.tsx
- tests/e2e/ssh/u10-remote.spec.ts

对照主树 U10、J11、设计 06.4、M04/M05 与 P7 的 ssh、ssh-create、ssh-trust、ssh-session、ssh-transfer。读取现有 SSH 工作台、会话与文件能力、隔离端及原有验收入口。按主树 zh-modern-web-guidance 执行 search 与 retrieve，涉及原生对话框、可访问性、分层导航、响应式布局及局部过渡。首次读取和指南检索沿用上轮临时目录，发现本轮路径变化后已用指定 TEMP、TMP、NPM_CONFIG_CACHE 重做指南流程，实施与提交使用本轮路径。按要求未清理临时目录。

- 主机目录和已连接分区。搜索保留活动入口，按当前连接、终端及独立文件会话标识定位，排除工作区模板和外部工具终端。保留快速连接、分组、命令、独立文件管理和工作区原有流程。
- 概况展示主机版本、认证状态、地址、端口、用户、路由、规则和会话记录。区分本次核验指纹及同地址端口的直连已保存指纹。编辑回焦主机名或路由控件，连接占用时阻止改地址、端口或用户。首次确认核对尝试、目标和当前跳，保留拒绝、取消、稍后核对、仅本次信任、保存与指纹变化复核。
- 会话提供终端、文件、并排、监控及主机概况。沿用共享 Segmented、ActionMenu、Dialog、SlideDrawer 等控件。设置可返回工作视图，连接中概况的 SFTP 回原附属文件，独立入口在更多操作。跨抽屉与内嵌布局保留文件面板，传输任务显示来源、目标和路径。概况在 600px 及以下单列，并排间距 16px，文件区最小 290px，在内容区 720px 及以下上下排列。
- 单终端关闭按 ID，普通连接断开前显示目标和数量，确认时核对连接与受影响终端集合。失联时移除终端和附属文件内容。增加 UI 单测与两条隔离端 Playwright 用例，覆盖拒绝重试、窄屏键盘、编辑取消、切视图与目录、模块返回、同机多终端、两台主机、断线重连与显式断开。

## 阻碍与接续

实施交回无阻碍。尚待 Lead 验证，以下均为源码观察及待查项。

1. tests/e2e/ssh/prototype-workbench.spec.ts 第 45 行仍断言 Home 后宽度 280px。设计 06.4 的下限为 290px，已在 U10 专用 spec 断言新值。旧 spec 超出本轮写入范围，需 Lead 同步断言后再跑该用例。另请注意已连接时设置返回文案改为“返回会话”，监控有会话视图和右侧面板两个入口，旧用例按相应页签组定位。
2. 普通断开沿用 ssh.disconnect 的主机粒度，单终端沿用 ssh.shells.close。前端复核与后端执行之间没有新增原子锁。关闭共享连接、禁用共享、独立文件标签与工作区生命周期需隔离端实测。未改变已知主机的信任匹配规则，跳板路径不借用直连已保存指纹，目标跳未出现在实际路由前不推断其用户名。
3. 宽屏首次进入沿用产品并排默认值，窄屏为终端。主机名留空仍沿用地址，浏览器的文件传输走既有文件面板。终端输入节点与选区由组件用例覆盖，隔离端用例核对未按回车的回显与连接标识。真实传输来源定位、指纹变化、取消及失败重试需结合现有隔离测试入口复核。没有视觉或实机通过结论。

### 未运行的验证

按 task03.md，Lead 独占验证额度。本轮未运行任何单测、E2E、类型检查、格式检查、lint、knip、安装、构建、打包、开发服务、截图、视觉或实机验证。以下均待 Lead 核对资源后在整合版本逐项串行执行，仅使用隔离测试端和模拟数据。

```powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run plugins/ssh/test/connection-drawer.test.tsx
pnpm exec vitest run plugins/ssh/test/workbench-motion.test.tsx
pnpm exec vitest run plugins/ssh/test/host-sidebar.test.tsx
pnpm e2e tests/e2e/ssh/u10-remote.spec.ts -g 'U10 窄屏菜单|U10 从已连接恢复'
pnpm e2e tests/e2e/ssh/trust.spec.ts -g '四跳连接|首次指纹可重新打开|指纹变化阻断|回环 Web 工作台'
pnpm e2e tests/e2e/ssh/file-properties.spec.ts -g 'A07 从未连接主机'
pnpm e2e tests/e2e/workflows/ssh-workspaces.spec.ts -g 'A12 disabling connection sharing|A05 adding a split|H6.1 附属文件|H7.1/H7.2 传输中心'
pnpm e2e tests/e2e/workflows/t3-ui-05-workspaces.spec.ts -g 'T3 SSH'
pnpm e2e tests/e2e/ssh/prototype-workbench.spec.ts -g 'SSH 未连接|P05 抽屉高度'
```

另请按 J18–J20、M04、M05 复核同视口与主题、字号和密度，覆盖长地址与指纹、菜单与抽屉逐层退出、焦点、触摸、减少动效、快速连续切换、窄宽往返时的文件目录与终端输出。未据旧记录判定本轮通过。

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/10-remote.md)。
