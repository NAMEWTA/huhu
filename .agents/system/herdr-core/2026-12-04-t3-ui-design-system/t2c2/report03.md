# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c2
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/report03.md
- 业务票据 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/06-module-adoption-and-standards.md
- 执行结果 — done

## 成果与运行指针

t3/ui 从集成基线 8b2d0750 接续，工作树干净。

- 4f86b3e2d5698d21bb196bf5fef6436612877041　feat(ui): 支持带文字和局部文案的复制回执
- 541d6b8d145367995c4a13637ae0d4e391181fb8　feat(workbench): 接入模块控件、状态和设计系统规范

| 接入 | 文件与结果 |
| --- | --- |
| 共享复制 | packages/ui/src/components/feedback.tsx、packages/ui/src/styles/components/feedback.css、packages/ui/test/control-feedback.test.tsx。新增可选文字、原生禁用和局部文案。图标口径仍为图标按钮 12px、文字按钮 14px，成功图在原按钮内保持 1000ms。返回 false、写入拒绝或卸载时无迟到成功。05 的 WorkspaceDirectory 维持现有调用。 |
| Tasks、Inbox、Mail | plugins/tasks/src/ui/TaskPages.tsx 与 TaskDetail.tsx、plugins/inbox/src/ui/InboxModule.tsx 与 test/inbox-navigation.test.tsx、plugins/mail/src/ui/MailModule.tsx。局部列表归共享空态，载入、读取失败、筛选与首次使用给出各自提示。收件箱清除筛选回搜索，邮件按时间清除筛选沿原焦点路径。任务完成、收件箱归档、邮件引用回复、草稿和投递结果沿现有业务路径。邮件公开参与者地址使用同槽复制回执。 |
| Versioning、Safe | plugins/versioning/src/ui/VersioningModule.tsx 与 versioning.css、plugins/safe/src/ui/PersonalWorkspace.tsx。历史与差异读取区分载入、空态及失败，恢复前确认，取消回当前所选历史行。对比标签与统计沿原数据。保险箱保留原 SecretGate、选中账号、会话中止信号及桌面 30 秒剪贴板策略，显式拒绝文案可重试，隐藏或锁库清理回执与明文。 |
| 插件中心与账本 | packages/workbench/src/plugins/PluginCenterModule.tsx、plugins/ledger/src/ui/index.tsx。04→06 的来源交接以 Segmented 接管内置／外部，两个计数保留，切换清空查询和状态筛选。采用 Settings2 图槽，插件启停与依赖确认继续走原能力。 |
| 网关、健康、首页 | packages/workbench/src/gateway/GatewayModule.tsx、WebSharePanel.tsx、src/health/HealthModule.tsx、src/home/HomeModule.tsx、dashboard.css。三处网关复制延续原授权和真实写入，配置标注令牌占位符。健康事件表使用共享状态行，键盘可打开事件详情并回到触发按钮。诊断区按真实结果标记。首页用既有静态 BrandMark，欢迎文案显示实际 Vault 名称，按当前贡献注册提供 homecli 入口。 |
| 文档与 E2E | .agents/dev/notes/context/design-system.md 记录主题生成、样式层、角色密度、触摸、设置、表及阅读、空态、图槽、焦点和动效，保留 Safe 两级分栏与 Mail 可调宽度的用户行为依据。新增 tests/e2e/workflows/t3-ui-06-modules.spec.ts，Web 分享既有用例改为从被复制的地址行读取状态。 |

已核对确认原型指纹 8654faf4da7942cb7e9cb9002a81129a46814f442af84968c0ac545563280877。实施前完成 zh-modern-web-guidance 的 search 与 retrieve，核对 Chromium 152 和独立 Web 的控件及剪贴板入口。实现复用原型按键层级与 Huhu 现有组件。参考 T3 Code 固定提交的 [DiffFilePathCopyButton](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/DiffFilePathCopyButton.tsx) 和 [SettingsSidebarNav](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/settings/SettingsSidebarNav.tsx)。

### 验收映射

