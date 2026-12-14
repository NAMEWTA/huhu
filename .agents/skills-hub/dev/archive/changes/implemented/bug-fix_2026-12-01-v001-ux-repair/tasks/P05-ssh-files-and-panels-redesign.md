# P05 SSH 文件面板与相邻五个面板

让文件列表占据抽屉首屏，将低频文件工具和五个相邻面板的次要操作放到对应对象旁边。

- **规格范围**　§7 R7，图 7，D07、D12 / Q04。抽屉紧凑版、独立文件页签完整版、ArchiveTools，以及 MonitorSidebar、TransferCenter、ForwardingPanel、WorkspaceRunView、SshSharedTools 五处全部交付。[R7 控件、菜单项与量法](../spec.md#r7)
- **直接依赖**　须取得 [P00](P00-prototype-confirmation.md) 的用户确认版本，包含 SSH 抽屉/独立页签和五处相邻面板。[SSH 各页原型](../prototype/index.html#ssh) · [确认记录](../prototype-review.md)
- **独占实施范围**　文件面板、归档工具与两个挂载入口，五个面板的视图、SSH 的 `ssh.css` / `workbench.css` / `files.css` 中相关布局及其测试。复用已有文件、连接、队列、权限及设置服务。共享 Select 规则由 P01 负责，SSH 控件的 ARIA、位置与样式由本票负责。[FilesPanel](../../../../../../../../plugins/ssh/src/ui/FilesPanel.tsx#L581) · [ConnectionWorkspace](../../../../../../../../plugins/ssh/src/ui/ConnectionWorkspace.tsx#L372) · [FileWorkspace](../../../../../../../../plugins/ssh/src/ui/FileWorkspace.tsx) · [ArchiveTools](../../../../../../../../plugins/ssh/src/ui/ArchiveTools.tsx#L14) · [本仓 #20 文件原型](../../feature_2026-11-30-issue-20-ssh-workbench/prototype/files.js#L44)

## 验收清单

- [ ] 抽屉与独立页签共用一行「后退 / 前进 / 上级、可编辑面包屑、刷新」。长路径折中段，点击空白/编辑键出现单行完整路径，Enter 成功跳转或保留可恢复的错误，Esc 取消，前进/后退和根目录禁用正确。
- [ ] 只有单行 `role="toolbar"` 的上传、新建文件夹、搜索、书签、`⋮ 更多` 常驻。图标均有 `aria-label` 与 `title`，按钮 28–32px 高、双向命中 ≥24px。搜索按需出现单行输入、递归开关和取消，书签可选目录。删除旧「更多文件工具」与两层归档/后端折叠、重复路径和换行按钮墙。
- [ ] 更多菜单按 R7 三组排列，逐项走新建文件/符号链接/登录目录，两项勾选（隐藏文件、终端与目录跟随），ZIP、桌面文件后端与权限、抽屉独立页签入口。检查顶层 `popover="auto"`、锚点定位与脚本回退的视口边界。方向键、Enter、Esc、回焦与二级对话框可操作。独立 Web 遵守现有授权，不能调用桌面专属后端。
- [ ] 在 1280×800 视口为 380、420px 宽默认抽屉分别记录列表可见高度、面板可见内容高度及比例，均 ≥75%。首屏可选文件、拖放上传、行末/右键操作。选择后批量栏原位出现并可收起。用受控端点核实覆盖/删除取消及确认、SFTP 不可用时 SCP 的既有动作、远端归档创建/列出/解压及原连接存活。
- [ ] [MonitorSidebar](../../../../../../../../plugins/ssh/src/ui/MonitorSidebar.tsx) 使用分段周期、指标卡和详情弹层。切换时能查对应采样。[TransferCenter](../../../../../../../../plugins/ssh/src/ui/TransferCenter.tsx) 用状态胶囊、单行进度、行末主操作和溢出菜单。核对筛选后暂停/恢复/重试及冲突决策作用于原任务。
- [ ] [ForwardingPanel](../../../../../../../../plugins/ssh/src/ui/ForwardingPanel.tsx) 每条规则一个启停开关，自动端口/计划/指纹/编辑/删除在行末菜单。核对实际状态与失败反馈。[WorkspaceRunView](../../../../../../../../plugins/ssh/src/ui/WorkspaceRunView.tsx#L316) 用紧凑布局选择器和按需配置对话框，保存/取消后原分栏连接可继续工作。
- [ ] [SshSharedTools](../../../../../../../../plugins/ssh/src/ui/SshSharedTools.tsx#L107) 通过分段页签或结构化卡片分别查能力、客户端配置、网关活动，保全脱敏和网关授权。七个组件在明暗、窄抽屉和键盘操作下都可对照 P00 同状态画面。

## 验证入口

- **实施者定向单测**　按受影响行为逐一运行，例如 `pnpm exec vitest run plugins/ssh/test/file-history.test.ts`。批量交互与布局分别跑 [file-batch-pointer.test.tsx](../../../../../../../../plugins/ssh/test/file-batch-pointer.test.tsx) 和 [workspace-device-layout.test.ts](../../../../../../../../plugins/ssh/test/workspace-device-layout.test.ts)。沿用 [archives.test.ts](../../../../../../../../plugins/ssh/test/archives.test.ts) 的归档执行边界。每次仅一个文件。
- **Lead 文件 E2E**　实施者将 [file-properties.spec.ts:120](../../../../../../../../tests/e2e/ssh/file-properties.spec.ts#L120) 的后端与 :240 的 ZIP 改走 `⋮ 更多`。保留真实文件/原连接断言。更新 [ssh-workspaces.spec.ts:883](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts#L883) 搜索与 :1743、:1823 归档入口。Lead 分次执行 `pnpm e2e tests/e2e/ssh/file-properties.spec.ts -g 'A07|A08|A09|H6.2' --workers=1`、`pnpm e2e tests/e2e/workflows/ssh-workspaces.spec.ts -g 'H6.1 附属文件|H7.1/H7.2|H7.3|P05' --workers=1`，其中 `H6.1 附属文件` 覆盖展开搜索后递归查询。拟在 [prototype-workbench.spec.ts](../../../../../../../../tests/e2e/ssh/prototype-workbench.spec.ts) 补「P05 抽屉高度、菜单回焦与独立文件页签」。
- **Lead 五面板 E2E**　监控走 [monitoring.spec.ts](../../../../../../../../tests/e2e/ssh/monitoring.spec.ts) 的 `Workbench monitors`。传输走上项 `H7.1/H7.2`。转发走 [forwarding.spec.ts](../../../../../../../../tests/e2e/ssh/forwarding.spec.ts) 的 `A10 Workbench forwards`。工作区走 [remaining.spec.ts:700](../../../../../../../../tests/e2e/ssh/remaining.spec.ts#L700)（含 :730、:825）的 `H5.2|A06 独立 Web`。共享工具走 [settings.spec.ts:603](../../../../../../../../tests/e2e/ssh/settings.spec.ts#L603) 的 `SSH settings reflect`。更新旧 summary/按钮定位后，在每个原场景断言实际采样、队列、监听、布局或权限结果。Lead 逐文件 `pnpm e2e <spec> -g '<用例名或上述匹配串>' --workers=1`，实机主机及密钥另列。

[本票验收报告](../evidences/P05-ssh-files-and-panels-redesign.md)
