# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity
- terminal_address — t24f
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24f/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24f/report01.md
- 业务验收报告 — 由 Lead 在整合验收后更新 #20 的 03、05、06、07、08、10 票
- 执行结果 — blocked

## 成果与运行指针

- 工作目录 — `/home/wta/projects/huhu/.agents/dev/worktree/wave2-ssh`
- 提交 — `4c62db8b19c51a4e789f73cf39a35e3cdb467dee`，`wave2/ssh`，`feat(ssh): rebuild remote workbench from confirmed prototype`。提交后工作树干净。
- 派发身份 — `wta-ubuntu`，Herdr Core `0.1.22`，核心 ID `bf341a064d4a7cf3ad684180ce76bddb`，终端 `t24f`。
- 对照基线 — #20 确认原型 `a7800215388f39a066267b9b4eb296635472b4635786f0e1c493bc1e4a3de5f1` 和派发指定的 7 张参考图。整合候选的实际渲染留待 Lead 核对。

### 已提交的行为

- 远程连接侧栏改为主机目录，提供最近、可折叠分组、实时搜索、状态点、右键操作与快捷连接。底部保留设置和命令，窄容器用可关闭的抽屉。未拨号时展示主机概览，包含连接信息、递归路由、该主机的隧道规则与最近会话。
- 两栏主机表单接入密码模式、身份文件及其证书、密钥库、Agent、跳板链、过期的草稿测试结果和分组。现有 `ssh.routes.preview` 与 `routePreviewRevision` 保护路由提交。单个共用跳板的地址或认证修改也会预览依赖主机、模板和规则，保存比较该主机的 revision。
- 持久连接、临时连接和独立文件使用共享 `TabStrip`。会话显示 Engine 的逐跳阶段、日志、信任核验和交互认证，首次指纹默认聚焦取消。连接后自动开首个终端，支持最多六格、切方向、交换、最大化和关闭单个终端。右侧面板支持拖拽和键盘调整，远端命令移入会话操作。
- 文件面板复用现有 SFTP、客户端传输、独立双栏及冲突处理。新增紧凑文件操作栏、可多选删除、版本冲突后的草稿恢复与另存副本、状态筛选和传输表格。隧道规则可按主机管理，固定端口冲突可把规则改为自动分配并重新启动。
- 设置子页提供授权、已知主机、跳板路由、密钥、会话日志和日期区间、快捷命令、导入、监控、模板、分组和连接设置。授权分别更新 `ssh.hosts` 与 `ssh.management`，通过网关策略的预览和版本比较提交。自动化来源 `ssh-monitor-panel` 和 `ssh-forward-recovery` 都落到相应子页。
- 代码变更仅位于 `plugins/ssh/` 和 `tests/e2e/ssh/`。Engine、shared、包级共享组件与业务验收报告的差异为空。

### 文件清单

