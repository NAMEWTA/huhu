# 05 homecli 与 SSH 工作区

**写者与检出** · C / W3，`wave-t3-shell`，`t3/shell`。直接依赖 [01](01-shared-controls.md) 的工具、TabStrip、空态和复制反馈，以及 [04](04-shell-and-navigation.md) 的共享抽屉、断点和归焦协议。基线 `28868215`，沿 04 分支接续。

**交付** · homecli 的 Space、会话、正文、面板、路径和标签保持可操作并对齐。SSH 工具行、主机概览及转入 SFTP 沿用业务语义。两模块在手机外壳使用左侧导航抽屉。覆盖 D2、D3、D6、D7 与 [A01](../spec.md#a01)、[A02](../spec.md#a02)、[A03](../spec.md#a03)、[A04](../spec.md#a04)、[A05](../spec.md#a05)、[A06](../spec.md#a06)、[A07](../spec.md#a07)、[A08](../spec.md#a08)。

## 写入与清理

- 仅写 `plugins/homecli/src/ui/**`、`plugins/ssh/src/ui/**` 中工作区与主机界面相关文件及其定向测试、专属 E2E。02 已明确保留插件设置页与设置贡献，涉及同文件的布局修改先交接。外壳、共享组件、宿主接口和其他模块按各票所有权推进。
- homecli 把 Space 与会话的图、标题、时间、操作对到共同列。正文/输入共同边线，文件、Git 变更、预览与审查共框并对齐表头，底部终端复用同一面板头。按已定图谱匹配 PanelBottom、PanelRight、Maximize2、Minimize2、ChevronDown、FolderTree 和 Copy／Check，实际创建分栏仍用 Rows2／Columns2。
- SSH 统一主机、连接、下拉、搜索与 SFTP 入口的尺寸，主机概览的主机/地址/时间分别用 Server、Globe、Clock。按图谱代换主机动作图标并保留模块功能栏 Server。homecli 和 SSH 接入 04 同一宽度与模态协议。
- 同批清除旧 900px 主机目录独立抽屉断点与被替换的窄栏状态、重复面板框和头部尺寸、旧按压和散落 6／9 等局部值。保留真正的树层级、SFTP 目录缩进、专属关闭确认语义、PTY/SSH 会话与连接能力。禁止互相借用 homecli 与 SSH 后端入口。

## 原型与代码起点

[用户确认的 task05](../prototype-review.md#用户确认结论)。[views.js](../prototype/views.js) 的 `spaceTree`、`homecliView`、`sshView`、`sshResults`、`hostNavigation`。[scenes.css](../prototype/scenes.css) 的 `.space-row`、`.path-row`、`.tool-group-head`、`.ssh-tools`。[app.js](../prototype/app.js) 的 `copyPath` 与 `openNavigationDrawer`。

- [WorkbenchSpaces](../../../../../../../../plugins/homecli/src/ui/WorkbenchSpaces.tsx#L214)、[WorkspaceCanvas](../../../../../../../../plugins/homecli/src/ui/WorkspaceCanvas.tsx#L330)、[HomecliModule 的实际工作目录](../../../../../../../../plugins/homecli/src/ui/HomecliModule.tsx#L321) 及 [侧栏](../../../../../../../../plugins/homecli/src/ui/HomecliModule.tsx#L1646)。[SpaceActionsMenu](../../../../../../../../plugins/homecli/src/ui/SpaceActionsMenu.tsx#L171) 中工作树菜单使用 GitBranch。[workbench-tools.css](../../../../../../../../plugins/homecli/src/ui/workbench-tools.css#L11) 和 [homecli.css](../../../../../../../../plugins/homecli/src/ui/homecli.css#L102) 提供现有区域规则。`ScopedTerminal.tsx` 现有终端选区剪贴板路径不能当作工作目录来源。共享桌面复制可参照 [WebSharePanel](../../../../../../../../packages/workbench/src/gateway/WebSharePanel.tsx#L106) 的既有宿主接线。
- [SshModule](../../../../../../../../plugins/ssh/src/ui/SshModule.tsx#L100) 当前宽度在约 215–220 行判定、[主机概览入口](../../../../../../../../plugins/ssh/src/ui/SshModule.tsx#L694)、[目录入口和旧抽屉](../../../../../../../../plugins/ssh/src/ui/SshModule.tsx#L789)。[HostSidebar](../../../../../../../../plugins/ssh/src/ui/HostSidebar.tsx#L93)、[HostOverview](../../../../../../../../plugins/ssh/src/ui/HostOverview.tsx#L114)、[workbench.css](../../../../../../../../plugins/ssh/src/ui/workbench.css#L1) 是主机行、摘要与工具起点。

## 验收

- [ ] 展开 Space 后同一列分别对齐图、名称、时间，完整长标题可通过辅助技术和可达提示读取。hover/focus 动作同槽，无水平跳动，触摸有可达固定操作。Pin 只改变已有固定状态。
- [ ] 正文与底部输入左右边线一致，右侧三组共享外框和分隔线，组头的图、名称、计数/快捷键对齐，底部终端使用同面板头。状态图准确、开态持续显色、缩放恢复仍作用于原面板，实际 PTY 的末行、光标与输入不中断。
- [ ] 390px 保留工作目录末段和同行复制控件。复制实际当前工作目录，读写成功后约 1 秒显示 Check 并原槽复位，失败留原状态、提示并可重试。切换会话、目录或关闭面板后，迟到回执不得指向另一会话。
- [ ] SSH 同一工具容器内各控件上下边齐，窄屏可折行。摘要图按动作语义。主动连接、取消、终端输入、切 SFTP 和返回的主机/租约/卷标等现有行为不变。320／390／819px 两模块的左抽屉显示当前项，遮罩、Esc、关闭钮或选择后回原触发点。820px 恢复桌面状态且不重建仍在用的终端。

## 验证入口与风险

- 实施者逐个加锁跑 `pnpm exec vitest run plugins/homecli/test/workspace-canvas.test.tsx`、`plugins/homecli/test/workbench-motion.test.tsx`、`plugins/ssh/test/host-sidebar.test.tsx`、`plugins/ssh/test/workbench-motion.test.tsx` 中受影响文件。Lead 跑拟新增 `tests/e2e/workflows/t3-ui-05-workspaces.spec.ts`，用例「T3 homecli 对齐、路径复制回执与真实终端保留」「T3 SSH 同排工具、主机概览和左右断点导航」。回归 [SSH 窄目录](../../../../../../../../tests/e2e/ssh/prototype-workbench.spec.ts#L245) 的「SSH 窄容器主机目录有独立开关并可按 Escape 关闭」并复核新断点，以及 [真实 PTY](../../../../../../../../tests/e2e/workflows/workbench-baseline.spec.ts#L982) 的「UX08 实际 PTY 随分栏、视口和字号同步，末行完整可见」。
- 风险是宽度切换重复挂载终端、丢失工作树身份、选中后抢焦和复制错误目录。固定本地测试夹具比对同会话/主机与真实剪贴板内容，日志不记录凭据。[验证职责](../plan.md#验证与发布)