- A01　Tasks、插件中心、健康与首页的控件角色和间距接入。长期规范链接到共享 token、设置与数据表样式。五项距离及 computed 对照待 Lead 整体验收。
- A02　来源控件选中、忙碌／成功／失败／禁用反馈和工具区命中接共享实现。定向单测覆盖复制身份及焦点。触摸与边线实测由 Lead 确认。
- A03　已更新本票 Copy→Check、Settings2 和任务／插件／健康的尺寸。源码核对了 03 的 CalendarClock 计划入口，02 的 Keyboard／Info／Bot／Settings2 设置图与未知文件通用图。05 核对结果见接续项。
- A04　长文字路径走共享空态、工具区、邮件地址换行和健康表局部滚动。新 E2E 包含长任务、收件箱及邮件主题。四主题浅深、三档密度与字号矩阵待 Lead 实测。
- A05　复制单测核对实际回执、失败重试、按钮焦点及卸载。窄屏回焦、历史取消、保险箱锁库和键盘事件详情由新 E2E 接续验收。
- A06　新 E2E 切换 1280／390，模块入口保留真实导航。320、819／820 及完整宽度矩阵交 Lead。
- A07　健康事件页用 DataTable 的表内状态、固定操作区域和键盘详情。阈值两侧、滚底、编辑器、终端及原生窗控保留 03／05 与 Lead 整合验收。
- A08　共享控件沿现有动效策略，60Hz 首反馈、帧率和长任务等 trace 无测量值。
- A09　长期规范记录 A09 命令、夹具与需追溯的有意差异。成品截图、像素对照及新基线交 Lead。

### 定向验证

逐文件使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`，锁内核对内存、cgroup 余量和磁盘门槛。

| 文件 | 结果 |
| --- | --- |
| packages/ui/test/control-feedback.test.tsx | 4/4 通过 |
| plugins/inbox/test/inbox-navigation.test.tsx | 14/14 通过。首轮旧空态文案断言失败，更新断言后复跑通过 |
| plugins/mail/test/motion-adoption.test.tsx | 5/5 通过 |
| plugins/safe/test/personal-workspace.test.tsx | 14/14 通过 |
| packages/workbench/test/tool-directory.test.ts | 3/3 通过 |

锁内逐包执行 `pnpm --filter <包> run typecheck`，@huhu/ui、@huhu/workbench、@huhu/plugin-tasks、@huhu/plugin-inbox、@huhu/plugin-mail、@huhu/plugin-versioning、@huhu/plugin-safe、@huhu/plugin-ledger 均通过。改动文件 oxfmt、TS／TSX 的 oxlint、git diff --check 和长期规范的相对链接核对通过。

### Lead E2E 入口

- tests/e2e/workflows/t3-ui-06-modules.spec.ts
  - T3 Tasks、Inbox、Mail 的列表操作、空态与窄屏回焦
  - T3 历史差异、保险箱锁定与复制反馈
  - T3 插件中心、网关及健康中心的入口和状态
- tests/e2e/workflows/acceptance.spec.ts
  - 版本历史：对比基准“与当前内容 / 与前一版”切换，标签与 +n −m 随之变化
  - UX13 能力网关 MCP：保存本机端点、复制 HTTP 客户端配置、管理所属插件
- tests/e2e/workflows/safe-tags.spec.ts
  - 保险箱只复制所选第三个账号，剪贴板拒绝有反馈且锁定拦截迟到复制
- tests/e2e/workflows/web-share.spec.ts
  - Web 分享：两份邀请和三个浏览器会话，单份撤销与看板保存重开

## 未运行的验证

E2E、真实桌面／获邀 Web 的键盘与触摸、全宽度／主题／字号矩阵、产品性能 trace、visual 基线／对比、构建、包产物及 OK 构建守护、全仓测试／类型检查／lint、knip。Lead 在整合版本串行验收。新 E2E 使用隔离 Vault 与本地邮件夹具，邮件逐收件人最终结果沿已有邮件验收覆盖。

## 阻碍与接续

- 05 在 t3/shell 的源码核对确认 WorkspaceDirectory 已复用共享复制、工作树动作使用 FolderTree、SSH 概览使用 14px Server 与 Globe、已知 Agent 品牌与未知首字回退仍在。WorkbenchSpaces 中机器图仍为 15px、登出风险图 13px，图谱目标为 16px／12px。SessionBrowser 的 ListFilter 及 SpaceActionsMenu 的文字菜单项需要 05 随实际计算值核对 14px。由 05／Lead 核对并处理。
- 04 的 shell.css、02 的设置布局、05 的 SSH/homecli 代码与并行修正的五个用例均由原写者持有。长期文档按 Lead 单文件授权落在 t3/ui，业务验收报告由 Lead 维护。

## Lead 验收

- 2026-12-05 Lead 审阅 `4f86b3e2`、`541d6b8d` 通过，manifest 记 `done`。业务验收见 [evidences/06-module-adoption-and-standards.md](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/evidences/06-module-adoption-and-standards.md)。A 检出票据全部完成，回收 `t2c2`；homecli 图标尺寸遗留移交集成修正 `t2c5`。