- 修改 `plugins/ssh/src/ui/AuthenticationDialog.tsx`
- 新增 `plugins/ssh/src/ui/Authorizations.tsx`
- 新增 `plugins/ssh/src/ui/ConnectionWorkspace.tsx`
- 修改 `plugins/ssh/src/ui/FileBatch.tsx`
- 修改 `plugins/ssh/src/ui/FileTable.tsx`
- 修改 `plugins/ssh/src/ui/FileWorkspace.tsx`
- 修改 `plugins/ssh/src/ui/FilesPanel.tsx`
- 修改 `plugins/ssh/src/ui/ForwardingPanel.tsx`
- 修改 `plugins/ssh/src/ui/HostDirectory.tsx`
- 修改 `plugins/ssh/src/ui/HostEditorDialog.tsx`
- 修改 `plugins/ssh/src/ui/HostKeyDialog.tsx`
- 新增 `plugins/ssh/src/ui/HostOverview.tsx`
- 新增 `plugins/ssh/src/ui/HostSidebar.tsx`
- 修改 `plugins/ssh/src/ui/KeyLibraryPanel.tsx`
- 修改 `plugins/ssh/src/ui/QuickConnectionDialog.tsx`
- 修改 `plugins/ssh/src/ui/RemoteTextEditor.tsx`
- 修改 `plugins/ssh/src/ui/RouteImpactDialog.tsx`
- 修改 `plugins/ssh/src/ui/RoutePanel.tsx`
- 修改 `plugins/ssh/src/ui/SshModule.tsx`
- 修改 `plugins/ssh/src/ui/SshSettingsPage.tsx`
- 修改 `plugins/ssh/src/ui/TerminalRecordings.tsx`
- 修改 `plugins/ssh/src/ui/TransferCenter.tsx`
- 修改 `plugins/ssh/src/ui/WorkspaceLibrary.tsx`
- 修改 `plugins/ssh/src/ui/device-preferences.ts`
- 修改 `plugins/ssh/src/ui/files.css`
- 修改 `plugins/ssh/src/ui/index.tsx`
- 修改 `plugins/ssh/src/ui/ssh.css`
- 新增 `plugins/ssh/src/ui/workbench.css`
- 新增 `plugins/ssh/test/host-sidebar.test.tsx`
- 修改 `tests/e2e/ssh/client-files.spec.ts`
- 修改 `tests/e2e/ssh/file-properties.spec.ts`
- 修改 `tests/e2e/ssh/forwarding.spec.ts`
- 修改 `tests/e2e/ssh/host-records.spec.ts`
- 修改 `tests/e2e/ssh/import.spec.ts`
- 修改 `tests/e2e/ssh/independent-runtime.spec.ts`
- 修改 `tests/e2e/ssh/invited-journey.spec.ts`
- 修改 `tests/e2e/ssh/lifecycle.spec.ts`
- 修改 `tests/e2e/ssh/monitoring.spec.ts`
- 修改 `tests/e2e/ssh/owned.spec.ts`
- 新增 `tests/e2e/ssh/prototype-workbench.spec.ts`
- 修改 `tests/e2e/ssh/remaining.spec.ts`
- 修改 `tests/e2e/ssh/settings.spec.ts`
- 修改 `tests/e2e/ssh/shortcuts.spec.ts`
- 修改 `tests/e2e/ssh/trust.spec.ts`
- 修改 `tests/e2e/ssh/workbench.ts`

整文件删除数为 0。就地移除旧侧栏、常驻六页签、SSH 独立文件列表侧栏、旧连接概览与单终端渲染，以及旧侧栏的显隐偏好和无引用样式。工作区模板、原生终端窗口、独立文件窗口继续使用各自的运行入口。

### 已运行的验证

| 命令 | 结果 |
| --- | --- |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ssh/test/host-sidebar.test.tsx` | 3 通过。在提交版本上复跑，覆盖目录折叠与多词筛选、共享跳板计数与无效图、拨号前后页签 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ssh/test/file-batch-pointer.test.tsx` | 3 通过。覆盖既有双栏批量选择和指针操作 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ssh/test/route-edits.test.ts` | 9 通过。覆盖既有 Engine 路由预览、revision 与批量提交 |
| `git diff HEAD^ HEAD --check` | 通过 |

单测串行运行，每次一个文件。运行前相关卷约有 136 GiB 可用，磁盘使用率 52%，inode 使用率 17%，可用内存约 24 GiB，进程及可用父 cgroup 的 `memory.high` 和 `memory.max` 均为 `max`。首轮目录测试曾读取已卸载的按钮节点，改为重新查询当前 DOM，最终 3 项通过。

### 未运行的验证

Playwright E2E、实际渲染截图、全量单测、构建、类型检查、lint、stylelint、knip、打包，以及真实远端、Windows/macOS 验收。运行结果以 Lead 的整合候选为准。

### Lead 验收

- 清单决定：`done`（2026-12-01 11:10，已双亲合入 `main`，已检查写入边界干净、45 文件彻底按 `#20` 原型重建且 3 组定向单测 15 例通过；worker 诚实标注的三项 Engine 契约边界均属原型模拟与现有后端协议的既有边界，不阻塞 UI 整合；实机构建、Playwright E2E 与 `#20` 原型目视验收将在全部 4 分支合入 `main` 后的统一整合候选上完成）。
- 后续安排：已回收 `t24f` 与 `wave2-ssh`。指针

- `tests/e2e/ssh/prototype-workbench.spec.ts` 的三项新增场景分别覆盖连接前导航及会话租约、窄容器目录和 Escape、主机使用权与 CLI 配置管理权的独立保存和撤销。
- 优先补跑 `host-records.spec.ts` 的草稿测试与共用跳板，`trust.spec.ts` 的四跳、首次/变化指纹与快连，`client-files.spec.ts` 和 `invited-journey.spec.ts` 的 Web 附属文件，`forwarding.spec.ts` 的四类监听与恢复，`settings.spec.ts` 及 `monitoring.spec.ts` 的授权和自动化跳转。所有本次改过的 E2E 入口仍需核对。
- 同状态画面对照 `00-initial.png`、`01-host-new.png`、`03-host-jump-d.png`、`13-session.png`、`15-split3.png`、`20-files.png`、`24-transfer-center.png`。重点看侧栏行的左对齐和底部固定区、对话框滚动和底栏、三格终端焦点、文件面板 280–640 px、窄容器抽屉以及传输表头。

### Modern Web Guidance

我用 `pnpx modern-web-guidance@latest search ... --skill-version 2026_11_16-268fb9ea` 查找六项场景，再用 `retrieve dialog,viewport-aware-dropdowns,forms,responsive-table,css-layout,tabs` 获取指南。

- `dialog` — 我使用共享原生对话框并把首次信任的初始焦点放在取消连接。依据是 “put autofocus on the safe action”。
- `viewport-aware-dropdowns` — 我沿用共享 Radix Popover 的边缘避让，并把表单内的菜单挂到所属对话框。依据是 “prevent the panel from being cut off at the edge of the screen”。
- `forms` — 我关联表单标签和控件 ID，保留原生数字约束，并在版本失败时把焦点移到错误摘要。依据是 “associate <label> with its input using for and id”。
- `responsive-table` — 我用语义表头和可聚焦的滚动区域承载传输列表，并固定列标题。依据是 “Use standard <table> elements with <thead>, <tbody>, and <th> elements”。
- `css-layout` — 我使用命名的 inline-size 容器查询，在模块宽 900 px 时切换目录和会话面板。依据是 “Query the size ... of an ancestor container rather than the viewport”。
- `tabs` — 我使用共享 TabStrip 处理键盘、溢出和关闭确认，活动内容用关联到页签的 tabpanel。依据是 “Set role=tabpanel on the tab panels”。按派发要求保留共享组件的单行/多行选择。

## 阻碍与接续

- `SshHostProfile` 缺少备注与可写的终端类型字段。现版可搜索标签及分组，高级设置会显示 Engine 实际采用的 `xterm-256color`。持久保存备注、检索备注和修改终端类型需要扩展主机写入契约。
- `ssh.hosts.configure` 一次只保存一个主机，`ssh.routes.edit` 只接受一组目标共用一个操作。现版逐个编辑跳板，分别确认并提交。把当前主机与多个不同跳板的修改作为同一草稿原子提交，以及为端点修改绑定整批依赖 revision，需要 Engine 提供相应事务边界。
- 转发接口提供真实的监听回执、流量计数和连接错误，但缺少主动验证目标可达性的调用。现版展示这些证据和端口冲突恢复。专用探测及原型中的任意监听地址需要新的 Engine 支持。
- 实际视觉、完整 E2E 和新入口在整合候选上的类型与样式验证由 Lead 执行。按派发范围保留当前 worktree 和终端供验收。

## Lead 验收

- 清单决定：`done`（2026-12-01 11:10，已双亲合入 `main`，已检查写入边界干净、45 文件彻底按 `#20` 原型重建且 3 组定向单测 15 例通过；worker 诚实标注的三项 Engine 契约边界均属原型模拟与现有后端协议的既有边界，不阻塞 UI 整合；实机构建、Playwright E2E 与 `#20` 原型目视验收将在全部 4 分支合入 `main` 后的统一整合候选上完成）。
- 后续安排：已回收 `t24f` 与 `wave2-ssh`。

